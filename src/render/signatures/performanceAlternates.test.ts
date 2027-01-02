import {describe,it,expect} from 'vitest';
import {addPerformanceAlternate,PERFORMANCE_ALTERNATES} from './performanceAlternates';
import {motionSignature,sampleMotionSignature} from '../motionSignatures';
import {MAX_POSE_CHANNELS} from './signatureRecipe';
const ids=['bastion_swordsman','heavy_crossbow','bastion_knight','hero_a6','legionary','trench_stormtrooper','heavy_mg','assault_marine','modern_sniper','trench_rifleman'];
describe('exact authored role alternates through existing four-channel native pose stream',()=>{
 it('each supported native name has two distinct phase expressions, no generic fallback',()=>{
  const signatures=new Set<string>();expect(Object.keys(PERFORMANCE_ALTERNATES)).toHaveLength(ids.length);
  for(const id of ids){const profile=motionSignature(id)!.movement;expect(profile).toBeDefined();const r=PERFORMANCE_ALTERNATES[profile.name];expect(r,id+' '+profile.name).toBeDefined();
   const pairs=[];for(const ordinal of [1,2]){const pre=new Float32Array(4),post=new Float32Array(4);addPerformanceAlternate(profile.name,-.4,Infinity,10,0,ordinal,pre);addPerformanceAlternate(profile.name,.3,5,10,0,ordinal,post);pairs.push([...pre,...post]);}
   expect(pairs[0]).not.toEqual(pairs[1]);expect(pairs.every(v=>v.some(n=>Math.abs(n)>.01))).toBe(true);signatures.add(JSON.stringify(pairs));
  }expect(signatures.size).toBe(ids.length);
 });
 it('does not alter real contact/unsupported/uncued response and keeps all combined channels in existing caps',()=>{
  for(const id of ids){const profile=motionSignature(id)!.movement;for(const gesture of [0,.62,.9,1]){const out=new Float32Array(4);sampleMotionSignature(profile,gesture,0,10,0,1,out);const before=out.slice();addPerformanceAlternate(profile.name,gesture,0,10,0,1,out);expect(out).toEqual(before);}
   const noCue=new Float32Array(4);addPerformanceAlternate(profile.name,.35,Infinity,10,0,1,noCue);expect([...noCue]).toEqual([0,0,0,0]);
   for(let i=0;i<101;i++){const gesture=i*.02-1,out=new Float32Array(4);sampleMotionSignature(profile,gesture,5,10,.5,1,out);addPerformanceAlternate(profile.name,gesture,5,10,.5,1,out);for(let j=0;j<4;j++)expect(Math.abs(out[j]!)).toBeLessThanOrEqual(MAX_POSE_CHANNELS[j]!+.000001);}
  }const none=new Float32Array([.1,.2,.3,.1]);const before=none.slice();addPerformanceAlternate('unknown',-.5,Infinity,10,0,1,none);expect(none).toEqual(before);
 });
 it('each target is a visibly distinct absolute local pose, not a rescaled generic action; preserved native endpoint bytes',()=>{
  const deltas:Record<string,number>={};
  for(const id of ids){const profile=motionSignature(id)!.movement;let max=0;
   for(const g of [-.6,-.5,-.4,.2,.3,.4])for(const o of [1,2]){const v=new Float32Array(4);sampleMotionSignature(profile,g,4,10,0,o,v);const before=v.slice();addPerformanceAlternate(profile.name,g,4,10,0,o,v);for(let i=0;i<4;i++)max=Math.max(max,Math.abs(v[i]!-before[i]!));}
   deltas[id]=max;expect(max,id).toBeGreaterThan(id==='modern_sniper'?.10:.17);
   const endpoint=new Float32Array([.12,-.1,.2,-.08]),before=endpoint.slice();addPerformanceAlternate(profile.name,-1,Infinity,10,0,1,endpoint);expect(endpoint).toEqual(before);
  }
  expect(new Set(Object.values(deltas)).size).toBe(10);
 });
});
