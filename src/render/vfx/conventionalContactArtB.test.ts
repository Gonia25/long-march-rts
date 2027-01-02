import {describe,it,expect,vi} from 'vitest';
import {ParticlePool} from './particles';
import type {InteractionRecipe} from './interactionArt';
import {CONVENTIONAL_CONTACT_PROFILES,CONVENTIONAL_CONTACT_SIGNATURES} from './conventionalContactArt';
import {CONVENTIONAL_CONTACT_PROFILES_B,CONVENTIONAL_CONTACT_SIGNATURES_B,CONVENTIONAL_CONTACT_FAMILIES_B,isConventionalContactB,paintConventionalContactB,type ConventionalContactIdB} from './conventionalContactArtB';
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from '../../sim/data/registry';
import {readFileSync} from 'node:fs';
const ids=Object.keys(CONVENTIONAL_CONTACT_PROFILES_B) as ConventionalContactIdB[];
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as DataBundleInput);
const surfaces:InteractionRecipe[]=[
 {family:'shaft',receiver:'soft',shape:'snap',mark:'scree',chips:'fibre',cloud:'powder',finish:'grit',scale:.70},
 {family:'shaft',receiver:'hard',shape:'snap',mark:'streak',chips:'alloy',cloud:'chalk',finish:'slag',scale:1.04},
 {family:'shaft',receiver:'wet',shape:'snap',mark:'wake',chips:'spray',cloud:'spray',finish:'spray',scale:.82},
 {family:'shaft',receiver:'earth',shape:'snap',mark:'scuff',chips:'grit',cloud:'powder',finish:'grit',scale:.94},
];
describe('twelve remaining exact conventional actor source receipts',()=>{
 it('exact 12 native positive-contact actor IDs, 24 atlas names, disjoint primary and secondary authored contours',()=>{
  expect(ids).toHaveLength(12);expect(Object.keys(CONVENTIONAL_CONTACT_FAMILIES_B)).toEqual(ids);
  expect(new Set([...Object.values(CONVENTIONAL_CONTACT_SIGNATURES),...Object.values(CONVENTIONAL_CONTACT_SIGNATURES_B)].flat()).size).toBe(84);
  for(const id of ids){expect(Object.hasOwn(CONVENTIONAL_CONTACT_PROFILES,id)).toBe(false);const def=registry.unitsById.get(id)??registry.mercenariesById.get(id);expect(def,id).toBeDefined();expect(def!.attack).toBeGreaterThan(0);expect(isConventionalContactB(id)).toBe(true);}
  expect(isConventionalContactB('merc_venom_hitman')).toBe(false);expect(isConventionalContactB('civilian')).toBe(false);expect(isConventionalContactB('constructor')).toBe(false);
  expect(new Set(ids.map(id=>JSON.stringify(CONVENTIONAL_CONTACT_PROFILES_B[id].primary))).size).toBe(12);
  expect(new Set(ids.map(id=>JSON.stringify([CONVENTIONAL_CONTACT_PROFILES_B[id].secondary,CONVENTIONAL_CONTACT_PROFILES_B[id].cloud,CONVENTIONAL_CONTACT_PROFILES_B[id].finish]))).size).toBe(12);
 });
 it.each([true,false])('actual particle pool bounded and material-correct; standalone stealth secondary only low=%s',low=>{
  const pool=new ParticlePool(128),ribbon=vi.spyOn(pool,'ribbon'),scatter=vi.spyOn(pool,'scatter');
  try{for(const r of surfaces){const traces:string[]=[];for(const id of ids){
   paintConventionalContactB(pool,low,id,r,5,1.2,6,1,0,.7,'survives',42);
   if(id==='stealth_bomber'){
    expect(ribbon.mock.calls).toHaveLength(low?0:1);expect(scatter.mock.calls).toHaveLength(low?1:2);expect(pool.liveCount()).toBeLessThanOrEqual(low?1:3);
    expect(scatter.mock.calls.map(c=>c[0])).toEqual(low?[r.finish]:[r.chips,r.finish]);
   }else{
    expect(ribbon.mock.calls).toHaveLength(low?1:3);expect(scatter.mock.calls).toHaveLength(3);expect(pool.liveCount()).toBeLessThanOrEqual(low?4:8);
    expect(scatter.mock.calls.map(c=>c[0])).toEqual([r.chips,r.cloud,r.finish]);
   }
   expect(ribbon.mock.calls.every(c=>[c[1],c[2],c[3],c[4],c[5],c[6],c[7]].every(Number.isFinite))).toBe(true);
   expect(ribbon.mock.calls.every(c=>Math.hypot(c[1]-5,c[3]-6)<.5&&Math.hypot(c[4]-5,c[6]-6)<.5)).toBe(true);
   expect(scatter.mock.calls.every(c=>Math.hypot(c[1]-5,c[3]-6)<.5)).toBe(true);
   expect(scatter.mock.calls.map(c=>String(c[0]))).not.toContain('blood');
   if(r.receiver==='wet')expect(ribbon.mock.calls.every(c=>c[0]==='wake'&&c[2]>.9&&c[5]>.9)).toBe(true);
   if(r.receiver==='soft')expect(ribbon.mock.calls.every(c=>c[0]==='scree')).toBe(true);
   traces.push(JSON.stringify({r:ribbon.mock.calls,s:scatter.mock.calls}));ribbon.mockClear();scatter.mockClear();pool.step(3);
  }expect(new Set(traces).size).toBe(12);}
  for(const id of ids){paintConventionalContactB(pool,low,id,surfaces[1]!,5,1,6,1,0,1,'removed',42);expect(pool.liveCount()).toBeLessThanOrEqual(id==='stealth_bomber'?(low?1:3):(low?4:8));pool.step(3);}
  ribbon.mockClear();scatter.mockClear();paintConventionalContactB(pool,low,ids[0]!,surfaces[1]!,5,1,6,1,0,0,'survives',42);expect(ribbon).not.toHaveBeenCalled();expect(scatter).not.toHaveBeenCalled();
  paintConventionalContactB(pool,low,ids[0]!,surfaces[1]!,NaN,1,6,1,0,.5,'survives',42);expect(ribbon).not.toHaveBeenCalled();expect(scatter).not.toHaveBeenCalled();
  }finally{ribbon.mockRestore();scatter.mockRestore();pool.dispose();}
 });
});
