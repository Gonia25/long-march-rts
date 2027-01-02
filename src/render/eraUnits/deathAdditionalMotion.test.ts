import {MACHINE_DEATH_SURFACE_RECIPES} from "../deathMachineSurfaceRecipes";
import {MACHINE_DEATH_LIGHT_RECIPES} from "../deathMachineLightRecipes";
import {DEATH_GROUND_SETTLE} from "../deathGroundSettle";
import {marchMaterial,marchDepthMaterial} from "../march";
import * as THREE from "three";
import {describe,it,expect} from 'vitest';
import {deathSignature,deathMarchState,updateDeathLod} from '../deathSignatures';
import {ADDITIONAL_DEATH_MOTION,DEATH_PROGRAMS,DEATH_TABLE_WIDTH,DEATH_TABLE_HEIGHT,DEATH_TABLE_BYTES,packDeathTable,createDeathTable} from './deathAdditionalMotion';
import {MARCH_VERTEX,MARCH_HELPERS} from './motion';
import {marchRig} from '../marchRig';
describe('rendered extended confirmed loss program',()=>{
 it('packs exact native actor identifiers and rig into one small shared texture',()=>{
  const rows=Object.entries(DEATH_PROGRAMS),packed=packDeathTable();expect(rows).toHaveLength(159);
  expect(new Set(rows.map(([,p])=>p.code)).size).toBe(159);
  expect(new Set(rows.map(([,p])=>JSON.stringify([p.release,p.fold,p.settle,p.body,p.knee,p.local]))).size).toBe(159);
  expect(packed.byteLength).toBe(DEATH_TABLE_BYTES);
  const row=(code:number,col:number)=>Array.from(packed.slice(4*(code*DEATH_TABLE_WIDTH+col),4*(code*DEATH_TABLE_WIDTH+col)+4));
  for(const [id,p] of rows){expect(deathSignature(id)).toBe(p);expect(marchRig(id).kind).toBe(p.kind);
   expect(row(p.code,0)[0]).toBe(p.kind);for(let i=0;i<3;i++)expect(row(p.code,0)[i+1]).toBeCloseTo(p.body[i]!,5);
   expect(row(p.code,3)[3]).toBe(p.local.length);
   p.local.forEach((c,i)=>{expect(row(p.code,4+i)[0]).toBe(c.tags[0]);expect(row(p.code,4+i)[1]).toBe(c.tags[1]??999);const mode=(c as {mode?:string}).mode;expect(row(p.code,4+i)[2]).toBe(mode==="front"?1:mode==="pivot"?2:mode==="cloth"?3:mode==="petalFold"?4:0);expect(row(p.code,7+i)[0]).toBeCloseTo(c.amount,5);});
   expect(-1-deathMarchState(p.kind,0,p.code)).toBe(p.code*16+2*p.kind);
   for(let lod=0;lod<3;lod++){const ground=DEATH_GROUND_SETTLE[id]?.[lod]??0;expect(row(p.code,4+lod)[3]).toBeCloseTo(ground,5);expect(ground).toBeGreaterThanOrEqual(-.60);expect(ground).toBeLessThanOrEqual(p.kind===2?1:.44);const state=deathMarchState(p.kind,.5,p.code,lod);expect(updateDeathLod(state,2)).toBe(deathMarchState(p.kind,.5,p.code,2));}
   expect(updateDeathLod(deathMarchState(0,.5,1),2)).toBe(deathMarchState(0,.5,1));
  }
  for(const [id,p] of Object.entries(MACHINE_DEATH_LIGHT_RECIPES)){const code=deathSignature(id)!.code;expect(row(code,10)[0]).toBe(p.tags[0]);expect(row(code,10)[1]).toBe(p.tags[1]??999);expect(row(code,10)[2]).toBeCloseTo(p.window[0],5);expect(row(code,11)[0]).toBeCloseTo(p.floor,5);}
  for(const [id,p] of Object.entries(MACHINE_DEATH_SURFACE_RECIPES)){const code=deathSignature(id)!.code;expect(row(code,10)[0]).toBe(p.tags[0]);expect(row(code,10)[1]).toBe(p.tags[1]??999);expect(row(code,11)[0]).toBeCloseTo(-p.floor,5);}
  expect(new Set([...Object.keys(MACHINE_DEATH_LIGHT_RECIPES),...Object.keys(MACHINE_DEATH_SURFACE_RECIPES)]).size).toBe(51);
  expect(DEATH_TABLE_HEIGHT).toBe(162);const tex=createDeathTable();expect(tex.image.width).toBe(DEATH_TABLE_WIDTH);expect(tex.image.height).toBe(DEATH_TABLE_HEIGHT);tex.dispose();
  expect(MARCH_VERTEX).toContain(ADDITIONAL_DEATH_MOTION);expect(MARCH_HELPERS).toContain('uniform sampler2D uDeathTable');
  expect(deathSignature('avatar')).toBeUndefined();
  const hearth=new THREE.ShaderMaterial({uniforms:{uSunDir:{value:new THREE.Vector3()},uShadowLift:{value:0}}});
  const foot=marchMaterial(hearth,false,true),other=marchMaterial(hearth,false),depth=marchDepthMaterial(foot);
  expect(foot.uniforms.uDeathTable).toBe(other.uniforms.uDeathTable);
  const shader={uniforms:{},vertexShader:"#include <common>\n#include <begin_vertex>\n#include <project_vertex>",fragmentShader:""};
  depth.onBeforeCompile(shader as never,{} as never);expect((shader.uniforms as Record<string,unknown>).uDeathTable).toBe(foot.uniforms.uDeathTable);
  depth.dispose();foot.dispose();other.dispose();expect(other.uniforms.uDeathTable?.value).toBeNull();hearth.dispose();
 });
});
