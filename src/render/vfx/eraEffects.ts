import {isHistoricalField,paintHistoricalField,paintEclipseClosure} from "./historicalFieldArt";
import type {SpectacleEvent} from "./spectacle";
import { Frustum, Matrix4, Sphere, type Box3, type Group, type Camera, type BufferGeometry } from "three";
import { SCALE } from "../../sim/math/fixed";
import { EntityFlag } from "../../sim/worldState";
import type { EraProfile } from "../../sim/data/presentation";
import type { RenderCatalog, RenderSnapshot, SnapshotBuilding, SnapshotEntity } from "../types";
import type { DustEvent, Swing } from "./detect";
import type { ParticlePool } from "./particles";
import type { BuildingDebris, DebrisMaterial } from "./debris";

import { buildingSurface,unitArt,type StructureSurface,type Surface } from "../combatArt";
import { rubbleFor } from "./contactArt";
import { FlightBatch } from "./flightBatch";
import type { SpectacleLayer } from "./spectacle";
import type { DisplayContactNotice } from "./displayContact";
import { DirectContacts } from "./directContacts";
import { motionSignature,OBSERVED_SIGNATURE_RECIPES,type VisualSignatureProfile } from "../motionSignatures";
import type {LocalSignatureRecipe,VisualMotifRecipe} from "../signatures/signatureRecipe";
import {observedContinuousTransportMotion,observedSignatureContinuity,observedSignatureSignal} from "../signatures/observedSignals";
import { AvatarEchoEffects } from "./avatarEchoEffects";
import { SignatureEffects } from "./signatureEffects";
import { MotifEffects,type MotifSurfaceNormal } from "../signatures/motifEffects";
import {VisualContactSurface,type DisplaySurfacePoint} from "./visualContactSurface";
import { paintMachineTreatment } from "./machineTreatmentArt";
import {HISTORICAL_SUPPORT_ART,isHistoricalSupport} from "./historicalSupportContactArt";
import {COVERT_STATUS_RECEIPTS,isCovertStatus} from "./covertStatusReceiptArt";
import {unitSurfaceAnchor} from "./interactionAnchor";
import {age1IdleSpread} from "../age1/units/spread";
import { machineContactRecipe,emitMachineContact } from "./machineContactArt";
import {originalMachineSourceArt} from "./originalMachineSourceArt";
import {weatherContactArt} from "./weatherContactArt";
import {MachineLogisticsKind,MACHINE_LOGISTICS_ROW,type MachineLogisticsKindValue} from "../../sim/world/visibleMachineLogistics";
import {machineLogisticsArtFor,paintMachineLogistics} from "./machineLogisticsArt";
import {historicalLogisticsArtFor} from "./historicalLogisticsArt";
import type {ImpactEvent} from "../../sim/world/fieldEvents";
import { ANIM_BIT_ATTACKING } from "../../sim/world/siteDisplay";

interface Envelope extends EraProfile {
  top:number;
  body:number;
  nose:number;
  girth:number;
  depth:number;
}

function envelope(profile:EraProfile):Envelope {
  const air=profile.travel==="fly", ship=profile.travel==="wake";
  return {...profile,top:air?2.6:1.56,body:air?2.03:ship?.42:.91,
    nose:ship?.92:profile.machine?.756:.38,girth:ship?.43:.295,depth:ship?1.17:.53};
}

const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(x,hi));

/** Feedback only. Never consult live world state, target orders or hidden
 * occupancy. Every input is from the same filtered snapshot as the actors.
 * Trajectories below are very short exposures of instantaneous contacts.
 * They do not predict future HP changes or dispatch a second hit on arrival. */
export class EraEffects {
  readonly flights:FlightBatch;
  readonly direct:DirectContacts;
  readonly units: (Envelope|undefined)[];
  private readonly buildings: (EraProfile|undefined)[];
  private readonly contactMeshes=new Map<number,{geometry:BufferGeometry;surface?:VisualContactSurface}>();
  displayHeading?: (slot:number)=>number|undefined;
  terminalDisplayHeading?: (actor:SnapshotEntity)=>number|undefined;
  readonly clinic:number;
  readonly clinicRadius:number;
  private readonly fired=new Set<number>();
  private readonly signatureFired=new Set<number>();
  readonly visualSignatures:(VisualSignatureProfile|undefined)[];
  private readonly machineSourceMotifs:(VisualMotifRecipe|undefined)[];
  signatureLayer?:SignatureEffects;
  avatarEchoes?:AvatarEchoEffects;
  motifLayer?:MotifEffects;
  private readonly logisticsCues=new Map<number,number>();
  private readonly observedRoles:(LocalSignatureRecipe|undefined)[];
  private readonly sourceHistory=new Map<number,{row:SnapshotEntity;tick:number;lastGain:number}>();
  private sourceTick=-1;
  private readonly lens=new Frustum();
  private readonly projection=new Matrix4();
  private readonly previousView=new Matrix4();
  private readonly sphere=new Sphere();
  private ready=false;
  private allowance=0;
  private wakes=0;

