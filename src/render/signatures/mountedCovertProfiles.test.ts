import {originalMachineSourceArt} from "../vfx/originalMachineSourceArt";
import {describe,expect,it,vi} from "vitest";
import {readFileSync} from "node:fs";
import {MOUNTED_PROFILES} from "./mountedProfiles";
import {COVERT_PROFILES,COVERT_DORMANT_RECON} from "./covertProfiles";
import {qualifyReleaseRecipes,RELEASE_RECIPES} from "./recipeRegistry";
import {motionSignature,PHASE_ONE_SIGNATURES} from "../motionSignatures";
import {marchRig,MARCH_KIND} from "../marchRig";
import {hasEraUnit} from "../eraUnits/wardrobe";
import {sampleLocalPose,validLocalSignature} from "./signatureRecipe";
const mounted=["scout_rider","horse_archer","cataphract","merc_desert_raider","bastion_knight","cuirassier","dragoon"];
const covert=["merc_veiled_blade","merc_apothecary_hitman","merc_venom_hitman","merc_bionanite_saboteur","merc_singularity_saboteur","merc_void_saboteur"];
const ids=[...mounted,...covert],recipes={...MOUNTED_PROFILES,...COVERT_PROFILES};
const magnitude=(v:ArrayLike<number>)=>Array.from(v).reduce((sum,x)=>sum+Math.abs(x),0);
describe("individually authored mounted and covert cosmetic identities",()=>{
  it("fits exactly thirteen explicit identities and preserves unsupported recon detection as dormant",()=>{
    const result=qualifyReleaseRecipes(recipes);expect(Object.keys(result.active).sort()).toEqual([...ids].sort());expect(Object.keys(result.dormant)).toHaveLength(0);
    expect(COVERT_DORMANT_RECON.id).toBe("scout_hound");expect(RELEASE_RECIPES.active.scout_hound).toBeUndefined();expect(motionSignature("scout_hound")?.movement.observed?.signal).toBe("travel");
    for(const id of ids){const r=recipes[id]!;expect(validLocalSignature(r)).toBe(true);expect(hasEraUnit(id)).toBe(true);expect(marchRig(id).kind).toBe(MARCH_KIND[r.movement.bodyFamily]);expect(RELEASE_RECIPES.active[id]).toBe(r);expect(motionSignature(id)?.movement.recipe).toBe(r.movement);expect(PHASE_ONE_SIGNATURES[id]).toBeUndefined();}
  });
  it("keeps independent local contour shapes and bounded poses, never a color-only fallback",()=>{
    const geo=[],pose=[],out=new Float32Array(4);for(const id of ids){const r=recipes[id]!;geo.push(JSON.stringify(r.visual.elements.map(({palette,opacity,...e})=>e)));sampleLocalPose(r.movement,1,Infinity,12,0,1,out);expect(magnitude(out)).toBe(0);sampleLocalPose(r.movement,.90,1,12,0,1,out);expect(magnitude(out)).toBeGreaterThan(.01);pose.push(Array.from(out).join(","));}
    expect(new Set(geo).size).toBe(13);expect(new Set(pose).size).toBe(13);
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
import {enqueueCommand,EntityFlag} from "../../sim/worldState";
import {ANIM_BIT_ATTACKING} from "../../sim/world/siteDisplay";
import type {SnapshotEntity} from "../types";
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
const concealedIds=["merc_apothecary_hitman","merc_venom_hitman"];
function witness(id:string,concealedSource=false){
  const def=registry.unitsById.get(id)??registry.mercenariesById.get(id)!,age="unlock_age" in def?def.unlock_age:def.age,lobby=defaultSkirmishLobbyConfig(registry,19);
  Object.assign(lobby,{mapTypeId:"great_plains",mapSizeId:"tiny",startAge:age,endAge:age});
  const rt=createDawnRuntime(registry,19,2,{lobby}),{session,world}=rt;
  // Use the ordinary scenario staging from nativePresentationAudit, not new
  // game rules or authored effect timing. All outputs below are game observations.
  const sep=Math.min(6,Math.max(1.05,def.range_tiles*.72)),x=48-sep/2;
  const a=spawnCatalogUnit(session,{owner:0,contentId:id,x:fx(x),y:fx(48),facing:0});
  const b=spawnCatalogUnit(session,{owner:1,contentId:concealedIds.includes(id)&&!concealedSource?"scout_hound":"legionary",x:fx(x+sep),y:fx(48),facing:fx(Math.PI)});
  expect(a).toBeGreaterThanOrEqual(0);expect(b).toBeGreaterThanOrEqual(0);
  enqueueCommand(world,{type:"attack",tick:world.tick,playerId:0,entityIds:[a],targetId:b,targetKind:"unit"});
  enqueueCommand(world,{type:"attack",tick:world.tick,playerId:1,entityIds:[b],targetId:a,targetKind:"unit"});
  const poses=new MarchPoses(),native=new BufferAttribute(new Float32Array(4),4),extra=new BufferAttribute(new Float32Array(4),4),rig=marchRig(id),signature=motionSignature(id)!;
  const style=profiles.get(id)?.strike==="blade"?"melee":"ranged";
  const layer=new VfxLayer(false);layer.setCatalog(catalog);layer.setProfiles(profiles);layer.setUnitRanges([...registry.units,...registry.mercenaries].map(u=>u.range_tiles));
  const era=(layer as unknown as {era:EraEffects}).era;let observed=false,sourceObserved=false,visibleCue=false,peak=0,previous:SnapshotEntity|undefined;
  const expected=originalMachineSourceArt(id,signature.visual.recipe),selected=(era as unknown as {machineSourceMotifs:unknown[]}).machineSourceMotifs[catalog.unitIdByTypeIndex.indexOf(id)]??signature.visual.recipe;
  expect(selected).toEqual(expected??signature.visual.recipe);
  const emit=vi.spyOn(MotifEffects.prototype,"emit"),ownEmits=()=>emit.mock.calls.filter(call=>call[0]===selected).length;
  try{
    for(let n=0;n<(concealedIds.includes(id)&&!concealedSource?100:40);n++){
      const packet=serializeSnapshot(rt),snap={...decodeRenderSnapshot(packet.snapshot),contacts:packet.contacts},e=snap.entities.find(row=>row.slot===a);
      if(e){if(previous&&previous.owner===e.owner&&previous.typeIndex===e.typeIndex&&(e.cooldownTicks??0)>(previous.cooldownTicks??0)&&!!((e.animBits??0)&ANIM_BIT_ATTACKING)&&!(e.flags&EntityFlag.Stealthed))sourceObserved=true;previous=e;poses.begin(snap.tick);poses.observe(e,rig);poses.write(e,snap.tick,native,0,style,true,0,rig);poses.writeSignature(e,snap.tick,extra,0,signature.movement,rig);peak=Math.max(peak,magnitude(extra.array));}
      if(Array.from(packet.contacts).some((source,i)=>i%2===0&&source===a&&packet.contacts[i+1]===b))observed=true;
      layer.ingest(snap,false);layer.ingest(snap);layer.update(16,camera);
      const count=era.motifLayer?.activeCount??0,own=ownEmits();visibleCue ||= own>0;
      layer.ingest(snap);layer.update(0,camera);expect(era.motifLayer?.activeCount??0).toBe(count);expect(ownEmits()).toBe(own);
      stepDawnRuntime(rt,"none");
    }
    console.log("MOUNTED_COVERT_PRESENTATION",JSON.stringify({id,concealedSource,observed,sourceObserved,visibleCue,peak,ownEmits:ownEmits()}));
    return {observed,sourceObserved,visibleCue,peak};
  }finally{emit.mockRestore();layer.dispose();}
}
it.each(ids)("%s receives its own pose and local motif from observed native interaction",id=>{const r=witness(id);
  // These two authored source-only identities do not expose a native paired
  // recipient event. Require the actual visible source release instead.
  if(concealedIds.includes(id)){expect(recipes[id]!.visual.anchor).toBe("source");expect(r.observed,id).toBe(false);expect(r.sourceObserved,id).toBe(true);}else expect(r.observed,id).toBe(true);
  expect(r.visibleCue,id).toBe(true);expect(r.peak,id).toBeGreaterThan(.03);});

it.each(concealedIds)("%s preserves concealed native presentation with no new decorative cue",id=>{const r=witness(id,true);expect(r.sourceObserved,id).toBe(false);expect(r.visibleCue,id).toBe(false);});
