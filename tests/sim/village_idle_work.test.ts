import {readFileSync} from "node:fs";
import {describe,expect,it,vi} from "vitest";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {createDawnRuntime,startWorkerLoop,stepDawnRuntime} from "../../src/sim/simWorker";
import {planIdleGatherSites,type IdleWorkPreview,type IdleWorkJob} from "../../src/sim/systems/autoGather";
import {FOG_VISIBLE} from "../../src/sim/pathing/session";
import {availableSite,siteCivilianCap} from "../../src/sim/systems/gather";
import {workPoint} from "../../src/sim/systems/workPositions";
import {spawnCatalogUnit} from "../../src/sim/pathing";
import {fxFromJsonNumber as fx} from "../../src/sim/math/fixed";
import {isCivilian,OrderKind,SiteKind} from "../../src/sim/world/session";
import {computeSimStateHash64,enqueueCommand} from "../../src/sim/worldState";
import {idleWorkKey,smartCrewPreview,validIdleWork} from "../../src/input/crews";
import type {InputWorldView} from "../../src/input/types";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
 name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
function setup(age:number,marker=true){
 const lobby=defaultSkirmishLobbyConfig(registry,13579);
 Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"tiny",startAge:age,endAge:18,gameplayRulesVersion:2});
 if(marker)lobby.homeOrdersVersion=1;else delete lobby.homeOrdersVersion;
 return lobby;
}