  constructor(
    private readonly catalog:RenderCatalog,
    profiles:ReadonlyMap<string,EraProfile>,
    private readonly particles:ParticlePool,
    private readonly debris:BuildingDebris,
    private readonly low:boolean,
    private readonly group?:Group,
    readonly spectacle?:SpectacleLayer,
    readonly displayContactNotice?:(notice:DisplayContactNotice)=>void,
  ) {
    this.flights=new FlightBatch(particles,debris,low,group);
    this.direct=new DirectContacts(catalog,this,particles,debris,low);
    this.units=catalog.unitIdByTypeIndex.map(id=>{
      const profile=profiles.get(id);
      return profile && envelope(profile);
    });
    this.visualSignatures=catalog.unitIdByTypeIndex.map(id=>{const p=motionSignature(id);return p?.movement.observed?undefined:p?.visual;});
    this.machineSourceMotifs=catalog.unitIdByTypeIndex.map((id,i)=>originalMachineSourceArt(id,this.visualSignatures[i]?.recipe));
    this.observedRoles=catalog.unitIdByTypeIndex.map(id=>OBSERVED_SIGNATURE_RECIPES[id]);
    this.buildings=catalog.buildingIdByTypeIndex.map(id=>profiles.get(id));
    this.clinic=catalog.buildingIdByTypeIndex.indexOf("field_clinic");
    this.clinicRadius=this.buildings[this.clinic]?.range??0;
  }

  /** Consume the cached visible kit bounds, in their local +Z-forward frame.
   * No duplicate mesh construction. These dimensions affect only feedback. */
  fit(id:string,bounds:Box3,geometry?:BufferGeometry):void {
    const index=this.catalog.unitIdByTypeIndex.indexOf(id),unit=this.units[index];
    if(geometry&&index>=0&&this.contactMeshes.get(index)?.geometry!==geometry)this.contactMeshes.set(index,{geometry});
    if(!unit || bounds.isEmpty())return;
    const {min,max}=bounds;
    const air=unit.travel==="fly", ship=unit.travel==="wake";
    unit.top=max.y+.28;
    unit.body=air?.068+.5*(min.y+max.y):ship?clamp(max.y*.35,.283,.734):clamp(max.y*.614,.341,2.44);
    unit.depth=clamp((max.z-min.z)*.5,.32,2.1);
    unit.girth=clamp((max.x-min.x)*.39,.173,.787);
    unit.nose=clamp(max.z*.86,.319,1.63);
  }

  /** Existing visible decorative contact, sampled against the rendered
   * close kit, never a gameplay collision test or targeting decision. Only
   * initialized on demand by the Colossus's already-confirmed event. */
  contactDisplaySurface(recipient:SnapshotEntity,sx:number,sy:number,sz:number,headingOverride?:number):DisplaySurfacePoint|undefined {
    const fit=this.contactMeshes.get(recipient.typeIndex),body=this.units[recipient.typeIndex];
    if(!fit||!body)return undefined;
    fit.surface??=new VisualContactSurface(fit.geometry);
    return fit.surface.sample(recipient,sx,sy,sz,body.body,headingOverride??this.displayHeading?.(recipient.slot)??recipient.facing/SCALE);
  }

  /** Include panning while paused. The projection alone misses yaw and
   * minimap jumps and can leave status signs at the previous camera. */
  view(camera:Camera):boolean {
    const wasReady=this.ready;
    this.ready="isOrthographicCamera" in camera;
    if(!this.ready)return wasReady;
    this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    if(wasReady && this.previousView.equals(this.projection))return false;
    this.previousView.copy(this.projection);
    this.lens.setFromProjectionMatrix(this.projection);
    return true;
  }

  nearby(x:number,z:number,margin=3):boolean {
    if(!this.ready)return true;
    this.sphere.center.set(x,1.32,z);
    this.sphere.radius=margin;
    return this.lens.intersectsSphere(this.sphere);
  }

  reset():void {
    this.ready=false;
    this.flights.reset();
    this.signatureLayer?.reset();this.avatarEchoes?.reset();
    this.motifLayer?.reset();this.logisticsCues.clear();this.sourceHistory.clear();this.sourceTick=-1;
    this.beginTick();
  }

  beginTick():void {
    this.direct.clear();
    this.fired.clear();
    this.signatureFired.clear();
    this.allowance=this.low?122:326;
    this.wakes=0;
  }

  /** Reserve space in the common particle batch for Hearth, work and damage
   * signs. Movement marks yield first when many units cross the same view. */
  reserve(count:number):boolean {
    if(this.allowance<count || this.particles.liveCount()+count>this.particles.capacity*.86)return false;
    this.allowance-=count;
    return true;
  }

