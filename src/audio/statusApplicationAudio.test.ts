import {describe,it,expect,vi,afterEach} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from '../sim/data/registry';
import {catalogFromRegistry} from '../render/renderConfig';import {presentation} from '../sim/data/presentation';
import {SCALE} from '../sim/math/fixed';import {EntityFlag} from '../sim/worldState';
import type {RenderSnapshot,SnapshotEntity} from '../render/types';
import {cuesFromSnapshots,type AudioCue} from './observer';import {recipeForCue,renderSonicClip,UnitSfx,SonicWindowBudget,ownsConfirmedStatus,type SonicRecipe} from './unitSonicAudio';import type {HearthMix} from './mix';import {CombatFoley} from './combat';import {PeriodFoley} from './periodFoley';
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(n=>[n.slice(0,-5),JSON.parse(readFileSync('data/'+n,'utf8'))])) as DataBundleInput);
const view=catalogFromRegistry(registry),catalog={...view,resourceIdByIndex:view.resources.map(r=>r.id),eraProfiles:presentation(registry)};
function actor(id:string,slot:number,owner:number,patch:Partial<SnapshotEntity>={}):SnapshotEntity{return{slot,owner,typeIndex:view.unitIdByTypeIndex.indexOf(id),posX:4*SCALE,posY:6*SCALE,hp:100,hpMax:100,facing:0,flags:EntityFlag.Alive,orderType:0,animBits:0,cooldownTicks:0,...patch};}
const a=actor('merc_apothecary_hitman',7,0,{flags:EntityFlag.Alive|EntityFlag.Stealthed}),v=actor('merc_venom_hitman',8,0),b=actor('clubman',2,1);
const frame=(tick:number,...entities:SnapshotEntity[]):RenderSnapshot=>({tick,entities,buildings:[],resources:[],playerCivIndex:[0,1]});
const cue:AudioCue={group:'status',confirmedStatus:true,unitId:'merc_apothecary_hitman',sourceUnitId:'merc_apothecary_hitman',slot:2,soundSourceSlot:7,soundSourceOwner:0,displayRecipientOwner:1,soundRecipientType:b.typeIndex,at:{x:4,y:6}};
const post=vi.fn();let worker:any;function browser(){vi.stubGlobal('window',{});vi.stubGlobal('document',{});vi.stubGlobal('fetch',vi.fn(async()=>({ok:false})));vi.stubGlobal('Worker',class{onmessage:any;onerror:any;constructor(){worker=this;}postMessage(x:any){post(x);}terminate(){}});}
function studio(){const ctx={currentTime:1,state:'running',createBuffer:(_c:number,n:number,sr:number)=>{const a=new Float32Array(n);return{duration:n/sr,getChannelData:()=>a};}};const playBuffer=vi.fn((_buffer:unknown,_bus:unknown,_params:unknown)=>({source:{},gain:{}})),start=vi.fn();return{ctx,playBuffer,start,mix:{ctx,playBuffer,start} as unknown as HearthMix};}
function finishLast(){const {key,recipe}=post.mock.calls.at(-1)![0] as {key:string,recipe:SonicRecipe};worker.onmessage({data:{key,samples:renderSonicClip(recipe)}});return recipe;}
afterEach(()=>{vi.unstubAllGlobals();post.mockClear();});
describe('exact owner-visible native fictional status application audio',()=>{
 it('one confirmed native application, exact source and receiver, no HP hit/healing inference or duplicate motif',()=>{
  const old=frame(5,a,v,b),current={...frame(6,a,v,b),statusPairs:new Int32Array([7,2,7,2,8,2])};const cues=cuesFromSnapshots(old,current,catalog,0);
  const status=cues.filter(c=>c.group==='status');expect(status).toHaveLength(2);expect(status[0]).toMatchObject(cue);expect(status[1]?.unitId).toBe('merc_venom_hitman');expect(cues.some(c=>c.group==='hit'||c.group==='care'||c.group==='heal')).toBe(false);
  expect(cuesFromSnapshots(old,current,catalog,1).some(c=>c.group==='status')).toBe(false);
  expect(cuesFromSnapshots(old,{...current,tick:7},catalog,0).some(c=>c.group==='status')).toBe(false);
  expect(cuesFromSnapshots(frame(5,b),current,catalog,0).some(c=>c.group==='status')).toBe(false);
  expect(cuesFromSnapshots(old,{...frame(6,a,v,{...b,typeIndex:a.typeIndex}),statusPairs:current.statusPairs},catalog,0).some(c=>c.group==='status')).toBe(false);
  expect(cuesFromSnapshots(current,{...frame(7,a,v,{...b,hp:97}),statusPairs:new Int32Array()},catalog,0).some(c=>c.group==='status')).toBe(false);
  expect(cuesFromSnapshots(old,frame(6,a,v,b),catalog,0).some(c=>c.group==='status')).toBe(false);
 });
 it('two individually original source application sounds, distinct 3 variants each, no ordinary impact waveform',()=>{
  const rows=[];for(const id of ['merc_apothecary_hitman','merc_venom_hitman'])for(let variant=0;variant<3;variant++){const r=recipeForCue({...cue,unitId:id,sourceUnitId:id},variant)!;expect(r.stage).toBe('status');const x=renderSonicClip(r);expect(x.every(v=>Number.isFinite(v)&&Math.abs(v)<.8)).toBe(true);expect(x.some(v=>Math.abs(v)>.08)).toBe(true);rows.push(createHash('sha256').update(Buffer.from(x.buffer)).digest('hex'));}expect(new Set(rows).size).toBe(6);expect(recipeForCue({...cue,confirmedStatus:false},0)).toBeUndefined();expect(recipeForCue({...cue,unitId:'clubman',sourceUnitId:'clubman'},0)).toBeUndefined();
 });
 it('real native status cue plays one local original sound under the shared audio cap, no duplicate generic',()=>{
  const s=studio(),u=new UnitSfx(),budget=new SonicWindowBudget();expect(u.play(s.mix,[cue],undefined,budget)).toBe('unit:merc_apothecary_hitman:status');expect(s.playBuffer).toHaveBeenCalledOnce();new CombatFoley().play(s.mix,[cue],undefined,6,true,true,ownsConfirmedStatus);new PeriodFoley().play(s.mix,[cue],undefined,ownsConfirmedStatus,budget);expect(s.start).not.toHaveBeenCalled();u.play(s.mix,[cue],undefined,budget);expect(s.playBuffer).toHaveBeenCalledOnce();u.reset();
 });
 it('cold worker application remains exact, bounded, and canceled when recipient/source continuity disappears',()=>{
  browser();const s=studio(),u=new UnitSfx(),bgt=new SonicWindowBudget();expect(u.play(s.mix,[cue],undefined,bgt)).toBeUndefined();expect(s.playBuffer).not.toHaveBeenCalled();s.ctx.currentTime+=.02;expect(finishLast()).toMatchObject({id:'merc_apothecary_hitman',stage:'status'});expect(s.playBuffer).toHaveBeenCalledOnce();u.reset();post.mockClear();
  const s2=studio(),u2=new UnitSfx(),b2=new SonicWindowBudget();u2.play(s2.mix,[cue],undefined,b2);u2.pruneColdContacts(()=>false);finishLast();expect(s2.playBuffer).not.toHaveBeenCalled();u2.reset();
 });
});
