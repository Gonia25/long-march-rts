import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { completeBuildingNearHome, createHeadlessMatch } from "../../src/sim/ai/headlessSim";
import { runCounterCompDirector } from "../../src/sim/ai/counterCompDirector";
import { canAfford, quotedTrainingCost } from "../../src/sim/ai/content";
import { perceiveWorld } from "../../src/sim/ai/perception";
import type { DirectorContext } from "../../src/sim/ai/types";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { trainingFlags,trainingQuote } from "../../src/sim/data/advances";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { bindLobbyMatch } from "../../src/sim/serialization/matchRules";
import { enqueueTrain } from "../../src/sim/systems/production";
import { getPlayerStock, setPlayerStock } from "../../src/sim/worldState";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
  name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8")),
])) as unknown as DataBundleInput);

describe("AI training budget uses the same researched price as production",()=>{
  it.each([
    {age:7,producer:"cartwright_pit",tech:"tech_a7_eco",unitId:"field_cannon"},
    {age:16,producer:"war_camp",tech:"tech_a16_eco",unitId:"rail_lance_inf"},
  ])("can actually recruit discounted $unitId when its list price is unaffordable",({age,producer,tech,unitId})=>{
    const match=createHeadlessMatch(registry,15);
    const {world,runtime,dawn}=match;
    const lobby=defaultSkirmishLobbyConfig(registry,15);
    lobby.startAge=age;lobby.endAge=18;
    bindLobbyMatch(world,lobby);world.players.age[0]=age;
    const home=perceiveWorld(world,0).ownBuildings.find(i=>registry.buildings[world.buildings.typeIndex[i]!]!.id==="home_base")!;
    const camp=completeBuildingNearHome(match,producer,world.buildings.tileX[home]!+5,world.buildings.tileY[home]!);
    runtime.researchedTechs[0]!.add(tech);
    dawn.economy.researched[0]!.add(tech);
    const gun=registry.unitsById.get(unitId)!;
    const quote=trainingQuote(registry,-1,gun,trainingFlags(runtime.researchedTechs[0])).cost;
    const amounts=[quote.food,quote.water,quote.wood,quote.stone,quote.gold,quote.copper];
    for(let i=0;i<6;i++)setPlayerStock(world,0,i,amounts[i]!);
    const perception=perceiveWorld(world,0);
    perception.scoutedEnemies=[];perception.visibleEnemyBuildings=[];
    const ctx:DirectorContext={world,runtime,perception,playerId:0,difficulty:"normal",commands:[]};
    expect(canAfford(world,registry,0,gun.cost)).toBe(false);
    expect(quotedTrainingCost(ctx,gun)).toEqual(quote);
    runCounterCompDirector(ctx);
    const train=ctx.commands.find(c=>c.type==="train");
    expect(train).toMatchObject({type:"train",unitId:gun.id,buildingSlot:camp});
    if(train?.type!=="train")throw Error("missing affordable unit");
    expect(enqueueTrain(dawn.economy,0,camp,train.unitId).ok).toBe(true);
    expect(Array.from({length:6},(_,i)=>getPlayerStock(world,0,i))).toEqual(amounts.map(()=>0));
  });
});