  motion(step:DustEvent,seed:number):boolean {
    const body=this.units[step.entity.typeIndex];
    if(!body)return false;
    const {x,z,dx,dz}=step;
    if(step.entity.flags & EntityFlag.Stealthed)return true;
    if(body.travel==="fly" || body.travel==="hover")return true;
    if(!this.nearby(x,z) || this.particles.liveCount()>this.particles.capacity*.57)return true;
    const boat=body.travel==="wake";
    if(!boat && body.travel!=="wheel" && body.travel!=="track"){
      if(!this.reserve(1))return true;
      if(body.travel==="horse" || body.machine){
        this.particles.scatter("grit",x,.065,z,-dx,-dz,1,seed,.686);
        return true;
      }
      return false;
    }
    if(this.wakes++ >= (this.low?22:54) || !this.reserve(3))return true;
    const length=boat?clamp(body.depth*1.54,this.low?1.86:1.4,2.78):this.low?1.47:.816;
    const width=body.girth*(boat?.942:.928);
    const back=body.depth*(boat?.17:.374);
    for(const side of [-1,1]){
      const X=x-dx*back-dz*width*side,Z=z-dz*back+dx*width*side;
      // Let each crest spread at the matching speed of the moving hull.
      // An older sample then meets the tail of its successor at the turn.
      const flare=boat?side*.224:0;
      const drift=flare*clamp(step.tilesPerTick*20,0,7);
      const y=boat?.093:.049;
      this.particles.ribbon(boat?"wake":"track",X-(dx+dz*flare)*length,y,Z-(dz-dx*flare)*length,
        X,y,Z,body.travel==="wheel"?.493:boat?1.13:1,drift);
    }
    if(!this.low){
      if(boat)this.particles.scatter("spray",x-dx*back,.118,z-dz*back,-dx,-dz,1,seed,.376);
      else this.particles.scatter("grit",x-dx*back,.069,z-dz*back,-dx,-dz,1,seed,.763);
    }
    return true;
  }

  /** Match the source categories in stepPriests. This only chooses whether
   * to annotate a visible HP gain. It cannot select or heal a patient. */
  compatible(healer:number,patient:number):boolean {
    const body=this.units[patient];
    if(!body?.machine && this.catalog.unitIdByTypeIndex[patient]!=="spiked_ram_cart")return true;
    if(body?.travel==="wake" || body?.travel==="fly")return false;
    const id=this.catalog.unitIdByTypeIndex[healer];
    return id==="psi_splicer" || id==="singularity_harmonizer" || id==="nano_medic" || id==="bio_restorer";
  }

  /** Exact native successful treatment. The caller has already checked both
   * participants for continuous visible identity and current support access. */
  machineTreatment(source:SnapshotEntity,recipient:SnapshotEntity,tick:number):boolean {
    const kind=this.catalog.unitIdByTypeIndex[source.typeIndex],a=this.units[source.typeIndex],b=this.units[recipient.typeIndex];
    if(!a||!this.nearby(source.posX/SCALE,source.posY/SCALE)||!this.nearby(recipient.posX/SCALE,recipient.posY/SCALE))return false;
    const established=kind==="nano_medic"||kind==="bio_restorer"||kind==="singularity_harmonizer";
    if(!kind||!machineContactRecipe(kind,true))return false;
    let rendered=false;
    if(established&&this.reserve(kind==="nano_medic"?11:7)){
      this.motifLayer??=new MotifEffects(this.group,this.low);
      paintMachineTreatment(kind,source,recipient,a.body,b?.body??1.1,tick,this.particles,this.motifLayer);rendered=true;
    }
    return this.machineRecipient(kind,recipient.posX/SCALE,b?.body??1.1,recipient.posY/SCALE,true,undefined,unitArt(this.catalog.unitIdByTypeIndex[recipient.typeIndex]??"").surface)||rendered;
  }

  /** Exact native successful historical care or allegiance receipt, actual
   * visible source-facing display surface only; never a source aura. */
  historicalTreatment(source:SnapshotEntity,recipient:SnapshotEntity):boolean{
    const id=this.catalog.unitIdByTypeIndex[source.typeIndex];if(!isHistoricalSupport(id))return false;
    const sourceShift=age1IdleSpread(id,source.slot,source.orderType??0,source.animBits??0);
    const recipientId=this.catalog.unitIdByTypeIndex[recipient.typeIndex]??"",shift=age1IdleSpread(recipientId,recipient.slot,recipient.orderType??0,recipient.animBits??0);
    const a=this.units[source.typeIndex],b=this.units[recipient.typeIndex],sx=source.posX/SCALE+sourceShift.dx,sz=source.posY/SCALE+sourceShift.dz;
    const c={x:recipient.posX/SCALE+shift.dx,y:b?.body??.88,z:recipient.posY/SCALE+shift.dz};
    if(!this.nearby(sx,sz)||!this.nearby(c.x,c.z))return false;
    const anchor=this.contactDisplaySurface(recipient,sx,a?.body??.88,sz)??
      unitSurfaceAnchor({x:sx,z:sz},c,recipient.facing/SCALE,b?b.girth*1.17:.24,b?b.depth:.24);
    if(!anchor)return false;
    const [first,second]=HISTORICAL_SUPPORT_ART[id],blessing=id==="hearth_shaman",count=first.elements.length+second.elements.length+(blessing?2:0);
    if(!this.reserve(count))return false;
    this.motifLayer??=new MotifEffects(this.group,this.low);
    const scale=Math.max(.70,Math.min(1.13,anchor.y));
    const firstShown=this.motifLayer.emit(first,anchor.x,anchor.y,anchor.z,scale);
    const secondShown=this.motifLayer.emit(second,anchor.x,anchor.y,anchor.z,scale);
    if(blessing){
      // Same existing receiving anchor. These local stylized glints cannot
      // claim a new recipient, body part, buff or additional treatment.
      const nx=anchor.x-c.x,nz=anchor.z-c.z,seed=recipient.slot*71+source.slot*113;
      if(firstShown)this.particles.scatter("hearthBlessingSilk",anchor.x,anchor.y+.12,anchor.z,nx,nz,1,seed,.50);
      if(secondShown)this.particles.scatter("hearthBlessingThread",anchor.x,anchor.y+.20,anchor.z,nx,nz,1,seed+7,.48);
    }
    return true;
  }

