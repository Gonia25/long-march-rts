import {describe,it,expect} from "vitest";
import {BufferAttribute} from "three";
import {MarchPoses} from "../march";
import {ANIM_BIT_ATTACKING,ANIM_BIT_MOVING} from "../../sim/world/siteDisplay";
import {ORDER_ATTACK} from "../../sim/pathing/session";
import {ARM_MOTION,Form} from "./form";
import {buildEraUnitKit} from ".";
import type {SnapshotEntity} from "../types";
const actor:SnapshotEntity={slot:19,owner:0,typeIndex:24,flags:0,hp:100,hpMax:100,posX:1,posY:2,facing:0,orderType:ORDER_ATTACK};
const sample=(pose:MarchPoses,tick:number,cooldownTicks:number,style:"legacy"|"melee"|"ranged"="melee",animBits=ANIM_BIT_ATTACKING)=>{
 const a=new BufferAttribute(new Float32Array(3),3);pose.begin(tick);pose.write({...actor,cooldownTicks,animBits},tick,a,0,style);return a.getZ(0);
};
describe("authored later-age articulation",()=>{
 it("tracks releases between paints and retains eased follow-through plus a non-hit preparation for a repeat",()=>{
  const pose=new MarchPoses();
  expect(sample(pose,1,0)).toBe(0);
  pose.begin(2);pose.observe({...actor,cooldownTicks:26,animBits:ANIM_BIT_ATTACKING});
  pose.begin(3);pose.observe({...actor,cooldownTicks:25,animBits:ANIM_BIT_ATTACKING});
  expect(sample(pose,4,24)).toBeGreaterThan(.97);
  for(let t=5;t<=22;t++)sample(pose,t,28-t);
  expect(sample(pose,23,5)).toBeLessThan(0);
  expect(sample(pose,24,4,"melee",ANIM_BIT_ATTACKING|ANIM_BIT_MOVING)).toBe(0);
  expect(sample(pose,25,26)).toBeGreaterThan(.8);
 });
 it("does not imply a contact after an absent tick, actor ownership change or rewind",()=>{
  const pose=new MarchPoses();sample(pose,1,0);sample(pose,2,20);
  pose.begin(3); // unit absent from authoritative visible frame
  expect(sample(pose,4,20)).toBe(0);
  pose.begin(5);pose.observe({...actor,owner:1,cooldownTicks:19,animBits:ANIM_BIT_ATTACKING});
  expect(sample(pose,6,26)).toBe(0);
  expect(sample(pose,2,26)).toBe(0);
 });
 it("preserves categorical shoulder, rotor and engine tags under scaled/offset rigs",()=>{
  for(const [tag,mode] of [[ARM_MOTION.slash,"slash"],[ARM_MOTION.thrust,"thrust"],[ARM_MOTION.recoil,"recoil"]] as const){
   const f=new Form(true);f.shaft([0,1.232,.042],[0,1.8,.7],.07,0xffffff);f.articulate(0,mode);f.fit(0,.797,0,.49,-.103);const g=f.geometry();const a=g.getAttribute("marchMotion");expect(Array.from({length:a.count},(_,i)=>a.getZ(i))).toEqual(Array(a.count).fill(tag));g.dispose();
  }
  for(const mode of ["rotor","swing"] as const){
   const f=new Form(true);f.shaft([0,1,0],[0,1.8,.7],.07,0xffffff);
   if(mode==="rotor")f.rotor(0,[0,1,0],false);else f.swing(0,[0,1,0],"counterweight");
   f.fit(0,1.17);const g=f.geometry(),a=g.getAttribute("marchMotion");expect(a.getZ(0)).toBe(mode==="rotor"?110:-112);g.dispose();
  }
 });
 it.each([["bastion_swordsman",84],["legionary",84],["hero_a2",84],["cuirassier",84],["bastion_knight",85],["flint_spearman",85],["heavy_crossbow",88],["line_musketeer",89],["exo_trooper",89],["singularity_avatar",101]] as const)(
  "retains articulated held equipment and arms at close and combat tiers for %s",(id,tag)=>{
   const kit=buildEraUnitKit(id);for(const g of [kit.close,kit.combat]){const data=g.getAttribute("marchMotion");let tagged=0;for(let i=0;i<data.count;i++)if(data.getZ(i)===tag)tagged++;expect(tagged,id).toBeGreaterThan(10);g.dispose();}kit.strategic.dispose();
  });
});
