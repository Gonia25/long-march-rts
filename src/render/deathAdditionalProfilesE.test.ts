import {describe,it,expect} from 'vitest';
import {ADDITIONAL_DEATH_PROFILES} from './deathAdditionalProfiles';
import {ADDITIONAL_DEATH_PROFILES_B} from './deathAdditionalProfilesB';
import {ADDITIONAL_DEATH_PROFILES_C} from './deathAdditionalProfilesC';
import {ADDITIONAL_DEATH_PROFILES_D} from './deathAdditionalProfilesD';
import {ADDITIONAL_DEATH_PROFILES_E,additionalDeathProfileE} from './deathAdditionalProfilesE';
import {marchRig} from './marchRig';
import {buildEraUnitKit} from './eraUnits';
import {deathMarchState,deathSignature} from './deathSignatures';
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from '../sim/data/registry';
import {readFileSync} from 'node:fs';
const entries=Object.entries(ADDITIONAL_DEATH_PROFILES_E);
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as DataBundleInput);
const ordered=([a,b]:readonly [number,number])=>Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b<=1&&b>a;
describe('final era-kit exact nonmachine authored death cohort',()=>{
 it('has 13 distinct actual roster IDs, codes and bounded staged poses',()=>{
  expect(entries).toHaveLength(13);expect(entries.map(([,p])=>p.code)).toEqual(Array.from({length:13},(_,i)=>i+98));
  expect(new Set([...Object.values(ADDITIONAL_DEATH_PROFILES),...Object.values(ADDITIONAL_DEATH_PROFILES_B),...Object.values(ADDITIONAL_DEATH_PROFILES_C),...Object.values(ADDITIONAL_DEATH_PROFILES_D),...entries.map(([,p])=>p)].map(p=>JSON.stringify([p.release,p.fold,p.settle,p.body,p.knee,p.local]))).size).toBe(108);
  expect(additionalDeathProfileE('constructor')).toBeUndefined();expect(additionalDeathProfileE('singularity_avatar')).toBeUndefined();
  for(const [id,p] of entries){
   expect(registry.unitsById.get(id)??registry.mercenariesById.get(id),id).toBeDefined();expect(Object.hasOwn(ADDITIONAL_DEATH_PROFILES,id)).toBe(false);expect(Object.hasOwn(ADDITIONAL_DEATH_PROFILES_B,id)).toBe(false);expect(Object.hasOwn(ADDITIONAL_DEATH_PROFILES_C,id)).toBe(false);expect(Object.hasOwn(ADDITIONAL_DEATH_PROFILES_D,id)).toBe(false);expect(deathSignature(id)).toBe(p);
   expect(marchRig(id).kind,id).toBe(p.kind);expect(p.duration).toBeGreaterThan(1);expect(p.duration).toBeLessThan(2);
   expect([p.release,p.fold,p.settle].every(ordered)).toBe(true);expect(p.release[0]).toBeLessThan(p.fold[0]);expect(p.fold[1]).toBeLessThan(p.settle[1]);
   expect(Math.abs(p.turn)).toBeLessThan(.25);expect(Math.abs(p.body[0])).toBeLessThan(1.4);expect(Math.abs(p.body[1])).toBeLessThan(1.4);
   expect(Math.abs(p.rebound)).toBeLessThan(.1);expect(p.local.every(x=>ordered(x.window)&&Math.abs(x.amount)<.6)).toBe(true);
   if(p.kind>1)expect(p.knee).toEqual([0,0,0]);
   for(const phase of [0,.5,1]){const state=-1-deathMarchState(p.kind,phase,p.code);expect(Math.floor(state/16)).toBe(p.code);expect(state%16).toBe(2*p.kind+phase);}
  }
 });
 it.each(entries)('actual three LODs and existing tagged geometry %s',(id,p)=>{
  const k=buildEraUnitKit(id),lodTags:Set<number>[]=[];
  for(const g of [k.close,k.combat,k.strategic]){
   const motion=g.getAttribute('marchMotion');expect(motion,id).toBeDefined();expect(g.getAttribute('position').count).toBe(motion.count);
   const tags=new Set<number>();for(let i=0;i<motion.count;i++)tags.add(motion.getZ(i));lodTags.push(tags);g.dispose();
  }
  for(const channel of p.local)for(const tag of channel.tags){expect(lodTags[0]!.has(tag),`${id} ${tag} absent in close`).toBe(true);expect(lodTags[1]!.has(tag),`${id} ${tag} absent in combat`).toBe(true);}
 });
});
