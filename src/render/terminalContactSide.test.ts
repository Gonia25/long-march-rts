import {expect,it} from 'vitest';
import {terminalContactSide,visibleTerminalPairCounts} from './terminalContactSide';
import {deathMarchState,updateDeathLod} from './deathSignatures';
import {SCALE} from '../sim/math/fixed';
import type {SnapshotEntity} from './types';
import {TERMINAL_CONTACT_GROUND} from './terminalContactGround';
import {DEATH_PROGRAMS,packDeathTable,DEATH_TABLE_WIDTH} from './eraUnits/deathAdditionalMotion';
const actor={posX:10*SCALE,posY:20*SCALE} as SnapshotEntity;
const point=(x:number,z:number)=>({x:10+x,y:1,z:20+z,nx:1,ny:0,nz:0});
it('uses only an already displayed fitted surface, with ambiguous center and diagonal neutral',()=>{
 expect(terminalContactSide(actor,undefined,0)).toBe(0);
 expect(terminalContactSide(actor,point(.01,.02),0)).toBe(0);
 expect(terminalContactSide(actor,point(.4,.4),0)).toBe(0);
 expect(terminalContactSide(actor,point(0,-.7),0)).toBe(1);
 expect(terminalContactSide(actor,point(0,.7),0)).toBe(2);
 expect(terminalContactSide(actor,point(.7,0),0)).toBe(3);
 expect(terminalContactSide(actor,point(-.7,0),0)).toBe(4);
 expect(terminalContactSide(actor,point(.7,0),Math.PI/2)).toBe(1);
});
it('rejects repeated/multiple visible pairs; absent receipt never supplies a side',()=>{
 expect([...visibleTerminalPairCounts(new Int32Array([1,4,2,4,5,7,9,10]),new Set([4,7]))]).toEqual([[4,2],[7,1]]);
 expect(visibleTerminalPairCounts(undefined,new Set([4])).size).toBe(0);
 expect(visibleTerminalPairCounts(new Int32Array([1,4]),undefined).size).toBe(0);
});
it('direction packing preserves native signature, rig, phase and all LOD changes',()=>{
 for(const side of [0,1,2,3,4] as const)for(let lod=0;lod<3;lod++) {
  const code=160,phase=.74,kind=2,state=deathMarchState(kind,phase,code,lod,side);
  expect(Math.floor((-1-state)/16384)).toBe(side);
  expect(Math.floor(((-1-state)%16384)/4096)).toBe(lod);
  expect((-1-state)%4096).toBeCloseTo(code*16+kind*2+phase,7);
  expect(updateDeathLod(state,2)).toBe(deathMarchState(kind,phase,code,2,side));
 }
 expect(deathMarchState(0,.6,1,0,4)).toBe(deathMarchState(0,.6,1));
});
it('uses measured mirror support for every exact era profile, with unsafe mirror disabled',()=>{
 const packed=packDeathTable();for(const [id,p] of Object.entries(DEATH_PROGRAMS)){
  const row=TERMINAL_CONTACT_GROUND[id]!;expect(row).toBeDefined();
  for(let axis=0;axis<2;axis++){const r=row[axis]!;for(let lod=0;lod<3;lod++){expect(r[lod]).toBeGreaterThanOrEqual(-.6);expect(r[lod]).toBeLessThanOrEqual(p.kind===2?1:.44);expect(packed[4*(p.code*DEATH_TABLE_WIDTH+12+axis)+lod]).toBeCloseTo(r[lod]!,5);}expect(r[3]).toBe( id==='aa_gun_squad'&&axis===0?0:1);}
 }
});
