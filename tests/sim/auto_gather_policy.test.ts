import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {fxFromJsonNumber as fx} from "../../src/sim/math/fixed";
import {attachCombatPathing,spawnCatalogUnit} from "../../src/sim/pathing";
import {FOG_VISIBLE} from "../../src/sim/pathing/session";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {bindLobbyMatch} from "../../src/sim/serialization/matchRules";
import {createDawnRuntime,stepDawnRuntime} from "../../src/sim/simWorker";
import {stepMatch} from "../../src/sim/step";
import {chooseAutoGatherSite} from "../../src/sim/systems/autoGather";
import {assignGather,availableSite,siteCivilianCap} from "../../src/sim/systems/gather";
import {workPoint} from "../../src/sim/systems/workPositions";
import {enqueueTrain} from "../../src/sim/systems/production";
import {completeBuilding,placeBuildingFoundation} from "../../src/sim/world/placement";
import {isCivilian,SiteKind,wrapEconomySession} from "../../src/sim/world/session";
import {Terrain} from "../../src/sim/world/tileMap";
import {computeSimStateHash64,createSimWorld,getPlayerStock,setPlayerStock,spawnResourceSite} from "../../src/sim/worldState";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};

function fixture(age=1){
 const world=createSimWorld({registry,seed:771,playerCount:2});
 const session=attachCombatPathing(world,registry,{width:64,height:64,docs});
 const economy=wrapEconomySession(world,registry);
 bindLobbyMatch(world,{...defaultSkirmishLobbyConfig(registry,771),gameplayRulesVersion:2});
 world.players.age[0]=age;world.players.popCap.fill(200);world.players.stock.fill(2000);
 function building(id:string,x:number,y:number,owner=0,complete=true){
  const made=placeBuildingFoundation(economy,owner,id,x,y);expect(made.ok).toBe(true);
  if(complete)completeBuilding(economy,made.slot!);return made.slot!;
 }
 const home=building("home_base",4,4);
 function unit(x=10.5,y=8.5,owner=0,contentId="civilian"){
  return spawnCatalogUnit(session,{contentId,owner,x:fx(x),y:fx(y)});
 }
 function source(resource:number,x:number,y:number,kind=SiteKind.Generic,remaining=3000,visible=true){
  const id=spawnResourceSite(world,{resourceIndex:resource,tileX:x,tileY:y,remaining});
  expect(id).toBeGreaterThanOrEqual(0);
  world.match.siteKind[id]=kind;world.match.occupied[y*64+x]=1;
  if(visible)session.fog[0]![y*64+x]=FOG_VISIBLE;
  return id;
 }
 const choose=(slot:number)=>chooseAutoGatherSite(economy,slot);
 return {world,session,economy,building,home,unit,source,choose,sites:world.resourceSites};
}

