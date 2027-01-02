import {readFileSync} from "node:fs";
import {expect,test} from "@playwright/test";
import {attachConsoleGuards,assertNoBrowserErrors,dragSelectStartingUnits} from "./helpers";
import {EFFECTS} from "../../src/audio/recordings";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {createDawnRuntime,stepDawnRuntime,saveHistory} from "../../src/sim/simWorker";
import {enqueueCommand,serializeSimWorld,computeSimStateHash64,getPlayerStock} from "../../src/sim/worldState";
import {placeBuildingFoundation,completeBuilding} from "../../src/sim/world/placement";
import {openTile} from "../../src/sim/pathing/perimeter";
import {planIdleGatherSites} from "../../src/sim/systems/autoGather";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
function fixture(){
const lobby=defaultSkirmishLobbyConfig(registry,13579);
Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"tiny",gameModeId:"deathmatch",startAge:1,endAge:2,gameplayRulesVersion:2,homeOrdersVersion:1});
lobby.slots[1]!.aiDifficulty="Easy (0.75x)";
const rt=createDawnRuntime(registry,lobby.seed,2,{lobby}),w=rt.world;
stepDawnRuntime(rt,"none");
const home=Array.from({length:w.buildings.count},(_,i)=>i).find(i=>w.buildings.alive[i]&&w.buildings.owner[i]===0&&registry.buildings[w.buildings.typeIndex[i]!]!.id==="home_base")!;
if(home===undefined)throw Error("missing original home");
let built=false;
// Initial ordinary legal paid dwelling scenario prerequisite. No world
// position/mutation tricks. Actual subsequent gather and age-up are accepted
// native commands; research advances by real simulation ticks.
for(let dy=-9;dy<=9&&!built;dy++)for(let dx=-9;dx<=9&&!built;dx++){
 const x=w.buildings.tileX[home]!+dx,y=w.buildings.tileY[home]!+dy;
 if(Math.hypot(dx,dy)<5||!Array.from({length:4},(_,i)=>({x:x+i%2,y:y+Math.floor(i/2)})).every(t=>openTile(w,t.x,t.y)))continue;
 const r=placeBuildingFoundation(rt.economy,0,"dwelling",x,y);
 if(r.ok){completeBuilding(rt.economy,r.slot!);built=true;}
}
if(!built)throw Error("missing legal prerequisite dwelling");
stepDawnRuntime(rt,"none");
const jobs=planIdleGatherSites(rt.economy,0);
if(jobs.length<4)throw Error("insufficient actual reachable worker jobs");
for(const {workerSlot,siteId} of jobs){if(!enqueueCommand(w,{type:"gather",playerId:0,tick:w.tick,entityIds:[workerSlot],siteId}).ok)throw Error("native gather refused");}
stepDawnRuntime(rt,"none");
const stocksBefore=Array.from({length:6},(_,r)=>getPlayerStock(w,0,r));
if(!enqueueCommand(w,{type:"ageUp",playerId:0,buildingSlot:home,tick:w.tick}).ok)throw Error("actual ageUp command refused");
stepDawnRuntime(rt,"none");
const queue=rt.economy.queues[home];
if(queue?.[0]?.kind!=="age")throw Error("native paid age-up not queued");
const stocksAfter=Array.from({length:6},(_,r)=>getPlayerStock(w,0,r));
let work=0;
for(let n=0;n<500;n++){stepDawnRuntime(rt,"none");work+=jobs.filter(j=>rt.economy.carryAmount[j.workerSlot]!>0).length;}
if(w.players.age[0]!==1||!work)throw Error("fixture must remain in Age1 with actual worker jobs");
const history=saveHistory(rt),{tiles,occupied,recording,...ledger}=history;
const save={version:1,run:"native-city-role-audio",savedAt:1,lobby,tick:w.tick,age:1,camera:{x:w.buildings.tileX[home]!+2,z:w.buildings.tileY[home]!+2,yaw:45,zoom:30},deposits:[],binary:Array.from(new Uint8Array(serializeSimWorld(w))),history:{...ledger,...(tiles?{tiles:Array.from(tiles)}:{}),...(occupied?{occupied:Array.from(occupied)}:{}),...(recording?{recording:{...recording,bytes:Array.from(new Uint8Array(recording.bytes))}}:{})}};

 return {save,home,jobs,stocksBefore,stocksAfter,carryWitness:work,queue:rt.economy.queues[home],nativeHash:String(computeSimStateHash64(w))};
}

