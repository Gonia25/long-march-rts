import {readFileSync} from "node:fs";
import {expect,test,type Page} from "@playwright/test";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {createDawnRuntime,saveHistory} from "../../src/sim/simWorker";
import {serializeSimWorld} from "../../src/sim/worldState";
import {Terrain} from "../../src/sim/world/tileMap";
import {spawnCatalogUnit} from "../../src/sim/pathing";
import {fxFromJsonNumber} from "../../src/sim/math/fixed";
import {attachConsoleGuards,assertNoBrowserErrors} from "./helpers";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
function fixture(id:string,age:number){
  const lobby=defaultSkirmishLobbyConfig(registry,13579);
  Object.assign(lobby,{mapTypeId:"large_islands",mapSizeId:"tiny",gameModeId:"deathmatch",startAge:age,endAge:18,gameplayRulesVersion:2,homeOrdersVersion:1,populationCap:200});
  lobby.slots[1]!.aiDifficulty="Easy (0.75x)";
  const rt=createDawnRuntime(registry,lobby.seed,2,{lobby});
  let pad:{x:number;y:number}|undefined;
  const {mapWidth:w,mapHeight:height,tiles:waterTiles,occupied:waterOccupied}=rt.world.match;
  // Existing open water only; never modify authored map or visibility.
  for(let y=8;y<height-8&&!pad;y++)for(let x=8;x<w-8&&!pad;x++){
    if(Array.from({length:35},(_,i)=>y*w+x+(i%7)+Math.floor(i/7)*w).every(i=>waterTiles[i]===Terrain.Water&&!waterOccupied[i]))pad={x,y};
  }
  if(!pad)throw Error("No clear authored water pocket for the visual save fixture");
  // Existing real scenario identities only. No injected combat outcome, HP,
  // release time or renderer state; the ordinary Worker resumes this save.
  const pilot=spawnCatalogUnit(rt.session,{owner:0,contentId:id,x:fxFromJsonNumber(pad.x+1.5),y:fxFromJsonNumber(pad.y+2.5)});
  const other=spawnCatalogUnit(rt.session,{owner:1,contentId:id,x:fxFromJsonNumber(pad.x+4.5),y:fxFromJsonNumber(pad.y+2.5)});
  expect(pilot).toBeGreaterThanOrEqual(0);expect(other).toBeGreaterThanOrEqual(0);
  const pop=registry.unitsById.get(id)!.pop;rt.world.players.pop[0]!+=pop;rt.world.players.pop[1]!+=pop;
  const h=saveHistory(rt),{tiles,occupied,recording,...ledger}=h;
  return {pilot,other,save:{version:1,run:"motion-signature-entry",savedAt:1,lobby,tick:rt.world.tick,age,camera:{x:pad.x+3,z:pad.y+2.5,yaw:45,zoom:18},deposits:[],groups:[[pilot],[],[],[],[]],binary:Array.from(new Uint8Array(serializeSimWorld(rt.world))),history:{...ledger,...(tiles?{tiles:Array.from(tiles)}:{}),...(occupied?{occupied:Array.from(occupied)}:{}),...(recording?{recording:{...recording,bytes:Array.from(new Uint8Array(recording.bytes))}}:{})}}};
}
async function boot(page:Page,data:ReturnType<typeof fixture>["save"]){
  await page.addInitScript(()=>{
    const witness={pairs:[] as number[][],orders:[] as {type:string;ids:number[]}[]};
    (window as unknown as {motionPilotWitness:typeof witness}).motionPilotWitness=witness;
    const seen=new WeakSet<Worker>();Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){
      if(!seen.has(worker as Worker)){seen.add(worker as Worker);(worker as Worker).addEventListener("message",ev=>{
        const m=ev.data;if(m?.type!=="snapshot"||!(m.contacts instanceof Int32Array)||!m.contacts.length)return;
        if(witness.pairs.length<128)witness.pairs.push(Array.from(m.contacts));
      });}
      const m=args[0];if(m?.type==="commands"||m?.type==="resume")for(const c of m.commands??[])witness.orders.push({type:c.type,ids:c.entityIds??[]});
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
for(const [id,age] of [["war_trireme",5],["orbital_corvette",16]] as const)test(`live user-entry ${id} waterborne signature renders native visible contact and preserves actual controls`,async({page},info)=>{
  test.setTimeout(150000);const errors=attachConsoleGuards(page),f=fixture(id,age);await boot(page,f.save);
  expect(await page.evaluate(()=>window.__LONG_MARCH__?.webgl)).toBe(true);
  const witness=()=>page.evaluate(()=>(window as unknown as {motionPilotWitness:{pairs:number[][];orders:{type:string;ids:number[]}[]}}).motionPilotWitness);
  await expect.poll(async()=>{const {pairs}=await witness();return pairs.some(a=>a.some((n,i)=>i%2===0&&n===f.pilot&&a[i+1]===f.other));},{timeout:20000}).toBe(true);
  await page.screenshot({path:info.outputPath(id+"-native-entry.png")});
  // User's actual group and stop controls continue to work after the native
  // event. The decorative rendering must not generate orders itself.
  await expect.poll(async()=>(await witness()).orders).toEqual([]);
  const tap=async(testId:string)=>{const b=page.getByTestId(testId);if(await page.evaluate(()=>navigator.maxTouchPoints>0))await b.tap();else await b.click();};
  await tap("group-1");await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds)).toEqual([f.pilot]);
  await tap("cmd-stop");await expect.poll(async()=>(await witness()).orders).toEqual([{type:"stop",ids:[f.pilot]}]);
  assertNoBrowserErrors(errors);
});
