import {describe,it,expect} from 'vitest';
import {NodeIO} from '@gltf-transform/core';
import * as THREE from 'three';
import {readFileSync} from 'node:fs';
import {ADDITIONAL_BAKED_DEATH_PROFILES,ADDITIONAL_RAM_DEATH_PROFILE,additionalBakedDeathProfile} from './additionalDeathBakeProfiles';
import {cartAssembly} from './ramCart';
import {ADDITIONAL_DEATH_PROFILES} from '../../deathAdditionalProfiles';
import {ADDITIONAL_DEATH_PROFILES_B} from '../../deathAdditionalProfilesB';
import {ADDITIONAL_DEATH_PROFILES_C} from '../../deathAdditionalProfilesC';
import {ADDITIONAL_DEATH_PROFILES_D} from '../../deathAdditionalProfilesD';
import {ADDITIONAL_DEATH_PROFILES_E} from '../../deathAdditionalProfilesE';
import {signatureDeathClip} from "./signatureDeathClip";
import {DEATH_SIGNATURES,deathSignature} from '../../deathSignatures';
const entries=Object.entries(ADDITIONAL_BAKED_DEATH_PROFILES);
const ordered=([a,b]:readonly [number,number])=>Number.isFinite(a)&&Number.isFinite(b)&&a>=0&&b<=1&&b>a;
describe('remaining Primal native model directions and total nonmachine roster coverage',()=>{
 it.each(entries)('actual %s authored GLB death clip has every referenced quaternion track',async(id,p)=>{
  const root=(await new NodeIO().read('public/assets/age1/units/'+p.asset+'.glb')).getRoot();
  const animation=root.listAnimations().find(x=>x.getName()==='death');expect(animation,id).toBeDefined();
  const channels=animation!.listChannels().filter(c=>c.getTargetPath()==='rotation');
  const names=new Set(channels.map(c=>c.getTargetNode()!.getName()));
  expect(new Set(p.bones.map(b=>b.bone)).size).toBe(p.bones.length);
  expect(p.duration).toBeGreaterThan(1);expect(p.duration).toBeLessThan(2);expect(Math.abs(p.turn)).toBeLessThan(.25);
  for(const b of p.bones){expect(names.has(b.bone),`${id} ${b.bone}`).toBe(true);expect(ordered(b.window)).toBe(true);expect(Math.max(...b.euler.map(Math.abs))).toBeLessThan(.5);}
  const tracks=channels.map(c=>new THREE.QuaternionKeyframeTrack(c.getTargetNode()!.getName()+".quaternion",c.getSampler()!.getInput()!.getArray()!,c.getSampler()!.getOutput()!.getArray()!));
  const clip=new THREE.AnimationClip("death",-1,tracks),prior=tracks.map(t=>Array.from(t.values)),next=signatureDeathClip(clip,id)!;
  expect(next.duration).toBe(clip.duration);expect(clip.tracks.map(t=>Array.from(t.values))).toEqual(prior);
  for(const b of p.bones){const j=tracks.findIndex(t=>t.name===b.bone+".quaternion");expect(Array.from(next.tracks[j]!.values)).not.toEqual(prior[j]);expect(Array.from(next.tracks[j]!.values.slice(0,4))).toEqual(prior[j]!.slice(0,4));}
  expect(deathSignature(id)?.duration).toBe(p.duration);
 });
 it('real rigid Primal cart has every named scalar animation channel',()=>{
  const texture=new THREE.Texture(),{root,clips}=cartAssembly(texture);const death=clips.find(c=>c.name==='death')!;
  const tracks=new Set(death.tracks.map(t=>t.name));
  for(const c of ADDITIONAL_RAM_DEATH_PROFILE.channels){expect(tracks.has(c.track),c.track).toBe(true);expect(ordered(c.window)).toBe(true);expect(Math.abs(c.offset)).toBeLessThan(.10);}
  const prior=death.tracks.map(t=>Array.from(t.values)),next=signatureDeathClip(death,ADDITIONAL_RAM_DEATH_PROFILE.id)!;
  for(const c of ADDITIONAL_RAM_DEATH_PROFILE.channels){const i=death.tracks.findIndex(t=>t.name===c.track),v=next.tracks[i]!.values;expect(Array.from(v)).not.toEqual(prior[i]);expect(v[0]).toBe(prior[i]![0]);expect(v.at(-1)).toBe(prior[i]!.at(-1));}
  expect(death.tracks.map(t=>Array.from(t.values))).toEqual(prior);
  root.traverse(obj=>{if(obj instanceof THREE.Mesh){obj.geometry.dispose();obj.material.dispose();}});texture.dispose();
 });
 it('covers exactly the 117 nonmachine catalogue IDs once, no duplicate numeric codes or disguised female extra actor',()=>{
  const machine=new Set('weather_controller sensor_drone merc_bionanite_saboteur hero_a13 exo_breacher exo_trooper psi_splicer merc_phantom_saboteur merc_rogue_exo nano_medic aa_mech combat_walker siege_walker laser_aa_walker auto_harvester_ship hover_carrier fast_hover_skimmer railgun_cruiser railgun_tank hero_a14 pulse_vanguard swarm_titan synth_construct plasma_suppressor drone_sub plasma_artillery hero_a15 recon_satellite singularity_harbinger singularity_harmonizer singularity_vanguard drone_carrier orbital_gunship grav_skimmer orbital_bomber orbital_corvette hero_a16 merc_singularity_saboteur merc_void_corsair merc_void_saboteur bio_restorer stellar_siege_titan orbital_pd_skimmer plasma_sea_fortress relativistic_cannon hover_dreadnought void_interceptor hero_a17 singularity_avatar singularity_colossus hero_a18'.split(' '));
  expect(machine.size).toBe(51);
  const actual=[...JSON.parse(readFileSync('data/units.json','utf8')),...JSON.parse(readFileSync('data/mercenaries.json','utf8'))].map((x:{id:string})=>x.id);
  expect(new Set(actual).size).toBe(168);
  const ids=[...Object.keys(DEATH_SIGNATURES),...Object.keys(ADDITIONAL_DEATH_PROFILES),...Object.keys(ADDITIONAL_DEATH_PROFILES_B),...Object.keys(ADDITIONAL_DEATH_PROFILES_C),...Object.keys(ADDITIONAL_DEATH_PROFILES_D),...Object.keys(ADDITIONAL_DEATH_PROFILES_E),...entries.map(([id])=>id).filter(id=>id!=='civilian_f'),ADDITIONAL_RAM_DEATH_PROFILE.id];
  expect(ids.every(id=>deathSignature(id)!==undefined)).toBe(true);
  expect(ids).toHaveLength(117);expect(new Set(ids).size).toBe(117);expect(ids.sort()).toEqual(actual.filter(id=>!machine.has(id)).sort());
  const codes=[...Object.values(ADDITIONAL_DEATH_PROFILES),...Object.values(ADDITIONAL_DEATH_PROFILES_B),...Object.values(ADDITIONAL_DEATH_PROFILES_C),...Object.values(ADDITIONAL_DEATH_PROFILES_D),...Object.values(ADDITIONAL_DEATH_PROFILES_E)].map(p=>p.code);
  expect(codes).toEqual(Array.from({length:108},(_,i)=>i+3));expect(additionalBakedDeathProfile('constructor')).toBeUndefined();expect(additionalBakedDeathProfile('singularity_avatar')).toBeUndefined();
 });
});
