import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createHeadlessMatch, spawnFriendlyUnit } from "../../src/sim/ai/headlessSim";
import { staffHearth } from "../../src/sim/ai/hearthEconomy";
import { perceiveWorld } from "../../src/sim/ai/perception";
import type { DirectorContext } from "../../src/sim/ai/types";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { bindLobbyMatch } from "../../src/sim/serialization/matchRules";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { Terrain } from "../../src/sim/world/tileMap";
import { setPlayerStock, spawnResourceSite } from "../../src/sim/worldState";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
  name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8")),
])) as unknown as DataBundleInput);

describe("AI loaded worker recovery",()=>{
  it("does not reserve another gather job while all accepting banks are unreachable, and resumes if a route opens",()=>{
    const match=createHeadlessMatch(registry,17);
    const {world,runtime}=match;
    const lobby=defaultSkirmishLobbyConfig(registry,17);
    bindLobbyMatch(world,lobby);
    const initial=perceiveWorld(world,0);
    const home=initial.ownBuildings.find(i=>registry.buildings[world.buildings.typeIndex[i]!]!.id==="home_base")!;
    const hx=world.buildings.tileX[home]!,hy=world.buildings.tileY[home]!;
    const x=hx+14,y=hy+2;
    const worker=spawnFriendlyUnit(match,"civilian",x,y);
    const m=world.match,w=m.mapWidth;
    m.tiles.fill(Terrain.Water);m.occupied.fill(0);
    const land=(left:number,top:number,right:number,bottom:number)=>{
      for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++)m.tiles[j*w+i]=Terrain.Grass;
    };
    land(hx-2,hy-2,hx+6,hy+6);
    land(x-2,y-2,x+2,y+2);
    m.carryAmount[worker]=15;m.carryResource[worker]=5;
    world.resourceSites.count=0;world.resourceSites.alive.fill(0);
    const site=spawnResourceSite(world,{tileX:x+1,tileY:y,resourceIndex:2,remaining:300});
    for(let i=0;i<6;i++)setPlayerStock(world,0,i,0);
    runtime.fogByPlayer[0]!.cells.fill(2);
    const perception=perceiveWorld(world,0);
    perception.civilians=[worker];perception.ownBuildings=[home];perception.scoutedEnemies=[];
    const ctx:DirectorContext={world,runtime,perception,playerId:0,difficulty:"normal",commands:[]};
    staffHearth(ctx);
    expect(ctx.commands).toEqual([]);
    expect(world.resourceSites.gatherers[site]).toBe(0);
    // A real ford or freed path is enough; no remembered blacklist.
    land(hx+6,y,x-2,y);
    staffHearth(ctx);
    expect(ctx.commands).toEqual([{type:"gather",entityIds:[worker],siteId:site,playerId:0,tick:world.tick}]);
  });
});
