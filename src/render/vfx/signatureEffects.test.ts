import { readFileSync } from "node:fs";
import { Group,OrthographicCamera, type InstancedMesh } from "three";
import { describe,expect,it,vi } from "vitest";
import { DATA_FILE_NAMES,DataRegistry,type DataBundleInput } from "../../sim/data/registry";
import { presentation } from "../../sim/data/presentation";
import { SCALE } from "../../sim/math/fixed";
import { ANIM_BIT_ATTACKING } from "../../sim/world/siteDisplay";
import { EntityFlag } from "../../sim/worldState";
import { catalogFromRegistry } from "../renderConfig";
import type { SnapshotEntity,RenderSnapshot } from "../types";
import { motionSignature } from "../motionSignatures";
import { SignatureEffects,signatureGeometry } from "./signatureEffects";
import { VfxLayer } from "./vfxLayer";
import type { EraEffects } from "./eraEffects";
import { ParticlePool } from "./particles";
import { MotifEffects } from "../signatures/motifEffects";
import {buildEraUnitKit} from "../eraUnits";
const bundle=Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))]));
const registry=DataRegistry.fromBundle(bundle as DataBundleInput),catalog=catalogFromRegistry(registry);
const ranges=[...registry.units,...registry.mercenaries].map(u=>u.range_tiles);
function unit(id:string,slot=1,owner=0,x=1):SnapshotEntity{return {slot,typeIndex:catalog.unitIdByTypeIndex.indexOf(id),owner,hp:100,hpMax:100,posX:x*SCALE,posY:SCALE,flags:1,facing:0,cooldownTicks:0,animBits:0};}
function snapshot(tick:number,entities:SnapshotEntity[],pairs:number[]=[]):RenderSnapshot{return {tick,entities,buildings:[],resources:[],contacts:new Int32Array(pairs),confirmedDeaths:new Set(),playerCivIndex:[0,1]};}
const camera=new OrthographicCamera(-12,12,12,-12,.1,80);camera.position.set(6,5,8);camera.lookAt(3,0,1);camera.updateMatrixWorld();
function stage(){const layer=new VfxLayer(false);layer.setCatalog(catalog);layer.setProfiles(presentation(registry));layer.setUnitRanges(ranges);const era=(layer as unknown as {era:EraEffects}).era;
  const display=(s:RenderSnapshot,dt=16)=>{layer.ingest(s,false);layer.ingest(s);layer.update(dt,camera);};const particles=layer.group.children[0] as InstancedMesh;
  const ribbons=()=>Array.from({length:particles.count},(_,i)=>particles.geometry.getAttribute("particleEdge").getY(i)).filter(x=>x===-3);return {layer,era,display,ribbons};}
