import { readFileSync } from "node:fs";
import { describe,expect,it } from "vitest";
import { DATA_FILE_NAMES,DataRegistry,type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromJsonNumber as fx } from "../../src/sim/math/fixed";
import { attachCombatPathing,spawnCatalogUnit } from "../../src/sim/pathing";
import { stepMatch } from "../../src/sim/step";
import { assignGather,computeDeliveredLoad,siteCivilianCap } from "../../src/sim/systems/gather";
import { completeBuilding,placeBuildingFoundation } from "../../src/sim/world/placement";
import { OrderKind,SiteKind,resourceIndex,wrapEconomySession } from "../../src/sim/world/session";
import { createSimWorld,computeSimStateHash64,deserializeSimWorld,enqueueCommand,getPlayerStock,serializeSimWorld,spawnResourceSite } from "../../src/sim/worldState";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
function game(){
  const world=createSimWorld({registry,seed:771,playerCount:2});
  const session=attachCombatPathing(world,registry,{width:64,height:64,docs});
  const economy=wrapEconomySession(world,registry);
  world.players.stock.fill(2000);world.players.popCap.fill(200);
  const food=resourceIndex(economy,"food"),stone=resourceIndex(economy,"stone");
  const unit=(x:number,y:number)=>spawnCatalogUnit(session,{contentId:"civilian",owner:0,x:fx(x),y:fx(y)});
  function place(id:string,x:number,y:number){
    const made=placeBuildingFoundation(economy,0,id,x,y);
    expect(made.ok).toBe(true);completeBuilding(economy,made.slot!);return made.slot!;
  }
  place("home_base",4,4);
  const silo=place("granary_silo",45,45);
  function source(x:number,y:number,remaining:number,resource=food,kind=SiteKind.Forage){
    const i=spawnResourceSite(world,{resourceIndex:resource,tileX:x,tileY:y,remaining});
    expect(i).toBeGreaterThanOrEqual(0);
    world.match.siteKind[i]=kind;world.match.occupied[y*64+x]=1;return i;
  }
  function ticks(n:number){for(let i=0;i<n;i++)stepMatch(economy,{aiMode:"none"});}
  const until=(pred:()=>boolean,max=1200)=>{for(let i=0;i<max&&!pred();i++)ticks(1);expect(pred()).toBe(true);};
  return {world,session,economy,food,stone,silo,unit,source,ticks,until,e:world.entities,m:world.match,s:world.resourceSites};
}

describe("Persistent gathering after delayed explicit taps",()=>{
  it("walks to a resource depleted during command travel latency, then finds its nearby same-type source",()=>{
    const {world,economy,unit,source,ticks,until,e,m,s}=game();
    const old=source(24,24,1),neighbor=source(27,24,300);
    const worker=unit(11.5,12.5),finisher=unit(23.5,24.5);
    enqueueCommand(world,{type:"gather",playerId:0,siteId:old,entityIds:[worker],tick:80});
    expect(assignGather(economy,finisher,old).ok).toBe(true);
    until(()=>s.alive[old]===0,75);
    ticks(81-world.tick);
    expect(e.orderType[worker]).toBe(OrderKind.SeekLast);
    expect(m.lastSiteX[worker]).toBe(fx(24));
    expect(m.lastSiteY[worker]).toBe(fx(24));
    until(()=>m.assignedSite[worker]===neighbor);
    expect(e.orderType[worker]).toBe(OrderKind.Gather);
  });

  it("walks to a site that filled before the queued gather arrived and continues to another nearby vein",()=>{
    const {world,economy,stone,unit,source,ticks,until,e,m,s}=game();
    const old=source(24,24,300000,stone,SiteKind.Stone),neighbor=source(27,24,300000,stone,SiteKind.Stone);
    const worker=unit(11.5,12.5);
    enqueueCommand(world,{type:"gather",playerId:0,siteId:old,entityIds:[worker],tick:20});
    const cap=siteCivilianCap(economy,old);
    for(let i=0;i<cap;i++)expect(assignGather(economy,unit(23.5,23.5+i%2),old).ok).toBe(true);
    expect(s.gatherers[old]).toBe(cap);
    ticks(21);
    expect(e.orderType[worker]).toBe(OrderKind.SeekLast);
    until(()=>m.assignedSite[worker]===neighbor);
    expect(e.orderType[worker]).toBe(OrderKind.Gather);
    expect(s.gatherers[old]).toBe(cap);
  });

  it("returns to the intended source if another reserved worker frees a place while it is walking",()=>{
    const {world,economy,stone,unit,source,ticks,until,e,m}=game();
    const old=source(24,24,300000,stone,SiteKind.Stone),neighbor=source(27,24,300000,stone,SiteKind.Stone);
    const worker=unit(11.5,12.5);
    enqueueCommand(world,{type:"gather",playerId:0,siteId:old,entityIds:[worker],tick:20});
    const cap=siteCivilianCap(economy,old);
    const crew=Array.from({length:cap},(_,i)=>unit(23.5,23.5+i%2));
    for(const id of crew)expect(assignGather(economy,id,old).ok).toBe(true);
    ticks(21);
    expect(e.orderType[worker]).toBe(OrderKind.SeekLast);
    enqueueCommand(world,{type:"stop",playerId:0,entityIds:[crew[0]!],tick:world.tick});
    until(()=>m.assignedSite[worker]!>=0);
    expect(m.assignedSite[worker]).toBe(old);
    expect(m.assignedSite[worker]).not.toBe(neighbor);
  });

  it("banks a partial cart with the old source's correct bonus before walking toward the new depleted target",()=>{
    const {world,economy,food,silo,unit,source,ticks,until,e,m,s}=game();
    const oldFood=source(43,45,300),newTarget=source(24,24,1);
    m.populated[silo]=8;
    const worker=unit(42.5,45.5);
    expect(assignGather(economy,worker,oldFood).ok).toBe(true);
    until(()=>m.carryAmount[worker]===5);
    const amount=m.carryAmount[worker]!,before=getPlayerStock(world,0,food);
    const delivered=computeDeliveredLoad(economy,silo,43,45,amount);
    expect(delivered).toBeGreaterThan(amount);
    enqueueCommand(world,{type:"gather",playerId:0,siteId:newTarget,entityIds:[worker],tick:world.tick+1});
    s.alive[newTarget]=0;s.remaining[newTarget]=0;m.occupied[24*64+24]=0;
    ticks(2);
    expect(e.orderType[worker]).toBe(OrderKind.Dropoff);
    expect(e.orderTarget[worker]).toBe(newTarget);
    expect(m.assignedSite[worker]).toBe(-1);
    expect(m.lastSiteX[worker]).toBe(fx(43));
    const restored=game();
    deserializeSimWorld(serializeSimWorld(world),restored.world,registry);
    attachCombatPathing(restored.world,registry,{width:64,height:64,docs});
    for(let i=0;i<1000&&m.carryAmount[worker]!>0;i++){ticks(1);restored.ticks(1);}
    expect(m.carryAmount[worker]).toBe(0);
    expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(world));
    expect(getPlayerStock(world,0,food)).toBe(before+delivered);
    expect(e.orderType[worker]).toBe(OrderKind.SeekLast);
    expect(m.lastSiteX[worker]).toBe(fx(24));
    expect(m.lastSiteY[worker]).toBe(fx(24));
  });
});