test("actual resumed native worker district, age transition and explicit cancel use original audio",async({page},info)=>{
 test.setTimeout(150000);const errors=attachConsoleGuards(page),native=fixture();
 await page.addInitScript(({cancelAt})=>{
  const witness={city:[] as {offset:number;duration:number;loop:boolean}[],filters:[] as number[],cancel:0,commands:[] as string[]};
  (window as unknown as {cityAudioWitness:typeof witness}).cityAudioWitness=witness;
  AudioBufferSourceNode.prototype.start=new Proxy(AudioBufferSourceNode.prototype.start,{apply(start,node,args){
   const b=(node as AudioBufferSourceNode).buffer,d=b?.duration??0;
   if(d>32.2&&d<32.4&&(node as AudioBufferSourceNode).loop&&witness.city.length<10)
    witness.city.push({offset:Number(args[1]??0),duration:d,loop:true});
   if(d>68.5&&d<69&&Math.abs(Number(args[1]??0)-cancelAt)<.08)witness.cancel++;
   return Reflect.apply(start,node,args);
  }});
  AudioParam.prototype.setTargetAtTime=new Proxy(AudioParam.prototype.setTargetAtTime,{apply(set,node,args){
   const value=Number(args[0]);if(value>12000&&value<15701&&witness.filters.length<50)witness.filters.push(value);
   return Reflect.apply(set,node,args);
  }});
  Worker.prototype.postMessage=new Proxy(Worker.prototype.postMessage,{apply(send,worker,args){
   const m=args[0];if(m?.type==="commands"||m?.type==="resume")for(const c of m.commands??[])witness.commands.push(c.type);
   return Reflect.apply(send,worker,args);
  }});
 },{cancelAt:EFFECTS.ui_cancel[0]});
 await page.goto("./");
 await page.evaluate(async data=>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{const req=indexedDB.open("long-march-games",1);req.onupgradeneeded=()=>req.result.createObjectStore("matches");req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
  await new Promise<void>((resolve,reject)=>{const tx=db.transaction("matches","readwrite"),store=tx.objectStore("matches"),{binary,history,...metadata}=data,{tiles,occupied,recording,...ledger}=history;
   store.put({...metadata,binary:Uint8Array.from(binary).buffer,history:{...ledger,...(tiles?{tiles:Uint8Array.from(tiles)}:{}),...(occupied?{occupied:Uint8Array.from(occupied)}:{}),...(recording?{recording:{...recording,bytes:Uint8Array.from(recording.bytes).buffer}}:{})}},"manual");
   tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
  });db.close();
 },native.save);
 await page.reload();await page.getByTestId("menu-continue").click();
 await page.waitForFunction(()=>window.__LONG_MARCH__?.bootReady===true,undefined,{timeout:60000});
 const witness=()=>page.evaluate(()=>(window as unknown as {cityAudioWitness:{city:{offset:number;duration:number;loop:boolean}[];filters:number[];cancel:number;commands:string[]}}).cityAudioWitness);
 await expect.poll(async()=>(await witness()).city.length,{timeout:20000}).toBeGreaterThan(0);
 await expect(page.getByTestId("hud-age")).toContainText("Age of Agriculture",{timeout:30000});
 await expect.poll(async()=>(await witness()).filters.some(f=>f>12650&&f<13200),{timeout:10000}).toBe(true);
 await dragSelectStartingUnits(page);
 const cancel=page.getByTestId("cancel-deselect");await expect(cancel).toBeVisible();await cancel.click();
 await expect.poll(async()=>(await witness()).cancel,{timeout:10000}).toBeGreaterThan(0);
 await expect.poll(()=>page.evaluate(()=>window.__LONG_MARCH__?.selectedIds.length??0)).toBe(0);
 await info.attach("native-city-role-audio",{body:JSON.stringify({jobs:native.jobs,stocksBefore:native.stocksBefore,stocksAfter:native.stocksAfter,carryWitness:native.carryWitness,fixtureHash:native.nativeHash,witness:await witness()}),contentType:"application/json"});
 const commands=(await witness()).commands;
 expect(commands.filter(c=>c==="debugSpawn"||c==="gather"||c==="ageUp")).toEqual([]);
 assertNoBrowserErrors(errors);
});