  /** Exact owner-only observed native fictional application, never later HP
   * loss, duration, source marker, or new status. */
  covertStatusReceipt(source:SnapshotEntity,recipient:SnapshotEntity):boolean{
    const id=this.catalog.unitIdByTypeIndex[source.typeIndex];if(!isCovertStatus(id))return false;
    const a=this.units[source.typeIndex],b=this.units[recipient.typeIndex],sx=source.posX/SCALE,sz=source.posY/SCALE;
    const center={x:recipient.posX/SCALE,y:b?.body??.88,z:recipient.posY/SCALE};
    if(!this.nearby(sx,sz)||!this.nearby(center.x,center.z))return false;
    const anchor=this.contactDisplaySurface(recipient,sx,a?.body??.88,sz)??
      unitSurfaceAnchor({x:sx,z:sz},center,recipient.facing/SCALE,b?b.girth*1.17:.24,b?b.depth:.24);
    if(!anchor)return false;
    const [first,second]=COVERT_STATUS_RECEIPTS[id];
    if(!this.reserve(first.elements.length+second.elements.length))return false;
    this.motifLayer??=new MotifEffects(this.group,this.low);
    const scale=Math.max(.65,Math.min(.95,anchor.y));
    this.motifLayer.emit(first,anchor.x,anchor.y,anchor.z,scale);
    this.motifLayer.emit(second,anchor.x,anchor.y,anchor.z,scale);
    return true;
  }

  recovery(type:number,x:number,z:number,seed:number):void {
    const count=this.low?1:3;
    if(!this.nearby(x,z) || !this.reserve(count))return;
    this.particles.scatter("recovery",x,this.units[type]?.body??1.1,z,0,0,count,seed,.942);
  }

  /** Local decorative source cue only from the existing visible native
   * release observer. Direct receiver evidence has its own independent cue;
   * neither can fabricate a trajectory, target, inferred contact or damage. */
  private signatureSource(swing:Swing,seed:number):void {
    const actor=swing.source,profile=this.visualSignatures[actor.typeIndex],body=this.units[actor.typeIndex];
    if(!profile||!body||this.signatureFired.has(actor.slot)||(actor.animBits!==undefined&&!(actor.animBits&ANIM_BIT_ATTACKING))||
       (actor.flags&EntityFlag.Stealthed)||!this.nearby(swing.x,swing.z))return;
    this.signatureFired.add(actor.slot);
    // The local fallback remains for visible releases lacking a resolved pair.
    if(this.catalog.unitIdByTypeIndex[actor.typeIndex]==="singularity_avatar"&&this.avatarEchoes?.hasSource(actor.slot))return;
    if(profile.shape==="motif"&&profile.recipe){
      if(profile.anchor==="receiver")return;
      const recipe=this.machineSourceMotifs[actor.typeIndex]??profile.recipe,count=recipe.elements.length+(recipe.particle?1:0);
      if(!this.reserve(count))return;
      this.motifLayer??=new MotifEffects(this.group,this.low);
      const scale=Math.max(.60,Math.min(1.40,body.top/1.8));
      if(this.motifLayer.emit(recipe,swing.x,body.body,swing.z,scale,actor.facing/SCALE)&&recipe.particle)
        this.particles.scatter(recipe.particle,swing.x,body.body,swing.z,0,0,1,seed,.62);
    }else if(profile.shape==="dustFan"){
      if(this.reserve(3))this.particles.scatter("chalk",swing.x,.19,swing.z,0,0,3,seed,.92*profile.scale);
    }else if(profile.shape==="wisp"){
      if(this.reserve(2)){
        this.particles.scatter("flash",swing.x,body.body,swing.z,0,0,1,seed,.42*profile.scale);
        this.particles.scatter("soot",swing.x,body.body,swing.z,0,0,1,seed,.57*profile.scale);
      }
    }else if(this.reserve(profile.shape==="crescent"?1:2)){
      this.signatureLayer??=new SignatureEffects(this.group,this.low);
      const height=profile.shape==="upperHalo"?Math.max(body.body,body.top*.53):body.body;
      if(this.signatureLayer.emit(profile,swing.x,height,swing.z,actor.facing/SCALE)){
        if(profile.shape==="seam")this.particles.scatter("ion",swing.x,height,swing.z,0,0,1,seed,.58);
        else if(profile.shape==="upperHalo")this.particles.scatter("violetGlow",swing.x,height,swing.z,0,0,1,seed,.52);
      }
    }
  }

