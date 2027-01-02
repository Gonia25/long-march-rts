import {describe,it,expect,vi,afterEach} from 'vitest';
import type {AudioCue} from './observer';
import type {HearthMix} from './mix';
import {UnitSfx,SonicWindowBudget,recipeForCue,renderSonicClip,sourceCanonicalColor,ownsConfirmedContact,type SonicRecipe} from './unitSonicAudio';
import {sonicBankSliceKey} from './unitSonicBanks';
import {SONIC_BANK_SLICES} from './unitSonicBankIndex';
import {SOURCE_POLISH2_SLICES} from './sourcePolish2BankIndex';
import {CombatFoley} from './combat';
import {PeriodFoley} from './periodFoley';
import {unitSonicProfile} from './unitSonicProfiles';
const hit:AudioCue={group:'hit',unitId:'clubman',sourceUnitId:'shortbowman',soundSourceSlot:7,soundSourceOwner:1,soundRecipientType:0,displayRecipientOwner:0,slot:2,surface:'cloth',contact:'arrow',at:{x:4,y:6}};
const post=vi.fn();let worker:any;
function browser(){vi.stubGlobal('window',{});vi.stubGlobal('document',{});vi.stubGlobal('fetch',vi.fn(async()=>({ok:false})));vi.stubGlobal('Worker',class{onmessage:any;onerror:any;constructor(){worker=this;}postMessage(x:any){post(x);}terminate(){}});}
function studio(){const ctx={currentTime:1,state:'running',createBuffer:(_c:number,n:number,sr:number)=>{const a=new Float32Array(n);return{duration:n/sr,getChannelData:()=>a};}};const playBuffer=vi.fn((_buffer:unknown,_bus:unknown,_params:unknown)=>({source:{},gain:{}})),start=vi.fn();return{ctx,playBuffer,start,mix:{ctx,playBuffer,start} as unknown as HearthMix};}
function workerFinish(){const {key,recipe}=post.mock.calls.at(-1)![0] as {key:string,recipe:SonicRecipe};worker.onmessage({data:{key,samples:renderSonicClip(recipe)}});return recipe;}
afterEach(()=>{vi.unstubAllGlobals();post.mockClear();});
describe('attested attacking source owns every audible contact identity',()=>{
 it('routes both unit and structure to exact source canonical, not receiver/material generic; unknown source and terminal loss stay appropriate',()=>{
  const r=recipeForCue(hit,0)!;expect(r).toMatchObject({id:'shortbowman',sourceId:'shortbowman',stage:'contact',surface:'cloth',contact:'arrow',profile:unitSonicProfile('shortbowman')});
  expect(sonicBankSliceKey(r)).toBe('shortbowman|contact-polish');expect(sonicBankSliceKey({...r,sourceVersion:'v2'})).toBe('shortbowman|contact');expect(SOURCE_POLISH2_SLICES[sonicBankSliceKey(r)]).not.toEqual(SONIC_BANK_SLICES['clubman|contact']);
  const {unitId,...rest}=hit;const structure:AudioCue={...rest,structure:true,surface:'stone'};const rs=recipeForCue(structure,0)!;expect(rs.id).toBe('shortbowman');expect(sonicBankSliceKey(rs)).toBe('shortbowman|contact-polish');
  const unknown={...hit,sourceUnitId:undefined};expect(recipeForCue(unknown,0)?.id).toBe('clubman');expect(sonicBankSliceKey(recipeForCue(unknown,0)!)).toBe('clubman|contact');expect(ownsConfirmedContact(unknown)).toBe(false);
  expect(recipeForCue({...hit,group:'fall',confirmedLoss:true},0)?.id).toBe('clubman');expect(recipeForCue({...hit,group:'fall',confirmedLoss:true},0)?.stage).toBe('death');
 });
 it('first canonical source clip is single and receiving material changes color; exact contextual worker uses actual full surface',()=>{
  browser();const s=studio(),u=new UnitSfx(),b=new SonicWindowBudget();const bank=(u as any).bank;bank.has=()=>true;bank.prepareRecipe=()=>{};const take=vi.fn((_ctx:any,r:SonicRecipe)=>({buffer:{} as AudioBuffer,slice:[(SOURCE_POLISH2_SLICES[sonicBankSliceKey(r)]??SONIC_BANK_SLICES[sonicBankSliceKey(r)])![1],(SOURCE_POLISH2_SLICES[sonicBankSliceKey(r)]??SONIC_BANK_SLICES[sonicBankSliceKey(r)])![2]],padding:0,sourceCanonicalContact:true}));bank.slice=take;
  expect(u.play(s.mix,[hit],undefined,b)).toBe('unit:shortbowman:contact');expect(s.playBuffer).toHaveBeenCalledOnce();expect(take.mock.calls[0]?.[1]).toMatchObject({id:'shortbowman',surface:'cloth'});const first=s.playBuffer.mock.calls[0]?.[2] as any;expect(first.cutoff).toBe(2700);
  const completed=workerFinish();expect(completed).toMatchObject({id:'shortbowman',sourceId:'shortbowman',surface:'cloth',stage:'contact'});s.ctx.currentTime+=.3;expect(u.play(s.mix,[hit],undefined,b)).toBe('unit:shortbowman:contact');expect(s.playBuffer).toHaveBeenCalledTimes(2);
  expect(sourceCanonicalColor('stone',1).cutoff).toBeGreaterThan(sourceCanonicalColor('cloth',1).cutoff!);expect(sourceCanonicalColor('sub',1).cutoff).toBeLessThan(sourceCanonicalColor('armor',1).cutoff!);expect(sourceCanonicalColor('energy',.15).cutoff).toBeLessThan(2000);u.reset();
 });
 it('cold bank uses only source exact material worker, never generic known-source hit or late fog/reuse replay',()=>{
  browser();const s=studio(),heard=vi.fn(),u=new UnitSfx(heard),b=new SonicWindowBudget();expect(u.canSound(hit)).toBe(false);expect(ownsConfirmedContact(hit)).toBe(true);expect(u.play(s.mix,[hit],undefined,b)).toBeUndefined();expect(s.playBuffer).not.toHaveBeenCalled();new CombatFoley().play(s.mix,[hit],undefined,2,true,false,ownsConfirmedContact);new PeriodFoley().play(s.mix,[hit],undefined,ownsConfirmedContact,b);expect(s.start).not.toHaveBeenCalled();s.ctx.currentTime+=.03;const r=workerFinish();expect(r).toMatchObject({id:'shortbowman',sourceId:'shortbowman',surface:'cloth'});expect(s.playBuffer).toHaveBeenCalledOnce();expect(heard).toHaveBeenCalledExactlyOnceWith('unit:shortbowman:contact');u.reset();post.mockClear();
  const u2=new UnitSfx(),s2=studio(),b2=new SonicWindowBudget();u2.play(s2.mix,[hit],undefined,b2);u2.pruneColdContacts(()=>false);workerFinish();expect(s2.playBuffer).not.toHaveBeenCalled();u2.reset();
 });
 it('different sources sharing a receiver material can both compete under unchanged three-slot cap',()=>{
  const s=studio(),u=new UnitSfx(),b=new SonicWindowBudget();const cues=[hit,...['trebuchet','assault_marine','singularity_avatar','clubman'].map((sourceUnitId,i):AudioCue=>({...hit,sourceUnitId,slot:i+20}))];u.play(s.mix,cues,undefined,b);expect(s.playBuffer).toHaveBeenCalledTimes(3);expect(b.available(s.ctx.currentTime)).toBe(0);u.reset();
 });
});
