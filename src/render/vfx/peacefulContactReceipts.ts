/** Confirmed native transfer only at the existing displayed hull; no external site or dock identity inferred. */
import {SCALE} from "../../sim/math/fixed";
import type {RenderCatalog,RenderSnapshot,SnapshotEntity} from "../types";
import type {EraEffects} from "./eraEffects";
import type {ParticlePool} from "./particles";
import {PEACEFUL_CONTACT_SIGNATURES,observeFishTransfer,paintPeacefulContact,type PeacefulContactId} from "./peacefulContactArt";
type NavalId=Exclude<PeacefulContactId,"civilian">;
export function paintPeacefulNavalReceipts(before:RenderSnapshot,after:RenderSnapshot,cat:RenderCatalog,era:EraEffects,
    pool:ParticlePool,low:boolean,previous:ReadonlyMap<number,SnapshotEntity>):void{
  // Exact owner-visible logistics packet supersedes this legacy source-local
  // cargo receipt. Preserve older raw source-transfer fallback, never duplicate.
  if(after.machineLogistics!==undefined||before.nativeEntities||after.nativeEntities||after.tick!==before.tick+1)return;
  for(const entity of after.entities){
    const id=cat.unitIdByTypeIndex[entity.typeIndex];if(!id||id==="civilian"||!Object.hasOwn(PEACEFUL_CONTACT_SIGNATURES,id))continue;
    const receipt=observeFishTransfer(previous.get(entity.slot),entity,before.tick,after.tick);if(!receipt)continue;
    const body=era.units[entity.typeIndex];if(!body)continue;
    const facing=entity.facing/SCALE,nx=-Math.sin(facing),nz=Math.cos(facing);
    // Fitted rendered hull side. Native cargo receipt identifies this actor;
    // it does not identify a particular external fish tile or dock structure.
    const x=entity.posX/SCALE+nx*body.girth*.85,z=entity.posY/SCALE+nz*body.girth*.85;
    const y=receipt.phase==="gather"?.15:Math.max(.18,body.body*.8);
    if(!era.nearby(x,z)||!era.reserve(low?4:8))continue;
    paintPeacefulContact(pool,low,id as NavalId,receipt,x,y,z,nx,nz,after.tick+entity.slot*37);
  }
}
