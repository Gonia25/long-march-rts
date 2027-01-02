import {originalMachineSourceArt} from "../vfx/originalMachineSourceArt";
import {describe,expect,it,vi} from "vitest";
import {RANGED_FOOT_PROFILES} from "./rangedFootProfiles";
import {LAND_SIGNATURE_RECIPES} from "./landProfiles";
import {SUPPORT_PROFILES,DORMANT_SUPPORT_PROFILE_IDS} from "./supportProfiles";
import {qualifyReleaseRecipes,RELEASE_RECIPES} from "./recipeRegistry";
import {motionSignature,PHASE_ONE_SIGNATURES} from "../motionSignatures";
import {marchRig,MARCH_KIND} from "../marchRig";
import {hasEraUnit} from "../eraUnits/wardrobe";
import {sampleLocalPose,validLocalSignature,MAX_POSE_CHANNELS} from "./signatureRecipe";
import {readFileSync} from "node:fs";

// Exact independently assigned identities and actual fitted runtime opt-in,
// never an automatically generated fallback for an unfamiliar actor.
const ids=["shortbowman","composite_bow","heavy_crossbow","aa_gun_squad","heavy_mg","merc_shock_flamer","autocannon_squad","merc_rogue_exo",
  "bazooka_squad","manpads_squad","atgm_squad","de_aa_squad","rail_lance_inf","matchlock_gunner","assault_grenadier","line_musketeer","breech_rifleman",
  "trench_stormtrooper","smg_trooper","assault_marine","exo_trooper","pulse_vanguard","sharpshooter","at_rifleman","modern_sniper","merc_phantom_saboteur",
  "rail_sniper","phase_sniper","merc_silenced_hitman","merc_contract_marksman"];
const sorted=(v:readonly string[])=>[...v].sort();
const magnitude=(v:ArrayLike<number>)=>Array.from(v).reduce((sum,x)=>sum+Math.abs(x),0);
const catalogIds=new Set<string>([...JSON.parse(readFileSync("data/units.json","utf8")),...JSON.parse(readFileSync("data/mercenaries.json","utf8"))].map((x:{id:string})=>x.id));

