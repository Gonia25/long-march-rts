/** Optional civilian dispatch. No orders, stock, visibility or gameplay
 * state are modified here; the production caller may assign the returned
 * native resource-site slot through ordinary assignGather. */
import { trainingFlags, trainingQuote } from "../data/advances";
import { ageBuildingPrerequisiteAge } from "../data/agePrerequisite";
import { trainsHere } from "../data/forts";
import { hearthCiv } from "../data/hearthBonuses";
import type { ResourceCost } from "../data/schema";
import { arePlayersHostile, getLobbyMatch, wondersAllowed } from "../serialization/matchRules";
import { FX_ONE, fxFloorToInt } from "../math/fixed";
import { buildingBox, type Footprint } from "../pathing/perimeter";
import { statsFromBuilding } from "../pathing/rules";
import { FOG_VISIBLE, fogAt, tryGetCombatPathing } from "../pathing/session";
import { costAmount, parseFootprint } from "../world/dataAccess";
import { QUEUE_SLOT_CAP } from "../world/matchState";
import { isCivilian, OrderKind, SiteKind, type EconomySession } from "../world/session";
import { concealedFrom } from "../world/visibility";
import { EntityFlag, getPlayerStock } from "../worldState";
import { availableSite, computeDeliveredLoad, dropoffAccepts, gatherRateFx, siteCivilianCap } from "./gather";
import { workPoint } from "./workPositions";

interface Point { x:number; y:number }
interface Threat extends Point { radius:number }
interface Bank extends Point { slot:number }
interface Candidate { slot:number; score:number }

// Only short, established work circuits are considered; a manual order can
// choose farther known sites, and the player remains in control of expansion.
const MAX_WORK_TRAVEL=24;
const MAX_BANK_TRAVEL=24;
const distance=(a:Point,b:Point)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
const centre=(box:Footprint):Point=>({x:box.x+(box.w-1)/2,y:box.y+(box.h-1)/2});

function threatened(p:Point,hazards:readonly Threat[]):boolean {
 return hazards.some(h=>(p.x-h.x)**2+(p.y-h.y)**2<=h.radius**2);
}

/** Use only observable hostile positions and authored range, never hidden
 * enemy units, unseen fortifications, plans, or enemy research. */
function visibleThreats(session:EconomySession,owner:number):Threat[] {
 const {world,registry}=session,{entities:e,buildings:b}=world;
 const path=tryGetCombatPathing(world);
 if(!path)return [];
 const visible=(x:number,y:number)=>fogAt(path,owner,x,y)===FOG_VISIBLE;
 const hazards:Threat[]=[];
 for(let i=0;i<e.count;i++){
  if(!e.alive[i]||!arePlayersHostile(world,owner,e.owner[i]!))continue;
  const x=fxFloorToInt(e.posX[i]!),y=fxFloorToInt(e.posY[i]!);
  if(!visible(x,y)||concealedFrom(world,owner,i))continue;
  const index=e.typeIndex[i]!;
  const def=registry.units[index]??registry.mercenaries[index-registry.units.length];
  if(!def||def.attack<=0||def.id==="civilian")continue;
  // A mobile threat can close the gap while the civilian walks there.
  hazards.push({x,y,radius:Math.max(4,Math.ceil(def.range_tiles)+3)});
 }
 for(let i=0;i<b.count;i++){
  if(!b.alive[i]||!session.buildingComplete[i]||!arePlayersHostile(world,owner,b.owner[i]!))continue;
  const def=registry.buildings[b.typeIndex[i]!];if(!def)continue;
  const fp=parseFootprint(def.footprint),box=buildingBox(world,i,fp.w,fp.h);
  let seen=false;
  for(let y=box.y;y<box.y+box.h&&!seen;y++)for(let x=box.x;x<box.x+box.w;x++)if(visible(x,y)){seen=true;break;}
  if(!seen)continue;
  const stats=statsFromBuilding(def);
  if(stats.attack>0)hazards.push({...centre(box),radius:Math.ceil(stats.rangeFx/FX_ONE)+Math.max(fp.w,fp.h)/2+1});
 }
 return hazards;
}

/** Infer modest reserves from today's unlocked choices, not a fictional
 * fixed resource ratio. Paid queues already debited stock; research already
 * completed/queued is not demanded a second time. Categories are normalized
 * independently so a large late-age catalogue cannot drown food/building needs. */