describe("bounded local decorative signature effects",()=>{
  it("keeps all authored geometry in vertical silhouette planes, not ground rings; bounds and fades pools",()=>{
    const group=new Group(),effects=new SignatureEffects(group,true);
    try{
      const vertices=[];
      for(const shape of ["crescent","seam","upperHalo"] as const){const g=signatureGeometry(shape),p=g.getAttribute("position");expect(p.count).toBeGreaterThan(0);expect(Array.from({length:p.count},(_,i)=>p.getZ(i)).every(z=>z===0)).toBe(true);vertices.push(p.count);g.dispose();}
      expect(new Set(vertices).size).toBe(3);
      expect(group.children).toHaveLength(0);
      const profile=motionSignature("singularity_colossus")!.visual;
      for(let i=0;i<effects.capacity;i++)expect(effects.emit(profile,1,1.5,2,0)).toBe(true);
      expect(effects.emit(profile,1,1.5,2,0)).toBe(false);expect(effects.activeCount).toBe(effects.capacity);
      effects.step(.016,camera);const mesh=group.children[0] as InstancedMesh;expect(mesh.count).toBe(effects.capacity);expect(mesh.visible).toBe(true);
      effects.step(.8,camera);expect(effects.activeCount).toBe(0);expect(mesh.visible).toBe(false);
      expect(effects.emit(profile,1,1.5,2,0)).toBe(true);effects.reset();expect(effects.activeCount).toBe(0);
    }finally{effects.dispose();expect(group.children).toHaveLength(0);}
  });
  it.each([["bastion_swordsman","crescent"],["combat_walker","seam"],["singularity_colossus","upperHalo"]] as const)("%s emits its own cue once on existing visible release, never on a repeated draw or reused distant slot",(id,shape)=>{
    const {layer,era,display,ribbons}=stage();try{
      const a=unit(id),b=unit("legionary",2,1,3);
      display(snapshot(0,[a,b]));expect(era.signatureLayer).toBeUndefined();
      const released={...a,cooldownTicks:18,animBits:ANIM_BIT_ATTACKING};const event=snapshot(1,[released,{...b,hp:81}],[1,2]);
      display(event);expect(era.signatureLayer?.emitted[shape]).toBe(1);
      expect(era.signatureLayer?.activeCount).toBe(1);
      if(id==="combat_walker")expect(ribbons()).toHaveLength(0);
      if(id==="singularity_colossus")expect(ribbons()).toHaveLength(8);
      display(event);expect(era.signatureLayer?.emitted[shape]).toBe(1);
      display(snapshot(2,[{...released,posX:60*SCALE,cooldownTicks:24},b]));expect(era.signatureLayer?.emitted[shape]).toBe(1);
      layer.resetPlayback();expect(era.signatureLayer?.activeCount).toBe(0);
      display(snapshot(0,[a,b]));display(snapshot(1,[{...released,flags:EntityFlag.Stealthed},b]));expect(era.signatureLayer?.emitted[shape]).toBe(1);
    }finally{layer.dispose();}
  });
  it("keeps the Colossus crown exposure bound to one actual visible HP contact",()=>{
    const {layer,display,ribbons}=stage();try{
      const a=unit("singularity_colossus"),b=unit("legionary",2,1,3);
      display(snapshot(0,[a,b]));display(snapshot(1,[{...a,cooldownTicks:18,animBits:ANIM_BIT_ATTACKING},b],[1,2]));expect(ribbons()).toHaveLength(0);
      layer.resetPlayback();display(snapshot(0,[a,b]));display(snapshot(1,[{...a,cooldownTicks:18,animBits:ANIM_BIT_ATTACKING,flags:EntityFlag.Alive|EntityFlag.Stealthed},{...b,hp:80}],[1,2]));expect(ribbons()).toHaveLength(0);
      layer.resetPlayback();display(snapshot(0,[a,b]));display(snapshot(1,[{...a,cooldownTicks:18,animBits:ANIM_BIT_ATTACKING},{...b,hp:81}],[1,2]));expect(ribbons()).toHaveLength(8);display(snapshot(1,[{...a,cooldownTicks:18,animBits:ANIM_BIT_ATTACKING},{...b,hp:81}],[1,2]));expect(ribbons()).toHaveLength(8);
    }finally{layer.dispose();}
  });
  it("painted Colossus receiver contact is layered red-orange local fire, fine wisps and sparks, not a cotton plume",()=>{
    const {layer,display}=stage(),point=vi.spyOn(ParticlePool.prototype,"crownPoint"),scatter=vi.spyOn(ParticlePool.prototype,"scatter");
    try{
      const a=unit("singularity_colossus"),b=unit("legionary",2,1,3),released={...a,cooldownTicks:18,animBits:ANIM_BIT_ATTACKING};
      display(snapshot(0,[a,b]));display(snapshot(1,[released,b],[1,2]));expect(point).toHaveBeenCalledTimes(0);
      layer.resetPlayback();display(snapshot(0,[a,b]));scatter.mockClear();
      const impact=snapshot(1,[released,{...b,hp:79}],[1,2]);display(impact);
      expect(point.mock.calls.map(x=>x[0])).toEqual(["crownContactOuter","crownContactCore"]);
      expect(point.mock.calls[0]!.slice(1)).toEqual(point.mock.calls[1]!.slice(1));
      expect(scatter.mock.calls.filter(x=>x[0]==="crownContactSpark")).toHaveLength(1);expect(scatter.mock.calls.filter(x=>x[0]==="crownContactWisp")).toHaveLength(1);
      expect(scatter.mock.calls.map(x=>x[0])).not.toContain("plasma");expect(scatter.mock.calls.map(x=>x[0])).not.toContain("soot");
      display(impact);expect(point).toHaveBeenCalledTimes(2);
    }finally{point.mockRestore();scatter.mockRestore();layer.dispose();}
  });
  it.each([["trebuchet","chalk"],["trench_rifleman","soot"]] as const)("%s adds a local %s accent on observed visible release without inventing a recipient",(id,kind)=>{
    const {layer,display,ribbons}=stage(),spy=vi.spyOn(ParticlePool.prototype,"scatter");try{
      const a=unit(id);display(snapshot(0,[a]));spy.mockClear();
      const next=snapshot(1,[{...a,cooldownTicks:18,animBits:ANIM_BIT_ATTACKING}]);display(next);
      const count=spy.mock.calls.filter(c=>c[0]===kind).length;expect(count).toBeGreaterThan(0);expect(ribbons()).toHaveLength(0);
      display(next);expect(spy.mock.calls.filter(c=>c[0]===kind)).toHaveLength(count);
    }finally{spy.mockRestore();layer.dispose();}
  });
  it("new machine primary receiving motif follows actual existing authored surface and its normal",()=>{
    const {layer,era,display}=stage(),kit=buildEraUnitKit("legionary");kit.close.computeBoundingBox();layer.setUnitBounds("legionary",kit.close.boundingBox!,kit.close);
    const surface=vi.spyOn(era,"contactDisplaySurface"),paint=vi.spyOn(MotifEffects.prototype,"emit");const a=unit("exo_trooper"),b=unit("legionary",2,1,3),released={...a,cooldownTicks:18,animBits:ANIM_BIT_ATTACKING};
    try{display(snapshot(0,[a,b]));display(snapshot(1,[released,{...b,hp:79}],[1,2]));expect(surface).toHaveBeenCalled();const p=surface.mock.results.find(r=>r.value)?.value;expect(p).toBeDefined();
      const receipts=paint.mock.calls.filter(c=>c[0].shapeId.startsWith("machine_contact_exo_trooper"));expect(receipts).toHaveLength(2);for(const r of receipts){expect(r[1]).toBeCloseTo(p.x+p.nx*.024,5);expect(r[2]).toBeCloseTo(p.y+p.ny*.024,5);expect(r[3]).toBeCloseTo(p.z+p.nz*.024,5);}expect(receipts[0]![6]).toEqual(p);expect(receipts[1]![6]).toEqual(p);}
    finally{surface.mockRestore();paint.mockRestore();layer.dispose();kit.close.dispose();kit.combat.dispose();kit.strategic.dispose();}
  });
  it("unique machine receiving art stays dormant on missing, unchanged, hidden or repeated native receipts",()=>{
    const {layer,display}=stage(),spy=vi.spyOn(MotifEffects.prototype,"emit");
    const a=unit("exo_trooper"),b=unit("legionary",2,1,3),released={...a,cooldownTicks:18,animBits:ANIM_BIT_ATTACKING};
    const cues=()=>spy.mock.calls.map(c=>c[0].shapeId).filter(x=>x.startsWith("machine_contact_"));
    try{
      display(snapshot(0,[a,b]));display(snapshot(1,[released,b],[1,2]));expect(cues()).toEqual([]);
      layer.resetPlayback();display(snapshot(0,[a,b]));display(snapshot(1,[released,{...b,hp:79}]));expect(cues()).toEqual([]);
      layer.resetPlayback();display(snapshot(0,[a,b]));display(snapshot(1,[{...released,flags:EntityFlag.Alive|EntityFlag.Stealthed},{...b,hp:79}],[1,2]));expect(cues()).toEqual([]);
      layer.resetPlayback();display(snapshot(0,[a,b]));const e=snapshot(1,[released,{...b,hp:79}],[1,2]);display(e);expect(cues()).toEqual(["machine_contact_exo_trooper_1","machine_contact_exo_trooper_2"]);display(e);expect(cues()).toHaveLength(2);
    }finally{spy.mockRestore();layer.dispose();}
  });
  it("does not make extra paired receiver cues for missing or unconfirmed HP events",()=>{
    const {layer,era,display}=stage(),spy=vi.spyOn(era,"signatureRecipient");try{
      const a=unit("combat_walker"),b=unit("legionary",2,1,3);display(snapshot(0,[a,b]));
      display(snapshot(1,[{...a,cooldownTicks:18,animBits:ANIM_BIT_ATTACKING},b],[1,2]));expect(spy).not.toHaveBeenCalled();
      display(snapshot(2,[{...a,cooldownTicks:17,animBits:ANIM_BIT_ATTACKING},{...b,hp:83}],[1,2]));expect(spy).toHaveBeenCalledTimes(1);
      display(snapshot(2,[{...a,cooldownTicks:17,animBits:ANIM_BIT_ATTACKING},{...b,hp:83}],[1,2]));expect(spy).toHaveBeenCalledTimes(1);
    }finally{spy.mockRestore();layer.dispose();}
  });
});
