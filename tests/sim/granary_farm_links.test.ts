import { readFileSync } from "node:fs";
import { describe,expect,it } from "vitest";
import { DATA_FILE_NAMES,DataRegistry,type DataBundleInput } from "../../src/sim/data/registry";
import { attachCombatPathing } from "../../src/sim/pathing";
import { killBuilding } from "../../src/sim/systems/casualties";
import { completeBuilding,placeBuildingFoundation } from "../../src/sim/world/placement";
import { wrapEconomySession } from "../../src/sim/world/session";
import { createSimWorld,deserializeSimWorld,serializeSimWorld,computeSimStateHash64 } from "../../src/sim/worldState";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const docs={gameDesignDocument:readFileSync("docs/GAME_DESIGN_DOCUMENT.md","utf8"),buildPlan:readFileSync("docs/BUILD_PLAN.md","utf8")};
function game(){
  const world=createSimWorld({registry,seed:921,playerCount:2});
  const session=attachCombatPathing(world,registry,{width:64,height:64,docs});
  const economy=wrapEconomySession(world,registry);
  world.players.stock.fill(2000);world.players.popCap.fill(200);
  function place(id:string,x:number,y:number){
    const made=placeBuildingFoundation(economy,0,id,x,y);
    expect(made.ok).toBe(true);completeBuilding(economy,made.slot!);return made.slot!;
  }
  function fullGranary(x:number,y:number){
    const silo=place("granary_silo",x,y),farms:number[]=[];
    for(const dy of [-2,0,2])for(const dx of [-2,0,2])if(dx||dy)farms.push(place("farm_plot",x+dx,y+dy));
    expect(farms.every(id=>world.match.farmSilo[id]===silo)).toBe(true);
    return {silo,farms};
  }
  return {world,session,economy,place,fullGranary,m:world.match,b:world.buildings};
}

describe("Granary service associations are physical, not recycled IDs",()=>{
  it("does not attach eight distant old farms to a new granary just because it reused a demolished silo's slot",()=>{
    const {session,economy,place,fullGranary,m}=game();
    const {silo,farms}=fullGranary(20,20);
    killBuilding(session,silo);
    expect(farms.every(id=>m.farmSilo[id]===-1)).toBe(true);
    const distant=place("granary_silo",40,40);
    expect(distant).toBe(silo);
    const ninth=placeBuildingFoundation(economy,0,"farm_plot",42,40);
    expect(ninth.ok).toBe(true);
    expect(m.farmSilo[ninth.slot!]).toBe(distant);
  });

  it("rebuilding a demolished granary in the original place reattaches old farms even when its slot differs",()=>{
    const {world,session,economy,place,fullGranary,m}=game();
    const {silo,farms}=fullGranary(20,20);
    killBuilding(session,silo);
    const distant=place("granary_silo",40,40);
    expect(distant).toBe(silo);
    const restored=game();
    deserializeSimWorld(serializeSimWorld(world),restored.world,registry);
    attachCombatPathing(restored.world,registry,{width:64,height:64,docs});
    const rebuilt=place("granary_silo",20,20);
    expect(restored.place("granary_silo",20,20)).toBe(rebuilt);
    expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(world));
    expect(rebuilt).not.toBe(silo);
    expect(farms.every(id=>m.farmSilo[id]===rebuilt)).toBe(true);
    const before=Array.from(world.players.stock);
    expect(placeBuildingFoundation(economy,0,"farm_plot",16,20)).toEqual({ok:false,reason:"granary farm cap"});
    expect(Array.from(world.players.stock)).toEqual(before);
  });

  it("does not charge a distant granary for old stale farm links already stored by a legacy save",()=>{
    const {world,session,place,fullGranary,m}=game();
    const {silo,farms}=fullGranary(20,20);
    killBuilding(session,silo);
    const distant=place("granary_silo",40,40);
    // Exact stale association shape produced by the pre-fix allocator.
    for(const farm of farms)m.farmSilo[farm]=distant;
    const loaded=game();
    deserializeSimWorld(serializeSimWorld(world),loaded.world,registry);
    const fresh=loaded.place("farm_plot",42,40);
    expect(loaded.m.farmSilo[fresh]).toBe(distant);
    const rebuilt=loaded.place("granary_silo",20,20);
    expect(farms.every(farm=>loaded.m.farmSilo[farm]===rebuilt)).toBe(true);
  });

  it("uses a second completed nearby granary with room instead of rejecting farms when the first is full",()=>{
    const {economy,place,fullGranary,m}=game();
    const {silo,farms}=fullGranary(20,20);
    const backup=place("granary_silo",16,24);
    const extra=placeBuildingFoundation(economy,0,"farm_plot",16,20);
    expect(extra.ok).toBe(true);
    expect(m.farmSilo[extra.slot!]).toBe(backup);
    expect(farms.every(id=>m.farmSilo[id]===silo)).toBe(true);
  });

  it("reattaches a surviving farm to another nearby granary after its original one falls",()=>{
    const {session,place,m}=game();
    const left=place("granary_silo",20,20),right=place("granary_silo",24,20);
    const common=place("farm_plot",22,20),farLeft=place("farm_plot",18,20);
    expect(m.farmSilo[common]).toBe(left);
    expect(m.farmSilo[farLeft]).toBe(left);
    killBuilding(session,left);
    expect(m.farmSilo[common]).toBe(right);
    expect(m.farmSilo[farLeft]).toBe(-1);
  });
});