function resourceNeeds(session:EconomySession,owner:number,planned?:ReadonlyMap<number,number>):number[] {
 const {world,registry}=session,{buildings:b,entities:e}=world;
 const age=world.players.age[owner]!,config=getLobbyMatch(world)?.config;
 const prerequisiteAge=ageBuildingPrerequisiteAge(registry,age);
 const resources=registry.resources.types,load=registry.resources.carry_load_base;
 const stock=resources.map((_,r)=>getPlayerStock(world,owner,r));
 const assigned=resources.map(()=>0);
 for(let i=0;i<e.count;i++){
  if(!e.alive[i]||e.owner[i]!==owner||!isCivilian(session,i))continue;
  const site=session.assignedSite[i]!;
  const channel=site>=0&&world.resourceSites.alive[site]?world.resourceSites.resourceIndex[site]:undefined;
  if(channel!==undefined&&assigned[channel]!==undefined)assigned[channel]!++;
 }
 if(planned)for(const [site,count] of planned){
  const channel=world.resourceSites.resourceIndex[site];
  if(channel!==undefined&&assigned[channel]!==undefined)assigned[channel]!+=count;
 }
 const completed=new Set<string>(),allBuildings=new Map<string,number>(),available=new Set<string>(),queuedTech=new Set<string>();
 let ageBuildings=0;
 for(let i=0;i<b.count;i++){
  if(!b.alive[i]||b.owner[i]!==owner)continue;
  const def=registry.buildings[b.typeIndex[i]!];if(!def)continue;
  allBuildings.set(def.id,(allBuildings.get(def.id)??0)+1);
  if(!session.buildingComplete[i])continue;
  completed.add(def.id);
  if(def.age===prerequisiteAge)ageBuildings++;
  if((session.queues[i]?.length??QUEUE_SLOT_CAP)<QUEUE_SLOT_CAP)available.add(def.id);
  for(const item of session.queues[i]??[])if(item.kind==="tech")queuedTech.add(item.id);
 }
 const reserve=resources.map(()=>load*2);
 const nearUnlock=resources.map(()=>0);
 const addGroup=(costs:readonly ResourceCost[], multiplier:number, importance:number)=>{
  if(!costs.length)return;
  for(let r=0;r<resources.length;r++){
   const id=resources[r]!.id;
   // Average the positive costs rather than count numerous near-identical
   // entries that don't use this resource. A reserve is plausible, not a plan.
   const positive=costs.map(c=>costAmount(c,id)).filter(n=>n>0);
   if(positive.length)reserve[r]=Math.max(reserve[r]!,Math.ceil(positive.reduce((a,b)=>a+b,0)/positive.length*multiplier));
  }
  for(const cost of costs){
   const amounts=resources.map(r=>costAmount(cost,r.id));
   let missing=0,total=0;
   for(let r=0;r<amounts.length;r++){total+=amounts[r]!;missing+=Math.max(0,amounts[r]!-stock[r]!);}
   if(!missing||!total||missing>total*.6)continue;
   // Give the bottleneck in a nearly affordable action a modest nudge.
   for(let r=0;r<amounts.length;r++){
    const gap=Math.max(0,amounts[r]!-stock[r]!);
    if(gap)nearUnlock[r]=Math.max(nearUnlock[r]!,importance*gap/missing);
   }
  }
 };
 const build=registry.buildings.filter(def=>def.age<=age&&def.category!=="wonder"&&
  (!def.max_per_player||(allBuildings.get(def.id)??0)<def.max_per_player)&&
  (def.id!=="farm_plot"||completed.has("granary_silo")));
 // Wonders are not routine stockpiles even if allowed, but are valid
 // near-unlock opportunities once already within ordinary affordability.
 addGroup(build.map(b=>b.cost),1,2);
 if(wondersAllowed(world))addGroup(registry.buildings.filter(b=>b.category==="wonder"&&b.age<=age&&
  (allBuildings.get(b.id)??0)<Math.max(1,b.max_per_player)).map(b=>b.cost),0,1);
 const civ=hearthCiv(world,owner),flags=trainingFlags(session.researched[owner]);
 const room=world.players.popCap[owner]!-world.players.pop[owner]!;
 const newest=new Map<string,{age:number;cost:ResourceCost}>(),producers=[...available];
 for(const unit of registry.units){
  if(unit.age>age||unit.pop>room||
   (unit.upgrade_line==="hero_warrior"&&config?.gameModeId==="sovereign_hero")||
   !producers.some(id=>trainsHere(registry,id,unit,age)))continue;
  const key=unit.upgrade_line||unit.id,prior=newest.get(key);
  if(!prior||unit.age>prior.age)newest.set(key,{age:unit.age,cost:trainingQuote(registry,civ,unit,flags).cost});
 }
 addGroup([...newest.values()].map(v=>v.cost),2,3);
 if(available.has("mercenary_guild"))addGroup(registry.mercenaries.filter(m=>m.unlock_age<=age&&m.obsolete_age>age&&m.pop<=room)
  .map(m=>trainingQuote(registry,-1,m,flags).cost),1,2);
 const worker=registry.unitsById.get("civilian");
 if(worker&&available.has("home_base")&&worker.pop<=room)addGroup([trainingQuote(registry,civ,worker,flags).cost],3,4);
 addGroup(registry.technologies.filter(t=>t.age<=age&&available.has(t.building_id)&&
  !session.researched[owner]?.has(t.id)&&!queuedTech.has(t.id)).map(t=>t.cost),1,2);
 const next=registry.agesById.get(age+1);
 if(next&&age<(config?.endAge??18)&&available.has("home_base")&&session.ageUpBuilding[owner]!<0&&ageBuildings>=next.req_buildings)
  addGroup([next.cost],.5,3);
 return resources.map((_,r)=>{
  const target=reserve[r]!,shortfall=Math.max(0,target-stock[r]!)/target;
  const surplus=Math.max(0,stock[r]!-target)/target;
  // No hard lock on a resource. A wealthy economy can still assign useful
  // workers, and successive births respond to earlier actual assignments.
  return (2+12*shortfall+nearUnlock[r]!)/(1+surplus*.9+assigned[r]!*.65);
 });
}

