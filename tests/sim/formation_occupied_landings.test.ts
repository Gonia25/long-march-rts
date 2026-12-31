import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { SCALE } from "../../src/sim/math/fixed";
import { createSimWorld, deserializeSimWorld, enqueueCommand, serializeSimWorld } from "../../src/sim/worldState";
import { attachCombatPathing, spawnCatalogUnit, stepPathing } from "../../src/sim/pathing";
import { ORDER_NONE } from "../../src/sim/pathing/session";
import { stepAttackMove } from "../../src/sim/systems/attackMove";
import { duelFingerprint } from "../../src/sim/serialization/duelTape";
import { bindLobbyMatch } from "../../src/sim/serialization/matchRules";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync(`data/${name}`,"utf8"))])) as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
const fx=(x:number)=>Math.round(x*SCALE);
function blank(){const world=createSimWorld({seed:321,playerCount:2,registry});world.players.age[0]=6;world.players.age[1]=6;const session=attachCombatPathing(world,registry,{width:96,height:96,docs});return{world,session};}
function stage(n:number,stationary:number,opposing=0){
 const {world,session}=blank(),types=["bastion_swordsman","heavy_crossbow","bastion_knight","trebuchet","hero_a6","civilian"];
 const spawn=(id:string,x:number,y:number)=>spawnCatalogUnit(session,{owner:0,contentId:id,x:fx(x+.5),y:fx(y+.5)});
 const ids=Array.from({length:n},(_,i)=>spawn(types[i%6]!,36-Math.floor(i/6),45+i%6));
 const other=Array.from({length:opposing},(_,i)=>spawn(types[i%6]!,60+Math.floor(i/6),45+i%6));
 const held=Array.from({length:stationary},(_,i)=>spawn("clubman",68+Math.floor(i/6)-Math.floor(stationary/12),45+i%6));
 expect(enqueueCommand(world,{type:"move",tick:0,playerId:0,entityIds:ids,x:fx(68),y:fx(48)}).ok).toBe(true);
 if(other.length)expect(enqueueCommand(world,{type:"move",tick:0,playerId:0,entityIds:other,x:fx(28),y:fx(48)}).ok).toBe(true);
 return{world,session,ids,held,other};
}
function tick(world:ReturnType<typeof createSimWorld>){stepAttackMove(world);stepPathing(world);world.tick++;}
describe("crowded formation landing allocation",()=>{
 it("assigns clear landing cells around idle friendly ranks and reaches all 48 positions",()=>{
  const {world,session,ids,held}=stage(48,48),e=world.entities;
  tick(world);
  for(const id of ids){const cell=world.match.formationCell[id]!;expect(cell).toBeGreaterThanOrEqual(0);const x=(cell%96+.5)*SCALE,y=(Math.floor(cell/96)+.5)*SCALE;
    for(const friend of held)expect((x-e.posX[friend]!)**2+(y-e.posY[friend]!)**2).toBeGreaterThanOrEqual((.76*SCALE)**2);
  }
  for(let t=0;t<500&&!ids.every(id=>e.orderType[id]===ORDER_NONE);t++)tick(world);
  expect(ids.every(id=>e.orderType[id]===ORDER_NONE)).toBe(true);
  expect(ids.every(id=>session.grid.isWalkable(e.posX[id]!>>16,e.posY[id]!>>16,0))).toBe(true);
  // Existing formation semantics remain: everyone reaches the rally area,
  // not a distant alternative destination or the tile under other bodies.
  expect(ids.every(id=>Math.hypot(e.posX[id]!/SCALE-68,e.posY[id]!/SCALE-48)<10)).toBe(true);
 });
 it("allocates vacant formation landings around stationary locked teammates too",()=>{
  const {world,session,ids,held}=stage(48,48),e=world.entities;
  const lobby=defaultSkirmishLobbyConfig(registry,321);
  lobby.lockTeams=true;lobby.slots[0]!.team=lobby.slots[1]!.team=1;
  bindLobbyMatch(world,lobby);
  for(const id of held)e.owner[id]=1;
  tick(world);
  for(const id of ids){const cell=world.match.formationCell[id]!;expect(cell).toBeGreaterThanOrEqual(0);const x=(cell%96+.5)*SCALE,y=(Math.floor(cell/96)+.5)*SCALE;
    for(const friend of held)expect((x-e.posX[friend]!)**2+(y-e.posY[friend]!)**2).toBeGreaterThanOrEqual((.76*SCALE)**2);
  }
  for(let t=0;t<500&&!ids.every(id=>e.orderType[id]===ORDER_NONE);t++)tick(world);
  expect(ids.every(id=>e.orderType[id]===ORDER_NONE)).toBe(true);
  expect(ids.every(id=>session.grid.isWalkable(e.posX[id]!>>16,e.posY[id]!>>16,0))).toBe(true);
 });
 it("keeps exact original open-ground and simultaneous counter-march fingerprints",()=>{
  for(const n of [48]){const r=stage(n,0);for(let t=0;t<350;t++)tick(r.world);expect(duelFingerprint(r.world)).toBe("13921005579155348227");}
  // Same-tick moving ranks are not misclassified as permanently idle.
  const r=stage(48,0,48);
  for(let t=0;t<600&&!([...r.ids,...r.other].every(id=>r.world.entities.orderType[id]===ORDER_NONE));t++)tick(r.world);
  expect([...r.ids,...r.other].every(id=>r.world.entities.orderType[id]===ORDER_NONE)).toBe(true);
 });
 it.each([6,20])("does not make marching ground ranks avoid %i overhead aircraft",count=>{
  function field(overhead:boolean){
   const r=stage(48,0);
   r.world.players.age[0]=18;
   for(let i=0;i<count;i++)spawnCatalogUnit(r.session,{owner:0,contentId:"obs_balloon",
      x:fx((overhead?53:12)+Math.floor(i/6)+.5),y:fx((overhead?45:12)+i%6+.5)});
   return r;
  }
  const expected=field(false),actual=field(true);
  for(let t=0;t<500&&!expected.ids.every(id=>expected.world.entities.orderType[id]===ORDER_NONE);t++){
   tick(expected.world);tick(actual.world);
   for(const [i,id] of actual.ids.entries()){
    const control=expected.ids[i]!;
    expect([actual.world.entities.posX[id],actual.world.entities.posY[id]],"ground path changed at tick "+t+" slot "+id)
      .toEqual([expected.world.entities.posX[control],expected.world.entities.posY[control]]);
   }
  }
  expect(actual.ids.every(id=>actual.world.entities.orderType[id]===ORDER_NONE)).toBe(true);
 });
 it.each([0,1])("allocates nonoverlapping same-rally landing slots for two independently ordered friendly ranks, second owner %i",secondOwner=>{
  const r=stage(48,0),e=r.world.entities,m=r.world.match;
  if(secondOwner===1){
   const lobby=defaultSkirmishLobbyConfig(registry,321);
   lobby.lockTeams=true;lobby.slots[0]!.team=lobby.slots[1]!.team=1;
   bindLobbyMatch(r.world,lobby);
  }
  const types=["bastion_swordsman","heavy_crossbow","bastion_knight","trebuchet","hero_a6","civilian"];
  const second=Array.from({length:48},(_,i)=>spawnCatalogUnit(r.session,{owner:secondOwner,contentId:types[i%6]!,
   x:fx(84+Math.floor(i/6)+.5),y:fx(45+i%6+.5)}));
  expect(enqueueCommand(r.world,{type:"move",playerId:secondOwner,entityIds:second,tick:0,x:fx(68),y:fx(48)}).ok).toBe(true);
  tick(r.world);
  const all=[...r.ids,...second];
  const cells=all.map(id=>m.formationCell[id]!);
  expect(cells.every(cell=>cell>=0)).toBe(true);
  expect(new Set(cells).size).toBe(all.length);
  for(let t=0;t<650&&!all.every(id=>e.orderType[id]===ORDER_NONE);t++)tick(r.world);
  expect(all.every(id=>e.orderType[id]===ORDER_NONE)).toBe(true);
  expect(new Set(all.map(id=>(e.posX[id]!>>16)+"/"+(e.posY[id]!>>16))).size).toBe(all.length);
 });
 it("uses a marching rank's earlier claimed cells after a cold save and subsequent rally order",()=>{
  const live=stage(48,0),e=live.world.entities;
  const second=Array.from({length:48},(_,i)=>spawnCatalogUnit(live.session,{owner:0,contentId:"clubman",
    x:fx(84+Math.floor(i/6)+.5),y:fx(45+i%6+.5)}));
  for(let t=0;t<40;t++)tick(live.world);
  const resumed=blank();
  deserializeSimWorld(serializeSimWorld(live.world),resumed.world,registry);
  attachCombatPathing(resumed.world,registry,{width:96,height:96,docs});
  const all=[...live.ids,...second];
  for(const w of [live.world,resumed.world]){
   expect(enqueueCommand(w,{type:"move",playerId:0,entityIds:second,tick:w.tick,x:fx(68),y:fx(48)}).ok).toBe(true);
   tick(w);
   expect(new Set(all.map(id=>w.match.formationCell[id])).size).toBe(all.length);
  }
  expect(duelFingerprint(resumed.world)).toEqual(duelFingerprint(live.world));
  for(let t=0;t<650&&!all.every(id=>e.orderType[id]===ORDER_NONE);t++){
   tick(live.world);tick(resumed.world);
   if(t%20===0)expect(duelFingerprint(resumed.world)).toEqual(duelFingerprint(live.world));
  }
  expect(all.every(id=>e.orderType[id]===ORDER_NONE)).toBe(true);
  expect(duelFingerprint(resumed.world)).toEqual(duelFingerprint(live.world));
 });
 it("keeps the assigned landing cells and movement deterministic on cold restore",()=>{
  const live=stage(48,48);for(let t=0;t<70;t++)tick(live.world);
  const restored=blank();deserializeSimWorld(serializeSimWorld(live.world),restored.world,registry);
  attachCombatPathing(restored.world,registry,{width:96,height:96,docs});
  expect(duelFingerprint(restored.world)).toEqual(duelFingerprint(live.world));
  for(let t=0;t<300;t++){tick(live.world);tick(restored.world);if(t%20===0)expect(duelFingerprint(restored.world)).toEqual(duelFingerprint(live.world));}
  expect(duelFingerprint(restored.world)).toEqual(duelFingerprint(live.world));
 });
});
