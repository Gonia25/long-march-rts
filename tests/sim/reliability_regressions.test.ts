import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {createDawnRuntime,finalReport,stepDawnRuntime} from "../../src/sim/simWorker";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {applyTribute,getLobbyMatch} from "../../src/sim/serialization/matchRules";
import {recordHeadlessMatch,decodeReplay,playReplay,encodeReplay} from "../../src/sim/serialization/replay";
import {getPlayerStock} from "../../src/sim/worldState";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
describe("Match-rule reliability",()=>{
 it.each([1,3,7,10,14,18])("starts Age %i Skirmish Army with latest available shock-infantry upgrade rather than obsolete clubmen",age=>{
   const lobby=defaultSkirmishLobbyConfig(registry,27);
   Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"tiny",startAge:age,endAge:18,startingUnits:"Skirmish Army (Base + 6 Civs + 8 Soldiers)"});
   const rt=createDawnRuntime(registry,27,2,{lobby});
   const expected=registry.units.filter(u=>u.upgrade_line==="shock_infantry"&&u.age<=age).sort((a,b)=>b.age-a.age)[0]!;
   for(let p=0;p<rt.world.players.count;p++){
      const e=rt.world.entities;
      const soldiers=Array.from({length:e.count},(_,i)=>i).filter(i=>e.alive[i]&&e.owner[i]===p&&registry.units[e.typeIndex[i]!]!.upgrade_line==="shock_infantry");
      expect(soldiers).toHaveLength(8);
      expect(soldiers.map(i=>registry.units[e.typeIndex[i]!]!.id)).toEqual(Array(8).fill(expected.id));
   }
 });
 it("replays both pre-upgrade and new late-age Skirmish Army command logs",()=>{
   const lobby=defaultSkirmishLobbyConfig(registry,7);
   Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"tiny",startAge:18,endAge:18,startingUnits:"Skirmish Army (Base + 6 Civs + 8 Soldiers)"});
   const legacyLobby={...lobby,startingArmyRosterVersion:1 as const};
   delete legacyLobby.gameplayRulesVersion;delete legacyLobby.homeOrdersVersion;
   const old=recordHeadlessMatch(registry,7,3,{lobby:legacyLobby});
   // Old replay format carried the lobby but no roster marker.
   delete old.replay.header.lobby!.startingArmyRosterVersion;
   expect(playReplay(registry,decodeReplay(encodeReplay(old.replay))).hash).toBe(old.hash);
   const modern=recordHeadlessMatch(registry,7,3,{lobby});
   expect(modern.replay.header.lobby!.startingArmyRosterVersion).toBe(2);
   expect(playReplay(registry,decodeReplay(modern.bytes)).hash).toBe(modern.hash);
   expect(modern.hash).not.toBe(old.hash);
 });
 it("credits a living ally who wins a hill objective with a shared victory, preserving defeated seats",()=>{
   const lobby=defaultSkirmishLobbyConfig(registry,1);
   Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"small",startAge:3,endAge:18,gameModeId:"king_of_the_hill",diplomacy:true,lockTeams:true});
   Object.assign(lobby.slots[0]!,{team:1,stance:"Ally"});
   Object.assign(lobby.slots[1]!,{team:1,stance:"Ally"});
   Object.assign(lobby.slots[2]!,{occupied:true,kind:"ai",team:2,stance:"Enemy"});
   const rt=createDawnRuntime(registry,1,3,{lobby});
   const w=rt.world;
   // Deterministic near-finish fixture: a legitimate ally has earned the
   // hill hold. Position a current unit and advance the actual rule tick.
   const rules=getLobbyMatch(w)!;
   const target={x:rt.mapWidth>>1,y:rt.mapHeight>>1};
   const e=w.entities;
   const winner=Array.from({length:e.count},(_,i)=>i).find(i=>e.owner[i]===1)!;
   e.posX[winner]=target.x<<16;e.posY[winner]=target.y<<16;
   rules.holdTicks[1]=8*60*20-1;
   stepDawnRuntime(rt,"none");
   expect(w.match.winner).toBe(1);
   expect(w.players.defeated[0]).toBe(0);
   expect(w.players.defeated[2]).toBe(1);
   const report=finalReport(rt);
   expect(report.outcome).toBe("victory");
   expect(report.military.find(r=>r.label==="Status")?.values).toEqual(["Victor","Victor","Defeated"]);
 });
 it("rejects malformed or out-of-range tribute without changing the economy",()=>{
   const lobby=defaultSkirmishLobbyConfig(registry,9);
   Object.assign(lobby,{diplomacy:true,lockTeams:true,tribute:true});
   for(const s of lobby.slots.slice(0,2))Object.assign(s,{team:1,stance:"Ally"});
   const rt=createDawnRuntime(registry,9,2,{lobby}),w=rt.world;
   const stock=()=>Array.from(w.players.stock);
   const before=stock();
   for(const [a,b,r,n] of [[0,0,0,50],[0,1,6,50],[0,1,-1,50],[1,0,0,NaN],[1,0,0,0.5],[1,5,0,50],[0,1,0,Infinity]]){
     expect(applyTribute(w,a!,b!,r!,n!)).toBe(false);expect(stock()).toEqual(before);
   }
   expect(applyTribute(w,0,1,0,50)).toBe(true);
   expect(getPlayerStock(w,0,0)).toBe(before[0]!-50);
   expect(getPlayerStock(w,1,0)).toBe(before[6]!+45);
 });
});
import {createScenarioFromMap,exportScenarioJson,generatedFromScenario,importScenarioJson} from "../../src/sim/serialization/scenario";
import {generateMap} from "../../src/sim/world/maps";
import {Terrain} from "../../src/sim/world/tileMap";
import {validateBuildingPlacement} from "../../src/sim/world/placement";
describe("Scenario geography",()=>{
 it.each(["river_valley","great_plains","archipelago"])("retains terrain, all resource occupancy and forest stock on a %s exported/imported scenario",mapType=>{
   const original=generateMap(37,registry,{typeId:mapType,sizeId:"tiny",playerCount:2});
   const scenario=createScenarioFromMap(registry,37,"tiny",mapType,2,"Roundtrip");
   const restored=generatedFromScenario(importScenarioJson(exportScenarioJson(scenario)),registry);
   expect(restored.map.tiles).toEqual(original.map.tiles);
   expect(restored.woodRemaining).toEqual(original.woodRemaining);
   expect(restored.map.occupied).toEqual(original.map.occupied);
   const rt=createDawnRuntime(registry,37,2,{scenarioJson:exportScenarioJson(scenario)});
   const site=restored.sites.find(s=>s.kind==="forage"&&restored.map.tiles[s.tileY*restored.width+s.tileX]===Terrain.Grass)!;
   expect(rt.session.grid.isWalkable(site.tileX,site.tileY,0)).toBe(false);
   expect(validateBuildingPlacement(rt.economy,0,"dwelling",site.tileX,site.tileY).ok).toBe(false);
 });
 it("makes an editor-placed wood resource a real, harvestable tree",()=>{
   const scenario=createScenarioFromMap(registry,37,"tiny","great_plains",2,"Planted tree");
   const original=generatedFromScenario(scenario,registry);
   const i=original.map.tiles.findIndex((t,i)=>t===Terrain.Grass&&!original.map.occupied[i] &&
     !scenario.starts.some(b=>Math.hypot(i%scenario.width-b.tileX,Math.floor(i/scenario.width)-b.tileY)<8));
   expect(i).toBeGreaterThanOrEqual(0);
   const capacity=registry.resources.types.find(r=>r.id==="wood")!.site_capacity;
   scenario.sites.push({resourceId:"wood",kind:"wood",remaining:capacity,tileX:i%scenario.width,tileY:Math.floor(i/scenario.width)});
   const restored=generatedFromScenario(scenario,registry);
   expect(restored.map.tiles[i]).toBe(Terrain.Forest);
   expect(restored.map.occupied[i]).toBe(1);
   expect(restored.woodRemaining[i]).toBe(capacity);
 });
 it("rejects malformed or oversized terrain before allocating a scenario map",()=>{
   const scenario=createScenarioFromMap(registry,37,"tiny","great_plains",2,"Roundtrip");
   expect(()=>importScenarioJson(exportScenarioJson({...scenario,width:0}))).toThrow();
   expect(()=>importScenarioJson(exportScenarioJson({...scenario,width:500000}))).toThrow();
   expect(()=>importScenarioJson(exportScenarioJson({...scenario,tiles:scenario.tiles.slice(1)}))).toThrow();
 });
});