export function chooseAutoGatherSite(session:EconomySession,entitySlot:number,planned?:ReadonlyMap<number,number>):number|undefined {
 const {world,registry}=session,{entities:e,buildings:b,resourceSites:sites}=world;
 if(!e.alive[entitySlot]||!isCivilian(session,entitySlot))return;
 const owner=e.owner[entitySlot]!;
 if(world.players.defeated[owner])return;
 const path=tryGetCombatPathing(world);
 // A native playable game always has stamped fog. No editor/debug fallback
 // granting knowledge of every hidden resource.
 if(!path)return;
 const origin={x:fxFloorToInt(e.posX[entitySlot]!),y:fxFloorToInt(e.posY[entitySlot]!)};
 const hazards=visibleThreats(session,owner);
 const banks:Bank[]=[];
 for(let i=0;i<b.count;i++){
  if(!b.alive[i]||b.owner[i]!==owner||!session.buildingComplete[i])continue;
  const def=registry.buildings[b.typeIndex[i]!];if(!def)continue;
  if(!registry.resources.types.some((_,r)=>dropoffAccepts(session,i,r)))continue;
  const fp=parseFootprint(def.footprint),box=buildingBox(world,i,fp.w,fp.h),p=centre(box);
  if(distance(origin,p)>MAX_WORK_TRAVEL+MAX_BANK_TRAVEL||threatened(p,hazards))continue;
  const rim=workPoint(world,entitySlot,box,false);
  if(rim&&!threatened({x:fxFloorToInt(rim.x),y:fxFloorToInt(rim.y)},hazards))
   banks.push({slot:i,...p});
 }
 if(!banks.length)return;
 const needs=resourceNeeds(session,owner,planned),candidates:Candidate[]=[];
 const load=registry.resources.carry_load_base;
 const speed=registry.unitsById.get("civilian")?.speed_tiles_s??1;
 for(let i=0;i<sites.count;i++){
  if(!sites.alive[i]||sites.remaining[i]!<=0||session.siteKind[i]===SiteKind.Aquifer)continue;
  const r=sites.resourceIndex[i]!,p={x:sites.tileX[i]!,y:sites.tileY[i]!},walk=distance(origin,p);
  if(needs[r]===undefined||walk>MAX_WORK_TRAVEL||threatened(p,hazards))continue;
  const kind=session.siteKind[i]!;
  // Own completed farms/wells are known; natural sources must currently
  // be in the actual player vision plane, not merely in world memory.
  if(kind!==SiteKind.Farm&&kind!==SiteKind.Well&&fogAt(path,owner,p.x,p.y)!==FOG_VISIBLE)continue;
  const box=availableSite(session,i,owner);if(!box)continue;
  const crowd=sites.gatherers[i]!+(planned?.get(i)??0),cap=siteCivilianCap(session,i);
  if(crowd>=cap)continue;
  // A nearly exhausted patch shared by several workers is poor work.
  const sustainability=Math.min(1,sites.remaining[i]!/(load*(crowd+1)*2));
  let bestBank=0;
  const rate=gatherRateFx(session,owner,r,kind)/FX_ONE;
  for(const bank of banks){
   if(!dropoffAccepts(session,bank.slot,r))continue;
   const bankWalk=distance(p,bank);
   if(bankWalk>MAX_BANK_TRAVEL)continue;
   const delivered=computeDeliveredLoad(session,bank.slot,p.x,p.y,load);
   // Long repeated carry trips matter more than the first outbound trip.
   const effective=delivered/(load/Math.max(.01,rate)+2*bankWalk/Math.max(.1,speed));
   bestBank=Math.max(bestBank,effective);
  }
  if(bestBank<=0)continue;
  const score=needs[r]!*bestBank*(.2+.8*sustainability)/(1+walk*.04+crowd*.18);
  candidates.push({slot:i,score});
 }
 candidates.sort((a,b)=>b.score-a.score||a.slot-b.slot);
 for(const candidate of candidates){
  const box=availableSite(session,candidate.slot,owner);if(!box)continue;
  const rim=workPoint(world,entitySlot,box,false);
  if(rim&&!threatened({x:fxFloorToInt(rim.x),y:fxFloorToInt(rim.y)},hazards))return candidate.slot;
 }
 return undefined;
}

