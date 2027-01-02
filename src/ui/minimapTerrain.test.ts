import {describe,expect,it,vi} from "vitest";
import {drawMinimap} from "./minimap";
import {Exploration} from "../input/exploration";
import type {InputWorldView} from "../input/types";
import type {DataRegistry} from "../sim/data/registry";
import {MinimapTerrainPainter} from "./minimapTerrain";
const palette=[[153,139,84],[43,105,159],[88,152,174],[47,90,52],[198,168,103]];
// Exact pre-optimization whole-image formula; kept as the independent oracle.
export function reference(w:number,h:number,terrain:Uint8Array,elevation:Uint8Array|undefined,fog:Uint8Array|undefined,d:Uint8ClampedArray=new Uint8ClampedArray(w*h*4)){
 for(let i=0;i<w*h;i++){
   const light=fog?.[i]??2,k=i*4;d[k+3]=255;
   if(!light){const grid=((i%w)%16===0||Math.floor(i/w)%16===0)?5:0;d[k]=20+grid;d[k+1]=29+grid;d[k+2]=25+grid;}
   else{const t=terrain[i]??0,color=palette[t]??palette[0]!,lift=elevation?.[i]??0;
     const ambient=(Math.imul(i+7,0x194ed563)>>>28)-7,shade=(light===1?.53:1)*(1+lift*.028);
     const ridge=(lift-(elevation?.[i-w]??lift))*13+ambient;
     d[k]=(color[0]!+ridge)*shade;d[k+1]=(color[1]!+ridge)*shade;d[k+2]=(color[2]!+ridge)*shade;
   }
 }return d;
}
describe("incremental observed minimap terrain",()=>{
 it("keeps exact original pixels on fog updates, reused arrays and north-elevation dependencies",()=>{
   const w=17,h=19,n=w*h,terrain=Uint8Array.from({length:n},(_,i)=>i%6),elevation=Uint8Array.from({length:n},(_,i)=>i%11),fog=Uint8Array.from({length:n},(_,i)=>i%3),d=new Uint8ClampedArray(n*4),p=new MinimapTerrainPainter();
   const verify=(changed:boolean)=>{expect(p.update(w,h,terrain,elevation,fog,d)).toBe(changed);expect(d).toEqual(reference(w,h,terrain,elevation,fog));};
   verify(true);verify(false);fog[6]=2;verify(true);fog[6]=0;verify(true);
   terrain[5]=4;verify(true);const below=5+w;fog[below]=2;verify(true);const before=d.slice(below*4,below*4+4);
   elevation[5]=1;verify(true);expect(d.slice(below*4,below*4+4)).not.toEqual(before);
   elevation[5]=255;verify(true);terrain[1]=255;verify(true);verify(false);
   fog.fill(0);verify(true);verify(false); // No visible terrain leaking after loss of exploration.
   fog.fill(2);verify(true);verify(false);
 });
 it("handles word boundaries, north dependencies and unaligned native views exactly",()=>{
   const w=8,h=7,n=w*h,d=new Uint8ClampedArray(n*4),p=new MinimapTerrainPainter();
   const terrain=new Uint8Array(n),elevation=new Uint8Array(n),fog=new Uint8Array(n).fill(2);
   const verify=(changed:boolean)=>{expect(p.update(w,h,terrain,elevation,fog,d)).toBe(changed);expect(d).toEqual(reference(w,h,terrain,elevation,fog));};
   verify(true);verify(false);for(const i of [0,3,4,7,8,11,n-1]){elevation[i]=5;fog[i]=1;terrain[i]=3;verify(true);verify(false);}
   const unaligned=new Uint8Array(n+1).subarray(1);unaligned.set(fog);expect(p.update(w,h,terrain,elevation,unaligned,d)).toBe(false);unaligned[7]=0;expect(p.update(w,h,terrain,elevation,unaligned,d)).toBe(true);expect(d).toEqual(reference(w,h,terrain,elevation,unaligned));
 });
 it("retains fallback math through missing, short, malformed and changed shape buffers",()=>{
   const p=new MinimapTerrainPainter(),w=3,h=4,terrain=new Uint8Array(12),fog=new Uint8Array(12).fill(2),elevation=new Uint8Array(12),d=new Uint8ClampedArray(48);
   const run=(a:Uint8Array,b:Uint8Array|undefined,c:Uint8Array|undefined,was:boolean)=>{expect(p.update(w,h,a,b,c,d)).toBe(was);expect(d).toEqual(reference(w,h,a,b,c));};
   run(terrain,elevation,fog,true);run(terrain,elevation,fog,false);run(terrain,undefined,fog,true);run(terrain,undefined,fog,false);run(terrain,undefined,undefined,true);run(terrain,undefined,undefined,false);
   run(terrain.subarray(0,5),elevation.subarray(0,3),fog.subarray(0,6),true);run(terrain,elevation,fog,true);run(terrain,elevation,fog,false);
   const next=new Uint8ClampedArray(48);expect(p.update(4,3,terrain,elevation,fog,next)).toBe(true);expect(next).toEqual(reference(4,3,terrain,elevation,fog));
   expect(p.update(4,3,terrain,elevation,fog,next)).toBe(false);expect(p.update(4,3,terrain,elevation,fog,d)).toBe(true);expect(d).toEqual(reference(4,3,terrain,elevation,fog));
 });
 it("keeps existing revision cadence and redraws moving blips even when terrain upload is skipped",()=>{
   const n=16,terrain=new Uint8Array(n),elevation=new Uint8Array(n),map=new Exploration(4,4,terrain,elevation);map.fog=new Uint8Array(n).fill(2);
   const uploads:Uint8ClampedArray[]=[];
   const brush={createImageData:(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:(image:{data:Uint8ClampedArray})=>uploads.push(image.data.slice())};
   const surface={width:0,height:0,getContext:()=>brush};
   const fillRect=vi.fn(),drawImage=vi.fn(),noop=()=>{};
   const ctx={canvas:{clientWidth:100,ownerDocument:{createElement:()=>surface}},save:noop,restore:noop,setTransform:noop,drawImage,createRadialGradient:()=>({addColorStop:noop}),fillRect,translate:noop,beginPath:noop,arc:noop,stroke:noop,moveTo:noop,lineTo:noop,fill:noop} as unknown as CanvasRenderingContext2D;
   const actor={alive:true,slot:1,owner:0,typeId:"civilian",x:1,y:1};
   const world={mapWidth:4,mapHeight:4,tick:1,playerId:0,exploration:map,buildings:[],entities:[actor],resources:[]} as unknown as InputWorldView;
   const draw=()=>drawMinimap(ctx,100,100,world,{} as DataRegistry);
   draw();expect(uploads).toHaveLength(1);expect(uploads[0]).toEqual(reference(4,4,terrain,elevation,map.fog));expect(fillRect).toHaveBeenLastCalledWith(23.75,23.75,2.5,2.5);
   map.revision++;actor.x=2;draw();expect(uploads).toHaveLength(1);expect(fillRect).toHaveBeenLastCalledWith(48.75,23.75,2.5,2.5);
   map.fog[0]=0;draw();expect(uploads).toHaveLength(1); // Same revision stays unchanged, as before.
   map.revision++;draw();expect(uploads).toHaveLength(2);expect(uploads[1]).toEqual(reference(4,4,terrain,elevation,map.fog));
   map.reset();draw();expect(uploads).toHaveLength(2);expect(drawImage).toHaveBeenCalledTimes(5);
 });

});
