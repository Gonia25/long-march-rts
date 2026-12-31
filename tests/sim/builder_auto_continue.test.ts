import { readFileSync } from "node:fs";
import { describe,expect,it } from "vitest";
import { DATA_FILE_NAMES,DataRegistry,type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromJsonNumber as fx } from "../../src/sim/math/fixed";
import { attachCombatPathing,spawnCatalogUnit } from "../../src/sim/pathing";
import { assignBuild } from "../../src/sim/systems/production";
import { killBuilding } from "../../src/sim/systems/casualties";
import { stepMatch } from "../../src/sim/step";
import { completeBuilding,placeBuildingFoundation } from "../../src/sim/world/placement";
import { OrderKind,wrapEconomySession } from "../../src/sim/world/session";
import { Terrain } from "../../src/sim/world/tileMap";
import { createSimWorld,computeSimStateHash64,deserializeSimWorld,enqueueCommand,serializeSimWorld } from "../../src/sim/worldState";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
function game(){
  const world=createSimWorld({registry,seed:438,playerCount:2});
  const session=attachCombatPathing(world,registry,{width:40,height:40,docs});
  const economy=wrapEconomySession(world,registry);
  world.players.stock.fill(2000);world.players.popCap.fill(200);
  const builder=spawnCatalogUnit(session,{contentId:"civilian",owner:0,x:fx(15.5),y:fx(15.5)});
  function place(id:string,x:number,y:number){
    const made=placeBuildingFoundation(economy,0,id,x,y);
    expect(made.ok).toBe(true);
    return made.slot!;
  }
  const ticks=(n:number)=>{for(let i=0;i<n;i++)stepMatch(economy,{aiMode:"none"});};
  return {world,session,economy,builder,place,ticks,e:world.entities,m:world.match,b:world.buildings};
}

describe("Hearth builders continue reachable local work",()=>{
  function dividingRiver(reachable:boolean){
    const f=game(),{world,m,b,e,builder,place,ticks,economy}=f;
    for(let y=0;y<40;y++)m.tiles[y*40+16]=Terrain.Water;
    const first=place("palisade_wall",15,16);
    const wrongSide=place("palisade_wall",18,15);
    const nearby=reachable?place("palisade_wall",10,15):-1;
    b.buildProgress[first]=65535;
    b.hp[first]=b.hpMax[first]!-1;
    expect(assignBuild(economy,builder,first)).toBe(true);
    ticks(1);
    expect(m.buildingComplete[first]).toBe(1);
    expect(e.alive[builder]).toBe(1);
    expect(world.players.defeated[0]).toBe(0);
    return {...f,first,wrongSide,nearby};
  }

  it("skips a geometrically nearer but unreachable foundation and finishes reachable local work",()=>{
    const {m,e,builder,nearby,wrongSide,ticks}=dividingRiver(true);
    expect(m.buildTarget[builder]).toBe(nearby);
    expect(e.orderType[builder]).toBe(OrderKind.Build);
    ticks(250);
    expect(m.buildingComplete[nearby]).toBe(1);
    expect(m.buildingComplete[wrongSide]).toBe(0);
    expect(e.orderType[builder]).toBe(OrderKind.None);
  });

  it("stops a completed builder instead of circling a finished wall if all nearby work is unreachable",()=>{
    const {m,e,builder,ticks}=dividingRiver(false);
    expect(m.buildTarget[builder]).toBe(-1);
    expect(e.orderType[builder]).toBe(OrderKind.None);
    ticks(20);
    expect(e.orderType[builder]).toBe(OrderKind.None);
  });

  function cutBuilderRoute(alternative:boolean){
    const f=game(),{economy,session,builder,place,ticks,e,m}=f;
    spawnCatalogUnit(session,{contentId:"civilian",owner:1,x:fx(35.5),y:fx(35.5)});
    const target=place("palisade_wall",25,15);
    const nearby=alternative?place("palisade_wall",13,18):-1;
    expect(assignBuild(economy,builder,target)).toBe(true);
    ticks(2);
    expect(e.posX[builder]!>>16).toBeLessThan(18);
    // Enemy construction is legal and can physically close the original
    // route while this civilian is still walking toward its foundation.
    for(let y=0;y<40;y++){
      const segment=placeBuildingFoundation(economy,1,"palisade_wall",18,y);
      expect(segment.ok,"segment "+y+": "+segment.reason).toBe(true);completeBuilding(economy,segment.slot!);
    }
    expect(m.buildingComplete[target]).toBe(0);
    return {...f,target,nearby};
  }

  it("does not remain stuck on an active distant foundation after construction seals its route",()=>{
    const {world,m,e,builder,target,nearby,ticks}=cutBuilderRoute(true);
    const restored=game();
    deserializeSimWorld(serializeSimWorld(world),restored.world,registry);
    attachCombatPathing(restored.world,registry,{width:40,height:40,docs});
    ticks(110);restored.ticks(110);
    expect(m.buildTarget[builder]).toBe(nearby);
    expect(e.orderTarget[builder]).toBe(nearby);
    ticks(260);restored.ticks(260);
    expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(world));
    expect(m.buildingComplete[nearby]).toBe(1);
    expect(m.buildingComplete[target]).toBe(0);
    expect(e.orderType[builder]).toBe(OrderKind.None);
  });

  it("frees an unreachable active builder when no reachable local work remains",()=>{
    const {m,e,builder,target,ticks}=cutBuilderRoute(false);
    ticks(110);
    expect(m.buildingComplete[target]).toBe(0);
    expect(e.orderType[builder]).toBe(OrderKind.None);
    expect(m.buildTarget[builder]).toBe(-1);
  });

  it("does not mistake a distant foundation in a reused destroyed slot for the builder's old target",()=>{
    const {world,economy,session,builder,place,ticks,e,m}=game();
    const first=place("palisade_wall",15,16);
    const nearby=place("palisade_wall",11,15);
    expect(assignBuild(economy,builder,first)).toBe(true);
    killBuilding(session,first);
    const replacement=place("palisade_wall",32,34);
    expect(replacement).toBe(first);
    const restored=game();
    deserializeSimWorld(serializeSimWorld(world),restored.world,registry);
    // Rebuild derived combat references exactly as ordinary saves do.
    attachCombatPathing(restored.world,registry,{width:40,height:40,docs});
    ticks(1);
    restored.ticks(1);
    expect(m.buildTarget[builder]).toBe(nearby);
    expect(e.orderTarget[builder]).toBe(nearby);
    ticks(240);
    restored.ticks(240);
    expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(world));
    expect(m.buildingComplete[nearby]).toBe(1);
    expect(m.buildingComplete[replacement]).toBe(0);
    expect(world.players.defeated[0]).toBe(0);
  });

  it("cancels a civilian's pending Populate when the old granary is destroyed and its slot reused",()=>{
    const {world,economy,session,builder,place,ticks,e,m}=game();
    const old=place("granary_silo",24,15);
    completeBuilding(economy,old);
    enqueueCommand(world,{type:"populate",playerId:0,entityIds:[builder],buildingSlot:old,tick:world.tick});
    ticks(1);
    expect(e.orderType[builder]).toBe(OrderKind.Populate);
    killBuilding(session,old);
    const newSilo=place("granary_silo",30,34);
    expect(newSilo).toBe(old);
    completeBuilding(economy,newSilo);
    ticks(1);
    expect(e.orderType[builder]).toBe(OrderKind.None);
    expect(m.populated[newSilo]).toBe(0);
  });
});
