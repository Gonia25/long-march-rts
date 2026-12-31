import { readFileSync } from "node:fs";
import { describe,expect,it } from "vitest";
import { DATA_FILE_NAMES,DataRegistry,type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromJsonNumber as fx } from "../../src/sim/math/fixed";
import { attachCombatPathing,spawnCatalogUnit } from "../../src/sim/pathing";
import { stepMatch } from "../../src/sim/step";
import { assignGather } from "../../src/sim/systems/gather";
import { completeBuilding,placeBuildingFoundation } from "../../src/sim/world/placement";
import { OrderKind,SiteKind,resourceIndex,wrapEconomySession } from "../../src/sim/world/session";
import { createSimWorld,computeSimStateHash64,deserializeSimWorld,enqueueCommand,getPlayerStock,serializeSimWorld,spawnResourceSite,freeResourceSiteSlot } from "../../src/sim/worldState";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
function game(){
  const world=createSimWorld({registry,seed:921,playerCount:2});
  const session=attachCombatPathing(world,registry,{width:64,height:64,docs});
  const economy=wrapEconomySession(world,registry);
  world.players.stock.fill(2000);world.players.popCap.fill(200);
  const food=resourceIndex(economy,"food");
  const unit=(x:number,y:number)=>spawnCatalogUnit(session,{contentId:"civilian",owner:0,x:fx(x),y:fx(y)});
  function place(id:string,x:number,y:number){
    const made=placeBuildingFoundation(economy,0,id,x,y);
    expect(made.ok).toBe(true);completeBuilding(economy,made.slot!);return made.slot!;
  }
  place("home_base",4,4);
  place("granary_silo",45,45);
  function forage(x:number,y:number,remaining:number){
    const i=spawnResourceSite(world,{resourceIndex:food,tileX:x,tileY:y,remaining});
    expect(i).toBeGreaterThanOrEqual(0);
    world.match.siteKind[i]=SiteKind.Forage;world.match.occupied[y*64+x]=1;return i;
  }
  const ticks=(n:number)=>{for(let i=0;i<n;i++)stepMatch(economy,{aiMode:"none"});};
  return {world,session,economy,food,unit,place,forage,ticks,e:world.entities,m:world.match,s:world.resourceSites};
}

