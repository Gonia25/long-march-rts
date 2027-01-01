import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createHeadlessMatch, spawnFriendlyUnit } from "../../src/sim/ai/headlessSim";
import { staffHearth } from "../../src/sim/ai/hearthEconomy";
import { perceiveWorld } from "../../src/sim/ai/perception";
import type { DirectorContext } from "../../src/sim/ai/types";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromInt } from "../../src/sim/math/fixed";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { createDawnRuntime, stepDawnRuntime } from "../../src/sim/simWorker";
import { setPlayerStock, spawnResourceSite } from "../../src/sim/worldState";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
  name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8")),
])) as unknown as DataBundleInput);

describe("AI work assignment arbitration",()=>{
  it("staffs around a worker already committed to construction in the same decision",()=>{
    const match=createHeadlessMatch(registry,17);
    const {world,runtime}=match;
    const initial=perceiveWorld(world,0);
    const home=initial.ownBuildings.find(i=>registry.buildings[world.buildings.typeIndex[i]!]!.id==="home_base")!;
    const x=world.buildings.tileX[home]!+5,y=world.buildings.tileY[home]!+2;
    const builder=spawnFriendlyUnit(match,"civilian",x,y);
    const other=spawnFriendlyUnit(match,"civilian",x,y+1);
    world.resourceSites.count=0;world.resourceSites.alive.fill(0);
    const site=spawnResourceSite(world,{tileX:x+1,tileY:y,resourceIndex:2,remaining:300});
    for(let i=0;i<6;i++)setPlayerStock(world,0,i,0);
    runtime.fogByPlayer[0]!.cells.fill(2);
    const perception=perceiveWorld(world,0);
    perception.civilians=[builder,other];perception.ownBuildings=[home];perception.scoutedEnemies=[];
    const pending={type:"build" as const,playerId:0,entityIds:[builder],buildingId:"dwelling",x:fxFromInt(x),y:fxFromInt(y+4),tick:world.tick};
    const ctx:DirectorContext={world,runtime,perception,playerId:0,difficulty:"normal",commands:[pending]};
    staffHearth(ctx);
    expect(ctx.commands).toEqual([pending,{type:"gather",entityIds:[other],siteId:site,playerId:0,tick:world.tick}]);
  });
  it("keeps all live late-director gather commands disjoint from construction and repairs",()=>{
    const lobby=defaultSkirmishLobbyConfig(registry,2);
    Object.assign(lobby,{mapTypeId:"river_valley",mapSizeId:"tiny",gameModeId:"standard",startAge:10,endAge:18});
    const rt=createDawnRuntime(registry,2,2,{lobby});
    let sharedTicks=0;
    for(let i=0;i<600;i++){
      stepDawnRuntime(rt,"all","normal",w=>{
        const orders=w.commandQueue.commands;
        for(let p=0;p<2;p++){
          const work=orders.filter(c=>c.playerId===p);
          const builders=new Set<number>();
          for(const c of work)if(c.type==="build"||c.type==="repair")for(const id of c.entityIds)builders.add(id);
          let gather=false;
          for(const c of work)if(c.type==="gather"){
            gather=true;
            expect(c.entityIds.some(id=>builders.has(id))).toBe(false);
          }
          if(gather&&builders.size)sharedTicks++;
        }
      });
    }
    expect(sharedTicks).toBeGreaterThan(0);
  });
});
