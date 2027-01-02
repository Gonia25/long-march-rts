import {readFileSync} from "node:fs";
import {describe,expect,it,vi} from "vitest";
import {OrthographicCamera} from "three";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../sim/data/registry";
import {presentation} from "../../sim/data/presentation";
import {SCALE} from "../../sim/math/fixed";
import {catalogFromRegistry} from "../renderConfig";
import type {RenderSnapshot,SnapshotEntity} from "../types";
import {ParticlePool} from "./particles";
import {VfxLayer} from "./vfxLayer";
import {FlightBatch} from "./flightBatch";
import {interactionRecipe} from "./interactionArt";
import {unitSurfaceAnchor,structureSurfaceAnchor} from "./interactionAnchor";
import * as art from "./individualContactArt";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>
  [name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
const cat=catalogFromRegistry(registry);
const actor=(id:string,slot:number,x:number,owner=0):SnapshotEntity=>({
  slot,owner,typeIndex:cat.unitIdByTypeIndex.indexOf(id),flags:1,posX:x*SCALE,posY:6*SCALE,
  hp:100,hpMax:100,facing:0,cooldownTicks:0,
});
const frame=(tick:number,entities:SnapshotEntity[],contacts:number[]=[]):RenderSnapshot=>({
  tick,entities,buildings:[],contacts:Int32Array.from(contacts),confirmedDeaths:new Set(),destroyedBuildings:new Set(),
  playerCivIndex:[0,1],resources:[],slingReleases:[],
});
describe("cosmetic receiving-surface anchors",()=>{
  it("uses the source-facing fitted exterior, respects orientation, and refuses coincident/overlapping source",()=>{
    const c={x:10,y:2,z:10};
    expect(unitSurfaceAnchor({x:13,z:10},c,0,1,2)).toEqual({x:11,y:2,z:10});
    expect(unitSurfaceAnchor({x:10,z:13},c,0,1,2)).toEqual({x:10,y:2,z:12});
    expect(unitSurfaceAnchor({x:13,z:10},c,Math.PI/2,1,2)!.x).toBeCloseTo(12);
    const p=unitSurfaceAnchor({x:14,z:14},c,0,1,2)!;
    expect((p.x-c.x)**2+((p.z-c.z)/2)**2).toBeCloseTo(1);
    expect(unitSurfaceAnchor({x:10,z:10},c,0,1,2)).toBeUndefined();
    expect(unitSurfaceAnchor({x:10.1,z:10},c,0,1,2)).toBeUndefined();
  });
  it("finds the visible footprint face along source direction, not a center or fabricated point inside",()=>{
    expect(structureSurfaceAnchor({x:0,z:10},10,9,4,2,1)).toEqual({x:10,y:1,z:10});
    expect(structureSurfaceAnchor({x:12,z:0},10,9,4,2,1)).toEqual({x:12,y:1,z:9});
    expect(structureSurfaceAnchor({x:12,z:10},10,9,4,2,1)).toBeUndefined();
  });
  it("uses one renderer-only endpoint for existing flight exposure and genuine contact marks, not the receiver center",()=>{
    const vfx=new VfxLayer(false),lens=new OrthographicCamera(-12,12,12,-12,.1,80);
    vfx.setCatalog(cat);vfx.setProfiles(presentation(registry));lens.position.set(6,14,12);lens.lookAt(6,0,6);lens.updateMatrixWorld();
    const a=actor("trebuchet",1,2),b=actor("bastion_knight",2,8,1);
    const paint=vi.spyOn(art,"paintIndividualContact"),launch=vi.spyOn(FlightBatch.prototype,"launch");
    try{
      vfx.ingest(frame(1,[a,b]),false);vfx.update(16,lens);
      const f=frame(2,[a,{...b,hp:70}],[1,2]);vfx.ingest(f,false);vfx.ingest(f,true);vfx.update(16,lens);
      expect(paint).toHaveBeenCalledTimes(1);expect(launch).toHaveBeenCalledTimes(1);
      const p=paint.mock.calls[0]!,l=launch.mock.calls[0]!;
      expect(p[2]).toBe("trebuchet");expect(p[4]).toBeLessThan(8);expect(p[4]).toBeGreaterThan(7.5);
      expect([p[4],p[5],p[6]]).toEqual([l[8],l[9],l[10]]);
      expect(f.entities[1]!.posX).toBe(8*SCALE);
    }finally{paint.mockRestore();launch.mockRestore();vfx.dispose();}
  });
});
describe("exact-ID contact signature first wave",()=>{
  it.each([false,true])("sixteen distinct local mark compositions, two unique titles per actor, bounded existing pool (low=%s)",low=>{
    const pool=new ParticlePool(128),ribbon=vi.spyOn(pool,"ribbon"),scatter=vi.spyOn(pool,"scatter");
    const traces:string[]=[];
    try{
      for(const id of Object.keys(art.INDIVIDUAL_CONTACT_SIGNATURES) as art.IndividualContactId[]){
        const r=interactionRecipe(id,"guard")!;
        art.paintIndividualContact(pool,low,id,r,3,1,6,1,0,.7,"survives",41);
        expect(ribbon.mock.calls.length).toBeGreaterThan(0);
        expect(scatter.mock.calls).toHaveLength(3);
        expect(pool.liveCount()).toBeLessThanOrEqual(low?4:8);
        expect(scatter.mock.calls.map(c=>String(c[0]))).not.toContain("blood");
        traces.push(JSON.stringify({r:ribbon.mock.calls,s:scatter.mock.calls}));
        ribbon.mockClear();scatter.mockClear();pool.step(2);
      }
      expect(new Set(traces).size).toBe(16);
      expect(new Set(Object.values(art.INDIVIDUAL_CONTACT_SIGNATURES).flat()).size).toBe(32);
    }finally{ribbon.mockRestore();scatter.mockRestore();pool.dispose();}
  });
});