describe("thirty independently authored ranged-foot local cosmetic recipes",()=>{
  it("qualifies exactly 30 assigned real catalog actors with actual fitted foot rigs",()=>{
    const result=qualifyReleaseRecipes(RANGED_FOOT_PROFILES);
    expect(new Set(ids).size).toBe(30);
    expect(sorted(Object.keys(RANGED_FOOT_PROFILES))).toEqual(sorted(ids));
    expect(sorted(Object.keys(result.active))).toEqual(sorted(ids));
    expect(Object.keys(result.dormant)).toHaveLength(0);
    for(const id of ids){
      const recipe=RANGED_FOOT_PROFILES[id]!;
      expect(catalogIds.has(id)).toBe(true);expect(hasEraUnit(id)).toBe(true);
      expect(recipe.id).toBe(id);expect(recipe.signal).toBe("release");
      expect(recipe.movement.bodyFamily).toBe("foot");expect(marchRig(id).kind).toBe(MARCH_KIND.foot);
      expect(validLocalSignature(recipe)).toBe(true);expect(recipe.visual.fadeFraction).toBeGreaterThanOrEqual(0);expect(recipe.visual.fadeFraction).toBeLessThanOrEqual(1);
    }
  });
  it("preserves already authored land/leader/pilot profiles and all 15 dormant support profiles",()=>{
    const combined=qualifyReleaseRecipes({...LAND_SIGNATURE_RECIPES,...SUPPORT_PROFILES,...RANGED_FOOT_PROFILES});
    expect(Object.keys(combined.active)).toHaveLength(57);
    expect(Object.keys(combined.active).every(id=>RELEASE_RECIPES.active[id]===combined.active[id])).toBe(true);
    expect(DORMANT_SUPPORT_PROFILE_IDS.every(id=>RELEASE_RECIPES.dormant[id])).toBe(true);
    for(const id of ids)expect(motionSignature(id)?.movement.recipe).toBe(RANGED_FOOT_PROFILES[id]!.movement);
    expect(sorted(Object.keys(combined.dormant))).toEqual(sorted(DORMANT_SUPPORT_PROFILE_IDS));
    for(const id of Object.keys(LAND_SIGNATURE_RECIPES))expect(combined.active[id]).toBe(LAND_SIGNATURE_RECIPES[id]);
    for(const id of Object.keys(SUPPORT_PROFILES)){
      expect(RANGED_FOOT_PROFILES[id]).toBeUndefined();
      if(!(DORMANT_SUPPORT_PROFILE_IDS as readonly string[]).includes(id))expect(combined.active[id]).toBe(SUPPORT_PROFILES[id]);
    }
    for(const id of Object.keys(PHASE_ONE_SIGNATURES))expect(RANGED_FOOT_PROFILES[id]).toBeUndefined();
    expect(Object.keys(PHASE_ONE_SIGNATURES)).toHaveLength(5);
    const records=Object.values(combined.active);
    for(const names of [records.map(r=>r.visual.name),records.map(r=>r.visual.shapeId),records.map(r=>r.movement.name),records.map(r=>r.movement.gestureId)])expect(new Set(names).size).toBe(records.length);
  });
  it("has 30 distinct local contour geometries without color or opacity, and separate bounded pose signatures",()=>{
    const geometry:string[]=[],prep:string[]=[],release:string[]=[],out=new Float32Array(4);
    for(const id of ids){
      const recipe=RANGED_FOOT_PROFILES[id]!;
      geometry.push(JSON.stringify(recipe.visual.elements.map(({palette,opacity,...element})=>element)));
      // A preparatory shape may be sampled, but cannot create a release.
      sampleLocalPose(recipe.movement,1,Infinity,12,0,1,out);expect(magnitude(out)).toBe(0);
      sampleLocalPose(recipe.movement,-.85,Infinity,12,0,1,out);expect(magnitude(out)).toBeGreaterThan(.03);prep.push(Array.from(out).join(","));
      sampleLocalPose(recipe.movement,.90,1,12,0,1,out);const still=Array.from(out);expect(magnitude(still)).toBeGreaterThan(.03);
      expect(still.every((x,i)=>Number.isFinite(x)&&Math.abs(x)<=MAX_POSE_CHANNELS[i]!+1e-6)).toBe(true);
      release.push(still.join(","));
      sampleLocalPose(recipe.movement,.90,1,12,1,1,out);expect(magnitude(out)).toBeLessThan(magnitude(still)*.18);
      sampleLocalPose(recipe.movement,0,18,12,0,1,out);expect(magnitude(out)).toBe(0);
    }
    expect(new Set(geometry).size).toBe(30);expect(new Set(prep).size).toBe(30);expect(new Set(release).size).toBe(30);
  });
});

