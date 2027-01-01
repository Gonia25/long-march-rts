import {describe,expect,it} from "vitest";
import * as THREE from "three";
import {buildAge1BuildingKit} from "./buildings";
import {VillageDressingLayer} from "./villageDressing";
import type {RenderCatalog,RenderSnapshot} from "../types";
import {SCALE} from "../../sim/math/fixed";
const map={width:64,height:64,tiles:new Uint8Array(4096),elevation:new Uint8Array(4096),occupied:new Uint8Array(4096)};
const catalog={buildingIdByTypeIndex:["home_base"],buildings:[{id:"home_base",footprintW:4,footprintH:4}]} as unknown as RenderCatalog;
const frame=(age:number):RenderSnapshot=>({tick:age,entities:[],resources:[],playerCivIndex:[],buildings:[{slot:0,owner:0,typeIndex:0,tileX:24,tileY:24,hp:500,hpMax:500,flags:0,buildProgress:SCALE,ownerAge:age}]});
describe("first two dawn craft evolutions",()=>{
  it("keeps Primal byte-identical and all real geometry, hearth anchors and trim topology unchanged while agriculture and copper get distinct finishes",()=>{
    for(const id of ["home_base","dwelling"]){
      const w=id==="home_base"?4:2;
      const kits=[buildAge1BuildingKit(id,w,w),...([1,2,3].map(age=>buildAge1BuildingKit(id,w,w,"complete","Hearth-Timber",true,age)))];
      for(const lod of ["close","combat"] as const){
        const [base,primal,agriculture,copper]=kits.map(k=>k[lod]) as [THREE.BufferGeometry,THREE.BufferGeometry,THREE.BufferGeometry,THREE.BufferGeometry];
        for(const name of Object.keys(base.attributes))expect(base.getAttribute(name).array).toEqual(primal.getAttribute(name).array);
        for(const g of [agriculture,copper]){expect(g.getAttribute("position").array).toEqual(base.getAttribute("position").array);expect(g.index!.array).toEqual(base.index!.array);expect(g.boundingBox).toEqual(base.boundingBox);}
        expect(agriculture.getAttribute("color").array).not.toEqual(base.getAttribute("color").array);
        expect(copper.getAttribute("color").array).not.toEqual(agriculture.getAttribute("color").array);
      }
      for(const kit of kits)for(const g of new Set(Object.values(kit)))g.dispose();
    }
  });
  it("changes the existing visible huts' materials as their owner advances, with no different location or active draw count",()=>{
    const m=new THREE.MeshBasicMaterial(),layer=new VillageDressingLayer(m,"low");layer.setMapView(map);
    try{
      layer.applySnapshot(frame(1),catalog);const locations=structuredClone(layer.huts()),count=layer.drawCalls();
      expect(count).toBeGreaterThan(0);
      for(const age of [2,3]){
        layer.applySnapshot(frame(age),catalog);expect(layer.huts()).toEqual(locations);expect(layer.drawCalls()).toBe(count);
      }
      expect(layer.group.children.filter(o=>o.visible)).toHaveLength(count);
      layer.applySnapshot(frame(4),catalog);expect(layer.drawCalls()).toBe(0);
    }finally{layer.dispose();m.dispose();}
  });
});
