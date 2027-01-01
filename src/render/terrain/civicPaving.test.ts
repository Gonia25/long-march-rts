import {describe,expect,it} from "vitest";
import {DataTexture} from "three";
import {civicPavingStyle,civicPavers,CivicPavingLayer,MAX_CIVIC_PAVERS,type CivicStamp} from "./civicPaving";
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
