import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {createDawnRuntime} from "../../src/sim/simWorker";
import {fxFromInt,FX_HALF} from "../../src/sim/math/fixed";
import {computeSimStateHash64,enqueueCommand,getPlayerStock,setPlayerStock,spawnResourceSite} from "../../src/sim/worldState";
import {OrderKind} from "../../src/sim/world/economyOrders";
import {placementRisk} from "../../src/sim/world/placementRisk";
import {completeBuilding,placeBuildingFoundation} from "../../src/sim/world/placement";
import {workPoint} from "../../src/sim/systems/workPositions";
import {resourceIndexOf,parseFootprint} from "../../src/sim/world/dataAccess";
import {enqueueTrain,stepProduction} from "../../src/sim/systems/production";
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
 it("warns before the last physical production exit closes, even without any gathering workers",()=>{
  const {world,economy,wall}=fixture();
  const {entities:e,match:m}=world;
  for(let i=0;i<e.count;i++)e.orderType[i]=OrderKind.None;
  const camp=placeBuildingFoundation(economy,0,"war_camp",20,20);
  expect(camp.ok).toBe(true);
  completeBuilding(economy,camp.slot!);
  const {w,h}=parseFootprint(registry.buildingsById.get("war_camp")!.footprint);
  for(let y=19;y<=20+h;y++)for(let x=19;x<=20+w;x++)
    if(x===19||y===19||x===20+w||y===20+h)m.occupied[y*m.mapWidth+x]=1;
  m.occupied[19*m.mapWidth+20]=0;
  expect(enqueueTrain(economy,0,camp.slot!,"clubman").ok).toBe(true);
  const hash=computeSimStateHash64(world);
  expect(placementRisk(economy,[wall(19,20)])).toEqual({workers:0,resources:[],producers:1});
  expect(computeSimStateHash64(world)).toBe(hash);
  expect(placeBuildingFoundation(economy,0,"palisade_wall",20,19).ok).toBe(true);
  economy.queues[camp.slot!]![0]!.remainingFx=1;
  stepProduction(economy);
  expect(economy.queues[camp.slot!]![0]!.remainingFx).toBe(0);
  expect(placementRisk(economy,[wall(20,25)])).toBeUndefined();
 });

 it("warns before paying for a remote foundation that none of the selected civilians can reach",()=>{
  const {world,economy,wall}=fixture();
  const {entities:e,match:m,buildings:b}=world;
  for(let i=0;i<e.count;i++)e.orderType[i]=OrderKind.None;
  m.occupied[5*m.mapWidth+10]=1;
  const builder=wall(5).entityIds[0]!;
  e.posX[builder]=fxFromInt(6)+FX_HALF;e.posY[builder]=fxFromInt(6)+FX_HALF;
  const remote:BuildCommand={...wall(5),buildingId:"dwelling",x:fxFromInt(17),y:fxFromInt(9)};
  const hash=computeSimStateHash64(world);
  const risk=placementRisk(economy,[remote]);
  expect(computeSimStateHash64(world)).toBe(hash);
  const wood=resourceIndexOf(registry,"wood"),stock=getPlayerStock(world,0,wood),before=b.alive.filter(Boolean).length;
  enqueueCommand(world,remote);stepProduction(economy);
  expect(b.alive.filter(Boolean).length).toBe(before+1);
  expect(getPlayerStock(world,0,wood)).toBe(stock-registry.buildingsById.get("dwelling")!.cost.wood);
  const foundation=Array.from({length:b.count},(_,i)=>i).find(i=>b.alive[i]&&b.tileX[i]===17&&b.tileY[i]===9)!;
  expect(economy.buildingComplete[foundation]).toBe(0);
  expect(e.orderType[builder]).toBe(OrderKind.None);
  expect(risk).toEqual({workers:0,resources:[],unreachableFoundations:1});
 });
 it("does not warn when any selected civilian can reach the same remote foundation",()=>{
  const {world,economy,wall,worker}=fixture();
  const {entities:e,match:m}=world;
  for(let i=0;i<e.count;i++)e.orderType[i]=OrderKind.None;
  m.occupied[5*m.mapWidth+10]=1;
  const builder=wall(5).entityIds[0]!;
  e.posX[builder]=fxFromInt(6)+FX_HALF;e.posY[builder]=fxFromInt(6)+FX_HALF;
  e.posX[worker]=fxFromInt(15)+FX_HALF;e.posY[worker]=fxFromInt(9)+FX_HALF;
  const remote:BuildCommand={...wall(5),entityIds:[builder,worker],buildingId:"dwelling",x:fxFromInt(17),y:fxFromInt(9)};
  expect(placementRisk(economy,[remote])).toBeUndefined();
  enqueueCommand(world,remote);stepProduction(economy);
  expect(e.orderType[builder]).toBe(OrderKind.None);
  expect(e.orderType[worker]).toBe(OrderKind.Build);
 });
 it("warns when a legal footprint would cover its only selected civilian without an open rim route",()=>{
  const {world,economy,wall}=fixture();
  const {entities:e}=world;
  for(let i=0;i<e.count;i++)e.orderType[i]=OrderKind.None;
  const builder=wall(5).entityIds[0]!;
  e.posX[builder]=fxFromInt(7)+FX_HALF;e.posY[builder]=fxFromInt(21)+FX_HALF;
  const covered:BuildCommand={...wall(5),buildingId:"home_base",x:fxFromInt(6),y:fxFromInt(20)};
  const risk=placementRisk(economy,[covered]),before=world.buildings.alive.filter(Boolean).length;
  enqueueCommand(world,covered);stepProduction(economy);
  expect(world.buildings.alive.filter(Boolean).length).toBe(before+1);
  expect(e.orderType[builder]).toBe(OrderKind.None);
  expect(risk).toEqual({workers:0,resources:[],unreachableFoundations:1});
 });

 it("does not count an unaffordable later foundation as a stranded paid job",()=>{
  const {world,economy,wall}=fixture();
  const {entities:e,match:m,buildings:b}=world;
  for(let i=0;i<e.count;i++)e.orderType[i]=OrderKind.None;
  m.occupied[5*m.mapWidth+10]=1;
  const builder=wall(5).entityIds[0]!;
  e.posX[builder]=fxFromInt(6)+FX_HALF;e.posY[builder]=fxFromInt(6)+FX_HALF;
  const wood=resourceIndexOf(registry,"wood");
  setPlayerStock(world,0,wood,registry.buildingsById.get("dwelling")!.cost.wood);
  const a:BuildCommand={...wall(5),buildingId:"dwelling",x:fxFromInt(17),y:fxFromInt(9)};
  const second:BuildCommand={...a,x:fxFromInt(21)};
  const risk=placementRisk(economy,[a,second]),before=b.alive.filter(Boolean).length;
  enqueueCommand(world,a);enqueueCommand(world,second);stepProduction(economy);
  expect(b.alive.filter(Boolean).length).toBe(before+1);expect(getPlayerStock(world,0,wood)).toBe(0);
  expect(risk).toEqual({workers:0,resources:[],unreachableFoundations:1});
 });

});