  avatarContact(tick:number,source:SnapshotEntity,target:SnapshotEntity|SnapshotBuilding,
    x:number,y:number,z:number,gone:boolean):boolean {
    if(this.catalog.unitIdByTypeIndex[source.typeIndex]!=="singularity_avatar" ||
      !this.nearby(source.posX/SCALE,source.posY/SCALE)||!this.nearby(x,z)||!this.reserve(8))return false;
    this.avatarEchoes??=new AvatarEchoEffects(this.group,this.low);
    return this.avatarEchoes.admit(tick,source,target,{x,y,z},gone);
  }

  /** Source-only cast/haul accents from consecutive filtered native rows.
   * This separate observer never enters the release/receiver contact path. */
  observeSourceRoles(snapshot:RenderSnapshot):void {
    const tick=snapshot.tick;if(tick===this.sourceTick)return;
    if(tick<this.sourceTick||tick-this.sourceTick>4)this.sourceHistory.clear();
    const previousTick=this.sourceTick;this.sourceTick=tick;
    for(const actor of snapshot.nativeEntities??snapshot.entities){
      const recipe=this.observedRoles[actor.typeIndex],body=this.units[actor.typeIndex];
      if(!recipe||!body||snapshot.confirmedDeaths?.has(actor.slot))continue;
      const before=this.sourceHistory.get(actor.slot),signal=recipe.signal;
      let lastGain=-100;
      if(before&&before.tick===previousTick&&observedSignatureContinuity(before.row,actor,before.tick,tick)){
        lastGain=before.lastGain;
        if((signal!=="transportArrival"||lastGain===tick-1)&&
           (signal==="cast"||signal==="work"||signal==="travel"||signal==="supportArrival"||signal==="transportArrival")&&observedSignatureSignal(before.row,actor,before.tick,tick,signal)){
          const show=signal==="cast"||signal==="supportArrival"||signal==="transportArrival"||tick-lastGain>=14;lastGain=tick;
          const x=actor.posX/SCALE,z=actor.posY/SCALE,visual=recipe.visual;
          if(show&&signal!=="transportArrival"&&this.nearby(x,z)&&this.reserve(visual.elements.length+(visual.particle?1:0))){
            this.motifLayer??=new MotifEffects(this.group,this.low);
            const scale=Math.max(.60,Math.min(1.40,body.top/1.8));
            if(this.motifLayer.emit(visual,x,body.body,z,scale,actor.facing/SCALE)&&visual.particle)
              this.particles.scatter(visual.particle,x,body.body,z,0,0,1,tick+actor.slot*37,.62);
          }
        }
        if(signal==="transportArrival")lastGain=observedContinuousTransportMotion(before.row,actor,before.tick,tick)?tick:-100;
      }
      if(before){before.row=actor;before.tick=tick;before.lastGain=lastGain;}
      else this.sourceHistory.set(actor.slot,{row:actor,tick,lastGain});
    }
    for(const [slot,state] of this.sourceHistory)if(state.tick!==tick)this.sourceHistory.delete(slot);
  }

  /** Control-neutral observer using only optional exact owner-visible native
   * logistics receipts. Legacy packet absence is a no-op; no guessed cargo. */
  observeLogistics(snapshot:RenderSnapshot,prior:ReadonlyMap<number,SnapshotEntity>,current:ReadonlyMap<number,SnapshotEntity>,sites:ReadonlyMap<number,SnapshotBuilding>):void {
    const rows=snapshot.machineLogistics;if(!rows?.length)return;
    if(this.logisticsCues.size>512)for(const [key,tick] of this.logisticsCues)if(snapshot.tick-tick>80)this.logisticsCues.delete(key);
    let budget=8;
    for(let i=0;i+MACHINE_LOGISTICS_ROW-1<rows.length&&budget>0;i+=MACHINE_LOGISTICS_ROW){
      const slot=rows[i]!,kind=rows[i+1]! as MachineLogisticsKindValue,dock=rows[i+2]!,actor=current.get(slot),previous=prior.get(slot);
      if(!actor||!observedSignatureContinuity(previous,actor,snapshot.tick-1,snapshot.tick))continue;
      const id=this.catalog.unitIdByTypeIndex[actor.typeIndex];if(!id)continue;
      const key=slot*5+kind,last=this.logisticsCues.get(key);if(last!==undefined&&snapshot.tick-last<8)continue;
      let x=rows[i+3]!/SCALE,z=rows[i+4]!/SCALE,y=.24;
      if(kind===MachineLogisticsKind.Board)y=this.units[actor.typeIndex]?.body??.8;
      else if(kind===MachineLogisticsKind.Deposit){const site=sites.get(dock);if(!site||site.owner!==actor.owner)continue;const def=this.catalog.buildings[site.typeIndex];if(!def||def.id!=="dockyard")continue;x=Math.max(site.tileX,Math.min(x,site.tileX+def.footprintW));z=Math.max(site.tileY,Math.min(z,site.tileY+def.footprintH));y=.38;}
      if(!this.nearby(x,z))continue;
      if(this.paintLogisticsReceipt(id,kind,x,y,z)){this.logisticsCues.set(key,snapshot.tick);budget--;}
    }
  }
  /** Separate exact identity cosmetic consumer, no gameplay or resource work. */
  paintLogisticsReceipt(id:string,kind:MachineLogisticsKindValue,x:number,y:number,z:number):boolean {
    const recipe=machineLogisticsArtFor(id,kind)??historicalLogisticsArtFor(id,kind);if(!recipe||!this.reserve(recipe.elements.length))return false;
    this.motifLayer??=new MotifEffects(this.group,this.low);return paintMachineLogistics(recipe,x,y,z,this.motifLayer);
  }

