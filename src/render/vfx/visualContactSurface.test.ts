import {readFileSync} from "node:fs";
import {describe,it,expect,vi} from "vitest";
import {BoxGeometry,OrthographicCamera} from "three";
import {VisualContactSurface} from "./visualContactSurface";
import {SCALE,fxFromJsonNumber as fx} from "../../sim/math/fixed";
import {EntityFlag,enqueueCommand} from "../../sim/worldState";
import type {SnapshotEntity} from "../types";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../sim/data/registry";
import {presentation} from "../../sim/data/presentation";
import {defaultSkirmishLobbyConfig} from "../../sim/serialization/lobbySettings";
import {createDawnRuntime,serializeSnapshot,stepDawnRuntime} from "../../sim/simWorker";
import {spawnCatalogUnit} from "../../sim/pathing";
import {decodeRenderSnapshot} from "../snapshot";
import {catalogFromRegistry} from "../renderConfig";
import {buildEraUnitKit} from "../eraUnits";
import {ParticlePool} from "./particles";
import {VfxLayer} from "./vfxLayer";
import type {EraEffects} from "./eraEffects";
import {MARCH_LIFT} from "../eraUnits/motion";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const catalog=catalogFromRegistry(registry),profiles=presentation(registry);
const entity:SnapshotEntity={slot:2,typeIndex:0,owner:1,flags:EntityFlag.Alive,posX:10*SCALE,posY:10*SCALE,hp:100,hpMax:100,facing:0};
describe("decorative contact attaches to actual visible model surface, not a gameplay hitbox",()=>{
 it("samples oriented authored front/flank/rear and high surfaces, sharing native model yaw",()=>{
  const g=new BoxGeometry(2,2,4).translate(0,1,0),hull=new VisualContactSurface(g),y=1+MARCH_LIFT;
  try{
   const front=hull.sample(entity,16,y,10,y)!,back=hull.sample(entity,4,y,10,y)!,flank=hull.sample(entity,10,y,16,y)!;
   expect(front.x).toBeCloseTo(12,5);expect(front.nx).toBeCloseTo(1,5);
   expect(back.x).toBeCloseTo(8,5);expect(back.nx).toBeCloseTo(-1,5);
   expect(flank.z).toBeCloseTo(11,5);expect(flank.nz).toBeCloseTo(1,5);
   const turned=hull.sample(entity,10,y,16,y,Math.PI/2)!;expect(turned.z).toBeCloseTo(12,5);
   const high=hull.sample(entity,10,7,10,y)!;expect(high.y).toBeCloseTo(2+MARCH_LIFT,5);expect(high.ny).toBeCloseTo(1,5);
  }finally{g.dispose();}
 });
 it.each([["front",5,0],["flank",0,5],["rear",-5,0],["long-flank",0,14.5]] as const)("actual existing native Colossus event %s shares one sampled model endpoint for line, fire and facet light",(direction,dx,dz)=>{
  const lobby=defaultSkirmishLobbyConfig(registry,19);Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"tiny",startAge:18,endAge:18});for(let i=0;i<2;i++)Object.assign(lobby.slots[i]!,{occupied:true,kind:"human",team:i+1});
  const rt=createDawnRuntime(registry,19,2,{lobby}),w=rt.world,tx=41,tz=42,x=tx+dx,z=tz+dz;
  const target=spawnCatalogUnit(rt.session,{owner:1,contentId:"hover_carrier",x:fx(tx),y:fx(tz),facing:0}),source=spawnCatalogUnit(rt.session,{owner:0,contentId:"singularity_colossus",x:fx(x),y:fx(z),facing:fx(Math.atan2(tz-z,tx-x))});
  expect(enqueueCommand(w,{type:"stance",playerId:0,entityIds:[source],stance:"hold",tick:w.tick}).ok).toBe(true);
  expect(enqueueCommand(w,{type:"stance",playerId:1,entityIds:[target],stance:"hold",tick:w.tick}).ok).toBe(true);
  const kit=buildEraUnitKit("hover_carrier"),layer=new VfxLayer(false);layer.setCatalog(catalog);layer.setProfiles(profiles);layer.setUnitRanges([...registry.units,...registry.mercenaries].map(u=>u.range_tiles));layer.setUnitBounds("hover_carrier",kit.close.boundingBox!,kit.close);
  const era=(layer as unknown as {era:EraEffects}).era,camera=new OrthographicCamera(-12,12,12,-12,.1,80);camera.position.set(tx+8,5,tz+9);camera.lookAt(tx,0,tz);camera.updateMatrixWorld();
  const point=vi.spyOn(ParticlePool.prototype,"crownPoint"),ribbon=vi.spyOn(ParticlePool.prototype,"ribbon"),render=()=>{const p=serializeSnapshot(rt);const s={...decodeRenderSnapshot(p.snapshot),contacts:p.contacts};layer.ingest(s,false);layer.ingest(s);layer.update(16,camera);return s;};
  try{
   const pre=render();expect(point).toHaveBeenCalledTimes(0);
   expect(enqueueCommand(w,{type:"attack",playerId:0,entityIds:[source],targetId:target,targetKind:"unit",tick:w.tick}).ok).toBe(true);
   let pair=false;for(let i=0;i<40;i++){stepDawnRuntime(rt,"none");const snap=render(),now=snap.entities.find(x=>x.slot===target)!;const a=snap.entities.find(x=>x.slot===source)!;
    if(!Array.from(snap.contacts??[]).some((v,i)=>i%2===0&&v===source&&snap.contacts![i+1]===target))continue;
    pair=true;const heading=a.facing/SCALE,cx=a.posX/SCALE+.665*Math.cos(heading),cz=a.posY/SCALE+.665*Math.sin(heading);
    const expected=era.contactDisplaySurface(now,cx,1.94,cz);expect(expected,direction).toBeDefined();
    const painted=point.mock.calls.slice(-2);expect(painted.map(v=>v[0])).toEqual(["crownContactOuter","crownContactCore"]);
    expect(painted[0]!.slice(1)).toEqual([expected!.x,expected!.y,expected!.z]);expect(painted[1]!.slice(1)).toEqual(painted[0]!.slice(1));
    const beam=ribbon.mock.calls.filter(v=>v[0]==="crownCore").at(-1)!;expect(beam.slice(4,7)).toEqual(painted[0]!.slice(1));
    expect(ribbon.mock.calls.filter(v=>v[0]==="crownFracture")).toHaveLength(6);
    expect((expected!.x-now.posX/SCALE)*dx+(expected!.z-now.posY/SCALE)*dz).toBeGreaterThan(0);
    expect(now.hp).toBeLessThan(pre.entities.find(e=>e.slot===target)!.hp);break;
   }
   expect(pair,direction).toBe(true);
  }finally{point.mockRestore();ribbon.mockRestore();layer.dispose();kit.close.dispose();kit.combat.dispose();kit.strategic.dispose();}
 });
});
