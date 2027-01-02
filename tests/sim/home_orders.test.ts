import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {fxFromJsonNumber as fx} from "../../src/sim/math/fixed";
import {attachCombatPathing,spawnCatalogUnit} from "../../src/sim/pathing";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {decodeReplay,encodeReplay,playReplay} from "../../src/sim/serialization/replay";
import {bindLobbyMatch,getLobbyMatch} from "../../src/sim/serialization/matchRules";
import {createDawnRuntime,restoreDawnGame,stepDawnRuntime} from "../../src/sim/simWorker";
import {stepMatch} from "../../src/sim/step";
import {killBuilding} from "../../src/sim/systems/casualties";
import {dropoffBonusPct} from "../../src/sim/systems/gather";
import {playerReport} from "../../src/sim/world/playerLedger";
import {completeBuilding,placeBuildingFoundation} from "../../src/sim/world/placement";
import {embarked,fortTarget} from "../../src/sim/world/navalOrders";
import {OrderKind,SiteKind,wrapEconomySession} from "../../src/sim/world/session";
import {FOG_VISIBLE} from "../../src/sim/pathing/session";
import {BuildingFlag,EntityFlag,computeSimStateHash64,createSimWorld,deserializeSimWorld,enqueueCommand,serializeSimWorld,spawnResourceSite} from "../../src/sim/worldState";
import type {PlayerCommand} from "../../src/sim/types";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
type Order=PlayerCommand extends infer T?T extends PlayerCommand?Omit<T,"tick"|"playerId">:never:never;
function fixture(marked=true,age=1){
 const world=createSimWorld({registry,seed:981,playerCount:2});
 const session=attachCombatPathing(world,registry,{width:40,height:40,docs}),economy=wrapEconomySession(world,registry);
 const lobby=defaultSkirmishLobbyConfig(registry,981);lobby.gameplayRulesVersion=2;
 if(marked)lobby.homeOrdersVersion=1;else delete lobby.homeOrdersVersion;
 bindLobbyMatch(world,lobby);
 world.players.age.fill(age);world.players.stock.fill(5000);world.players.popCap.fill(200);
 function place(id:string,x:number,y:number,owner=0){
  const made=placeBuildingFoundation(economy,owner,id,x,y);
  expect(made.ok).toBe(true);completeBuilding(economy,made.slot!);return made.slot!;
 }
 const home=place("home_base",10,10),enemy=place("home_base",30,30,1);
 function unit(x:number,y:number){
  const i=spawnCatalogUnit(session,{contentId:"civilian",owner:0,x:fx(x),y:fx(y)});
  world.players.pop[0]=world.players.pop[0]!+1;return i;
 }
 const site=spawnResourceSite(world,{resourceIndex:0,tileX:17,tileY:12,remaining:3000});
 world.match.siteKind[site]=SiteKind.Forage;world.match.occupied[12*40+17]=1;
 session.fog[0]!.fill(FOG_VISIBLE);
 session.grid.syncFromTileMap(economy.map);
 const e=world.entities,b=world.buildings,m=world.match;
 const ticks=(n:number)=>{for(let i=0;i<n;i++)stepMatch(economy,{aiMode:"none"});};
 const order=(cmd:Order,playerId=0)=>enqueueCommand(world,{...cmd,playerId,tick:world.tick} as PlayerCommand);
 const act=(cmd:Order,playerId=0)=>{expect(order(cmd,playerId).ok).toBe(true);ticks(1);};
 const report=()=>playerReport(economy).workshops[home]!;
 const train=()=>{const before=e.count;act({type:"train",buildingSlot:home,unitId:"civilian"});
  for(let i=0;i<2000&&e.count===before;i++)ticks(1);
  expect(e.count).toBe(before+1);return before;};
 return {world,session,economy,home,enemy,site,e,b,m,ticks,order,act,unit,place,report,train};
}

