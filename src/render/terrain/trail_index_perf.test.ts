import {describe,expect,it} from "vitest";
import {stampWear} from "./trails";
import type {BuildingStamp,TerrainMapView} from "./types";
import {TerrainId} from "./types";

describe("exact nearby village lane index",()=>{
  it("matches the original linear nearest scan across weighted hearth ties, cell boundaries, water and reversed stamp order",()=>{
    const width=96,height=96,scale=4,length=width*height;
    const map:TerrainMapView={width,height,tiles:Uint8Array.from({length},(_,i)=>i%17===0?TerrainId.Water:0),elevation:new Uint8Array(length),occupied:new Uint8Array(length)};
    const stamps:BuildingStamp[]=Array.from({length:400},(_,i)=>({tileX:i*17%width+(i%3)*.125,tileY:i*31%height+(i%5)*.1,
      footprintW:1+i%3,footprintH:1+i%4,centralHearth:i%100===0,yaw:i%100===0?.79:0}));
    // Equal cost across cell boundaries and farther weighted hearths.
    stamps[0]={tileX:13,tileY:13,footprintW:2,footprintH:2};
    stamps[1]={tileX:10,tileY:13,footprintW:2,footprintH:2};
    stamps[2]={tileX:16,tileY:13,footprintW:2,footprintH:2};
    stamps[3]={tileX:23,tileY:13,footprintW:2,footprintH:2,centralHearth:true,yaw:.79};
    // This isolated invalid-far coordinate selects the original fallback
    // and cannot generate any texels or compete within the 14-tile bound.
    const remote:BuildingStamp={tileX:40000,tileY:40000,footprintW:1,footprintH:1};
    for(const rows of [stamps,[...stamps].reverse()]){
      const path=new Float32Array(length*scale*scale),dirt=new Float32Array(path.length),touched:number[]=[];
      const refPath=new Float32Array(path.length),refDirt=new Float32Array(path.length),refTouched:number[]=[];
      stampWear(path,dirt,map,scale,rows,touched);
      stampWear(refPath,refDirt,map,scale,[...rows,remote],refTouched);
      expect(Buffer.from(path.buffer).equals(Buffer.from(refPath.buffer))).toBe(true);
      expect(Buffer.from(dirt.buffer).equals(Buffer.from(refDirt.buffer))).toBe(true);
      expect(Buffer.from(Int32Array.from(touched).buffer).equals(Buffer.from(Int32Array.from(refTouched).buffer))).toBe(true);
    }
  });
});
