import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {NodeIO} from '@gltf-transform/core';
import {deathSignature,corpseVisible,deathMarchState} from './deathSignatures';
import {signatureDeathClip} from './age1/units/signatureDeathClip';
import {MARCH_VERTEX} from './eraUnits/motion';
import {MarchPoses} from './marchPoses';
import {marchRig} from './marchRig';
import type {SnapshotEntity} from './types';
import {SCALE} from '../sim/math/fixed';
import {EntityFlag} from '../sim/worldState';
const ids=['clubman','trail_scout','bastion_swordsman','copper_war_cart'];
describe('native-confirmed role-specific death presentation',()=>{
 it('assigns unique profile only to authored IDs, preserves original rig encoding',()=>{
  expect(ids.map(id=>deathSignature(id)?.duration)).toHaveLength(4);
  expect(new Set(ids.map(id=>deathSignature(id)?.duration)).size).toBe(4);
  expect(deathSignature('avatar')).toBeUndefined();expect(deathSignature('constructor')).toBeUndefined();
  for(let kind=0;kind<7;kind++)for(const p of [0,.5,1]){
   expect(deathMarchState(kind,p,0)).toEqual(-1-2*kind-p);
   for(const code of [1,2]){const value=-1-deathMarchState(kind,p,code);expect(Math.floor(value/16)).toBe(code);expect(value%16).toBe(2*kind+p);}
  }
  expect(MARCH_VERTEX).toContain('deathCode==1. && kind==0.');expect(MARCH_VERTEX).toContain('deathCode==2. && kind==3.');
 });
 it('tests strict explicit tile visibility, not inferred hidden positioning',()=>{
  const fog=Uint8Array.from([0,1,2,2]);expect(corpseVisible(fog,2,0,0)).toBe(false);expect(corpseVisible(fog,2,1,0)).toBe(false);expect(corpseVisible(fog,2,0,1)).toBe(true);expect(corpseVisible(undefined,2,0,1)).toBe(false);expect(corpseVisible(fog,2,-1,1)).toBe(false);
 });
 it('retains the confirmed painted body only briefly and purges the new profile on fog loss',()=>{
 const poses=new MarchPoses(),rig=marchRig('bastion_swordsman'),actor:SnapshotEntity={slot:7,typeIndex:3,owner:0,flags:EntityFlag.Alive,hp:3,hpMax:70,posX:SCALE,posY:SCALE,facing:0};
 const attr=new THREE.BufferAttribute(new Float32Array(4),4);poses.begin(4);poses.observe(actor,rig);poses.write(actor,4,attr,0,'legacy',false,0,rig);
 poses.begin(5);poses.fall(actor,5,4,deathSignature('bastion_swordsman'));expect(poses.fallen[0]?.signature).toBe(1);expect(poses.fallen[0]?.duration).toBe(33);
 poses.cullSignatureFalls(Uint8Array.from([0,0,0,2]),2);expect(poses.fallen).toHaveLength(1);poses.cullSignatureFalls(Uint8Array.from([2,2,2,1]),2);expect(poses.fallen).toHaveLength(0);
 });
 it.each([['clubman','hearth_clubman'],['trail_scout','hearth_scout']])('builds genuine actual %s role clip without mutating original',async(id,asset)=>{
  const gltf=(await new NodeIO().read('public/assets/age1/units/'+asset+'.glb')).getRoot();
  const animation=gltf.listAnimations().find(x=>x.getName()==='death')!;
  const tracks=animation.listChannels().filter(c=>c.getTargetPath()==='rotation').map(c=>new THREE.QuaternionKeyframeTrack(c.getTargetNode()!.getName()+'.quaternion',c.getSampler()!.getInput()!.getArray()!,c.getSampler()!.getOutput()!.getArray()!));
  const source=new THREE.AnimationClip('death',-1,tracks);
  const old=tracks.map(t=>Array.from(t.values));const signature=signatureDeathClip(source,id)!;
  expect(signature.duration).toBe(source.duration);expect(source.tracks.map(t=>Array.from(t.values))).toEqual(old);
  expect(signatureDeathClip(source,'unknown_role')).toBeUndefined();
  for(const name of ['Hips','Head','ThighL','UpperArmR']){
   const idx=tracks.findIndex(t=>t.name===name+'.quaternion');const orig=old[idx]!;const changed=signature.tracks[idx]!.values;
   expect(Array.from(changed.slice(0,4))).toEqual(orig.slice(0,4));
   expect(Array.from(changed)).not.toEqual(orig);
   for(let i=0;i<changed.length;i+=4)expect(Math.hypot(...changed.slice(i,i+4))).toBeCloseTo(1,4);
  }
 });
});
