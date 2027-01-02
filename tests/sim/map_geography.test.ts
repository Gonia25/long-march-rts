import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { generateMap, hashGeneratedMap, type GeneratedMap } from "../../src/sim/world/maps";
import { Terrain, type TileMap } from "../../src/sim/world/tileMap";
import { markHutBlockers } from "../../src/sim/world/hutBlockers";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { createDawnRuntime, restoreDawnGame, saveHistory, stepDawnRuntime } from "../../src/sim/simWorker";
import { encodeReplay, decodeReplay, playReplay, recordHeadlessMatch } from "../../src/sim/serialization/replay";
import { computeSimStateHash64, enqueueCommand, serializeSimWorld } from "../../src/sim/worldState";
import { validateBuildingPlacement } from "../../src/sim/world/placement";
import { FX_ONE } from "../../src/sim/math/fixed";

const registry = DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(file => [
  file.slice(0, -5), JSON.parse(readFileSync("data/" + file, "utf8")),
])) as unknown as DataBundleInput);

function origin(map:GeneratedMap, seat:number) {
  const s=map.starts[seat]!;
  return (s.tileY+1)*map.width+s.tileX+4;
}
function blockHomes(map:GeneratedMap){
  for(const s of map.starts)for(let y=s.tileY;y<s.tileY+4;y++)map.map.occupied.fill(1,y*map.width+s.tileX,y*map.width+s.tileX+4);
  markHutBlockers(map.map,map.starts.map(s=>({...s,id:"home_base",footprintW:4,footprintH:4})));
}
function reach(map:TileMap,source:number,throughTimber=false){
  const seen=new Set([source]);
  for(const i of seen)for(const j of [i-1,i+1,i-map.width,i+map.width]){
    if(j<0||j>=map.tiles.length||Math.abs(j%map.width-i%map.width)>1||seen.has(j)||map.tiles[j]===Terrain.Water)continue;
    if(map.occupied[j]&&!(throughTimber&&map.tiles[j]===Terrain.Forest))continue;
    seen.add(j);
  }
  return seen;
}
// Independently identify a legal three-by-three dock from the finished map,
// with a land approach for the worker and water outside for the ship.
function dock(map:TileMap,seen:Set<number>,sea?:Set<number>){
  const {width:w,height:h}=map;
  for(let y=1;y+3<h;y++)for(let x=1;x+3<w;x++){
    let wet=false,dry=false,free=true;
    for(let fy=0;fy<3;fy++)for(let fx=0;fx<3;fx++){
      const i=(y+fy)*w+x+fx,t=map.tiles[i];
      if(map.occupied[i])free=false;
      if(t===Terrain.Water)wet=true;else if(t!==Terrain.Ford)dry=true;
    }
    if(!free||!wet||!dry)continue;
    let entry=false,exit=false;
    for(let fy=-1;fy<=3;fy++)for(let fx=-1;fx<=3;fx++){
      if(fx>=0&&fx<3&&fy>=0&&fy<3)continue;
      const i=(y+fy)*w+x+fx;
      if(map.occupied[i])continue;
      if(seen.has(i)&&map.tiles[i]!==Terrain.Water)entry=true;
      if(sea?sea.has(i):map.tiles[i]===Terrain.Water||map.tiles[i]===Terrain.Ford)exit=true;
    }
    if(entry&&exit)return {x,y};
  }
}
function mainSea(map:TileMap):Set<number>{
  const visited=new Set<number>();let largest=new Set<number>();
  const water=(i:number)=>!map.occupied[i]&&(map.tiles[i]===Terrain.Water||map.tiles[i]===Terrain.Ford);
  for(let root=0;root<map.tiles.length;root++){
    if(visited.has(root)||!water(root))continue;
    const area=new Set([root]);visited.add(root);
    for(const i of area)for(const j of [i-1,i+1,i-map.width,i+map.width]){
      if(j<0||j>=map.tiles.length||Math.abs(j%map.width-i%map.width)>1||visited.has(j)||!water(j))continue;
      area.add(j);visited.add(j);
    }
    if(area.size>largest.size)largest=area;
  }
  return largest;
}
function lobbyFor(type:string,size:string,players:number,seed:number,endAge=18,startAge=1){
  const lobby=defaultSkirmishLobbyConfig(registry,seed);
  Object.assign(lobby,{mapTypeId:type,mapSizeId:size,gameModeId:"standard",endAge,startAge,mapLayoutVersion:2});
  for(const slot of lobby.slots){slot.occupied=slot.slot<players;slot.kind=slot.slot===0?"human":slot.occupied?"ai":"closed";slot.team=slot.slot+1;}
  return lobby;
}

