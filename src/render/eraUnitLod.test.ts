import {describe,expect,it,vi} from "vitest";
import {eraUnitLods,type EraUnitLodBatch} from "./eraUnitLod";
import type {LodTier,RenderSnapshot} from "./types";
import {IsometricRenderer} from "./IsometricRenderer";
import {Age1Environment} from "./terrain/Age1Environment";
import {lodConfigFromCamera} from "./renderConfig";
import {SCALE} from "../sim/math/fixed";
import units from "../../data/units.json";
import mercenaries from "../../data/mercenaries.json";
import type * as THREE from "three";

describe("painted era distance continuity",()=>{
  const row=(id:string,count=1,previous:LodTier="combat"):EraUnitLodBatch=>({id,count,previous,triangles:{close:300,combat:100,strategic:18}});
  it("keeps every later archetype's mesh on both sides of the old hard cuts at a normal drawing width",()=>{
    const roster=[...units.filter(u=>u.age>1),...mercenaries].map(u=>row(u.id));
    const at=(z:number)=>eraUnitLods(roster,1280/z,207000);
    expect([...at(29).values()].every(v=>v==="close")).toBe(true);
    expect(at(29)).toEqual(at(31));
    expect([...at(54).values()].every(v=>v==="combat")).toBe(true);
    expect(at(54)).toEqual(at(56));
    expect(at(56)).toEqual(at(78));
  });
  it("maintains real geometry at large population when allowed but bounds expensive dense meshes; tiny views still use a proxy",()=>{
    const roster=Array.from({length:12},(_,i)=>row("role"+i,100));
    expect([...eraUnitLods(roster,1280/56,207000).values()].every(v=>v==="combat")).toBe(true);
    const budget=77400,result=eraUnitLods(roster,1280/56,budget);
    const total=roster.reduce((sum,r)=>sum+r.count*r.triangles[result.get(r.id)!],0);
    expect(total).toBeLessThanOrEqual(budget);
    expect([...result.values()].some(v=>v==="combat")).toBe(true);
    expect([...eraUnitLods(roster,1280/56,126000).values()].every(v=>v==="combat")).toBe(true);
    expect([...eraUnitLods(roster,7,budget).values()].every(v=>v==="strategic")).toBe(true);
  });
  it("preserves actual per-instance animation streams and directional shadows at both old zoom boundaries",()=>{
    const mock=vi.spyOn(Age1Environment.prototype,"startLoad").mockResolvedValue();
    const ids=["bastion_swordsman","medium_ap_tank","assault_marine","attack_heli","singularity_avatar","singularity_colossus"];
    const camera={pitchDeg:45,zoomMinTiles:18,zoomDefaultTiles:36,zoomMaxTiles:78};
    const r=new IsometricRenderer({canvas:{} as HTMLCanvasElement,width:1280,height:720,quality:"high",mapWidthTiles:96,mapHeightTiles:96,catalog:{camera,lod:lodConfigFromCamera(camera),units:ids.map(id=>({id,age:12,pop:1,role:"Military"})),unitIdByTypeIndex:ids,buildings:[],buildingIdByTypeIndex:[],resources:[],architectureSets:["Hearth-Timber"]}});
    type Probe={lodSource:THREE.BufferGeometry;kit:{close:THREE.BufferGeometry;combat:THREE.BufferGeometry};opaque:THREE.InstancedMesh};
    const batches=(r as unknown as {unitBatches:Map<string,Probe>}).unitBatches;
    const snap:RenderSnapshot={tick:1,entities:ids.map((_,slot)=>({slot,owner:slot%2,typeIndex:slot,posX:(47+slot%3)*SCALE,posY:(47+Math.floor(slot/3))*SCALE,hp:100,hpMax:100,flags:0,facing:0,cooldownTicks:0})),buildings:[],resources:[],playerCivIndex:[0,0]};
    const at=(z:number)=>{r.cameraController.setZoomTiles(z);r.observeTick(snap);r.applySnapshot(snap,true);r.render(16);return ids.map(id=>batches.get(id)!);};
    try{r.cameraController.jumpToWorld(48,48);const a=at(29).map(b=>({geo:b.lodSource,pose:b.opaque.geometry.getAttribute("instanceMarch")}));
      const a2=at(31);for(const [i,b]of a2.entries()){expect(b.lodSource).toBe(a[i]!.geo);expect(b.opaque.geometry.getAttribute("instanceMarch")).toBe(a[i]!.pose);expect(b.opaque.castShadow).toBe(true);}
      const b=at(54).map(x=>x.lodSource);const b2=at(56);for(const [i,x] of b2.entries()){expect(x.lodSource).toBe(b[i]);expect(x.lodSource).toBe(x.kit.combat);expect(x.opaque.castShadow).toBe(true);}
      r.setTreeShadows(false);expect(r.getDisplaySettings().treeShadows).toBe(false);expect(r.getDisplaySettings().dynamicShadows).toBe(true);r.setDynamicShadows(false);expect(r.getPerfStats().shadowMapSize).toBe(0);r.setTreeShadows(true);expect(r.getDisplaySettings().treeShadows).toBe(false);r.setDynamicShadows(true);expect(r.getDisplaySettings().treeShadows).toBe(true);expect(r.getPerfStats().shadowMapSize).toBe(2048);r.setCinematicColorGrade(false);expect(r.getDisplaySettings().cinematicColorGrade).toBe(false);
    }finally{r.dispose();mock.mockRestore();}
  });
  it("uses a cheap shadow-camera-only crowd silhouette on Adaptive iPad with shared live streams and no stale slots",()=>{
    const mock=vi.spyOn(Age1Environment.prototype,"startLoad").mockResolvedValue();
    const id="synth_construct",camera={pitchDeg:45,zoomMinTiles:18,zoomDefaultTiles:36,zoomMaxTiles:78};
    const r=new IsometricRenderer({canvas:{} as HTMLCanvasElement,width:1280,height:720,quality:"auto_ipad",mapWidthTiles:96,mapHeightTiles:96,catalog:{camera,lod:lodConfigFromCamera(camera),units:[{id,age:18,pop:1,role:"Military"}],unitIdByTypeIndex:[id],buildings:[],buildingIdByTypeIndex:[],resources:[],architectureSets:["Hearth-Timber"]}});
    type Probe={lodSource:THREE.BufferGeometry;kit:{combat:THREE.BufferGeometry;strategic:THREE.BufferGeometry};opaque:THREE.InstancedMesh;shadowProxy?:THREE.InstancedMesh};
    const batches=(r as unknown as {unitBatches:Map<string,Probe>}).unitBatches;
    const frame=(tick:number,n:number):RenderSnapshot=>({tick,entities:Array.from({length:n},(_,slot)=>({slot,owner:slot%2,typeIndex:0,posX:(42+slot%20*.55)*SCALE,posY:(42+Math.floor(slot/20)*.55)*SCALE,hp:100,hpMax:100,flags:0,facing:0,cooldownTicks:0})),buildings:[],resources:[],playerCivIndex:[0,0]});
    const at=(z:number,n:number,tick:number)=>{r.cameraController.setZoomTiles(z);const snap=frame(tick,n);r.observeTick(snap);r.applySnapshot(snap,true);r.render(16);return batches.get(id)!;};
    try{r.cameraController.jumpToWorld(48,48);const batch=at(54,200,1),shadow=batch.shadowProxy!;
      expect(batch.lodSource).toBe(batch.kit.combat);expect(batch.opaque.castShadow).toBe(false);expect(shadow.castShadow).toBe(true);expect(shadow.count).toBe(batch.opaque.count);
      expect(shadow.layers.test(r.cameraController.camera.layers)).toBe(false);expect(shadow.geometry.index!.array).toBe(batch.kit.strategic.index!.array);
      expect(shadow.instanceMatrix).toBe(batch.opaque.instanceMatrix);expect(shadow.geometry.getAttribute("instanceMarch")).toBe(batch.opaque.geometry.getAttribute("instanceMarch"));
      const next=at(56,300,2);expect(next.lodSource).toBe(next.kit.combat);expect(next.shadowProxy).toBe(shadow);expect(shadow.count).toBe(next.opaque.count);expect(shadow.instanceMatrix).toBe(next.opaque.instanceMatrix);
      expect(shadow.geometry.getAttribute("instancePlanar")).toBe(next.opaque.geometry.getAttribute("instancePlanar"));
      r.setDynamicShadows(false);r.render(16);expect(shadow.count).toBe(0);expect(shadow.visible).toBe(false);
      r.setDynamicShadows(true);r.render(16);expect(shadow.count).toBe(next.opaque.count);
      at(56,0,3);expect(shadow.count).toBe(0);expect(shadow.visible).toBe(false);
    }finally{r.dispose();mock.mockRestore();}
  });

});