describe("optional auto-gather deterministic native ranking",()=>{
 it.each([1,8,18])("Age %i: chooses actual visible shortage instead of abundant closer stock",age=>{
  const f=fixture(age),worker=f.unit();
  f.world.players.stock.fill(2000);setPlayerStock(f.world,0,1,0);
  const wood=f.source(2,11,8,SiteKind.Wood),water=f.source(1,13,9,SiteKind.RiverbankWater);
  const hidden=f.source(1,10,9,SiteKind.RiverbankWater,3000,false);
  const before=computeSimStateHash64(f.world);
  expect(f.choose(worker)).toBe(water);expect(f.choose(worker)).toBe(water);
  expect(computeSimStateHash64(f.world)).toBe(before);
  expect(f.economy.assignedSite[worker]).toBe(-1);
  expect(f.sites.gatherers[wood]).toBe(0);expect(f.sites.gatherers[hidden]).toBe(0);
  expect(assignGather(f.economy,worker,water).ok).toBe(true);
 });
 it("actually funds a blocked civilian purchase sooner than blindly choosing the nearest resource",()=>{
  function measured(smart:boolean){
   const f=fixture(),worker=f.unit();
   // This is an identical controlled economy comparison, not granted income:
   // an ordinary civilian order costs 50 food and has only 40 food ready.
   f.world.players.stock.fill(2000);setPlayerStock(f.world,0,0,40);
   const closest=f.source(2,11,8,SiteKind.Wood),food=f.source(0,13,9,SiteKind.Forage);
   expect(enqueueTrain(f.economy,0,f.home,"civilian").reason).toBe("cannot afford");
   const site=smart?f.choose(worker):closest;
   expect(site).toBe(smart?food:closest);
   expect(assignGather(f.economy,worker,site!).ok).toBe(true);
   // Measure actual bank income and the first native successful payment.
   let paidAt=-1;
   for(let tick=0;tick<800;tick++){
    stepMatch(f.economy,{aiMode:"none"});
    if(getPlayerStock(f.world,0,0)>=50&&enqueueTrain(f.economy,0,f.home,"civilian").ok){paidAt=tick+1;break;}
   }
   return {paidAt,food:getPlayerStock(f.world,0,0),wood:getPlayerStock(f.world,0,2)};
  }
  const smart=measured(true),blind=measured(false);
  expect(smart.paidAt).toBeGreaterThan(0);
  expect(smart.paidAt).toBeLessThan(800);
  expect(blind.paidAt).toBe(-1);
  expect(blind.food).toBe(40);
  expect(blind.wood).toBeGreaterThan(2000);
  console.log("auto-gather measured paid training vs nearest",JSON.stringify({smart,blind}));
 });
 it("spreads successive real assignments; full, depleted and unseen sites cannot win",()=>{
  const f=fixture(),workers=Array.from({length:6},(_,i)=>f.unit(10.5,8.5+i%2));
  f.world.players.stock.fill(0);
  const food=f.source(0,11,8,SiteKind.Forage),wood=f.source(2,11,10,SiteKind.Wood);
  const water=f.source(1,12,8,SiteKind.RiverbankWater);
  const gold=f.source(4,12,10,SiteKind.Gold);
  const full=f.source(3,10,7,SiteKind.Stone),dead=f.source(5,10,6,SiteKind.Copper,0);
  f.sites.gatherers[full]=siteCivilianCap(f.economy,full);
  f.source(1,10,9,SiteKind.RiverbankWater,3000,false);
  f.source(1,9,9,SiteKind.Aquifer);
  const selected:number[]=[];
  for(const worker of workers){
   const site=f.choose(worker)!;expect([food,wood,water,gold]).toContain(site);
   expect(assignGather(f.economy,worker,site).ok).toBe(true);selected.push(site);
  }
  expect(new Set(selected).size).toBeGreaterThanOrEqual(3);
  expect(f.sites.gatherers[dead]).toBe(0);
  expect(workers.map(w=>f.economy.assignedSite[w])).toEqual(selected);
 });
 it("leaves idle when all known sites are unreachable, exhausted or have no bank",()=>{
  const f=fixture(),worker=f.unit();
  const closed=f.source(0,18,8,SiteKind.Forage);
  for(let y=0;y<64;y++)f.world.match.tiles[y*64+15]=Terrain.Water;
  expect(f.choose(worker)).toBeUndefined();
  f.sites.remaining[closed]=0;
  const local=f.source(0,11,9,SiteKind.Forage);
  expect(f.choose(worker)).toBe(local);
  f.world.buildings.alive[f.home]=0;
  expect(f.choose(worker)).toBeUndefined();
 });
 it("uses only actual visible danger, leaving hidden enemies and civilians out of hazard policy",()=>{
  const f=fixture(),worker=f.unit();
  f.world.players.stock.fill(2000);setPlayerStock(f.world,0,0,0);
  const food=f.source(0,15,8,SiteKind.Forage),wood=f.source(2,10,11,SiteKind.Wood);
  const enemy=f.unit(15.5,7.5,1,"clubman");
  const tile=7*64+15;
  expect(f.choose(worker)).toBe(food);
  f.session.fog[0]![tile]=FOG_VISIBLE;
  expect(f.choose(worker)).toBe(wood);
  f.world.entities.alive[enemy]=0;
  expect(f.choose(worker)).toBe(food);
  f.unit(15.5,7.5,1,"civilian");
  expect(f.choose(worker)).toBe(food);
 });
 it("does not choose foreign or unfinished farms; own completed source remains valid",()=>{
  const f=fixture(8),worker=f.unit();
  f.world.players.stock.fill(2000);
  const wild=f.source(0,13,9,SiteKind.Forage);
  const own=f.building("granary_silo",20,5),enemy=f.building("granary_silo",20,14,1);
  expect(own).not.toBe(enemy);
  const incomplete=f.building("farm_plot",17,5,0,false);
  const foreign=f.building("farm_plot",17,14,1);
  setPlayerStock(f.world,0,0,0);
  const farmSite=(building:number)=>{
   const site=Array.from({length:f.sites.count},(_,i)=>i).find(i=>f.economy.siteOwnerFarm[i]===building);
   expect(site).toBeDefined();return site!;
  };
  expect(availableSite(f.economy,farmSite(incomplete),0)).toBeUndefined();
  expect(availableSite(f.economy,farmSite(foreign),0)).toBeUndefined();
  expect(f.choose(worker)).toBe(wild);
  completeBuilding(f.economy,incomplete);
  f.sites.remaining[wild]=0;
  expect(f.choose(worker)).toBe(farmSite(incomplete));
 });
 it.each([
  ...Array.from({length:18},(_,i)=>[i+1,["river_valley","great_plains","inland_sea","large_islands","archipelago","twin_continents"][i%6]!] as const),
  [18,"inland_sea"],[16,"large_islands"],
 ] as const)
 ("actual freshly generated Age %i %s opening selects legal visible source, pure and repeatable",(age,map)=>{
  const lobby=defaultSkirmishLobbyConfig(registry,37);
  Object.assign(lobby,{mapTypeId:map,mapSizeId:"tiny",startAge:age,endAge:18,gameplayRulesVersion:2});
  const rt=createDawnRuntime(registry,37,2,{lobby});
  stepDawnRuntime(rt,"none");
  const {world,economy}=rt;
  const worker=Array.from({length:world.entities.count},(_,i)=>i).find(i=>world.entities.alive[i]&&world.entities.owner[i]===0&&isCivilian(economy,i))!;
  const hash=computeSimStateHash64(world),site=chooseAutoGatherSite(economy,worker);
  expect(site).toBeDefined();expect(chooseAutoGatherSite(economy,worker)).toBe(site);
  expect(computeSimStateHash64(world)).toBe(hash);
  const box=availableSite(economy,site!,0)!;
  expect(box).toBeDefined();expect(workPoint(world,worker,box,false)).toBeDefined();
  expect(rt.session.fog[0]![world.resourceSites.tileY[site!]!*world.match.mapWidth+world.resourceSites.tileX[site!]!]).toBe(FOG_VISIBLE);
  expect(assignGather(economy,worker,site!).ok).toBe(true);
  if(age===1||age===8||age===18){
   let deposited=0;
   economy.onDeposit=(player,resource,amount)=>{if(player===0&&resource===world.resourceSites.resourceIndex[site!])deposited+=amount;};
   for(let ticks=0;ticks<950&&!deposited;ticks++)stepDawnRuntime(rt,"none");
   expect(deposited).toBeGreaterThan(0);
  }
 });
});
