import {readFileSync} from "node:fs";
import {describe,expect,it} from "vitest";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../src/sim/data/registry";
import {createEconomySession,type EconomySession,type QueueItem} from "../../src/sim/world/session";
import {enqueueCommand,spawnBuilding,getPlayerStock,setPlayerStock,computeSimStateHash64,serializeSimWorld} from "../../src/sim/worldState";
import {buildingTypeIndex,resourceIndexOf} from "../../src/sim/world/dataAccess";
import {stepProduction} from "../../src/sim/systems/production";
import {fxFromInt,SCALE} from "../../src/sim/math/fixed";
import {trainingQuote,trainingDurationTicks,tetherTime} from "../../src/sim/data/advances";
import {hearthCiv,setHearthMode} from "../../src/sim/data/hearthBonuses";
import {enjoysWonder,refreshWonders} from "../../src/sim/world/wonderBenefits";
import {playerReport} from "../../src/sim/world/playerLedger";
import {SIM_TICK_HZ} from "../../src/sim/world/clock";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as unknown as DataBundleInput);
function building(s:EconomySession,id:string,i:number,owner=0){const slot=spawnBuilding(s.world,{owner,typeIndex:buildingTypeIndex(registry,id),tileX:4+(i%12)*4,tileY:6+Math.floor(i/12)*4,hp:500});s.buildingComplete[slot]=1;s.world.buildings.buildProgress[slot]=fxFromInt(1);return slot;}
function fixture(age:number,n:number,ids:string[]){const s=createEconomySession({seed:11,playerCount:2,registry,generateMap:false});s.world.players.age.fill(age);s.world.players.popCap.fill(1200);const camps=Array.from({length:n},(_,i)=>building(s,'war_camp',i));for(const r of registry.resources.types)setPlayerStock(s.world,0,resourceIndexOf(registry,r.id),300000);const before=getPlayerStock(s.world,0,0);
 for(const unitId of ids){for(const slot of camps)expect(enqueueCommand(s.world,{type:"train",playerId:0,tick:s.world.tick,buildingSlot:slot,unitId}).ok).toBe(true);stepProduction(s);}
 expect(camps.reduce((sum,slot)=>sum+s.queues[slot]!.length,0)).toBe(n*ids.length);if(ids.length)expect(getPlayerStock(s.world,0,0)).toBeLessThan(before);return {s,camps};}
function original(s:EconomySession,item:QueueItem,player:number){const unit=item.kind==='unit'?registry.unitsById.get(item.id)??registry.mercenariesById.get(item.id):undefined;
 const factor=unit&&(s.world.players.age[player]??1)>=16?tetherTime(registry,unit,enjoysWonder(s,player,'wonder_orbital_elevator')):1;
 const seconds=unit?trainingQuote(registry,hearthCiv(s.world,player),unit,item.trainingFlags??0).ticks/SIM_TICK_HZ:item.kind==='tech'?registry.technologiesById.get(item.id)?.research_time_s:registry.agesById.get(Number(item.id))?.research_time_s;
 return {...(item.trainingFlags?{trainingFlags:item.trainingFlags}:{}),kind:item.kind,id:item.id,left:Math.max(0,factor*item.remainingFx/SCALE),seconds:(seconds??1)*factor};}
function verify(s:EconomySession,player=0){const hash=computeSimStateHash64(s.world),save=serializeSimWorld(s.world),r=playerReport(s,player);for(const [slot,workshop] of Object.entries(r.workshops))expect(workshop.queue).toEqual(s.queues[Number(slot)]!.map(q=>original(s,q,player)));expect(computeSimStateHash64(s.world)).toBe(hash);expect(serializeSimWorld(s.world)).toEqual(save);return r;}
describe('shared duration-only quote',()=>{
 it('matches the exact full quote ticks for every unit, mercenary, civilization and all stored paid flags',()=>{
  const roster=[...registry.units,...registry.mercenaries];expect(roster.length).toBe(168);
  let count=0;
  for(const troop of roster)for(let civ=-1;civ<registry.civilizations.length;civ++)for(let flags=0;flags<32;flags++){
   const full=trainingQuote(registry,civ,troop,flags);
   expect(trainingDurationTicks(registry,civ,troop,flags)).toBe(full.ticks);count++;
  }
  expect(count).toBe(168*(registry.civilizations.length+1)*32);
 });
});
describe('exact production HUD quote reuse',()=>{
 it('retains real paid repeated and alternating unit queues through actual queue time progression',()=>{for(const units of [Array(8).fill('clubman'),['clubman','copper_axeman','clubman','copper_axeman','clubman','copper_axeman','clubman','copper_axeman']]){const {s,camps}=fixture(4,5,units);const before=s.queues[camps[0]!]![0]!.remainingFx;for(let i=0;i<5;i++){verify(s);stepProduction(s,false);}expect(s.queues[camps[0]!]![0]!.remainingFx).toBeLessThan(before);}});
 it('retains the original report when distinct orders recur across separate native paid workshops',()=>{const {s}=fixture(18,3,['clubman','copper_axeman','legionary','bastion_swordsman','assault_grenadier','trench_stormtrooper','exo_breacher','singularity_vanguard']);verify(s);stepProduction(s,false);verify(s);});
 it('does not retain an earlier age, wonder, paid flags or civilization across reports; unknown/nonunit legacy orders stay exact',()=>{
  const {s,camps}=fixture(18,3,['singularity_vanguard','rail_lance_inf','singularity_vanguard']);const slot=camps[0]!;
  const wonder=building(s,'wonder_orbital_elevator',10);refreshWonders(s);const active=verify(s).workshops[slot]!.queue[0]!.seconds;
  s.world.buildings.alive[wonder]=0;refreshWonders(s);const inactive=verify(s).workshops[slot]!.queue[0]!.seconds;expect(inactive).toBeGreaterThan(active);
  // Paid flags distinguish otherwise identical definitions. Add only legacy
  // report input rows here; the actual paid fixture above remains untouched.
  const originalItem=s.queues[slot]![0]!;s.queues[slot]!.push({...originalItem,trainingFlags:8},{kind:'unit',id:'unknown',remainingFx:10},{kind:'tech',id:'tech_a2_eco',remainingFx:9},{kind:'age',id:'18',remainingFx:8});verify(s);
  s.world.players.age[0]=1;setHearthMode(s.world,true);s.world.players.civIndex[0]=0;verify(s);s.world.players.civIndex[0]=1;verify(s);verify(s,1);
 });
});
