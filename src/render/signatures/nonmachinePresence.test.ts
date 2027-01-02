import {describe,expect,it} from 'vitest';
import {NONMACHINE_PRESENCE,PRESENCE_ATTRIBUTES,PRESENCE_DIVISOR,packPresence,decodePackedPresence,quantizedPresence,samplePresence,validPresence} from './nonmachinePresence';
import {marchRig} from '../marchRig';
import {hasEraUnit} from '../eraUnits/wardrobe';
import {motionSignature} from '../motionSignatures';
import {MARCH_VERTEX} from '../eraUnits/motion';
import {MAX_INSTANCES} from '../age1/units/instanceBuffers';
import * as THREE from 'three';
import {marchMaterial,marchDepthMaterial} from '../march';
const humans=Object.values(NONMACHINE_PRESENCE).filter(r=>r.body==='foot'||r.body==='horse');
const ids=humans.map(r=>r.id);
describe('exact authored native human/rider secondary presence',()=>{
 it('has 62 individually authored bounded distinct records and real supported rig/signature; no generic fallback',()=>{
  expect(ids).toHaveLength(62);const identities=new Set<string>(),profiles=new Set<string>();
  for(const id of ids){const r=NONMACHINE_PRESENCE[id]!;expect(r.id).toBe(id);expect(validPresence(r)).toBe(true);expect(hasEraUnit(id)).toBe(true);expect(motionSignature(id)).toBeDefined();expect(marchRig(id).kind).toBe(r.body==='foot'?0:1);identities.add(r.character);profiles.add(JSON.stringify([r.idle,r.gait,r.action]));}
  expect(identities.size).toBe(62);expect(profiles.size).toBe(62);
  for(const id of ['civilian','clubman','scout_hound','spiked_ram_cart','singularity_avatar','singularity_colossus'])expect(NONMACHINE_PRESENCE[id]).toBeUndefined();
 });
 it('has distinct native idle and travel body cues, bounded supported posture, exactly zero at release/impact/fall',()=>{
  const witnesses=new Set<string>();for(const r of humans){
   const idle=samplePresence(r,0,0,.7,0),walk=samplePresence(r,.48,-.56,.04,0),prep=samplePresence(r,0,0,0,-.5),settle=samplePresence(r,0,0,0,.31);witnesses.add(JSON.stringify([idle,walk,prep,settle]));
   expect(idle.some(v=>Math.abs(v)>.001)).toBe(true);expect(walk.some(v=>Math.abs(v)>.001)).toBe(true);expect(prep.some(v=>Math.abs(v)>.001)).toBe(true);expect(settle.some(v=>Math.abs(v)>.001)).toBe(true);
   for(const cue of [.62,.9,1])expect(samplePresence(r,.8,.2,.1,cue)).toEqual([0,0,0,0]);expect(samplePresence(r,.8,.2,.1,0,.01)).toEqual([0,0,0,0]);expect(samplePresence(r,.8,.2,.1,0,0,true)).toEqual([0,0,0,0]);
   for(let i=0;i<101;i++){const vals=samplePresence(r,Math.sin(i*.17),Math.cos(i*.17),Math.sin(i*.05),i*.02-1);expect(vals.every(v=>Number.isFinite(v)&&Math.abs(v)<=.4)).toBe(true);}
  }expect(witnesses.size).toBe(62);
 });
 it('contains one immutable static attribute tuple per archetype, both depth and main shader gate independently',()=>{
  expect(PRESENCE_DIVISOR).toBeGreaterThan(MAX_INSTANCES);expect(PRESENCE_ATTRIBUTES).toHaveLength(1);
  for(const r of Object.values(NONMACHINE_PRESENCE)){const packed=packPresence(r),decoded=decodePackedPresence(packed),a=new THREE.InstancedBufferAttribute(packed,4,false,PRESENCE_DIVISOR);expect(a.count).toBe(1);expect(a.array.byteLength).toBe(16);expect(a.meshPerAttribute).toBe(PRESENCE_DIVISOR);expect(a.usage).toBe(THREE.StaticDrawUsage);for(const field of ["idle","gait","action"] as const)for(let i=0;i<4;i++)expect(Math.abs(decoded[field][i]!-r[field][i]!)).toBeLessThanOrEqual(.001000001);}
  const hearth=new THREE.ShaderMaterial({uniforms:{uSunDir:{value:new THREE.Vector3()},uShadowLift:{value:0}}});const old=marchMaterial(hearth,false,true,true),next=marchMaterial(hearth,false,true,true,false,true);const oldDepth=marchDepthMaterial(old),nextDepth=marchDepthMaterial(next);
  expect(old.defines.MARCH_PRESENCE).toBeUndefined();expect(next.defines.MARCH_PRESENCE).toBe(1);expect(nextDepth.customProgramCacheKey()).not.toBe(oldDepth.customProgramCacheKey());expect(MARCH_VERTEX).toContain('if(!falling && (kind==0. || kind==1.) && hit==0.)');expect(MARCH_VERTEX).toContain('action<.62');
  old.dispose();next.dispose();oldDepth.dispose();nextDepth.dispose();hearth.dispose();
 });
 it('shares exact quantized immutable values between main/concealed/depth without a per-vertex packed attribute',()=>{
  const hearth=new THREE.ShaderMaterial({uniforms:{uSunDir:{value:new THREE.Vector3()},uShadowLift:{value:0}}});
  for(const r of Object.values(NONMACHINE_PRESENCE)){
   const q=quantizedPresence(r),values=q.map(v=>new THREE.Vector4(...v)) as unknown as readonly [THREE.Vector4,THREE.Vector4,THREE.Vector4];
   const m=marchMaterial(hearth,false,r.body==='foot',true,false,true,values),hidden=marchMaterial(hearth,true,false,true,false,true,values),depth=marchDepthMaterial(m);
   expect(m.defines.MARCH_PRESENCE_UNIFORM).toBe(1);expect(m.uniforms.uPresenceIdle!.value).toBe(values[0]);expect(hidden.uniforms.uPresenceAction!.value).toBe(values[2]);
   expect(depth.customProgramCacheKey()).toContain('uniform');
   const raw={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>\n#include <project_vertex>',fragmentShader:''};
   depth.onBeforeCompile(raw as Parameters<typeof depth.onBeforeCompile>[0],null as unknown as THREE.WebGLRenderer);
   expect((raw.uniforms as Record<string,{value:unknown}>).uPresenceGait!.value).toBe(values[1]);
   expect(raw.vertexShader).toContain('#define MARCH_PRESENCE_UNIFORM 1');
   expect(raw.vertexShader).toContain('uniform vec4 uPresenceIdle');
   const decoded=decodePackedPresence(packPresence(r));for(const [i,key] of ['idle','gait','action'].entries())for(let j=0;j<4;j++)expect(q[i]![j]).toBe(Math.fround(Math.round(decoded[key as keyof typeof decoded][j]!*500)*Math.fround(.002)));
   m.dispose();hidden.dispose();depth.dispose();
  }hearth.dispose();
 });
});
