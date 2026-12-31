import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from '../../src/sim/data/registry';
import {defaultSkirmishLobbyConfig} from '../../src/sim/serialization/lobbySettings';
import {createDawnRuntime,stepDawnRuntime,restoreDawnGame,saveHistory} from '../../src/sim/simWorker';
import {setPlayerStock,getPlayerStock,enqueueCommand,serializeSimWorld} from '../../src/sim/worldState';
import {canAgeUp,countBuildingsOfAge,stepAgeUp} from '../../src/sim/systems/ageUp';
import {enqueueTrain,stepProduction} from '../../src/sim/systems/production';
import {stepTech} from "../../src/sim/systems/tech";
import {placeBuildingFoundation} from '../../src/sim/world/placement';
import {fxFromInt} from '../../src/sim/math/fixed';
import {emptyWorldView} from '../../src/input/stubs';
import {ageRequirement} from '../../src/ui/hearth';
import {playerReport} from '../../src/sim/world/playerLedger';
import {stepAIOpponent} from '../../src/sim/ai/stepAIOpponent';
import {SIM_TICK_HZ} from '../../src/sim/world/clock';
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as unknown as DataBundleInput);

const make=(age:number)=>{const lobby=defaultSkirmishLobbyConfig(registry,734);lobby.mapTypeId='river_valley';lobby.mapSizeId='tiny';lobby.startAge=age;lobby.endAge=18;const rt=createDawnRuntime(registry,734,2,{lobby});return rt;};
function supply(rt:ReturnType<typeof make>){for(let r=0;r<6;r++)setPlayerStock(rt.world,0,r,100_000);}
// Deliberate fixture: legal, paid production placement on unoccupied terrain, then
// mark construction complete to isolate production/advancement from hours of harvesting.
// Does not grant age, change costs, bypass placement rules, or edit the age queue.
function construct(rt:ReturnType<typeof make>,id:string){for(let y=2;y<rt.mapHeight-2;y++)for(let x=2;x<rt.mapWidth-2;x++){
  const p=placeBuildingFoundation(rt.economy,0,id,x,y);if(p.ok&&p.slot!==undefined){const s=p.slot;rt.economy.buildingComplete[s]=1;rt.world.buildings.buildProgress[s]=fxFromInt(1);rt.world.buildings.hp[s]=rt.world.buildings.hpMax[s]!;return s;}}
  throw Error('no valid placement '+id);
}
function home(rt:ReturnType<typeof make>){return Array.from({length:rt.world.buildings.count},(_,i)=>i).find(i=>rt.world.buildings.owner[i]===0&&registry.buildings[rt.world.buildings.typeIndex[i]!]!.id==='home_base')!;}
function availableCurrentAgeBuilding(age:number){return registry.buildings.find(b=>b.age===age&&b.id!=='dockyard'&&b.id!=='water_well'&&b.id!=='farm_plot'&&b.category!=='wonder');}
describe('Cross-age playability baseline / explicit fixture',()=>{
 it('boots, validates genuine age command and timer, restores save, tests age-specific roster and conquest for each start-age',()=>{
 const report:Record<string,unknown>[]=[];
 for(let age=1;age<=18;age++){
  const row:Record<string,unknown>={age};const rt=make(age);const eco=rt.economy,w=rt.world;
  try{
   row.startAge=w.players.age[0];expect(row.startAge).toBe(age);stepDawnRuntime(rt,'none');row.ticked=w.tick>0;
   const h=home(rt);row.home=h;const original=canAgeUp(eco,0,h);row.emptyPrereq=original;
   supply(rt);
   const unit=registry.units.find(u=>u.age===age&&u.building_id!=='dockyard'&&u.pop<=5); if(unit){
    const producer=unit.building_id==='home_base'?h:construct(rt,unit.building_id);const nextUnit=registry.units.find(u=>u.age>age&&u.building_id===unit.building_id);row.unit=unit.id;row.train=enqueueTrain(eco,0,producer,unit.id);if(nextUnit)row.futureRejected=enqueueTrain(eco,0,producer,nextUnit.id);
    const before=w.entities.count; let ticks=0; while(w.entities.count===before&&ticks<20000){stepProduction(eco,false);ticks++;}stepProduction(eco,true);row.unitSpawned=w.entities.count>before;row.trainingTicks=ticks;
   }
   // Reset queue by fresh session for advancement so train capacity cannot mask result.
   const adv=make(age),a=adv.economy,aw=adv.world,ah=home(adv);supply(adv);
   const prereqAge=age===17?16:age; const spec=availableCurrentAgeBuilding(prereqAge); if(spec){while(countBuildingsOfAge(a,0,prereqAge)<2) construct(adv,spec.id);}
   row.prereqType=spec?.id??null;row.prereqCount=countBuildingsOfAge(a,0,prereqAge);row.canAgeUp=canAgeUp(a,0,ah);
   if(age<18&&(row.canAgeUp as {ok:boolean}).ok){
      const next=registry.agesById.get(age+1)!;const before=getPlayerStock(aw,0,0);
      enqueueCommand(aw,{type:'ageUp',playerId:0,buildingSlot:ah,tick:aw.tick});stepDawnRuntime(adv,'none');
      row.queueStarted=a.queues[ah]?.[0]?.kind==='age';row.foodDeducted=before-getPlayerStock(aw,0,0);row.expectedFood=next.cost.food;
      if(!row.queueStarted)throw Error('real command did not start queue');
      // Actual timer system with no shortcuts, without unrelated full-world simulation on every tick.
      let ticks=1;while(aw.players.age[0]===age&&ticks<(next.research_time_s+5)*SIM_TICK_HZ){stepAgeUp(a,false);ticks++;}stepAgeUp(a,true);
      row.nextAge=aw.players.age[0];row.ageTicks=ticks;
      expect(row.nextAge).toBe(age+1);expect(row.foodDeducted).toBe(next.cost.food);
   }
   const save=serializeSimWorld(adv.world);const resumed=make(age);restoreDawnGame(resumed,save,saveHistory(adv));row.savedAge=resumed.world.players.age[0];row.restoredBuildings=resumed.world.buildings.count;expect(row.savedAge).toBe(aw.players.age[0]);
   stepDawnRuntime(resumed,'none');row.resumedTick=resumed.world.tick>aw.tick;
   // Explicit elimination fixture verifies actual victory evaluation, not combat AI correctness.
   for(let i=0;i<resumed.world.entities.count;i++)if(resumed.world.entities.owner[i]===1)resumed.world.entities.alive[i]=0;
   for(let i=0;i<resumed.world.buildings.count;i++)if(resumed.world.buildings.owner[i]===1)resumed.world.buildings.alive[i]=0;
   stepDawnRuntime(resumed,'none');row.winner=resumed.world.match.winner;
  }catch(e){row.error=String(e);}
  report.push(row);

 }
 expect(report.length).toBe(18);
 expect(report.filter(r=>r.error||r.unitSpawned!==true||r.resumedTick!==true||r.winner!==0)).toEqual([]);
 expect(report.slice(0,17).filter((r,i)=>r.nextAge!==i+2)).toEqual([]);
 },180_000);
});

