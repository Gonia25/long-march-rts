import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../src/sim/data/registry";
import {createScenarioFromMap,exportScenarioJson,importScenarioJson} from "../../src/sim/serialization/scenario";
import {prepareScenarioLaunch,readEditorScenario} from "../../src/ui/scenarioLaunch";
import {createDawnRuntime} from "../../src/sim/simWorker";
import {Terrain} from "../../src/sim/world/tileMap";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[
 name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
const fresh=()=>createScenarioFromMap(registry,97531,"small","great_plains",3,"Player map");
describe("Scenario launch metadata and authored starting locations",()=>{
 it("sorts player IDs and matches all authored coordinates, lobby seed, type and player count",()=>{
  const scenario=fresh(),expected=scenario.starts.slice();scenario.starts.reverse();
  const launch=prepareScenarioLaunch(registry,exportScenarioJson(scenario));
  expect(launch.lobby).toMatchObject({seed:97531,mapTypeId:"great_plains",mapSizeId:"small"});
  expect(launch.lobby.slots.filter(s=>s.occupied)).toHaveLength(3);
  expect(importScenarioJson(launch.scenarioJson).starts).toEqual(expected);
  const rt=createDawnRuntime(registry,launch.lobby.seed,3,{lobby:launch.lobby,scenarioJson:launch.scenarioJson,mapType:launch.lobby.mapTypeId,mapSize:launch.lobby.mapSizeId});
  expect(rt.world.players.count).toBe(3);
  expect([rt.mapWidth,rt.mapHeight]).toEqual([scenario.width,scenario.height]);
  expect([rt.homeTileX,rt.homeTileY]).toEqual([expected[0]!.tileX,expected[0]!.tileY]);
  for(let i=0;i<3;i++)expect([rt.world.buildings.tileX[i],rt.world.buildings.tileY[i],rt.world.buildings.owner[i]])
    .toEqual([expected[i]!.tileX,expected[i]!.tileY,i]);
 });
 it("rejects malformed, oversized or nonconsecutive scenarios before allocating/launching",()=>{
  const scenario=fresh();
  expect(()=>readEditorScenario(registry,'{bad')).toThrow();
  expect(()=>readEditorScenario(registry,exportScenarioJson({...scenario,width:999999}))).toThrow(/dimensions/i);
  expect(()=>readEditorScenario(registry,exportScenarioJson({...scenario,tiles:[]}))).toThrow(/dimensions|terrain/i);
  scenario.starts[1]!.playerId=0;
  expect(()=>prepareScenarioLaunch(registry,exportScenarioJson(scenario))).toThrow(/consecutive/i);
 });
 it("rejects starts outside boundaries, on water/occupied land, or overlapping",()=>{
  let scenario=fresh();scenario.starts[0]!.tileX=scenario.width-1;
  expect(()=>prepareScenarioLaunch(registry,exportScenarioJson(scenario))).toThrow(/room/i);
  scenario=fresh();let a=scenario.starts[0]!;
  scenario.tiles[a.tileY*scenario.width+a.tileX]=Terrain.Water;
  expect(()=>prepareScenarioLaunch(registry,exportScenarioJson(scenario))).toThrow(/clear dry/i);
  scenario=fresh();a=scenario.starts[0]!;
  scenario.starts[1]={...a,playerId:1};
  expect(()=>prepareScenarioLaunch(registry,exportScenarioJson(scenario))).toThrow(/clear dry/i);
 });
});

it("accepts every shipped map type and size from the ordinary two-player editor generator",()=>{
 for(const size of registry.maps.sizes)for(const type of registry.maps.types){
  const scenario=createScenarioFromMap(registry,12345,size.id,type.id,2,"Generated "+type.id);
  const launched=prepareScenarioLaunch(registry,exportScenarioJson(scenario));
  expect(launched.lobby.mapSizeId).toBe(size.id);
  expect(launched.lobby.mapTypeId).toBe(scenario.typeId);
 }
},30000);
