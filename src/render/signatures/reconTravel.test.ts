import {describe,expect,it,vi} from "vitest";
import {readFileSync} from "node:fs";
import {BufferAttribute,OrthographicCamera} from "three";
import {DataRegistry,DATA_FILE_NAMES,type DataBundleInput} from "../../sim/data/registry";
import {presentation} from "../../sim/data/presentation";
import {createDawnRuntime,serializeSnapshot,stepDawnRuntime} from "../../sim/simWorker";
import {spawnCatalogUnit} from "../../sim/pathing";
import {enqueueCommand,EntityFlag} from "../../sim/worldState";
import {fxFromJsonNumber as fx,SCALE} from "../../sim/math/fixed";
import {ANIM_BIT_MOVING,ANIM_BIT_ATTACKING,ANIM_BIT_CAST} from "../../sim/world/siteDisplay";
import {decodeRenderSnapshot} from "../snapshot";
import {MarchPoses} from "../marchPoses";
import {marchRig} from "../marchRig";
import {catalogFromRegistry} from "../renderConfig";
import {motionSignature} from "../motionSignatures";
import {VfxLayer} from "../vfx/vfxLayer";
import {MotifEffects} from "./motifEffects";
import {RECON_TRAVEL_PROFILES} from "./reconTravelProfiles";
import {observedSignatureSignal} from "./observedSignals";
import {OBSERVED_RECON_TRAVEL_IDS,qualifyObservedSignatureRecipes,sampleReconTravelPose} from "./observedSignatureRecipes";
import type {SnapshotEntity} from "../types";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as DataBundleInput);
const catalog=catalogFromRegistry(registry),profiles=presentation(registry);
const magnitude=(v:ArrayLike<number>)=>Array.from(v).reduce((s,x)=>s+Math.abs(x),0);
const before:SnapshotEntity={slot:9,owner:0,typeIndex:3,flags:EntityFlag.Alive,hp:100,hpMax:100,posX:12*SCALE,posY:19*SCALE,facing:0,animBits:0};
const after={...before,animBits:ANIM_BIT_MOVING,posX:before.posX+100};
describe("source-only recon departure: no scan, detection, targeting or attack",()=>{
  it("only observes one native movement start with real location displacement",()=>{
    expect(observedSignatureSignal(before,after,12,13,"travel")).toBe(true);
    const {animBits:_,...missingBits}=after;
    for(const row of [{...after,posX:before.posX},{...after,animBits:ANIM_BIT_ATTACKING},{...after,animBits:ANIM_BIT_CAST},missingBits,{...after,owner:1},{...after,typeIndex:4},{...after,slot:10},{...after,flags:EntityFlag.Alive|EntityFlag.Stealthed},{...after,flags:EntityFlag.Alive|EntityFlag.Garrisoned},{...after,posX:before.posX+3*SCALE},{...after,hp:0}])expect(observedSignatureSignal(before,row,12,13,"travel")).toBe(false);
    expect(observedSignatureSignal(after,{...after,posX:after.posX+100},13,14,"travel")).toBe(false);
    expect(observedSignatureSignal(undefined,after,12,13,"travel")).toBe(false);
    expect(observedSignatureSignal(before,after,12,12,"travel")).toBe(false);
    expect(observedSignatureSignal(before,after,12,17,"travel")).toBe(false);
  });
  it("qualifies exactly the four distinct recipes, preserving geometry and fitted scope",()=>{
    const active=qualifyObservedSignatureRecipes(RECON_TRAVEL_PROFILES).active;
    expect(Object.keys(active).sort()).toEqual([...OBSERVED_RECON_TRAVEL_IDS].sort());
    const shapes=[],poses=[],out=new Float32Array(4);
    for(const id of OBSERVED_RECON_TRAVEL_IDS){const r=active[id]!;
      expect(r).toBe(RECON_TRAVEL_PROFILES[id]);expect(motionSignature(id)?.movement.observed).toBe(r);
      shapes.push(JSON.stringify(r.visual.elements.map(({opacity,palette,...e})=>e)));
      sampleReconTravelPose(r,-1,1,out);expect(magnitude(out)).toBe(0);
      sampleReconTravelPose(r,5,1,out);expect(magnitude(out)).toBeGreaterThan(.03);poses.push(Array.from(out).join(","));
      sampleReconTravelPose(r,16,1,out);expect(magnitude(out)).toBe(0);
      sampleReconTravelPose(r,Infinity,1,out);expect(magnitude(out)).toBe(0);
    }
    expect(new Set(shapes).size).toBe(4);expect(new Set(poses).size).toBe(4);
  });
  it.each(OBSERVED_RECON_TRAVEL_IDS)("%s native movement emits one local visual and real pose; no duplicate, offscreen, or hidden cue",id=>{
    const rt=createDawnRuntime(registry,194,2,{lobby:{startAge:18,endAge:18,mapSizeId:"tiny"}}),world=rt.world;
    const slot=spawnCatalogUnit(rt.session,{owner:0,contentId:id,x:fx(28),y:fx(31)});
    const profile=motionSignature(id)!,recipe=profile.movement.observed!,rig=marchRig(id),poses=new MarchPoses();
    const native=new BufferAttribute(new Float32Array(4),4),extra=new BufferAttribute(new Float32Array(4),4);
    const camera=new OrthographicCamera(-12,12,12,-12,.1,80);camera.position.set(34,5,38);camera.lookAt(28,0,31);camera.updateMatrixWorld();
    const offscreen=new OrthographicCamera(-6,6,6,-6,.1,60);offscreen.position.set(6,5,7);offscreen.lookAt(0,0,0);offscreen.updateMatrixWorld();
    const layer=new VfxLayer(false);layer.setCatalog(catalog);layer.setProfiles(profiles);layer.setUnitRanges([...registry.units,...registry.mercenaries].map(u=>u.range_tiles));
    const emit=vi.spyOn(MotifEffects.prototype,"emit"),own=()=>emit.mock.calls.filter(call=>call[0]===recipe.visual).length;
    const far=new VfxLayer(false);far.setCatalog(catalog);far.setProfiles(profiles);far.setUnitRanges([...registry.units,...registry.mercenaries].map(u=>u.range_tiles));
    far.update(16,offscreen);
    let peak=0,cues=0,previous:SnapshotEntity|undefined,previousTick=-1,last=-100;
    try{
      for(let n=0;n<36;n++){
        const packet=serializeSnapshot(rt),snap={...decodeRenderSnapshot(packet.snapshot),contacts:packet.contacts},row=snap.entities.find(x=>x.slot===slot)!;
        expect(row).toBeTruthy();
        if(observedSignatureSignal(previous,row,previousTick,snap.tick,"travel")&&snap.tick-last>=14){cues++;last=snap.tick;}
        previous=row;previousTick=snap.tick;
        poses.begin(snap.tick);poses.observe(row,rig,recipe);poses.write(row,snap.tick,native,0,"legacy",true,0,rig);poses.writeSignature(row,snap.tick,extra,0,profile.movement,rig);peak=Math.max(peak,magnitude(extra.array));
        layer.ingest(snap,false);layer.ingest(snap);layer.update(16,camera);const emitted=own();layer.ingest(snap);layer.update(0,camera);
        expect(own()).toBe(emitted);expect(own()).toBe(cues);
        // Same exact native movement snapshots outside the view must not
        // admit a second accent, and the renderer must not change native bytes.
        far.ingest(snap,false);far.ingest(snap);far.update(16,offscreen);expect(own()).toBe(emitted);
        expect(new Uint8Array(serializeSnapshot(rt).snapshot)).toEqual(new Uint8Array(packet.snapshot));
        if(n===0)enqueueCommand(world,{type:"move",playerId:0,tick:world.tick,entityIds:[slot],x:fx(32),y:fx(31)});
        stepDawnRuntime(rt,"none");
      }
      expect(cues).toBeGreaterThan(0);expect(peak).toBeGreaterThan(.03);expect(own()).toBeGreaterThan(0);
      console.log("RECON_TRAVEL",JSON.stringify({id,cues,peak,admitted:own()}));
    }finally{emit.mockRestore();layer.dispose();far.dispose();}
  });
});
