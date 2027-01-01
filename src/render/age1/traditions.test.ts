import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../sim/data/registry";
import { SCALE } from "../../sim/math/fixed";
import { applyFogToSnapshot } from "../visibleSnapshot";
import { catalogFromRegistry } from "../renderConfig";
import type { SnapshotBuilding, RenderSnapshot } from "../types";
import { buildAge1BuildingKit } from "./buildings";
import { buildingFinish } from "./structuralDamage";
import { HearthFireLayer } from "./hearthFire";
import { EMBLEM_IDS } from "./emblems";
import { HOMELAND } from "./traditions";
import { triangleCount } from "./geometry";

const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(file=>[
  file.slice(0,-5),JSON.parse(readFileSync("data/"+file,"utf8")) as unknown,
])) as unknown as DataBundleInput);
const catalog=catalogFromRegistry(registry);
const home: SnapshotBuilding={
  slot:0,owner:0,typeIndex:catalog.buildingIdByTypeIndex.indexOf("home_base"),
  tileX:4,tileY:7,hp:100,hpMax:100,flags:0,buildProgress:SCALE,
};
function frame(...buildings:SnapshotBuilding[]):RenderSnapshot {
  return {tick:1,buildings,entities:[],resources:[],playerCivIndex:[0,1]};
}

