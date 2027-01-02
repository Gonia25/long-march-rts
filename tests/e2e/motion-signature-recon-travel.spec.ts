import {readFileSync} from "node:fs";
import {expect,test,type Page} from "@playwright/test";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {createDawnRuntime,saveHistory} from "../../src/sim/simWorker";
import {serializeSimWorld} from "../../src/sim/worldState";
import {Terrain} from "../../src/sim/world/tileMap";
import {openTile} from "../../src/sim/pathing/perimeter";
import {spawnCatalogUnit} from "../../src/sim/pathing";
import {fxFromJsonNumber} from "../../src/sim/math/fixed";
import {attachConsoleGuards,assertNoBrowserErrors} from "./helpers";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
function fixture(id:string,age:number){
  const fish=false;
  const lobby=defaultSkirmishLobbyConfig(registry,13579);
  Object.assign(lobby,{mapTypeId:fish?"large_islands":"great_plains",calamities:true,mapSizeId:"tiny",gameModeId:"deathmatch",startAge:age,endAge:18,gameplayRulesVersion:2,homeOrdersVersion:1,populationCap:200});
  lobby.slots[1]!.aiDifficulty="Easy (0.75x)";
  const rt=createDawnRuntime(registry,lobby.seed,2,{lobby}),e=rt.world.entities;
  let pad:{x:number;y:number}|undefined;
  for(let dy=fish?-rt.homeTileY+3:-14;dy<=(fish?rt.world.match.mapHeight-rt.homeTileY-8:14)&&!pad;dy++)for(let dx=fish?-rt.homeTileX+3:-14;dx<=(fish?rt.world.match.mapWidth-rt.homeTileX-9:14)&&!pad;dx++){
    const x=rt.homeTileX+dx,y=rt.homeTileY+dy;
    if(!fish&&(Math.hypot(dx,dy)<7||Math.hypot(dx,dy)>19))continue;
    if(Array.from({length:35},(_,i)=>({x:x+i%7,y:y+Math.floor(i/7)})).every(t=>fish ? rt.world.match.tiles[t.y*rt.world.match.mapWidth+t.x]===Terrain.Water && !rt.world.match.occupied[t.y*rt.world.match.mapWidth+t.x] : openTile(rt.world,t.x,t.y))&&
       !Array.from({length:e.count},(_,i)=>i).some(i=>e.alive[i]&&Math.hypot(e.posX[i]!/65536-x-3,e.posY[i]!/65536-y-2)<5))pad={x,y};
  }
  if(!pad)throw Error("No clear authored field for the visual save fixture");
  // Existing real scenario identities only. No injected combat outcome, HP,
  // release time or renderer state; the ordinary Worker resumes this save.
  const pilot=spawnCatalogUnit(rt.session,{owner:0,contentId:id,x:fxFromJsonNumber(pad.x+1.5),y:fxFromJsonNumber(pad.y+2.5)});
  expect(pilot).toBeGreaterThanOrEqual(0);
  const pop=registry.unitsById.get(id)!.pop;rt.world.players.pop[0]!+=pop;
  const h=saveHistory(rt),{tiles,occupied,recording,...ledger}=h;
  return {pilot,save:{version:1,run:"motion-signature-entry",savedAt:1,lobby,tick:rt.world.tick,age,camera:{x:pad.x+3,z:pad.y+2.5,yaw:45,zoom:18},deposits:[],groups:[[pilot],[],[],[],[]],binary:Array.from(new Uint8Array(serializeSimWorld(rt.world))),history:{...ledger,...(tiles?{tiles:Array.from(tiles)}:{}),...(occupied?{occupied:Array.from(occupied)}:{}),...(recording?{recording:{...recording,bytes:Array.from(new Uint8Array(recording.bytes))}}:{})}}};
}
async function boot(page:Page,data:ReturnType<typeof fixture>["save"]){
  await page.addInitScript(()=>{
    const witness={rows:[] as {slot:number;tick:number;bits:number;carry:number;order:number;x:number;y:number}[],orders:[] as {type:string;ids:number[]}[]};
    (window as unknown as {motionPilotWitness:typeof witness}).motionPilotWitness=witness;
    const seen=new WeakSet<Worker>();Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){
      if(!seen.has(worker as Worker)){seen.add(worker as Worker);(worker as Worker).addEventListener("message",ev=>{
        const m=ev.data;if(m?.type!=="snapshot"||!(m.snapshot instanceof ArrayBuffer))return;
        const v=new DataView(m.snapshot),tick=v.getUint32(8,true),count=v.getUint32(12,true);
        for(let i=0;i<count;i++){const o=24+i*32;if(v.getUint8(o+2)!==0)continue;const packed=v.getUint32(o+28,true);if(witness.rows.length<20000)witness.rows.push({slot:v.getUint16(o,true),tick,bits:packed>>>24,carry:(packed>>>16)&255,order:packed&255,x:v.getInt32(o+8,true),y:v.getInt32(o+12,true)});}
      });}
      const m=args[0];if(m?.type==="commands"||m?.type==="resume")for(const c of m.commands??[])witness.orders.push({type:c.type,ids:c.entityIds??(c.source===undefined?[]:[c.source])});
      return Reflect.apply(send,worker,args);
    }});
  });
  await page.goto("./");await page.evaluate(async data=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{const req=indexedDB.open("long-march-games",1);req.onupgradeneeded=()=>req.result.createObjectStore("matches");req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
    await new Promise<void>((resolve,reject)=>{const tx=db.transaction("matches","readwrite"),store=tx.objectStore("matches"),{binary,history,...metadata}=data,{tiles,occupied,recording,...ledger}=history;
      store.put({...metadata,binary:Uint8Array.from(binary).buffer,history:{...ledger,...(tiles?{tiles:Uint8Array.from(tiles)}:{}),...(occupied?{occupied:Uint8Array.from(occupied)}:{}),...(recording?{recording:{...recording,bytes:Uint8Array.from(recording.bytes).buffer}}:{})}},"manual-home-orders-v1");
      tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
    });db.close();
  },data);await page.reload();await page.getByTestId("menu-continue").click();await expect(page.locator("html")).toHaveAttribute("data-boot-ready","true",{timeout:45000});
}
for(const [id,age] of [["scout_hound",4],["obs_balloon",8],["sensor_drone",13],["recon_satellite",16]] as const)test(`live user-entry ${id} genuine native scout departure`,async({page},info)=>{
  test.setTimeout(150000);const errors=attachConsoleGuards(page),f=fixture(id,age);await boot(page,f.save);
  expect(await page.evaluate(()=>window.__LONG_MARCH__?.webgl)).toBe(true);
  const witness=()=>page.evaluate(()=>(window as unknown as {motionPilotWitness:{rows:{slot:number;tick:number;bits:number;carry:number;order:number;x:number;y:number}[];orders:{type:string;ids:number[]}[]}}).motionPilotWitness);
  const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);
  const tap=async(testId:string)=>{const b=page.getByTestId(testId);if(touch)await b.tap();else await b.click();};
  await expect.poll(async()=>(await witness()).orders).toEqual([]);
  await tap("group-1");await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds)).toEqual([f.pilot]);
  const point=await page.evaluate(slot=>{const p=window.__LONG_MARCH__!.friendlyScreens.find(u=>u.slot===slot)!;const candidates=[{x:p.x+75,y:p.y+20},{x:p.x+95,y:p.y},{x:p.x+65,y:p.y-20}];return candidates.find(a=>document.elementFromPoint(a.x,a.y)?.getAttribute("data-testid")==="game-canvas");},f.pilot);
  expect(point).toBeTruthy();
  if(touch)await page.touchscreen.tap(point!.x,point!.y);else await page.mouse.click(point!.x,point!.y,{button:"right"});
  await expect.poll(async()=>{const {rows}=await witness();const own=rows.filter(r=>r.slot===f.pilot);return own.some((r,i)=>i>0&&!(own[i-1]!.bits&1)&&(r.bits&1)!==0&&(r.x!==own[i-1]!.x||r.y!==own[i-1]!.y));},{timeout:30000}).toBe(true);
  await page.screenshot({path:info.outputPath(id+"-native-entry.png")});
  await expect.poll(async()=>(await witness()).orders).toEqual([{type:"move",ids:[f.pilot]}]);
  await tap("cmd-stop");await expect.poll(async()=>(await witness()).orders).toEqual([{type:"move",ids:[f.pilot]},{type:"stop",ids:[f.pilot]}]);
  assertNoBrowserErrors(errors);
});
