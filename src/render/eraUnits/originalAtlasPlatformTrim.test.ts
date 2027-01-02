import {describe,expect,it}from 'vitest';
import {Form,FLIGHT}from './form';import {buildEraUnitKit}from './index';import {ORIGINAL_V4_PLATFORM_TRIM}from './originalAtlasPlatformTrim';
const BASE:Record<string,readonly number[]>={biplane_fighter:[190,78,16],prop_interceptor:[138,56,14],supersonic_jet:[138,54,12],stealth_fighter:[146,54,12],medium_ap_tank:[251,73,17],landship_tank:[214,64,17],main_battle_tank:[243,75,17],fleet_carrier:[166,79,14],supercarrier:[171,79,14],nuclear_sub:[110,38,14]};
describe('Original Atlas platform V4 fitted art',()=>{
 it('samples top mesh in XZ with original motion, ignores moving rotor and fails closed on no surface',()=>{
  const f=new Form(false);f.pose=FLIGHT;f.panel([[-.4,.4,-.4],[.4,.4,-.4],[0,.4,.4]],0x787777,true);const n=f.mark;
  const wheel=f.mark;f.panel([[-.4,.7,-.4],[.4,.7,-.4],[0,.7,.4]],0x777777,true);f.rotor(wheel,[0,.7,0],false);
  expect(f.fitSurfaceArtwork(0,f.mark,[0,-.05],[{ink:0xffffff,points:[[-.07,0],[.07,0],[0,.09]]}],false,true)).toBe(true);
  const g=f.geometry(),p=g.getAttribute('position'),m=g.getAttribute('marchMotion');for(let i=wheel+n;i<p.count;i++){expect(p.getY(i)).toBeCloseTo(.406,3);expect([m.getX(i),m.getY(i),m.getZ(i)]).toEqual([m.getX(0),m.getY(0),m.getZ(0)]);}g.dispose();
  expect(f.fitSurfaceArtwork(0,n,[5,.8],[{ink:0xffffff,points:[[-.12,.03],[.12,.03],[0,.12]]}],false,true)).toBe(false);
 });
 it.each(Object.keys(ORIGINAL_V4_PLATFORM_TRIM))('%s fits every missing V4 detail tier within original caps',id=>{
  const k=buildEraUnitKit(id),r=ORIGINAL_V4_PLATFORM_TRIM[id]!,counts=Object.values(k).map(g=>g.index!.count/3);console.log(id,counts,counts.map((n,i)=>n-BASE[id]![i]!));
  try{for(let i=0;i<3;i++){if(i===0&&r.existingClose||i===1&&r.existingCombat)expect(counts[i]).toBe(BASE[id]![i]!);else expect(counts[i],id+' LOD '+i).toBeGreaterThan(BASE[id]![i]!);expect(counts[i],id+' cap '+i).toBeLessThanOrEqual([440,150,20][i]!);}}finally{Object.values(k).forEach(g=>g.dispose());}
 });
});
