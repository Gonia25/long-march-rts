import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { completeBuildingNearHome,createHeadlessMatch,spawnFriendlyUnit } from "../../src/sim/ai/headlessSim";
import { runCounterCompDirector } from "../../src/sim/ai/counterCompDirector";
import { perceiveWorld } from "../../src/sim/ai/perception";
import type { DirectorContext } from "../../src/sim/ai/types";
import { DATA_FILE_NAMES,DataRegistry,type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromInt } from "../../src/sim/math/fixed";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { bindLobbyMatch } from "../../src/sim/serialization/matchRules";
import { enqueueTrain } from "../../src/sim/systems/production";
import { getPlayerStock,setPlayerStock } from "../../src/sim/worldState";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
  name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8")),
])) as unknown as DataBundleInput);

function establishedTown(){
  const match=createHeadlessMatch(registry,15);
  const {world,runtime}=match;
  const lobby=defaultSkirmishLobbyConfig(registry,15);
  lobby.startAge=14;lobby.endAge=18;lobby.gameModeId="standard";
  bindLobbyMatch(world,lobby);world.players.age[0]=14;
  const home=perceiveWorld(world,0).ownBuildings.find(i=>registry.buildings[world.buildings.typeIndex[i]!]!.id==="home_base")!;
  const hx=world.buildings.tileX[home]!,hy=world.buildings.tileY[home]!;
  completeBuildingNearHome(match,"war_camp",hx+5,hy);
  completeBuildingNearHome(match,"sling_grounds",hx+5,hy+5);
  const military=[0,1,2].map(i=>spawnFriendlyUnit(match,"clubman",hx+i,hy+6));
  const civilians=Array.from({length:10},(_,i)=>spawnFriendlyUnit(match,"civilian",hx+i%4,hy+7+Math.floor(i/4)));
  const perception=perceiveWorld(world,0);
  perception.civilians=civilians;perception.military=military;
  perception.scoutedEnemies=[];perception.visibleEnemyBuildings=[];
  const setStock=(amounts:number[])=>{for(let i=0;i<6;i++)setPlayerStock(world,0,i,amounts[i]!);};
  const command=(raid=false)=>{
    if(raid){
      const enemy=registry.unitsById.get("clubman")!;
      perception.scoutedEnemies=[{slot:999,typeId:enemy.id,kind:"unit",armorClass:enemy.armor_class,damageClass:enemy.damage_class,
        x:fxFromInt(hx+3),y:fxFromInt(hy+3),hp:enemy.hp,cloaked:false}];
    }else perception.scoutedEnemies=[];
    const ctx:DirectorContext={world,runtime,perception,playerId:0,difficulty:"normal",commands:[]};
    runCounterCompDirector(ctx);
    return ctx.commands.find(c=>c.type==="train");
  };
  return {match,setStock,command};
}

describe("Late land army keeps a reachable current-era production budget",()=>{
  it("banks a near-era unit when the town has three defenders, but recruits an available defender during a visible raid",()=>{
    const {match,setStock,command}=establishedTown();
    const partial=[50,50,20,0,50,60];
    setStock(partial);
    expect(command()).toBeUndefined();
    expect(Array.from({length:6},(_,i)=>getPlayerStock(match.world,0,i))).toEqual(partial);
    const emergency=command(true);
    expect(emergency?.type).toBe("train");
    if(emergency?.type!=="train")throw Error("missing paid defender");
    expect(enqueueTrain(match.dawn.economy,0,emergency.buildingSlot,emergency.unitId).ok).toBe(true);
  });
  it("actually recruits a current-era unit from its existing producer after sufficient materials are available",()=>{
    const {match,setStock,command}=establishedTown();
    const unit=registry.unitsById.get("exo_breacher")!;
    const c=unit.cost;
    const stock=[c.food,c.water,c.wood,c.stone,c.gold,c.copper];
    setStock(stock);
    const cmd=command();
    expect(cmd?.type).toBe("train");
    if(cmd?.type!=="train")throw Error("missing current-era unit");
    const recruited=registry.unitsById.get(cmd.unitId)!;
    expect(recruited.age).toBeGreaterThanOrEqual(12);
    expect(enqueueTrain(match.dawn.economy,0,cmd.buildingSlot,cmd.unitId).ok).toBe(true);
  });
});
