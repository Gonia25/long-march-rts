import {readFileSync} from "node:fs";
import {expect,test} from "@playwright/test";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {createDawnRuntime,saveHistory,stepDawnRuntime} from "../../src/sim/simWorker";
import {enqueueCommand,serializeSimWorld} from "../../src/sim/worldState";
import {idleWorkKey} from "../../src/input/crews";
import type {IdleWorkPreview} from "../../src/sim/systems/autoGather";
import {assertNoBrowserErrors,attachConsoleGuards} from "./helpers";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
 name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);

test("actual explicit Village work preview in full-climb Age 8 sends the exact reviewed six, then remaining two",async({page})=>{
 test.setTimeout(120000);
 const errors=attachConsoleGuards(page);
 const lobby=defaultSkirmishLobbyConfig(registry,13579);
 Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"tiny",startAge:8,endAge:18,gameplayRulesVersion:2,homeOrdersVersion:1});
 const rt=createDawnRuntime(registry,lobby.seed,2,{lobby}),world=rt.world;
 const home=Array.from({length:world.buildings.count},(_,i)=>i).find(i=>world.buildings.owner[i]===0&&registry.buildings[world.buildings.typeIndex[i]!]!.id==="home_base")!;
 // Real paid starting scenario preparation; no debug population/spawn and
 // no auto gather enabled. Eight workers are actually idle in this save.
 for(let i=0;i<2;i++){
  const before=world.entities.count;
  expect(enqueueCommand(world,{type:"train",playerId:0,buildingSlot:home,unitId:"civilian",tick:world.tick}).ok).toBe(true);
  for(let n=0;n<1000&&world.entities.count===before;n++)stepDawnRuntime(rt,"none");
  expect(world.entities.count).toBe(before+1);
 }
 const history=saveHistory(rt),{tiles,occupied,recording,...ledger}=history;
 const save={version:1,run:"village-explicit-work",savedAt:1,lobby,tick:world.tick,age:8,
  camera:{x:rt.homeTileX+2,z:rt.homeTileY+2,yaw:45,zoom:25},deposits:[],binary:Array.from(new Uint8Array(serializeSimWorld(world))),
  history:{...ledger,tiles:Array.from(tiles??[]),occupied:Array.from(occupied??[]),recording:recording?{...recording,bytes:Array.from(new Uint8Array(recording.bytes))}:null}};
 await page.goto("./");
 await page.evaluate(data=>new Promise<void>((resolve,reject)=>{
  const req=indexedDB.open("long-march-games",1);req.onupgradeneeded=()=>req.result.createObjectStore("matches");req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction("matches","readwrite"),store=tx.objectStore("matches");
   const {binary,history,...metadata}=data,{tiles,occupied,recording,...ledger}=history;
   store.put({...metadata,binary:Uint8Array.from(binary).buffer,history:{...ledger,tiles:Uint8Array.from(tiles),occupied:Uint8Array.from(occupied),
    ...(recording?{recording:{...recording,bytes:Uint8Array.from(recording.bytes).buffer}}:{})}},"manual-home-orders-v1");
   tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>{db.close();reject(tx.error);};
  };
 }),save);
 await page.reload();await page.getByTestId("menu-continue").click();
 await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true);
 await page.waitForFunction(()=>!!window.__LONG_MARCH__?.inspect?.()?.report);
 const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);
 const control=async(id:string)=>{const target=page.getByTestId(id);if(touch)await target.tap();else await target.click();};
 const witness=await page.evaluateHandle(()=>{
  const previews:IdleWorkPreview[]=[],orders:{worker:number;site:number}[]=[];
  let attached=false;
  Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){
   const m=args[0];
   if(m?.type==="idleWorkPreview"&&!attached){
    attached=true;(worker as Worker).addEventListener("message",ev=>{if(ev.data?.type==="idleWorkPreview")previews.push(ev.data.preview);});
   }
   if(m?.type==="commands"||m?.type==="resume")for(const c of m.commands??[])if(c.type==="gather")orders.push({worker:c.entityIds[0],site:c.siteId});
   return Reflect.apply(send,worker,args);
  }});return {previews,orders};
 });
 const idle=page.getByTestId("idle-civ-count");
 await expect(idle).toHaveText("8");
 await control("hud-pop");
 const dispatch=page.getByTestId("village-dispatch");
 await expect(dispatch).toContainText("Send 6 idle workers");
 await expect(dispatch).toContainText("2 remain idle");
 const shownInitially=(await witness.jsonValue()).previews.at(-1)!;
 expect(shownInitially.jobs).toHaveLength(6);
 expect((await witness.jsonValue()).orders).toEqual([]);
 await expect(idle).toHaveText("8");
 // A live herd/worker may change an otherwise valid proposal while the UI
 // is open. If native state legitimately changes, prove that nothing was
 // sent and explicitly review the refreshed exact proposal again.
 async function explicitlyReview(count:number){
  const before=(await witness.jsonValue()).orders.length;
  for(let attempt=0;attempt<3;attempt++){
   const reviewed=(await witness.jsonValue()).previews.at(-1)!;
   expect(reviewed.jobs).toHaveLength(count);
   await control("village-dispatch");
   await expect.poll(async()=>{
    const seen=await witness.jsonValue();
    if(seen.orders.length>before)return "sent";
    if(seen.previews.at(-1)?.requestId!==reviewed.requestId&&await dispatch.isVisible()&&await dispatch.isEnabled())return "review";
    return "waiting";
   }).not.toBe("waiting");
   const seen=await witness.jsonValue(),confirmed=seen.previews.at(-1)!;
   if(seen.orders.length===before)continue;
   expect(confirmed.requestId).not.toBe(reviewed.requestId);
   expect(idleWorkKey(confirmed.jobs)).toBe(idleWorkKey(reviewed.jobs));
   await expect.poll(async()=>(await witness.jsonValue()).orders.slice(before)).toEqual(reviewed.jobs.map(j=>({worker:j.workerSlot,site:j.siteId})));
   await expect(page.getByTestId("village")).toHaveCount(0);
   return reviewed;
  }
  throw new Error("Live Village proposal never remained stable after three explicit reviews");
 }
 const shown=await explicitlyReview(6);
 await expect(idle).toHaveText("2");
 await control("hud-pop");
 await expect(dispatch).toContainText("Send 2 idle workers");
 const second=await explicitlyReview(2);
 expect(second.jobs.every(j=>!shown.jobs.some(prior=>prior.workerSlot===j.workerSlot))).toBe(true);
 await expect(idle).toHaveText("0");
 await expect.poll(async()=>(await witness.jsonValue()).orders).toEqual([...shown.jobs,...second.jobs].map(j=>({worker:j.workerSlot,site:j.siteId})));
 const jobs=await page.evaluate(()=>window.__LONG_MARCH__!.inspect!().report?.jobs??{});
 for(const job of [...shown.jobs,...second.jobs])expect(jobs[job.workerSlot]).toBe(registry.resources.types.findIndex(r=>r.id===job.resource));
 assertNoBrowserErrors(errors);
});
