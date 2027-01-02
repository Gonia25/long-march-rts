import {originalMachineSourceArt} from "../vfx/originalMachineSourceArt";
import {describe,expect,it,vi} from "vitest";
import {readFileSync} from "node:fs";
import {MACHINE_PROFILES} from "./machineProfiles";
import {AIR_PROFILES,AIR_DORMANT_IDS} from "./airProfiles";
import {NAVAL_PROFILES,NAVAL_WORK_PROFILES,NAVAL_DORMANT_IDS} from "./navalProfiles";
import {qualifyReleaseRecipes,RELEASE_RECIPES} from "./recipeRegistry";
import {LAND_SIGNATURE_RECIPES} from "./landProfiles";
import {SUPPORT_PROFILES} from "./supportProfiles";
import {motionSignature,PHASE_ONE_SIGNATURES} from "../motionSignatures";
import {RANGED_FOOT_PROFILES} from "./rangedFootProfiles";
import {hasEraUnit} from "../eraUnits/wardrobe";
import {marchRig,MARCH_KIND} from "../marchRig";
import {MAX_POSE_CHANNELS,sampleLocalPose,validLocalSignature,type LocalSignatureRecipe} from "./signatureRecipe";

// Standalone read-only qualification. These tests deliberately do not import
// the shared active registry or assert any of this batch has been integrated.
// A fitted recipe is eligible data only, not a rendered or native event proof.
const machineIds=["spiked_ram_cart","copper_war_cart","torsion_catapult","battering_ram","field_cannon","siege_breacher_wagon","gatling_team","heavy_howitzer","armored_car","landship_tank","mobile_flak","recon_gun_truck","recon_jeep","medium_ap_tank","heavy_he_tank","main_battle_tank","mobile_sam","rocket_artillery","railgun_tank","plasma_artillery","relativistic_cannon","aa_mech","laser_aa_walker","siege_walker","plasma_suppressor","swarm_titan","stellar_siege_titan"] as const;
const airIds=["biplane_bomber","biplane_fighter","dive_bomber","prop_interceptor","attack_heli","supersonic_jet","stealth_bomber","stealth_fighter","stealth_gunship","orbital_bomber","orbital_gunship","void_interceptor","fast_hover_skimmer","grav_skimmer","merc_void_corsair","hover_dreadnought","orbital_pd_skimmer","singularity_avatar"] as const;
const navalIds=["river_galley","heavy_quadrireme","war_trireme","war_galleon","frigate","ironclad","attack_sub","gunboat_destroyer","dreadnought_bb","fleet_carrier","missile_destroyer","nuclear_sub","supercarrier","railgun_cruiser","drone_sub","drone_carrier","orbital_corvette","plasma_sea_fortress"] as const;
const fishingIds=["fishing_raft","fishing_boat","steam_trawler","auto_harvester_ship"] as const;
const unsupportedAir=["obs_balloon","sensor_drone","recon_satellite","hover_carrier"] as const;
const unsupportedNaval=["log_ferry","troop_galley","steam_transport"] as const;
const release={...MACHINE_PROFILES,...AIR_PROFILES,...NAVAL_PROFILES};
const all={...release,...NAVAL_WORK_PROFILES};
const releaseIds=[...machineIds,...airIds,...navalIds];
const fittedIds=releaseIds.filter(id=>id!=="spiked_ram_cart");
const sorted=(v:readonly string[])=>[...v].sort();
const magnitude=(v:ArrayLike<number>)=>Array.from(v).reduce((sum,x)=>sum+Math.abs(x),0);
const unique=(v:readonly string[])=>expect(new Set(v).size).toBe(v.length);