describe("versioned Home Base civilian orders",()=>{
 it.each([1,18])("actual generated Age %i opening pays for new civilian, banks real stock, then restores toggle",age=>{
   const lobby=defaultSkirmishLobbyConfig(registry,37);
   Object.assign(lobby,{mapTypeId:age===1?"river_valley":"inland_sea",mapSizeId:"tiny",startAge:age,endAge:18,gameplayRulesVersion:2,homeOrdersVersion:1});
   const rt=createDawnRuntime(registry,37,2,{lobby}),{world,economy}=rt;
   const home=Array.from({length:world.buildings.count},(_,i)=>i).find(i=>world.buildings.alive[i]&&world.buildings.owner[i]===0&&registry.buildings[world.buildings.typeIndex[i]!]?.id==="home_base")!;
   expect(home).toBeDefined();stepDawnRuntime(rt,"none");
   expect(enqueueCommand(world,{type:"autoGather",buildingSlot:home,enabled:true,playerId:0,tick:world.tick}).ok).toBe(true);
   stepDawnRuntime(rt,"none");
   const before=world.entities.count,pop=world.players.pop[0];
   expect(enqueueCommand(world,{type:"train",buildingSlot:home,unitId:"civilian",playerId:0,tick:world.tick}).ok).toBe(true);
   for(let i=0;i<2000&&world.entities.count===before;i++)stepDawnRuntime(rt,"none");
   expect(world.entities.count).toBe(before+1);expect(world.players.pop[0]).toBe(pop!+1);
   expect(economy.assignedSite[before]).toBeGreaterThanOrEqual(0);
   let delivered=0;economy.onDeposit=(player,_resource,n)=>{if(player===0)delivered+=n;};
   for(let i=0;i<950&&!delivered;i++)stepDawnRuntime(rt,"none");
   expect(delivered).toBeGreaterThan(0);
   const restored=createDawnRuntime(registry,37,2,{lobby});
   restoreDawnGame(restored,serializeSimWorld(world));
   expect(playerReport(restored.economy).workshops[home]?.autoGather).toBe(true);
   expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(world));
 });

 it("native v6 replay reconstructs all three new commands and exact populated resident slot",()=>{
   const lobby=defaultSkirmishLobbyConfig(registry,47);
   Object.assign(lobby,{mapTypeId:"river_valley",mapSizeId:"tiny",startAge:1,endAge:18,gameplayRulesVersion:2,homeOrdersVersion:1});
   const rt=createDawnRuntime(registry,47,2,{lobby}),{world,economy}=rt;
   const home=Array.from({length:world.buildings.count},(_,i)=>i).find(i=>world.buildings.alive[i]&&world.buildings.owner[i]===0&&registry.buildings[world.buildings.typeIndex[i]!]?.id==="home_base")!;
   const resident=Array.from({length:world.entities.count},(_,i)=>i).find(i=>world.entities.alive[i]&&world.entities.owner[i]===0&&registry.units[world.entities.typeIndex[i]!]?.id==="civilian")!;
   const commands:PlayerCommand[]=[];
   function act(cmd:Order){
     const full={...cmd,playerId:0,tick:world.tick} as PlayerCommand;
     commands.push(full);expect(enqueueCommand(world,full).ok).toBe(true);stepDawnRuntime(rt,"none");
   }
   act({type:"autoGather",buildingSlot:home,enabled:true});
   act({type:"rally",buildingSlot:home,x:fx(5.5),y:fx(5.5)});
   act({type:"clearRally",buildingSlot:home});
   act({type:"populate",buildingSlot:home,entityIds:[resident]});
   for(let i=0;i<500&&!embarked(world.entities,resident);i++)stepDawnRuntime(rt,"none");
   expect(embarked(world.entities,resident)).toBe(true);
   const restored=createDawnRuntime(registry,47,2,{lobby});
   restoreDawnGame(restored,serializeSimWorld(world));
   expect(embarked(restored.world.entities,resident)).toBe(true);
   expect(restored.world.entities.hp[resident]).toBe(world.entities.hp[resident]);
   expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(world));
   act({type:"releaseResidents",buildingSlot:home});
   expect(world.entities.alive[resident]).toBe(1);
   expect(playerReport(economy).workshops[home]?.lastRelease).toMatchObject({released:1,remaining:0});
   const replay={header:{seed:world.seed,playerCount:world.players.count,mapTypeId:world.match.mapTypeId,mapSizeId:world.match.mapSizeId,
      popCap:world.match.lobbyPopCap,durationTicks:world.tick,lobby:getLobbyMatch(world)!.config},commands};
   const bytes=encodeReplay(replay),decoded=decodeReplay(bytes);
   expect(decoded.commands).toEqual(commands);
   expect(playReplay(registry,decoded).hash).toBe(computeSimStateHash64(world));
 });
 it.each([1,18])("Age %i: toggle default-off, paid recruit dispatch, manual rally wins, clear and disable",age=>{
  const f=fixture(true,age),existing=f.unit(4.5,4.5);
  expect(f.report().autoGather).toBe(false);
  const idle=f.train();expect(f.e.orderType[idle]).toBe(OrderKind.None);
  f.act({type:"autoGather",buildingSlot:f.home,enabled:true});
  expect(f.report().autoGather).toBe(true);
  const auto=f.train();expect(f.e.orderType[auto]).toBe(OrderKind.Gather);
  expect(f.m.assignedSite[auto]).toBe(f.site);
  expect(f.e.orderType[existing]).toBe(OrderKind.None);
  f.act({type:"rally",buildingSlot:f.home,x:fx(5.5),y:fx(12.5)});
  const manual=f.train();expect(f.e.orderType[manual]).toBe(OrderKind.Move);
  expect(f.m.assignedSite[manual]).toBe(-1);
  f.act({type:"clearRally",buildingSlot:f.home});
  expect(f.report().rally).toBeUndefined();expect(f.report().autoGather).toBe(true);
  expect(f.m.rallyX[f.home]).toBe(-1);expect(f.m.rallyY[f.home]).toBe(-1);
  const auto2=f.train();expect(f.m.assignedSite[auto2]).toBe(f.site);
  f.act({type:"autoGather",buildingSlot:f.home,enabled:false});
  expect(f.report().autoGather).toBe(false);
  expect(f.e.orderType[f.train()]).toBe(OrderKind.None);
 });
 it("no valid gathering source leaves a paid recruit idle, other resident buildings remain unchanged",()=>{
  const f=fixture();
  f.world.resourceSites.remaining[f.site]=0;
  f.act({type:"autoGather",buildingSlot:f.home,enabled:true});
  const idle=f.train();expect(f.e.orderType[idle]).toBe(OrderKind.None);
  expect(f.m.assignedSite[idle]).toBe(-1);
  const outpost=f.place("supply_outpost",21,15),worker=f.unit(20.5,16.5);
  f.act({type:"populate",buildingSlot:outpost,entityIds:[worker]});
  for(let i=0;i<100&&f.e.alive[worker];i++)f.ticks(1);
  expect(f.m.populated[outpost]).toBe(1);expect(embarked(f.e,worker)).toBe(false);
  f.act({type:"releaseResidents",buildingSlot:outpost});
  expect(f.e.alive[worker]).toBe(0);expect(f.m.populated[outpost]).toBe(1);
  expect(playerReport(f.economy).workshops[outpost]?.autoGather).toBeUndefined();
 });
 it("valid owned production rally can clear without changing foreign or other building settings",()=>{
  const f=fixture(),camp=f.place("war_camp",21,15);
  f.act({type:"rally",buildingSlot:camp,x:fx(20),y:fx(20)});
  f.act({type:"clearRally",buildingSlot:camp});expect(f.m.rallyX[camp]).toBe(-1);
  f.act({type:"autoGather",buildingSlot:camp,enabled:true});
  f.act({type:"autoGather",buildingSlot:f.enemy,enabled:true});
  expect(f.b.stateFlags[camp]!&BuildingFlag.AutoGather).toBe(0);
  expect(f.b.stateFlags[f.enemy]!&BuildingFlag.AutoGather).toBe(0);
 });
 it("preserves actual wounded loaded resident and exact save hash, repeated settle/release never creates stock or pop",()=>{
  const f=fixture(),u=f.unit(11.5,9.5),hp=f.e.hp[u]=17;
  f.m.carryAmount[u]=7;f.m.carryResource[u]=0;
  const pop=f.world.players.pop[0],stock=Array.from(f.world.players.stock);
  const settle=()=>{f.act({type:"populate",buildingSlot:f.home,entityIds:[u]});for(let i=0;i<100&&!embarked(f.e,u);i++)f.ticks(1);expect(embarked(f.e,u)).toBe(true);};
  settle();expect(f.m.populated[f.home]).toBe(1);expect(dropoffBonusPct(f.economy,f.home)).toBe(2);
  expect(f.e.stateFlags[u]!&EntityFlag.HomeResident).not.toBe(0);expect(f.e.orderTarget[u]).toBe(fortTarget(f.home));
  f.act({type:"autoGather",buildingSlot:f.home,enabled:true});
  const restored=fixture();deserializeSimWorld(serializeSimWorld(f.world),restored.world,registry,true);
  expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(f.world));
  expect(restored.e.hp[u]).toBe(hp);expect(restored.m.carryAmount[u]).toBe(7);
  for(let i=0;i<2;i++){
   f.act({type:"releaseResidents",buildingSlot:f.home});
   expect(f.e.alive[u]).toBe(1);expect(f.e.hp[u]).toBe(hp);expect(f.m.carryAmount[u]).toBe(7);
   expect(f.e.orderType[u]).toBe(OrderKind.None);expect(f.m.populated[f.home]).toBe(0);
   expect(f.report().lastRelease).toMatchObject({released:1,remaining:0,releasedSlots:[u]});
   expect(dropoffBonusPct(f.economy,f.home)).toBe(0);expect(f.world.players.pop[0]).toBe(pop);
   expect(Array.from(f.world.players.stock)).toEqual(stock);
   if(i===0)settle();
  }
  f.act({type:"releaseResidents",buildingSlot:f.home});expect(f.report().lastRelease).toMatchObject({released:0,remaining:0,releasedSlots:[]});
  expect(f.world.players.pop[0]).toBe(pop);
 });
 it("group Ungarrison releases preserved residents onto distinct free exits, without population growth",()=>{
  const f=fixture(),ids=[f.unit(10.5,9.5),f.unit(11.5,9.5),f.unit(12.5,9.5)];
  f.act({type:"populate",buildingSlot:f.home,entityIds:ids});
  for(let i=0;i<100&&f.m.populated[f.home]!==ids.length;i++)f.ticks(1);
  expect(f.m.populated[f.home]).toBe(3);
  const pop=f.world.players.pop[0];
  f.act({type:"releaseResidents",buildingSlot:f.home});
  expect(f.report().lastRelease).toMatchObject({released:3,remaining:0,releasedSlots:ids});
  expect(new Set(ids.map(i=>[f.e.posX[i],f.e.posY[i]].join(","))).size).toBe(3);
  expect(ids.every(i=>f.e.alive[i]&&f.e.orderType[i]===OrderKind.None)).toBe(true);
  expect(f.world.players.pop[0]).toBe(pop);
 });
 it("leaves blocked residents housed; one physically vacant rim releases one actor, then destruction clears remaining once",()=>{
  const f=fixture(),a=f.unit(10.5,9.5),b=f.unit(11.5,9.5);
  f.act({type:"populate",buildingSlot:f.home,entityIds:[a,b]});
  for(let i=0;i<100&&f.m.populated[f.home]!==2;i++)f.ticks(1);
  expect(f.m.populated[f.home]).toBe(2);
  for(let n=0;n<4;n++){
   for(const [x,y] of [[10+n,9],[10+n,14],[9,10+n],[14,10+n]] as const)if(x!==10||y!==9)f.place("palisade_wall",x,y);
  }
  const blocker=f.unit(10.5,9.5);f.session.grid.syncFromTileMap(f.economy.map);
  f.act({type:"releaseResidents",buildingSlot:f.home});expect(f.report().lastRelease).toMatchObject({released:0,remaining:2,releasedSlots:[]});
  f.e.posX[blocker]=fx(4.5);f.e.posY[blocker]=fx(4.5);
  f.act({type:"releaseResidents",buildingSlot:f.home});expect(f.report().lastRelease).toMatchObject({released:1,remaining:1,releasedSlots:[a]});
  expect(f.e.alive[a]).toBe(1);expect(embarked(f.e,b)).toBe(true);
  const pop=f.world.players.pop[0]!;killBuilding(f.session,f.home);
  expect(f.world.players.pop[0]).toBe(pop-1);expect(f.m.populated[f.home]).toBe(0);
  expect(embarked(f.e,b)).toBe(false);expect(f.e.hp[b]).toBe(0);
 });
 it("destroying Home Base does not kill a still inbound civilian or leave its order linked",()=>{
  const f=fixture(),worker=f.unit(4.5,4.5);
  f.act({type:"populate",buildingSlot:f.home,entityIds:[worker]});
  expect(f.e.orderType[worker]).toBe(OrderKind.Populate);
  expect(f.m.populated[f.home]).toBe(0);
  const pop=f.world.players.pop[0];
  killBuilding(f.session,f.home);
  expect(f.e.alive[worker]).toBe(1);expect(f.e.orderType[worker]).toBe(OrderKind.None);
  expect(f.e.orderTarget[worker]).toBe(-1);expect(f.world.players.pop[0]).toBe(pop);
 });
 it("unmarked old game retains anonymous settlement and lacks new controls",()=>{
  const f=fixture(false),u=f.unit(11.5,9.5);
  expect(f.report().autoGather).toBeUndefined();
  f.act({type:"populate",buildingSlot:f.home,entityIds:[u]});
  for(let i=0;i<100&&f.e.alive[u];i++)f.ticks(1);
  expect(f.e.alive[u]).toBe(0);expect(embarked(f.e,u)).toBe(false);expect(f.m.populated[f.home]).toBe(1);
  f.act({type:"releaseResidents",buildingSlot:f.home});
  f.act({type:"autoGather",buildingSlot:f.home,enabled:true});
  expect(f.m.populated[f.home]).toBe(1);expect(f.e.alive[u]).toBe(0);
  expect(f.b.stateFlags[f.home]!&BuildingFlag.AutoGather).toBe(0);expect(f.report().autoGather).toBeUndefined();
 });
});
