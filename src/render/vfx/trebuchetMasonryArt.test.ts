import {expect,it,vi} from "vitest";
import {ParticlePool} from "./particles";
import {interactionRecipe} from "./interactionArt";
import {paintIndividualContact} from "./individualContactArt";
it.each([false,true])("Trebuchet masonry-only stone flour uses bounded, nonpersistent artwork (low=%s)",low=>{
 const p=new ParticlePool(64),scatter=vi.spyOn(p,"scatter"),ribbon=vi.spyOn(p,"ribbon");
 try{
  const r=interactionRecipe("trebuchet","stone")!;paintIndividualContact(p,low,"trebuchet",r,32,.82,31.44444,-1,0,.7,"survives",41);
  expect(ribbon.mock.calls).toHaveLength(low?1:2);expect(scatter.mock.calls.map(c=>c[0])).toEqual(low?[r.chips,"trebuchetStoneFlour"]:[r.chips,"trebuchetStoneFlour","trebuchetDustCurtain"]);
  expect(p.liveCount()).toBeLessThanOrEqual(low?4:8);
  const edge=p.mesh.geometry.getAttribute("particleEdge"),frames=[];
  for(let n=0;n<20;n++){p.step(.05);for(let i=0;i<p.mesh.count;i++){
   const mode=edge.getY(i);if(mode>4){const a=p.mesh.instanceMatrix.array,at=i*16;expect(a[at+12]).toBeLessThan(32.12);expect(Math.abs(a[at+14]!-31.44444)).toBeLessThan(1);expect(a[at]!).toBeGreaterThan(0);expect(a[at+5]!).toBeGreaterThan(0);frames.push({mode,alpha:edge.getX(i),y:a[at+13]});}
  }}
  expect(frames.some(f=>f.mode<4.5&&f.alpha>.3)).toBe(true);
  if(!low)expect(frames.some(f=>f.mode>4.5&&f.alpha>.3)).toBe(true);
  expect(p.liveCount()).toBe(0);expect(p.mesh.count).toBe(0);
  scatter.mockClear();ribbon.mockClear();paintIndividualContact(p,low,"trebuchet",r,0,1,1,1,0,0,"survives",41);expect(p.liveCount()).toBe(0);
  for(const material of ["cloth","guard","armor","wood","water","earth"] as const){const other=interactionRecipe("trebuchet",material);if(!other)continue;paintIndividualContact(p,low,"trebuchet",other,32,.82,31,1,0,.7,"survives",41);expect(scatter.mock.calls.map(c=>c[0])).not.toContain("trebuchetStoneFlour");expect(scatter.mock.calls.map(c=>c[0])).not.toContain("trebuchetDustCurtain");p.step(3);scatter.mockClear();}
 }finally{scatter.mockRestore();ribbon.mockRestore();p.dispose();}
});
