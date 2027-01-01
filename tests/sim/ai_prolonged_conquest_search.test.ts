import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../src/sim/serialization/lobbySettings";
import {bindLobbyMatch} from "../../src/sim/serialization/matchRules";
import {createHeadlessMatch,spawnFriendlyUnit,spawnEnemyUnit} from "../../src/sim/ai/headlessSim";
import {runTacticalSquadDirector} from "../../src/sim/ai/tacticalSquadDirector";
import {perceiveWorld} from "../../src/sim/ai/perception";
import {SIM_TICK_HZ} from "../../src/sim/world/clock";
import type {DirectorContext,AIDifficulty} from "../../src/sim/ai/types";
import type {PlayerCommand} from "../../src/sim/types";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
function fixture(mode="standard",map="river_valley",count=8){
 const match=createHeadlessMatch(registry,7),{world,runtime}=match;
 const lobby=defaultSkirmishLobbyConfig(registry,7);lobby.startAge=4;lobby.endAge=18;lobby.gameModeId=mode;lobby.mapTypeId=map;lobby.mapSizeId="tiny";bindLobbyMatch(world,lobby);world.match.mapTypeId=map;world.players.age[0]=4;
 const home=perceiveWorld(world,0).ownBuildings.find(i=>registry.buildings[world.buildings.typeIndex[i]!]!.id==="home_base")!;
 const x=world.buildings.tileX[home]!, y=world.buildings.tileY[home]!;
 const military=Array.from({length:count},(_,i)=>spawnFriendlyUnit(match,"clubman",x+5+Math.floor(i/4),y+i%4));
 const run=(seconds:number,difficulty:AIDifficulty)=>{
  world.tick=seconds*SIM_TICK_HZ+3;
  const perception=perceiveWorld(world,0);
  expect(perception.scoutedEnemies).toEqual([]);expect(perception.visibleEnemyBuildings).toEqual([]);
  const commands:PlayerCommand[]=[];const ctx:DirectorContext={world,runtime,perception,playerId:0,difficulty,commands};runTacticalSquadDirector(ctx);return commands;
 };
 return {match,world,military,run};
}
function groups(commands:PlayerCommand[]){return commands.filter((c):c is Extract<PlayerCommand,{type:"attackMove"}>=>c.type==="attackMove");}
describe("Prolonged Standard land conquest searching",()=>{
 it("covers distinct map regions without hidden contact or duplicate squad actors",()=>{
  const f=fixture(),before=groups(f.run(600,"normal"));
  expect(before).toHaveLength(4);
  const ids=before.flatMap(c=>c.entityIds);expect(new Set(ids).size).toBe(ids.length);expect(ids.slice().sort((a,b)=>a-b)).toEqual(f.military.slice().sort((a,b)=>a-b));
  expect(new Set(before.map(c=>`${c.x},${c.y}`)).size).toBe(4);
  expect(groups(f.run(600,"normal"))).toEqual(before);
  // Add a genuinely unseen unit away from the party; coordinates must not
  // affect target selection unless normal fog reveals the unit.
  const fog=f.match.runtime.fogByPlayer[0]!;
  const unseen=fog.cells.findIndex((v,i)=>v===0&&i%fog.width>4&&i%fog.width<fog.width-4&&Math.floor(i/fog.width)>4&&Math.floor(i/fog.width)<fog.height-4);
  expect(unseen).toBeGreaterThanOrEqual(0);
  spawnEnemyUnit(f.match,"civilian",unseen%fog.width,Math.floor(unseen/fog.width));
  expect(groups(f.run(600,"normal"))).toEqual(before);
 });
 it("rotates Easy's single existing order through each disjoint patrol",()=>{
  const f=fixture();const commands=[600,605,610,615].flatMap(s=>groups(f.run(s,"easy")));
  expect(commands).toHaveLength(4);const ids=commands.flatMap(c=>c.entityIds);expect(new Set(ids).size).toBe(8);expect(ids).toHaveLength(8);
 });
 it("keeps the existing full formation when a briefly unseen front has recent real combat history",()=>{
  const f=fixture();f.world.match.lastCombatTick[f.military[0]!]=590*SIM_TICK_HZ;
  expect(groups(f.run(600,"normal"))).toHaveLength(1);
  expect(groups(f.run(720,"normal"))).toHaveLength(4);
 });
 it("keeps small forces together in viable two-unit patrols",()=>{
  const three=groups(fixture("standard","river_valley",3).run(600,"normal"));
  expect(three).toHaveLength(1);expect(three[0]!.entityIds).toHaveLength(3);
  const seven=groups(fixture("standard","river_valley",7).run(600,"normal"));
  expect(seven).toHaveLength(3);expect(seven.every(c=>c.entityIds.length>=2)).toBe(true);
 });
 it("keeps ordinary earlier, water and Deathmatch targeting outside this long-conquest search",()=>{
  expect(groups(fixture().run(595,"normal"))).toHaveLength(1);
  expect(groups(fixture("deathmatch").run(600,"normal"))).toHaveLength(1);
  expect(groups(fixture("standard","archipelago").run(600,"normal"))).toHaveLength(1);
  expect(groups(fixture("standard","desert_oases").run(600,"normal"))).toHaveLength(1);
 });
});