  historicalFieldReceipt(event:ImpactEvent):boolean {
    if(!isHistoricalField(event.kind)||!this.nearby(event.x,event.y)||!this.reserve(6))return false;
    this.motifLayer??=new MotifEffects(this.group,this.low);return paintHistoricalField(event,this.motifLayer);
  }
  historicalEclipseClosure(event:SpectacleEvent):boolean {
    if(!this.nearby(event.x,event.z)||!this.reserve(3))return false;
    this.motifLayer??=new MotifEffects(this.group,this.low);return paintEclipseClosure(event,this.motifLayer);
  }

  weatherReceipt(event:ImpactEvent):boolean {
    if((event.kind!=="ion"&&event.kind!=="seismic")||!this.nearby(event.x,event.y)||!this.reserve(6))return false;
    this.motifLayer??=new MotifEffects(this.group,this.low);
    return weatherContactArt(event,this.motifLayer);
  }

  /** Additional identity-specific local artwork, only for an already confirmed
   * native visible receipt. This does not emit a release or change a game event. */
  machineRecipient(id:string,x:number,y:number,z:number,support=false,normal?:MotifSurfaceNormal,surface?:Surface):boolean {
    const recipe=machineContactRecipe(id,support);
    if(!recipe||!this.nearby(x,z)||!this.reserve((recipe.first?.elements.length??0)+recipe.second.elements.length))return false;
    this.motifLayer??=new MotifEffects(this.group,this.low);
    emitMachineContact(recipe,x,y,z,Math.max(.83,Math.min(1.38,y)),this.motifLayer,normal,surface);
    return true;
  }

  /** Invoked only for an existing paired, visible, HP-confirmed recipient. */
  signatureRecipient(profile:VisualSignatureProfile|undefined,x:number,y:number,z:number,seed:number):void {
    if(!profile||profile.anchor==="source"||!this.nearby(x,z))return;
    if(profile.shape==="motif"&&profile.recipe){
      const recipe=profile.recipe,count=recipe.elements.length+(recipe.particle?1:0);
      if(!this.reserve(count))return;
      this.motifLayer??=new MotifEffects(this.group,this.low);
      if(this.motifLayer.emit(recipe,x,y,z,Math.max(.66,Math.min(1.20,y)))&&recipe.particle)
        this.particles.scatter(recipe.particle,x,y,z,0,0,1,seed,.54);
      return;
    }
    if(!this.reserve(1))return;
    if(profile.shape==="dustFan")this.particles.scatter("chalk",x,y,z,0,0,1,seed,.85);
    else if(profile.shape==="seam")this.particles.scatter("ion",x,y,z,0,0,1,seed,.51);
    else if(profile.shape==="upperHalo")this.particles.scatter("violetGlow",x,y,z,0,0,1,seed,.48);
  }

