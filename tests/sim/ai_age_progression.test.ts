import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { completeBuildingNearHome, createHeadlessMatch } from "../../src/sim/ai/headlessSim";
import { perceiveWorld } from "../../src/sim/ai/perception";
import { buildHearth } from "../../src/sim/ai/hearthEconomy";
import { validateBuildingPlacement } from "../../src/sim/world/placement";
import { stepAISeat } from "../../src/sim/ai/stepAIOpponent";
import { runTechAgeDirector } from "../../src/sim/ai/techAgeDirector";
import type { DirectorContext } from "../../src/sim/ai/types";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { bindLobbyMatch } from "../../src/sim/serialization/matchRules";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { enqueueTrain } from "../../src/sim/systems/production";
import { canAgeUp } from "../../src/sim/systems/ageUp";
import { stepDawnRuntime } from "../../src/sim/simWorker";
import { getPlayerStock, setPlayerStock } from "../../src/sim/worldState";

const registry = DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name => [
  name.slice(0, -5), JSON.parse(readFileSync("data/" + name, "utf8")),
])) as unknown as DataBundleInput);

function readyTown(cap: number) {
  const match = createHeadlessMatch(registry, 15);
  const {world,runtime,dawn} = match;
  const lobby = defaultSkirmishLobbyConfig(registry,15);
  lobby.startAge = 4;
  lobby.endAge = cap;
  bindLobbyMatch(world,lobby);
  world.players.age[0] = 4;
  const home = perceiveWorld(world,0).ownBuildings.find(i => registry.buildings[world.buildings.typeIndex[i]!]!.id==="home_base")!;
  completeBuildingNearHome(match,"research_hall",12,12);
  completeBuildingNearHome(match,"war_crucible",17,12);
  completeBuildingNearHome(match,"mercenary_guild",22,12);
  completeBuildingNearHome(match,"guard_tower",25,12);
  completeBuildingNearHome(match,"granary_silo",12,20);
  for(let i=0;i<6;i++)setPlayerStock(world,0,i,10_000);
  expect(enqueueTrain(dawn.economy,0,home,"civilian").ok).toBe(true);
  const next=registry.agesById.get(5)!.cost;
  const amounts=[next.food,next.water,next.wood,next.stone,next.gold,next.copper];
  for(let i=0;i<6;i++)setPlayerStock(world,0,i,amounts[i]!);
  const ctx:DirectorContext={world,runtime,playerId:0,perception:perceiveWorld(world,0),difficulty:"normal",commands:[]};
  return {match,home,ctx,amounts};
}

describe("AI age progression uses real production queues and lobby rules",()=>{
  it("advances ahead of a queued civilian, without competing research spending the exact reserve",()=>{
    const {match,home,ctx,amounts}=readyTown(18);
    expect(canAgeUp(match.dawn.economy,0,home)).toEqual({ok:true});
    runTechAgeDirector(ctx);
    expect(ctx.commands).toEqual([{type:"ageUp",tick:ctx.world.tick,playerId:0,buildingSlot:home}]);
    ctx.world.commandQueue.commands.push(...ctx.commands);
    ctx.world.commandQueue.count=ctx.commands.length;
    stepDawnRuntime(match.dawn,"none","normal");
    expect(match.dawn.economy.queues[home]!.map(q=>q.kind)).toEqual(["age","unit"]);
    expect(Array.from({length:6},(_,i)=>getPlayerStock(ctx.world,0,i))).toEqual(amounts.map(()=>0));
  });
  it("protects the age-up budget against same-tick research from the modern director",()=>{
    const match=createHeadlessMatch(registry,15);
    const {world,dawn}=match;
    const lobby=defaultSkirmishLobbyConfig(registry,15);
    lobby.startAge=10; lobby.endAge=18;
    bindLobbyMatch(world,lobby);
    world.players.age[0]=10; world.tick=1;
    const home=perceiveWorld(world,0).ownBuildings.find(i=>registry.buildings[world.buildings.typeIndex[i]!]!.id==="home_base")!;
    const hx=world.buildings.tileX[home]!,hy=world.buildings.tileY[home]!;
    completeBuildingNearHome(match,"power_plant",hx+5,hy);
    completeBuildingNearHome(match,"armor_foundry",hx+5,hy+5);
    const next=registry.agesById.get(11)!.cost;
    const amounts=[next.food,next.water,next.wood,next.stone,next.gold,next.copper];
    for(let i=0;i<6;i++)setPlayerStock(world,0,i,amounts[i]!);
    expect(canAgeUp(dawn.economy,0,home)).toEqual({ok:true});
    const commands=stepAISeat(world,0,"normal");
    expect(commands.filter(c=>c.type==="train"||c.type==="research"||c.type==="build")).toEqual([]);
    expect(commands.some(c=>c.type==="ageUp")).toBe(true);
    world.commandQueue.commands.push(...commands);
    world.commandQueue.count=commands.length;
    stepDawnRuntime(dawn,"none","normal");
    expect(dawn.economy.queues[home]![0]?.kind).toBe("age");
    expect(Array.from({length:6},(_,i)=>getPlayerStock(world,0,i))).toEqual(amounts.map(()=>0));
  });
  it("builds a legal alternative prerequisite when the first type is unaffordable",()=>{
    const match=createHeadlessMatch(registry,15);
    const {world,runtime,dawn}=match;
    const lobby=defaultSkirmishLobbyConfig(registry,15);
    lobby.startAge=12; lobby.endAge=18;
    bindLobbyMatch(world,lobby);
    world.players.age[0]=12;
    const home=perceiveWorld(world,0).ownBuildings.find(i=>registry.buildings[world.buildings.typeIndex[i]!]!.id==="home_base")!;
    const hx=world.buildings.tileX[home]!,hy=world.buildings.tileY[home]!;
    completeBuildingNearHome(match,"war_camp",hx+5,hy);
    completeBuildingNearHome(match,"granary_silo",hx,hy+5);
    completeBuildingNearHome(match,"sling_grounds",hx-5,hy);
    completeBuildingNearHome(match,"farm_plot",hx+5,hy+5);
    runtime.fogByPlayer[0]!.cells.fill(2);
    const cost=registry.buildingsById.get("missile_tower")!.cost;
    const amounts=[cost.food,cost.water,cost.wood,cost.stone,cost.gold,cost.copper];
    for(let i=0;i<6;i++)setPlayerStock(world,0,i,amounts[i]!);
    const ctx:DirectorContext={world,runtime,playerId:0,perception:perceiveWorld(world,0),difficulty:"normal",commands:[]};
    buildHearth(ctx);
    const cmd=ctx.commands.find(c=>c.type==="build");
    expect(cmd).toMatchObject({type:"build",buildingId:"missile_tower"});
    if(cmd?.type!=="build")throw Error("missing lawful prerequisite");
    expect(validateBuildingPlacement(dawn.economy,0,cmd.buildingId,cmd.x>>16,cmd.y>>16)).toEqual({ok:true});
  });
  it("does not submit invalid age-up commands at the configured ending age",()=>{
    const {match,home,ctx}=readyTown(4);
    expect(canAgeUp(match.dawn.economy,0,home)).toEqual({ok:false,reason:"lobby end age"});
    runTechAgeDirector(ctx);
    expect(ctx.commands.some(c=>c.type==="ageUp")).toBe(false);
    expect(ctx.commands.some(c=>c.type==="research")).toBe(true);
  });
});
