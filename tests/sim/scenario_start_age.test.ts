import {readFileSync} from 'node:fs';
import {describe,expect,it} from 'vitest';
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from '../../src/sim/data/registry';
import {createScenarioFromMap,exportScenarioJson,importScenarioJson} from '../../src/sim/serialization/scenario';
import {prepareScenarioLaunch} from '../../src/ui/scenarioLaunch';
import {createDawnRuntime} from '../../src/sim/simWorker';
import {getLobbyMatch} from '../../src/sim/serialization/matchRules';
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as unknown as DataBundleInput);
const fresh=()=>createScenarioFromMap(registry,97531,'tiny','great_plains',2,'Age-specific city');
describe('optional scenario editor start age',()=>{
 it('retains the old v1 JSON exactly absent explicit selection and rejects invalid ages',()=>{
   const old=fresh(),text=exportScenarioJson(old);expect(exportScenarioJson(importScenarioJson(text))).toBe(text);
   expect(prepareScenarioLaunch(registry,text).lobby.startAge).toBe(1);
   for(const startAge of [0,19,-1,1.5,'18',null])expect(()=>importScenarioJson(JSON.stringify({...old,startAge}))).toThrow(/starting age/);
 });
 for(const age of Array.from({length:18},(_,i)=>i+1))it('starts actual native world across all players at age '+age,()=>{
   const scenario={...fresh(),paving:{auto:false,cells:[]},startAge:age};const text=exportScenarioJson(scenario);
   const launch=prepareScenarioLaunch(registry,text);expect(importScenarioJson(launch.scenarioJson)).toEqual(scenario);expect(launch.lobby.startAge).toBe(age);expect(launch.lobby.endAge).toBeGreaterThanOrEqual(age);
   const rt=createDawnRuntime(registry,launch.lobby.seed,2,{lobby:launch.lobby,scenarioJson:launch.scenarioJson});
   expect([...rt.world.players.age.slice(0,2)]).toEqual([age,age]);expect(getLobbyMatch(rt.world)!.config.startAge).toBe(age);
   expect(rt.world.buildings.tileX[0]).toBe(scenario.starts[0]!.tileX);expect(rt.world.buildings.tileY[0]).toBe(scenario.starts[0]!.tileY);
   const restart=prepareScenarioLaunch(registry,launch.scenarioJson,launch.lobby);expect(restart).toEqual(launch);
 });
});
