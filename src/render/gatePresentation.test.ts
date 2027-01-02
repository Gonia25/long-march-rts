import {describe,expect,it,vi} from "vitest";
import {readFileSync} from "node:fs";
import {BufferAttribute,InstancedMesh} from "three";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../sim/data/registry";
import {SCALE} from "../sim/math/fixed";
import {BuildingActivity} from "../sim/world/buildingActivity";
import {catalogFromRegistry} from "./renderConfig";
import {GatePresentation,GATE_SECONDS,GATE_SHIFT,gateOpenness,GATE_MOTION} from "./gatePresentation";
import {buildEraBuilding,retainedStyle} from "./era2/architecture";
import {createAge1BuildingMaterial} from "./age1/material";
import {createEraBuildingMaterial,createGateMaterial,eraDepth} from "./era2/masonryMaterial";
import {IsometricRenderer} from "./IsometricRenderer";
import {Age1Environment} from "./terrain/Age1Environment";
import type {RenderSnapshot,SnapshotBuilding} from "./types";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const catalog=catalogFromRegistry(registry),gateType=catalog.buildingIdByTypeIndex.indexOf("wall_gate");
const gate:SnapshotBuilding={slot:8,owner:0,ownerAge:5,typeIndex:gateType,flags:1,tileX:48,tileY:48,hp:100,hpMax:100,buildProgress:SCALE};
const packet=(tick:number,open=false,buildings=[gate],legacy=false):RenderSnapshot=>({tick,entities:[],buildings,resources:[],playerCivIndex:[0],...(!legacy?{buildingActivity:Int32Array.from(open?[8,BuildingActivity.GateOpen,0]:[])}:{})});
describe("native gate-only decorative leaf pose",()=>{
 it("tracks true visible open/close state, smooth interruption, first seen, reuse and old stream fail-closed",()=>{
  const t=new GatePresentation();t.observe(packet(0),catalog,0);expect(t.pose(8)).toEqual([0,0,0]);t.dirty.clear();
  t.observe(packet(1,true),catalog,1);const opening=t.pose(8);expect(gateOpenness(opening,1+GATE_SECONDS/2)).toBeCloseTo(.5,8);
  t.observe(packet(2,false),catalog,1+GATE_SECONDS/2);expect(t.pose(8)[0]).toBeCloseTo(.5,8);expect(t.pose(8)[1]).toBe(0);
  expect(gateOpenness(t.pose(8),2)).toBe(0);t.dirty.clear();t.observe(packet(3),catalog,2);expect(t.dirty.size).toBe(0);
  t.observe(packet(4,true,[]),catalog,2.1);expect(t.pose(8)).toEqual([0,0,0]);
  t.observe(packet(5,true,[{...gate,owner:1}]),catalog,3);expect(t.pose(8)).toEqual([1,1,3]);
  t.observe(packet(6,false,[{...gate,owner:1}],true),catalog,4);expect(t.pose(8)).toEqual([0,0,4]);
  t.reset();t.observe(packet(10,true,[{...gate,hp:0}]),catalog,0);expect(t.pose(8)).toEqual([0,0,0]);
 });
 it("keeps all regional gate leaves inside original lot and every triangle rigidly tagged across ages/LOD",()=>{
  const traditions=["Hearth-Timber","Obsidian-Industrial","Ashlar-Imperial","Steppe-Nomad","Maritime-Brass","Luminous-Cyber"] as const;
  for(const region of traditions)for(let age=2;age<=18;age++){
   const k=buildEraBuilding("wall_gate",3,1,region,undefined,retainedStyle("wall_gate",age));
   for(const g of [k.close,k.combat]){
    const p=g.getAttribute("position"),side=g.getAttribute("gateLeafSide");
    expect(side.count).toBe(p.count);const groups=new Set(side.array);expect(groups).toEqual(new Set([0,-1,1]));
    for(let i=0;i<p.count;i++){
     const x=p.getX(i)+side.getX(i)*GATE_SHIFT;
     expect(Math.abs(x)).toBeLessThanOrEqual(1.50001);
     expect(Math.abs(p.getZ(i))).toBeLessThanOrEqual(.50001);
    }
    const idx=g.index!;for(let i=0;i<idx.count;i+=3){const a=side.getX(idx.getX(i));expect(side.getX(idx.getX(i+1))).toBe(a);expect(side.getX(idx.getX(i+2))).toBe(a);}
    expect(g.userData.shadowCount).toBeGreaterThan(0);
   }
   k.close.dispose();k.combat.dispose();
  }
  const ordinary=buildEraBuilding("granary_silo",2,2,"Hearth-Timber",undefined,4);expect(ordinary.close.hasAttribute("gateLeafSide")).toBe(false);ordinary.close.dispose();ordinary.combat.dispose();
 });
 it("shares masonry uniforms without changing ordinary shader; matches local gate color and shadow code",()=>{
  const base=createAge1BuildingMaterial(),m=createEraBuildingMaterial(base,"/"),g=createGateMaterial(m);
  expect(g.uniforms).toBe(m.uniforms);expect(g.vertexShader).toContain(GATE_MOTION);expect(m.vertexShader).not.toContain("gateLeafSide");
  const d=eraDepth(g,true),staticGate=eraDepth(g,false);expect(d.customProgramCacheKey()).not.toBe(staticGate.customProgramCacheKey());
  const shader={uniforms:{},vertexShader:"#include <begin_vertex>",fragmentShader:""};d.onBeforeCompile(shader as never,{} as never);
  expect(shader.vertexShader).toContain(GATE_MOTION);expect(shader.vertexShader).toContain("instanceGatePose");
  g.dispose();m.dispose();base.dispose();
 });
 it("updates gate-only instance range without rebuilding scenery and preserves it over LOD",()=>{
  const load=vi.spyOn(Age1Environment.prototype,"startLoad").mockResolvedValue();
  const r=new IsometricRenderer({canvas:{} as HTMLCanvasElement,width:1280,height:720,quality:"low",mapWidthTiles:96,mapHeightTiles:96,catalog,registry});
  const priv=r as unknown as {buildingBatches:Map<string,{opaque:InstancedMesh}>};
  const get=()=>Array.from(priv.buildingBatches.values()).find(b=>b.opaque.geometry.hasAttribute("gateLeafSide"))!.opaque;
  try{
   r.cameraController.jumpToWorld(48,48);r.cameraController.setZoomTiles(18);
   r.observeTick(packet(0));r.applySnapshot(packet(0));r.render(16);
   const mesh=get(),attr=mesh.geometry.getAttribute("instanceGatePose") as BufferAttribute,version=attr.version;
   expect(attr.getY(0)).toBe(0);
   const opened=packet(1,true);r.observeTick(opened);r.applySnapshot(opened);r.render(16);
   expect(get()).toBe(mesh);expect(attr.getY(0)).toBe(1);expect(attr.version).toBeGreaterThan(version);
   r.cameraController.setZoomTiles(68);r.render(16);expect(get().geometry.getAttribute("instanceGatePose")).toBe(attr);
   const closed=packet(2);r.observeTick(closed);r.applySnapshot(closed);r.render(16);expect(attr.getY(0)).toBe(0);
  }finally{r.dispose();load.mockRestore();}
 });
});
