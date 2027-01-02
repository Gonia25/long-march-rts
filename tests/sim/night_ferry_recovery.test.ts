import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {fxFromJsonNumber as fx} from "../../src/sim/math/fixed";
import {attachCombatPathing,spawnCatalogUnit} from "../../src/sim/pathing";
import {createSimWorld,enqueueCommand,serializeSimWorld,deserializeSimWorld,computeSimStateHash64} from "../../src/sim/worldState";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {bindLobbyMatch,getLobbyMatch} from "../../src/sim/serialization/matchRules";
import {wrapEconomySession} from "../../src/sim/world/session";
import {Terrain} from "../../src/sim/world/tileMap";
import {createDawnRuntime,stepDawnRuntime} from "../../src/sim/simWorker";
import {waterRoutes} from "../../src/sim/pathing/domainRoutes";
import {regionAt} from "../../src/sim/pathing/regions";
import {openTile} from "../../src/sim/pathing/perimeter";
import {stepMatch} from "../../src/sim/step";
import {placeBuildingFoundation} from "../../src/sim/world/placement";
import {cargoCount} from "../../src/sim/systems/ferries";
import {NavalOrder} from "../../src/sim/world/navalOrders";
import {localAbilityResult} from "../../src/sim/systems/eraActions";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
function channel(corrected=true){
 const w=createSimWorld({registry,seed:901,playerCount:2});
 const session=attachCombatPathing(w,registry,{width:40,height:40,docs}),economy=wrapEconomySession(w,registry);
 const lobby=defaultSkirmishLobbyConfig(registry,901);lobby.startAge=2;lobby.endAge=18;
 delete lobby.homeOrdersVersion;if(corrected)lobby.gameplayRulesVersion=2;else delete lobby.gameplayRulesVersion;bindLobbyMatch(w,lobby);
 w.players.age.fill(2);w.players.stock.fill(2000);w.players.popCap.fill(200);
 const {entities:e,match:m}=w;
 for(let y=0;y<40;y++)for(let x=12;x<14;x++)m.tiles[y*40+x]=Terrain.Water;
 const unit=(id:string,x:number,y:number)=>{const slot=spawnCatalogUnit(session,{contentId:id,owner:0,x:fx(x+.5),y:fx(y+.5)});w.players.pop[0]=w.players.pop[0]!+registry.unitsById.get(id)!.pop;return slot;};
 const tick=(n=1)=>{for(let i=0;i<n;i++)stepMatch(economy,{aiMode:"none"});};
 return {w,e,m,session,economy,unit,tick};
}
function stage(corrected=true){
 const c=channel(corrected),{w,e,m,unit,tick,economy}=c,ship=unit("log_ferry",12,5),passenger=unit("civilian",11,5);
 m.carryResource[passenger]=1;m.carryAmount[passenger]=7;e.hp[passenger]=11;
 expect(enqueueCommand(w,{type:"embark",playerId:0,tick:w.tick,entityIds:[passenger],transport:ship}).ok).toBe(true);
 tick(1);expect(cargoCount(economy,ship)).toBe(1);
 expect(enqueueCommand(w,{type:"land",playerId:0,tick:w.tick,transport:ship,x:fx(14),y:fx(20)}).ok).toBe(true);
 tick(1);expect(e.orderType[ship]).toBe(NavalOrder.Land);
 expect(e.orderX[ship]!>>16).toBe(13);expect(e.orderY[ship]!>>16).toBe(20);
 return {...c,ship,passenger};
}
describe("active ferry landing after a real legal shore construction",()=>{
 it("continues to a reachable same-bank alternative after the reserved slip is blocked",()=>{
  const c=stage(),{w,e,m,economy,tick,ship,passenger}=c;
  const population=w.players.pop[0],dock=placeBuildingFoundation(economy,0,"dockyard",11,19);
  expect(dock.ok).toBe(true);
  expect(m.occupied[20*40+13]).toBe(1);expect(m.occupied[20*40+14]).toBe(0);
  tick();expect(e.orderType[ship]).toBe(NavalOrder.Land);expect(e.orderY[ship]!>>16).toBe(18);
  const resumed=channel();deserializeSimWorld(serializeSimWorld(w),resumed.w,registry);
  attachCombatPathing(resumed.w,registry,{width:40,height:40,docs});bindLobbyMatch(resumed.w,getLobbyMatch(w)!.config);
  tick(250);resumed.tick(250);expect(computeSimStateHash64(resumed.w)).toBe(computeSimStateHash64(w));
  expect(cargoCount(economy,ship)).toBe(0);expect(e.alive[passenger]).toBe(1);expect(e.posX[passenger]!>>16).toBeGreaterThanOrEqual(14);
  expect(e.hp[passenger]).toBe(11);expect(m.carryAmount[passenger]).toBe(7);expect(w.players.pop[0]).toBe(population);
 });
 it("retains cargo and reports an explicit blocked landing when the original beach itself is covered",()=>{
  const c=stage(),{w,e,economy,tick,ship,passenger}=c;
  expect(placeBuildingFoundation(economy,0,"dockyard",12,19).ok).toBe(true);
  tick(1);expect(e.orderType[ship]).toBe(0);expect(cargoCount(economy,ship)).toBe(1);expect(e.alive[passenger]).toBe(0);
  expect(localAbilityResult(w)?.text).toContain("Landing blocked");
 });
 it("preserves historic landing cancellation for an unmarked old match",()=>{
  const {e,economy,tick,ship,passenger}=stage(false);
  expect(placeBuildingFoundation(economy,0,"dockyard",11,19).ok).toBe(true);
  tick(250);expect(e.orderType[ship]).toBe(0);expect(cargoCount(economy,ship)).toBe(1);expect(e.alive[passenger]).toBe(0);
 });
});

