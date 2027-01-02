import { readFileSync } from "node:fs";
import { describe,expect,it } from "vitest";
import { completeBuildingNearHome,createHeadlessMatch,spawnEnemyUnit } from "../../src/sim/ai/headlessSim";
import { chooseCounterUnit,runCounterCompDirector } from "../../src/sim/ai/counterCompDirector";
import { perceiveWorld } from "../../src/sim/ai/perception";
import type { DirectorContext } from "../../src/sim/ai/types";
import { DATA_FILE_NAMES,DataRegistry,type DataBundleInput } from "../../src/sim/data/registry";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { bindLobbyMatch } from "../../src/sim/serialization/matchRules";
import { enqueueTrain } from "../../src/sim/systems/production";
import { setPlayerStock,getPlayerStock } from "../../src/sim/worldState";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
  name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8")),
])) as unknown as DataBundleInput);

function twoFactories(mode:"deathmatch"|"standard",raid=false,version:1|2|undefined=2){
  const match=createHeadlessMatch(registry,15);
  const {world,runtime,dawn}=match;
  const lobby=defaultSkirmishLobbyConfig(registry,15);delete lobby.homeOrdersVersion;
  if(version!==undefined)lobby.gameplayRulesVersion=version;lobby.startAge=14;lobby.endAge=18;lobby.gameModeId=mode;
  bindLobbyMatch(world,lobby);world.players.age[0]=14;
  const home=perceiveWorld(world,0).ownBuildings.find(i=>registry.buildings[world.buildings.typeIndex[i]!]!.id==="home_base")!;
  const hx=world.buildings.tileX[home]!,hy=world.buildings.tileY[home]!;
  completeBuildingNearHome(match,"war_camp",hx+5,hy);
  completeBuildingNearHome(match,"cyber_foundry",hx+5,hy+5);
  const stock=registry.modes.game_modes.find(m=>m.id==="deathmatch")!.starting_resources;
  const amounts=[stock.food,stock.water,stock.wood,stock.stone,stock.gold,stock.copper];
  for(let i=0;i<6;i++)setPlayerStock(world,0,i,amounts[i]!);
  if(raid)spawnEnemyUnit(match,"clubman",hx+3,hy+3);
  const perception=perceiveWorld(world,0);if(!raid)perception.scoutedEnemies=[];perception.visibleEnemyBuildings=[];
  const ctx:DirectorContext={world,runtime,perception,playerId:0,difficulty:"normal",commands:[]};
  const best=chooseCounterUnit(ctx)!;
  const bestSlot=perception.ownBuildings.find(i=>registry.buildings[world.buildings.typeIndex[i]!]!.id===best.building_id)!;
  expect(enqueueTrain(dawn.economy,0,bestSlot,best.id).ok).toBe(true);
  return {match,ctx,bestSlot};
}

describe("Late land Deathmatch uses independently available paid production",()=>{
  it("recruits a legal second counter rather than idling behind the top counter's occupied queue",()=>{
    const {match,ctx,bestSlot}=twoFactories("deathmatch");
    runCounterCompDirector(ctx);
    const cmd=ctx.commands.find(c=>c.type==="train");
    expect(cmd?.type).toBe("train");
    if(cmd?.type!=="train")throw Error("missing second production order");
    expect(cmd.buildingSlot).not.toBe(bestSlot);
    const before=Array.from({length:6},(_,i)=>getPlayerStock(ctx.world,0,i));
    const cost=registry.unitsById.get(cmd.unitId)!.cost;
    const amounts=[cost.food,cost.water,cost.wood,cost.stone,cost.gold,cost.copper];
    expect(enqueueTrain(match.dawn.economy,0,cmd.buildingSlot,cmd.unitId).ok).toBe(true);
    expect(Array.from({length:6},(_,i)=>getPlayerStock(ctx.world,0,i))).toEqual(before.map((v,i)=>v-amounts[i]!));
  });
  it("Hard recruits a legal available counter during a real visible local raid",()=>{
    const {match,ctx,bestSlot}=twoFactories("standard",true);
    expect(ctx.perception.scoutedEnemies.length).toBeGreaterThan(0);
    ctx.difficulty="hard";runCounterCompDirector(ctx);
    const cmd=ctx.commands.find(c=>c.type==="train");
    if(cmd?.type!=="train")throw Error("missing Hard counter");
    expect(cmd.buildingSlot).not.toBe(bestSlot);
    expect(enqueueTrain(match.dawn.economy,0,cmd.buildingSlot,cmd.unitId).ok).toBe(true);
  });
  it("does not alter old rules Hard production",()=>{
    const {ctx}=twoFactories("standard",true,1);ctx.difficulty="hard";runCounterCompDirector(ctx);
    expect(ctx.commands.some(c=>c.type==="train")).toBe(false);
  });
  it("leaves Standard's restrained production policy untouched",()=>{
    const {ctx}=twoFactories("standard");
    runCounterCompDirector(ctx);
    expect(ctx.commands.some(c=>c.type==="train")).toBe(false);
  });
});
