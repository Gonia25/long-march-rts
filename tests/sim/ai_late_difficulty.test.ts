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

function town(age=7, unitId="matchlock_gunner",guards=4,version?:1|2) {
  const match=createHeadlessMatch(registry,15);
  const {world,runtime}=match;
  const lobby=defaultSkirmishLobbyConfig(registry,15);delete lobby.homeOrdersVersion;
  lobby.startAge=age; lobby.endAge=18;if(version!==undefined)lobby.gameplayRulesVersion=version;
  bindLobbyMatch(world,lobby);
  world.players.age[0]=age;
  const home=perceiveWorld(world,0).ownBuildings.find(i=>registry.buildings[world.buildings.typeIndex[i]!]!.id==="home_base")!;
  const hx=world.buildings.tileX[home]!, hy=world.buildings.tileY[home]!;
  const camp=completeBuildingNearHome(match,"war_camp",hx+5,hy);
  for(let i=0;i<guards;i++)spawnFriendlyUnit(match,"clubman",hx+5+i,hy+5);
  const perception=perceiveWorld(world,0);
  perception.scoutedEnemies=[];perception.visibleEnemyBuildings=[];
  perception.military=perception.military.slice(0,guards);
  const cost=registry.unitsById.get(unitId)!.cost;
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


describe("Antiquity Brutal opponents use scoped fair-resource planning",()=>{
 it("keeps Age 6 counter behavior outside the measured extension",()=>{
  const {command}=town(6,"bastion_swordsman");
  expect(command("brutal")).toEqual(command("hard"));
 });
 for(const [age,unitId] of [[4,"alloy_phalanx"],[5,"legionary"]] as const){
  it(`Age ${age} saves worker budget in peace and spends real resources under raid`,()=>{
   const {command,amounts,match,camp}=town(age,unitId);
   expect(command("hard")).toMatchObject({type:"train",unitId});
   expect(command("brutal")).toBeUndefined();
   expect(Array.from({length:6},(_,i)=>getPlayerStock(match.world,0,i))).toEqual(amounts);
   const cmd=command("brutal",true);
   expect(cmd).toMatchObject({type:"train",unitId,buildingSlot:camp});
   if(cmd?.type!=="train")throw Error("missing counter");
   expect(enqueueTrain(match.dawn.economy,0,camp,cmd.unitId).ok).toBe(true);
   expect(Array.from({length:6},(_,i)=>getPlayerStock(match.world,0,i))).toEqual(amounts.map(()=>0));
  });
 }
});

it("new-rules Hard keeps a modest worker reserve only with a real garrison, then releases it under raid",()=>{
 const {command,amounts,match,camp}=town(7,"bastion_swordsman",5,2);
 expect(command("normal")).toMatchObject({type:"train",unitId:"bastion_swordsman"});
 expect(command("hard")).toBeUndefined();
 expect(Array.from({length:6},(_,i)=>getPlayerStock(match.world,0,i))).toEqual(amounts);
 const cmd=command("hard",true);if(cmd?.type!=="train")throw Error("missing Hard paid local defence");
 expect(enqueueTrain(match.dawn.economy,0,camp,cmd.unitId).ok).toBe(true);
 const cost=registry.unitsById.get(cmd.unitId)!.cost;const paid=[cost.food,cost.water,cost.wood,cost.stone,cost.gold,cost.copper];
 expect(Array.from({length:6},(_,i)=>getPlayerStock(match.world,0,i))).toEqual(amounts.map((v,i)=>v-paid[i]!));
 expect(town(7,"bastion_swordsman",5,1).command("hard")).toMatchObject({type:"train",unitId:"bastion_swordsman"});
});
it("leaves new-rules Hard Age 6 and old-rules Hard unchanged where planner was not validated",()=>{
 const {command}=town(6,"bastion_swordsman",5,2);expect(command("hard")).toEqual(command("normal"));
});
