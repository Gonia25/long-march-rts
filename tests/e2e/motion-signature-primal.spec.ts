import {readFileSync} from "node:fs";
import {expect,test,type Page} from "@playwright/test";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {createDawnRuntime,saveHistory} from "../../src/sim/simWorker";
import {serializeSimWorld} from "../../src/sim/worldState";
import {openTile} from "../../src/sim/pathing/perimeter";
import {spawnCatalogUnit} from "../../src/sim/pathing";
import {fxFromJsonNumber} from "../../src/sim/math/fixed";
import {attachConsoleGuards,assertNoBrowserErrors} from "./helpers";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
function fixture(id:string,age:number){
  const lobby=defaultSkirmishLobbyConfig(registry,13579);
  Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"tiny",gameModeId:"deathmatch",startAge:age,endAge:1,gameplayRulesVersion:2,homeOrdersVersion:1,populationCap:200});
  lobby.slots[1]!.aiDifficulty="Easy (0.75x)";
  const rt=createDawnRuntime(registry,lobby.seed,2,{lobby}),e=rt.world.entities;
  let pad:{x:number;y:number}|undefined;let site=-1;
  for(let dy=-14;dy<=14&&!pad;dy++)for(let dx=-14;dx<=14&&!pad;dx++){
    const x=rt.homeTileX+dx,y=rt.homeTileY+dy;
    if(Math.hypot(dx,dy)<7||Math.hypot(dx,dy)>19)continue;
    if(Array.from({length:35},(_,i)=>({x:x+i%7,y:y+Math.floor(i/7)})).every(t=>openTile(rt.world,t.x,t.y))&&
       !Array.from({length:e.count},(_,i)=>i).some(i=>e.alive[i]&&Math.hypot(e.posX[i]!/65536-x-3,e.posY[i]!/65536-y-2)<5))pad={x,y};
  }
  if(id==="civilian"){
    const w=rt.world,r=w.resourceSites;
    const options=Array.from({length:r.count},(_,i)=>i).filter(i=>r.alive[i]&&w.match.siteKind[i]===7&&Math.hypot(r.tileX[i]!-rt.homeTileX,r.tileY[i]!-rt.homeTileY)<18).sort((a,b)=>Math.hypot(r.tileX[a]!-rt.homeTileX,r.tileY[a]!-rt.homeTileY)-Math.hypot(r.tileX[b]!-rt.homeTileX,r.tileY[b]!-rt.homeTileY));
    for(const i of options){const x=r.tileX[i]!,y=r.tileY[i]!;if(openTile(w,x-2,y)&&openTile(w,x-1,y)){pad={x:x-3,y:y-2};site=i;break;}}
    expect(site).toBeGreaterThanOrEqual(0);
  }
  if(!pad)throw Error("No clear authored field for the visual save fixture");
  // Existing real scenario identities only. No injected combat outcome, HP,
  // release time or renderer state; the ordinary Worker resumes this save.
  const pilot=spawnCatalogUnit(rt.session,{owner:0,contentId:id,x:fxFromJsonNumber(pad.x+1.5),y:fxFromJsonNumber(pad.y+2.5)});
  const other=id==="civilian"?-1:spawnCatalogUnit(rt.session,{owner:1,contentId:"clubman",x:fxFromJsonNumber(pad.x+4.5),y:fxFromJsonNumber(pad.y+2.5)});
  expect(pilot).toBeGreaterThanOrEqual(0);if(id!=="civilian")expect(other).toBeGreaterThanOrEqual(0);
  const pop=(registry.unitsById.get(id)??registry.mercenariesById.get(id))!.pop;rt.world.players.pop[0]!+=pop;if(other>=0)rt.world.players.pop[1]!+=registry.unitsById.get("clubman")!.pop;
  const h=saveHistory(rt),{tiles,occupied,recording,...ledger}=h;
  return {pilot,other,site,save:{version:1,run:"motion-signature-entry",savedAt:1,lobby,tick:rt.world.tick,age,camera:{x:pad.x+3,z:pad.y+2.5,yaw:45,zoom:18},deposits:[],groups:[[pilot],[],[],[],[]],binary:Array.from(new Uint8Array(serializeSimWorld(rt.world))),history:{...ledger,...(tiles?{tiles:Array.from(tiles)}:{}),...(occupied?{occupied:Array.from(occupied)}:{}),...(recording?{recording:{...recording,bytes:Array.from(new Uint8Array(recording.bytes))}}:{})}}};
}
async function boot(page:Page,data:ReturnType<typeof fixture>["save"]){
  await page.addInitScript(()=>{
    const witness={pairs:[] as number[][],loads:[] as {slot:number;carry:number}[],orders:[] as {type:string;ids:number[]}[]};
    (window as unknown as {motionPilotWitness:typeof witness}).motionPilotWitness=witness;
    const seen=new WeakSet<Worker>();Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){
      if(!seen.has(worker as Worker)){seen.add(worker as Worker);(worker as Worker).addEventListener("message",ev=>{
        const m=ev.data;if(m?.type!=="snapshot")return;
        if(m.contacts instanceof Int32Array&&m.contacts.length&&witness.pairs.length<128)witness.pairs.push(Array.from(m.contacts));
        if(m.snapshot instanceof ArrayBuffer){const v=new DataView(m.snapshot),count=v.getUint32(12,true);for(let i=0;i<count;i++){const o=24+i*32;if(v.getUint8(o+2)===0&&witness.loads.length<20000)witness.loads.push({slot:v.getUint16(o,true),carry:(v.getUint32(o+28,true)>>>16)&255});}}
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
for(const id of ["clubman","civilian"] as const)test(`live Primal ${id} fitted actual native presentation and controls`,async({page},info)=>{
  test.setTimeout(150000);const errors=attachConsoleGuards(page),f=fixture(id,1);await boot(page,f.save);
  expect(await page.evaluate(()=>window.__LONG_MARCH__?.webgl)).toBe(true);
  const witness=()=>page.evaluate(()=>(window as unknown as {motionPilotWitness:{pairs:number[][];loads:{slot:number;carry:number}[];orders:{type:string;ids:number[]}[]}}).motionPilotWitness);
  const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);
  const tap=async(testId:string)=>{const b=page.getByTestId(testId);if(touch)await b.tap();else await b.click();};
  await expect.poll(async()=>(await witness()).orders).toEqual([]);
  if(id==="clubman"){
    await expect.poll(async()=>{const {pairs}=await witness();return pairs.some(a=>a.some((n,i)=>i%2===0&&n===f.pilot&&a[i+1]===f.other));},{timeout:20000}).toBe(true);
    await page.screenshot({path:info.outputPath(id+"-native-entry.png")});
  }
  await tap("group-1");await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__!.selectedIds)).toEqual([f.pilot]);
  if(id==="civilian"){
    const p=await page.evaluate(site=>window.__LONG_MARCH__!.inspect!().sites.find(s=>s.slot===site),f.site);expect(p).toBeTruthy();
    await expect.poll(()=>page.evaluate(p=>document.elementFromPoint(p!.x,p!.y)?.getAttribute("data-testid"),p)).toBe("game-canvas");
    if(touch)await page.touchscreen.tap(p!.x,p!.y);else await page.mouse.click(p!.x,p!.y);
    await expect.poll(async()=>(await witness()).orders).toEqual([{type:"gather",ids:[f.pilot]}]);
    await expect.poll(async()=>(await witness()).loads.some(x=>x.slot===f.pilot&&x.carry>0),{timeout:30000}).toBe(true);
    await page.screenshot({path:info.outputPath(id+"-native-entry.png")});
  }
  if(id==="civilian"){
    await tap("cmd-deliver");await expect.poll(async()=>(await witness()).orders).toEqual([{type:"gather",ids:[f.pilot]},{type:"deliver",ids:[f.pilot]}]);
    await expect.poll(async()=>{const rows=(await witness()).loads.filter(x=>x.slot===f.pilot);const i=rows.findIndex(x=>x.carry>0);return i>=0&&rows.slice(i+1).some(x=>x.carry===0);},{timeout:30000}).toBe(true);
  }else{await tap("cmd-stop");await expect.poll(async()=>(await witness()).orders).toEqual([{type:"stop",ids:[f.pilot]}]);}
  assertNoBrowserErrors(errors);
});
