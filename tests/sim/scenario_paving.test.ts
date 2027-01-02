import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {connectedPavingLine,paintScenarioPaving,readScenarioPaving,MAX_AUTHORED_PAVERS,type ScenarioPaving} from "../../src/scenarioPaving";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {createScenarioFromMap,exportScenarioJson,generatedFromScenario,importScenarioJson} from "../../src/sim/serialization/scenario";
import {prepareScenarioLaunch} from "../../src/ui/scenarioLaunch";
import {createDawnRuntime,stepDawnRuntime,serializeSnapshot,saveHistory,restoreDawnGame} from "../../src/sim/simWorker";
import {computeSimStateHash64,enqueueCommand,serializeSimWorld} from "../../src/sim/worldState";
import {fxFromJsonNumber as fx} from "../../src/sim/math/fixed";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as unknown as DataBundleInput);

describe("authored scenario paving remains purely visual",()=>{
 it("connects every fast diagonal drag, preserves user plaza and sidewalk choices, and supports erase",()=>{
  const line=connectedPavingLine({x:1,y:1},{x:10,y:6});expect(line.at(-1)).toEqual({x:10,y:6});
  for(let i=1;i<line.length;i++)expect(Math.abs(line[i]!.x-line[i-1]!.x)+Math.abs(line[i]!.y-line[i-1]!.y)).toBe(1);
  const road=paintScenarioPaving(undefined,32,32,line,'boulevard',3,()=>true);expect(road.paving?.auto).toBe(false);expect(road.paving?.cells.some(c=>c.kind==='sidewalk')).toBe(true);
  expect(line.every(p=>road.paving?.cells.some(c=>c.kind==='road'&&c.tileX===p.x&&c.tileY===p.y))).toBe(true);
  expect(new Set(road.paving!.cells.map(c=>c.tileY*32+c.tileX)).size).toBe(road.paving!.cells.length);
  const plaza=paintScenarioPaving(road.paving,32,32,[{x:15,y:15}],'plaza',5,()=>true);expect(plaza.paving?.cells.filter(c=>c.kind==='plaza')).toHaveLength(25);
  const removed=paintScenarioPaving(plaza.paving,32,32,[{x:15,y:15}],'erase',5,()=>false);expect(removed.paving).toEqual(road.paving);
  const blocked=paintScenarioPaving(undefined,8,8,[{x:4,y:4}],'road',1,()=>false);expect(blocked).toMatchObject({changed:false,blocked:1,paving:undefined});
 });
 it("validates canonical optional v1 cells and rejects duplicates or unsupported geometry without allocating extra tiles",()=>{
  const plain=createScenarioFromMap(registry,1974,'tiny','great_plains',2);const json=exportScenarioJson(plain);
  expect(exportScenarioJson(importScenarioJson(json))).toBe(json);expect(importScenarioJson(json)).not.toHaveProperty('paving');
  const cells=[{tileX:4,tileY:5,kind:'road' as const},{tileX:2,tileY:3,kind:'plaza' as const}];
  const withPaving=importScenarioJson(JSON.stringify({...plain,paving:{auto:false,cells}}));expect(withPaving.version).toBe(1);expect(withPaving.paving?.cells).toEqual([cells[1],cells[0]]);
  expect(importScenarioJson(exportScenarioJson(withPaving))).toEqual(withPaving);
  for(const paving of [{auto:false,cells:[cells[0],cells[0]]},{auto:false,cells:[{tileX:-1,tileY:1,kind:'road'}]},{auto:false,cells:[{tileX:1,tileY:1,kind:'lake'}]},{auto:'yes',cells:[]},{auto:false,cells:Array.from({length:MAX_AUTHORED_PAVERS+1},(_,i)=>({tileX:i%32,tileY:Math.floor(i/32),kind:'road'}))}])expect(()=>importScenarioJson(JSON.stringify({...plain,paving}))).toThrow();
  const full:ScenarioPaving={auto:true,cells:Array.from({length:MAX_AUTHORED_PAVERS},(_,i)=>({tileX:i%64,tileY:Math.floor(i/64),kind:'road'}))};const overflow=paintScenarioPaving(full,64,64,[{x:30,y:31}],'plaza',1,()=>true);expect(overflow.atLimit).toBe(true);expect(overflow.paving).toBe(full);
  expect(readScenarioPaving(undefined,64,64)).toBeUndefined();
 });
 it("has byte-identical native maps, initial state, movement packets and saved world after painting and reloading",()=>{
  const plain=createScenarioFromMap(registry,97531,'tiny','great_plains',2);const gm=generatedFromScenario(plain,registry);
  const cells=[];for(let y=10;y<25;y++)for(let x=10;x<25;x++)if(gm.map.tiles[y*gm.width+x]===0&&!gm.map.occupied[y*gm.width+x])cells.push({tileX:x,tileY:y,kind:'road' as const});
  expect(cells.length).toBeGreaterThan(0);const painted={...plain,paving:{auto:false,cells}};
  const a=prepareScenarioLaunch(registry,exportScenarioJson(plain)),b=prepareScenarioLaunch(registry,exportScenarioJson(painted));expect(a.lobby).toEqual(b.lobby);
  const authored=generatedFromScenario(importScenarioJson(b.scenarioJson),registry);expect(authored.map.tiles).toEqual(gm.map.tiles);expect(authored.map.occupied).toEqual(gm.map.occupied);expect(authored.map.elevation).toEqual(gm.map.elevation);expect(authored.sites).toEqual(gm.sites);
  const old=createDawnRuntime(registry,a.lobby.seed,2,a),current=createDawnRuntime(registry,b.lobby.seed,2,b);
  expect(computeSimStateHash64(old.world)).toBe(computeSimStateHash64(current.world));
  const cell=cells.at(-1)!;for(const rt of [old,current]){const e=rt.world.entities,slot=e.owner.findIndex((owner,i)=>owner===0&&e.alive[i]===1);expect(enqueueCommand(rt.world,{type:'move',playerId:0,entityIds:[slot],x:fx(cell.tileX+.5),y:fx(cell.tileY+.5),tick:rt.world.tick}).ok).toBe(true);}
  for(let i=0;i<60;i++){
    stepDawnRuntime(old,'none');stepDawnRuntime(current,'none');expect(computeSimStateHash64(old.world)).toBe(computeSimStateHash64(current.world));
    const ao=serializeSnapshot(old),bo=serializeSnapshot(current);expect(Buffer.from(ao.snapshot).equals(Buffer.from(bo.snapshot))).toBe(true);expect(ao.hud).toEqual(bo.hud);
  }
  const before=serializeSimWorld(current.world),history=saveHistory(current);expect(Buffer.from(before).equals(Buffer.from(serializeSimWorld(old.world)))).toBe(true);
  const restored=createDawnRuntime(registry,b.lobby.seed,2,b);restoreDawnGame(restored,before,history);expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(current.world));
  expect(importScenarioJson(b.scenarioJson).paving?.cells).toEqual(cells);expect(importScenarioJson(a.scenarioJson)).not.toHaveProperty('paving');
 },120000);
});
