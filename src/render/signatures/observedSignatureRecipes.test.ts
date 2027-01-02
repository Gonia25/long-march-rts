import {describe,expect,it} from "vitest";
import {SUPPORT_PROFILES} from "./supportProfiles";
import {NAVAL_WORK_PROFILES} from "./navalProfiles";
import {LAND_SIGNATURE_RECIPES} from "./landProfiles";
import {RANGED_FOOT_PROFILES} from "./rangedFootProfiles";
import {qualifyReleaseRecipes} from "./recipeRegistry";
import {OBSERVED_CAST_IDS,OBSERVED_FISHING_IDS,qualifyObservedSignatureRecipes,observedSignatureRecipeForSource,sampleObservedSignaturePose} from "./observedSignatureRecipes";
import {MAX_POSE_CHANNELS} from "./signatureRecipe";
import {OBSERVED_SIGNATURE_RECIPES,motionSignature} from "../motionSignatures";
import type {SnapshotEntity} from "../types";
import {SCALE} from "../../sim/math/fixed";
import {EntityFlag} from "../../sim/worldState";
import {ANIM_BIT_CAST,ANIM_BIT_MOVING,ANIM_BIT_DELAY} from "../../sim/world/siteDisplay";
import {NavalOrder} from "../../sim/world/navalOrders";
const ids=[...OBSERVED_CAST_IDS,...OBSERVED_FISHING_IDS];
const all={...SUPPORT_PROFILES,...NAVAL_WORK_PROFILES};
const qualified=qualifyObservedSignatureRecipes(all);
const names=[...ids,"civilian","field_medic","hero_a2","log_ferry"];
const actor=(id:string,overrides:Partial<SnapshotEntity>={}):SnapshotEntity=>({slot:9,owner:0,typeIndex:names.indexOf(id),flags:EntityFlag.Alive,hp:100,hpMax:100,posX:12*SCALE,posY:19*SCALE,facing:0,animBits:0,carryAmount:0,carryResource:-1,...overrides});
const select=(before:SnapshotEntity|undefined,now:SnapshotEntity,last?:number,gap=1)=>observedSignatureRecipeForSource(qualified.active,names,before,now,10,10+gap,last);
const magnitude=(v:ArrayLike<number>)=>Array.from(v).reduce((sum,x)=>sum+Math.abs(x),0);
const sorted=(v:readonly string[])=>[...v].sort();

describe("independently authored source-only actual cast and fishing candidate adapter",()=>{
  it("qualifies exactly four cast and four native fishing profiles without support, transport, release or fallback activation",()=>{
    expect(sorted(Object.keys(qualified.active))).toEqual(sorted(ids));
    for(const id of ids){expect(qualified.active[id]).toBe(all[id]);expect(qualified.active[id]!.visual.anchor).toBe("source");expect(OBSERVED_SIGNATURE_RECIPES[id]).toBe(all[id]);expect(motionSignature(id)?.movement.observed).toBe(all[id]);}
    for(const id of ["field_medic","hearth_shaman","civilian","hero_a2","hero_a1","log_ferry"])expect(qualified.active[id]).toBeUndefined();
    const wrong=qualifyObservedSignatureRecipes({storm_caller:{...all.storm_caller!,visual:{...all.storm_caller!.visual,anchor:"both"}},elder_prophet:{...all.elder_prophet!,signal:"support"},fishing_raft:{...all.fishing_raft!,movement:{...all.fishing_raft!.movement,bodyFamily:"foot"}},log_ferry:{...all.fishing_raft!,id:"log_ferry"}});
    expect(Object.keys(wrong.active)).toHaveLength(0);
  });
  it("preserves existing 57 release recipes, distinct identity and motif/gesture metadata",()=>{
    const release=qualifyReleaseRecipes({...LAND_SIGNATURE_RECIPES,...SUPPORT_PROFILES,...RANGED_FOOT_PROFILES});
    expect(Object.keys(release.active)).toHaveLength(57);
    for(const id of ids)expect(release.active[id]).toBeUndefined();
    const records=[...Object.values(release.active),...Object.values(qualified.active)];
    for(const names of [records.map(r=>r.visual.name),records.map(r=>r.visual.shapeId),records.map(r=>r.movement.name),records.map(r=>r.movement.gestureId)])expect(new Set(names).size).toBe(records.length);
  });
  it.each(OBSERVED_CAST_IDS)("%s requires a true visible rising native cast, no repeated or inferred result",id=>{
    const before=actor(id),now=actor(id,{animBits:ANIM_BIT_CAST});
    expect(select(before,now)).toBe(all[id]);
    expect(select(before,now,11)).toBeUndefined();expect(select(now,now)).toBeUndefined();
    expect(select(before,{...now,animBits:ANIM_BIT_DELAY})).toBeUndefined();
    expect(select(undefined,now)).toBeUndefined();expect(select(before,{...now,flags:EntityFlag.Alive|EntityFlag.Stealthed})).toBeUndefined();
    expect(select(before,{...now,posX:now.posX+2*SCALE})).toBeUndefined();expect(select(before,now,undefined,5)).toBeUndefined();
  });
  it.each(OBSERVED_FISHING_IDS)("%s requires actual positive native cargo gain, including a real final catch transition",id=>{
    const before=actor(id,{orderType:NavalOrder.Fishing,carryAmount:2,carryResource:0}),now=actor(id,{orderType:NavalOrder.FishDropoff,carryAmount:5,carryResource:0,animBits:ANIM_BIT_MOVING});
    expect(select(before,now)).toBe(all[id]);expect(select(before,now,11)).toBeUndefined();
    expect(select(before,{...now,carryAmount:2})).toBeUndefined();expect(select(before,{...now,carryAmount:0})).toBeUndefined();
    expect(select(before,{...now,orderType:0})).toBeUndefined();expect(select(undefined,now)).toBeUndefined();
    expect(select(before,{...now,owner:1})).toBeUndefined();expect(select(before,{...now,typeIndex:names.indexOf("log_ferry")})).toBeUndefined();
  });
  it("samples positive confirmed existing pose envelope only; no fabricated preparation, stale cue or inferred treatment",()=>{
    const out=new Float32Array(4),geometry:string[]=[],vectors:string[]=[];
    for(const id of ids){
      const recipe=qualified.active[id]!;
      geometry.push(JSON.stringify(recipe.visual.elements.map(({palette,opacity,...e})=>e)));
      sampleObservedSignaturePose(recipe,1,Infinity,12,0,1,out);expect(magnitude(out)).toBe(0);
      sampleObservedSignaturePose(recipe,-.8,1,12,0,1,out);expect(magnitude(out)).toBe(0);
      sampleObservedSignaturePose(recipe,.8,1,12,0,1,out);const still=Array.from(out);expect(magnitude(still)).toBeGreaterThan(.03);
      expect(still.every((x,i)=>Number.isFinite(x)&&Math.abs(x)<=MAX_POSE_CHANNELS[i]!+1e-6)).toBe(true);vectors.push(still.join(","));
      sampleObservedSignaturePose(recipe,.8,12,12,0,1,out);expect(magnitude(out)).toBe(0);
    }
    expect(new Set(geometry).size).toBe(8);expect(new Set(vectors).size).toBe(8);
    sampleObservedSignaturePose(SUPPORT_PROFILES.field_medic!,.8,1,12,0,1,out);expect(magnitude(out)).toBe(0);
    expect(select(actor("field_medic",{hp:80}),actor("field_medic"))).toBeUndefined();
  });
});
