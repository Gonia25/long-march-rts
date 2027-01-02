import {describe,expect,it} from 'vitest';
import {CONVENTIONAL_PRESENCE,sampleConventionalPresence} from './conventionalPresence';
import {NONMACHINE_PRESENCE,PRESENCE_RIG_KIND,validPresence} from './nonmachinePresence';
import {marchRig} from '../marchRig';
import {motionSignature} from '../motionSignatures';
import {MARCH_VERTEX} from '../eraUnits/motion';
describe('44 exact distinct conventional native presentation profiles',()=>{
 it('uses the exact supported native chassis rigs without replacing transport or future machine signatures',()=>{
  expect(CONVENTIONAL_PRESENCE).toHaveLength(44);expect(Object.keys(NONMACHINE_PRESENCE)).toHaveLength(106);
  expect(new Set(CONVENTIONAL_PRESENCE.map(r=>r.id)).size).toBe(44);
  expect(new Set(CONVENTIONAL_PRESENCE.map(r=>JSON.stringify([r.idle,r.gait,r.action]))).size).toBe(44);
  for(const r of CONVENTIONAL_PRESENCE){expect(validPresence(r)).toBe(true);expect(marchRig(r.id).kind).toBe(PRESENCE_RIG_KIND[r.body]);expect(motionSignature(r.id)).toBeDefined();}
  for(const id of ['log_ferry','troop_galley','steam_transport','hover_carrier','singularity_avatar','singularity_colossus','combat_walker'])expect(NONMACHINE_PRESENCE[id]).toBeUndefined();
 });
 it('pure body pose is distinct, bounded, never yawing, zero at actual contact or fall, preserves native axle condition',()=>{
  const signatures=new Set<string>();for(const r of CONVENTIONAL_PRESENCE){const idle=sampleConventionalPresence(r,0,.8,0,0),walk=sampleConventionalPresence(r,.9,.4,.7,0),prepare=sampleConventionalPresence(r,0,.5,0,-.5),returning=sampleConventionalPresence(r,0,.5,0,.31);signatures.add(JSON.stringify([idle,walk,prepare,returning]));
   for(const v of [idle,walk,prepare,returning]){expect(v.some(n=>Math.abs(n)>.0005)).toBe(true);expect(v.every(n=>Number.isFinite(n)&&Math.abs(n)<=.12)).toBe(true);expect(v[1]).toBe(0);}
   for(const cue of [.62,.9,1])expect(sampleConventionalPresence(r,.8,.5,.5,cue)).toEqual([0,0,0,0]);expect(sampleConventionalPresence(r,1,1,1,0,0,true)).toEqual([0,0,0,0]);
  }expect(signatures.size).toBe(44);expect(MARCH_VERTEX).toContain('(tag==92.||tag==93.)?0.:smoothstep(.24,.62,position.y)');expect(MARCH_VERTEX).toContain('kind==3.||kind==4.||kind==5.');expect(MARCH_VERTEX).toContain('kind==4.&&tag==-126.?0.:1.');
 });
});
