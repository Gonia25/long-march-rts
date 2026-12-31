import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromJsonNumber, SCALE } from "../../src/sim/math/fixed";
import { createSimWorld, enqueueCommand, serializeSimWorld } from "../../src/sim/worldState";
import { attachCombatPathing, spawnCatalogUnit, stepPathing } from "../../src/sim/pathing";
import { stepAttackMove } from "../../src/sim/systems/attackMove";
import { Terrain } from "../../src/sim/world/tileMap";
import { duelFingerprint } from "../../src/sim/serialization/duelTape";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync(`data/${name}`,"utf8"))])) as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
function fixture(blocked:boolean=true){
 const world=createSimWorld({seed:19,playerCount:2,registry});world.players.age[0]=6;world.players.age[1]=6;
 const session=attachCombatPathing(world,registry,{width:96,height:96,docs});
 const spawn=(owner:number,contentId:string,x:number,y:number)=>spawnCatalogUnit(session,{owner,contentId,x:fxFromJsonNumber(x),y:fxFromJsonNumber(y)});
 const front=spawn(0,"bastion_swordsman",20.43,60.84);
 const flank=spawn(1,"bastion_knight",13.51,60.94);
 const a=spawn(1,"heavy_crossbow",14.53,61.69),b=spawn(1,"heavy_crossbow",13.59,61.70);
 // Stationary allies occupy the path around the forest corner in the
 // Bastion capture. The actual forest tile is occupied, not a visual-only blocker.
 for(const id of [a,b,front]){world.entities.stance[id]=2;}
 if(blocked){const tile=60*96+14;world.match.tiles[tile]=Terrain.Forest;world.match.occupied[tile]=1;}
 enqueueCommand(world,{type:"attackMove",tick:0,playerId:1,entityIds:[flank],x:fxFromJsonNumber(28),y:fxFromJsonNumber(63)});
 return{world,session,flank,front};
}
function run(r:ReturnType<typeof fixture>,ticks:number){
 let spin=0,dist=0,firstProgress=-1;const {world,session,flank}=r;
 let lastX=world.entities.posX[flank]!,lastY=world.entities.posY[flank]!,lastFacing=world.entities.facing[flank]!;
 for(let t=0;t<ticks;t++){
  stepAttackMove(world);stepPathing(world);world.tick++;
  const x=world.entities.posX[flank]!,y=world.entities.posY[flank]!,facing=world.entities.facing[flank]!;
  const delta=(facing-lastFacing)/SCALE,angle=Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)));
  const step=Math.hypot(x-lastX,y-lastY)/SCALE;
  if(angle>1.8&&step<.24)spin++;
  dist+=step;
  if(x/SCALE>14.5&&firstProgress<0)firstProgress=world.tick;
  expect(session.grid.isWalkable(x>>16,y>>16,1)).toBe(true);
  lastX=x;lastY=y;lastFacing=facing;
 }
 return{spin,dist,firstProgress,x:lastX/SCALE,y:lastY/SCALE,hash:duelFingerprint(world),save:serializeSimWorld(world)};
}
describe("crowded forest corner travel",()=>{
 it("reaches the other side instead of repeatedly revolving into the blocked tree",()=>{
  const result=run(fixture(),150);
  console.log("corner test",result.spin,result.dist,result.firstProgress,result.x,result.y);
  expect(result.firstProgress).toBeGreaterThan(0);
  expect(result.spin).toBeLessThan(8);
 });
 it("has identical simulation hashes and save bytes on duplicate deterministic runs",()=>{
  const a=run(fixture(),100),b=run(fixture(),100);
  expect(a.hash).toEqual(b.hash);expect(new Uint8Array(a.save)).toEqual(new Uint8Array(b.save));
 });
 it("moves normally in an equivalent open field without crossing a blocked tile",()=>{
  const r=run(fixture(false),80);expect(r.firstProgress).toBeGreaterThan(0);expect(r.x).toBeGreaterThan(16);
 });
});
