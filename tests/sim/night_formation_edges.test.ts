import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {fxFromJsonNumber as fx,SCALE} from "../../src/sim/math/fixed";
import {attachCombatPathing,spawnCatalogUnit,stepPathing} from "../../src/sim/pathing";
import {stepAttackMove} from "../../src/sim/systems/attackMove";
import {ORDER_NONE} from "../../src/sim/pathing/session";
import {createSimWorld,enqueueCommand,serializeSimWorld,deserializeSimWorld,computeSimStateHash64} from "../../src/sim/worldState";
import {bindLobbyMatch,getLobbyMatch} from "../../src/sim/serialization/matchRules";
import {Terrain} from "../../src/sim/world/tileMap";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
function field(corrected=true){
 const w=createSimWorld({registry,seed:901,playerCount:2,populationCap:1200});
 const session=attachCombatPathing(w,registry,{width:96,height:96,docs});w.players.age.fill(6);w.players.popCap.fill(1200);
 const lobby=defaultSkirmishLobbyConfig(registry,901);lobby.startAge=6;lobby.endAge=18;lobby.populationCap=1200;
 delete lobby.homeOrdersVersion;if(corrected)lobby.gameplayRulesVersion=2;else delete lobby.gameplayRulesVersion;bindLobbyMatch(w,lobby);
 const unit=(x:number,y:number,owner=0)=>spawnCatalogUnit(session,{contentId:"bastion_swordsman",owner,x:fx(x),y:fx(y)});
 const move=(ids:number[],x:number,y:number)=>expect(enqueueCommand(w,{type:"move",playerId:0,tick:w.tick,entityIds:ids,x:fx(x),y:fx(y)}).ok).toBe(true);
 const tick=()=>{stepAttackMove(w);stepPathing(w);w.tick++;};
 return {w,session,e:w.entities,unit,move,tick};
}
describe("large or obstructed army formation landings",()=>{
 it("allocates all 1200 maximum-population units distinct reachable cells at the map corner",()=>{
  function stage(corrected:boolean){
    const c=field(corrected),ids=Array.from({length:1200},(_,i)=>c.unit(40.5+i%40,40.5+Math.floor(i/40)));
    c.move(ids,1.5,1.5);const start=performance.now();stepAttackMove(c.w);const ms=performance.now()-start;
    const cells=ids.map(i=>c.w.match.formationCell[i]!);
    return {c,ids,cells,ms};
  }
  const old=stage(false),next=stage(true);
  expect(old.cells.filter(x=>x>=0)).toHaveLength(676);
  expect(next.cells.filter(x=>x>=0)).toHaveLength(1200);
  expect(new Set(next.cells).size).toBe(1200);
  expect(next.cells.every(cell=>next.c.session.grid.isWalkable(cell%96,Math.floor(cell/96),0))).toBe(true);
  console.log("native 1200 edge formation",JSON.stringify({historic:{assigned:676,ms:old.ms},corrected:{assigned:1200,ms:next.ms}}));
 });
 it("reserves stationary friendly bodies at the projected same-bank landing even far from the original click",()=>{
  function river(blocked?:number){
    const c=field();for(let y=0;y<96;y++)c.w.match.tiles[y*96+48]=Terrain.Water;
    const ids=Array.from({length:6},(_,i)=>c.unit(36.5,43.5+i));
    if(blocked!==undefined)c.unit(blocked%96+.5,Math.floor(blocked/96)+.5);
    c.move(ids,90.5,45.5);stepAttackMove(c.w);return ids.map(id=>c.w.match.formationCell[id]!);
  }
  const ordinary=river(),cell=ordinary[0]!;
  expect(cell%96).toBeLessThan(48);
  const congested=river(cell);
  expect(congested).not.toContain(cell);
  expect(new Set(congested).size).toBe(6);
 });
 it("marches a 30-unit column to 30 unique cells along a one-tile connected shoreline",()=>{
  const c=field();c.w.match.tiles.fill(Terrain.Water);
  for(let x=0;x<96;x++)c.w.match.tiles[48*96+x]=Terrain.Grass;
  const ids=Array.from({length:30},(_,i)=>c.unit(52.5+i,48.5));c.move(ids,.5,48.5);
  c.tick();
  expect(new Set(ids.map(id=>c.w.match.formationCell[id])).size).toBe(30);
  expect(ids.every(id=>c.w.match.formationCell[id]!>=0)).toBe(true);
  const destinations=ids.map(id=>c.w.match.formationCell[id]!);
  for(let t=0;t<750&&!ids.every(id=>c.e.orderType[id]===ORDER_NONE);t++)c.tick();
  expect(ids.every(id=>c.e.orderType[id]===ORDER_NONE)).toBe(true);
  expect(ids.every((id,i)=>Math.abs(c.e.posX[id]!/SCALE-(destinations[i]!%96+.5))<.5)).toBe(true);
  expect(new Set(ids.map(id=>c.e.posX[id]!>>16)).size).toBe(30);
 });

 it.each([0,1])("one unit reaches a usable position beside its idle friendly (owner %i) rather than overlapping the occupied click",owner=>{
  const c=field(),mover=c.unit(16.5,16.5),blocker=c.unit(24.5,16.5,owner);
  if(owner===1){const lobby=getLobbyMatch(c.w)!.config;lobby.lockTeams=true;lobby.slots[0]!.team=lobby.slots[1]!.team=1;bindLobbyMatch(c.w,lobby);}
  c.move([mover],24.5,16.5);
  for(let i=0;i<200 && (i===0||c.e.orderType[mover]!==ORDER_NONE);i++)c.tick();
  expect(c.e.orderType[mover]).toBe(ORDER_NONE);
  const d=Math.hypot((c.e.posX[mover]!-c.e.posX[blocker]!)/SCALE,(c.e.posY[mover]!-c.e.posY[blocker]!)/SCALE);
  expect(d).toBeGreaterThanOrEqual(.55);expect(d).toBeLessThan(2);
  expect(c.e.posX[blocker]).toBe(fx(24.5));expect(c.e.posY[blocker]).toBe(fx(16.5));
 });
 it("never redirects a normal empty sub-tile order; legacy occupied landing is unchanged",()=>{
  const a=field(),b=field(false),ids=[a.unit(10.2,12.4),b.unit(10.2,12.4)];
  a.move([ids[0]!],18.23,16.86);b.move([ids[1]!],18.23,16.86);
  for(let i=0;i<150;i++){a.tick();b.tick();expect([a.e.posX[ids[0]!],a.e.posY[ids[0]!],a.e.orderType[ids[0]!]]).toEqual([b.e.posX[ids[1]!],b.e.posY[ids[1]!],b.e.orderType[ids[1]!]]);}
  const old=field(false),mover=old.unit(16.5,16.5),blocker=old.unit(24.5,16.5);
  old.move([mover],24.5,16.5);for(let i=0;i<200;i++)old.tick();
  expect(Math.hypot((old.e.posX[mover]!-old.e.posX[blocker]!)/SCALE,(old.e.posY[mover]!-old.e.posY[blocker]!)/SCALE)).toBeLessThan(.2);
 });
 it("preserves the assigned near-destination landing and exact native position sequence through cold restore",()=>{
  const c=field(),mover=c.unit(16.5,16.5);c.unit(24.5,16.5);c.move([mover],24.5,16.5);
  for(let i=0;i<200 && c.w.match.formationCell[mover]!<0;i++)c.tick();
  expect(c.w.match.formationCell[mover]).toBeGreaterThanOrEqual(0);
  const resumed=field();deserializeSimWorld(serializeSimWorld(c.w),resumed.w);
  attachCombatPathing(resumed.w,registry,{width:96,height:96,docs});bindLobbyMatch(resumed.w,getLobbyMatch(c.w)!.config);
  for(let t=0;t<100;t++){c.tick();resumed.tick();expect(computeSimStateHash64(c.w)).toBe(computeSimStateHash64(resumed.w));}
  expect(c.e.orderType[mover]).toBe(ORDER_NONE);
 });
});