describe("authored machine, air and naval candidate fit (standalone read-only)",()=>{
  it("preserves exactly 63 release recipes, four separate work recipes and seven unsupported IDs",()=>{
    expect(sorted(Object.keys(MACHINE_PROFILES))).toEqual(sorted(machineIds));
    expect(sorted(Object.keys(AIR_PROFILES))).toEqual(sorted(airIds));
    expect(sorted(Object.keys(NAVAL_PROFILES))).toEqual(sorted(navalIds));
    expect(sorted(Object.keys(NAVAL_WORK_PROFILES))).toEqual(sorted(fishingIds));
    expect(sorted(AIR_DORMANT_IDS)).toEqual(sorted(unsupportedAir));
    expect(sorted(NAVAL_DORMANT_IDS)).toEqual(sorted(unsupportedNaval));
    expect(releaseIds).toHaveLength(63);expect(Object.keys(all)).toHaveLength(67);
    unique([...releaseIds,...fishingIds,...AIR_DORMANT_IDS,...NAVAL_DORMANT_IDS]);
    for(const id of releaseIds)expect(release[id]?.signal).toBe("release");
    for(const id of fishingIds){expect(NAVAL_WORK_PROFILES[id]!.signal).toBe("work");expect(release[id]).toBeUndefined();}
    for(const id of [...AIR_DORMANT_IDS,...NAVAL_DORMANT_IDS])expect(all[id]).toBeUndefined();
    // Mixed native deployment/attack identities only author visible release;
    // no deployment, occupant, or hidden-recon event is fabricated.
    for(const id of ["swarm_titan","fleet_carrier","supercarrier","drone_carrier"])expect(release[id]!.signal).toBe("release");
  });
  it("classifies 62 fitted release recipes and leaves the bespoke Primal cart dormant",()=>{
    const qualified=qualifyReleaseRecipes(release);
    expect(sorted(Object.keys(qualified.active))).toEqual(sorted(fittedIds));
    expect(sorted(Object.keys(qualified.dormant))).toEqual(["spiked_ram_cart"]);
    expect(qualified.dormant.spiked_ram_cart).toContain("bespoke");
    expect(hasEraUnit("spiked_ram_cart")).toBe(false);
    // Even including all four work rows in the standalone restrictive gate
    // must not activate them before a verified dedicated observer exists.
    const withWork=qualifyReleaseRecipes(all);
    expect(sorted(Object.keys(withWork.active))).toEqual(sorted(fittedIds));
    expect(sorted(Object.keys(withWork.dormant))).toEqual(sorted(["spiked_ram_cart",...fishingIds]));
    for(const id of fishingIds){expect(hasEraUnit(id)).toBe(true);expect(marchRig(id).kind).toBe(MARCH_KIND.vessel);expect(withWork.dormant[id]).toContain("event adapter");}
    for(const id of [...unsupportedAir,...unsupportedNaval])expect(withWork.active[id]).toBeUndefined();
  });
  it.each(fittedIds)("%s matches its actual supported catalogue rig, no imagined attachment",id=>{
    const r=release[id]!;expect(r.id).toBe(id);expect(r.signal).toBe("release");expect(validLocalSignature(r)).toBe(true);expect(hasEraUnit(id)).toBe(true);
    expect(marchRig(id).kind).toBe(MARCH_KIND[r.movement.bodyFamily]);
    expect(qualifyReleaseRecipes({[id]:r}).active[id]).toBe(r);
    if(r.movement.bodyFamily!=="walker")for(const q of [r.movement.prepare,r.movement.release,r.movement.settle])expect(q[2]).toBe(0);
  });
  it("keeps independent pilot, leader and land identities collision-free, preserving prior runtime identities",()=>{
    const prior={...LAND_SIGNATURE_RECIPES,...SUPPORT_PROFILES,...RANGED_FOOT_PROFILES};
    for(const id of Object.keys(all)){expect(prior[id]).toBeUndefined();expect(PHASE_ONE_SIGNATURES[id]).toBeUndefined();}
    const priorFit=qualifyReleaseRecipes(prior),combined=qualifyReleaseRecipes({...prior,...all});
    expect(Object.keys(combined.active).length).toBe(Object.keys(priorFit.active).length+fittedIds.length);
    for(const [id,r] of Object.entries(priorFit.active))expect(combined.active[id]).toBe(r);
    for(const id of fittedIds)expect(combined.active[id]).toBe(release[id]);
    for(const id of Object.keys(priorFit.dormant))expect(combined.dormant[id]).toBe(priorFit.dormant[id]);
    const rows=[...Object.values(prior),...Object.values(all)];
    for(const identity of [rows.map(r=>r.id),rows.map(r=>r.visual.name),rows.map(r=>r.visual.shapeId),rows.map(r=>r.movement.name),rows.map(r=>r.movement.gestureId)])unique(identity);
    expect(Object.keys(PHASE_ONE_SIGNATURES)).toHaveLength(5);
    const fittedGround=machineIds.filter(id=>id!=="spiked_ram_cart");
    expect(fittedGround.every(id=>RELEASE_RECIPES.active[id]===MACHINE_PROFILES[id]&&motionSignature(id)?.movement.recipe===MACHINE_PROFILES[id]!.movement)).toBe(true);
    expect(RELEASE_RECIPES.dormant.spiked_ram_cart).toContain("bespoke");
    expect(airIds.every(id=>RELEASE_RECIPES.active[id]===AIR_PROFILES[id]&&motionSignature(id)?.movement.recipe===AIR_PROFILES[id]!.movement)).toBe(true);
    expect(navalIds.every(id=>RELEASE_RECIPES.active[id]===NAVAL_PROFILES[id]&&motionSignature(id)?.movement.recipe===NAVAL_PROFILES[id]!.movement)).toBe(true);
    expect(fishingIds.every(id=>motionSignature(id)?.movement.observed===NAVAL_WORK_PROFILES[id])).toBe(true);
    // These remain without release profiles. Recon may use a distinct
    // observed native travel source only; never activate detection.
    expect([...AIR_DORMANT_IDS,...NAVAL_DORMANT_IDS].every(id=>RELEASE_RECIPES.active[id]===undefined)).toBe(true);
    for(const id of AIR_DORMANT_IDS.slice(0,3))expect(motionSignature(id)?.movement.observed?.signal).toBe("travel");
  });
  it("has 67 different authored geometries even when palette and opacity are removed",()=>{
    const rows=Object.values(all);
    for(const r of rows)expect(validLocalSignature(r)).toBe(true);
    unique(rows.map(r=>JSON.stringify(r.visual.elements.map(({palette,opacity,...e})=>e))));
    unique(rows.map(r=>JSON.stringify([r.movement.prepare,r.movement.release,r.movement.settle,r.movement.settleFraction,r.movement.travelAttenuation,r.movement.alternateTwist])));
  });
  it("has individual bounded local motion responses, with no manufactured release/recovery and travel attenuation",()=>{
    const out=new Float32Array(4),responses:string[]=[];
    for(const r of Object.values(all) as LocalSignatureRecipe[]){
      const p=r.movement;
      sampleLocalPose(p,1,Infinity,12,0,1,out);expect(magnitude(out),r.id).toBe(0);
      sampleLocalPose(p,-.85,Infinity,12,0,1,out);expect(magnitude(out),r.id).toBeGreaterThan(.01);
      sampleLocalPose(p,.90,1,12,0,1,out);const still=Array.from(out);expect(magnitude(still),r.id).toBeGreaterThan(.01);
      expect(still.every((x,i)=>Number.isFinite(x)&&Math.abs(x)<=MAX_POSE_CHANNELS[i]!+1e-6),r.id).toBe(true);
      responses.push(still.join(","));
      sampleLocalPose(p,.90,1,12,1,1,out);expect(magnitude(out),r.id).toBeLessThan(magnitude(still));
      sampleLocalPose(p,.90,1,12,0,0,out);for(const i of [0,2,3])expect(out[i]).toBeCloseTo(still[i]!,6);expect(out[1]).toBeCloseTo((p.alternateTwist?-1:1)*still[1]!,6);
      sampleLocalPose(p,0,18,12,0,1,out);expect(magnitude(out),r.id).toBe(0);
      sampleLocalPose(p,NaN,1,12,0,1,out);expect(magnitude(out),r.id).toBe(0);
    }
    unique(responses);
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
import {Terrain} from "../../sim/world/tileMap";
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
function witness(id:string,concealedSource=false){
  const def=registry.unitsById.get(id)??registry.mercenariesById.get(id)!,age="unlock_age" in def?def.unlock_age:def.age,lobby=defaultSkirmishLobbyConfig(registry,19);
  const water=(navalIds as readonly string[]).includes(id);
  Object.assign(lobby,{mapTypeId:water?"large_islands":"great_plains",mapSizeId:"tiny",startAge:age,endAge:age});
  const rt=createDawnRuntime(registry,19,2,{lobby}),{session,world}=rt;
  // Use the ordinary scenario staging from nativePresentationAudit, not new
  // game rules or authored effect timing. All outputs below are game observations.
  const sep=Math.min(6,Math.max(1.05,def.range_tiles*.72));
  let x=48-sep/2,z=48;
  if(water){
    const {mapWidth:w,mapHeight:h,tiles,occupied}=world.match;let pad:{x:number,z:number}|undefined;
    // Select an existing water pocket in the authored generated map. No map
    // or visibility mutation; the actual native world owns all observations.
    for(let row=8;row<h-8&&!pad;row++)for(let col=8;col<w-8&&!pad;col++){
      let clear=true;
      for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=Math.ceil(sep)+2;dx++){const i=(row+dz)*w+col+dx;if(tiles[i]!==Terrain.Water||occupied[i])clear=false;}
      if(clear)pad={x:col+.5,z:row+.5};
    }
    expect(pad,id).toBeDefined();x=pad!.x;z=pad!.z;
  }
  camera.position.set(x+6,5,z+7);camera.lookAt(x+sep/2,0,z);camera.updateMatrixWorld();
  const a=spawnCatalogUnit(session,{owner:0,contentId:id,x:fx(x),y:fx(z),facing:0});
  // The existing native visible-submarine scenario uses a surfaced observer
  // counterpart. Keep ordinary native concealment behavior, not a forced flag.
  const sub=["attack_sub","nuclear_sub","drone_sub"].includes(id);
  const b=spawnCatalogUnit(session,{owner:1,contentId:water?(sub&&!concealedSource?"missile_destroyer":"river_galley"):"legionary",x:fx(x+sep),y:fx(z),facing:fx(Math.PI)});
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
      if(e){poses.begin(snap.tick);poses.observe(e,rig,undefined,true);poses.write(e,snap.tick,native,0,style,true,0,rig);poses.writeSignature(e,snap.tick,extra,0,signature.movement,rig);peak=Math.max(peak,magnitude(extra.array));}
      if(Array.from(packet.contacts).some((source,i)=>i%2===0&&source===a&&packet.contacts[i+1]===b))observed=true;
      layer.ingest(snap,false);layer.ingest(snap);layer.update(16,camera);
      const count=era.motifLayer?.activeCount??0,own=ownEmits();visibleCue ||= own>0 || id==="singularity_avatar"&&(era.avatarEchoes?.admitted??0)>0;
      layer.ingest(snap);layer.update(0,camera);expect(era.motifLayer?.activeCount??0).toBe(count);expect(ownEmits()).toBe(own);
      stepDawnRuntime(rt,"none");
    }
    console.log("MACHINE_PRESENTATION",JSON.stringify({id,concealedSource,observed,visibleCue,peak,ownEmits:ownEmits()}));
    return {observed,visibleCue,peak};
  }finally{emit.mockRestore();layer.dispose();}
}
it.each(machineIds.filter(id=>id!=="spiked_ram_cart"))("%s receives its own pose and local motif from observed native interaction",id=>{const r=witness(id);expect(r.observed,id).toBe(true);expect(r.visibleCue,id).toBe(true);expect(r.peak,id).toBeGreaterThan(.01);});

it.each(airIds)("%s receives its own aerial or hovering cosmetic pose and motif from observed native interaction",id=>{const r=witness(id);expect(r.observed,id).toBe(true);expect(r.visibleCue,id).toBe(true);expect(r.peak,id).toBeGreaterThan(.01);});

it.each(navalIds)("%s receives its own waterborne cosmetic pose and motif from observed native interaction",id=>{const r=witness(id);expect(r.observed,id).toBe(true);expect(r.visibleCue,id).toBe(true);expect(r.peak,id).toBeGreaterThan(.01);});

it.each(["attack_sub","nuclear_sub","drone_sub"])("%s preserves native submerged concealment with zero new decorative cue",id=>{const r=witness(id,true);expect(r.observed,id).toBe(true);expect(r.visibleCue,id).toBe(false);});
