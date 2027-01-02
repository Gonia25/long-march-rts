import {readFileSync} from "node:fs";
import {describe,expect,it,vi} from "vitest";
import {Group,OrthographicCamera,Matrix4} from "three";
import {SpectacleLayer,type SpectacleKind} from "./spectacle";
import {VfxLayer} from "./vfxLayer";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../sim/data/registry";
import {presentation} from "../../sim/data/presentation";
import {catalogFromRegistry} from "../renderConfig";
import {SCALE} from "../../sim/math/fixed";
import type {RenderSnapshot,SnapshotEntity,SnapshotBuilding} from "../types";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>
  [name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
const cat=catalogFromRegistry(registry);
const camera=()=>{
  const lens=new OrthographicCamera(-12,12,12,-12,.1,80);
  lens.position.set(6,15,12);lens.lookAt(6,0,6);lens.updateMatrixWorld();return lens;
};
const frame=(tick:number,entities:SnapshotEntity[]=[],buildings:SnapshotBuilding[]=[],contacts:number[]=[]):RenderSnapshot=>({
  tick,entities,buildings,contacts:Int32Array.from(contacts),playerCivIndex:[0,1],resources:[],
  confirmedDeaths:new Set(),destroyedBuildings:new Set(),slingReleases:[],
});
function layer(){
  const vfx=new VfxLayer(false);
  vfx.setCatalog(cat);vfx.setProfiles(presentation(registry));return vfx;
}
describe("fictional spectacle presentation",()=>{
  it.each([false,true])("keeps all effect families in bounded draw batches, finite, and retires persistent art (low=%s)",low=>{
    const group=new Group(), art=new SpectacleLayer(group,low), cam=camera();
    try{
      const names:SpectacleKind[]=["silo","orbital","stealth","harbinger"];
      for(const kind of names)art.start({kind,x:6,z:6,reach:kind==="silo"?4:1.5,seed:77});
      expect(art.activeCount).toBe(4);
      art.start({kind:"stealth",x:6,z:6,reach:.5,seed:3});expect(art.activeCount).toBe(4);
      for(let elapsed=0;elapsed<5;elapsed+=.05){
        art.step(.05,cam);
        expect(art.mesh.count).toBeLessThanOrEqual(512);
        expect(art.arcMesh.geometry.drawRange.count).toBeLessThanOrEqual(640);
        expect(art.glowMesh.count).toBeLessThanOrEqual(320);
        const m=new Matrix4();
        for(let i=0;i<art.mesh.count;i++){art.mesh.getMatrixAt(i,m);expect(m.elements.every(Number.isFinite)).toBe(true);}
        if(elapsed<1)expect(art.mesh.count).toBeGreaterThan(0);
        if(elapsed>4.9){expect(art.activeCount).toBe(0);expect(art.mesh.visible).toBe(false);expect(art.arcMesh.visible).toBe(false);expect(art.glowMesh.visible).toBe(false);}
      }
      expect(group.children).toHaveLength(3);
      art.start({kind:"silo",x:6,z:6,reach:4,seed:77});art.step(.3,cam);art.reset();
      expect(art.mesh.count).toBe(0);expect(art.arcMesh.geometry.drawRange.count).toBe(0);
    }finally{art.dispose();expect(group.children).toHaveLength(0);}
  });
  it("has four distinct animated art profiles and the Silo holds a readable multi-second crown before retiring",()=>{
    const group=new Group(), art=new SpectacleLayer(group,false), cam=camera();
    const profiles:unknown[]=[];
    try{
      for(const kind of ["silo","orbital","stealth","harbinger"] as const){
        art.reset();art.start({kind,x:6,z:6,reach:2,seed:77});art.step(1.7,cam);
        profiles.push({count:art.mesh.count,arc:art.arcMesh.geometry.drawRange.count,
          colors:Array.from(art.mesh.instanceColor!.array.slice(0,art.mesh.count*3)),
          matrix:Array.from(art.mesh.instanceMatrix.array.slice(0,art.mesh.count*16))});
      }
      expect(new Set(profiles.map(v=>JSON.stringify(v))).size).toBe(4);
      art.reset();art.start({kind:"silo",x:6,z:6,reach:4,seed:77});art.step(2.5,cam);
      const alpha=()=>{const p=art.mesh.geometry.getAttribute("puffData");let max=0;for(let i=0;i<art.mesh.count;i++)max=Math.max(max,p.getX(i));return max;};
      expect(alpha()).toBeGreaterThan(.6);
      art.step(1.9,cam);expect(art.activeCount).toBe(1);expect(alpha()).toBeLessThan(.25);
      art.step(.5,cam);expect(art.activeCount).toBe(0);
    }finally{art.dispose();}
  });
  it("only starts for newly visible confirmed field observations, including repeated packet history",()=>{
    const vfx=layer(),start=vi.spyOn(SpectacleLayer.prototype,"start"),cam=camera();
    try{
      vfx.ingest(frame(1),false);vfx.update(16,cam);
      const events=[{kind:"gale" as const,tick:2,x:6,y:6,radius:3},{kind:"gale" as const,tick:2,x:7,y:6,radius:3},{kind:"gale" as const,tick:2,x:5,y:6,radius:3},{kind:"warhead" as const,tick:2,x:120,y:120,radius:4},{kind:"warhead" as const,tick:2,x:6,y:6,radius:4}];
      vfx.ingest({...frame(2),impacts:events},false);vfx.update(16,cam);
      expect(start).toHaveBeenCalledTimes(1);expect(start.mock.calls[0]![0]).toMatchObject({kind:"silo",reach:4,x:6,z:6});
      vfx.ingest({...frame(2),impacts:events});vfx.ingest({...frame(3),impacts:events},false);
      expect(start).toHaveBeenCalledTimes(1);
      const flare={kind:"flare" as const,tick:4,x:5,y:5,radius:4};
      vfx.ingest({...frame(4),impacts:[flare]},false);
      expect(start).toHaveBeenCalledTimes(2);expect(start.mock.calls[1]![0].kind).toBe("harbinger");
    }finally{start.mockRestore();vfx.dispose();}
  });
  it.each(["orbital_bomber","stealth_bomber"])("requires an actual paired visible damage observation for %s",id=>{
    const vfx=layer(),start=vi.spyOn(SpectacleLayer.prototype,"start"),cam=camera();
    const u:SnapshotEntity={slot:1,owner:0,typeIndex:cat.unitIdByTypeIndex.indexOf(id),flags:1,posX:5*SCALE,posY:6*SCALE,
      hp:100,hpMax:100,facing:0,cooldownTicks:0};
    const b:SnapshotBuilding={slot:2,owner:1,typeIndex:cat.buildingIdByTypeIndex.indexOf("radar_array"),flags:1,tileX:8,tileY:6,
      buildProgress:SCALE,hp:100,hpMax:100};
    try{
      vfx.ingest(frame(1,[u],[b]),false);vfx.update(16,cam);
      vfx.ingest(frame(2,[u],[{...b,hp:90}],[]),false);expect(start).not.toHaveBeenCalled();
      vfx.ingest(frame(3,[u],[{...b,hp:90}],[1,~2]),false);expect(start).not.toHaveBeenCalled();
      const ordinary={...u,slot:3,typeIndex:cat.unitIdByTypeIndex.indexOf("trench_rifleman")};
      vfx.ingest(frame(4,[u,ordinary],[{...b,hp:90}],[]),false);
      const effect=frame(5,[u,ordinary],[{...b,hp:70}],[3,~2,1,~2]);
      vfx.ingest(effect,false);vfx.ingest(effect,true);vfx.update(16,cam);
      expect(start).toHaveBeenCalledTimes(1);expect(start.mock.calls[0]![0].kind).toBe(id==="orbital_bomber"?"orbital":"stealth");
    }finally{start.mockRestore();vfx.dispose();}
  });
});
