import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {fxFromJsonNumber as fx,SCALE} from "../../src/sim/math/fixed";
import {attachCombatPathing,spawnCatalogUnit,stepPathing} from "../../src/sim/pathing";
import {stepAttackMove} from "../../src/sim/systems/attackMove";
import {ORDER_NONE,ORDER_MOVE,ORDER_ATTACK_MOVE} from "../../src/sim/pathing/session";
import {createSimWorld,enqueueCommand} from "../../src/sim/worldState";
import {bindLobbyMatch} from "../../src/sim/serialization/matchRules";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {Terrain} from "../../src/sim/world/tileMap";
import {wrapEconomySession} from "../../src/sim/world/session";
import {placeBuildingFoundation} from "../../src/sim/world/placement";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
function field(){
 const w=createSimWorld({registry,seed:901,playerCount:2,populationCap:1200});
 const session=attachCombatPathing(w,registry,{width:96,height:96,docs});w.players.age.fill(6);w.players.popCap.fill(1200);w.players.stock.fill(2000);
 const lobby=defaultSkirmishLobbyConfig(registry,901);lobby.startAge=6;lobby.endAge=18;lobby.gameplayRulesVersion=2;bindLobbyMatch(w,lobby);
 const unit=(x:number,y:number)=>spawnCatalogUnit(session,{contentId:"bastion_swordsman",owner:0,x:fx(x),y:fx(y)});
 const move=(ids:number[],x:number,y:number,type:"move"|"attackMove"="move")=>expect(enqueueCommand(w,{type,playerId:0,tick:w.tick,entityIds:ids,x:fx(x),y:fx(y)}).ok).toBe(true);
 const tick=()=>{stepAttackMove(w);stepPathing(w);w.tick++;};
 return {w,e:w.entities,m:w.match,session,economy:wrapEconomySession(w,registry),unit,move,tick};
}
describe("responsive player formation direction changes",()=>{
 it.each(["move","attackMove"] as const)("reverses a 48-unit %s formation in the next native tick and reaches its new destination",type=>{
  const c=field(),ids=Array.from({length:48},(_,i)=>c.unit(32.5+i%8,40.5+Math.floor(i/8)));
  c.move(ids,70.5,43.5,type);for(let t=0;t<25;t++)c.tick();
  const before=ids.map(id=>c.e.posX[id]!);
  c.move(ids,14.5,43.5,type);c.tick();
  expect(ids.every(id=>c.e.orderX[id]===fx(14.5)&&c.e.orderType[id]===(type==="move"?ORDER_MOVE:ORDER_ATTACK_MOVE))).toBe(true);
  expect(new Set(ids.map(id=>c.m.formationCell[id])).size).toBe(48);
  const reversed=ids.filter((id,i)=>c.e.posX[id]!<before[i]!).length;
  expect(reversed).toBeGreaterThanOrEqual(42);
  for(let t=0;t<500&&!ids.every(id=>c.e.orderType[id]===ORDER_NONE);t++)c.tick();
  expect(ids.every(id=>c.e.orderType[id]===ORDER_NONE)).toBe(true);
  expect(ids.every(id=>Math.hypot(c.e.posX[id]!/SCALE-14.5,c.e.posY[id]!/SCALE-43.5)<9)).toBe(true);
  expect(new Set(ids.map(id=>(c.e.posX[id]!>>16)+"/"+(c.e.posY[id]!>>16))).size).toBe(48);
  console.log("native next-tick direction reversal",type,reversed,"of 48, all landed",c.w.tick);
 });
 it("two same-tick formation commands leave only the final direction and distinct goals",()=>{
  const c=field(),ids=Array.from({length:24},(_,i)=>c.unit(30.5+i%6,40.5+Math.floor(i/6)));
  const before=ids.map(id=>c.e.posY[id]!);
  c.move(ids,70.5,42.5);c.move(ids,33.5,70.5);c.tick();
  expect(ids.every(id=>c.e.orderX[id]===fx(33.5)&&c.e.orderY[id]===fx(70.5))).toBe(true);
  expect(ids.filter((id,i)=>c.e.posY[id]!>before[i]!).length).toBeGreaterThanOrEqual(20);
  expect(new Set(ids.map(id=>c.m.formationCell[id])).size).toBe(24);
 });
});
it("an already marching squad finds a newly placed legal wall's real gap and reaches its destination",()=>{
 const c=field(),ids=Array.from({length:48},(_,i)=>c.unit(32.5+i%8,40.5+Math.floor(i/8)));
 c.move(ids,68.5,43.5);for(let t=0;t<25;t++)c.tick();
 for(let y=20;y<=60;y++)if(y<47||y>49)expect(placeBuildingFoundation(c.economy,0,"stone_wall",45,y).ok).toBe(true);
 let occupied=0;
 for(let t=0;t<650&&!ids.every(id=>c.e.orderType[id]===ORDER_NONE);t++){
  c.tick();for(const id of ids)if(c.m.occupied[(c.e.posY[id]!>>16)*96+(c.e.posX[id]!>>16)])occupied++;
 }
 expect(occupied).toBe(0);
 expect(ids.every(id=>c.e.posX[id]!/SCALE>50&&c.e.orderType[id]===ORDER_NONE)).toBe(true);
});
describe("native crowded crossing and choke",()=>{
 it("crosses 64 counter-marching friendlies through the actual three-cell gate and closes after exit",()=>{
  const c=field();c.session.grid.blockRect(0,48,96,1);c.session.grid.addGate(200,0,46,48,"3x1");
  const above=Array.from({length:32},(_,i)=>c.unit(44.5+i%4,35.5-Math.floor(i/4)));
  const below=Array.from({length:32},(_,i)=>c.unit(44.5+i%4,62.5+Math.floor(i/4)));
  c.move(above,47.5,73.5);c.move(below,47.5,23.5);
  const all=[...above,...below];let open=false,illegal=0;
  for(let t=0;t<1000&&(!all.every(id=>c.e.orderType[id]===ORDER_NONE)||t===0);t++){
    c.tick();open||=c.session.grid.gates[0]!.open;
    for(const id of all)if(!c.session.grid.isWalkable(c.e.posX[id]!>>16,c.e.posY[id]!>>16,0))illegal++;
  }
  expect(open).toBe(true);expect(illegal).toBe(0);
  expect(above.every(id=>c.e.posY[id]!/SCALE>49&&c.e.orderType[id]===ORDER_NONE)).toBe(true);
  expect(below.every(id=>c.e.posY[id]!/SCALE<48&&c.e.orderType[id]===ORDER_NONE)).toBe(true);
  c.tick();expect(c.session.grid.gates[0]!.open).toBe(false);
 });
 it("passes 96 opposing friendly marchers through a three-tile river ford without water trespass",()=>{
  const c=field();
  for(let y=0;y<96;y++)for(let x=46;x<50;x++)c.m.tiles[y*96+x]=y>=46&&y<=48?Terrain.Ford:Terrain.Water;
  const left=Array.from({length:48},(_,i)=>c.unit(33.5-i%8,44.5+Math.floor(i/8)));
  const right=Array.from({length:48},(_,i)=>c.unit(62.5+i%8,44.5+Math.floor(i/8)));
  c.move(left,70.5,47.5);c.move(right,25.5,47.5);
  const all=[...left,...right];let illegal=0;
  for(let t=0;t<1000&&!all.every(id=>c.e.orderType[id]===ORDER_NONE&&t>0);t++){
    c.tick();for(const id of all)if(c.m.tiles[(c.e.posY[id]!>>16)*96+(c.e.posX[id]!>>16)]===Terrain.Water)illegal++;
  }
  expect(illegal).toBe(0);
  const l=left.filter(id=>c.e.posX[id]!/SCALE>50).length,r=right.filter(id=>c.e.posX[id]!/SCALE<46).length;
  console.log("native opposing bridge crossing",JSON.stringify({left:l,right:r,stillMoving:all.filter(id=>c.e.orderType[id]!==ORDER_NONE).length,tick:c.w.tick}));
  expect(l).toBe(48);expect(r).toBe(48);
  expect(all.every(id=>c.e.orderType[id]===ORDER_NONE)).toBe(true);
 });
});
