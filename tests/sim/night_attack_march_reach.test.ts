import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {fxFromJsonNumber as fx,SCALE} from "../../src/sim/math/fixed";
import {attachCombatPathing,spawnCatalogUnit,spawnCatalogBuilding} from "../../src/sim/pathing";
import {ORDER_ATTACK,ORDER_ATTACK_MOVE,ORDER_PATROL,ORDER_NONE} from "../../src/sim/pathing/session";
import {createSimWorld,enqueueCommand} from "../../src/sim/worldState";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {bindLobbyMatch} from "../../src/sim/serialization/matchRules";
import {wrapEconomySession} from "../../src/sim/world/session";
import {Terrain} from "../../src/sim/world/tileMap";
import {placeBuildingFoundation} from "../../src/sim/world/placement";
import {stepMatch} from "../../src/sim/step";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
function bank(corrected=true,bridge=false){
 const w=createSimWorld({registry,seed:901,playerCount:2});
 const session=attachCombatPathing(w,registry,{width:40,height:40,docs}),economy=wrapEconomySession(w,registry),e=w.entities,b=w.buildings;
 const lobby=defaultSkirmishLobbyConfig(registry,901);lobby.startAge=6;lobby.endAge=18;
 delete lobby.homeOrdersVersion;if(corrected)lobby.gameplayRulesVersion=2;else delete lobby.gameplayRulesVersion;bindLobbyMatch(w,lobby);
 w.players.age.fill(6);w.players.stock.fill(2000);w.players.popCap.fill(200);
 for(let y=0;y<40;y++)for(let x=20;x<22;x++)w.match.tiles[y*40+x]=bridge&&y>=35&&y<=37?Terrain.Ford:Terrain.Water;
 const unit=(id:string,x:number,y:number,owner=0)=>spawnCatalogUnit(session,{contentId:id,owner,x:fx(x),y:fx(y)});
 const building=(id:string,x:number,y:number)=>{const slot=spawnCatalogBuilding(session,{contentId:id,owner:1,tileX:x,tileY:y});w.match.buildingComplete[slot]=1;b.buildProgress[slot]=fx(1);return slot;};
 const tick=(n=1)=>{for(let i=0;i<n;i++)stepMatch(economy,{aiMode:"none"});}
 return {w,e,b,unit,building,tick,economy};
}
describe("player attack-march selects physically reachable opportunities",()=>{
 it.each([false,true])("later-age swordsman does not abandon an ordinary march for a melee target across a far/closed bridge (%s)",bridge=>{
  const c=bank(true,bridge),id=c.unit("bastion_swordsman",18.5,5.5),enemy=c.unit("civilian",22.5,9.5,1);
  expect(enqueueCommand(c.w,{type:"attackMove",tick:0,playerId:0,entityIds:[id],x:fx(18.5),y:fx(20.5)}).ok).toBe(true);
  c.tick();expect(c.e.orderTarget[id]).toBe(-1);c.tick(299);
  expect(c.e.posY[id]!/SCALE).toBeGreaterThan(19.5);expect(c.e.orderType[id]).toBe(ORDER_NONE);
  expect(c.e.hp[enemy]).toBe(c.e.hpMax[enemy]);
 });
 it.each(["attackMove","patrol"] as const)("does not hang on an unreachable structure across the water during %s",type=>{
  const c=bank(),id=c.unit("bastion_swordsman",18.5,5.5),enemy=c.building("dwelling",22,8);
  expect(enqueueCommand(c.w,{type,tick:0,playerId:0,entityIds:[id],x:fx(18.5),y:fx(20.5)}).ok).toBe(true);
  let maxY=0;
  for(let t=0;t<300;t++){c.tick();maxY=Math.max(maxY,c.e.posY[id]!/SCALE);}
  expect(maxY).toBeGreaterThan(19.5);expect(c.b.hp[enemy]).toBe(c.b.hpMax[enemy]);
  expect(c.e.orderType[id]).toBe(type==="patrol"?ORDER_PATROL:ORDER_NONE);
 });
 it("still attacks a reachable same-bank structure with ordinary native contact",()=>{
  const c=bank(),id=c.unit("bastion_swordsman",18.5,5.5),enemy=c.building("dwelling",15,8);
  expect(enqueueCommand(c.w,{type:"attackMove",tick:0,playerId:0,entityIds:[id],x:fx(18.5),y:fx(20.5)}).ok).toBe(true);
  c.tick(100);expect(c.b.hp[enemy]!).toBeLessThan(c.b.hpMax[enemy]!);
 });
 it("drops an already acquired structure when a real foundation seals the only ford approach",()=>{
  const c=bank(),id=c.unit("bastion_swordsman",18.5,5.5),enemy=c.building("dwelling",22,8);
  c.w.match.tiles[8*40+20]=Terrain.Ford;c.w.match.tiles[8*40+21]=Terrain.Ford;
  expect(enqueueCommand(c.w,{type:"attackMove",tick:0,playerId:0,entityIds:[id],x:fx(18.5),y:fx(20.5)}).ok).toBe(true);
  c.tick();expect(c.e.orderTarget[id]).toBe(enemy);
  expect(placeBuildingFoundation(c.economy,0,"stone_wall",19,8).ok).toBe(true);
  c.tick();expect(c.e.orderTarget[id]).toBe(-1);
  c.tick(299);expect(c.e.posY[id]!/SCALE).toBeGreaterThan(19.5);expect(c.b.hp[enemy]).toBe(c.b.hpMax[enemy]);
 });
 it("keeps legitimate cross-bank ranged contact and explicit focus order",()=>{
  const c=bank(),bow=c.unit("heavy_crossbow",18.5,8.5),enemy=c.unit("civilian",22.5,8.5,1);
  expect(enqueueCommand(c.w,{type:"attackMove",tick:0,playerId:0,entityIds:[bow],x:fx(18.5),y:fx(20.5)}).ok).toBe(true);
  c.tick(1);expect(c.e.cooldown[bow]).toBeGreaterThan(0);expect(c.e.hp[enemy]).toBeLessThan(c.e.hpMax[enemy]!);
  const a=bank(),s=a.unit("bastion_swordsman",18.5,5.5),t=a.unit("civilian",22.5,9.5,1);
  expect(enqueueCommand(a.w,{type:"attack",tick:0,playerId:0,entityIds:[s],targetKind:"unit",targetId:t}).ok).toBe(true);
  a.tick(30);expect(a.e.orderType[s]).toBe(ORDER_ATTACK);expect(a.e.orderTarget[s]).toBe(t);
 });
 it("preserves the prior unmarked later-age attack-march outcome",()=>{
  const c=bank(false),id=c.unit("bastion_swordsman",18.5,5.5);c.unit("civilian",22.5,9.5,1);
  expect(enqueueCommand(c.w,{type:"attackMove",tick:0,playerId:0,entityIds:[id],x:fx(18.5),y:fx(20.5)}).ok).toBe(true);
  c.tick(300);expect(c.e.orderType[id]).toBe(ORDER_ATTACK_MOVE);expect(c.e.posY[id]!/SCALE).toBeLessThan(12);
 });
});
