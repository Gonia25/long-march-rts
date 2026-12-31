import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {createDawnRuntime,restoreDawnGame,saveHistory,stepDawnRuntime,type DawnRuntime} from "../../src/sim/simWorker";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {getLobbyMatch,stepLobbyMatchRules} from "../../src/sim/serialization/matchRules";
import {completeBuilding,placeBuildingFoundation,validateBuildingPlacement} from "../../src/sim/world/placement";
import {stepWonders,wonderCountdownRemainingTicks} from "../../src/sim/systems/wonders";
import {killBuilding} from "../../src/sim/systems/casualties";
import {computeSimStateHash64,serializeSimWorld,setPlayerStock,spawnBuilding,spawnResourceSite} from "../../src/sim/worldState";
import {fxFromInt} from "../../src/sim/math/fixed";
import {recordImpact,fieldEvents} from "../../src/sim/world/fieldEvents";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
function game(age=1, mode="standard",players=2):DawnRuntime{
 const lobby=defaultSkirmishLobbyConfig(registry,111);
 Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:players>2?"small":"tiny",startAge:age,endAge:18,gameModeId:mode});
 for(let p=2;p<players;p++)Object.assign(lobby.slots[p]!,{occupied:true,kind:"ai",team:p+1});
 return createDawnRuntime(registry,111,players,{lobby});
}
function supply(g:DawnRuntime,p=0){for(let r=0;r<6;r++)setPlayerStock(g.world,p,r,100_000);}
function location(g:DawnRuntime,id:string,p=0):[number,number]{
 for(let y=2;y<g.mapHeight-2;y++)for(let x=2;x<g.mapWidth-2;x++){
  if(validateBuildingPlacement(g.economy,p,id,x,y).ok)return [x,y];
 }
 throw Error("No legal "+id+" site in fixture");
}
function construct(g:DawnRuntime,id:string,p=0):number{
 supply(g,p);
 const [x,y]=location(g,id,p);
 const result=placeBuildingFoundation(g.economy,p,id,x,y);
 expect(result.ok).toBe(true);
 completeBuilding(g.economy,result.slot!);
 return result.slot!;
}
describe("Capacity and match integrity",()=>{
 it("a rejected placement at the full building pool does not charge the player or occupy the tile",()=>{
  const g=game(),w=g.world,b=w.buildings;supply(g);
  const [x,y]=location(g,"dwelling");
  const typeIndex=registry.buildings.findIndex(d=>d.id==="palisade_wall");
  // Exercise the real slot allocator to the capacity boundary. Coordinates
  // of these irrelevant slots are away from the tested foundation.
  while(b.count<b.capacity)expect(spawnBuilding(w,{owner:1,typeIndex,tileX:1,tileY:1,hp:100})).toBeGreaterThanOrEqual(0);
  const before=Array.from(w.players.stock);
  expect(placeBuildingFoundation(g.economy,0,"dwelling",x,y)).toEqual({ok:false,reason:"world full"});
  expect(Array.from(w.players.stock)).toEqual(before);
  expect(g.economy.map.occupied[y*g.mapWidth+x]).toBe(0);
 });
 it("refuses a well at the full resource-site pool instead of charging for a permanently empty well",()=>{
  const g=game(2),w=g.world,s=w.resourceSites;supply(g);
  const [x,y]=location(g,"water_well");
  while(s.count<s.capacity)expect(spawnResourceSite(w,{resourceIndex:0,tileX:1,tileY:1,remaining:100})).toBeGreaterThanOrEqual(0);
  const before=Array.from(w.players.stock),buildings=w.buildings.count;
  expect(placeBuildingFoundation(g.economy,0,"water_well",x,y)).toEqual({ok:false,reason:"resource sites full"});
  expect(Array.from(w.players.stock)).toEqual(before);
  expect(w.buildings.count).toBe(buildings);
  expect(g.economy.map.occupied[y*g.mapWidth+x]).toBe(0);
 });
 it("wonder race requires the same continuously defended Wonder, even after save/reload",()=>{
  const g=game(11,"wonder_race"),w=g.world;
  const first=construct(g,"wonder_grand_aqueduct"),need=10*60*20;
  // Run the two actual clock systems, with no fixture timer shortcut.
  for(let i=0;i<need-1;i++){stepWonders(g.economy);stepLobbyMatchRules(g.economy);w.tick++;}
  expect(w.match.winner).toBe(-1);
  expect(wonderCountdownRemainingTicks(g.economy,first)).toBe(1);
  const second=construct(g,"wonder_world_observatory");
  const resume=game(11,"wonder_race");
  restoreDawnGame(resume,serializeSimWorld(w),saveHistory(g));
  killBuilding(resume.session,first);
  stepDawnRuntime(resume,"none");
  expect(resume.world.match.winner).toBe(-1);
  expect(wonderCountdownRemainingTicks(resume.economy,second)).toBe(need-1);
  for(let i=0;i<need-1;i++){stepWonders(resume.economy);stepLobbyMatchRules(resume.economy);resume.world.tick++;}
  expect(resume.world.match.winner).toBe(0);
 });
 it("prevents already defeated actors from winning a timed hill mode",()=>{
  const g=game(4,"king_of_the_hill",3),w=g.world,e=w.entities;
  const enemy=1;
  for(let i=0;i<e.count;i++)if(e.owner[i]===enemy){e.posX[i]=fxFromInt(g.mapWidth>>1);e.posY[i]=fxFromInt(g.mapHeight>>1);}
  w.players.defeated[enemy]=1;
  getLobbyMatch(w)!.holdTicks[enemy]=8*60*20-1;
  stepDawnRuntime(g,"none");
  expect(w.match.winner).toBe(-1);
  expect(getLobbyMatch(w)!.holdTicks[enemy]).toBe(0);
 });
 it("does not accept an invalid stats history or erase active effects if load fails",()=>{
  const g=game(),w=g.world,save=serializeSimWorld(w);
  recordImpact(w,0,"gale",fxFromInt(14),fxFromInt(15),2);
  w.tick++;
  const active=fieldEvents(w,0,undefined);
  expect(active).toHaveLength(1);
  const original=computeSimStateHash64(w);
  const broken=saveHistory(g);
  broken.totals![0]!.unitLosses=NaN;
  expect(()=>restoreDawnGame(g,save,broken)).toThrow("Invalid match history");
  expect(computeSimStateHash64(w)).toBe(original);
  expect(fieldEvents(w,0,undefined)).toEqual(active);
  expect(()=>restoreDawnGame(g,save.slice(0,-1))).toThrow();
  expect(fieldEvents(w,0,undefined)).toEqual(active);
 });
});
import {killUnit} from "../../src/sim/systems/casualties";
import {enqueueCommand,getPlayerStock} from "../../src/sim/worldState";
import {beginAgeUp} from "../../src/sim/systems/ageUp";
import {enqueueTrain} from "../../src/sim/systems/production";
import {beginResearch} from "../../src/sim/systems/tech";
import {bindModernSim} from "../../src/sim/systems/powerGrid";
describe("Live queues and victory continuity",()=>{
 it("a fallen sovereign's paid production and research stop while a three-seat match continues",()=>{
  const g=game(1,"sovereign_hero",3),w=g.world;
  const camp=construct(g,"war_camp",1),silo=construct(g,"granary_silo",1);
  const home=Array.from({length:w.buildings.count},(_,i)=>i).find(i=>w.buildings.owner[i]===1&&registry.buildings[w.buildings.typeIndex[i]!]!.id==="home_base")!;
  supply(g,1);
  expect(enqueueTrain(g.economy,1,camp,"clubman").ok).toBe(true);
  expect(beginAgeUp(g.economy,1,home).ok).toBe(true);
  expect(beginResearch(g.economy,1,silo,"tech_a1_eco").ok).toBe(true);
  enqueueCommand(w,{type:"research",tick:10,playerId:1,buildingSlot:home,techId:"tech_a1_util"});
  stepDawnRuntime(g,"none");
  const e=w.entities;
  const hero=Array.from({length:e.count},(_,i)=>i).find(i=>e.owner[i]===1&&registry.units[e.typeIndex[i]!]!.id==="hero_a1")!;
  killUnit(g.session,hero);
  stepDawnRuntime(g,"none");
  expect(w.players.defeated[1]).toBe(1);
  expect(w.match.winner).toBe(-1);
  const queues=()=>[home,camp,silo].map(slot=>structuredClone(g.economy.queues[slot]));
  const before=queues(),stock=Array.from({length:6},(_,r)=>getPlayerStock(w,1,r));
  for(let i=0;i<100;i++)stepDawnRuntime(g,"none");
  expect(queues()).toEqual(before);
  expect(Array.from({length:6},(_,r)=>getPlayerStock(w,1,r))).toEqual(stock);
  expect(w.match.winner).toBe(-1);
 });
 it("does not award Wonder Victory to an already defeated player or overwrite a finished match",()=>{
   const g=game(11,"wonder_race",3),w=g.world;
   const a=construct(g,"wonder_world_observatory",1),b=construct(g,"wonder_world_observatory",2);
   stepWonders(g.economy);
   const timers=bindModernSim(g.economy);
   timers.wonderTicks[a]=1;
   timers.wonderTicks[b]=2;
   w.players.defeated[1]=1;
   stepWonders(g.economy);
   expect(w.match.winner).toBe(-1);
   expect(wonderCountdownRemainingTicks(g.economy,a)).toBe(0);
   stepWonders(g.economy);
   expect(w.match.winner).toBe(2);
   const other=construct(g,"wonder_grand_aqueduct",0);
   timers.wonderArmed[other]=1;timers.wonderTicks[other]=1;
   stepWonders(g.economy);expect(w.match.winner).toBe(2);
 });
 it("resumes a real interrupted age advance and its paused training order exactly",()=>{
  const g=game(1),w=g.world,home=0;
  construct(g,"dwelling");supply(g);
  const before=Array.from({length:6},(_,r)=>getPlayerStock(w,0,r));
  const train=registry.unitsById.get("civilian")!,advance=registry.agesById.get(2)!;
  enqueueCommand(w,{type:"train",playerId:0,buildingSlot:home,unitId:train.id,tick:0});
  enqueueCommand(w,{type:"ageUp",playerId:0,buildingSlot:home,tick:0});
  stepDawnRuntime(g,"none");
  expect(g.economy.queues[home]?.map(q=>q.kind)).toEqual(["age","unit"]);
  const after=Array.from({length:6},(_,r)=>getPlayerStock(w,0,r));
  expect(after).toEqual(registry.resources.types.map((r,i)=>before[i]!-train.cost[r.id as keyof typeof train.cost]-advance.cost[r.id as keyof typeof advance.cost]));
  for(let i=0;i<120;i++)stepDawnRuntime(g,"none");
  const restored=game(1);restoreDawnGame(restored,serializeSimWorld(w),saveHistory(g));
  expect(restored.economy.ageUpBuilding[0]).toBe(home);
  expect(restored.economy.queues[home]).toEqual(g.economy.queues[home]);
  const initial=w.entities.count;
  for(let t=0;t<1400;t++){stepDawnRuntime(g,"none");stepDawnRuntime(restored,"none");}
  expect(w.players.age[0]).toBe(2);
  expect(w.entities.count).toBe(initial+1);
  expect(g.economy.queues[home]).toEqual([]);
  expect(restored.economy.queues[home]).toEqual([]);
  expect(saveHistory(restored)).toEqual(saveHistory(g));
  expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(w));
  expect(Array.from({length:6},(_,r)=>getPlayerStock(w,0,r))).toEqual(after);
 });
});
import {arePlayersAllied,arePlayersHostile,setPlayerStance} from "../../src/sim/serialization/matchRules";
import {getShieldRuntime,singularityHoldTicksRequired,stepSingularityVictory} from "../../src/sim/systems/shieldAnchor";
describe("Team and late victory rules",()=>{
 it.each([true,false])("locks the actual teams even when diplomacy is %s",(diplomacy)=>{
   const lobby=defaultSkirmishLobbyConfig(registry,55);
   Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"small",startAge:1,endAge:18,diplomacy,lockTeams:true});
   for(let p=0;p<4;p++)Object.assign(lobby.slots[p]!,{occupied:true,kind:p===0?"human":"ai",team:p<2?1:2,stance:"Ally"});
   const g=createDawnRuntime(registry,55,4,{lobby}),w=g.world;
   expect(arePlayersAllied(w,0,1)).toBe(true);
   expect(arePlayersAllied(w,2,3)).toBe(true);
   expect(arePlayersHostile(w,0,2)).toBe(true);
   expect(arePlayersHostile(w,3,1)).toBe(true);
   expect(setPlayerStance(w,1,"Enemy")).toBe(false);
   for(let i=0;i<w.entities.count;i++)if(w.entities.owner[i]!>=2)killUnit(g.session,i);
   for(let i=0;i<w.buildings.count;i++)if(w.buildings.owner[i]!>=2)killBuilding(g.session,i);
   stepDawnRuntime(g,"none");
   expect(w.match.winner).toBe(0);
   expect(Array.from(w.players.defeated.slice(0,4))).toEqual([0,0,1,1]);
 });
 it("a defeated player's Singularity victory timer cannot win the remaining match",()=>{
   const g=game(18,"standard",3),w=g.world;
   const core=construct(g,"wonder_singularity_core",1);
   const victory=getShieldRuntime(w);
   const need=singularityHoldTicksRequired(victory.rules);
   victory.singularityArmed[core]=1;victory.singularityHoldTicks[core]=need-1;
   w.players.defeated[1]=1;
   expect(stepSingularityVictory(w,registry,g.economy)).toBe(-1);
   expect(victory.singularityHoldTicks[core]).toBe(0);
 });
});
import {QueueKindCode,queueOffset} from "../../src/sim/world/matchState";
it("rejects unknown production codes and impossible queued age/content IDs before replacing the current save",()=>{
 const incoming=game(1),active=game(1),w=incoming.world,home=0;
 construct(incoming,"dwelling");supply(incoming);
 expect(beginAgeUp(incoming.economy,0,home).ok).toBe(true);
 stepDawnRuntime(incoming,"none");
 const before=serializeSimWorld(active.world),history=saveHistory(incoming);
 const row=queueOffset(home,0);
 const old=[w.match.queueKind[row]!,w.match.queueIndex[row]!,w.match.queueRemainingFx[row]!];
 const corruptions=[ [99,2,old[2]!],[QueueKindCode.Age,17,old[2]!],[QueueKindCode.Unit,2047,old[2]!],
                     [QueueKindCode.Tech,65535,old[2]!],[QueueKindCode.Age,2,-1] ];
 for(const [code,index,timer] of corruptions){
  w.match.queueKind[row]=code!;w.match.queueIndex[row]=index!;w.match.queueRemainingFx[row]=timer!;
  expect(()=>restoreDawnGame(active,serializeSimWorld(w),history)).toThrow("Invalid production queue in save");
  expect(Buffer.from(serializeSimWorld(active.world)).equals(Buffer.from(before))).toBe(true);
 }
 w.match.queueKind[row]=old[0]!;w.match.queueIndex[row]=old[1]!;w.match.queueRemainingFx[row]=old[2]!;
 restoreDawnGame(active,serializeSimWorld(w),history);
 expect(active.economy.queues[home]).toEqual(incoming.economy.queues[home]);
});
it("late-age Territory requires local finished structures instead of passively claiming every distant hub",()=>{
  const lobby=defaultSkirmishLobbyConfig(registry,4);
  Object.assign(lobby,{mapTypeId:"twin_continents",mapSizeId:"tiny",startAge:11,endAge:18,gameModeId:"territory_river"});
  const g=createDawnRuntime(registry,4,2,{lobby}),w=g.world,rules=getLobbyMatch(w)!;
  // This fresh map previously started player 0's 8-minute victory timer
  // immediately, although no units or buildings had been ordered anywhere.
  stepDawnRuntime(g,"none");expect([...rules.holdTicks]).toEqual([0,0]);
  rules.holdTicks[0]=8*60*20-1;
  stepDawnRuntime(g,"none");
  expect(w.match.winner).toBe(-1);expect(rules.holdTicks[0]).toBe(0);
  supply(g);
  const sites=w.resourceSites;
  const water=registry.resources.types.findIndex(r=>r.id==="water"),gold=registry.resources.types.findIndex(r=>r.id==="gold");
  const radius=registry.resources.dropoff_bonus_radius_tiles;
  let bases=0;
  // Explicit paid legal construction fixture; no resource hub changes.
  for(let i=0;i<sites.count;i++){
    if(!sites.alive[i]||![water,gold].includes(sites.resourceIndex[i]!))continue;
    const sx=sites.tileX[i]!,sy=sites.tileY[i]!;
    let placed=false;
    for(let d=1;d<=radius&&!placed;d++)for(let y=sy-d;y<=sy+d&&!placed;y++)for(let x=sx-d;x<=sx+d&&!placed;x++){
      if((x-sx)**2+(y-sy)**2>radius**2)continue;
      const result=placeBuildingFoundation(g.economy,0,"supply_outpost",x,y);
      if(result.ok){completeBuilding(g.economy,result.slot!);placed=true;bases++;}
    }
  }
  expect(bases).toBeGreaterThan(0);
  stepDawnRuntime(g,"none");
  expect(rules.holdTicks[0]).toBe(1);
  rules.holdTicks[0]=8*60*20-1;
  stepDawnRuntime(g,"none");
  expect(w.match.winner).toBe(0);
});
import {createScenarioFromMap,exportScenarioJson} from "../../src/sim/serialization/scenario";
import {Terrain} from "../../src/sim/world/tileMap";
it("unfinished or tied local hub claims do not count and a secured one resumes its exact hold clock",()=>{
 const lobby=defaultSkirmishLobbyConfig(registry,55);
 Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"tiny",startAge:11,endAge:18,gameModeId:"territory_river"});
 const scenario=createScenarioFromMap(registry,55,"tiny","great_plains",2,"Single hub fixture");
 let sx=0,sy=0;
 outer:for(let y=10;y<scenario.height-10;y++)for(let x=10;x<scenario.width-10;x++){
   if(scenario.starts.some(s=>Math.hypot(s.tileX-x,s.tileY-y)<16))continue;
   let clear=true;for(let yy=y-4;yy<=y+4;yy++)for(let xx=x-4;xx<=x+4;xx++){
     if(scenario.tiles[yy*scenario.width+xx]!==Terrain.Grass)clear=false;
   }
   if(clear){sx=x;sy=y;break outer;}
 }
 expect(sx).toBeGreaterThan(0);
 // A minimal, valid scenario containing exactly one qualifying territory hub.
 scenario.sites=[{resourceId:"gold",kind:"gold",tileX:sx,tileY:sy,remaining:300000}];
 const setup={lobby,scenarioJson:exportScenarioJson(scenario)};
 const g=createDawnRuntime(registry,55,2,setup),w=g.world;supply(g,0);supply(g,1);
 const first=placeBuildingFoundation(g.economy,0,"supply_outpost",sx-3,sy);
 expect(first.ok).toBe(true);
 stepDawnRuntime(g,"none");
 expect([...getLobbyMatch(w)!.holdTicks]).toEqual([0,0]);
 completeBuilding(g.economy,first.slot!);
 stepDawnRuntime(g,"none");
 expect([...getLobbyMatch(w)!.holdTicks]).toEqual([1,0]);
 const copy=createDawnRuntime(registry,55,2,setup);
 restoreDawnGame(copy,serializeSimWorld(w),saveHistory(g));
 stepDawnRuntime(g,"none");stepDawnRuntime(copy,"none");
 expect([...getLobbyMatch(copy.world)!.holdTicks]).toEqual([2,0]);
 expect(computeSimStateHash64(copy.world)).toBe(computeSimStateHash64(w));
 const rival=placeBuildingFoundation(g.economy,1,"supply_outpost",sx+3,sy);
 expect(rival.ok).toBe(true);completeBuilding(g.economy,rival.slot!);
 stepDawnRuntime(g,"none");
 expect([...getLobbyMatch(w)!.holdTicks]).toEqual([0,0]);
 killBuilding(g.session,rival.slot!);
 stepDawnRuntime(g,"none");expect([...getLobbyMatch(w)!.holdTicks]).toEqual([1,0]);
});
