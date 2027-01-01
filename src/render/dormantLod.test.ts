import { afterEach, describe, expect, it, vi } from "vitest";
import type * as THREE from "three";
import { IsometricRenderer } from "./IsometricRenderer";
import { Age1Environment } from "./terrain/Age1Environment";
import { lodConfigFromCamera } from "./renderConfig";
import type { RenderSnapshot } from "./types";
import { EntityFlag } from "../sim/worldState";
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
      {id:"bastion_swordsman",age:6,pop:1,role:"Melee"},
    ],unitIdByTypeIndex:["test-later-unit","test-other-unit","bastion_swordsman"],buildings:[],buildingIdByTypeIndex:[],resources:[],architectureSets:["Hearth-Timber"]},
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
  it("reuses team streams until a placement changes hands, order or concealment",()=>{
    const r=makeRenderer();
    try {
      const batches=(r as unknown as {unitBatches:Map<string,BatchProbe>}).unitBatches;
      const one=batches.get("test-later-unit")!;
      const place=(tick:number,owners:number[],hidden=false)=>{
        const snap=snapshot(tick,0);
        snap.entities=owners.map((owner,slot)=>({...snap.entities[0]!,slot,owner,flags:hidden?EntityFlag.Stealthed:0}));
        r.applySnapshot(snap,true);
        return (hidden?one.stealth:one.opaque).geometry.getAttribute("instanceTeamColor") as THREE.InstancedBufferAttribute;
      };
      r.cameraController.jumpToWorld(48,48);
      const rows=Array.from({length:40},(_,i)=>i%2);
      const tint=place(1,rows),first=tint.version;
      const red=Array.from(tint.array.slice(3,6));
      const blue=Array.from(tint.array.slice(0,3));
      expect(red).not.toEqual(blue);
      expect(place(2,rows).version).toBe(first);
      // A second camera placement can happen before the first upload.
      expect(place(3,[1]).version).toBeGreaterThan(first);
      expect(tint.updateRanges[0]?.count).toBe(120);
      expect(Array.from(tint.array.slice(0,3))).toEqual(red);
      const hidden=place(4,[0],true);
      expect(Array.from(hidden.array.slice(0,3))).toEqual(blue);
      expect(hidden).not.toBe(tint);
      place(5,rows);
      expect(Array.from(tint.array.slice(0,3))).toEqual(blue);
    }finally{r.dispose();}
  });
  it("updates moving joints even with a clean root, and rewrites a turned or reassigned slot",()=>{
    const r=makeRenderer();
    try {
      const batches=(r as unknown as {unitBatches:Map<string,BatchProbe>}).unitBatches;
      r.cameraController.jumpToWorld(48,48);
      const place=(tick:number,x:number,yaw:number)=>{
        const s=snapshot(tick,2),e=s.entities[0]!;
        e.posX=x*SCALE;
        e.facing=yaw*SCALE;
        r.observeTick(s);
        r.applySnapshot(s,true);
        r.render(16);
      };
      place(1,48,0);
      const mesh=batches.get("bastion_swordsman")!.opaque;
      const root=mesh.geometry.getAttribute("instancePlanar") as THREE.InstancedBufferAttribute;
      const joints=mesh.geometry.getAttribute("instanceMarch") as THREE.InstancedBufferAttribute;
      const initial=root.version,pose=joints.version;
      root.clearUpdateRanges();
      place(2,48,0);
      expect(root.version).toBe(initial);
      expect(root.updateRanges).toHaveLength(0);
      expect(joints.version).toBeGreaterThan(pose);
      place(3,48,.4);
      expect(root.version).toBeGreaterThan(initial);
      expect(root.getX(0)).not.toBeCloseTo(0);
      r.cameraController.setZoomTiles(76);
      place(4,49,.4);
      expect(mesh.geometry.getAttribute("instancePlanar")).toBe(root);
      expect(root.getZ(0)).toBe(49);
      expect(mesh.instanceMatrix.array[12]).toBe(49);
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
