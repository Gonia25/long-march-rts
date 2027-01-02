import {describe,expect,it} from "vitest";
import {DataTexture} from "three";
import {civicPavingStyle,civicPavers,CivicPavingLayer,MAX_CIVIC_PAVERS,civicTextureData,CIVIC_ATLAS_SIZE,CIVIC_ATLAS_BYTES,type CivicStamp} from "./civicPaving";
import {TerrainId,type TerrainMapView} from "./types";
const map=():TerrainMapView=>({width:64,height:64,tiles:new Uint8Array(4096),occupied:new Uint8Array(4096),elevation:new Uint8Array(4096)});
const home=(x=20,y=20,paving:CivicStamp["paving"]=0):CivicStamp=>({tileX:x,tileY:y,footprintW:4,footprintH:4,...(paving!==undefined?{paving}:{})});
describe("decorative civic forecourt",()=>{
  it("routes only completed later ages to bounded distinct material families",()=>{
    expect([1,2,3].map(a=>civicPavingStyle(a,true))).toEqual([undefined,undefined,undefined]);
    expect([4,5,6,7,9,12,15,17,18].map(a=>civicPavingStyle(a,true))).toEqual([0,0,1,2,3,3,4,5,5]);
    expect(civicPavingStyle(18,false)).toBeUndefined();
  });
  it("does not pave the water, forest, elevation, occupied cell, observed resource, or a not-yet-reported new foundation",()=>{
    const view=map(),original=home(),at=(x:number,z:number)=>z*view.width+x;
    const blocked=[at(20,24),at(21,24),at(22,24),at(23,24),at(20,25),at(21,25),at(22,25)];
    view.tiles[blocked[0]!]=TerrainId.Water;view.tiles[blocked[1]!]=TerrainId.Forest;view.elevation[blocked[2]!]=3;view.occupied[blocked[3]!]=1;
    const foundation={tileX:20,tileY:25,footprintW:1,footprintH:1};
    const hut={tileX:21,tileY:25,footprintW:1,footprintH:1};
    const site={tileX:22,tileY:25,resourceIndex:0};
    const before=view.tiles.slice(), occupancy=view.occupied.slice();
    const cells=civicPavers(view,[original,foundation],[hut],[site]);expect(cells.length).toBeGreaterThan(0);
    expect(cells.every(p=>!blocked.includes(p.key))).toBe(true);
    expect(view.tiles).toEqual(before);expect(view.occupied).toEqual(occupancy);
    expect(civicPavers(view,[{tileX:20,tileY:20,footprintW:4,footprintH:4}],[],[])).toEqual([]);
  });
  it("stops at a fixed budget, deduplicates overlaps and retains unchanged meshes",()=>{
    const view=map();const homes=Array.from({length:100},(_,i)=>home((i%8)*8,Math.floor(i/8)*5,(i%6) as 0|1|2|3|4|5));
    const cells=civicPavers(view,homes,[],[]);expect(cells.length).toBeLessThanOrEqual(MAX_CIVIC_PAVERS);expect(new Set(cells.map(p=>p.key)).size).toBe(cells.length);
    const layer=new CivicPavingLayer(),mask=new DataTexture();expect(layer.group.children).toHaveLength(0);
    layer.set(cells,view,mask);expect(layer.drawCalls()).toBeLessThanOrEqual(6);expect(layer.drawCalls()).toBeGreaterThan(0);
    const meshes=[...layer.group.children];layer.set(cells.map(p=>({...p})),view,mask);expect(layer.group.children).toEqual(meshes);
    layer.set([],view,mask);expect(layer.drawCalls()).toBe(0);expect(layer.group.visible).toBe(false);layer.dispose();mask.dispose();
  });
});
it("connects mature same-owner settlements, respects observed cells and never crosses water",()=>{const v=map(), b=(x:number,y:number,id="dwelling",owner=0,w=4,h=4):CivicStamp=>({tileX:x,tileY:y,footprintW:w,footprintH:h,id,owner});const h={...b(28,27,"home_base",0,5,5),paving:0 as const},ss=[h,b(18,34),b(38,28),b(35,42,"market"),b(20,21,"barracks"),b(18,42,"farm"),b(43,38,"tower")];const before=v.tiles.slice(),base=civicPavers(v,[h],[],[]),city=civicPavers(v,ss,[],[]);expect(city.length).toBeGreaterThan(base.length*2);expect(city).toEqual(civicPavers(v,[...ss].reverse(),[],[]));expect(v.tiles).toEqual(before);expect(civicPavers(v,ss.map((s,i)=>i?{...s,owner:1}:s),[],[])).toEqual(base);const mask=new Uint8Array(4096).fill(2);for(let z=0;z<64;z++)mask[z*64+33]=0;mask[33*64+28]=1;const obs=civicPavers(v,ss,[],[{tileX:29,tileY:33,resourceIndex:0}],mask);expect(obs.every(p=>mask[p.key]!>0&&p.key!==33*64+29)).toBe(true);for(let x=0;x<64;x++)v.tiles[34*64+x]=TerrainId.Water;const legacy=new Set(civicPavers(v,[h],[],[]).map(p=>p.key));expect(civicPavers(v,ss,[],[]).every(p=>p.z!==34.5&&(p.z<34||legacy.has(p.key)))).toBe(true);});
it("shares a bounded native instance budget across eight clustered civic settlements",()=>{const width=192,height=128,size=width*height,v:TerrainMapView={width,height,tiles:new Uint8Array(size),elevation:new Uint8Array(size),occupied:new Uint8Array(size)},ss:CivicStamp[]=[];for(let i=0;i<8;i++){const x=24+(i%4)*48,z=24+Math.floor(i/4)*64;ss.push({tileX:x,tileY:z,footprintW:5,footprintH:5,id:"home_base",owner:i,paving:(i%6) as 0|1|2|3|4|5});for(let j=0;j<24;j++){const a=j*Math.PI*2/24,r=9+(j%4)*3;ss.push({tileX:Math.floor(x+Math.cos(a)*r),tileY:Math.floor(z+Math.sin(a)*r),footprintW:2,footprintH:2,id:"dwelling",owner:i});}}const cells=civicPavers(v,ss,[],[]);expect(cells.length).toBe(MAX_CIVIC_PAVERS);expect(new Set(cells.map(p=>p.key)).size).toBe(cells.length);expect(civicPavers(v,[...ss].reverse(),[],[])).toEqual(cells);expect(cells.every(p=>!ss.some(s=>p.x>=s.tileX&&p.x<s.tileX+s.footprintW&&p.z>=s.tileY&&p.z<s.tileY+s.footprintH))).toBe(true);expect(Array.from({length:8},(_,i)=>cells.filter(p=>Math.abs(p.x-(24+(i%4)*48))<24&&Math.abs(p.z-(24+Math.floor(i/4)*64))<30).length)).toEqual(Array(8).fill(192));});

