/** Peaceful source-confirmed cargo contacts. Only an observed native material
 * transfer can decorate the existing worker grip or actual displayed hull.
 * No external resource-site/dock identity, stockpile, passengers, new cargo,
 * weapon behavior or simulation action is inferred. */
import {NavalOrder} from "../../sim/world/navalOrders";
import {observedSignatureContinuity} from "../signatures/observedSignals";
import type {SnapshotEntity} from "../types";
import type {ParticlePool,RibbonKind} from "./particles";
export type PeacefulPhase="gather"|"deposit";
export const PEACEFUL_CONTACT_SIGNATURES=Object.freeze({
  civilian:["Harvest Fingerprint","Parcel Receipt"],
  fishing_raft:["Ripple Nest","Wicker Drop Receipt"],
  fishing_boat:["Net-Mesh Speckle","Gill-Scale Twinkle"],
  steam_trawler:["Foam Ladder","Dock Crate Dust"],
} as const);
export type PeacefulContactId=keyof typeof PEACEFUL_CONTACT_SIGNATURES;
export interface TransferReceipt{resource:number;phase:PeacefulPhase}
type Material=Parameters<ParticlePool["scatter"]>[0];
const resourceGrain:readonly Material[]=["fibre","spray","wood","chalk","alloy","grit"];
const resourceCloud:readonly Material[]=["powder","spray","powder","chalk","chalk","powder"];
export function observeFishTransfer(before:SnapshotEntity|undefined,after:SnapshotEntity,lastTick:number,tick:number):TransferReceipt|undefined{
  if(!before||tick!==lastTick+1||!observedSignatureContinuity(before,after,lastTick,tick))return undefined;
  const a=before.carryAmount,b=after.carryAmount,r=after.carryResource,old=before.carryResource;
  if(a===undefined||b===undefined||!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0)return undefined;
  const valid=(v:number|undefined):v is number=>v!==undefined&&Number.isInteger(v)&&v>=0&&v<6;
  if(b>a&&(after.orderType===NavalOrder.Fishing||before.orderType===NavalOrder.Fishing&&after.orderType===NavalOrder.FishDropoff)&&
      valid(r)&&(a===0||old===r))return {resource:r,phase:"gather"};
  if(a>0&&b===0&&before.orderType===NavalOrder.FishDropoff&&valid(old))return {resource:old,phase:"deposit"};
  return undefined;
}
export function paintPeacefulContact(pool:ParticlePool,low:boolean,id:PeacefulContactId,receipt:TransferReceipt,
    x:number,y:number,z:number,nx:number,nz:number,seed:number):void{
  if(!Number.isInteger(receipt.resource)||receipt.resource<0||receipt.resource>=resourceGrain.length)return;
  const tx=-nz,tz=nx,grain=resourceGrain[receipt.resource]!,cloud=resourceCloud[receipt.resource]!;
  const mark=(kind:RibbonKind,a:number,b:number,h:number,A:number,B:number,H:number,p:number)=>
    pool.ribbon(kind,x+nx*a+tx*b,(kind==="wake"?.11:y)+h,z+nz*a+tz*b,
      x+nx*A+tx*B,(kind==="wake"?.11:y)+H,z+nz*A+tz*B,p);
  const scatter=(kind:Material,h:number,n:number,s:number,power:number,turn:number)=>
    pool.scatter(kind,x,y+h,z,nx*.6+tx*turn,nz*.6+tz*turn,n,seed+s,power);
  if(id==="civilian"){
    if(receipt.phase==="gather"){
      // Harvest Fingerprint: tiny material crown around the actual fitted grip.
      mark(receipt.resource===1?"filament":"scree",-.04,-.11,.02,.07,.00,.16,.51);
      if(!low)mark("scree",.01,.00,.17,.04,.12,.02,.46);
      scatter(grain,.035,low?1:2,7,.40,.37);
      scatter(cloud,.045,1,29,.40,-.25);
    }else{
      // Parcel Receipt: paired bundle-shaped short creases at the grip;
      // no actual new bundle geometry, no claim of external worksite identity.
      mark("bolt",-.06,-.12,.10,.045,.02,-.02,.47);
      if(!low)mark("scree",-.035,.13,.09,.07,-.005,-.035,.42);
      scatter(grain,.025,low?1:2,19,.36,-.31);
      scatter(cloud,-.01,1,43,.35,.29);
    }
    return;
  }
  switch(id){
    case "fishing_raft":
      if(receipt.phase==="gather"){
        // Ripple Nest: unequal small water curls under the existing hull.
        mark("wake",.02,-.18,.01,.16,.02,.012,.52);
        if(!low){mark("wake",.16,.02,.012,.07,.21,.01,.48);mark("wake",.035,-.09,.01,.09,.12,.015,.33);}
        scatter("spray",.015,low?1:2,3,.44,.28);
        scatter("spray",.02,1,23,.32,-.37);
      }else{
        // Wicker Drop Receipt: small crossing tan flecks on the visible hull edge.
        mark("bolt",.01,-.14,.08,.105,.04,-.015,.47);
        if(!low)mark("bolt",.02,.12,.07,.09,-.08,-.02,.42);
        scatter("fibre",.045,low?1:2,17,.42,.38);
        scatter("powder",.01,1,41,.37,-.31);
      }
      return;
    case "fishing_boat":
      if(receipt.phase==="gather"){
        // Net-Mesh Speckle: a small two-cross water mark, falling droplets.
        mark("wake",.015,-.22,.012,.19,.15,.012,.57);
        if(!low){mark("wake",.015,.21,.01,.17,-.16,.01,.52);mark("wake",.105,-.18,.01,.105,.18,.01,.32);}
        scatter("spray",.04,low?1:2,11,.52,-.43);
        scatter("spray",.01,1,37,.39,.33);
      }else{
        // Gill-Scale Twinkle: compact staggered pale scale-like glints.
        mark("filament",.025,-.18,.1,.105,-.015,.025,.51);
        if(!low){mark("glint",.03,-.01,.08,.13,.13,.03,.44);mark("filament",.055,.10,.08,.12,.21,.015,.35);}
        scatter("fleck",.03,low?1:2,23,.43,.31);
        scatter("spray",.015,1,59,.34,-.24);
      }
      return;
    case "steam_trawler":
      if(receipt.phase==="gather"){
        // Foam Ladder: unequal stepped parallel short foam strips.
        mark("wake",.04,-.24,.015,.04,.22,.015,.70);
        if(!low){mark("wake",.16,-.19,.01,.16,.18,.01,.57);mark("wake",.27,-.13,.01,.27,.12,.01,.41);}
        scatter("spray",.045,low?1:2,17,.59,.42);
        scatter("spray",.015,1,43,.46,-.31);
      }else{
        // Dock Crate Dust: small open angular frame, no actual crate geometry.
        mark("scree",.01,-.20,.12,.13,-.20,-.01,.62);
        if(!low){mark("scree",.13,-.20,-.01,.13,.20,-.01,.54);mark("scree",.13,.20,-.01,.02,.20,.11,.44);}
        scatter("wood",.055,low?1:2,31,.57,.45);
        scatter("chalk",.02,1,67,.50,-.27);
      }
      return;
  }
}