it('Stellar transition: counts two existing Age16 completed owned buildings and preserves remaining gates',()=>{
 const rt=make(17), eco=rt.economy,w=rt.world,h=home(rt); supply(rt);
 expect(canAgeUp(eco,0,h).ok).toBe(false);
 const a=construct(rt,'shield_anchor'), b=construct(rt,'shield_anchor');
 eco.buildingComplete[b]=0; expect(canAgeUp(eco,0,h).ok).toBe(false);
 eco.buildingComplete[b]=1; w.buildings.owner[b]=1; expect(canAgeUp(eco,0,h).ok).toBe(false);
 w.buildings.owner[b]=0;w.buildings.alive[a]=0;expect(canAgeUp(eco,0,h).ok).toBe(false);
 w.buildings.alive[a]=1;setPlayerStock(w,0,0,0);expect(canAgeUp(eco,0,h)).toEqual({ok:false,reason:'cannot afford'});
 supply(rt);expect(canAgeUp(eco,0,h).ok).toBe(true);
 const view=()=>emptyWorldView({age:17,endAge:18,stocks:{food:100000,water:100000,wood:100000,stone:100000,gold:100000,copper:100000},report:playerReport(eco),buildings:Array.from({length:w.buildings.count},(_,i)=>({slot:i,owner:w.buildings.owner[i]!,typeId:registry.buildings[w.buildings.typeIndex[i]!]!.id,tileX:w.buildings.tileX[i]!,tileY:w.buildings.tileY[i]!,hp:w.buildings.hp[i]!,hpMax:w.buildings.hpMax[i]!,alive:w.buildings.alive[i]===1,progress:eco.buildingComplete[i]===1?1:0}))});
 expect(ageRequirement(registry,view())).toBe('');
 eco.buildingComplete[b]=0; expect(ageRequirement(registry,view())).toBe('Age 16 buildings · 1 of 2'); eco.buildingComplete[b]=1;
 stepDawnRuntime(rt,'none');expect(stepAIOpponent(w,0,'normal').some(c=>c.type==='ageUp')).toBe(true);
 expect(canAgeUp(eco,0,a)).toEqual({ok:false,reason:'age-up requires home base'});
 const t=make(16);supply(t);construct(t,'laser_tower');construct(t,'laser_tower');expect(canAgeUp(t.economy,0,home(t)).ok).toBe(false);
});

