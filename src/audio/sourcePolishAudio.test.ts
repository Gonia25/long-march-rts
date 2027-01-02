import {SOURCE_POLISH7_ART} from "./sourcePolish7Art";
import {SOURCE_POLISH6_ART} from "./sourcePolish6Art";
import {SOURCE_POLISH5_ART} from "./sourcePolish5Art";
import {SOURCE_POLISH4_ART} from "./sourcePolish4Art";
import {SOURCE_POLISH3_ART} from "./sourcePolish3Art";
import {SOURCE_POLISH2_ART} from "./sourcePolish2Art";
import {describe,it,expect,vi} from 'vitest';import {statSync} from 'node:fs';import {createHash} from 'node:crypto';
import {SOURCE_POLISH_ART,sourcePolishEnabled} from './sourcePolishArt';import {SOURCE_POLISH_SLICES,SOURCE_POLISH_BANK_NAME,SOURCE_POLISH_BANK_META} from './sourcePolishBankIndex';import {SONIC_BANK_SLICES} from './unitSonicBankIndex';import {SonicBank,sonicBankSliceKey} from './unitSonicBanks';import {recipeForCue,renderSonicClip,type SonicRecipe} from './unitSonicAudio';import {UNIT_SONIC_PROFILES,unitSonicProfile} from './unitSonicProfiles';import {confirmedProfile,unitArt,type Surface} from '../render/combatArt';
const ids=Object.keys(SOURCE_POLISH_ART);const sha=(x:Float32Array)=>createHash('sha256').update(Buffer.from(x.buffer,x.byteOffset,x.byteLength)).digest('hex');
describe('ten original source-only release and contact refinements',()=>{
 it('only exact ten visible source identities get 20 new clips; source-less receiver and all other stages unchanged',()=>{
  expect(ids).toHaveLength(10);expect(Object.keys(SOURCE_POLISH_SLICES)).toHaveLength(20);const bank=new SonicBank() as any;
  for(const id of Object.keys(UNIT_SONIC_PROFILES)){const release=recipeForCue({unitId:id,group:'impact'},0);const contact=recipeForCue({unitId:'clubman',sourceUnitId:id,group:'hit',surface:'guard'},0)!;const unknown=recipeForCue({unitId:id,group:'hit',surface:'guard'},0)!;for(const r of [release,contact])if(r){expect(sourcePolishEnabled(r)).toBe(ids.includes(id));if(ids.includes(id)){expect(sonicBankSliceKey(r)).toBe(id+'|'+r.stage+'-polish');expect(bank.entry(r)).toEqual(SOURCE_POLISH_SLICES[id+'|'+r.stage+'-polish']);expect(bank.entry({...r,sourceVersion:'v2'})).toEqual(SONIC_BANK_SLICES[id+'|'+r.stage]);}else if(!SOURCE_POLISH2_ART[id]&&!SOURCE_POLISH3_ART[id]&&!SOURCE_POLISH4_ART[id]&&!SOURCE_POLISH5_ART[id]&&!SOURCE_POLISH6_ART[id]&&!SOURCE_POLISH7_ART[id])expect(bank.entry(r)).toEqual(SONIC_BANK_SLICES[id+'|'+r.stage]);}expect(sourcePolishEnabled(unknown)).toBe(false);expect(bank.entry(unknown)).toEqual(SONIC_BANK_SLICES[id+'|contact']);const death=recipeForCue({unitId:id,group:'fall',confirmedLoss:true,surface:unitArt(id).surface},0)!;expect(sourcePolishEnabled(death)).toBe(false);}
  expect(statSync('public/assets/age1/audio/hearth/unit-sonic-source-polish-v1.mp3').size).toBeLessThan(110*1024);expect(SOURCE_POLISH_BANK_META[0]*22050*4).toBeLessThan(1200000);
 });
 it('lazy pack only requests for actual visible target IDs; old exact release fallback while new loads',()=>{
  const bank=new SonicBank() as any;bank.request=vi.fn();bank.prepare({} as AudioContext,['clubman','shortbowman']);expect(bank.request.mock.calls.some((c:unknown[])=>c[1]===SOURCE_POLISH_BANK_NAME)).toBe(false);bank.request.mockClear();bank.prepare({} as AudioContext,['hero_a11','hero_a11']);expect(bank.request.mock.calls.filter((c:unknown[])=>c[1]===SOURCE_POLISH_BANK_NAME)).toHaveLength(1);
  const r=recipeForCue({unitId:'ironclad',group:'impact'},0)!;const original=SONIC_BANK_SLICES['ironclad|release']!;const b={buffer:{duration:20},padding:0,bytes:100};bank.loaded.set(original[0],b);expect(bank.has(r)).toBe(true);expect(bank.slice({} as AudioContext,r)?.slice).toEqual(original.slice(1));bank.loaded.set(SOURCE_POLISH_BANK_NAME,b);expect(bank.slice({} as AudioContext,r)?.slice).toEqual(SOURCE_POLISH_SLICES['ironclad|release-polish']!.slice(1));
 });
 it('same one continuous clip duration, distinct source timbre, finite constrained level, contextual source keeps true receiving surface',()=>{
  for(const id of ids){const profile=unitSonicProfile(id)!;for(const stage of ['release','contact'] as const){const r:SonicRecipe={id,profile,stage,sourceVersion:'polish1',variant:0,surface:unitArt(id).surface,...(stage==='release'?{contact:confirmedProfile(id)}:{})};const orig=renderSonicClip({...r,sourceVersion:'v2'}),next=renderSonicClip(r);expect(next.length).toBe(orig.length);expect(sha(next)).not.toBe(sha(orig));expect(next.every(x=>Number.isFinite(x)&&Math.abs(x)<.90)).toBe(true);expect(next.some(x=>Math.abs(x)>.05)).toBe(true);}
   for(const surface of ['guard','stone','machine'] as Surface[]){const r=recipeForCue({unitId:'clubman',sourceUnitId:id,group:'hit',surface,contact:confirmedProfile(id)},0)!;const old=renderSonicClip({...r,sourceVersion:'v2'}),newer=renderSonicClip(r);expect(r.surface).toBe(surface);expect(sha(old)).not.toBe(sha(newer));expect(old.length).toBe(newer.length);const rms=(x:Float32Array)=>Math.sqrt(x.reduce((a,b)=>a+b*b,0)/x.length);expect(20*Math.log10(rms(newer)/rms(old))).toBeLessThan(2.0);}
  }
 });
});
