import { readFileSync } from "node:fs";
import { describe,expect,it } from "vitest";
import { completeBuildingNearHome,createHeadlessMatch,spawnFriendlyUnit } from "../../src/sim/ai/headlessSim";
import { buildHearth } from "../../src/sim/ai/hearthEconomy";
import { perceiveWorld } from "../../src/sim/ai/perception";
import type { DirectorContext } from "../../src/sim/ai/types";
import { DATA_FILE_NAMES,DataRegistry,type DataBundleInput } from "../../src/sim/data/registry";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { bindLobbyMatch } from "../../src/sim/serialization/matchRules";
import { stepDawnRuntime } from "../../src/sim/simWorker";
import { workPoint } from "../../src/sim/systems/workPositions";
import { Terrain } from "../../src/sim/world/tileMap";
import { OrderKind } from "../../src/sim/world/session";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
  name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8")),
])) as unknown as DataBundleInput);

describe("AI stalled construction uses a reachable crew",()=>{
  it("chooses a farther worker who can actually resume a foundation across a local obstruction",()=>{
    const match=createHeadlessMatch(registry,17);
    const {world,runtime,dawn}=match;
    const lobby=defaultSkirmishLobbyConfig(registry,17);
    bindLobbyMatch(world,lobby);
    const home=perceiveWorld(world,0).ownBuildings.find(i=>registry.buildings[world.buildings.typeIndex[i]!]!.id==="home_base")!;
    const hx=world.buildings.tileX[home]!,hy=world.buildings.tileY[home]!;
    const x=hx+10,y=hy+4;
    const foundation=completeBuildingNearHome(match,"war_camp",x,y);
    world.match.buildingComplete[foundation]=0;
    runtime.completedBuildings[foundation]=0;
    world.buildings.buildProgress[foundation]=0;
    const nearest=spawnFriendlyUnit(match,"civilian",x-2,y+1);
    const reachable=spawnFriendlyUnit(match,"civilian",x+7,y+1);
    const m=world.match,w=m.mapWidth;
    m.tiles.fill(Terrain.Water);
    const land=(left:number,top:number,right:number,bottom:number)=>{
      for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++)m.tiles[j*w+i]=Terrain.Grass;
    };
    land(hx-2,hy-2,hx+4,hy+4);
    land(x-3,y,x-2,y+2);
    land(x,y-1,x+8,y+4);
    expect(workPoint(world,nearest,{x,y,w:3,h:3},false)).toBeUndefined();
    expect(workPoint(world,reachable,{x,y,w:3,h:3},false)).toBeDefined();
    runtime.fogByPlayer[0]!.cells.fill(2);
    const perception=perceiveWorld(world,0);
    perception.civilians=[nearest,reachable];perception.ownBuildings=[home,foundation];perception.scoutedEnemies=[];
    const ctx:DirectorContext={world,runtime,perception,playerId:0,difficulty:"normal",commands:[]};
    buildHearth(ctx);
    expect(ctx.commands).toEqual([{type:"repair",tick:world.tick,playerId:0,buildingSlot:foundation,entityIds:[reachable]}]);
    world.commandQueue.commands.push(...ctx.commands);
    world.commandQueue.count=ctx.commands.length;
    stepDawnRuntime(dawn,"none","normal");
    expect(world.match.buildTarget[reachable]).toBe(foundation);
    expect(world.entities.orderType[reachable]).toBe(OrderKind.Build);
    expect(world.match.buildTarget[nearest]).not.toBe(foundation);
  });
});
