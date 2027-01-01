import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {createDawnRuntime} from "../../src/sim/simWorker";
import {fxFromInt,FX_HALF} from "../../src/sim/math/fixed";
import {computeSimStateHash64,enqueueCommand,setPlayerStock,spawnResourceSite} from "../../src/sim/worldState";
import {OrderKind} from "../../src/sim/world/economyOrders";
import {placementRisk} from "../../src/sim/world/placementRisk";
import {placeBuildingFoundation} from "../../src/sim/world/placement";
import {workPoint} from "../../src/sim/systems/workPositions";
import {resourceIndexOf} from "../../src/sim/world/dataAccess";
import type {BuildCommand} from "../../src/sim/types";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);

function fixture(twoGaps=false){
 const game=createDawnRuntime(registry,17,2,{lobby:{mapTypeId:"great_plains",mapSizeId:"tiny",startAge:1,endAge:1}});
 const {world,economy}=game,{match:m,entities:e,buildings:b,resourceSites:s}=world;
 m.tiles.fill(0);m.occupied.fill(0);s.alive.fill(0);s.count=0;
 const workers=Array.from({length:e.count},(_,i)=>i).filter(i=>e.alive[i]&&e.owner[i]===0&&registry.units[e.typeIndex[i]!]!.id==="civilian");
 const worker=workers[0]!,builder=workers[1]!;
 const home=Array.from({length:b.count},(_,i)=>i).find(i=>b.alive[i]&&b.owner[i]===0&&registry.buildings[b.typeIndex[i]!]!.id==="home_base")!;
 b.alive.fill(0);b.alive[home]=1;b.tileX[home]=3;b.tileY[home]=3;economy.buildingComplete[home]=1;
 const fp={x:3,y:3,w:3,h:3};
 for(let y=3;y<6;y++)for(let x=3;x<6;x++)m.occupied[y*m.mapWidth+x]=1;
 for(let y=0;y<m.mapHeight;y++)if(y!==5&&(!twoGaps||y!==10))m.occupied[y*m.mapWidth+10]=1;
 const r=resourceIndexOf(registry,"wood");setPlayerStock(world,0,r,10000);
 const site=spawnResourceSite(world,{tileX:15,tileY:5,resourceIndex:r,remaining:100});
 e.posX[worker]=fxFromInt(14)+FX_HALF;e.posY[worker]=fxFromInt(5)+FX_HALF;e.orderType[worker]=OrderKind.Gather;e.orderTarget[worker]=site;
 economy.carryAmount[worker]=1;economy.carryResource[worker]=r;
 const wall=(y:number,x=10):BuildCommand=>({type:"build",playerId:0,tick:world.tick,entityIds:[builder],buildingId:"palisade_wall",x:fxFromInt(x),y:fxFromInt(y)});
 return {game,world,economy,worker,home,fp,wall};
}
describe("human placement risk preflight",()=>{
 it("finds a newly blocked bank while leaving the exact world hash unchanged",()=>{
  const {world,economy,worker,fp,wall}=fixture();
  expect(workPoint(world,worker,fp,false)).toBeDefined();
  const hash=computeSimStateHash64(world);
  expect(placementRisk(economy,[wall(5)])).toEqual({workers:1,resources:["wood"]});
  expect(computeSimStateHash64(world)).toBe(hash);
  expect(placeBuildingFoundation(economy,0,"palisade_wall",10,5).ok).toBe(true);
  expect(workPoint(world,worker,fp,false)).toBeUndefined();
 });
 it("only warns on the combined batch when either single foundation preserves access",()=>{
  const {economy,wall}=fixture(true);
  expect(placementRisk(economy,[wall(5)])).toBeUndefined();
  expect(placementRisk(economy,[wall(10)])).toBeUndefined();
  expect(placementRisk(economy,[wall(5),wall(10)])?.workers).toBe(1);
  enqueueCommand(economy.world,wall(5));
  expect(placementRisk(economy,[wall(10)])?.workers).toBe(1);
 });
 it("does not warn about unrelated foundations or a route already unavailable",()=>{
  const {world,economy,wall}=fixture();
  expect(placementRisk(economy,[wall(10,20)])).toBeUndefined();
  world.match.occupied[5*world.match.mapWidth+10]=1;
  expect(placementRisk(economy,[wall(10,20)])).toBeUndefined();
 });
});
