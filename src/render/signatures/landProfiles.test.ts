import { describe,expect,it } from "vitest";
import { LAND_SIGNATURE_RECIPES } from "./landProfiles";
import { RELEASE_RECIPES } from "./recipeRegistry";
import { sampleLocalPose,validLocalSignature } from "./signatureRecipe";
import { motionSignature,PHASE_ONE_SIGNATURES } from "../motionSignatures";
const ids=["copper_axeman","legionary","merc_privateer_sapper","singularity_vanguard","flint_spearman","alloy_phalanx","merc_sellsword_pike","halberdier","exo_breacher","synth_construct"];
const magnitude=(a:ArrayLike<number>)=>Array.from(a).reduce((n,x)=>n+Math.abs(x),0);
describe("first additional authored land signatures",()=>{
  it("preserves all ten independently authored fitted release profiles; leaves the pilot unchanged",()=>{
    expect(Object.keys(LAND_SIGNATURE_RECIPES).sort()).toEqual([...ids].sort());
    expect(ids.every(id=>RELEASE_RECIPES.active[id]===LAND_SIGNATURE_RECIPES[id])).toBe(true);
    expect(Object.keys(PHASE_ONE_SIGNATURES)).toHaveLength(5);expect(motionSignature("field_medic")?.movement.observed?.signal).toBe("supportArrival");
  });
  it("has distinct motif geometry and local pose phases for every unit, not color-only variants",()=>{
    const motifs=[],gestures=[],out=new Float32Array(4);
    for(const id of ids){const r=LAND_SIGNATURE_RECIPES[id]!;expect(validLocalSignature(r)).toBe(true);
      expect(motionSignature(id)?.visual.recipe).toBe(r.visual);expect(motionSignature(id)?.movement.recipe).toBe(r.movement);
      motifs.push(JSON.stringify(r.visual.elements.map(({palette,opacity,...e})=>e)));
      sampleLocalPose(r.movement,1,Infinity,12,0,1,out);expect(magnitude(out)).toBe(0);
      sampleLocalPose(r.movement,.90,1,12,0,1,out);expect(magnitude(out)).toBeGreaterThan(.03);
      gestures.push(Array.from(out).join(","));
      sampleLocalPose(r.movement,0,18,12,0,1,out);expect(magnitude(out)).toBe(0);
    }
    expect(new Set(motifs).size).toBe(10);expect(new Set(gestures).size).toBe(10);
  });
});

// Native filtered snapshot presentation witness for every opted-in identity.
// This is an event-observer regression, not a game-rule or combat-mechanic test.
import { readFileSync } from "node:fs";
import { OrthographicCamera,BufferAttribute } from "three";
import { DATA_FILE_NAMES,DataRegistry,type DataBundleInput } from "../../sim/data/registry";
import { presentation } from "../../sim/data/presentation";
import { SCALE } from "../../sim/math/fixed";
import { ORDER_ATTACK } from "../../sim/pathing/session";
import { ANIM_BIT_ATTACKING } from "../../sim/world/siteDisplay";
import { catalogFromRegistry } from "../renderConfig";
import { MarchPoses } from "../marchPoses";
import { marchRig } from "../marchRig";
import { VfxLayer } from "../vfx/vfxLayer";
import type { EraEffects } from "../vfx/eraEffects";
import { machineContactRecipe } from "../vfx/machineContactArt";
import type { SnapshotEntity,RenderSnapshot } from "../types";
const data=DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name=>[name.slice(0,-5),JSON.parse(readFileSync("data/"+name,"utf8"))])) as unknown as DataBundleInput);
const catalog=catalogFromRegistry(data),camera=new OrthographicCamera(-12,12,12,-12,.1,80);camera.position.set(6,5,8);camera.lookAt(3,0,1);camera.updateMatrixWorld();
function unit(id:string,slot=1,owner=0,x=1):SnapshotEntity{return {slot,typeIndex:catalog.unitIdByTypeIndex.indexOf(id),owner,hp:100,hpMax:100,posX:x*SCALE,posY:SCALE,flags:1,facing:0,cooldownTicks:0,animBits:0,orderType:ORDER_ATTACK};}
function snapshot(tick:number,entities:SnapshotEntity[],pairs:number[]=[]):RenderSnapshot{return {tick,entities,buildings:[],resources:[],contacts:new Int32Array(pairs),confirmedDeaths:new Set(),playerCivIndex:[0,1]};}
it.each(ids)("%s uses its own observed pose/location motif, no repeat or unconfirmed receiver",id=>{
  const profile=motionSignature(id)!,a=unit(id),b=unit("legionary",2,1,3),released={...a,cooldownTicks:18,animBits:ANIM_BIT_ATTACKING};
  const poses=new MarchPoses(),native=new BufferAttribute(new Float32Array(4),4),extra=new BufferAttribute(new Float32Array(4),4),rig=marchRig(id);
  poses.begin(0);poses.observe(a,rig);poses.write(a,0,native,0,"melee",true,0,rig);poses.writeSignature(a,0,extra,0,profile.movement,rig);expect(magnitude(extra.array)).toBe(0);
  poses.begin(1);poses.observe(released,rig);poses.write(released,1,native,0,"melee",true,0,rig);poses.writeSignature(released,1,extra,0,profile.movement,rig);expect(magnitude(extra.array)).toBeGreaterThan(.03);
  const layer=new VfxLayer(false);layer.setCatalog(catalog);layer.setProfiles(presentation(data));layer.setUnitRanges([...data.units,...data.mercenaries].map(u=>u.range_tiles));
  const era=(layer as unknown as {era:EraEffects}).era;const display=(s:RenderSnapshot)=>{layer.ingest(s,false);layer.ingest(s);layer.update(16,camera);};
  try{
    display(snapshot(0,[a,b]));expect(era.motifLayer).toBeUndefined();
    const event=snapshot(1,[released,{...b,hp:81}],[1,2]);display(event);
    // Independently authored contact-only pair is in addition to the earlier
    // source/receiver attack motif, on this actual confirmed paired receipt.
    const contact=machineContactRecipe(id,false);
    const expected=(profile.visual.anchor==="both"?2:1)+(contact?(contact.first?2:1):0);
    expect(era.motifLayer?.activeCount).toBe(expected);
    display(event);expect(era.motifLayer?.activeCount).toBe(expected);
    layer.resetPlayback();expect(era.motifLayer?.activeCount).toBe(0);
    display(snapshot(0,[a,b]));display(snapshot(1,[released,b],[1,2]));expect(era.motifLayer?.activeCount).toBe(profile.visual.anchor==="receiver"?0:1);
  }finally{layer.dispose();}
});
