import {readFileSync} from "node:fs";
import {describe,it,expect,vi} from "vitest";
import {OrthographicCamera} from "three";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../sim/data/registry";
import {presentation} from "../../sim/data/presentation";
import {createDawnRuntime,serializeSnapshot,stepDawnRuntime} from "../../sim/simWorker";
import {defaultSkirmishLobbyConfig} from "../../sim/serialization/lobbySettings";
import {spawnCatalogUnit} from "../../sim/pathing";
import {SCALE,fxFromJsonNumber as fx} from "../../sim/math/fixed";
import {decodeRenderSnapshot} from "../snapshot";
import {EntityFlag} from "../../sim/worldState";
import {catalogFromRegistry} from "../renderConfig";
import {VfxLayer} from "./vfxLayer";
import {ParticlePool} from "./particles";
import {MotifEffects} from "../signatures/motifEffects";
import type {RenderSnapshot,SnapshotEntity} from "../types";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const catalog=catalogFromRegistry(registry),profiles=presentation(registry);
const setup=()=>{const layer=new VfxLayer(false);layer.setCatalog(catalog);layer.setProfiles(profiles);layer.setUnitRanges([...registry.units,...registry.mercenaries].map(u=>u.range_tiles));const camera=new OrthographicCamera(-12,12,12,-12,.1,80);camera.position.set(35,6,36);camera.lookAt(28,0,31);camera.updateMatrixWorld();return {layer,render:(s:RenderSnapshot)=>{layer.ingest(s,false);layer.ingest(s);layer.update(16,camera);}};};
const shapes=new Set(["origami_crown_a","origami_crown_b","glass_knot","harmonic_watermark"]);
describe("uniquely authored fictional support art with actual successful native treatment",()=>{
 it.each([["nano_medic",["origami_crown_a","origami_crown_b"],2],["bio_restorer",["glass_knot"],1],["singularity_harmonizer",["harmonic_watermark"],2],["psi_splicer",[],0]] as const)("%s exact visible native treatment gives exclusive art",(id,expected,ribbonCount)=>{
  const def=registry.unitsById.get(id)!,lobby=defaultSkirmishLobbyConfig(registry,19);Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"tiny",startAge:def.age,endAge:def.age});for(let i=0;i<2;i++)Object.assign(lobby.slots[i]!,{occupied:true,kind:"human",team:i+1});
  const rt=createDawnRuntime(registry,19,2,{lobby}),w=rt.world,e=w.entities,x=28,z=31;
  const source=spawnCatalogUnit(rt.session,{owner:0,contentId:id,x:fx(x),y:fx(z),facing:0}),recipient=spawnCatalogUnit(rt.session,{owner:0,contentId:"civilian",x:fx(x+1),y:fx(z),facing:0});
  const {layer,render}=setup(),emit=vi.spyOn(MotifEffects.prototype,"emit"),ribbon=vi.spyOn(ParticlePool.prototype,"ribbon");
  const own=()=>emit.mock.calls.map(c=>c[0].shapeId).filter(x=>shapes.has(x)),beads=()=>ribbon.mock.calls.filter(c=>c[0].startsWith("treatment"));
  try{
   const snapshot=()=>{const pack=serializeSnapshot(rt);return {...decodeRenderSnapshot(pack.snapshot),treatmentPairs:pack.treatmentPairs??new Int32Array()};};
   render(snapshot());stepDawnRuntime(rt,"none");render(snapshot());expect(own()).toEqual([]);expect(beads()).toHaveLength(0);
   e.hp[recipient]=Math.max(1,e.hpMax[recipient]!-18);layer.resetPlayback();render(snapshot());let hit=false;
   for(let n=0;n<80;n++){
    const hp=e.hp[recipient]!;stepDawnRuntime(rt,"none");const snap=snapshot();render(snap);
    if(e.hp[recipient]!>hp){expect(Array.from(snap.treatmentPairs??[])).toEqual(expect.arrayContaining([source,recipient]));hit=true;break;}
   }
   expect(hit).toBe(true);expect(own()).toEqual(expected);expect(beads()).toHaveLength(ribbonCount);
   if(id==="nano_medic"){
     const petals=emit.mock.calls.filter(c=>c[0].shapeId.startsWith("origami_crown_"));
     expect(petals.flatMap(c=>c[0].elements)).toHaveLength(6);expect(petals.flatMap(c=>c[0].elements).map(e=>e.kind)).toEqual(["facet","arc","facet","arc","facet","arc"]);expect(petals.map(c=>c[0].receiptChoreography?.mode)).toEqual(["rosette","fold"]);
     for(const c of petals){expect(c[0].receiptMaterial).toBe("glass");expect(c[0].receiptMicrograin).toBeUndefined();expect(c[1]).toBeCloseTo(e.posX[recipient]!/SCALE,4);expect(c[3]).toBeCloseTo(e.posY[recipient]!/SCALE,4);}
   }
   if(id==="bio_restorer"||id==="singularity_harmonizer"){
     const name=id==="bio_restorer"?"glass_knot":"harmonic_watermark",call=emit.mock.calls.find(c=>c[0].shapeId===name)!;
     expect(call[0].anchor).toBe("source");expect(call[0].receiptChoreography).toBeDefined();
     expect(call[1]).toBeCloseTo(e.posX[source]!/SCALE,4);expect(call[3]).toBeCloseTo(e.posY[source]!/SCALE,4);expect(call[5]).toBeCloseTo(e.facing[source]!/SCALE,4);
     for(const c of emit.mock.calls.filter(c=>c[0].shapeId.startsWith(`machine_contact_${id}_`))){expect(c[0].anchor).toBe("receiver");expect(c[1]).toBeCloseTo(e.posX[recipient]!/SCALE,4);expect(c[3]).toBeCloseTo(e.posY[recipient]!/SCALE,4);}
   }
   const receipts=()=>emit.mock.calls.map(c=>c[0].shapeId).filter(x=>x.startsWith("machine_contact_"));
   expect(receipts()).toEqual([`machine_contact_${id}_1`,`machine_contact_${id}_2`]);
   render(snapshot());expect(own()).toEqual(expected);expect(beads()).toHaveLength(ribbonCount);expect(receipts()).toHaveLength(2);
   layer.resetPlayback();expect(layer.liveParticleCount()).toBe(0);
  }finally{emit.mockRestore();ribbon.mockRestore();layer.dispose();}
 });
 it("never creates the new pair art for legacy, empty, hidden, reused, absent or gap source",()=>{
  const entity=(id:string,slot:number,x:number,hp=100):SnapshotEntity=>({slot,typeIndex:catalog.unitIdByTypeIndex.indexOf(id),owner:0,hp,hpMax:100,posX:x*SCALE,posY:31*SCALE,flags:EntityFlag.Alive,facing:0});
  const source=entity("nano_medic",1,28),old=entity("civilian",2,29,60),patient={...old,hp:70};
  for(const [tick,rows,pairs] of [[2,[source,patient],undefined],[2,[source,patient],new Int32Array()],[2,[{...source,flags:EntityFlag.Alive|EntityFlag.Stealthed},patient],new Int32Array([1,2])],[2,[{...source,typeIndex:catalog.unitIdByTypeIndex.indexOf("bio_restorer")},patient],new Int32Array([1,2])],[2,[patient],new Int32Array([1,2])],[4,[source,patient],new Int32Array([1,2])]] as const){
   const mk=(tick:number,entities:readonly SnapshotEntity[],treatmentPairs?:Int32Array):RenderSnapshot=>({tick,entities:[...entities],buildings:[],resources:[],playerCivIndex:[0,1],...(treatmentPairs!==undefined?{treatmentPairs}:{})});
   const {layer,render}=setup(),emit=vi.spyOn(MotifEffects.prototype,"emit"),ribbon=vi.spyOn(ParticlePool.prototype,"ribbon");try{render(mk(1,[source,old]));render(mk(tick,rows,pairs));expect(emit.mock.calls.filter(c=>shapes.has(c[0].shapeId)||c[0].shapeId.startsWith("machine_contact_"))).toHaveLength(0);expect(ribbon.mock.calls.filter(c=>c[0].startsWith("treatment"))).toHaveLength(0);}finally{emit.mockRestore();ribbon.mockRestore();layer.dispose();}
  }
 });
});