  /** A single reset can damage several occupants. Spend one trace per visible
   * attacker, and let each distinct confirmed victim take its own response. */
  private exposure(swing:Swing|undefined,x:number,y:number,z:number,seed:number):void {
    if(!swing || this.fired.has(swing.source.slot))return;
    const source=this.units[swing.source.typeIndex];
    if(!source || source.strike==="none" || source.strike==="heal")return;
    const local=this.visualSignatures[swing.source.typeIndex]?.shape;
    if(local==="seam"||local==="upperHalo"||local==="motif"&&(source.strike==="beam"||source.strike==="arc"||source.strike==="pulse"))return;
    // Short-range battering engines hit the wall directly. A low pass by
    // a bomber is still an aerial strike even with a very short range.
    const strike=source.travel==="fly" && source.strike==="blade" ? "shell" : source.strike;
    if(strike==="blade" || strike==="siege" && source.range<=2)return;
    const dx=x-swing.x,dz=z-swing.z;
    const distance=Math.hypot(dx,dz);
    if(distance<.24 || !this.reserve(4))return;
    this.fired.add(swing.source.slot);
    const reach=Math.min(.49,source.nose/distance);
    const X=swing.x+dx*reach,Y=source.body,Z=swing.z+dz*reach;
    const span=strike==="siege"?1.416:strike==="pulse"?1.54:strike==="bow"?1.174:.898;
    const tail=Math.min(1-reach,span/distance);
    const px=x-dx*tail,py=y+(Y-y)*tail,pz=z-dz*tail;
    const pool=this.particles;
    switch(strike){
      case "bow":
        pool.ribbon("bolt",px,py+.25,pz,x,y,z);
        pool.ribbon("streak",px,py+.25,pz,px+dx*tail*.31,py+.174,pz+dz*tail*.31,1.32);
        break;
      case "siege":
        pool.ribbon("scree",px,py+.68,pz,x,y,z);
        pool.scatter("mortar",x,y,z,-dx,-dz,1,seed,1.36);
        pool.scatter("grit",x,y,z,-dx,-dz,2,seed,1.54);
        break;
      case "rifle": {
        // Powder and ball leave a brief streak, never a continuous laser.
        const start=.176+.374*((seed*13 & 31)/31);
        const end=start+Math.min(.41,1.76/distance);
        pool.scatter("flash",X,Y,Z,dx,dz,1,seed,.566);
        if(source.age<10 && !this.low)pool.scatter("soot",X,Y,Z,dx,dz,1,seed,.654);
        pool.ribbon("streak",X+(x-X)*start,Y+(y-Y)*start,Z+(z-Z)*start,
          X+(x-X)*end,Y+(y-Y)*end,Z+(z-Z)*end);
        break;
      }
      case "shell":
        pool.scatter("flash",X,Y,Z,dx,dz,1,seed,1.231);
        if(!this.low)pool.scatter("soot",X,Y,Z,dx,dz,1,seed,.79);
        pool.ribbon("streak",px,py+.057,pz,x,y,z,1.94);
        pool.scatter("flash",x,y,z,-dx,-dz,1,seed,1.78);
        break;
      case "pulse":
        pool.ribbon("pulse",px,py,pz,x,y,z,1.41);
        pool.ribbon("filament",px,py,pz,x,y,z);
        pool.scatter("plasma",X,Y,Z,dx,dz,1,seed,.63);
        break;
      case "beam":
        pool.ribbon("beam",X,Y,Z,x,y,z);
        pool.ribbon("filament",X,Y,Z,x,y,z);
        pool.scatter("plasma",x,y,z,-dx,-dz,1,seed,1.21);
        break;
      case "arc": {
        const midX=(x+X)*.5,midZ=(z+Z)*.5,midY=Math.max(y,Y)+.656;
        pool.ribbon("pulse",X,Y,Z,midX,midY,midZ,.871);
        pool.ribbon("pulse",midX,midY,midZ,x,y,z,.871);
        pool.scatter("plasma",x,y,z,0,0,1,seed,1.036);
        break;
      }
    }
  }

  /** A proven native release may not have a visible damage destination.
   * In that case show only a tiny local launch cue, never invent a target,
   * trajectory or damage. Confirmed impact traces retain their old budget. */
  release(swing:Swing,seed:number,signatureContinuity=false):void {
    const source=this.units[swing.source.typeIndex];
    if(signatureContinuity)this.signatureSource(swing,seed);
    const local=this.visualSignatures[swing.source.typeIndex]?.shape;
    if(local==="seam"||local==="upperHalo"||local==="motif"&&source&&(source.strike==="beam"||source.strike==="arc"||source.strike==="pulse"))return;
    if(this.direct.fired.has(swing.source.slot)||this.allowance<=0||!source || (swing.source.flags & EntityFlag.Stealthed) ||
      source.strike==="none" || source.strike==="heal" || source.strike==="blade" && source.travel!=="fly" ||
      source.strike==="siege" && source.range<=2)return;
    const strike=source.travel==="fly"&&source.strike==="blade"?"shell":source.strike;
    // Existing confirmed rifle/shell/pulse feedback already includes the
    // source release. Do not double its particles on the same tick.
    if(this.fired.has(swing.source.slot) && (strike==="rifle"||strike==="shell"||strike==="pulse"))return;
    if(!this.nearby(swing.x,swing.z)||!this.reserve(this.low?1:2))return;
    const {dx,dz}=swing;
    const x=swing.x+dx*source.nose,z=swing.z+dz*source.nose,y=source.body;
    if(strike==="bow"){
      this.particles.scatter("fleck",x,y,z,dx,dz,1,seed,.42);
    }else if(strike==="rifle"||strike==="shell"){
      this.particles.scatter("flash",x,y,z,dx,dz,1,seed,strike==="shell"?1.27:.66);
      if(!this.low)this.particles.scatter("soot",x,y,z,dx,dz,1,seed,.74);
    }else if(strike==="siege"){
      this.particles.scatter("powder",x,y,z,dx,dz,1,seed,.82);
      if(!this.low)this.particles.scatter("grit",x,y,z,dx,dz,1,seed,.54);
    }else{
      this.particles.scatter(strike==="arc"?"ion":"plasma",x,y,z,dx,dz,1,seed,1.08);
      if(!this.low)this.particles.scatter("flash",x,y,z,dx,dz,1,seed,.51);
    }
  }