it('tests every registered building placement, regular/mercenary unit production and technology queue at its declared unlock age',()=>{
 const rows:Record<string,unknown>[]=[];
 const prepare=(age:number)=>{const rt=make(age);supply(rt);return rt;};
 const producer=(rt:ReturnType<typeof make>,id:string)=>id==='home_base'?home(rt):construct(rt,id);
 const outcome=(row:Record<string,unknown>,fn:()=>void)=>{try{fn();}catch(e){row.error=String(e);}rows.push(row);};
 for(const def of registry.buildings){const row:Record<string,unknown>={kind:'building',id:def.id,age:def.age};outcome(row,()=>{
   const rt=prepare(def.age);if(def.id==='farm_plot')construct(rt,'granary_silo');row.slot=construct(rt,def.id);row.ok=true;
 });}
 for(const def of [...registry.units,...registry.mercenaries]){
  const merc='unlock_age' in def;const age=merc?def.unlock_age:def.age;
  const buildingId=merc?'mercenary_guild':def.building_id;const row:Record<string,unknown>={kind:merc?'mercenary':'unit',id:def.id,age,buildingId};
  outcome(row,()=>{
    const rt=prepare(age),e=rt.economy,w=rt.world;const building=producer(rt,buildingId);
    const spawn=w.entities.count;enqueueCommand(w,{type:'train',tick:w.tick,playerId:0,buildingSlot:building,unitId:def.id});stepDawnRuntime(rt,'none');
    row.queued=e.queues[building]?.[0]?.id===def.id;let ticks=1;while(w.entities.count===spawn&&ticks<20000){stepProduction(e,false);ticks++;}
    row.ticks=ticks;row.ok=row.queued===true&&w.entities.count>spawn&&w.entities.typeIndex[spawn]===[...registry.units,...registry.mercenaries].findIndex(u=>u.id===def.id);row.reason=!row.queued?'command never queued':!row.ok?'unit never spawned':undefined;
  });
 }
 for(const def of registry.technologies){const row:Record<string,unknown>={kind:'technology',id:def.id,age:def.age,buildingId:def.building_id};outcome(row,()=>{
    const rt=prepare(def.age),e=rt.economy,w=rt.world;const building=producer(rt,def.building_id);enqueueCommand(w,{type:'research',tick:w.tick,playerId:0,buildingSlot:building,techId:def.id});stepDawnRuntime(rt,'none');
    row.queued=e.queues[building]?.[0]?.id===def.id;let ticks=1;while(!e.researched[0]?.has(def.id)&&ticks<20000){stepTech(e,false);ticks++;}row.ticks=ticks;row.ok=row.queued===true&&e.researched[0]?.has(def.id)===true;
 });}

 expect(rows).toHaveLength(registry.buildings.length+registry.units.length+registry.mercenaries.length+registry.technologies.length);
 expect(rows.filter(r=>!r.ok||r.error)).toEqual([]);
},180_000);

it("leaves the standard late-start resource deadlock without opening stock grants",()=>{
  const lobby=defaultSkirmishLobbyConfig(registry,1);
  Object.assign(lobby,{mapTypeId:"river_valley",mapSizeId:"tiny",startAge:18,endAge:18,gameModeId:"standard"});
  const rt=createDawnRuntime(registry,1,2,{lobby});
  const {entities:e,buildings:b}=rt.world;
  const recruited=()=>{
    for(let i=0;i<e.count;i++)if(e.alive[i] && e.owner[i]===1 && registry.units[e.typeIndex[i]!]!.attack>0 &&
      registry.units[e.typeIndex[i]!]!.upgrade_line!=="civilian")return true;
    return false;
  };
  expect(recruited()).toBe(false);
  for(let i=0;i<300*SIM_TICK_HZ && !recruited();i++)stepDawnRuntime(rt,"opponent","normal");
  expect(recruited()).toBe(true);
  expect(Array.from({length:b.count},(_,i)=>i).some(i=>b.owner[i]===1 && rt.economy.buildingComplete[i] &&
    registry.buildings[b.typeIndex[i]!]!.id==="war_camp")).toBe(true);
},30_000);
