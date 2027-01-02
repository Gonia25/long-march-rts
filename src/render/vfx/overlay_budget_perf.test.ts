import * as THREE from "three";
import {describe,expect,it} from "vitest";
import { SCALE } from "../../sim/math/fixed";
import type { RenderSnapshot, RenderCatalog, SnapshotEntity, SnapshotBuilding } from "../types";
import { VfxLayer } from "./vfxLayer";

describe("exact overlay budget short-circuit",()=>{
  it("keeps the first 512 bars, late selected rings and the first 256 scaffold posts",()=>{
    const layer=new VfxLayer(false);
    const catalog={unitIdByTypeIndex:["clubman"],units:[{id:"clubman"}],buildingIdByTypeIndex:["dwelling"],buildings:[{id:"dwelling",footprintW:2,footprintH:2}]} as unknown as RenderCatalog;
    layer.setCatalog(catalog);
    try {
      const entities:SnapshotEntity[]=Array.from({length:1000},(_,slot)=>({slot,owner:0,typeIndex:0,posX:slot*SCALE,posY:SCALE,
        hp:10,hpMax:100,facing:0,flags:0}));
      const buildings:SnapshotBuilding[]=Array.from({length:300},(_,slot)=>({slot,owner:0,typeIndex:0,tileX:slot,tileY:3,
        hp:10,hpMax:100,buildProgress:SCALE/2,flags:0}));
      const frame:RenderSnapshot={tick:1,entities,buildings,resources:[],playerCivIndex:[]};
      layer.setSelection({units:[999],buildings:[299]});
      layer.ingest(frame);
      const rings=layer.group.children[2] as THREE.InstancedMesh;
      const bars=layer.group.children[3] as THREE.InstancedMesh;
      const fill=layer.group.children[4] as THREE.InstancedMesh;
      const scaffold=layer.group.children[7] as THREE.InstancedMesh;
      expect([rings.count,bars.count,fill.count,scaffold.count]).toEqual([2,512,512,256]);
      const m=new THREE.Matrix4();
      rings.getMatrixAt(0,m);expect(m.elements[12]).toBe(999);
      rings.getMatrixAt(1,m);expect(m.elements[12]).toBe(300);
      bars.getMatrixAt(0,m);expect(m.elements[12]).toBe(0);
      bars.getMatrixAt(511,m);expect(m.elements[12]).toBe(511);
      scaffold.getMatrixAt(255,m);expect(m.elements[12]).toBeCloseTo(64.85);
      layer.setSelection({units:[],buildings:[]});
      layer.ingest({...frame,tick:2,entities:[],buildings:[]});
      expect([rings.count,bars.count,fill.count,scaffold.count]).toEqual([0,0,0,0]);
    } finally {layer.dispose();}
  });
});


describe("unchanged camera-aligned overlay uploads",()=>{
 it("keeps exact sign matrices and skips only redundant uploads, with camera, heal and empty rebuild invalidation",()=>{
  const layer=new VfxLayer(false),catalog={unitIdByTypeIndex:["clubman"],units:[{id:"clubman"}],buildingIdByTypeIndex:[],buildings:[]} as unknown as RenderCatalog;
  layer.setCatalog(catalog);const camera=new THREE.OrthographicCamera(-12,12,12,-12,.1,80);camera.position.set(6,10,8);camera.lookAt(1,0,1);camera.updateMatrixWorld();
  const entities:SnapshotEntity[]=Array.from({length:512},(_,slot)=>({slot,owner:0,typeIndex:0,posX:(slot%40)*SCALE,posY:Math.floor(slot/40)*SCALE,hp:30,hpMax:100,facing:0,flags:0}));
  const frame:RenderSnapshot={tick:1,entities,buildings:[],resources:[],playerCivIndex:[]};
  const bars=layer.group.children[3] as THREE.InstancedMesh,fill=layer.group.children[4] as THREE.InstancedMesh;
  const state=()=>[bars,fill].map(m=>({data:Array.from(m.instanceMatrix.array.slice(0,m.count*16)),version:m.instanceMatrix.version,count:m.count,ranges:m.instanceMatrix.updateRanges.map(x=>({...x}))}));
  try{layer.ingest(frame);layer.update(0,camera);const original=state();for(let i=0;i<60;i++)layer.update(0,camera);expect(state()).toEqual(original);
   camera.position.set(8,10,6);camera.lookAt(1,0,1);camera.updateMatrixWorld();layer.update(0,camera);const turned=state();expect(turned[0]!.version).toBe(original[0]!.version+1);expect(turned[0]!.data).not.toEqual(original[0]!.data);layer.update(0,camera);expect(state()).toEqual(turned);
   layer.ingest({...frame,tick:2,entities:entities.map((e,i)=>i===0?{...e,hp:70}:e)});layer.update(0,camera);const healed=state();expect(healed[1]!.data).not.toEqual(turned[1]!.data);layer.update(0,camera);expect(state()).toEqual(healed);
   layer.resetPlayback();layer.ingest({...frame,tick:3,entities:[]});layer.update(0,camera);expect([bars.count,fill.count]).toEqual([0,0]);
  }finally{layer.dispose();}
 });
});
