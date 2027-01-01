import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createHeadlessMatch, spawnFriendlyUnit } from "../../src/sim/ai/headlessSim";
import { staffHearth } from "../../src/sim/ai/hearthEconomy";
import { perceiveWorld } from "../../src/sim/ai/perception";
import type { DirectorContext,AIDifficulty } from "../../src/sim/ai/types";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { bindLobbyMatch } from "../../src/sim/serialization/matchRules";
import { OrderKind,SiteKind } from "../../src/sim/world/session";
import { getPlayerStock,setPlayerStock,spawnResourceSite } from "../../src/sim/worldState";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
  name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8")),
])) as unknown as DataBundleInput);

describe("Late Standard land AI food shortage",()=>{
  it("uses a real available worker to restore its immediate food budget without changing stock or Easy",()=>{
    const match=createHeadlessMatch(registry,17);
    const {world,runtime}=match;
    const lobby=defaultSkirmishLobbyConfig(registry,17);
    lobby.startAge=10;lobby.endAge=18;lobby.gameModeId="standard";
    bindLobbyMatch(world,lobby);world.players.age[0]=10;
    const home=perceiveWorld(world,0).ownBuildings.find(i=>registry.buildings[world.buildings.typeIndex[i]!]!.id==="home_base")!;
    const x=world.buildings.tileX[home]!+5,y=world.buildings.tileY[home]!+2;
    const working=spawnFriendlyUnit(match,"civilian",x,y);
    const idle=spawnFriendlyUnit(match,"civilian",x,y+1);
    world.resourceSites.count=0;world.resourceSites.alive.fill(0);
    const food=spawnResourceSite(world,{tileX:x+1,tileY:y,resourceIndex:0,remaining:300});
    world.match.siteKind[food]=SiteKind.Forage;
    const wood=spawnResourceSite(world,{tileX:x+2,tileY:y,resourceIndex:2,remaining:300});
    world.match.assignedSite[working]=food;
    world.entities.orderType[working]=OrderKind.Gather;
    world.resourceSites.gatherers[food]=1;
    for(let i=0;i<6;i++)setPlayerStock(world,0,i,0);
    runtime.fogByPlayer[0]!.cells.fill(2);
    const perception=perceiveWorld(world,0);
    perception.civilians=[working,idle];perception.ownBuildings=[home];perception.scoutedEnemies=[];
    const choose=(difficulty:AIDifficulty)=>{
      const ctx:DirectorContext={world,runtime,perception,playerId:0,difficulty,commands:[]};
      staffHearth(ctx);
      return ctx.commands;
    };
    expect(choose("easy")).toEqual([{type:"gather",entityIds:[idle],siteId:wood,playerId:0,tick:world.tick}]);
    expect(choose("normal")).toEqual([{type:"gather",entityIds:[idle],siteId:food,playerId:0,tick:world.tick}]);
    expect(Array.from({length:6},(_,i)=>getPlayerStock(world,0,i))).toEqual([0,0,0,0,0,0]);
    expect(world.resourceSites.gatherers[food]).toBe(1);
  });
});
