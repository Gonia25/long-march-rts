import {describe,expect,it}from 'vitest';
import {Form,BREATHE}from './form';
import {buildEraUnitKit}from './index';
import {ORIGINAL_V4_TRIM} from './originalAtlasTrim';
const BASE:Record<string,readonly number[]>={field_chaplain:[303,105,14],trauma_team:[300,98,14],manpads_squad:[315,102,14],rail_sniper:[344,114,14],phase_sniper:[340,120,14],matchlock_gunner:[296,129,14],bastion_swordsman:[353,113,17],atgm_squad:[340,102,14],de_aa_squad:[360,122,14],trench_rifleman:[311,108,14]};
describe('Original atlas fitted visual motifs',()=>{
 it('never draws floating artwork on a missing surface; attached artwork inherits source pose',()=>{
  const f=new Form(false);f.pose=BREATHE;f.panel([[-.4,.4,.2],[.4,.4,.2],[0,1.4,.2]],0x787777);const n=f.mark;
  expect(f.fitSurfaceArtwork(0,n,[0,.8],[{ink:0xffffff,points:[[-.12,.03],[.12,.03],[0,.12]]}])).toBe(true);
  expect(f.fitSurfaceArtwork(0,n,[5,.8],[{ink:0xffffff,points:[[-.12,.03],[.12,.03],[0,.12]]}])).toBe(false);
  const g=f.geometry(),p=g.getAttribute('position'),m=g.getAttribute('marchMotion');expect(g.index!.count/3).toBe(2);expect(p.count).toBe(n+3);for(let i=n;i<p.count;i++){expect(p.getZ(i)).toBeCloseTo(.206,3);expect([m.getX(i),m.getY(i),m.getZ(i)]).toEqual([m.getX(0),m.getY(0),m.getZ(0)]);}g.dispose();
 });
 it.each(Object.keys(ORIGINAL_V4_TRIM))('%s fits an actual all-LOD kit without increasing existing cap',id=>{
  const kit=buildEraUnitKit(id);const counts=Object.values(kit).map(g=>g.index!.count/3);console.log(id,counts,counts.map((n,i)=>n-BASE[id]![i]!));
  try{for(let i=0;i<3;i++){if(i===0&&["field_chaplain","trauma_team"].includes(id))expect(counts[i]).toBe(BASE[id]![i]!);else expect(counts[i],id+' LOD '+i).toBeGreaterThan(BASE[id]![i]!);expect(counts[i],id+' cap '+i).toBeLessThanOrEqual([440,150,20][i]!);}}finally{Object.values(kit).forEach(g=>g.dispose());}
 });
});
