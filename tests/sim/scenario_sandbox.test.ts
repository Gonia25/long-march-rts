import {BuildingActivity,visibleBuildingActivity} from "../../src/sim/world/buildingActivity";
import {readFileSync} from 'node:fs';
import {describe,expect,it} from 'vitest';
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from '../../src/sim/data/registry';
import {createScenarioFromMap,exportScenarioJson,importScenarioJson,type ScenarioFile} from '../../src/sim/serialization/scenario';
import {checkScenarioActor,actorFootprint,type ScenarioActor} from '../../src/scenarioActors';
import {prepareScenarioLaunch} from '../../src/ui/scenarioLaunch';
import {createDawnRuntime,stepDawnRuntime,serializeSnapshot,saveHistory,restoreDawnGame} from '../../src/sim/simWorker';
import {EntityFlag,computeSimStateHash64,enqueueCommand,serializeSimWorld} from '../../src/sim/worldState';
import {fxFromJsonNumber as fx,SCALE} from '../../src/sim/math/fixed';
import {SiteKind} from '../../src/sim/world/session';
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as unknown as DataBundleInput);
const fresh=(age=18)=>({...createScenarioFromMap(registry,97531,'tiny','great_plains',2,'Custom city'),startAge:age} as ScenarioFile);
function place(scenario:ScenarioFile,kind:ScenarioActor['kind'],id:string,owner=0,near?:{x:number;y:number}):ScenarioActor{
 const home=scenario.starts[owner]!,others=scenario.actors??[];const x0=near?.x??home.tileX,y0=near?.y??home.tileY;
 for(let radius=0;radius<34;radius++)for(let y=y0-radius;y<=y0+radius;y++)for(let x=x0-radius;x<=x0+radius;x++){
  if(Math.max(Math.abs(x-x0),Math.abs(y-y0))!==radius)continue;
  const actor={kind,id,playerId:owner,tileX:x,tileY:y};if(!checkScenarioActor(registry,scenario,actor,others)){scenario.actors=[...others,actor];return actor;}
 }
 throw new Error('No valid placement for '+id);
}
function runtime(scenario:ScenarioFile){const launch=prepareScenarioLaunch(registry,exportScenarioJson(scenario));return {launch,rt:createDawnRuntime(registry,launch.lobby.seed,2,launch)};}
const unitSlot=(rt:ReturnType<typeof createDawnRuntime>,a:ScenarioActor)=>rt.world.entities.alive.findIndex((alive,i)=>alive===1&&rt.world.entities.owner[i]===a.playerId&&[...registry.units,...registry.mercenaries][rt.world.entities.typeIndex[i]!]!.id===a.id&&rt.world.entities.posX[i]===fx(a.tileX+.5)&&rt.world.entities.posY[i]===fx(a.tileY+.5));
const buildingSlot=(rt:ReturnType<typeof createDawnRuntime>,a:ScenarioActor)=>rt.world.buildings.alive.findIndex((alive,i)=>alive===1&&rt.world.buildings.owner[i]===a.playerId&&registry.buildings[rt.world.buildings.typeIndex[i]!]!.id===a.id&&rt.world.buildings.tileX[i]===a.tileX&&rt.world.buildings.tileY[i]===a.tileY);
describe('real native scenario sandbox authoring',()=>{
 it('spawns native assets for chosen players/age, completes native buildings, keeps stocks, deterministic ticks and save/restore',()=>{
  const scenario=fresh(),baseline=runtime(scenario).rt;
  const a=place(scenario,'unit','singularity_avatar'),h=place(scenario,'unit','hero_a18'),enemy=place(scenario,'unit','singularity_colossus',1),house=place(scenario,'building','dwelling'),core=place(scenario,'building','wonder_singularity_core');
  const {launch,rt}=runtime(scenario),twin=runtime(scenario).rt;expect(importScenarioJson(launch.scenarioJson).actors).toEqual(scenario.actors);
  expect(rt.world.players.stock).toEqual(baseline.world.players.stock);expect(rt.world.players.pop[0]).toBe(baseline.world.players.pop[0]!+registry.unitsById.get(a.id)!.pop+registry.unitsById.get(h.id)!.pop);expect(rt.world.players.pop[1]).toBe(baseline.world.players.pop[1]!+registry.unitsById.get(enemy.id)!.pop);
  for(const u of [a,h,enemy])expect(unitSlot(rt,u)).toBeGreaterThanOrEqual(0);
  for(const b of [house,core]){const slot=buildingSlot(rt,b);expect(slot).toBeGreaterThanOrEqual(0);expect(rt.world.buildings.buildProgress[slot]).toBe(SCALE);expect(rt.economy.buildingComplete[slot]).toBe(1);const fp=actorFootprint(registry,b);for(let y=b.tileY;y<b.tileY+fp.h;y++)for(let x=b.tileX;x<b.tileX+fp.w;x++)expect(rt.economy.map.occupied[y*scenario.width+x]).toBe(1);}
  expect(computeSimStateHash64(rt.world)).toBe(computeSimStateHash64(twin.world));
  for(const r of [rt,twin])expect(enqueueCommand(r.world,{type:'move',playerId:0,entityIds:[unitSlot(r,a)],x:fx(23.5),y:fx(23.5),tick:r.world.tick}).ok).toBe(true);
  for(let i=0;i<40;i++){stepDawnRuntime(rt,'none');stepDawnRuntime(twin,'none');expect(computeSimStateHash64(rt.world)).toBe(computeSimStateHash64(twin.world));expect(Buffer.from(serializeSnapshot(rt).snapshot).equals(Buffer.from(serializeSnapshot(twin).snapshot))).toBe(true);}
  const saved=serializeSimWorld(rt.world),history=saveHistory(rt),restored=runtime(scenario).rt;restoreDawnGame(restored,saved,history);expect(computeSimStateHash64(restored.world)).toBe(computeSimStateHash64(rt.world));
 });
 it('places genuine native granary/farm and actual native output site; rejects a farm with no granary',()=>{
  const scenario=fresh(1);const granary=place(scenario,'building','granary_silo'),farm=place(scenario,'building','farm_plot',0,{x:granary.tileX+2,y:granary.tileY});
  const {rt}=runtime(scenario),gs=buildingSlot(rt,granary),fs=buildingSlot(rt,farm);expect(gs).toBeGreaterThanOrEqual(0);expect(fs).toBeGreaterThanOrEqual(0);expect(rt.economy.farmSilo[fs]).toBe(gs);
  expect(rt.world.resourceSites.alive.some((live,i)=>live===1&&rt.economy.siteKind[i]===SiteKind.Farm&&rt.economy.siteOwnerFarm[i]===fs)).toBe(true);
  const invalid={...scenario,actors:[farm]};expect(()=>runtime(invalid)).toThrow(/granary/i);
 });
 it('rejects unknown, wrong-owner, wrong-age, overlapping, and invalid-terrain native actor data',()=>{
  const scenario=fresh(1),a=place(scenario,'unit','civilian');expect(()=>runtime({...scenario,actors:[a,{...a,id:'clubman'}]})).toThrow(/same tile|occupied/i);
  for(const invalid of [{...a,id:'not-a-native-unit'},{...a,playerId:7},{...a,id:'singularity_avatar'},{...a,tileX:scenario.starts[0]!.tileX,tileY:scenario.starts[0]!.tileY}])expect(()=>runtime({...scenario,actors:[invalid]})).toThrow();
  const later=fresh(18);const land=place(later,'unit','singularity_avatar');expect(()=>runtime({...later,actors:[{...land,id:'war_trireme'}]})).toThrow(/water/i);
 });
 it('supports real native mercenary roster and authored aquifer/well without changing normal rules',()=>{
  const scenario=fresh(18),merc=place(scenario,'unit','merc_singularity_saboteur');
  const {rt}=runtime(scenario),slot=unitSlot(rt,merc);expect(slot).toBeGreaterThanOrEqual(0);expect(rt.world.entities.kind[slot]).toBe(1);expect(rt.session.entityContentId[slot]).toBe(merc.id);expect(rt.world.entities.stateFlags[slot]!&EntityFlag.Stealthed).toBeTruthy();
  expect(()=>runtime({...scenario,startAge:5})).toThrow(/later starting age/);expect(()=>runtime({...scenario,actors:[{...merc,id:'merc_veiled_blade'}]})).toThrow(/obsolete/);
  const wellMap=fresh(2),spot=place(wellMap,'building','dwelling');wellMap.actors=[];wellMap.sites.push({resourceId:'water',tileX:spot.tileX,tileY:spot.tileY,remaining:1000,kind:'aquifer'});
  const well={...spot,id:'water_well'};wellMap.actors=[well];const started=runtime(wellMap).rt;expect(buildingSlot(started,well)).toBeGreaterThanOrEqual(0);expect(started.world.resourceSites.alive.some((live,i)=>live===1&&started.economy.siteKind[i]===SiteKind.Well&&started.world.resourceSites.tileX[i]===well.tileX&&started.world.resourceSites.tileY[i]===well.tileY)).toBe(true);
 });
 it('pure decoration metadata does not change any authoritative native state or packet',()=>{
  const scenario=fresh(),base=runtime(scenario).rt,decor=runtime({...scenario,decorations:[{kind:'rock',tileX:7,tileY:15},{kind:'fern',tileX:8,tileY:15},{kind:'grass',tileX:9,tileY:15}]}).rt;
  expect(computeSimStateHash64(base.world)).toBe(computeSimStateHash64(decor.world));for(let i=0;i<20;i++){stepDawnRuntime(base,'none');stepDawnRuntime(decor,'none');expect(computeSimStateHash64(base.world)).toBe(computeSimStateHash64(decor.world));expect(Buffer.from(serializeSnapshot(base).snapshot).equals(Buffer.from(serializeSnapshot(decor).snapshot))).toBe(true);}
 });
 it.each([2,9,12])("age %i actual native well carry marks only the owner well",age=>{
  const scenario=fresh(age),spot=place(scenario,'building','dwelling');scenario.actors=[];scenario.sites.push({resourceId:'water',tileX:spot.tileX,tileY:spot.tileY,remaining:1000,kind:'aquifer'});
  const well={...spot,id:'water_well'};scenario.actors=[well];const worker=place(scenario,'unit','civilian',0,{x:spot.tileX+3,y:spot.tileY});
  const rt=runtime(scenario).rt,twin=runtime(scenario).rt,slot=buildingSlot(rt,well),u=unitSlot(rt,worker),world=rt.world;
  const site=world.resourceSites.alive.findIndex((live,i)=>live===1&&rt.economy.siteKind[i]===SiteKind.Well&&world.resourceSites.tileX[i]===well.tileX&&world.resourceSites.tileY[i]===well.tileY);
  expect(slot).toBeGreaterThanOrEqual(0);expect(u).toBeGreaterThanOrEqual(0);expect(site).toBeGreaterThanOrEqual(0);
  for(const game of [rt,twin])expect(enqueueCommand(game.world,{type:'gather',playerId:0,siteId:site,entityIds:[u],tick:game.world.tick}).ok).toBe(true);
  const fog=new Uint8Array(scenario.width*scenario.height).fill(2);
  let credited=false;
  for(let i=0;i<500;i++){
    stepDawnRuntime(rt,'none');stepDawnRuntime(twin,'none');expect(computeSimStateHash64(rt.world)).toBe(computeSimStateHash64(twin.world));
    const own=visibleBuildingActivity(world,0,fog),foreign=visibleBuildingActivity(world,1,fog);
    expect([...foreign]).not.toContain(BuildingActivity.WellWork);
    if(world.match.carryAmount[u]!>0){expect([...own]).toEqual(expect.arrayContaining([slot,BuildingActivity.WellWork,0]));credited=true;break;}
    expect([...own]).not.toContain(BuildingActivity.WellWork);
  }
  expect(credited).toBe(true);
  const bytes=serializeSimWorld(world),hash=computeSimStateHash64(world);visibleBuildingActivity(world,0,fog);
  expect(serializeSimWorld(world)).toEqual(bytes);expect(computeSimStateHash64(world)).toBe(hash);
  console.log("WELL_NATIVE_WORK",JSON.stringify({age,slot,tick:world.tick,carry:world.match.carryAmount[u],hash:hash.toString()}));
 });
});