describe("explicit native Village idle work preview",()=>{
 it.each([1,8,18])("Age %i: proposal is pure, visible, capped, and existing gather orders execute",age=>{
  const lobby=setup(age),rt=createDawnRuntime(registry,lobby.seed,2,{lobby}),{world,economy}=rt;
  stepDawnRuntime(rt,"none");
  const e=world.entities,sites=world.resourceSites;
  const starting=Array.from({length:e.count},(_,i)=>i).filter(i=>e.alive[i]&&e.owner[i]===0&&isCivilian(economy,i));
  expect(starting).toHaveLength(6);
  // Controlled fixture: one active starting worker and one laden idle worker.
  e.orderType[starting[0]!]=OrderKind.Move;
  economy.carryAmount[starting[1]!]=5;
  for(let i=0;i<5;i++)spawnCatalogUnit(rt.session,{contentId:"civilian",owner:0,x:fx(rt.homeTileX+4.5),y:fx(rt.homeTileY+i+.5)});
  const before=computeSimStateHash64(world),first=planIdleGatherSites(economy,0);
  expect(first).toHaveLength(6);
  expect(new Set(first.map(j=>j.workerSlot)).size).toBe(6);
  expect(first.some(j=>j.workerSlot===starting[0]||j.workerSlot===starting[1])).toBe(false);
  expect(planIdleGatherSites(economy,0)).toEqual(first);
  expect(computeSimStateHash64(world)).toBe(before);
  for(const {workerSlot,siteId,resource} of first){
   expect(e.owner[workerSlot]).toBe(0);
   expect(registry.resources.types[sites.resourceIndex[siteId]!]!.id).toBe(resource);
   expect(rt.session.fog[0]![sites.tileY[siteId]!*world.match.mapWidth+sites.tileX[siteId]!]).toBe(FOG_VISIBLE);
   expect(enqueueCommand(world,{type:"gather",playerId:0,tick:world.tick,entityIds:[workerSlot],siteId}).ok).toBe(true);
  }
  stepDawnRuntime(rt,"none");
  for(const {workerSlot,siteId} of first)expect(economy.assignedSite[workerSlot]).toBe(siteId);
  const second=planIdleGatherSites(economy,0);
  expect(second.every(j=>!first.some(p=>p.workerSlot===j.workerSlot))).toBe(true);
 });
 it("virtual reservations never promise more workers than a single currently visible source allows",()=>{
  const lobby=setup(1),rt=createDawnRuntime(registry,lobby.seed,2,{lobby}),{world,economy}=rt;
  stepDawnRuntime(rt,"none");
  const e=world.entities,sites=world.resourceSites;
  const worker=Array.from({length:e.count},(_,i)=>i).find(i=>e.alive[i]&&e.owner[i]===0&&isCivilian(economy,i))!;
  const site=Array.from({length:sites.count},(_,i)=>i).find(i=>{
   if(!sites.alive[i]||economy.siteKind[i]!==SiteKind.Sheep||
      rt.session.fog[0]![sites.tileY[i]!*world.match.mapWidth+sites.tileX[i]!]!==FOG_VISIBLE)return false;
   const box=availableSite(economy,i,0);return !!box&&!!workPoint(world,worker,box,false);
  })!;
  expect(site).toBeDefined();rt.session.fog[0]!.fill(0);
  rt.session.fog[0]![sites.tileY[site]!*world.match.mapWidth+sites.tileX[site]!]=FOG_VISIBLE;
  const hash=computeSimStateHash64(world),jobs=planIdleGatherSites(economy,0);
  expect(jobs).toHaveLength(siteCivilianCap(economy,site));
  expect(jobs.every(j=>j.siteId===site)).toBe(true);
  expect(sites.gatherers[site]).toBe(0);
  expect(computeSimStateHash64(world)).toBe(hash);
 });
 it("remote earlier idle IDs do not consume the bounded local worker search",()=>{
  const lobby=setup(8),rt=createDawnRuntime(registry,lobby.seed,2,{lobby}),{world,economy}=rt;
  stepDawnRuntime(rt,"none");
  const e=world.entities;
  const far=([[2.5,2.5],[rt.mapWidth-2.5,2.5],[2.5,rt.mapHeight-2.5],[rt.mapWidth-2.5,rt.mapHeight-2.5]] as Array<[number,number]>)
   .sort((a,b)=>Math.abs(b[0]-rt.homeTileX)+Math.abs(b[1]-rt.homeTileY)-Math.abs(a[0]-rt.homeTileX)-Math.abs(a[1]-rt.homeTileY))[0]!;
  for(let i=0;i<e.count;i++)if(e.alive[i]&&e.owner[i]===0&&isCivilian(economy,i)){e.posX[i]=fx(far[0]);e.posY[i]=fx(far[1]);}
  for(let i=0;i<12;i++)spawnCatalogUnit(rt.session,{contentId:"civilian",owner:0,x:fx(far[0]),y:fx(far[1])});
  const local=Array.from({length:3},(_,i)=>spawnCatalogUnit(rt.session,{contentId:"civilian",owner:0,x:fx(rt.homeTileX+4.5),y:fx(rt.homeTileY+i+.5)}));
  const jobs=planIdleGatherSites(economy,0);
  expect(jobs).toHaveLength(3);expect(jobs.every(j=>local.includes(j.workerSlot))).toBe(true);
 });
 it("actual local Worker query is read-only, gated, and identical on repeat; no legacy response",async()=>{
  vi.stubGlobal("fetch",vi.fn(async(url:string)=>({ok:true,json:async()=>JSON.parse(readFileSync(url.replace(/^\//,""),"utf8"))})));
  try{
   for(const [marker,endAge] of [[false,18],[true,1],[true,18]] as const){
    const messages:{type:string;tick?:number;save?:ArrayBuffer;preview?:IdleWorkPreview}[]=[];
    let resolveBoot!:()=>void,rejectBoot!:(error:Error)=>void;
    const booted=new Promise<void>((resolve,reject)=>{resolveBoot=resolve;rejectBoot=reject;});
    const port:Parameters<typeof startWorkerLoop>[0]={onmessage:null,postMessage:m=>{
     const message=m as typeof messages[number];messages.push(message);
     if(message.type==="snapshot")resolveBoot();
     else if(message.type==="error")rejectBoot(new Error("Native worker failed before first snapshot"));
    }};
    const send=(data:unknown)=>port.onmessage?.({data} as MessageEvent);
    const lobby=setup(endAge===1?1:8,marker);lobby.endAge=endAge;
    startWorkerLoop(port);send({type:"init",seed:lobby.seed,baseUrl:"/",playerCount:2,lobby,waitForDisplay:true,practice:true});
    // waitForDisplay produces one native real snapshot and then pauses.
    // Await its actual message directly; no fake repetitive timer advance.
    await booted;
    expect(messages.filter(m=>m.type==="error")).toEqual([]);
    send({type:"save"});const before=messages.at(-1)!.save!;
    send({type:"idleWorkPreview",requestId:1});
    send({type:"idleWorkPreview",requestId:2});
    const replies=messages.filter(m=>m.type==="idleWorkPreview");
    if(marker&&endAge>1){
     expect(replies).toHaveLength(2);expect(replies[0]!.preview?.requestId).toBe(1);expect(replies[1]!.preview?.requestId).toBe(2);
     expect(replies[0]!.preview?.jobs.length).toBeGreaterThan(0);
     expect(replies[0]!.preview?.jobs).toEqual(replies[1]!.preview?.jobs);
     expect(replies[0]!.preview?.tick).toBe(replies[1]!.preview?.tick);
    }else expect(replies).toHaveLength(0);
    send({type:"save"});expect(before.byteLength).toBeGreaterThan(0);
    // Native Buffer equality avoids a test-runner deep walk over megabytes of
    // serialized state; the comparison is still byte-for-byte, not a hash.
    expect(Buffer.from(messages.at(-1)!.save!).equals(Buffer.from(before))).toBe(true);
    send({type:"surrender"});
   }
  }finally{vi.unstubAllGlobals();}
 },15000);
 it("UI revalidation compares exact worker/site identity, not merely resource counts",()=>{
  const world:InputWorldView={tick:1,playerId:0,mapWidth:30,mapHeight:30,age:8,pop:2,popCap:25,stocks:{},incomePerMin:{},powerGenerated:0,powerUsed:0,
   entities:[{slot:1,owner:0,typeId:"civilian",x:4,y:4,hp:30,hpMax:30,idle:true,alive:true},{slot:2,owner:0,typeId:"civilian",x:5,y:4,hp:30,hpMax:30,idle:true,alive:true}],
   buildings:[],resources:[{slot:9,resourceId:"gold",tileX:6,tileY:6,remaining:100,alive:true},{slot:10,resourceId:"gold",tileX:7,tileY:6,remaining:100,alive:true}],lastAlert:null};
  const a:IdleWorkJob[]=[{workerSlot:1,siteId:9,resource:"gold",tileX:6,tileY:6,siteKind:0}],b:IdleWorkJob[]=[{workerSlot:1,siteId:10,resource:"gold",tileX:7,tileY:6,siteKind:0}];
  expect(validIdleWork(registry,world,a)).toBe(true);
  expect(smartCrewPreview(registry,a)).toEqual(smartCrewPreview(registry,b));
  expect(idleWorkKey(a)).not.toEqual(idleWorkKey(b));
  const recycled=[{...a[0]!,tileX:8}];
  expect(idleWorkKey(a)).not.toEqual(idleWorkKey(recycled));
  expect(validIdleWork(registry,{...world,resources:[{...world.resources[0]!,tileX:8},world.resources[1]!]},a)).toBe(false);
  expect(validIdleWork(registry,{...world,resources:world.resources.slice(1)},a)).toBe(false);
  expect(validIdleWork(registry,{...world,entities:[{...world.entities[0]!,idle:false},world.entities[1]!]},a)).toBe(false);
  expect(validIdleWork(registry,world,[...a,...a])).toBe(false);
 });
});
