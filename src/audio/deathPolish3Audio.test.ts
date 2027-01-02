import {describe,it,expect,vi} from 'vitest';import {statSync} from 'node:fs';import {createHash} from 'node:crypto';
import {UNIT_DEATH_ART,UNIT_DEATH_ART_V2,UNIT_DEATH_POLISH_ART,UNIT_DEATH_POLISH2_ART,UNIT_DEATH_POLISH3_ART,UNIT_DEATH_POLISH4_ART,UNIT_DEATH_POLISH5_ART,UNIT_DEATH_POLISH6_ART,unitDeathArt} from './unitDeathProfiles';import {DEATH_POLISH3_SLICES,DEATH_POLISH3_BANK_NAME,DEATH_POLISH3_BANK_META} from './deathPolish3BankIndex';import {SONIC_BANK_SLICES} from './unitSonicBankIndex';import {SonicBank,sonicBankSliceKey} from './unitSonicBanks';import {recipeForCue,renderSonicClip,type SonicRecipe} from './unitSonicAudio';import {unitArt} from '../render/combatArt';
const ids=Object.keys(UNIT_DEATH_POLISH3_ART);const hash=(x:Float32Array)=>createHash('sha256').update(Buffer.from(x.buffer,x.byteOffset,x.byteLength)).digest('hex');
describe('third ten original loss-quality refinements, immutable existing banks',()=>{
 it('updates exactly the ten chosen identities and leaves other original rows unchanged except the separate new pack',()=>{
  expect(ids.sort()).toEqual(['landship_tank', 'singularity_vanguard', 'matchlock_gunner', 'assault_marine', 'synth_construct', 'war_galleon', 'bastion_knight', 'obs_balloon', 'stellar_siege_titan', 'recon_gun_truck'].sort());
  expect(Object.keys(UNIT_DEATH_ART)).toHaveLength(168);expect(Object.keys(UNIT_DEATH_ART_V2)).toHaveLength(168);expect(Object.keys(DEATH_POLISH3_SLICES)).toHaveLength(10);
  for(const id of Object.keys(UNIT_DEATH_ART)){const old=unitDeathArt(id,'v2')!,latest=unitDeathArt(id)!;if(ids.includes(id)){expect(latest).not.toEqual(old);expect(latest[0]).toBe(old[0]);}else if(!Object.hasOwn(UNIT_DEATH_POLISH_ART,id)&&!Object.hasOwn(UNIT_DEATH_POLISH2_ART,id)&&!Object.hasOwn(UNIT_DEATH_POLISH4_ART,id)&&!Object.hasOwn(UNIT_DEATH_POLISH5_ART,id)&&!Object.hasOwn(UNIT_DEATH_POLISH6_ART,id))expect(latest).toEqual(old);}
 });
 it('selects tiny new authored bank only for the chosen exact confirmed death identities; other v2 and contact/release slices stay the same',()=>{
  const bank=new SonicBank() as unknown as {entry:(r:SonicRecipe)=>readonly [string,number,number]};
  for(const id of Object.keys(UNIT_DEATH_ART)){const r=recipeForCue({unitId:id,group:'fall',confirmedLoss:true,surface:unitArt(id).surface},0)!;if(ids.includes(id)){expect(bank.entry(r)).toEqual(DEATH_POLISH3_SLICES[id+'|death-polish']);expect(sonicBankSliceKey(r)).toBe(id+'|death-polish');expect(bank.entry({...r,deathVersion:'v2'})).toEqual(SONIC_BANK_SLICES[id+'|death']);}else if(!Object.hasOwn(UNIT_DEATH_POLISH_ART,id)&&!Object.hasOwn(UNIT_DEATH_POLISH2_ART,id)&&!Object.hasOwn(UNIT_DEATH_POLISH4_ART,id)&&!Object.hasOwn(UNIT_DEATH_POLISH5_ART,id)&&!Object.hasOwn(UNIT_DEATH_POLISH6_ART,id))expect(bank.entry(r)).toEqual(SONIC_BANK_SLICES[id+'|death']);}
  expect(statSync('public/assets/age1/audio/hearth/unit-sonic-death-polish-v3.mp3').size).toBeLessThan(80*1024);expect(DEATH_POLISH3_BANK_META[0]*22050*4).toBeLessThan(800000);
  for(const id of ids){const cue=recipeForCue({unitId:'clubman',sourceUnitId:id,group:'hit',surface:'guard'},0)!;expect(bank.entry({...cue,sourceVersion:'v2'})).toEqual(SONIC_BANK_SLICES[id+'|contact']);}
 });
 it('new bank is requested only when a revised actor is actually visible; same original age packs and common path',()=>{
  const bank=new SonicBank() as any;bank.request=vi.fn();bank.prepare({} as AudioContext,['clubman','shortbowman']);expect(bank.request.mock.calls.some((c:unknown[])=>c[1]===DEATH_POLISH3_BANK_NAME)).toBe(false);bank.request.mockClear();bank.prepare({} as AudioContext,['landship_tank','clubman','landship_tank']);expect(bank.request.mock.calls.filter((c:unknown[])=>c[1]===DEATH_POLISH3_BANK_NAME)).toHaveLength(1);
 });
 it('old v2 recipe remains distinct/reproducible, updated original waveforms finite and exact duration',()=>{
  for(const id of ids){const r=recipeForCue({unitId:id,group:'fall',confirmedLoss:true,surface:unitArt(id).surface},0)!;const old=renderSonicClip({...r,deathVersion:'v2'}),next=renderSonicClip(r);expect(hash(old)).not.toBe(hash(next));expect(old.length/22050).toBeCloseTo(unitDeathArt(id,'v2')![5],4);expect(next.length/22050).toBeCloseTo(unitDeathArt(id)![5],4);expect(next.every(x=>Number.isFinite(x)&&Math.abs(x)<.9)).toBe(true);expect(next.some(x=>Math.abs(x)>.08)).toBe(true);}
 });
});
