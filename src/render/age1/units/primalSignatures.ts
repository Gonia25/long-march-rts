import * as THREE from "three";
import {PRIMAL_DORMANT_PROFILES} from "../../signatures/primalProfiles";
import {SUPPORT_ARRIVAL_PROFILES} from "../../signatures/supportArrival";
import {SUPPORT_PROFILES} from "../../signatures/supportProfiles";
import type {LocalPoseRecipe} from "../../signatures/signatureRecipe";
import type {SnapshotEntity} from "../../types";
import {observedSignatureContinuity} from "../../signatures/observedSignals";
import {ORDER_GATHER,ORDER_DROPOFF} from "./selectAnim";
import type {TransferReceipt} from "../../vfx/peacefulContactArt";

/** Existing fitted Primal GLB clips only. The local upper-body variation
 * adds no animation row, model, stride or native event. All lower body and
 * actual contact-bracketing keys remain byte-identical; grip/socket baking
 * uses the same modified authored pose as its visible geometry. */
const workClips=new Set(["chop","gather","mine","build","water","hunt"]);
const roles=new Set(["clubman","trail_scout","rock_slinger","hero_a1","civilian","civilian_f","hearth_shaman"]);
function recipeFor(role:string,name:string):LocalPoseRecipe|undefined {
  if(role==="civilian"||role==="civilian_f")return workClips.has(name)?SUPPORT_PROFILES.civilian?.movement:undefined;
  if(role==="hearth_shaman")return name==="heal"?SUPPORT_PROFILES.hearth_shaman?.movement:name==="walk"?SUPPORT_ARRIVAL_PROFILES.hearth_shaman?.movement:undefined;
  if(role==="hero_a1")return name==="attack"?SUPPORT_PROFILES.hero_a1?.movement:undefined;
  return name===(role==="rock_slinger"?"throw":"attack")?PRIMAL_DORMANT_PROFILES[role]?.movement:undefined;
}
const contactPhase=(role:string)=>role==="rock_slinger"||role==="civilian"||role==="civilian_f"?9/16:.5;
export function primalSignatureClip(source:THREE.AnimationClip,role:string):THREE.AnimationClip {
  const name=source.name.toLowerCase(),recipe=recipeFor(role,name);if(!recipe||!(source.duration>0))return source;
  const clip=source.clone(),contact=contactPhase(role),q=new THREE.Quaternion(),delta=new THREE.Quaternion(),euler=new THREE.Euler();
  for(const track of clip.tracks){
    const bone=track.name.split(".")[0];
    if(!track.name.endsWith(".quaternion")||(bone!=="Chest"&&bone!=="Spine"&&bone!=="Head")||track.times.length<4)continue;
    const times=track.times,last=times.length-1,begin=times[0]!,duration=times[last]!-begin;if(!(duration>0))continue;
    const at=begin+duration*contact;
    let hi=1;while(hi<last&&times[hi]!<at)hi++;
    const lo=hi-1;
    // Rotations at either bracketing native sample stay untouched, even
    // when the release is between keys (e.g. original 29-key sling clip).
    for(let i=1;i<last;i++){
      if(i===lo||i===hi)continue;
      const phase=(times[i]!-begin)/duration,pre=phase<contact;
      const u=pre?phase/contact:(phase-contact)/(1-contact);
      const wave=Math.sin(Math.PI*Math.max(0,Math.min(1,u)));
      const settle=pre?0:Math.sin(Math.PI*Math.max(0,Math.min(1,u/recipe.settleFraction)))*wave;
      const c=pre?recipe.prepare:recipe.release;
      const dip=c[0]*wave+recipe.settle[0]*settle,twist=c[1]*wave+recipe.settle[1]*settle,open=c[2]*wave+recipe.settle[2]*settle,pitch=c[3]*wave+recipe.settle[3]*settle;
      // Small torso-local rotations distribute visible weight, not hand or
      // foot displacement. The existing skeleton remains authoritative.
      const weight=bone==="Chest"?.66:bone==="Spine"?.34:-.28;
      euler.set((pitch+.22*dip)*weight,twist*weight,open*.34*weight,"YXZ");
      q.fromArray(track.values,i*4).premultiply(delta.setFromEuler(euler)).normalize().toArray(track.values,i*4);
    }
  }
  return clip;
}
export function primalSignatureClips(source:THREE.AnimationClip[],role?:string):THREE.AnimationClip[]{
  return role&&roles.has(role)?source.map(clip=>primalSignatureClip(clip,role)):source;
}

/** Existing cart action pose only. Local vertical compression is zero at
 * idle, native contact and recovery endpoints; root and timing stay fixed. */
export function primalRamCompression(phase:number):number{
  if(!Number.isFinite(phase)||phase<=0||phase>=1||phase===.5)return 1;
  const u=phase<.5?phase*2:(phase-.5)*2;return 1-(phase<.5?.036:.052)*Math.sin(Math.PI*u)**2;
}

/** Source-only observed worker transfer. No animation loop, guessed job or
 * HP change can create a resource decoration. */
function transferReceipt(before:SnapshotEntity,current:SnapshotEntity,previousTick:number,tick:number):TransferReceipt|undefined {
  if(!observedSignatureContinuity(before,current,previousTick,tick))return undefined;
  const a=before.carryAmount,b=current.carryAmount,r=current.carryResource,old=before.carryResource;
  if(!Number.isInteger(a)||!Number.isInteger(b)||a===undefined||b===undefined||a<0||b<0)return undefined;
  const valid=(v:number|undefined):v is number=>v!==undefined&&Number.isInteger(v)&&v>=0&&v<6;
  if(b>a&&(before.orderType===ORDER_GATHER||current.orderType===ORDER_GATHER)&&(current.orderType===ORDER_GATHER||current.orderType===ORDER_DROPOFF)&&valid(r)&&(a===0||old===r))return {resource:r,phase:"gather"};
  if(a>0&&b===0&&before.orderType===ORDER_DROPOFF&&valid(old))return {resource:old,phase:"deposit"};
  return undefined;
}

export function observedPrimalTransferReceipt(before:SnapshotEntity,current:SnapshotEntity,previousTick:number,tick:number):TransferReceipt|undefined{
  return tick===previousTick+1?transferReceipt(before,current,previousTick,tick):undefined;
}
export function observedPrimalResourceTransfer(before:SnapshotEntity,current:SnapshotEntity,previousTick:number,tick:number):number|undefined{return transferReceipt(before,current,previousTick,tick)?.resource;}
