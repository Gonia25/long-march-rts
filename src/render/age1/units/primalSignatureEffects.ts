import {Frustum,Matrix4,Sphere,type Camera,type Group} from "three";
import {SCALE} from "../../../sim/math/fixed";
import type {RenderCatalog,RenderSnapshot,SnapshotEntity} from "../../types";
import {MotifEffects} from "../../signatures/motifEffects";
import {PRIMAL_DORMANT_PROFILES} from "../../signatures/primalProfiles";
import {SUPPORT_ARRIVAL_PROFILES,supportArrivalSignal} from "../../signatures/supportArrival";
import {SUPPORT_PROFILES} from "../../signatures/supportProfiles";
import {MACHINE_PROFILES} from "../../signatures/machineProfiles";
import {observedSignatureContinuity} from "../../signatures/observedSignals";
import type {LocalSignatureRecipe} from "../../signatures/signatureRecipe";
import type {ParticlePool} from "../../vfx/particles";

/** Exact Primal native contact ornaments, not replacement attacks, effects
 * for an inferred target, or a new simulation event. Slinger stone, worker
 * hand attachment and source-specific care require separate fitted observers. */
const profiles:Readonly<Record<string,LocalSignatureRecipe>>={
  clubman:PRIMAL_DORMANT_PROFILES.clubman!,trail_scout:PRIMAL_DORMANT_PROFILES.trail_scout!,
  hero_a1:SUPPORT_PROFILES.hero_a1!,spiked_ram_cart:MACHINE_PROFILES.spiked_ram_cart!,
};
export const PRIMAL_CONTACT_SIGNATURE_IDS=Object.freeze(Object.keys(profiles));
export class PrimalSignatureEffects {
  private readonly recipes:(LocalSignatureRecipe|undefined)[];
  private readonly shamanIndex:number;
  private readonly lens=new Frustum();private readonly projection=new Matrix4();private readonly previousProjection=new Matrix4();private readonly sphere=new Sphere();private ready=false;
  private readonly fired=new Set<number>();private readonly received=new Set<number>();private lastTick=-1;
  layer:MotifEffects|undefined;
  constructor(catalog:RenderCatalog,private readonly group:Group,private readonly low:boolean,private readonly particles:ParticlePool){this.recipes=catalog.unitIdByTypeIndex.map(id=>profiles[id]);this.shamanIndex=catalog.unitIdByTypeIndex.indexOf("hearth_shaman");}
  private nearby(x:number,z:number){if(!this.ready)return true;this.sphere.center.set(x,.8,z);this.sphere.radius=3;return this.lens.intersectsSphere(this.sphere);}
  private emit(profile:LocalSignatureRecipe,actor:SnapshotEntity,source:boolean):boolean {
    const x=actor.posX/SCALE,z=actor.posY/SCALE;if(!this.nearby(x,z))return false;
    const cart=profile.id==="spiked_ram_cart"&&source;
    this.layer??=new MotifEffects(this.group,this.low);
    // Small local silhouette accent and material fleck, never a floor ring.
    const y=cart?.67:.88,emitted=this.layer.emit(profile.visual,x,y,z,cart?.84:.74,source?actor.facing/SCALE:undefined);
    if(emitted&&profile.visual.particle)this.particles.scatter(profile.visual.particle,x,y,z,0,0,1,this.lastTick+actor.slot*37,.54);
    return emitted;
  }
  observe(previous:RenderSnapshot|null,current:RenderSnapshot,prior:ReadonlyMap<number,SnapshotEntity>,living:ReadonlyMap<number,SnapshotEntity>):void {
    const tick=current.tick;if(tick===this.lastTick)return;this.lastTick=tick;
    if(!previous||previous.nativeEntities||current.nativeEntities||tick!==previous.tick+1)return;
    for(const actor of current.entities)if(actor.typeIndex===this.shamanIndex&&!current.confirmedDeaths?.has(actor.slot)&&supportArrivalSignal(prior.get(actor.slot),actor,previous.tick,tick))
      this.emit(SUPPORT_ARRIVAL_PROFILES.hearth_shaman!,actor,true);
    if(!current.contacts)return;
    this.fired.clear();this.received.clear();
    for(let i=0;i+1<current.contacts.length;i+=2){
      const from=current.contacts[i]!,to=current.contacts[i+1]!;if(from<0)continue;
      const actor=living.get(from),old=prior.get(from);if(!actor||!old)continue;
      const recipe=this.recipes[actor.typeIndex];if(!recipe||!observedSignatureContinuity(old,actor,previous.tick,tick))continue;
      if(!this.fired.has(from)){this.fired.add(from);this.emit(recipe,actor,true);}
      if(recipe.visual.anchor!=="both"||to<0||this.received.has(to))continue;
      const before=prior.get(to),after=living.get(to);
      if(!before||!after||before.hp<=after.hp||!observedSignatureContinuity(before,after,previous.tick,tick))continue;
      this.received.add(to);this.emit(recipe,after,false);
    }
  }
  resourceTransfer(resource:number,x:number,y:number,z:number):void {
    if(!this.nearby(x,z)||!Number.isInteger(resource)||resource<0||resource>5)return;
    const visual=SUPPORT_PROFILES.civilian!.visual;this.layer??=new MotifEffects(this.group,this.low);
    if(this.layer.emit(visual,x,y,z,.42)){
      const kind=(["chaff","droplet","wood","chalk","alloy","grit"] as const)[resource]!;
      this.particles.spawn(kind,x,y,z,1,.08);
    }
  }
  step(dt:number,camera:Camera):void{this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);if(!this.ready||!this.previousProjection.equals(this.projection)){this.previousProjection.copy(this.projection);this.lens.setFromProjectionMatrix(this.projection);this.ready=true;}this.layer?.step(dt,camera);}
  reset():void{this.ready=false;this.lastTick=-1;this.fired.clear();this.received.clear();this.layer?.reset();}
  dispose():void{this.reset();this.layer?.dispose();this.layer=undefined;}
}