describe("Hearth traditions, repair and fires",()=>{
  it("maps fifteen original banners to game portraits and six distinct roof profiles",()=>{
    expect(new Set(EMBLEM_IDS)).toEqual(new Set(registry.civilizations.map(c=>c.id)));
    expect(new Set(Object.values(HOMELAND).map(s=>s.vent)).size).toBe(6);
    for(const {architecture_set:region,id} of registry.civilizations) {
      expect(HOMELAND).toHaveProperty(region);
      const image=readFileSync("public/assets/age1/regions/"+id+".webp");
      expect(image.subarray(8,12).toString()).toBe("WEBP");
      expect(image.byteLength).toBeLessThan(65536);
    }
    for (const key of Object.keys(HOMELAND) as (keyof typeof HOMELAND)[]) {
      const fresh=buildAge1BuildingKit("home_base",4,4,"complete",key);
      const fallen=buildAge1BuildingKit("home_base",4,4,"damaged",key);
      expect(triangleCount(fresh.combat)).toBeLessThan(triangleCount(fresh.close));
      for(const stage of ["close","combat"] as const) {
        expect(fresh[stage].boundingBox!.max.y).toBeGreaterThan(HOMELAND[key].vent-.32);
        const intact=fresh[stage].getAttribute("position");
        const burned=fallen[stage].getAttribute("position");
        let collapse=0;
        for(let i=0;i<intact.count;i++)collapse=Math.max(collapse,intact.getY(i)-burned.getY(i));
        expect(collapse).toBeGreaterThan(.31);
        expect(fallen[stage].boundingBox!.max.x-fallen[stage].boundingBox!.min.x).toBeLessThan(5.15);
      }
    }
  });

  it("encodes damage without changing the banner or darkening a construction site",()=>{
    for (let i=1;i<=15;i++) {
      expect(buildingFinish(home,i)).toBe(i);
      expect(buildingFinish({...home,hp:25},i)).toBe(i+.375);
      expect(buildingFinish({...home,hp:1,buildProgress:100},i)).toBe(i);
      expect(Math.floor(buildingFinish({...home,hp:-1},i))).toBe(i);
    }
  });

  it("lights only completed visible halls and clears shader data on fog loss",()=>{
    const layer=new HearthFireLayer("high");
    const {uLitPits,uPits,uPulse}=layer.radiance;
    const rival={...home,slot:4,owner:1};
    layer.applySnapshot(frame({...rival,buildProgress:SCALE-1}),catalog);
    expect(uLitPits.value).toBe(0);
    layer.applySnapshot(frame(rival),catalog);
    expect(uLitPits.value).toBe(1);
    const transform=new THREE.Matrix4();
    (layer.group.children[0] as THREE.InstancedMesh).getMatrixAt(0,transform);
    expect(uPits.value[0]!.x).toBeCloseTo(transform.elements[12],5);
    expect(uPits.value[0]!.z).toBeCloseTo(transform.elements[14],5);
    layer.update(.08);
    expect(uPulse.value).toBeGreaterThan(1);
    layer.applySnapshot(applyFogToSnapshot(frame(rival),new Uint8Array(64*64),64,0),catalog);
    expect(uLitPits.value).toBe(0);
    expect(uPits.value.every(p=>p.lengthSq()===0)).toBe(true);
    layer.dispose();
  });

  it("anchors industrial civic steam to the two actual age-nine chimneys, not a primitive pit",()=>{
    const layer=new HearthFireLayer("high"),counts=()=>layer.group.children.map(o=>(o as THREE.InstancedMesh).count);
    const industrial={...home,ownerAge:9};
    layer.applySnapshot(frame(industrial),catalog);expect(counts()).toEqual([0,0,2]);
    const transform=new THREE.Matrix4(),steam=layer.group.children[2] as THREE.InstancedMesh;
    steam.getMatrixAt(0,transform);expect(transform.elements[12]).toBeCloseTo(home.tileX+2-1.30);expect(transform.elements[13]).toBeCloseTo(3.257);expect(transform.elements[14]).toBeCloseTo(home.tileY+2-1.01);
    steam.getMatrixAt(1,transform);expect(transform.elements[12]).toBeCloseTo(home.tileX+2+1.30);
    layer.applySnapshot(frame({...industrial,ownerAge:10}),catalog);expect(counts()).toEqual([0,0,0]);
    layer.applySnapshot(applyFogToSnapshot(frame({...industrial,owner:1}),new Uint8Array(64*64),64,0),catalog);expect(counts()).toEqual([0,0,0]);
    layer.dispose();
  });
  it("shares the smoke batch for finished, visible wonders and limits exhaust to the old steam works",()=>{
    const layer=new HearthFireLayer("high");
    const smoke=layer.group.children[2] as THREE.InstancedMesh;
    const at=(slot:number,id:string,ownerAge:number):SnapshotBuilding=>({
      ...home,slot,owner:1,tileX:slot*6,tileY:12,ownerAge,typeIndex:catalog.buildingIdByTypeIndex.indexOf(id),
    });
    const core=at(1,"wonder_singularity_core",18),aqueduct=at(2,"wonder_grand_aqueduct",5);
    const plant=at(3,"power_plant",12),foundry=at(4,"armor_foundry",11),forge=at(5,"war_crucible",4);
    const captured=frame(core,aqueduct,plant,foundry,forge);
    layer.applySnapshot(captured,catalog);
    expect(layer.drawCalls()).toBe(1);
    expect(smoke.count).toBe(7);
    const transform=new THREE.Matrix4();
    smoke.getMatrixAt(0,transform);
    expect(transform.elements[13]).toBeCloseTo(3.48);
    expect(transform.elements[5]).toBe(3);
    smoke.getMatrixAt(1,transform);
    expect(transform.elements[5]).toBe(4);
    layer.applySnapshot(frame({...core,buildProgress:SCALE-1},{...aqueduct,hp:0},
      {...plant,ownerAge:13},{...foundry,ownerAge:13},{...forge,ownerAge:5}),catalog);
    expect(smoke.count).toBe(0);
    layer.applySnapshot(applyFogToSnapshot(captured,new Uint8Array(64*64),64,0),catalog);
    expect(layer.drawCalls()).toBe(0);
    layer.dispose();
  });
  it("smoulders before ignition, stops after repair and conceals enemy fires in fog",()=>{
    const layer=new HearthFireLayer("high");
    const rival={...home,owner:1,slot:2,hp:19,typeIndex:catalog.buildingIdByTypeIndex.indexOf("dwelling")};
    const counts=()=>layer.group.children.map(o=>(o as THREE.InstancedMesh).count);
    layer.applySnapshot(frame(home),catalog);
    expect(counts()).toEqual([1,1,1]);
    layer.applySnapshot(frame({...home,hp:61}),catalog);
    expect(counts()).toEqual([1,1,2]);
    layer.applySnapshot(frame({...home,hp:21}),catalog);
    expect(counts()).toEqual([1,3,2]);
    layer.applySnapshot(frame(home),catalog);
    expect(counts()).toEqual([1,1,1]);
    layer.applySnapshot(frame(rival),catalog);
    expect(counts()).toEqual([0,2,1]);
    layer.applySnapshot(applyFogToSnapshot(frame(rival),new Uint8Array(64*64),64,0),catalog);
    expect(counts()).toEqual([0,0,0]);
    layer.applySnapshot(frame(...Array.from({length:130},(_,i)=>({...rival,slot:i})),
      ...Array.from({length:8},(_,i)=>({...home,slot:i+130}))),catalog);
    expect(counts()[0]).toBe(8);
    for(const child of layer.group.children as THREE.InstancedMesh[])expect(child.count).toBeLessThanOrEqual(child.instanceMatrix.count);
    layer.dispose();
  });
});