// Native game presentation witness: real generated scenario and existing
// native interaction results, never a renderer-authored contact or HP change.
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
import {MotifEffects} from "./motifEffects";
const registry=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
const catalog=catalogFromRegistry(registry),profiles=presentation(registry);
const camera=new OrthographicCamera(-12,12,12,-12,.1,80);camera.position.set(54,5,55);camera.lookAt(48,0,48);camera.updateMatrixWorld();
const concealedIds=["sharpshooter","modern_sniper","merc_phantom_saboteur","rail_sniper","phase_sniper","merc_silenced_hitman","merc_contract_marksman"];
function witness(id:string,concealedOpponent=false){
  const def=registry.unitsById.get(id)??registry.mercenariesById.get(id)!,age="unlock_age" in def?def.unlock_age:def.age,lobby=defaultSkirmishLobbyConfig(registry,19);
  Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"tiny",startAge:age,endAge:age});
  const rt=createDawnRuntime(registry,19,2,{lobby}),{session,world}=rt;
  // Use the ordinary scenario staging from nativePresentationAudit, not new
  // game rules or authored effect timing. All outputs below are game observations.
  const sep=Math.min(6,Math.max(1.05,def.range_tiles*.72)),x=48-sep/2;
  const a=spawnCatalogUnit(session,{owner:0,contentId:id,x:fx(x),y:fx(48),facing:0});
  // The same-identity concealed scenario produces no visible native cue.
  // Use an ordinary visible scenario counterpart for these witnesses, without
  // changing actual game visibility or inventing an interaction.
  const b=spawnCatalogUnit(session,{owner:1,contentId:concealedIds.includes(id)&&!concealedOpponent?"legionary":id,x:fx(x+sep),y:fx(48),facing:fx(Math.PI)});
  expect(a).toBeGreaterThanOrEqual(0);expect(b).toBeGreaterThanOrEqual(0);
  enqueueCommand(world,{type:"attack",tick:world.tick,playerId:0,entityIds:[a],targetId:b,targetKind:"unit"});
  enqueueCommand(world,{type:"attack",tick:world.tick,playerId:1,entityIds:[b],targetId:a,targetKind:"unit"});
  const poses=new MarchPoses(),native=new BufferAttribute(new Float32Array(4),4),extra=new BufferAttribute(new Float32Array(4),4),rig=marchRig(id),signature=motionSignature(id)!;
  const style=profiles.get(id)?.strike==="blade"?"melee":"ranged";
  const layer=new VfxLayer(false);layer.setCatalog(catalog);layer.setProfiles(profiles);layer.setUnitRanges([...registry.units,...registry.mercenaries].map(u=>u.range_tiles));
  const era=(layer as unknown as {era:EraEffects}).era;let observed=false,visibleCue=false,peak=0;
  const expected=originalMachineSourceArt(id,signature.visual.recipe),selected=(era as unknown as {machineSourceMotifs:unknown[]}).machineSourceMotifs[catalog.unitIdByTypeIndex.indexOf(id)]??signature.visual.recipe;
  expect(selected).toEqual(expected??signature.visual.recipe);
  const emit=vi.spyOn(MotifEffects.prototype,"emit"),ownEmits=()=>emit.mock.calls.filter(call=>call[0]===selected).length;
  try{
    for(let n=0;n<40;n++){
      const packet=serializeSnapshot(rt),snap={...decodeRenderSnapshot(packet.snapshot),contacts:packet.contacts},e=snap.entities.find(row=>row.slot===a);
      if(e){poses.begin(snap.tick);poses.observe(e,rig);poses.write(e,snap.tick,native,0,style,true,0,rig);poses.writeSignature(e,snap.tick,extra,0,signature.movement,rig);peak=Math.max(peak,magnitude(extra.array));}
      if(Array.from(packet.contacts).some((source,i)=>i%2===0&&source===a&&packet.contacts[i+1]===b))observed=true;
      layer.ingest(snap,false);layer.ingest(snap);layer.update(16,camera);
      const count=era.motifLayer?.activeCount??0,own=ownEmits();visibleCue ||= own>0;
      layer.ingest(snap);layer.update(0,camera);expect(era.motifLayer?.activeCount??0).toBe(count);expect(ownEmits()).toBe(own);
      stepDawnRuntime(rt,"none");
    }
    console.log("RANGED_PRESENTATION",JSON.stringify({id,concealedOpponent,observed,visibleCue,peak,ownEmits:ownEmits()}));
    return {observed,visibleCue,peak};
  }finally{emit.mockRestore();layer.dispose();}
}
it.each(ids)("%s receives its own pose and local motif from observed native interaction",id=>{const r=witness(id);expect(r.observed,id).toBe(true);expect(r.visibleCue,id).toBe(true);expect(r.peak,id).toBeGreaterThan(.03);});
it.each(concealedIds)("%s exposes no new motif or pose when same-identity opponents remain unobserved",id=>{const r=witness(id,true);expect(r.observed,id).toBe(false);expect(r.visibleCue,id).toBe(false);expect(r.peak,id).toBe(0);});
