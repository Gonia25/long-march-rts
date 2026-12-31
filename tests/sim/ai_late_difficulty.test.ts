import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { completeBuildingNearHome, createHeadlessMatch, spawnFriendlyUnit } from "../../src/sim/ai/headlessSim";
import { runCounterCompDirector } from "../../src/sim/ai/counterCompDirector";
import { perceiveWorld } from "../../src/sim/ai/perception";
import type { DirectorContext, AIDifficulty } from "../../src/sim/ai/types";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromInt } from "../../src/sim/math/fixed";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { bindLobbyMatch } from "../../src/sim/serialization/matchRules";
import { enqueueTrain } from "../../src/sim/systems/production";
import { getPlayerStock, setPlayerStock } from "../../src/sim/worldState";

const registry = DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name => [
  name.slice(0, -5), JSON.parse(readFileSync("data/" + name, "utf8")),
])) as unknown as DataBundleInput);

function town() {
  const match=createHeadlessMatch(registry,15);
  const {world,runtime}=match;
  const lobby=defaultSkirmishLobbyConfig(registry,15);
  lobby.startAge=7; lobby.endAge=18;
  bindLobbyMatch(world,lobby);
  world.players.age[0]=7;
  const home=perceiveWorld(world,0).ownBuildings.find(i=>registry.buildings[world.buildings.typeIndex[i]!]!.id==="home_base")!;
  const hx=world.buildings.tileX[home]!, hy=world.buildings.tileY[home]!;
  const camp=completeBuildingNearHome(match,"war_camp",hx+5,hy);
  for(let i=0;i<4;i++)spawnFriendlyUnit(match,"clubman",hx+5+i,hy+5);
  const perception=perceiveWorld(world,0);
  perception.scoutedEnemies=[];perception.visibleEnemyBuildings=[];
  perception.military=perception.military.slice(0,4);
  const cost=registry.unitsById.get("matchlock_gunner")!.cost;
  const amounts=[cost.food,cost.water,cost.wood,cost.stone,cost.gold,cost.copper];
  for(let i=0;i<6;i++)setPlayerStock(world,0,i,amounts[i]!);
  const command=(difficulty:AIDifficulty,raid=false)=>{
    if(raid) {
      const attacker=registry.unitsById.get("clubman")!;
      perception.scoutedEnemies=[{slot:999,typeId:attacker.id,kind:"unit",armorClass:attacker.armor_class,
        damageClass:attacker.damage_class,x:fxFromInt(hx+3),y:fxFromInt(hy+3),hp:20,cloaked:false}];
    }
    const ctx:DirectorContext={world,runtime,perception,playerId:0,difficulty,commands:[]};
    runCounterCompDirector(ctx);
    return ctx.commands.find(c=>c.type==="train");
  };
  return {match,camp,command,amounts};
}

describe("Late Brutal opponents budget real resources, never bonus stock",()=>{
  it("reserves the next worker in a quiet town instead of exhausting food on the normal counter",()=>{
    const {command,amounts,match}=town();
    expect(command("normal")).toMatchObject({type:"train",unitId:"matchlock_gunner"});
    expect(command("hard")).toMatchObject({type:"train",unitId:"matchlock_gunner"});
    expect(command("brutal")).toBeUndefined();
    expect(Array.from({length:6},(_,i)=>getPlayerStock(match.world,0,i))).toEqual(amounts);
  });
  it("releases the worker reserve under a local raid and pays the same legal unit price",()=>{
    const {command,amounts,match,camp}=town();
    const cmd=command("brutal",true);
    expect(cmd).toMatchObject({type:"train",unitId:"matchlock_gunner",buildingSlot:camp});
    if(cmd?.type!=="train")throw Error("missing counter");
    expect(enqueueTrain(match.dawn.economy,0,camp,cmd.unitId).ok).toBe(true);
    expect(Array.from({length:6},(_,i)=>getPlayerStock(match.world,0,i))).toEqual(amounts.map(()=>0));
  });
});
