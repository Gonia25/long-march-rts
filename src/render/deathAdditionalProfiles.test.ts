import {describe,it,expect} from 'vitest';
import { ADDITIONAL_DEATH_PROFILES,additionalDeathProfile,type DeathWindow } from './deathAdditionalProfiles';
import {marchRig} from './marchRig';
import {buildEraUnitKit} from './eraUnits';
import {deathMarchState} from './deathSignatures';
const entries=Object.entries(ADDITIONAL_DEATH_PROFILES);
const ordered=([a,b]:DeathWindow)=>Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b<=1&&b>a;
describe('complementary authored nonmachine death profile cohort',()=>{
 it('reserves exclusive codes, exact model families and independent pose paths',()=>{
  expect(entries).toHaveLength(20);expect(entries.map(([,p])=>p.code)).toEqual(Array.from({length:20},(_,i)=>i+3));
  expect(new Set(entries.map(([,p])=>JSON.stringify([p.release,p.fold,p.settle,p.body,p.knee,p.local]))).size).toBe(20);
  expect(additionalDeathProfile('constructor')).toBeUndefined();expect(additionalDeathProfile('singularity_avatar')).toBeUndefined();
  expect(additionalDeathProfile('clubman')).toBeUndefined();expect(additionalDeathProfile('copper_war_cart')).toBeUndefined();
  for(const [id,p] of entries){
   expect(marchRig(id).kind,id).toBe(p.kind);expect(p.duration).toBeGreaterThan(1);expect(p.duration).toBeLessThan(2);
   expect([p.release,p.fold,p.settle].every(ordered)).toBe(true);expect(p.release[0]).toBeLessThan(p.fold[0]);expect(p.fold[1]).toBeLessThan(p.settle[1]);
   expect(Math.abs(p.turn)).toBeLessThan(.25);expect(Math.abs(p.body[0])).toBeLessThan(1.4);expect(Math.abs(p.body[1])).toBeLessThan(1.4);
   expect(Math.abs(p.rebound)).toBeLessThan(.1);expect(p.local.every(x=>ordered(x.window)&&Math.abs(x.amount)<.6)).toBe(true);
   if(p.kind>1) expect(p.knee).toEqual([0,0,0]);
   for(const phase of [0,.5,1]){
    const state=-1-deathMarchState(p.kind,phase,p.code);expect(Math.floor(state/16)).toBe(p.code);expect(state%16).toBe(2*p.kind+phase);
   }
  }
 });
 it.each(entries)('the actual three LODs expose existing authored pose geometry for %s',(id,p)=>{
  const kit=buildEraUnitKit(id);const lodTags:Set<number>[]=[];
  for(const geometry of [kit.close,kit.combat,kit.strategic]){
   const tags=new Set<number>();const motion=geometry.getAttribute('marchMotion');expect(motion,id).toBeDefined();
   expect(geometry.getAttribute('position').count).toBe(motion.count);
   for(let i=0;i<motion.count;i++)tags.add(motion.getZ(i));
   lodTags.push(tags);geometry.dispose();
  }
  // local proposals are permitted only on real existing tags; grouped arm
  // tags may include roles that do not use every tag at every LOD.
  for(const channel of p.local)for(const tag of channel.tags){
   expect(lodTags[0]!.has(tag),`${id} ${tag} absent in close`).toBe(true);
   expect(lodTags[1]!.has(tag),`${id} ${tag} absent in combat`).toBe(true);
   // Strategic art can omit a local tag entirely; shader must no-op.
  }
 });
});