it("lays complete uninterrupted era-scaled boulevard sections, preserving sidewalk distinction and narrowing at blockers",()=>{
 const width=96,height=96,v:TerrainMapView={width,height,tiles:new Uint8Array(width*height),occupied:new Uint8Array(width*height),elevation:new Uint8Array(width*height)};
 const b=(x:number,y:number,id="dwelling",w=4,h=4):CivicStamp=>({id,owner:0,tileX:x,tileY:y,footprintW:w,footprintH:h});
 const h:CivicStamp={...b(46,27,"home_base"),paving:5},ss=[h,b(37,34),b(55,34),b(36,40),b(55,41),b(37,46),b(55,47)];
 for(const style of [0,3,5] as const){h.paving=style;const cells=civicPavers(v,ss,[],[]),half=style>=4?4:3;
  for(let z=31;z<=42;z++){const c=cells.filter(p=>Math.floor(p.z)===z&&Math.abs(Math.floor(p.x)-48)<=half+1);expect(c.length).toBe(2*half+3);expect(c.filter(p=>Math.abs(Math.floor(p.x)-48)<=half).every(p=>p.role!==1&&p.role!==2)).toBe(true);}
  expect(cells.some(p=>p.role===1)).toBe(true);expect(cells.length).toBeLessThanOrEqual(MAX_CIVIC_PAVERS);expect(cells).toEqual(civicPavers(v,[...ss].reverse(),[],[]));expect(cells.some(p=>p.role===2)).toBe(true);}
 v.tiles[39*width+51]=TerrainId.Water;expect(civicPavers(v,ss,[],[]).some(p=>p.key===39*width+51)).toBe(false);
});
it("uses deterministic high-resolution role atlases and keeps six native batches",()=>{
 for(const style of [0,1,2,3,4,5] as const){const d=civicTextureData(style);expect(d.length).toBe(CIVIC_ATLAS_SIZE*CIVIC_ATLAS_SIZE*4);const pixel=(x:number,y:number)=>Array.from(d.slice((y*CIVIC_ATLAS_SIZE+x)*4,(y*CIVIC_ATLAS_SIZE+x)*4+4));expect(pixel(60,60)).not.toEqual(pixel(316,60));expect(pixel(60,60)[3]).toBe(255);}
 const view=map(),mask=new DataTexture(),layer=new CivicPavingLayer();layer.set(([0,1,2,3,4,5] as const).map((style,i)=>({x:i+.5,z:.5,key:i,style,role:(i%3) as 0|1|2,turn:(i%2) as 0|1})),view,mask);expect(layer.drawCalls()).toBe(6);expect(layer.textureBytes).toBe(6*CIVIC_ATLAS_BYTES);layer.dispose();mask.dispose();
});