describe("active ferry boarding after a legal construction changes the rendezvous",()=>{
 function party(corrected=true){
  const c=channel(corrected),{w,e,m,unit,tick,economy}=c,ship=unit("log_ferry",12,5),passenger=unit("civilian",11,20);
  m.carryResource[passenger]=1;m.carryAmount[passenger]=7;e.hp[passenger]=11;
  expect(enqueueCommand(w,{type:"embark",playerId:0,tick:w.tick,entityIds:[passenger],transport:ship}).ok).toBe(true);
  tick();expect(e.orderType[passenger]).toBe(NavalOrder.Embark);expect(cargoCount(economy,ship)).toBe(0);
  expect(e.orderY[passenger]!>>16).toBe(5);return {...c,ship,passenger};
 }
 it("recovers a waiting ferry covered by a legal dock and still boards the walking passenger",()=>{
  const {e,m,economy,tick,ship,passenger}=party();
  expect(placeBuildingFoundation(economy,0,"dockyard",11,4).ok).toBe(true);
  expect(m.occupied[5*40+12]).toBe(1);
  tick();expect(e.orderType[passenger]).toBe(NavalOrder.Embark);
  expect(m.occupied[(e.posY[ship]!>>16)*40+(e.posX[ship]!>>16)]).toBe(0);
  tick(250);expect(cargoCount(economy,ship)).toBe(1);expect(e.orderType[passenger]).toBe(NavalOrder.Embarked);
  expect(e.hp[passenger]).toBe(11);expect(m.carryAmount[passenger]).toBe(7);
 });
 it("moves a ferry to the passenger's reachable bank segment after a real wall line separates the original beach",()=>{
  const c=party(),{w,e,economy,tick,ship,passenger}=c;
  w.players.age.fill(6);
  for(let x=0;x<12;x++)expect(placeBuildingFoundation(economy,0,"stone_wall",x,12).ok).toBe(true);
  tick();expect(e.orderType[passenger]).toBe(NavalOrder.Embark);expect(e.orderY[passenger]!>>16).toBeGreaterThan(12);
  const resumed=channel();deserializeSimWorld(serializeSimWorld(w),resumed.w,registry);
  attachCombatPathing(resumed.w,registry,{width:40,height:40,docs});bindLobbyMatch(resumed.w,getLobbyMatch(w)!.config);
  tick(250);resumed.tick(250);expect(computeSimStateHash64(resumed.w)).toBe(computeSimStateHash64(w));
  expect(cargoCount(economy,ship)).toBe(1);expect(e.orderType[passenger]).toBe(NavalOrder.Embarked);
 });
 it("cancels the walking boarding party when the player presses Stop on a waiting ferry",()=>{
  const {w,e,tick,ship,passenger,economy}=party();
  expect(e.orderType[ship]).toBe(0);
  expect(enqueueCommand(w,{type:"stop",playerId:0,tick:w.tick,entityIds:[ship]}).ok).toBe(true);
  tick();expect(e.orderType[passenger]).toBe(0);expect(cargoCount(economy,ship)).toBe(0);
 });
 it("preserves already embarked cargo when Stop cancels a second walking party",()=>{
  const {w,e,m,economy,unit,tick,ship,passenger}=stage();
  // The committed landing is replaced by another embark order.
  const walking=unit("civilian",11,20);expect(enqueueCommand(w,{type:"embark",playerId:0,tick:w.tick,entityIds:[walking],transport:ship}).ok).toBe(true);
  tick();expect(e.orderType[walking]).toBe(NavalOrder.Embark);
  expect(enqueueCommand(w,{type:"stop",playerId:0,tick:w.tick,entityIds:[ship]}).ok).toBe(true);
  tick();expect(e.orderType[walking]).toBe(0);expect(cargoCount(economy,ship)).toBe(1);
  expect(e.orderType[passenger]).toBe(NavalOrder.Embarked);expect(m.carryAmount[passenger]).toBe(7);
 });
 it("ordinary unblocked boarding remains bit-identical against old rules",()=>{
  const a=party(true),b=party(false);
  for(let i=0;i<180;i++){a.tick();b.tick();expect(computeSimStateHash64(a.w)).toBe(computeSimStateHash64(b.w));}
  expect(cargoCount(a.economy,a.ship)).toBe(1);
 });
 it("retains the reachable existing party and explicitly releases a member cut off by a wall",()=>{
  const c=channel(),{w,e,economy,unit,tick}=c,ship=unit("log_ferry",12,5),above=unit("civilian",7,8),below=unit("civilian",11,20);
  expect(enqueueCommand(w,{type:"embark",playerId:0,tick:w.tick,entityIds:[above,below],transport:ship}).ok).toBe(true);
  tick();expect(e.orderType[above]).toBe(NavalOrder.Embark);expect(e.orderType[below]).toBe(NavalOrder.Embark);
  w.players.age.fill(6);for(let x=0;x<12;x++)expect(placeBuildingFoundation(economy,0,"stone_wall",x,12).ok).toBe(true);
  tick();expect(e.orderType[above]).toBe(NavalOrder.Embark);expect(e.orderType[below]).toBe(0);expect(localAbilityResult(w)?.text).toContain("cut off");
  tick(150);expect(cargoCount(economy,ship)).toBe(1);expect(e.orderType[above]).toBe(NavalOrder.Embarked);expect(e.alive[below]).toBe(1);
 });
 it("does not revive a player-cancelled ferry rendezvous",()=>{
  const {w,e,tick,ship,passenger,economy}=party();
  expect(enqueueCommand(w,{type:"stop",playerId:0,tick:w.tick,entityIds:[ship]}).ok).toBe(true);
  // A move to a distinct shore is an explicit departure, not a terrain repair.
  expect(enqueueCommand(w,{type:"move",playerId:0,tick:w.tick,entityIds:[ship],x:fx(13.5),y:fx(25.5)}).ok).toBe(true);
  tick(50);expect(e.orderType[passenger]).toBe(0);expect(cargoCount(economy,ship)).toBe(0);
 });
});