describe("Resource site references remain stable until retired orders release them",()=>{
  it("does not make a returning forager adopt a distant unrelated new farm using a depleted site's old index",()=>{
    const {world,economy,food,unit,place,forage,ticks,e,m,s}=game();
    const load=registry.resources.carry_load_base;
    const former=forage(24,24,load+1),neighbor=forage(27,24,300);
    const carrier=unit(24.5,23.5);
    expect(assignGather(economy,carrier,former).ok).toBe(true);
    for(let i=0;i<1000&&e.orderType[carrier]!==OrderKind.Dropoff;i++)ticks(1);
    expect(m.carryAmount[carrier]).toBe(load);
    expect(m.assignedSite[carrier]).toBe(former);
    expect(s.remaining[former]).toBe(1);
    const finisher=unit(23.5,24.5);
    expect(assignGather(economy,finisher,former).ok).toBe(true);
    for(let i=0;i<100&&s.alive[former];i++)ticks(1);
    expect(s.alive[former]).toBe(0);
    expect(e.orderType[carrier]).toBe(OrderKind.Dropoff);
    expect(m.assignedSite[carrier]).toBe(former);
    const farm=place("farm_plot",48,45);
    const newSite=m.siteOwnerFarm.findIndex(id=>id===farm);
    expect(newSite).toBeGreaterThanOrEqual(0);
    expect(newSite).not.toBe(former);
    const stock=getPlayerStock(world,0,food);
    const restored=game();
    deserializeSimWorld(serializeSimWorld(world),restored.world,registry);
    attachCombatPathing(restored.world,registry,{width:64,height:64,docs});
    for(let i=0;i<1200&&!(e.orderType[carrier]===OrderKind.Gather && m.assignedSite[carrier]!>=0);i++){
      ticks(1);restored.ticks(1);
    }
    expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(world));
    expect(getPlayerStock(world,0,food)).toBeGreaterThanOrEqual(stock+load);
    expect(m.assignedSite[carrier]).toBe(neighbor);
    expect(s.gatherers[neighbor]).toBeGreaterThan(0);
    expect(s.gatherers[newSite]).toBe(0);
  });

  it("keeps a depleted site's old coordinates and kind through a worker's last-location walk",()=>{
    const {world,economy,food,unit,forage,ticks,s,e,m}=game();
    const former=forage(24,24,1),worker=unit(11.5,12.5);
    expect(assignGather(economy,worker,former).ok).toBe(true);
    s.alive[former]=0;s.remaining[former]=0;
    m.occupied[24*64+24]=0;
    ticks(1);
    expect(e.orderType[worker]).toBe(OrderKind.SeekLast);
    expect(m.assignedSite[worker]).toBe(-1);
    const newSite=spawnResourceSite(world,{resourceIndex:food,tileX:50,tileY:48,remaining:100});
    expect(newSite).not.toBe(former);
    expect(m.siteKind[former]).toBe(SiteKind.Forage);
    for(let i=0;i<800&&e.orderType[worker]!==OrderKind.None;i++)ticks(1);
    expect(e.orderType[worker]).toBe(OrderKind.None);
    expect([e.posX[worker]!>>16,e.posY[worker]!>>16]).toEqual([24,24]);
    expect(spawnResourceSite(world,{resourceIndex:food,tileX:25,tileY:25,remaining:50})).toBe(former);
    expect(m.siteKind[former]).toBe(SiteKind.Generic);
  });

  it("holds a dead resource identity through the queued gather and its persistent last-location walk",()=>{
    const {world,food,unit,forage,ticks,s,e}=game();
    const former=forage(24,24,1),worker=unit(24.5,23.5);
    s.alive[former]=0;s.remaining[former]=0;
    world.match.occupied[24*64+24]=0;
    enqueueCommand(world,{type:"gather",playerId:0,entityIds:[worker],siteId:former,tick:world.tick+5});
    const newSite=spawnResourceSite(world,{resourceIndex:food,tileX:50,tileY:48,remaining:100});
    expect(newSite).not.toBe(former);
    ticks(7);
    expect(e.orderType[worker]).toBe(OrderKind.SeekLast);
    expect(freeResourceSiteSlot(world)).not.toBe(former);
    for(let i=0;i<100 && e.orderType[worker]!==OrderKind.None;i++)ticks(1);
    expect(e.orderType[worker]).toBe(OrderKind.None);
    expect(spawnResourceSite(world,{resourceIndex:food,tileX:25,tileY:25,remaining:50})).toBe(former);
  });

  it("refuses a farm transaction if the only dead slot is still reserved by a queued gather",()=>{
    const {world,food,unit,forage,ticks,s,economy,e}=game();
    const former=forage(24,24,1),worker=unit(24.5,23.5);
    while(s.count<s.capacity)expect(spawnResourceSite(world,{resourceIndex:food,tileX:1,tileY:1,remaining:300})).toBeGreaterThanOrEqual(0);
    s.alive[former]=0;s.remaining[former]=0;
    world.match.occupied[24*64+24]=0;
    enqueueCommand(world,{type:"gather",playerId:0,entityIds:[worker],siteId:former,tick:world.tick+5});
    const stock=Array.from(world.players.stock),buildings=world.buildings.count;
    expect(placeBuildingFoundation(economy,0,"farm_plot",48,45)).toEqual({ok:false,reason:"resource sites full"});
    expect(Array.from(world.players.stock)).toEqual(stock);
    expect(world.buildings.count).toBe(buildings);
    ticks(7);
    expect(e.orderType[worker]).toBe(OrderKind.SeekLast);
    expect(placeBuildingFoundation(economy,0,"farm_plot",48,45)).toEqual({ok:false,reason:"resource sites full"});
    expect(Array.from(world.players.stock)).toEqual(stock);
    for(let i=0;i<100 && e.orderType[worker]!==OrderKind.None;i++)ticks(1);
    expect(e.orderType[worker]).toBe(OrderKind.None);
    expect(placeBuildingFoundation(economy,0,"farm_plot",48,45).ok).toBe(true);
  });
});