  /** Return true when a non-flesh response replaces the original hit. */
  impact(type:number,x:number,z:number,swing:Swing|undefined,seed:number,lethal=false):boolean {
    const body=this.units[type],source=swing && this.units[swing.source.typeIndex];
    if(!body && !source)return false;
    const metal=!!body?.machine;
    if(!this.nearby(x,z))return !!body;
    const dx=(swing?.x??x)-x,dz=(swing?.z??z)-z;
    const y=body?.body??.866;
    const radius=Math.min(.69,(body?.girth??.24)/(Math.hypot(dx,dz)||1));
    const X=x+dx*radius,Z=z+dz*radius;
    this.exposure(swing,X,y,Z,seed);
    if(!body)return false;
    const p=this.particles;
    const energy=source?.strike==="pulse" || source?.strike==="beam" || source?.strike==="arc";
    const receiving=unitArt(this.catalog.unitIdByTypeIndex[type]??"").surface;
    const sea=body.travel==="wake", airborne=body.travel==="fly";
    if(receiving==="sub"){
      // The authored submerged receiving surface is already water-only on
      // confirmed direct contacts. Match it for an observed HP-only update
      // or confirmed disappearance: no fabricated surfaced material or
      // ground debris. Preserve any already-observed source color.
      const water=this.low?3:5,ions=energy?(this.low?1:3):0;
      if(!this.reserve(water+ions))return true;
      p.scatter("spray",X,.264,Z,dx,dz,this.low?2:4,seed,lethal?1.74:1.04);
      p.ribbon("wake",X-.52,.093,Z-.21,X+.52,.093,Z+.21,lethal?3.75:1.64);
      if(energy)p.scatter("ion",X,y,Z,dx,dz,ions,seed,1.32);
      return true;
    }
    // Cover the entire burst, including the shared contact puff for a person
    // and the extra splash at sea. Never partially emit an expensive burst.
    const contact=lethal?(this.low?6:10):metal?(this.low?3:5):(this.low?4:8);
    const water=sea?(this.low?3:5):0;
    const ions=energy?(this.low?1:3):0;
    if(!this.reserve(contact+water+ions))return true;
    if(sea){
      p.scatter("spray",X,.264,Z,dx,dz,this.low?2:4,seed,lethal?1.74:1.04);
      p.ribbon("wake",X-.52,.093,Z-.21,X+.52,.093,Z+.21,lethal?3.75:1.64);
    }
    if(energy)p.scatter("ion",X,y,Z,dx,dz,this.low?1:3,seed,1.32);
    if(metal){
      // Inspect the receiving artwork, not the age of an observed loss.
      // Wooden hulls can persist into later ages; retain the old timber
      // fallback only for earlier machines without an explicit metal hull.
      const timber=receiving==="wood"||receiving==="woodHull"||
        (receiving!=="metalHull"&&body.age<8);
      p.scatter(timber?"wood":"alloy",X,y,Z,dx,dz,this.low?1:2,seed,lethal?1.71:1.08);
      if(!timber && !energy)p.scatter("slag",X,y,Z,dx,dz,this.low?2:3,seed,1.401);
      if(lethal){
        p.scatter(timber?"powder":"soot",x,y,z,0,0,this.low?1:3,seed,2.38);
        if(!timber)p.scatter("flash",x,y,z,0,0,1,seed,2.52);
        if(!airborne && !sea){
          p.ribbon("scuff",x-.491,.052,z-.221,x+.491,.052,z+.221,1.618);
          this.debris.chips(x,y,z,0,0,this.low?2:5,seed,timber?"wood":"metal");
        }
      }
      return true;
    }
    if(lethal){
      p.scatter("powder",X,y,Z,dx,dz,2,seed,1.052);
      p.scatter("fibre",X,y,Z,-dx,-dz,this.low?2:4,seed,1.44);
      p.scatter("grit",x,.053,z,0,0,this.low?2:4,seed,1.38);
      return true;
    }
    return false;
  }

  material(b:SnapshotBuilding):DebrisMaterial {
    const id=this.catalog.buildingIdByTypeIndex[b.typeIndex];
    return rubbleFor(buildingSurface(id??"",b.ownerAge));
  }

  wall(material:DebrisMaterial,x:number,z:number,swing:Swing|undefined,seed:number,receiving?:StructureSurface,destroyed=false):void {
    if(!this.nearby(x,z))return;
    this.exposure(swing,x,.853,z,seed);
    if(receiving==="energy"){
      // A packet gap may show only diminished field strength. Dissipate
      // at the receiving surface without fabricating a direction or chips.
      // A confirmed collapse has its own existing larger dissipation cue.
      if(!destroyed&&this.reserve(this.low?2:4)){
        this.particles.scatter("halo",x,.94,z,0,0,1,seed,1.18);
        this.particles.scatter("ion",x,.91,z,0,0,this.low?1:3,seed,.89);
      }
      return;
    }
    if(material==="wood" || !this.reserve(7))return;
    const dx=(swing?.x??x)-x,dz=(swing?.z??z)-z;
    const metal=material==="metal";
    this.particles.scatter(metal?"alloy":"mortar",x,.868,z,dx,dz,this.low?2:4,seed,1.479);
    this.particles.scatter(metal?"slag":"powder",x,.759,z,dx,dz,this.low?1:3,seed,1.207);
  }
}
