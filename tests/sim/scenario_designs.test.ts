import {readFileSync} from 'node:fs';
import {describe,expect,it} from 'vitest';
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from '../../src/sim/data/registry';
import {createScenarioFromMap,exportScenarioJson,importScenarioJson} from '../../src/sim/serialization/scenario';
import {prepareScenarioLaunch} from '../../src/ui/scenarioLaunch';
import {loadLocalDesigns,saveLocalDesign,deleteLocalDesign} from '../../src/ui/scenarioDesigns';
import {TERRAIN_CHOICES,resolveTerrainTheme} from '../../src/terrainThemes';
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as unknown as DataBundleInput);
const fresh=()=>createScenarioFromMap(registry,97531,'tiny','great_plains',2,'My city');
function memoryStorage():Storage{const map=new Map<string,string>();return {get length(){return map.size;},clear(){map.clear();},getItem(k){return map.get(k)??null;},key(i){return [...map.keys()][i]??null;},removeItem(k){map.delete(k);},setItem(k,v){map.set(k,v);}};}
describe('in-game scenario designer metadata',()=>{
 it('retains the legacy map bytes and sets every native landscape choice explicitly',()=>{
  const original=fresh(),text=exportScenarioJson(original);expect(exportScenarioJson(importScenarioJson(text))).toBe(text);
  expect(()=>importScenarioJson(JSON.stringify({...original,terrainTheme:'unsupported'}))).toThrow(/landscape/i);
  for(const style of TERRAIN_CHOICES){const scenario={...original,startAge:18,terrainTheme:style.id};const launch=prepareScenarioLaunch(registry,exportScenarioJson(scenario));expect(launch.lobby.terrainTheme).toBe(style.id);expect(importScenarioJson(launch.scenarioJson)).toEqual(scenario);expect(prepareScenarioLaunch(registry,launch.scenarioJson,launch.lobby)).toEqual(launch);expect(resolveTerrainTheme(launch.lobby.terrainTheme,18)).toBe(style.id==='auto_age'?'singularity':style.id);}
 });
 it('saves and restores named local designs with complete data and explicit bounded update',()=>{
   const storage=memoryStorage();expect(loadLocalDesigns(storage)).toEqual([]);const original=fresh();saveLocalDesign(storage,original);
   const second={...original,name:'Mars city',startAge:18,terrainTheme:'mars' as const};saveLocalDesign(storage,second);expect(loadLocalDesigns(storage).map(d=>d.name)).toEqual(['Mars city','My city']);
   const update={...second,startAge:16};saveLocalDesign(storage,update);expect(loadLocalDesigns(storage).length).toBe(2);expect(importScenarioJson(loadLocalDesigns(storage)[0]!.json)).toEqual(update);
   for(let i=0;i<8;i++)saveLocalDesign(storage,{...original,name:'Design '+i});expect(loadLocalDesigns(storage)).toHaveLength(10);expect(()=>saveLocalDesign(storage,{...original,name:'Overflow'})).toThrow(/Ten designs/);
   expect(deleteLocalDesign(storage,'')).toBe(false);expect(deleteLocalDesign(storage,'No such design')).toBe(false);
   expect(deleteLocalDesign(storage,'Design 5')).toBe(true);expect(loadLocalDesigns(storage)).toHaveLength(9);
   expect(loadLocalDesigns(storage).some(x=>x.name==='Design 5')).toBe(false);
   expect(importScenarioJson(loadLocalDesigns(storage).find(x=>x.name==='Mars city')!.json)).toEqual(update);
   saveLocalDesign(storage,{...original,name:'Overflow'});expect(loadLocalDesigns(storage)).toHaveLength(10);
 });
});
