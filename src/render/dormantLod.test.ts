import { afterEach, describe, expect, it, vi } from "vitest";
import type * as THREE from "three";
import { IsometricRenderer } from "./IsometricRenderer";
import { Age1Environment } from "./terrain/Age1Environment";
import { lodConfigFromCamera } from "./renderConfig";
import type { RenderSnapshot } from "./types";
import { SCALE } from "../sim/math/fixed";
type BatchProbe = {kit:{close:THREE.BufferGeometry; combat:THREE.BufferGeometry; strategic:THREE.BufferGeometry};lodSource:THREE.BufferGeometry;opaque:THREE.InstancedMesh;stealth:THREE.InstancedMesh};
function makeRenderer(){
  vi.spyOn(Age1Environment.prototype,"startLoad").mockResolvedValue();
  const camera={pitchDeg:45,zoomMinTiles:18,zoomDefaultTiles:36,zoomMaxTiles:78};
  return new IsometricRenderer({
    canvas:{} as HTMLCanvasElement,width:1280,height:720,quality:"low",
    mapWidthTiles:96,mapHeightTiles:96,
    catalog:{camera,lod:lodConfigFromCamera(camera),units:[
      {id:"test-later-unit",age:2,pop:1,role:"Ranged"},
      {id:"test-other-unit",age:2,pop:1,role:"Melee"},
    ],unitIdByTypeIndex:["test-later-unit","test-other-unit"],buildings:[],buildingIdByTypeIndex:[],resources:[],architectureSets:["Hearth-Timber"]},
  });
}
function snapshot(tick:number,typeIndex:number):RenderSnapshot {
  return {tick,entities:[{slot:0,owner:0,typeIndex,posX:48*SCALE,posY:48*SCALE,hp:50,hpMax:50,flags:0,facing:0,cooldownTicks:0}],buildings:[],resources:[],playerCivIndex:[0]};
}
afterEach(()=>vi.restoreAllMocks());
describe("lazy active-only LOD geometry",()=>{
  it("keeps offscreen units in the snapshot and reveals them immediately on a camera-only pan",()=>{
    const r=makeRenderer();
    try{
      const batches=(r as unknown as {unitBatches:Map<string,BatchProbe>}).unitBatches;
      const one=batches.get("test-later-unit")!;
      const frame=snapshot(1,0);
      frame.entities[0]!.posX=80*SCALE; frame.entities[0]!.posY=80*SCALE;
      r.cameraController.setZoomTiles(25);
      r.cameraController.jumpToWorld(20,20);
      r.applySnapshot(frame,true);
      r.render(16);
      expect(one.opaque.count).toBe(0);
      expect(frame.entities).toHaveLength(1);
      r.cameraController.jumpToWorld(80,80);
      r.render(16);
      expect(one.opaque.count).toBe(1);
      expect(one.lodSource).toBe(one.kit.close);
    }finally{r.dispose();}
  });
  it("does not reallocate dormant geometries and updates a newly active batch at the same zoom",()=>{
    const r=makeRenderer();
    try{
      const batches=(r as unknown as {unitBatches:Map<string,BatchProbe>}).unitBatches;
      const one=batches.get("test-later-unit")!,two=batches.get("test-other-unit")!;
      const untouched=two.opaque.geometry;
      r.cameraController.setZoomTiles(25);
      r.applySnapshot(snapshot(1,0),true);
      r.render(16);
      expect(one.lodSource).toBe(one.kit.close);
      expect(two.opaque.geometry).toBe(untouched);
      r.cameraController.setZoomTiles(78);
      r.render(16);
      expect(one.lodSource).toBe(one.kit.strategic);
      expect(two.opaque.geometry).toBe(untouched);
      r.applySnapshot(snapshot(2,1),true);
      r.render(16);
      expect(two.lodSource).toBe(two.kit.strategic);
      expect(two.opaque.count).toBe(1);
      expect(two.opaque.geometry.getAttribute("position").count).toBe(two.kit.strategic.getAttribute("position").count);
      expect(one.opaque.count).toBe(0);
    }finally{r.dispose();}
  });
});
