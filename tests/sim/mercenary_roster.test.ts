import {readFileSync} from 'node:fs';
import {describe,it,expect} from 'vitest';
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from '../../src/sim/data/registry';
import {availableMercenaries} from '../../src/sim/data/mercenaryRoster';
import {defaultSkirmishLobbyConfig} from '../../src/sim/serialization/lobbySettings';
import {createDawnRuntime,stepDawnRuntime,restoreDawnGame,saveHistory} from '../../src/sim/simWorker';
import {setPlayerStock,getPlayerStock,enqueueCommand,serializeSimWorld} from '../../src/sim/worldState';
import {enqueueTrain,stepProduction} from '../../src/sim/systems/production';
import {placeBuildingFoundation} from '../../src/sim/world/placement';
import {fxFromInt} from '../../src/sim/math/fixed';
import {orderName} from '../../src/ui/hearth';
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as unknown as DataBundleInput);
const make=(age:number)=>{const lobby=defaultSkirmishLobbyConfig(registry,734);lobby.mapTypeId='river_valley';lobby.mapSizeId='tiny';lobby.startAge=age;lobby.endAge=18;const rt=createDawnRuntime(registry,734,2,{lobby});for(let i=0;i<6;i++)setPlayerStock(rt.world,0,i,100000);return rt;};
function guild(rt:ReturnType<typeof make>){for(let y=2;y<rt.mapHeight-2;y++)for(let x=2;x<rt.mapWidth-2;x++){const p=placeBuildingFoundation(rt.economy,0,'mercenary_guild',x,y);if(p.ok&&p.slot!==undefined){const s=p.slot;rt.economy.buildingComplete[s]=1;rt.world.buildings.buildProgress[s]=fxFromInt(1);rt.world.buildings.hp[s]=rt.world.buildings.hpMax[s]!;return s;}}throw Error('no valid Guild placement');}
describe('Canonical mercenary recruitment UI data and actual production commands',()=>{
 it('exposes only the canonical roster window at the Guild across all ages',()=>{
  for(let age=1;age<=18;age++){
   const eligible=availableMercenaries(registry,'mercenary_guild',age);expect(eligible.map(x=>x.id)).toEqual(registry.mercenaries.filter(m=>m.unlock_age<=age&&age<m.obsolete_age).map(m=>m.id));
   expect(availableMercenaries(registry,'war_camp',age)).toEqual([]);
   expect(availableMercenaries(registry,'home_base',age)).toEqual([]);
   expect(eligible.every(m=>age>=m.unlock_age&&age<m.obsolete_age)).toBe(true);
  }
  expect(availableMercenaries(registry,'mercenary_guild',3)).toEqual([]);
  expect(availableMercenaries(registry,'mercenary_guild',4).map(x=>x.id)).toEqual(['merc_veiled_blade','merc_sellsword_pike']);
  expect(availableMercenaries(registry,'mercenary_guild',5).some(m=>m.id==='merc_sellsword_pike')).toBe(false);
 });
 it('commands debit exact canonical cost, persist in save, then spawn real recruit; gate early and obsolete',()=>{
  const merc=registry.mercenariesById.get('merc_sellsword_pike')!;
  const early=make(3);expect(placeBuildingFoundation(early.economy,0,'mercenary_guild',20,20)).toEqual({ok:false,reason:'age too low'});
  const rt=make(4),slot=guild(rt),w=rt.world,e=rt.economy;
  const late=make(5),lateGuild=guild(late);expect(enqueueTrain(late.economy,0,lateGuild,merc.id)).toEqual({ok:false,reason:'age too low'});
  expect(enqueueTrain(e,0,slot,'merc_apothecary_hitman')).toEqual({ok:false,reason:'age too low'});
  const old=registry.resources.types.map((_,i)=>getPlayerStock(w,0,i));
  enqueueCommand(w,{type:'train',tick:w.tick,playerId:0,buildingSlot:slot,unitId:merc.id});stepDawnRuntime(rt,'none');
  expect(e.queues[slot]?.[0]).toMatchObject({kind:'unit',id:merc.id});
  const after=registry.resources.types.map((_,i)=>getPlayerStock(w,0,i));
  expect(old.map((v,i)=>v-after[i]!)).toEqual(registry.resources.types.map(r=>merc.cost[r.id as keyof typeof merc.cost]));
  expect(orderName(registry,{kind:'unit',id:merc.id,left:12,seconds:12})).toBe(merc.name);
  const copy=make(4);restoreDawnGame(copy,serializeSimWorld(w),saveHistory(rt));
  expect(copy.economy.queues[slot]?.[0]).toMatchObject({kind:'unit',id:merc.id});
  const oldCount=copy.world.entities.count;for(let i=0;i<400&&copy.world.entities.count===oldCount;i++)stepProduction(copy.economy,false);
  expect(copy.world.entities.count).toBe(oldCount+1);expect(copy.world.entities.typeIndex[oldCount]).toBe(registry.units.length+registry.mercenaries.findIndex(m=>m.id===merc.id));
 });
});
