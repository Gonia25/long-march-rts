import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { createDawnRuntime, stepDawnRuntime } from "../../src/sim/simWorker";
import { validateBuildingPlacement } from "../../src/sim/world/placement";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
  name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8")),
])) as unknown as DataBundleInput);

describe("Late Deathmatch AI",()=>{
  it("uses the authored Deathmatch stock to build a real current-era land producer",()=>{
    const lobby=defaultSkirmishLobbyConfig(registry,5);
    Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"tiny",gameModeId:"deathmatch",startAge:18,endAge:18,populationCap:400});
    const rt=createDawnRuntime(registry,5,2,{lobby});
    let legalRequests=0,illegalRequests=0,completed=false,fieldedCurrentUnit=false;
    while(rt.world.tick<8_400 && rt.economy.winner<0 && !(completed && fieldedCurrentUnit)){
      stepDawnRuntime(rt,"all","normal",world=>{
        for(const command of world.commandQueue.commands){
          if(command.type!=="build" || command.buildingId!=="cyber_foundry")continue;
          if(validateBuildingPlacement(rt.economy,command.playerId,command.buildingId,command.x>>16,command.y>>16).ok)legalRequests++;
          else illegalRequests++;
        }
      });
      const b=rt.world.buildings;
      for(let i=0;i<b.count;i++){
        if(b.alive[i] && rt.economy.buildingComplete[i] &&
          registry.buildings[b.typeIndex[i]!]!.id==="cyber_foundry")completed=true;
      }
      const e=rt.world.entities;
      for(let i=0;i<e.count;i++){
        if(e.alive[i] && registry.units[e.typeIndex[i]!]?.building_id==="cyber_foundry")fieldedCurrentUnit=true;
      }
    }
    expect(legalRequests).toBeGreaterThan(0);
    expect(illegalRequests).toBe(0);
    expect(completed).toBe(true);
    expect(fieldedCurrentUnit).toBe(true);
  },60_000);
});