it("embarks and unloads through the normal generated River Valley worker runtime",()=>{
 const lobby=defaultSkirmishLobbyConfig(registry,19);lobby.startAge=2;lobby.endAge=18;lobby.mapTypeId="river_valley";lobby.mapSizeId="tiny";lobby.gameplayRulesVersion=2;
 const a=createDawnRuntime(registry,19,2,{lobby}),{world:w,economy,session}=a,e=w.entities;
 const water=waterRoutes(w),sides=[[1,0],[-1,0],[0,1],[0,-1]] as const,shore:{wx:number;wy:number;x:number;y:number}[]=[];
 for(let y=2;y<water.height-2;y++)for(let x=2;x<water.width-2;x++){
  if(!water.isWalkable(x,y,0))continue;
  for(const [dx,dy] of sides)if(openTile(w,x+dx,y+dy))shore.push({wx:x,wy:y,x:x+dx,y:y+dy});
 }
 const from=shore.find(p=>p.wx>10&&p.wy>10)!;expect(from).toBeDefined();
 const area=regionAt(water,0,from.wx,from.wy)!;
 const to=shore.find(p=>area.labels[water.index(p.wx,p.wy)]===area.tag&&Math.hypot(p.wx-from.wx,p.wy-from.wy)>=5&&Math.hypot(p.wx-from.wx,p.wy-from.wy)<=12)!;expect(to).toBeDefined();
 const ship=spawnCatalogUnit(session,{contentId:"log_ferry",owner:0,x:fx(from.wx+.5),y:fx(from.wy+.5)}),passenger=spawnCatalogUnit(session,{contentId:"civilian",owner:0,x:fx(from.x+.5),y:fx(from.y+.5)});
 w.players.pop[0]=w.players.pop[0]!+registry.unitsById.get("log_ferry")!.pop+registry.unitsById.get("civilian")!.pop;
 expect(enqueueCommand(w,{type:"embark",playerId:0,tick:w.tick,entityIds:[passenger],transport:ship}).ok).toBe(true);
 for(let i=0;i<20&&cargoCount(economy,ship)===0;i++)stepDawnRuntime(a,"none");
 expect(cargoCount(economy,ship)).toBe(1);
 expect(enqueueCommand(w,{type:"land",playerId:0,tick:w.tick,transport:ship,x:fx(to.x),y:fx(to.y)}).ok).toBe(true);
 for(let i=0;i<300&&cargoCount(economy,ship)>0;i++)stepDawnRuntime(a,"none");
 expect(cargoCount(economy,ship)).toBe(0);
 expect(e.alive[passenger]).toBe(1);expect(Math.hypot((e.posX[passenger]!>>16)-to.x,(e.posY[passenger]!>>16)-to.y)).toBeLessThanOrEqual(2);
});
