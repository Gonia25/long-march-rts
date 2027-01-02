import {readFileSync} from "node:fs";
import {it,expect,vi} from "vitest";
import {OrthographicCamera,BufferAttribute} from "three";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../sim/data/registry";
import {presentation} from "../../sim/data/presentation";
import {createDawnRuntime,serializeSnapshot,stepDawnRuntime,encodeFogPlane} from "../../sim/simWorker";
import {defaultSkirmishLobbyConfig} from "../../sim/serialization/lobbySettings";
import {spawnCatalogUnit} from "../../sim/pathing/session";
import {fxFromJsonNumber as fx} from "../../sim/math/fixed";
import {enqueueCommand,EntityFlag} from "../../sim/worldState";
import {catalogFromRegistry} from "../renderConfig";
import {decodeRenderSnapshot} from "../snapshot";
import {applyFogToSnapshot} from "../visibleSnapshot";
import {VfxLayer} from "../vfx/vfxLayer";
import {MotifEffects} from "./motifEffects";
import {motionSignature} from "../motionSignatures";
import {marchRig} from "../marchRig";
import {MarchPoses} from "../marchPoses";
import {CARRIER_ARRIVAL_PROFILE,sampleTransportArrivalPose} from "./transportArrival";
import {observedSignatureSignal} from "./observedSignals";
import type {RenderSnapshot,SnapshotEntity} from "../types";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput),catalog=catalogFromRegistry(registry),profiles=presentation(registry);
it("existing native carrier source has bounded arrival-only decorative pose",()=>{
 const r=CARRIER_ARRIVAL_PROFILE;expect(motionSignature("hover_carrier")?.movement.observed).toBe(r);expect(r.visual.anchor).toBe("source");expect(r.signal).toBe("transportArrival");
 const out=new Float32Array(4);sampleTransportArrivalPose(r,5,.1,1,out);expect(out[2]).toBeLessThan(-3);expect(Math.abs(out[0]!)>.01).toBe(true);sampleTransportArrivalPose(r,16,.1,1,out);expect(out.every(x=>x===0)).toBe(true);sampleTransportArrivalPose(r,5,.9,1,out);expect(out.every(x=>x===0)).toBe(true);
});
it("actual native carrier arms one fitted source-stop material phase with no overlay, transfer or hidden event",()=>{
 const lobby=defaultSkirmishLobbyConfig(registry,19);Object.assign(lobby,{mapTypeId:"inland_sea",mapSizeId:"tiny",startAge:14,endAge:14,populationCap:1200,crowdNavigationVersion:1,calamities:true,wonders:true});for(let i=0;i<2;i++)Object.assign(lobby.slots[i]!,{occupied:true,kind:"human",team:i+1});
 const rt=createDawnRuntime(registry,19,2,{lobby}),slot=spawnCatalogUnit(rt.session,{owner:0,contentId:"hover_carrier",x:fx(44.5),y:fx(20.5),facing:0});expect(slot).toBeGreaterThanOrEqual(0);
 const layer=new VfxLayer(false);layer.setCatalog(catalog);layer.setProfiles(profiles);layer.setUnitRanges([...registry.units,...registry.mercenaries].map(u=>u.range_tiles));const camera=new OrthographicCamera(-12,12,12,-12,.1,80);camera.position.set(51.5,7,31.5);camera.lookAt(44.5,0,20.5);camera.updateMatrixWorld();
 const rig=marchRig("hover_carrier"),profile=motionSignature("hover_carrier")!,poses=new MarchPoses(),native=new BufferAttribute(new Float32Array(4),4),extra=new BufferAttribute(new Float32Array(4),4);
 const spy=vi.spyOn(MotifEffects.prototype,"emit");const observed:number[]=[],painted:number[]=[];let previous:RenderSnapshot|undefined,oldActor:SnapshotEntity|undefined,peak=0;
 try{for(let n=0;n<45;n++){if(n===12)expect(enqueueCommand(rt.world,{type:"move",playerId:0,entityIds:[slot],x:fx(47.5),y:fx(21.5),tick:rt.world.tick}).ok).toBe(true);stepDawnRuntime(rt,"none");
 const packet=serializeSnapshot(rt),s=decodeRenderSnapshot(packet.snapshot);s.contacts=packet.contacts;const view=applyFogToSnapshot(s,new Uint8Array(encodeFogPlane(rt,0)),rt.mapWidth,0,previous),actor=view.entities.find(e=>e.slot===slot)!;if(oldActor&&previous&&observedSignatureSignal(oldActor,actor,previous.tick,view.tick,"transportArrival")){observed.push(view.tick);expect(observedSignatureSignal(oldActor,{...actor,flags:actor.flags|EntityFlag.Stealthed},previous.tick,view.tick,"transportArrival")).toBe(false);}
 poses.begin(view.tick);poses.observe(actor,rig,profile.movement.observed);poses.write(actor,view.tick,native,0,"legacy",true,0,rig);poses.writeSignature(actor,view.tick,extra,0,profile.movement,rig);peak=Math.max(peak,Math.abs(extra.getX(0)),Math.abs(extra.getY(0)),Math.abs(extra.getW(0)));if(extra.getZ(0)<=-3&&extra.getZ(0)>-4)painted.push(view.tick);
 spy.mockClear();layer.ingest(view,false);layer.ingest(view);layer.update(50,camera);const cues=spy.mock.calls.filter(c=>c[0]===CARRIER_ARRIVAL_PROFILE.visual);expect(cues).toHaveLength(0);layer.ingest(view);layer.update(0,camera);expect(spy.mock.calls.filter(c=>c[0]===CARRIER_ARRIVAL_PROFILE.visual)).toHaveLength(0);expect(new Uint8Array(serializeSnapshot(rt).snapshot)).toEqual(new Uint8Array(packet.snapshot));previous=view;oldActor=actor;
 }expect(observed).toHaveLength(1);expect(painted[0]).toBe(observed[0]);expect(painted.length).toBeGreaterThan(1);expect(painted.at(-1)!-painted[0]!).toBeLessThan(15);expect(peak).toBeGreaterThan(.03);}finally{spy.mockRestore();layer.dispose();}
});
