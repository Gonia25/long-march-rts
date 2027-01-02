import {describe,it,expect} from "vitest";
import {EntityFlag} from "../../sim/worldState";
import {SCALE} from "../../sim/math/fixed";
import {ANIM_BIT_MOVING,ANIM_BIT_HIT,ANIM_BIT_ATTACKING} from "../../sim/world/siteDisplay";
import {SUPPORT_ARRIVAL_IDS,SUPPORT_ARRIVAL_PROFILES,supportArrivalSignal,sampleSupportArrivalPose} from "./supportArrival";
import {validLocalSignature} from "./signatureRecipe";
import type {SnapshotEntity} from "../types";
const row=(patch:Partial<SnapshotEntity>={}):SnapshotEntity=>({slot:2,typeIndex:10,owner:0,posX:40*SCALE,posY:40*SCALE,facing:0,hp:30,hpMax:50,flags:EntityFlag.Alive,animBits:ANIM_BIT_MOVING,...patch});
describe("source-only support arrival signatures",()=>{
  it("defines unique genuine local source visuals and pose samples for all nine profiles",()=>{
    const recipes=Object.values(SUPPORT_ARRIVAL_PROFILES);
    expect(recipes.map(r=>r.id)).toEqual([...SUPPORT_ARRIVAL_IDS]);
    const poses=[];const out=new Float32Array(4);
    for(const recipe of recipes){
      expect(validLocalSignature(recipe)).toBe(true);
      expect(recipe.visual.anchor).toBe("source");
      sampleSupportArrivalPose(recipe,4,0,1,out);expect(out.some(x=>x!==0)).toBe(true);
      poses.push([...out].join(","));
      for(const age of [-1,0,12,Infinity,NaN]){sampleSupportArrivalPose(recipe,age,0,1,out);expect([...out]).toEqual([0,0,0,0]);}
      sampleSupportArrivalPose(recipe,4,1,1,out);expect([...out]).toEqual([0,0,0,0]);
    }
    expect(new Set(poses).size).toBe(9);
    expect(new Set(recipes.map(r=>r.visual.shapeId)).size).toBe(9);
  });
  it("accepts only a visible locomotion stop with unchanged position and stable identity",()=>{
    const before=row(),after=row({animBits:0});
    expect(supportArrivalSignal(before,after,5,6)).toBe(true);
    for(const patch of [
      {animBits:ANIM_BIT_MOVING},{animBits:ANIM_BIT_HIT},{animBits:ANIM_BIT_ATTACKING},
      {hp:40},{owner:1},{slot:3},{typeIndex:11},{hpMax:51},{hp:0},{flags:0},
      {flags:EntityFlag.Alive|EntityFlag.Stealthed},{flags:EntityFlag.Alive|EntityFlag.Garrisoned},
      {flags:EntityFlag.Alive|EntityFlag.HomeResident},{posX:after.posX+SCALE/2},
    ])expect(supportArrivalSignal(before,{...after,...patch},5,6)).toBe(false);
    const missing={...after};delete missing.animBits;expect(supportArrivalSignal(before,missing,5,6)).toBe(false);
    expect(supportArrivalSignal(undefined,after,5,6)).toBe(false);
    expect(supportArrivalSignal(after,after,5,6)).toBe(false);
    expect(supportArrivalSignal(before,after,5,7)).toBe(false);
  });
});