describe("Versioned naval geography",()=>{
  it("places each Twin Continents side across its real horizontal or vertical channel",()=>{
    for(const seed of [0,1,2,7,23,73,137,12345])for(const size of registry.maps.sizes){
      for(const playerCount of [...new Set([2,size.max_players])]){
        const map=generateMap(seed,registry,{typeId:"twin_continents",sizeId:size.id,playerCount,mapLayoutVersion:2});
        blockHomes(map);
        for(const [seat] of map.starts.entries()){
          const grass=reach(map.map,origin(map,seat));
          for(const [other] of map.starts.entries())expect(grass.has(origin(map,other)),`${seed}/${size.id}/${seat}/${other}`).toBe(seat%2===other%2);
          expect(dock(map.map,grass),`${seed}/${size.id}/${seat} dock`).toBeDefined();
        }
      }
    }
  });
  it("keeps six and eight island homes distinct even through fellable timber; Hearth games remain reachable",()=>{
    for(const seed of [0,1,7,23])for(const size of registry.maps.sizes.filter(s=>s.max_players>=6)){
      const playerCount=size.max_players;
      const layout=generateMap(seed,registry,{typeId:"large_islands",sizeId:size.id,playerCount,mapLayoutVersion:2});
      blockHomes(layout);
      for(const [seat] of layout.starts.entries()){
        const ground=reach(layout.map,origin(layout,seat),true);
        expect(layout.starts.some((_,other)=>other!==seat&&ground.has(origin(layout,other))),`${seed}/${size.id}/${seat}`).toBe(false);
        expect(dock(layout.map,reach(layout.map,origin(layout,seat)))).toBeDefined();
      }
    }
    // The Age 1-only rule still provides navigable shoals; the same new
    // map with naval technology enabled deliberately keeps them separate.
    const game=createDawnRuntime(registry,1,8,{lobby:lobbyFor("large_islands","large",8,1,1)});
    const layout=game.economy.generated!,reachable=reach(game.economy.map,origin(layout,0));
    expect(layout.starts.every((_,seat)=>reachable.has(origin(layout,seat)))).toBe(true);
    expect(layout.fordTiles.length).toBeGreaterThan(0);
    const naval=createDawnRuntime(registry,1,8,{lobby:lobbyFor("large_islands","large",8,1,2)});
    const navalMap=naval.economy.generated!,navalReach=reach(naval.economy.map,origin(navalMap,0));
    expect(navalMap.starts.slice(1).some((_,i)=>navalReach.has(origin(navalMap,i+1)))).toBe(false);
  });
  it("gives forest-isolated island villages a native reachable dock and completes a real construction order",()=>{
    const game=createDawnRuntime(registry,0,3,{lobby:lobbyFor("large_islands","medium",3,0,18,2)});
    const layout=game.economy.generated!;
    for(const [seat] of layout.starts.entries()){
      const at=dock(game.economy.map,reach(game.economy.map,origin(layout,seat)));
      expect(at,`seat ${seat}`).toBeDefined();
      expect(validateBuildingPlacement(game.economy,seat,"dockyard",at!.x,at!.y)).toEqual({ok:true});
      if(seat===0){
        const {entities:e}=game.world;
        const workers=Array.from({length:e.count},(_,i)=>i).filter(i=>e.owner[i]===seat&&registry.units[e.typeIndex[i]!]!.id==="civilian");
        expect(workers.length).toBeGreaterThan(0);
        expect(enqueueCommand(game.world,{type:"build",tick:game.world.tick,playerId:seat,entityIds:workers,buildingId:"dockyard",x:at!.x*FX_ONE,y:at!.y*FX_ONE}).ok).toBe(true);
      }
    }
    let complete=false;
    for(let i=0;i<2400&&!complete;i++){
      stepDawnRuntime(game,"none");
      const {buildings:b}=game.world;
      complete=Array.from({length:b.count},(_,j)=>j).some(j=>b.alive[j]&&b.owner[j]===0&&registry.buildings[b.typeIndex[j]!]!.id==="dockyard"&&game.economy.buildingComplete[j]);
    }
    expect(complete).toBe(true);
  });
  it("connects every Archipelago home to the shared sea, not an isolated launch pond",()=>{
    const map=generateMap(137,registry,{typeId:"archipelago",sizeId:"small",playerCount:4,mapLayoutVersion:2});
    blockHomes(map);
    const sea=mainSea(map.map);
    for(const [seat] of map.starts.entries())expect(dock(map.map,reach(map.map,origin(map,seat)),sea),`seat ${seat}`).toBeDefined();
  });
  it("keeps old map digests and both old replay formats; round-trips the new geography explicitly",()=>{
    const known=[
      ["twin_continents",1,"tiny",2,"5cdb1159"], ["twin_continents",2,"small",4,"fdc4bea6"],
      ["large_islands",1,"medium",6,"0833ec27"], ["large_islands",0,"medium",3,"7f00a70f"],
      ["large_islands",7,"large",8,"95db32cf"], ["river_valley",7,"tiny",2,"b0e7e7c9"],
      ["great_plains",0,"large",8,"b4b63173"], ["archipelago",23,"tiny",2,"8c8d0251"],
    ] as const;
    for(const [typeId,seed,sizeId,playerCount,hash] of known)
      expect(hashGeneratedMap(generateMap(seed,registry,{typeId,sizeId,playerCount,mapLayoutVersion:1}))).toBe(hash);
    const setup={seed:1,mapType:"twin_continents",mapSize:"tiny",populationCap:200} as const;
    const old=createDawnRuntime(registry,1,2,{...setup,popCap:200,mapLayoutVersion:1});
    for(let i=0;i<12;i++)stepDawnRuntime(old,"none");
    const base={seed:1,playerCount:2,mapTypeId:"twin_continents",mapSizeId:"tiny",popCap:200,durationTicks:12};
    const v1=encodeReplay({header:base,commands:[]});
    expect(new DataView(v1).getUint16(4,true)).toBe(1);
    expect(playReplay(registry,decodeReplay(v1)).hash).toBe(computeSimStateHash64(old.world));
    const oldLobby=lobbyFor("twin_continents","tiny",2,1);delete oldLobby.mapLayoutVersion;delete oldLobby.navalBerthVersion;delete oldLobby.gameplayRulesVersion;delete oldLobby.homeOrdersVersion;
    oldLobby.populationCap=200;
    const legacy=createDawnRuntime(registry,1,2,{lobby:oldLobby,mapLayoutVersion:1});
    for(let i=0;i<12;i++)stepDawnRuntime(legacy,"none");
    const v2=encodeReplay({header:{...base,lobby:oldLobby},commands:[]});
    expect(new DataView(v2).getUint16(4,true)).toBe(2);
    expect(playReplay(registry,decodeReplay(v2)).hash).toBe(computeSimStateHash64(legacy.world));
    const restored=createDawnRuntime(registry,1,2,{lobby:{...oldLobby,mapLayoutVersion:1}});
    restoreDawnGame(restored,serializeSimWorld(legacy.world),saveHistory(legacy));
    expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(legacy.world));
    const latest=recordHeadlessMatch(registry,1,1,{mapType:setup.mapType,mapSize:setup.mapSize,popCap:200,mapLayoutVersion:2});
    expect(new DataView(latest.bytes).getUint16(4,true)).toBe(3);
    expect(decodeReplay(latest.bytes).header.mapLayoutVersion).toBe(2);
    expect(playReplay(registry,decodeReplay(latest.bytes)).hash).toBe(latest.hash);
    expect(hashGeneratedMap(generateMap(1,registry,{typeId:setup.mapType,sizeId:setup.mapSize,playerCount:2,mapLayoutVersion:2}))).not.toBe("5cdb1159");
  });
});
