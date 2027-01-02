/** Cosmetic, exact native contact-only Hearth/Primal art. Observes the same
 * visible pair and native sling arrival as the existing renderer. No new
 * collision, recipient selection, damage, trajectories or simulation events. */
import {SCALE} from "../../sim/math/fixed";
import {age1IdleSpread} from "../age1/units/spread";
import {buildingSurface,unitArt,type Surface} from "../combatArt";
import type {RenderCatalog,RenderSnapshot,SnapshotBuilding,SnapshotEntity} from "../types";
import {observedSignatureContinuity} from "../signatures/observedSignals";
import {isAge1RenderedUnit} from "../age1/units/meshes";
import {contactRadius} from "./contact";
import {structureSurfaceAnchor,unitSurfaceAnchor,type ContactAnchor} from "./interactionAnchor";
import type {EraEffects} from "./eraEffects";
import type {DisplayContactNotice} from "./displayContact";
import type {ParticlePool} from "./particles";
import {PRIMAL_RECEIPT_SIGNATURES,paintPrimalReceipt,type PrimalReceiptId} from "./primalContactArt";
export interface PrimalSlingIdentity{
  readonly sourceOwner:number;readonly recipientOwner:number;readonly recipientType:number;readonly recipientMax:number;
  readonly due:number;hp:number;
}
export interface PrimalArrival{x:number;z:number;source:number;identity?:PrimalSlingIdentity;ambiguous?:boolean}
const center=(actor:SnapshotEntity,id:string)=>{
  const offset=age1IdleSpread(id,actor.slot,actor.orderType??0,actor.animBits??0);
  return {x:actor.posX/SCALE+offset.dx,z:actor.posY/SCALE+offset.dz};
};
export function paintPrimalContacts(previous:RenderSnapshot,current:RenderSnapshot,catalog:RenderCatalog,era:EraEffects,
    pool:ParticlePool,low:boolean,prior:ReadonlyMap<number,SnapshotEntity>,living:ReadonlyMap<number,SnapshotEntity>,
    previousSites:ReadonlyMap<number,SnapshotBuilding>,sites:ReadonlyMap<number,SnapshotBuilding>,arrivals:ReadonlyMap<number,PrimalArrival>,sourceNotice?:(notice:DisplayContactNotice)=>void):void{
  if(previous.nativeEntities||current.nativeEntities||current.tick!==previous.tick+1||current.contacts===undefined||(!current.contacts.length&&!arrivals.size))return;
  // Respect existing one-per-recipient budget; never create a new event.
  const received=new Set<number>(),fired=new Set<number>();
  const contacts=current.contacts;
  // Native sling releases carry exact source, recipient and due tick but
  // legacy worker damage resolution does not repeat the source as a paired
  // contact. Only a sole retained visible arrival with unchanged identity,
  // real observed HP loss/removal and no competing paired receipt is eligible.
  const pairedTargets=new Set<number>();
  if(arrivals.size)for(let i=1;i<contacts.length;i+=2)pairedTargets.add(contacts[i]!);
  const slingPairs:number[]=[];
  for(const [to,arrival] of arrivals){
    if(!arrival.identity||arrival.ambiguous||arrival.identity.due!==current.tick||pairedTargets.has(to))continue;
    slingPairs.push(arrival.source,to);
  }
  for(let i=0;i+1<contacts.length+slingPairs.length;i+=2){
    const from=i<contacts.length?contacts[i]!:slingPairs[i-contacts.length]!,
      to=i<contacts.length?contacts[i+1]!:slingPairs[i+1-contacts.length]!;if(from<0||fired.has(from)||received.has(to))continue;
    const source=living.get(from),sourceOld=prior.get(from);if(!source||!sourceOld||era.units[source.typeIndex])continue;
    const id=catalog.unitIdByTypeIndex[source.typeIndex];if(!id||!Object.hasOwn(PRIMAL_RECEIPT_SIGNATURES,id))continue;
    if(!observedSignatureContinuity(sourceOld,source,previous.tick,current.tick))continue;
    const stone=id==="rock_slinger"?arrivals.get(to):undefined;
    if(id==="rock_slinger"&&(stone?.source!==from||stone.ambiguous||!stone.identity||stone.identity.due!==current.tick||stone.identity.sourceOwner!==source.owner))continue;
    const old=to<0?previousSites.get(~to):prior.get(to),victim=to<0?sites.get(~to):living.get(to);
    if(!old||old.owner===source.owner)continue;
    if(stone&&stone.identity&&(stone.identity.recipientOwner!==old.owner||stone.identity.recipientType!==old.typeIndex||
      stone.identity.recipientMax!==old.hpMax||stone.identity.hp!==old.hp))continue;
    if(victim){
      if(victim.typeIndex!==old.typeIndex||victim.owner!==old.owner||victim.hpMax!==old.hpMax||victim.hp>=old.hp)continue;
      if("posX" in victim&&"posX" in old&&!observedSignatureContinuity(old,victim,previous.tick,current.tick))continue;
    }else if(!(to<0?current.destroyedBuildings?.has(~to):current.confirmedDeaths?.has(to)))continue;
    const target=victim??old,point=stone??center(source,id);
    let anchor:ContactAnchor|undefined,surface:Surface;
    if("tileX" in target){
      const def=catalog.buildings[target.typeIndex];if(!def)continue;
      surface=buildingSurface(def.id,target.ownerAge);
      anchor=structureSurfaceAnchor(point,target.tileX,target.tileY,def.footprintW,def.footprintH,
        surface==="earth"?.12:def.footprintW>2?1.16:.82);
    }else {
      const targetId=catalog.unitIdByTypeIndex[target.typeIndex];if(!targetId)continue;
      surface=targetId==="spiked_ram_cart"?"wood":unitArt(targetId).surface;
      const body=era.units[target.typeIndex],cart=targetId==="spiked_ram_cart",primal=isAge1RenderedUnit(targetId);
      const c=center(target,targetId),y=body?.body??(cart?.655:.88);
      const adapter=era as EraEffects&{contactDisplaySurface?:(recipient:SnapshotEntity,sx:number,sy:number,sz:number)=>ContactAnchor|undefined};
      anchor=adapter.contactDisplaySurface?.(target,point.x,y,point.z);
      if(!anchor)anchor=unitSurfaceAnchor(point,{...c,y},target.facing/SCALE,body?body.girth*1.17:contactRadius(cart),
        body?body.depth:primal&&cart?1.03:contactRadius(cart));
    }
    // Existing exact native retained arrival can color the existing audio
    // hit; never synthesize an impact or replace a terminal loss sound.
    if(stone&&victim&&anchor)sourceNotice?.({phase:"sling-source",tick:current.tick,source:from,recipient:to,sourceId:id,
      sourceOwner:source.owner,recipientOwner:old.owner,x:anchor.x,y:anchor.y,z:anchor.z,surface});
    if(!anchor||!era.nearby(anchor.x,anchor.z)||!era.reserve(low?4:8))continue;
    const d=Math.hypot(point.x-anchor.x,point.z-anchor.z);if(d<=.0001)continue;
    const loss=victim?(old.hp-victim.hp)/Math.max(1,old.hpMax):1;
    fired.add(from);received.add(to);
    paintPrimalReceipt(pool,low,id as PrimalReceiptId,surface,anchor.x,anchor.y,anchor.z,
      (point.x-anchor.x)/d,(point.z-anchor.z)/d,loss,!victim,(Math.imul(current.tick,137)+Math.imul(from,23)+Math.imul(to,61))>>>0);
  }
}
