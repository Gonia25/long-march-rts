import {describe,expect,it} from "vitest";
import {paintShroudMask,ShroudPainter,Shroud} from "./shroud";
import {oldShroudMask} from "../../../tests/sim/fixtures/shroudScalar";
function oracle(fog:Uint8Array,w:number,h:number){const out=new Uint8Array(w*h),tmp=out.slice();oldShroudMask(fog,w,h,out,tmp);return out;}
describe("exact local shroud filter",()=>{
 it.each([[3,5],[96,96],[128,129],[384,257],[512,512]])("keeps exact original pixels on %ix%i edges, local fronts, wide edits and unchanged samples",(w,h)=>{
  const fog=new Uint8Array(w*h),prior=new Uint8Array(w*h).fill(255),actual=new Uint8Array(w*h),tmp=actual.slice(),p=new ShroudPainter();
  for(let i=0;i<fog.length;i++)fog[i]=(i*7199^(i>>3))%3;
  expect(p.update(fog,prior,w,h,actual,tmp)).toBe(true);expect(Buffer.from(actual).equals(Buffer.from(oracle(fog,w,h)))).toBe(true);
  expect(p.update(fog,prior,w,h,actual,tmp)).toBe(false);
  for(const [x,y,size] of [[0,0,1],[w-1,h-1,1],[0,h-2,4],[w-3,0,5],[Math.floor(w/2),Math.floor(h/2),13],[Math.floor(w*.4),Math.floor(h*.8),27],[0,0,w]]){
    for(let dy=0;dy<size!&&y!+dy<h;dy++)for(let dx=0;dx<size!&&x!+dx<w;dx++){const i=(y!+dy)*w+x!+dx;fog[i]=(fog[i]!+1)%3;}
    expect(p.update(fog,prior,w,h,actual,tmp)).toBe(true);
    expect(Buffer.from(actual).equals(Buffer.from(oracle(fog,w,h))),`edit ${x},${y},${size}`).toBe(true);
    expect(Buffer.from(prior).equals(Buffer.from(fog))).toBe(true);
  }
  // Rapid reveal/conceal across a crop and a four-byte word boundary.
  for(let n=0;n<12;n++){
    const x=Math.floor(w/2)-1,y=Math.floor(h/2)-1;
    for(let j=0;j<3;j++)for(let k=0;k<4;k++)fog[(y+j)*w+x+k]=n%2?0:2;
    p.update(fog,prior,w,h,actual,tmp);expect(Buffer.from(actual).equals(Buffer.from(oracle(fog,w,h)))).toBe(true);
  }
 });
 it("preserves every full-map byte even for one-cell and narrow dimensions",()=>{
   for(const [w,h] of [[1,1],[1,17],[2,5],[3,4],[4,3],[5,2],[8,9]]){const cells=Uint8Array.from({length:w!*h!},(_,i)=>i%3),pixels=cells.slice(),scratch=cells.slice();paintShroudMask(cells,w!,h!,pixels,scratch);expect(Buffer.from(pixels).equals(Buffer.from(oracle(cells,w!,h!)))).toBe(true);}
 });
 it("keeps camera projection and opacity visibility exact during zoom and same-view fog changes",()=>{
   const w=256,h=256,fog=new Uint8Array(w*h).fill(2),s=new Shroud();
   const corners=(x:number,y:number,n:number)=>[{x,y},{x:x+n,y},{x:x+n,y:y+n},{x,y:y+n}];
   const view=corners(100,100,16);
   try{
     s.observe(fog,w,h);s.project(view);expect(s.mesh.visible).toBe(false);
     for(let i=108;i<115;i++)fog.fill(0,i*w+108,i*w+115);
     s.observe(fog,w,h);s.project(view);expect(s.mesh.visible).toBe(true);
     s.project(corners(10,10,12));expect(s.mesh.visible).toBe(false);
     s.project(corners(0,0,40));expect(s.mesh.visible).toBe(true);
     fog.fill(2);s.observe(fog,w,h);s.project(view);expect(s.mesh.visible).toBe(false);
   }finally{s.dispose();}
 });
});
