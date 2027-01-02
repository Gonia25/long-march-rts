import {describe,expect,it} from "vitest";
import {SUPPORT_ARRIVAL_PROFILES} from "./supportArrival";
import {SUPPORT_PROFILES,DORMANT_SUPPORT_PROFILE_IDS} from "./supportProfiles";
import {qualifyReleaseRecipes,RELEASE_RECIPES} from "./recipeRegistry";
import {LAND_SIGNATURE_RECIPES} from "./landProfiles";
import {motionSignature,PHASE_ONE_SIGNATURES} from "../motionSignatures";
import {marchRig,MARCH_KIND} from "../marchRig";
import {hasEraUnit} from "../eraUnits/wardrobe";
import {sampleLocalPose,validLocalSignature,MAX_POSE_CHANNELS} from "./signatureRecipe";

// Exact authored profiles and runtime opt-in, with unsupported sources dormant.
const leaders=Array.from({length:17},(_,i)=>`hero_a${i+2}`);
const mounted=new Set(["hero_a5","hero_a6","hero_a8"]);
const magnitude=(v:ArrayLike<number>)=>Array.from(v).reduce((sum,x)=>sum+Math.abs(x),0);
const sorted=(v:readonly string[])=>[...v].sort();
const eligible=Object.fromEntries(leaders.map(id=>[id,SUPPORT_PROFILES[id]!]));

describe("individually authored later leader presentation profiles",()=>{
  it("qualifies exactly 17 fitted release leaders while preserving 15 dormant profiles",()=>{
    const all=qualifyReleaseRecipes(SUPPORT_PROFILES);
    expect(Object.keys(SUPPORT_PROFILES)).toHaveLength(32);
    expect(sorted(Object.keys(all.active))).toEqual(sorted(leaders));
    expect(sorted(Object.keys(all.dormant))).toEqual(sorted(DORMANT_SUPPORT_PROFILE_IDS));
    expect(DORMANT_SUPPORT_PROFILE_IDS).toHaveLength(15);
    expect(all.dormant.hero_a1).toContain("bespoke");
    expect(all.dormant.civilian).toContain("bespoke");
    expect(all.dormant.hearth_shaman).toContain("bespoke");
    for(const id of DORMANT_SUPPORT_PROFILE_IDS){expect(all.active[id]).toBeUndefined();expect(validLocalSignature(SUPPORT_PROFILES[id]!)).toBe(true);}
  });
  it("uses the actual supported foot and mount rig, never armor labels or an imagined generic body",()=>{
    for(const id of leaders){
      const p=SUPPORT_PROFILES[id]!;
      expect(p.id).toBe(id);expect(p.signal).toBe("release");expect(hasEraUnit(id)).toBe(true);
      expect(p.movement.bodyFamily).toBe(mounted.has(id)?"horse":"foot");
      expect(marchRig(id).kind).toBe(mounted.has(id)?MARCH_KIND.horse:MARCH_KIND.foot);
      expect(validLocalSignature(p)).toBe(true);
    }
  });
  it("preserves the prior ten land and five pilot identities without name/shape/gesture overlaps",()=>{
    const combined=qualifyReleaseRecipes({...LAND_SIGNATURE_RECIPES,...eligible});
    expect(Object.keys(combined.active)).toHaveLength(27);
    expect(Object.keys(combined.dormant)).toHaveLength(0);
    expect(Object.keys(combined.active).every(id=>RELEASE_RECIPES.active[id]===combined.active[id])).toBe(true);
    expect(DORMANT_SUPPORT_PROFILE_IDS.every(id=>RELEASE_RECIPES.dormant[id])).toBe(true);
    for(const id of leaders)expect(motionSignature(id)?.movement.recipe).toBe(SUPPORT_PROFILES[id]!.movement);
    for(const id of DORMANT_SUPPORT_PROFILE_IDS){const r=SUPPORT_PROFILES[id]!;if(r.signal==="cast")expect(motionSignature(id)?.movement.observed).toBe(r);else if(id!=="hearth_shaman"&&SUPPORT_ARRIVAL_PROFILES[id])expect(motionSignature(id)?.movement.observed).toBe(SUPPORT_ARRIVAL_PROFILES[id]);else expect(motionSignature(id)).toBeUndefined();}
    for(const id of Object.keys(LAND_SIGNATURE_RECIPES))expect(combined.active[id]).toBe(LAND_SIGNATURE_RECIPES[id]);
    for(const id of Object.keys(PHASE_ONE_SIGNATURES))expect(SUPPORT_PROFILES[id]).toBeUndefined();
    expect(Object.keys(PHASE_ONE_SIGNATURES)).toHaveLength(5);
    const records=Object.values(combined.active);
    for(const names of [records.map(r=>r.visual.name),records.map(r=>r.visual.shapeId),records.map(r=>r.movement.name),records.map(r=>r.movement.gestureId)])expect(new Set(names).size).toBe(records.length);
  });
  it("uses 17 distinctive actual local motif geometries and positional pose vectors, not color-only substitutions",()=>{
    const geometry:string[]=[],poses:string[]=[],out=new Float32Array(4);
    for(const id of leaders){
      const r=SUPPORT_PROFILES[id]!;
      geometry.push(JSON.stringify(r.visual.elements.map(({palette,opacity,...e})=>e)));
      sampleLocalPose(r.movement,1,Infinity,12,0,1,out);expect(magnitude(out)).toBe(0);
      sampleLocalPose(r.movement,-.85,Infinity,12,0,1,out);expect(magnitude(out)).toBeGreaterThan(.03);
      sampleLocalPose(r.movement,.90,1,12,0,1,out);const still=Array.from(out);expect(magnitude(still)).toBeGreaterThan(.03);
      expect(still.every((x,i)=>Number.isFinite(x)&&Math.abs(x)<=MAX_POSE_CHANNELS[i]!+1e-6)).toBe(true);
      poses.push(still.join(","));
      sampleLocalPose(r.movement,.90,1,12,1,1,out);expect(magnitude(out)).toBeLessThan(magnitude(still)*.18);
      sampleLocalPose(r.movement,0,18,12,0,1,out);expect(magnitude(out)).toBe(0);
    }
    expect(new Set(geometry).size).toBe(17);expect(new Set(poses).size).toBe(17);
  });
});

