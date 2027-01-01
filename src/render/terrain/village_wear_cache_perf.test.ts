import {describe,expect,it} from "vitest";
import {VillageWear,SPLAT_SCALE} from "./splatMap";
import type {BuildingStamp,TerrainMapView,SplatMaps} from "./types";
import {TerrainId} from "./types";

describe("exact retained village wear raster",()=>{
  it("matches a fresh scalar raster on each texture across repeated layouts, non-water/water edits, mutable stamps and both presets",()=>{
    const width=96,height=96,length=width*height,size=length*SPLAT_SCALE*SPLAT_SCALE*4;
    const view:TerrainMapView={width,height,tiles:Uint8Array.from({length},(_,i)=>i%17===0?TerrainId.Water:0),occupied:new Uint8Array(length),elevation:new Uint8Array(length)};
    const stamps:BuildingStamp[]=Array.from({length:320},(_,i)=>({tileX:i*17%width+(i%3)*.125,tileY:i*31%height+(i%5)*.1,
      footprintW:1+i%3,footprintH:1+i%4,centralHearth:i%100===0,yaw:i%100===0?.79:0}));
    const test=new VillageWear(view);
    const make=():SplatMaps=>({width:width*SPLAT_SCALE,height:height*SPLAT_SCALE,splat0:new Uint8Array(size),splat1:new Uint8Array(size),heightMap:new Uint8Array(0)});
    const a=make(),b=make();
    for(let i=0;i<18;i++){
      if(i===4)view.tiles[123]=TerrainId.Forest;
      if(i===6)view.tiles[234]=TerrainId.Water;
      if(i===9)stamps[4]={...stamps[4]!,tileX:stamps[4]!.tileX+1};
      if(i===12)stamps.reverse();
      if(i===15)stamps.pop();
      a.splat0.fill(i);b.splat0.fill(i);a.splat1.fill(i*7);b.splat1.fill(i*7);
      const light=i%2===0;
      test.stamp(a,stamps,light);new VillageWear(view).stamp(b,stamps,light);
      expect(Buffer.from(a.splat0).equals(Buffer.from(b.splat0))).toBe(true);
      expect(Buffer.from(a.splat1).equals(Buffer.from(b.splat1))).toBe(true);
    }
  });
});
