import {readFileSync} from "node:fs";
import {expect,test} from "@playwright/test";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {createDawnRuntime,saveHistory} from "../../src/sim/simWorker";
import {spawnCatalogUnit} from "../../src/sim/pathing";
import {fxFromJsonNumber} from "../../src/sim/math/fixed";
import {openTile} from "../../src/sim/pathing/perimeter";
import {serializeSimWorld} from "../../src/sim/worldState";
import {friendlySupportMask} from "../../src/sim/world/friendlySupport";
import {decodeRenderSnapshot} from "../../src/render/snapshot";
import {assertNoBrowserErrors,attachConsoleGuards} from "./helpers";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
function fixture(){
 const lobby=defaultSkirmishLobbyConfig(registry,13579);lobby.mapTypeId="great_plains";lobby.mapSizeId="small";lobby.gameModeId="deathmatch";lobby.endAge=2;
 lobby.lockTeams=true;lobby.slots[0]!.team=1;lobby.slots[1]!.team=1;lobby.slots[1]!.kind="human";
 Object.assign(lobby.slots[2]!,{occupied:true,kind:"ai",team:2,stance:"Enemy"});
 const rt=createDawnRuntime(registry,lobby.seed,3,{lobby});
 expect(friendlySupportMask(rt.world,0)&(1<<1)).toBeTruthy();
 expect(friendlySupportMask(rt.world,0)&(1<<2)).toBe(0);
 let pad:{x:number;y:number}|undefined;
 const hx=rt.homeTileX+2,hy=rt.homeTileY+2;
 for(let r=5;r<13&&!pad;r++)for(let dx=-r;dx<=r&&!pad;dx++)for(const [x,y] of [[hx+dx,hy-r],[hx+dx,hy+r],[hx-r,hy+dx],[hx+r,hy+dx]]){
  if(openTile(rt.world,x!,y!)&&openTile(rt.world,x!,y!+2)&&openTile(rt.world,x!,y!+1)){pad={x:x!,y:y!};break;}
 }
 if(!pad)throw Error("No suitable native open terrain");
 const x=pad.x+.5,y=pad.y+.5;
 const healer=spawnCatalogUnit(rt.session,{owner:0,contentId:"hearth_shaman",x:fxFromJsonNumber(x),y:fxFromJsonNumber(y)});
 const patient=spawnCatalogUnit(rt.session,{owner:1,contentId:"hero_a1",x:fxFromJsonNumber(x),y:fxFromJsonNumber(y+2)});
 expect(healer).toBeGreaterThanOrEqual(0);expect(patient).toBeGreaterThanOrEqual(0);
 const hp=60;rt.world.entities.hp[patient]=hp;rt.world.players.pop[0]=rt.world.players.pop[0]!+1;rt.world.players.pop[1]=rt.world.players.pop[1]!+3;
 return {healer,patient,hp,save:{version:1,run:"allied-heal-presentation",savedAt:1,lobby,tick:rt.world.tick,age:1,
  camera:{x,z:y+1,yaw:0,zoom:15},deposits:[],binary:Array.from(new Uint8Array(serializeSimWorld(rt.world))),history:saveHistory(rt)}};
}
test.use({viewport:{width:1024,height:740},hasTouch:true,isMobile:true});
test("native allied healing reaches the renderer through actual worker support masks",async({page},testInfo)=>{
 const sink=attachConsoleGuards(page),f=fixture();
 // Observe the actual worker message, without a renderer diagnostic hook.
 await page.addInitScript(()=>{
  const state:{masks?:number[];snapshot?:ArrayBuffer}={};
  (window as any).__LM_HEAL_PACKET__=state;
  Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){
   const m=args[0];
   if(m?.type==="init")worker.addEventListener("message",(event:MessageEvent)=>{
    const data=event.data;if(data?.type!=="snapshot")return;
    state.masks=data.friendlySupportMasks;
    state.snapshot=data.snapshot;
   });
   return Reflect.apply(send,worker,args);
  }});
 });
 await page.goto("./");
 await page.evaluate(async data=>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
   const req=indexedDB.open("long-march-games",1);req.onupgradeneeded=()=>req.result.createObjectStore("matches");req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
  await new Promise<void>((resolve,reject)=>{
   const tx=db.transaction("matches","readwrite");tx.objectStore("matches").put({...data,binary:Uint8Array.from(data.binary).buffer},"manual");tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
  });db.close();
 },f.save);
 await page.reload();await page.getByTestId("menu-continue").click();
 await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);
 const read=async()=>{
  const packet=await page.evaluate(()=>{
   const row=(window as any).__LM_HEAL_PACKET__;
   return row?.snapshot?{masks:row.masks,bytes:Array.from(new Uint8Array(row.snapshot))}:undefined;
  });
  if(!packet)return;
  const snapshot=decodeRenderSnapshot(Uint8Array.from(packet.bytes).buffer);
  return {masks:packet.masks,hp:snapshot.entities.find(e=>e.slot===f.patient)?.hp};
 };
 await expect.poll(async()=>{const row=await read();return !!row?.masks && row.hp!==undefined && row.hp>f.hp;},{timeout:25000}).toBe(true);
 const result=await read();
 expect(result?.masks).toEqual([3,3,4]);
 expect(result?.hp).toBeGreaterThan(f.hp);
 console.log("native allied mask packet",JSON.stringify(result));
 await page.screenshot({path:testInfo.outputPath("native-allied-heal-clean.png")});
 assertNoBrowserErrors(sink);
});
