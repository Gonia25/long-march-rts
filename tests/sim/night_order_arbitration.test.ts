import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {fxFromJsonNumber as fx} from "../../src/sim/math/fixed";
import {attachCombatPathing,spawnCatalogUnit,spawnCatalogBuilding} from "../../src/sim/pathing";
import {ORDER_MOVE,ORDER_NONE} from "../../src/sim/pathing/session";
import {bindLobbyMatch} from "../../src/sim/serialization/matchRules";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {stepMatch} from "../../src/sim/step";
import {createSimWorld,enqueueCommand,spawnResourceSite,serializeSimWorld,deserializeSimWorld,computeSimStateHash64} from "../../src/sim/worldState";
import {OrderKind,wrapEconomySession,SiteKind} from "../../src/sim/world/session";
import {NavalOrder} from "../../src/sim/world/navalOrders";
import {Terrain} from "../../src/sim/world/tileMap";
import {createDawnRuntime,stepDawnRuntime,saveHistory,restoreDawnGame} from "../../src/sim/simWorker";
import {usesCorrectedGameplayRules} from "../../src/sim/serialization/matchRules";
import {workPoint} from "../../src/sim/systems/workPositions";
import {assignGather,availableSite} from "../../src/sim/systems/gather";
import type {PlayerCommand} from "../../src/sim/types";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
function fixture(corrected=true){
 const w=createSimWorld({registry,seed:901,playerCount:2});
 const session=attachCombatPathing(w,registry,{width:40,height:40,docs:{gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")}});
 const economy=wrapEconomySession(w,registry),e=w.entities;
 const lobby=defaultSkirmishLobbyConfig(registry,901);lobby.startAge=6;lobby.endAge=18;
 delete lobby.homeOrdersVersion;if(corrected)lobby.gameplayRulesVersion=2;else delete lobby.gameplayRulesVersion;bindLobbyMatch(w,lobby);
 w.players.age.fill(6);w.players.stock.fill(2000);w.players.popCap.fill(200);
 const unit=(id:string,x:number,y:number,owner=0)=>spawnCatalogUnit(session,{contentId:id,owner,x:fx(x),y:fx(y)});
 const building=(id:string,x:number,y:number)=>{const slot=spawnCatalogBuilding(session,{contentId:id,owner:0,tileX:x,tileY:y});w.match.buildingComplete[slot]=1;w.buildings.buildProgress[slot]=fx(1);return slot;};
 const civ=unit("civilian",5.5,5.5),soldier=unit("clubman",9.5,5.5);
 const site=spawnResourceSite(w,{resourceIndex:0,tileX:8,tileY:7,remaining:100});
 economy.siteKind[site]=SiteKind.Generic;
 const home=building("home_base",3,12);
 const queue=(c:PlayerCommand)=>expect(enqueueCommand(w,c).ok).toBe(true);
 const tick=()=>stepMatch(economy,{aiMode:"none"});
 return {w,e,economy,session,unit,building,civ,soldier,site,home,queue,tick};
}
function move(id:number):PlayerCommand{return {type:"move",playerId:0,tick:0,entityIds:[id],x:fx(10.5),y:fx(10.5)};}
function gather(c:ReturnType<typeof fixture>,site=c.site):PlayerCommand{return {type:"gather",playerId:0,tick:0,entityIds:[c.civ],siteId:site};}
function stop(id:number):PlayerCommand{return {type:"stop",playerId:0,tick:0,entityIds:[id]};}
describe("same-tick mixed native unit orders use latest applicable command",()=>{
 it("a resource tap after a move wins without dropping unrelated group members",()=>{
  const c=fixture(),m=move(c.civ);c.queue({...m,entityIds:[c.civ,c.soldier]} as PlayerCommand);c.queue(gather(c));c.tick();
  expect(c.e.orderType[c.civ]).toBe(OrderKind.Gather);
  expect(c.e.orderTarget[c.civ]).toBe(c.site);
  expect(c.e.orderType[c.soldier]).toBe(ORDER_MOVE);
  expect(c.w.resourceSites.gatherers[c.site]).toBe(1);
 });
 it("a later stop wins without spending a tick gathering or retaining a reservation",()=>{
  const c=fixture();c.queue(gather(c));c.queue(stop(c.civ));c.tick();
  expect(c.e.orderType[c.civ]).toBe(ORDER_NONE);
  expect(c.w.resourceSites.gatherers[c.site]).toBe(0);
  expect(c.economy.assignedSite[c.civ]).toBe(-1);
 });
 it("a valid repair after Stop wins; an invalid foreign/nonexistent repair leaves the prior move",()=>{
  const c=fixture();c.w.buildings.hp[c.home]!--;
  c.queue(stop(c.civ));c.queue({type:"repair",playerId:0,tick:0,entityIds:[c.civ],buildingSlot:c.home});c.tick();
  expect(c.e.orderType[c.civ]).toBe(OrderKind.Build);
  const d=fixture();d.queue(move(d.civ));d.queue({type:"repair",playerId:0,tick:0,entityIds:[d.civ],buildingSlot:99999});d.tick();expect(d.e.orderType[d.civ]).toBe(ORDER_MOVE);
 });
 it("a late embark after an ordinary move boards rather than dropping the pending reservation",()=>{
  const c=fixture();for(let y=0;y<40;y++)for(let x=12;x<20;x++)c.w.match.tiles[y*40+x]=Terrain.Water;
  const ship=c.unit("log_ferry",15.5,10.5);c.queue(move(c.soldier));
  c.queue({type:"embark",playerId:0,tick:0,entityIds:[c.soldier],transport:ship});
  c.tick();expect(c.e.orderType[c.soldier]).toBe(NavalOrder.Embark);
 });
 it("preserves an earlier independent worker's priority for the last space at a shared source",()=>{
  const c=fixture(),early=c.unit("civilian",6.5,6.5);
  for(let i=0;i<7;i++)expect(assignGather(c.economy,c.unit("civilian",3.5+i*.25,8.5),c.site).ok).toBe(true);
  c.queue({type:"gather",playerId:0,tick:0,entityIds:[early],siteId:c.site});
  c.queue(move(c.civ));c.queue(gather(c));c.tick();
  expect(c.economy.assignedSite[early]).toBe(c.site);
  expect(c.economy.assignedSite[c.civ]).toBe(-1);
  expect(c.w.resourceSites.gatherers[c.site]).toBe(8);
 });
 it("keeps same-tick valid later construction funded by an independent worker's normal delivery",()=>{
  const c=fixture(),donor=c.unit("civilian",2.5,13.5);
  const wood=registry.resources.types.findIndex(r=>r.id==="wood");
  const cost=registry.buildingsById.get("dwelling")!.cost.wood;
  c.w.players.stock[wood]=cost-1;
  c.economy.carryAmount[donor]=1;c.economy.carryResource[donor]=wood;
  c.economy.lastSiteX[donor]=fx(18);c.economy.lastSiteY[donor]=fx(18);
  c.queue({type:"deliver",playerId:0,tick:0,entityIds:[donor],buildingSlot:c.home});
  c.queue(stop(c.civ));c.queue({type:"build",playerId:0,tick:0,entityIds:[c.civ],buildingId:"dwelling",x:fx(12),y:fx(12)});
  c.tick();
  expect(c.economy.carryAmount[donor]).toBe(0);
  expect(c.e.orderType[c.civ]).toBe(OrderKind.Build);
  expect(c.w.buildings.count).toBe(2);
 });
 it("preserves earlier paid queue priority and an intentionally created building when later Stop cancels work",()=>{
  function paid(trainFirst:boolean){
    const c=fixture(),donor=c.unit("civilian",2.5,13.5),camp=c.building("war_camp",16,16);
    const wood=registry.resources.types.findIndex(r=>r.id==="wood");
    c.w.players.stock[wood]=registry.buildingsById.get("dwelling")!.cost.wood-1;
    c.economy.carryAmount[donor]=1;c.economy.carryResource[donor]=wood;
    c.economy.lastSiteX[donor]=fx(18);c.economy.lastSiteY[donor]=fx(18);
    c.queue({type:"deliver",playerId:0,tick:0,entityIds:[donor],buildingSlot:c.home});
    const train:PlayerCommand={type:"train",playerId:0,tick:0,buildingSlot:camp,unitId:"bastion_swordsman"};
    const build:PlayerCommand={type:"build",playerId:0,tick:0,entityIds:[c.civ],buildingId:"dwelling",x:fx(12),y:fx(12)};
    if(trainFirst){c.queue(train);c.queue(stop(c.civ));c.queue(build);}
    else {c.queue(build);c.queue(stop(c.civ));c.queue(train);}
    c.tick();expect(c.economy.carryAmount[donor]).toBe(0);
    return {c,camp};
  }
  const first=paid(true);
  expect(first.c.w.buildings.queueCount[first.camp]).toBe(1);expect(first.c.w.buildings.count).toBe(2);expect(first.c.e.orderType[first.c.civ]).toBe(ORDER_NONE);
  const second=paid(false);
  expect(second.c.w.buildings.queueCount[second.camp]).toBe(0);expect(second.c.w.buildings.count).toBe(3);expect(second.c.e.orderType[second.c.civ]).toBe(ORDER_NONE);
 });
 it("invalid paid construction does not discard an earlier valid movement",()=>{
  const c=fixture();c.queue(move(c.civ));c.queue({type:"build",playerId:0,tick:0,entityIds:[c.civ],buildingId:"dwelling",x:fx(3),y:fx(12)});
  c.tick();expect(c.e.orderType[c.civ]).toBe(ORDER_MOVE);expect(c.w.buildings.count).toBe(1);
 });
 it("keeps the historic phase result for an unmarked old replay or save",()=>{
  const c=fixture(false);c.queue(move(c.civ));c.queue(gather(c));c.tick();
  expect(c.e.orderType[c.civ]).toBe(ORDER_MOVE);
  expect(c.w.resourceSites.gatherers[c.site]).toBe(1);
 });
 it("does not consume future orders while resolving a contested group",()=>{
  const c=fixture();c.queue(move(c.civ));c.queue(gather(c));c.queue({...stop(c.civ),tick:10});c.tick();
  expect(c.e.orderType[c.civ]).toBe(OrderKind.Gather);
  expect(c.w.commandQueue.count).toBe(1);expect(c.w.commandQueue.commands[0]!.tick).toBe(10);
 });
 it("native worker runtime applies two rapid command messages and restores the pending queue",()=>{
  const make=()=>{const lobby=defaultSkirmishLobbyConfig(registry,19);lobby.mapTypeId="great_plains";lobby.mapSizeId="tiny";lobby.gameplayRulesVersion=2;return createDawnRuntime(registry,19,2,{lobby});};
  const a=make(),b=make(),{world:w,economy}=a,e=w.entities;
  expect(usesCorrectedGameplayRules(w)).toBe(true);
  const worker=Array.from({length:e.count},(_,i)=>i).find(i=>e.alive[i]&&e.owner[i]===0&&registry.units[e.typeIndex[i]!]?.id==="civilian")!;
  const site=Array.from({length:w.resourceSites.count},(_,i)=>i).find(i=>{const box=availableSite(economy,i,0);return box&&workPoint(w,worker,box,false);})!;
  expect(site).toBeGreaterThanOrEqual(0);
  expect(enqueueCommand(w,move(worker)).ok).toBe(true);
  expect(enqueueCommand(w,{type:"gather",playerId:0,tick:0,entityIds:[worker],siteId:site}).ok).toBe(true);
  restoreDawnGame(b,serializeSimWorld(w),saveHistory(a));
  for(let i=0;i<30;i++){stepDawnRuntime(a,"none");stepDawnRuntime(b,"none");expect(computeSimStateHash64(a.world)).toBe(computeSimStateHash64(b.world));}
  expect(e.orderTarget[worker]).toBe(site);expect(economy.assignedSite[worker]).toBe(site);
 });
 it("a pending saved mixed-order queue gives the same results after cold restore",()=>{
  const a=fixture(),b=fixture();a.queue(move(a.civ));a.queue(gather(a));deserializeSimWorld(serializeSimWorld(a.w),b.w);
  for(let i=0;i<60;i++){a.tick();b.tick();expect(computeSimStateHash64(a.w)).toBe(computeSimStateHash64(b.w));}
 });
});
