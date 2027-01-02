import {describe,it,expect,vi} from 'vitest';
import {ParticlePool} from './particles';
import type {InteractionRecipe} from './interactionArt';
import {CONVENTIONAL_CONTACT_PROFILES,CONVENTIONAL_CONTACT_SIGNATURES,CONVENTIONAL_CONTACT_FAMILIES,isConventionalContact,paintConventionalContact,type ConventionalContactId} from './conventionalContactArt';
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from '../../sim/data/registry';
import {readFileSync} from 'node:fs';
const ids=Object.keys(CONVENTIONAL_CONTACT_PROFILES) as ConventionalContactId[];
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync('data/'+name,'utf8'))])) as DataBundleInput);
const surfaces:InteractionRecipe[]=[
 {family:'shaft',receiver:'soft',shape:'snap',mark:'scree',chips:'fibre',cloud:'powder',finish:'grit',scale:.70},
 {family:'shaft',receiver:'hard',shape:'snap',mark:'streak',chips:'alloy',cloud:'chalk',finish:'slag',scale:1.04},
 {family:'shaft',receiver:'wet',shape:'snap',mark:'wake',chips:'spray',cloud:'spray',finish:'spray',scale:.82},
 {family:'shaft',receiver:'earth',shape:'snap',mark:'scuff',chips:'grit',cloud:'powder',finish:'grit',scale:.94},
];
describe('exact 30 conventional receiving-contact-only paired signature art',()=>{
 it('covers exactly 30 actual catalogue actors, 60 exclusive named motifs and disjoint independent shapes',()=>{
  expect(ids).toHaveLength(30);expect(new Set(Object.values(CONVENTIONAL_CONTACT_SIGNATURES).flat()).size).toBe(60);expect(Object.keys(CONVENTIONAL_CONTACT_FAMILIES)).toEqual(ids);
  expect(isConventionalContact('constructor')).toBe(false);expect(isConventionalContact('civilian')).toBe(false);expect(isConventionalContact('singularity_avatar')).toBe(false);
  expect(isConventionalContact('merc_venom_hitman')).toBe(false);expect(isConventionalContact('trebuchet')).toBe(false);
  for(const id of ids){const d=registry.unitsById.get(id)??registry.mercenariesById.get(id);expect(d,id).toBeDefined();expect(d!.attack).toBeGreaterThan(0);expect(isConventionalContact(id)).toBe(true);}
  expect(new Set(ids.map(id=>JSON.stringify(CONVENTIONAL_CONTACT_PROFILES[id].primary))).size).toBe(30);
  expect(new Set(ids.map(id=>JSON.stringify([CONVENTIONAL_CONTACT_PROFILES[id].secondary,CONVENTIONAL_CONTACT_PROFILES[id].cloud,CONVENTIONAL_CONTACT_PROFILES[id].finish]))).size).toBe(30);
 });
 it.each([true,false])('actual existing particle pool bounded and material-correct, local to one endpoint low=%s',low=>{
  const pool=new ParticlePool(128),ribbon=vi.spyOn(pool,'ribbon'),scatter=vi.spyOn(pool,'scatter');
  try{for(const r of surfaces){const traces:string[]=[];for(const id of ids){
   paintConventionalContact(pool,low,id,r,5,1.2,6,1,0,.7,'survives',42);
   expect(ribbon.mock.calls).toHaveLength(low?1:3);expect(scatter.mock.calls).toHaveLength(3);expect(pool.liveCount()).toBeLessThanOrEqual(low?4:8);
   expect(ribbon.mock.calls.every(c=>[c[1],c[2],c[3],c[4],c[5],c[6],c[7]].every(Number.isFinite))).toBe(true);
   expect(ribbon.mock.calls.every(c=>Math.hypot(c[1]-5,c[3]-6)<.5&&Math.hypot(c[4]-5,c[6]-6)<.5)).toBe(true);
   expect(scatter.mock.calls.map(c=>c[0])).toEqual([r.chips,r.cloud,r.finish]);expect(scatter.mock.calls.every(c=>Math.hypot(c[1]-5,c[3]-6)<.5)).toBe(true);
   expect(scatter.mock.calls.map(c=>String(c[0]))).not.toContain('blood');
   if(r.receiver==='wet')expect(ribbon.mock.calls.every(c=>c[0]==='wake'&&c[2]>.9&&c[5]>.9)).toBe(true);
   if(r.receiver==='soft')expect(ribbon.mock.calls.every(c=>c[0]==='scree')).toBe(true);
   traces.push(JSON.stringify({r:ribbon.mock.calls,s:scatter.mock.calls}));ribbon.mockClear();scatter.mockClear();pool.step(3);
  }expect(new Set(traces).size).toBe(30);}
  for(const id of ids){paintConventionalContact(pool,low,id,surfaces[1]!,5,1,6,1,0,1,'removed',42);expect(pool.liveCount()).toBeLessThanOrEqual(low?4:8);pool.step(3);}
  ribbon.mockClear();scatter.mockClear();paintConventionalContact(pool,low,ids[0]!,surfaces[1]!,5,1,6,1,0,0,'survives',42);expect(ribbon).not.toHaveBeenCalled();expect(scatter).not.toHaveBeenCalled();
  paintConventionalContact(pool,low,ids[0]!,surfaces[1]!,NaN,1,6,1,0,.5,'survives',42);expect(ribbon).not.toHaveBeenCalled();expect(scatter).not.toHaveBeenCalled();
  }finally{ribbon.mockRestore();scatter.mockRestore();pool.dispose();}
 });
});