// Native game presentation witness: real generated scenario and existing
// native interaction results, never a renderer-authored contact or HP change.
import {readFileSync} from "node:fs";
import {BufferAttribute,OrthographicCamera} from "three";
import {DATA_FILE_NAMES,DataRegistry,type DataBundleInput} from "../../sim/data/registry";
import {defaultSkirmishLobbyConfig} from "../../sim/serialization/lobbySettings";
import {createDawnRuntime,serializeSnapshot,stepDawnRuntime} from "../../sim/simWorker";
import {spawnCatalogUnit} from "../../sim/pathing";
import {fxFromJsonNumber as fx} from "../../sim/math/fixed";
import {enqueueCommand} from "../../sim/worldState";
import {presentation} from "../../sim/data/presentation";
import {decodeRenderSnapshot} from "../snapshot";
import {catalogFromRegistry} from "../renderConfig";
import {MarchPoses} from "../marchPoses";
import {VfxLayer} from "../vfx/vfxLayer";
import type {EraEffects} from "../vfx/eraEffects";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
const catalog=catalogFromRegistry(registry),profiles=presentation(registry);
const camera=new OrthographicCamera(-12,12,12,-12,.1,80);camera.position.set(54,5,55);camera.lookAt(48,0,48);camera.updateMatrixWorld();
it.each(leaders)("%s receives its own pose and local motif from observed native interaction",id=>{
  const def=registry.unitsById.get(id)!,lobby=defaultSkirmishLobbyConfig(registry,19);
  Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"tiny",startAge:def.age,endAge:def.age});
  const rt=createDawnRuntime(registry,19,2,{lobby}),{session,world}=rt;
  // Use the ordinary scenario staging from nativePresentationAudit, not new
  // game rules or authored effect timing. All outputs below are game observations.
  const sep=Math.min(6,Math.max(1.05,def.range_tiles*.72)),x=48-sep/2;
  const a=spawnCatalogUnit(session,{owner:0,contentId:id,x:fx(x),y:fx(48),facing:0});
  const b=spawnCatalogUnit(session,{owner:1,contentId:id,x:fx(x+sep),y:fx(48),facing:fx(Math.PI)});
  expect(a).toBeGreaterThanOrEqual(0);expect(b).toBeGreaterThanOrEqual(0);
  enqueueCommand(world,{type:"attack",tick:world.tick,playerId:0,entityIds:[a],targetId:b,targetKind:"unit"});
  enqueueCommand(world,{type:"attack",tick:world.tick,playerId:1,entityIds:[b],targetId:a,targetKind:"unit"});
  const poses=new MarchPoses(),native=new BufferAttribute(new Float32Array(4),4),extra=new BufferAttribute(new Float32Array(4),4),rig=marchRig(id),signature=motionSignature(id)!;
  const style=profiles.get(id)?.strike==="blade"?"melee":"ranged";
  const layer=new VfxLayer(false);layer.setCatalog(catalog);layer.setProfiles(profiles);layer.setUnitRanges([...registry.units,...registry.mercenaries].map(u=>u.range_tiles));
  const era=(layer as unknown as {era:EraEffects}).era;let observed=false,visibleCue=false,peak=0;
  try{
    for(let n=0;n<40;n++){
      const packet=serializeSnapshot(rt),snap={...decodeRenderSnapshot(packet.snapshot),contacts:packet.contacts},e=snap.entities.find(row=>row.slot===a);
      if(e){poses.begin(snap.tick);poses.observe(e,rig);poses.write(e,snap.tick,native,0,style,true,0,rig);poses.writeSignature(e,snap.tick,extra,0,signature.movement,rig);peak=Math.max(peak,magnitude(extra.array));}
      if(Array.from(packet.contacts).some((source,i)=>i%2===0&&source===a&&packet.contacts[i+1]===b))observed=true;
      layer.ingest(snap,false);layer.ingest(snap);layer.update(16,camera);
      const count=era.motifLayer?.activeCount??0;visibleCue ||= count>0;
      layer.ingest(snap);layer.update(0,camera);expect(era.motifLayer?.activeCount??0).toBe(count);
      stepDawnRuntime(rt,"none");
    }
    expect(observed,id).toBe(true);expect(visibleCue,id).toBe(true);expect(peak,id).toBeGreaterThan(.03);
  }finally{layer.dispose();}
});