export interface IdleWorkJob {workerSlot:number;siteId:number;resource:string;tileX:number;tileY:number;siteKind:number}
export interface IdleWorkPreview {requestId:number;tick:number;jobs:IdleWorkJob[]}
const MANUAL_CREW_LIMIT=6;
const MAX_MANUAL_CANDIDATES=12;

/** Explicit Village request only. Bounded work for at most 12 eligible actors
 * and six orders; a player can request another crew deliberately. Virtual
 * reservations affect the proposal (both site capacity and economic share)
 * without touching the actual world or existing workers' jobs. */
export function planIdleGatherSites(session:EconomySession,owner:number):IdleWorkJob[] {
 const {world,registry}=session,e=world.entities;
 if(world.players.defeated[owner])return [];
 const jobs:IdleWorkJob[]=[],planned=new Map<number,number>();
 // Remote idle scouts/workers with old low slot numbers must not starve
 // useful local workers. Cheap nearest-owned-bank filtering scans actors
 // once; only twelve best local candidates run the expensive native policy.
 const banks:Point[]=[],b=world.buildings;
 for(let i=0;i<b.count;i++){
  if(!b.alive[i]||b.owner[i]!==owner||!session.buildingComplete[i]||
     !registry.resources.types.some((_,r)=>dropoffAccepts(session,i,r)))continue;
  const def=registry.buildings[b.typeIndex[i]!];if(!def)continue;
  const fp=parseFootprint(def.footprint);
  banks.push(centre(buildingBox(world,i,fp.w,fp.h)));
 }
 if(!banks.length)return jobs;
 const nearby:{workerSlot:number;bankDistance:number}[]=[];
 for(let workerSlot=0;workerSlot<e.count;workerSlot++){
  if(!e.alive[workerSlot]||e.owner[workerSlot]!==owner||!isCivilian(session,workerSlot)||
     !(e.stateFlags[workerSlot]!&EntityFlag.Idle)||e.orderType[workerSlot]!==OrderKind.None||
     session.assignedSite[workerSlot]!>=0||session.carryAmount[workerSlot]!>0)continue;
  const p={x:fxFloorToInt(e.posX[workerSlot]!),y:fxFloorToInt(e.posY[workerSlot]!)};
  let bankDistance=MAX_WORK_TRAVEL+MAX_BANK_TRAVEL+1;
  for(const bank of banks)bankDistance=Math.min(bankDistance,distance(p,bank));
  if(bankDistance>MAX_WORK_TRAVEL+MAX_BANK_TRAVEL)continue;
  if(nearby.length===MAX_MANUAL_CANDIDATES && bankDistance>=nearby[nearby.length-1]!.bankDistance)continue;
  nearby.push({workerSlot,bankDistance});
  nearby.sort((a,b)=>a.bankDistance-b.bankDistance||a.workerSlot-b.workerSlot);
  if(nearby.length>MAX_MANUAL_CANDIDATES)nearby.pop();
 }
 for(const {workerSlot} of nearby){
  if(jobs.length>=MANUAL_CREW_LIMIT)break;
  const siteId=chooseAutoGatherSite(session,workerSlot,planned);
  if(siteId===undefined)continue;
  const resource=registry.resources.types[world.resourceSites.resourceIndex[siteId]!]?.id;
  if(!resource)continue;
  planned.set(siteId,(planned.get(siteId)??0)+1);
  jobs.push({workerSlot,siteId,resource,tileX:world.resourceSites.tileX[siteId]!,tileY:world.resourceSites.tileY[siteId]!,siteKind:session.siteKind[siteId]!});
 }
 return jobs;
}
