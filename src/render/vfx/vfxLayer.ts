import type {TerminalContactSide} from "../terminalContactSide";
/**
 * Battlefield VFX: fire/smoke, walk dust, projectiles, hit puffs, death fade,
 * construction scaffolds, team-color selection rings, health bars, and order markers.
 * Reads render snapshots and client selection; never mutates simulation state.
 */

import { buildingSurface } from "../combatArt";
import { SpectacleLayer } from "./spectacle";
import type { DisplayContactNotice } from "./displayContact";
import {paintPrimalContacts,type PrimalArrival,type PrimalSlingIdentity} from "./primalContactReceipts";
import {paintPeacefulContact,type PeacefulPhase} from "./peacefulContactArt";
import {paintPeacefulNavalReceipts} from "./peacefulContactReceipts";
import { fieldImpact } from "./fieldEvents";
import * as THREE from "three";
import { buildingStyle } from "../era2/buildingStyle";
import { selectionBand } from "./selectionBand";
import { EraEffects } from "./eraEffects";
import {PrimalSignatureEffects} from "../age1/units/primalSignatureEffects";
import type { EraProfile } from "../../sim/data/presentation";
import { SCALE } from "../../sim/math/fixed";
import { canGiveSupport } from "../visibleSnapshot";
import {observedSignatureContinuity} from "../signatures/observedSignals";
import {confirmedVisibleConversion} from "../signatures/confirmedConversion";
import {confirmedStatusReceipt} from "../signatures/confirmedStatusReceipt";
import {isPoseDiscontinuity} from "../poseContinuity";
import { teamColorRgb } from "../teamColors";
import type { RenderCatalog, RenderSnapshot, SnapshotEntity, SnapshotBuilding } from "../types";
import {
  buildingCenter,
  detectDeaths,
  detectHits,
  detectSlingShots,
  slingOrigin,
  slingPose,
  swings,
  swingAt,
  wallPoint,
  type Swing,
  detectWalkDust,
  entityTile,
  isConstructing,
  projectileArc,
} from "./detect";
import { damagePlume,collapseDressing } from "../buildingWear";
import { isAge1BuildingId } from "../age1/buildings";
import { Age1Clip } from "../age1/units/clips";
import { BuildingDebris } from "./debris";
import { ContactEffects, contactRadius } from "./contact";
import { ParticlePool } from "./particles";
import { isAge1RenderedUnit } from "../age1/units/meshes";
import { age1IdleSpread } from "../age1/units/spread";

const MAX_RINGS = 512;
const MAX_BARS = 512;
const MAX_MARKERS = 24;
const MAX_SCAFFOLD = 256;
const MAX_SHOTS = 64;
const MAX_GHOSTS = 48;

export interface VfxSelection {
  units: readonly number[];
  buildings: readonly number[];
}

export interface OrderMarker {
  x: number;
  z: number;
  kind: "move" | "attack";
}

interface Shot {
  alive: boolean;
  t: number;
  duration: number;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  stone: boolean;
  sling: boolean;
  releaseSlot: number | undefined;
  flight: import("../types").SlingRelease | undefined;
  primalReceipt:PrimalSlingIdentity|undefined;
}

interface Ghost {
  alive: boolean;
  x: number;
  z: number;
  life: number;
  r: number;
  g: number;
  b: number;
}

function ringGeometry(): THREE.BufferGeometry {
  const geo = new THREE.RingGeometry(0.42, 0.58, 24);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

export class VfxLayer {
  onMarchFall?: (actor:SnapshotEntity,tick:number,side?:TerminalContactSide)=>void;
  onDisplayContact: ((notice:DisplayContactNotice)=>void)|undefined;
  readonly group = new THREE.Group();
  private readonly spectacle: SpectacleLayer;
  private readonly particles: ParticlePool;
  private readonly debris: BuildingDebris;
  private readonly contacts: ContactEffects;
  private readonly arrivals = new Map<number, PrimalArrival>();
  private readonly rings: THREE.InstancedMesh;
  private readonly bars: THREE.InstancedMesh;
  private readonly barFill: THREE.InstancedMesh;
  private readonly barFillRatio=new Float32Array(MAX_BARS);
  private readonly barOrientation=new THREE.Matrix4();
  private readonly lastBarFacing=new THREE.Quaternion();
  private barFaceDirty=true;
  private readonly heals: THREE.InstancedMesh;
  private readonly healed = new Map<number,number>();
  private readonly recoveryCue = new Map<number,number>();
  private readonly careSources=new Map<number,number>();
  private readonly treatmentCues=new Map<number,number>();
  private readonly healBars = new Map<number,number>();
  private readonly markers: THREE.InstancedMesh;
  private readonly scaffold: THREE.InstancedMesh;
  private readonly shots: THREE.InstancedMesh;
  private readonly stoneShadows: THREE.InstancedMesh;
  private readonly ghosts: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private prev: RenderSnapshot | null = null;
  private previousTick: RenderSnapshot | null = null;
  private readonly strides = new Map<number, number>();
  private selection: VfxSelection = { units: [], buildings: [] };
  private pendingMarkers: OrderMarker[] = [];
  private liveMarkers: Array<OrderMarker & { life: number }> = [];
  private readonly shotPool: Shot[];
  private readonly ghostPool: Ghost[];
  private fireAcc = 0;
  private catalog: RenderCatalog | null = null;
  private unitRanges: number[] = [];
  private readonly lowQuality: boolean;
  private slingerIndex = -1;
  private era?: EraEffects;
  private primalSignatures?:PrimalSignatureEffects;
  private priorSites=new Map<number,SnapshotBuilding>();
  private sites=new Map<number,SnapshotBuilding>();
  private prior=new Map<number,SnapshotEntity>();
  private living=new Map<number,SnapshotEntity>();
  private readonly roofs=new Map<string,number>();
  private overlay:RenderSnapshot|null=null;
  private overlayDirty=false;
  private readonly showContact=(type:number,x:number,z:number)=>
    !this.era?.units[type] || this.era.nearby(x,z);

  /** Keep completed structures clear even when a spire or mast is
   * substantially taller than the generic footprint estimate. */
  setBuildingBounds(visualKey:string,box:THREE.Box3):void {
    // Regional roof pitches differ slightly. One upper bound covers every
    // palette seen for this visual, independent of batch insertion order.
    if(!box.isEmpty())this.roofs.set(visualKey,Math.max(this.roofs.get(visualKey)??0,box.max.y+.32));
  }

  setDisplayHeading(reader:(slot:number)=>number|undefined):void {if(this.era)this.era.displayHeading=reader;}
  setTerminalDisplayHeading(reader:(actor:SnapshotEntity)=>number|undefined):void {if(this.era)this.era.terminalDisplayHeading=reader;}

  setUnitBounds(id:string,box:THREE.Box3,geometry?:THREE.BufferGeometry):void {
    this.era?.fit(id,box,geometry);
  }

  setProfiles(definitions: ReadonlyMap<string,EraProfile>): void {
    this.era?.flights.dispose();
    this.era?.signatureLayer?.dispose();this.era?.avatarEchoes?.dispose();
    this.era?.motifLayer?.dispose();
    if(this.catalog)this.era=new EraEffects(this.catalog,definitions,this.particles,this.debris,this.lowQuality,this.group,this.spectacle,n=>this.onDisplayContact?.(n));
  }

  constructor(qualityLow: boolean) {
    this.lowQuality = qualityLow;
    this.particles = new ParticlePool(qualityLow ? 384 : 1024);
    this.debris=new BuildingDebris(qualityLow?64:160);
    this.contacts = new ContactEffects(this.particles, this.debris, qualityLow);
    this.group.add(this.particles.mesh,this.debris.mesh);

    this.rings = new THREE.InstancedMesh(
      ringGeometry(),
      selectionBand(),
      MAX_RINGS,
    );
    this.rings.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_RINGS * 3), 3);
    this.rings.frustumCulled = false;
    this.rings.count = 0;
    this.rings.renderOrder = 2;

    const barGeo = new THREE.PlaneGeometry(0.9, 0.1);
    this.bars = new THREE.InstancedMesh(
      barGeo,
      new THREE.MeshBasicMaterial({ color: 0x1a120c, depthWrite: false, side: THREE.DoubleSide }),
      MAX_BARS,
    );
    this.barFill = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.86, 0.07),
      new THREE.MeshBasicMaterial({ color: 0xffffff, depthWrite: false, side: THREE.DoubleSide }),
      MAX_BARS,
    );
    this.barFill.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BARS * 3), 3);
    this.bars.frustumCulled = false;
    this.barFill.frustumCulled = false;
    this.bars.count = 0;
    this.barFill.count = 0;
    this.bars.renderOrder = 5;
    this.barFill.renderOrder = 6;
    // One small green plus per active recovery. The bar supplies the depth
    // and camera-facing transform, even if the player rotates the view.
    const cross=new THREE.Shape();
    cross.moveTo(-.5,-.17);
    for(const [x,y] of [[-.17,-.17],[-.17,-.5],[.17,-.5],[.17,-.17],[.5,-.17],[.5,.17],
      [.17,.17],[.17,.5],[-.17,.5],[-.17,.17],[-.5,.17]] as const) cross.lineTo(x,y);
    cross.closePath();
    this.heals=new THREE.InstancedMesh(new THREE.ShapeGeometry(cross),
      new THREE.MeshBasicMaterial({color:0x79ffad,depthWrite:false,transparent:true,opacity:.94}),32);
    this.heals.name="Shaman care";
    this.heals.frustumCulled=false;
    this.heals.count=0;
    this.heals.renderOrder=7;

    this.markers = new THREE.InstancedMesh(
      ringGeometry(),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }),
      MAX_MARKERS,
    );
    this.markers.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_MARKERS * 3), 3);
    this.markers.frustumCulled = false;
    this.markers.count = 0;

    this.scaffold = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.08, 1.1, 0.08),
      new THREE.MeshLambertMaterial({ color: 0x8a5a32 }),
      MAX_SCAFFOLD,
    );
    this.scaffold.frustumCulled = false;
    this.scaffold.count = 0;

    this.shots = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.12, 6, 5),
      new THREE.MeshLambertMaterial({ color: 0xcbb998, flatShading: true }),
      MAX_SHOTS,
    );
    // A flat, soft shadow makes a fast moving sling stone readable against
    // grass. Only pay for the extra batch while a projectile is in flight.
    this.stoneShadows = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),
      new THREE.ShaderMaterial({
        transparent:true, depthWrite:false,
        vertexShader:`
          varying vec2 tex;
          void main(){
            tex = uv * 2. - 1.;
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.);
          }`,
        fragmentShader:`
          varying vec2 tex;
          void main(){
            gl_FragColor = vec4(.018,.012,.007, .42 * (1. - smoothstep(.08,1.,dot(tex,tex))));
            #include <colorspace_fragment>
          }`,
      }),MAX_SHOTS);
    this.stoneShadows.name="Projectile shadows";
    this.stoneShadows.frustumCulled=false;
    this.stoneShadows.count=0;
    this.shots.frustumCulled = false;
    this.shots.count = 0;

    this.ghosts = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.22, 0.28, 0.7, 6),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, depthWrite: false }),
      MAX_GHOSTS,
    );
    this.ghosts.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_GHOSTS * 3), 3);
    this.ghosts.frustumCulled = false;
    this.ghosts.count = 0;

    this.group.add(this.rings, this.bars, this.barFill, this.heals, this.markers, this.scaffold, this.shots, this.stoneShadows, this.ghosts);
    this.spectacle = new SpectacleLayer(this.group,qualityLow,event=>this.era?.historicalEclipseClosure(event));

    this.shotPool = Array.from({ length: MAX_SHOTS }, () => ({
      alive: false,
      t: 0,
      duration: 0.45,
      fromX: 0,
      fromZ: 0,
      toX: 0,
      toZ: 0,
      stone: false,
      sling: false,
      releaseSlot: undefined,
      flight:undefined,
      primalReceipt:undefined,
    }));
    this.ghostPool = Array.from({ length: MAX_GHOSTS }, () => ({
      alive: false,
      x: 0,
      z: 0,
      life: 0,
      r: 1,
      g: 1,
      b: 1,
    }));
  }

  setCatalog(catalog: RenderCatalog): void {
    this.primalSignatures?.dispose();this.primalSignatures=new PrimalSignatureEffects(catalog,this.group,this.lowQuality,this.particles);
    this.catalog = catalog;
    this.slingerIndex = catalog.unitIdByTypeIndex.indexOf("rock_slinger");
  }

  setUnitRanges(ranges: readonly number[]): void {
    this.unitRanges = [...ranges];
  }

  setSelection(selection: VfxSelection): void {
    this.selection = selection;
  }

  pushMarker(marker: OrderMarker): void {
    this.pendingMarkers.push(marker);
  }

  /** A time jump is not a simultaneous death or impact for every missing unit. */
  resetPlayback():void {
    this.prev=this.previousTick=this.overlay=null;
    this.overlayDirty=false;
    this.barFaceDirty=true;
    this.contacts.clear();
    this.priorSites.clear();this.sites.clear();
    this.era?.reset();this.primalSignatures?.reset();this.prior.clear();this.living.clear();
    this.arrivals.clear();
    this.strides.clear();this.healed.clear();this.recoveryCue.clear();this.careSources.clear();this.treatmentCues.clear();this.healBars.clear();
    this.pendingMarkers.length=this.liveMarkers.length=0;
    for(const shot of this.shotPool)shot.alive=false;
    for(const ghost of this.ghostPool)ghost.alive=false;
    this.fireAcc=0;
    this.spectacle.reset();
    this.particles.step(30);
    this.debris.step(30);
  }

  ingest(snapshot: RenderSnapshot,draw=true): void {
    const catalog = this.catalog;
    const ranges =
      this.unitRanges.length > 0
        ? this.unitRanges
        : catalog === null
          ? []
          : catalog.units.map((unit) => (/sling|bow|shaman|caller|galley/i.test(unit.id) ? 5.5 : 1));

    if (this.previousTick && snapshot.tick < this.previousTick.tick) this.resetPlayback();
    const tickChanged = this.prev === null || this.prev.tick !== snapshot.tick;
    if (tickChanged) {
      // Retire stones at the authoritative tick, before processing damage.
      // The target might have died early or disappeared into fog.
      this.arrivals.clear();
      this.era?.beginTick();
      if(this.era && snapshot.impacts && this.previousTick){
        let budget=3;
        for(const hit of snapshot.impacts){
          if(hit.tick<=this.previousTick.tick || hit.tick>snapshot.tick)continue;
          // The fixed packet budget belongs to visible effects. A distant
          // earlier event must not hide a later event in the actual view.
          // Include the full authored field radius and a cosmetic margin.
          if(!this.era.nearby(hit.x,hit.y,Math.max(3,hit.radius+2)))continue;
          if(budget>0){fieldImpact(this.particles,hit);this.era.weatherReceipt(hit);this.era.historicalFieldReceipt(hit);budget--;}
          // The separate four-slot spectacle budget must not be hidden by
          // earlier ordinary, already-observed field effects in this packet.
          if(hit.kind==="warhead" || hit.kind==="flare")this.spectacle.start({kind:hit.kind==="warhead"?"silo":"harbinger",x:hit.x,z:hit.y,reach:hit.radius,seed:hit.tick*7477+Math.floor(hit.x*971+hit.y*103)});
        }
      }
      // The previous worker packet was already indexed. Swap instead of
      // rebuilding its lookup for every event class or interpolated frame.
      const reuse=this.prior;
      this.prior=this.living;
      this.living=reuse;
      this.living.clear();
      for(const e of snapshot.entities)this.living.set(e.slot,e);
      const sites=this.priorSites;
      this.priorSites=this.sites;
      this.sites=sites;
      this.sites.clear();
      for(const b of snapshot.buildings)this.sites.set(b.slot,b);
      this.era?.avatarEchoes?.observe(snapshot,this.living,this.sites);
      this.era?.flights.observe(this.living,this.sites,snapshot.confirmedDeaths,snapshot.destroyedBuildings);
      for (const shot of this.shotPool) {
        const flight = shot.flight;
        if (!shot.alive || !flight) continue;
        if (snapshot.tick >= flight.due) {
          const key=flight.building ? -1-flight.target:flight.target;
          const identity=snapshot.tick===flight.due?shot.primalReceipt:undefined;
          this.arrivals.set(key,{x:shot.fromX,z:shot.fromZ,source:flight.from,
            ...(identity?{identity}:{}),...(this.arrivals.has(key)?{ambiguous:true}:{})});
          shot.alive = false;
        } else if(shot.primalReceipt) {
          const target=flight.building?this.sites.get(flight.target):this.living.get(flight.target),r=shot.primalReceipt;
          if(!target||target.owner!==r.recipientOwner||target.typeIndex!==r.recipientType||target.hpMax!==r.recipientMax||target.hp>r.hp)
            shot.primalReceipt=undefined;
          else r.hp=target.hp;
          if(!target)shot.alive=false;
        } else if (!(flight.building ? snapshot.buildings.some(t => t.slot === flight.target) : this.living.has(flight.target))) {
          shot.alive = false;
        }
      }
      const strikes = swings(this.previousTick, snapshot, ranges, this.slingerIndex,this.prior);
      // Older tapes have no contact sideband. Never use heading guesses
      // to override a verified empty or observer-filtered contact list.
      const direct=snapshot.contacts && this.era?.direct;
      const inferred=direct ? [] : strikes;
      if (this.previousTick) {
        if(snapshot.tick===this.previousTick.tick+1){
          direct?.paint(snapshot,strikes,this.prior,this.living,this.priorSites,this.sites);
          this.era?.observeLogistics(snapshot,this.prior,this.living,this.sites);
          // Optional owner-filtered exact native application sideband. No
          // ordinary hit or ongoing HP/status simulation is inferred here.
          if(snapshot.statusPairs?.length&&this.era){
            const seen=new Set<number>();
            for(let i=0;i+1<snapshot.statusPairs.length;i+=2){
              const from=snapshot.statusPairs[i]!,to=snapshot.statusPairs[i+1]!,source=this.living.get(from),recipient=this.living.get(to);
              if(!source||!recipient||seen.has(to)||!confirmedStatusReceipt(this.prior.get(from),source,this.prior.get(to),recipient,this.previousTick.tick,snapshot.tick,source.owner))continue;
              if(this.era.covertStatusReceipt(source,recipient))seen.add(to);
            }
          }
        }
        this.buildingWork(this.previousTick,snapshot,inferred);
      }
      const slingTargets = new Set<number>();
      const offset = (e: SnapshotEntity) => age1IdleSpread(catalog?.unitIdByTypeIndex[e.typeIndex] ?? "",
        e.slot, e.orderType ?? 0, e.animBits ?? 0);
      for (const shot of detectSlingShots(this.previousTick,snapshot,this.slingerIndex,catalog?.buildings,this.living,this.prior)) {
        const shift = offset(shot.from);
        const destination = shot.victim ? offset(shot.victim) : undefined;
        const origin = slingOrigin(shot.from.posX / SCALE + shift.dx,
          shot.from.posY / SCALE + shift.dz, shot.from.facing / SCALE);
        const nativeTarget=shot.flight?(shot.flight.building?this.sites.get(shot.flight.target):this.living.get(shot.flight.target)):undefined;
        const identity:PrimalSlingIdentity|undefined=shot.flight&&nativeTarget?{sourceOwner:shot.from.owner,recipientOwner:nativeTarget.owner,
          recipientType:nativeTarget.typeIndex,recipientMax:nativeTarget.hpMax,due:shot.flight.due,hp:nativeTarget.hp}:undefined;
        this.spawnShot(origin.x, origin.z, shot.x + (destination?.dx ?? 0), shot.z + (destination?.dz ?? 0), true, shot.from.slot,shot.flight,identity);
        if (!shot.flight && shot.victim) slingTargets.add(shot.victim.slot);
      }
      for (const hit of detectHits(this.previousTick,snapshot,ranges,inferred,this.prior,this.era?this.showContact:undefined,direct?.primal,direct?.handled)) {
        if (slingTargets.has(hit.target.slot)) continue;
        const shift = offset(hit.target);
        const x = hit.x + shift.dx, z = hit.z + shift.dz;
        const stone = this.arrivals.get(hit.target.slot);
        if(stone&&isAge1RenderedUnit(catalog?.unitIdByTypeIndex[hit.target.typeIndex]??""))this.particles.scatter("chalk",x,.58,z,0,0,1,snapshot.tick+hit.target.slot*37,.42);
        const source = catalog?.unitIdByTypeIndex[hit.sourceType];
        const cart = catalog?.unitIdByTypeIndex[hit.target.typeIndex] === "spiked_ram_cart";
        if(this.era?.impact(hit.target.typeIndex,x,z,stone?undefined:hit.swing,snapshot.tick+hit.target.slot*37))continue;
        this.contacts.strike(x, z, hit.x - (stone?.x ?? hit.fromX), hit.z - (stone?.z ?? hit.fromZ),
          snapshot.tick + hit.target.slot * 37, cart, !!stone, source === "spiked_ram_cart" || source === "hero_a1");
        // Retain the legacy fallback for unknown catalogs only. Profiled
        // actors have already exposed this tick's contact in the shared batch.
        if (!this.era?.units[hit.sourceType] && !stone && hit.ranged && hit.sourceType !== this.slingerIndex &&
          catalog?.unitIdByTypeIndex[hit.sourceType] !== "hearth_shaman") this.spawnShot(hit.fromX, hit.fromZ, x, z, true);
      }
      for (const death of detectDeaths(this.previousTick, snapshot,this.living)) {
        const id = catalog?.unitIdByTypeIndex[death.typeIndex] ?? catalog?.units[death.typeIndex]?.id;
        if(this.era?.units[death.typeIndex]){
          if(!this.era.nearby(death.x,death.z))continue;
          // Do not retain a model on a raw visibility gap or embarkation.
          if(snapshot.confirmedDeaths?.has(death.entity.slot))this.onMarchFall?.(death.entity,snapshot.tick,direct?.terminalSides.get(death.entity.slot));
          const source=this.arrivals.has(death.entity.slot)?undefined:direct?.primal.get(death.entity.slot)??swingAt(inferred,death.owner,death.x,death.z);
          this.era.impact(death.typeIndex,death.x,death.z,source,snapshot.tick+death.entity.slot*37,true);
          continue;
        }
        if (!id || !isAge1RenderedUnit(id)) {
          this.particles.spawn("dust", death.x, .15, death.z, 3, .45);
          this.spawnGhost(death.x, death.z, death.owner);
          continue;
        }
        const shift = offset(death.entity);
        const x = death.x + shift.dx, z = death.z + shift.dz;
        const cart = id === "spiked_ram_cart";
        const seed = snapshot.tick + death.entity.slot * 37;
        const stone = this.arrivals.get(death.entity.slot);
        const swing=stone?undefined:direct?.primal.get(death.entity.slot)??swingAt(inferred,death.owner,death.x,death.z);
        const source=stone??swing;
        if(swing)this.era?.impact(death.typeIndex,x,z,swing,seed,true);
        if (!slingTargets.has(death.entity.slot) && !direct?.handled.has(death.entity.slot)) {
          this.contacts.strike(x, z, death.x - (source?.x ?? death.x), death.z - (source?.z ?? death.z),
            seed, cart, !!stone, true);
        }
        this.contacts.fall(death.entity, x, z, cart, seed);
      }
      if(catalog&&this.era&&this.previousTick)paintPrimalContacts(this.previousTick,snapshot,catalog,this.era,this.particles,this.lowQuality,this.prior,this.living,this.priorSites,this.sites,this.arrivals,n=>this.onDisplayContact?.(n));
      if(this.era)for(const swing of strikes){
        // Only the new signature needs this extra source-continuity gate;
        // retain legacy release playback for every other authored kit.
        const source=swing.source,old=this.era.visualSignatures[source.typeIndex]?this.prior.get(source.slot):undefined;
        const gap=this.previousTick?snapshot.tick-this.previousTick.tick:0;
        const continuous=!!old&&gap>0&&gap<=4&&!isPoseDiscontinuity(source.posX-old.posX,source.posY-old.posY,gap);
        this.era.release(swing,snapshot.tick+source.slot*37,continuous);
      }
      // Compare worker poses only, never the interpolated subframes between them.
      const dust = detectWalkDust(this.previousTick, snapshot, this.strides, this.lowQuality ? 1.55 : 0.775,this.prior,this.living);
      for (const step of dust) {
        if(this.era?.motion(step,snapshot.tick+step.entity.slot*37))continue;
        this.particles.spawn("dust", step.x, 0.11, step.z, 1, 0.12);
      }
      // Source-only work/cast decoration is budgeted after established visible
      // combat/recovery cues. The observer consumes native rows once per tick.
      this.era?.observeSourceRoles(snapshot);
      if(catalog&&this.era&&this.previousTick)paintPeacefulNavalReceipts(this.previousTick,snapshot,catalog,this.era,this.particles,this.lowQuality,this.prior);
      this.primalSignatures?.observe(this.previousTick,snapshot,this.prior,this.living);
      this.previousTick = snapshot;
    }

    this.prev = snapshot;
    if(draw){
      if(this.era){
        // Match culling to the actual drawing camera, including interpolation.
        this.overlay=snapshot;
        this.overlayDirty=true;
      }else this.rebuildOverlays(snapshot);
    }
  }

  /** The existing confirmed-recovery association can animate a visible
   * stationary support actor, without inferring any new healing target. */
  supportGesture(slot:number,frame:number):number{
    const hit=this.careSources.get(slot);
    if(hit===undefined)return 0;
    // A confirmed recovery can be followed by the next one after eight
    // ticks. Finish the gesture at rest before that possible new stroke.
    const age=frame-hit+1;
    if(age<=0 || age>=8)return 0;
    const wave=Math.sin(Math.PI*age/8);
    return .8*wave*wave;
  }

  showSigns(on:boolean):void {
    for(const mesh of [this.rings,this.bars,this.barFill,this.markers,this.heals]){
      mesh.visible=on&&mesh.count>0;
    }
  }

  update(dtMs: number, camera: THREE.Camera): void {
    const dt = dtMs / 1000;
    const moved=this.era?.view(camera);
    if(this.overlay && (this.overlayDirty || moved)){
      this.rebuildOverlays(this.overlay);
      this.overlayDirty=false;
    }
    this.fireAcc += dt;
    const snap = this.prev;
    if (snap !== null && this.fireAcc >= (this.lowQuality ? 0.12 : 0.06)) {
      this.fireAcc = 0;
      this.emitAmbient(snap);
    }
    this.contacts.step(dt);
    this.stepShots(dt);
    if(snap)this.era?.flights.step(snap.displayTick??snap.tick);
    this.era?.signatureLayer?.step(dt,camera);
    if(snap)this.era?.avatarEchoes?.step(snap.displayTick??snap.tick);
    this.era?.motifLayer?.step(dt,camera);
    this.primalSignatures?.step(dt,camera);
    this.spectacle.step(dt,camera);
    this.particles.step(dt);
    this.debris.step(dt);
    this.stepGhosts(dt);
    this.stepMarkers(dt);
    this.faceBars(camera);
  }

  dispose(): void {
    this.era?.flights.dispose();
    this.era?.signatureLayer?.dispose();this.era?.avatarEchoes?.dispose();
    this.era?.motifLayer?.dispose();
    this.primalSignatures?.dispose();
    this.spectacle.dispose();
    this.particles.dispose();
    this.debris.dispose();
    for (const mesh of [this.rings, this.bars, this.barFill, this.heals, this.markers, this.scaffold, this.shots, this.stoneShadows, this.ghosts]) {
      mesh.dispose();
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
  }

  liveParticleCount(): number {
    return this.particles.liveCount();
  }

  private buildingWork(before: RenderSnapshot, now: RenderSnapshot, strikes: readonly Swing[]):void{
    const catalog=this.catalog;
    if(!catalog) return;
    const buildings=this.sites;
    for(const old of before.buildings) {
      const current=buildings.get(old.slot);
      const destroyed=!current && now.destroyedBuildings?.has(old.slot);
      if(!destroyed && (!current || (current.hp===old.hp && old.buildProgress===current.buildProgress)))continue;
      const def=catalog.buildings[old.typeIndex];
      const width=def?.footprintW??2,depth=def?.footprintH??2;
      const {x,z}=buildingCenter(old,width,depth);
      const r=.5*Math.max(width,depth);
      if(destroyed){
        const seed=now.tick+old.slot*37;
        const surface=this.era?.material(old)??"wood";
        if(this.era){
          const source=this.era.direct.primal.get(~old.slot)??swingAt(strikes,old.owner,old.tileX,old.tileY,width,depth);
          if(source && !this.arrivals.has(-1-old.slot)){
            const wall=wallPoint(source.x,source.z,old,width,depth);
            this.era.wall(surface,wall.x,wall.z,source,seed,buildingSurface(def?.id??"",old.ownerAge),true);
          }
        }
        if(buildingSurface(def?.id??"",old.ownerAge)==="energy"){
          // A confirmed field collapse dissipates. It cannot burn, raise
          // masonry dust, or leave behind a pile of fictitious bricks.
          this.particles.scatter("halo",x,.94,z,0,0,2,seed,2.63);
          this.particles.scatter("ion",x,.9,z,0,0,this.lowQuality?5:10,seed,1.79);
          continue;
        }
        const dressing=collapseDressing(old,def?.id??"");
        if(dressing.solid)this.debris.collapse(x,z,r,seed,surface);
        for(let i=0;i<6;i++) {
          const a=i*Math.PI/3,px=x+Math.sin(a)*r*.58,pz=z+Math.cos(a)*r*.58;
          if(dressing.dust)this.particles.spawn("dust",px,.07,pz,dressing.dust,r*.78);
          if(dressing.smoke && i%2===0)this.particles.spawn("smoke",px,.24,pz,dressing.smoke,.42);
          if(dressing.splinters)this.particles.spawn("splinter",px,.47,pz,dressing.splinters,.7);
          if(dressing.mortar)this.particles.scatter("mortar",px,.47,pz,0,0,dressing.mortar,seed+i,1.48);
          if(dressing.alloy)this.particles.scatter("alloy",px,.47,pz,0,0,dressing.alloy,seed+i,1.48);
          if(!this.lowQuality&&dressing.embers&&i%2===0)this.particles.spawn("ember",px,.37,pz,dressing.embers,.40);
        }
      } else if(current) {
        const a=old.slot*.8+now.tick*1.41;
        const px=x+Math.sin(a)*width*.46,pz=z+Math.cos(a)*depth*.46;
        if (!this.era?.direct.handled.has(~old.slot) && current.hp < old.hp && current.hpMax === old.hpMax && current.owner === old.owner && current.typeIndex === old.typeIndex) {
          const stone = this.arrivals.get(-1 - old.slot);
          const swing = this.era?.direct.primal.get(~old.slot)??swingAt(strikes, old.owner, old.tileX, old.tileY, width, depth);
          const ram = swing && catalog.unitIdByTypeIndex[swing.source.typeIndex] === "spiked_ram_cart";
          const seed = now.tick + old.slot * 37;
          const surface=this.era?.material(old)??"wood";
          if(this.era){
            const aim=stone??swing;
            const wall=aim?wallPoint(aim.x,aim.z,old,width,depth):{x:px,z:pz};
            this.era.wall(surface,wall.x,wall.z,stone?undefined:swing,seed,buildingSurface(def?.id??"",old.ownerAge));
          }
          if (surface==="wood" && ram && swing) {
            // The collision box starts under the cart's hood. The authored
            // spike extends to 1.84 tiles at contact, its collar to 1.45.
            const e = swing.source;
            const shift = age1IdleSpread("spiked_ram_cart", e.slot, e.orderType ?? 0, e.animBits ?? 0);
            this.contacts.timber(swing.x + shift.dx + 1.52 * swing.dx, swing.z + shift.dz + 1.52 * swing.dz,
              -swing.dx, -swing.dz, seed, true, false);
          } else if(surface==="wood") {
            const source = stone ?? swing;
            const wall = source ? wallPoint(source.x, source.z, old, width, depth) : { x: px, z: pz };
            this.contacts.timber(wall.x, wall.z, source ? source.x - wall.x : px - x,
              source ? source.z - wall.z : pz - z, seed, false, !!stone);
          }
        }
        if(isConstructing(old) && current.buildProgress>old.buildProgress) {
          if(!isConstructing(current)) {
            this.particles.spawn("dust",x,.09,z,12,r*2.15);
          } else if((now.tick+old.slot)%(this.lowQuality?6:3)===0) {
            this.particles.spawn("dust",px,.10,pz,2,.45);
            if(this.era?.material(old)==="metal")this.particles.scatter("slag",px,.3,pz,0,0,1,now.tick+old.slot);
          else this.particles.spawn("splinter",px,.30,pz,1,.24);
          }
        }
      }
    }
    // HP gain remains authoritative. Evaluate healer proximity only on a
    // recovery, never by inspecting hidden orders, active abilities or AI.
    for(const [slot,tick] of this.healed)if(now.tick-tick>14 || !this.living.has(slot))this.healed.delete(slot);
    for(const [slot,tick] of this.recoveryCue)if(now.tick-tick>14 || !this.living.has(slot))this.recoveryCue.delete(slot);
    for(const [slot,tick] of this.careSources)if(now.tick-tick>14 || !this.living.has(slot))this.careSources.delete(slot);
    // Fresh packets carry exact successful native unit treatments. Old
    // packets remain compatible but cannot trigger the new distinctive art.
    const exactTreatments=now.treatmentPairs!==undefined;
    const exactProviders=new Map<number,SnapshotEntity>();
    for(const [slot,tick] of this.treatmentCues)if(now.tick-tick>14||!this.living.has(slot))this.treatmentCues.delete(slot);
    if(now.treatmentPairs&&now.tick===before.tick+1){
      for(let i=0;i+1<now.treatmentPairs.length;i+=2){
        const source=this.living.get(now.treatmentPairs[i]!),recipient=this.living.get(now.treatmentPairs[i+1]!);
        if(!source||!recipient||source===recipient||!observedSignatureContinuity(this.prior.get(source.slot),source,before.tick,now.tick)||
           !observedSignatureContinuity(this.prior.get(recipient.slot),recipient,before.tick,now.tick)||
           !canGiveSupport(now,source.owner,recipient.owner)||!this.era?.compatible(source.typeIndex,recipient.typeIndex))continue;
        exactProviders.set(recipient.slot,source);
        // Multiple native aid sources may contribute, but no duplicate
        // annotation for a single recipient's treatment within eight ticks.
        this.careSources.set(source.slot,now.tick);
        if(recipient.hp<=this.prior.get(recipient.slot)!.hp)continue;
        const last=this.treatmentCues.get(recipient.slot);
        if(last!==undefined&&now.tick-last<8)continue;
        if(this.era.machineTreatment(source,recipient,now.tick)||this.era.historicalTreatment(source,recipient))this.treatmentCues.set(recipient.slot,now.tick);
      }
    }
    const exactConversions=now.conversionPairs!==undefined;
    if(now.conversionPairs&&now.tick===before.tick+1){
      for(let i=0;i+1<now.conversionPairs.length;i+=2){
        const source=this.living.get(now.conversionPairs[i]!),recipient=this.living.get(now.conversionPairs[i+1]!);
        if(!source||!recipient||!confirmedVisibleConversion(this.prior.get(source.slot),source,this.prior.get(recipient.slot),recipient,before.tick,now.tick))continue;
        this.careSources.set(source.slot,now.tick);
        const last=this.treatmentCues.get(recipient.slot);
        if(last!==undefined&&now.tick-last<8)continue;
        if(this.era?.historicalTreatment(source,recipient))this.treatmentCues.set(recipient.slot,now.tick);
      }
    }
    let healers:SnapshotEntity[]|undefined,converters:SnapshotEntity[]|undefined;
    for(const e of now.entities) {
      const old=this.prior.get(e.slot);
      // A verified, visible owner change with continuous actor identity is
      // the completion of a conversion from the native snapshot. Do not
      // guess an unseen source, or draw casting before the actual result.
      if(!exactConversions&&old&&old.owner!==e.owner&&old.typeIndex===e.typeIndex&&old.hp===e.hp&&old.hpMax===e.hpMax&&
          (old.posX-e.posX)**2+(old.posY-e.posY)**2<=(.45*SCALE)**2){
        converters??=now.entities.filter(h=>["temple_oracle","field_chaplain","psi_splicer","singularity_harmonizer"].includes(catalog.unitIdByTypeIndex[h.typeIndex]??""));
        let source:SnapshotEntity|undefined,best=Infinity;
        for(const h of converters){
          if(h.owner!==e.owner||h.slot===e.slot)continue;
          const sq=(h.posX-e.posX)**2+(h.posY-e.posY)**2,reach=this.era?.units[h.typeIndex]?.range??0;
          if(sq<= (reach*SCALE)**2 && sq<best){best=sq;source=h;}
        }
        if(source)this.careSources.set(source.slot,now.tick);
      }
      if(!old || old.owner!==e.owner || old.typeIndex!==e.typeIndex || old.hpMax!==e.hpMax ||
          isPoseDiscontinuity(e.posX-old.posX,e.posY-old.posY,now.tick-before.tick)){
        // A far reused identity can have a different HP value. Never
        // attach a recovery annotation to that unrelated visible receiver.
        this.healed.delete(e.slot);
        this.recoveryCue.delete(e.slot);
        continue;
      }
      if(e.hp<=old.hp)continue;
      const last=this.healed.get(e.slot);
      if(last!==undefined && now.tick-last<8)continue;
      healers??=now.entities.filter(h=>catalog.unitIdByTypeIndex[h.typeIndex]==="hearth_shaman" ||
        this.era?.units[h.typeIndex]?.strike==="heal" && catalog.unitIdByTypeIndex[h.typeIndex]!=="field_chaplain");
      const healer=exactTreatments?exactProviders.get(e.slot):healers.find(h=>h.slot!==e.slot &&
        (h.owner===e.owner || this.era?.units[h.typeIndex]?.strike==="heal" && canGiveSupport(now,h.owner,e.owner)) &&
        (!this.era || this.era.compatible(h.typeIndex,e.typeIndex)) &&
        (h.posX-e.posX)**2+(h.posY-e.posY)**2<=(SCALE*(this.era?.units[h.typeIndex]?.range??7.6))**2);
      const p=entityTile(e),era=this.era;
      const clinic=era && !healer && era.clinicRadius>0 && now.buildings.some(b=>{
        if(b.typeIndex!==era.clinic || !canGiveSupport(now,b.owner,e.owner) || isConstructing(b))return false;
        const def=catalog.buildings[b.typeIndex]!;
        const pt=buildingCenter(b,def.footprintW,def.footprintH);
        return (pt.x-p.x)**2+(pt.z-p.z)**2<=era.clinicRadius**2;
      });
      const priorCue=this.recoveryCue.get(e.slot);
      const cue=priorCue===undefined||now.tick-priorCue>=8;
      if(!healer && !clinic){
        // A visible, continuous receiver can gain health while its source
        // is missing from this observer packet. A neutral body-local cue
        // acknowledges only that gain, never identifies or animates a caster.
        // Leave the existing attributed care indicator untouched.
        if(era&&cue){
          this.recoveryCue.set(e.slot,now.tick);
          era.recovery(e.typeIndex,p.x,p.z,now.tick+e.slot*37);
        }
        continue;
      }
      this.healed.set(e.slot,now.tick);
      if(healer&&era?.units[healer.typeIndex]?.strike==="heal")this.careSources.set(healer.slot,now.tick);
      if(!cue)continue;
      this.recoveryCue.set(e.slot,now.tick);
      if(era && (clinic || healer && era.units[healer.typeIndex])){
        era.recovery(e.typeIndex,p.x,p.z,now.tick+e.slot*37);
      }else this.particles.spawn("heal",p.x,1.1,p.z,this.lowQuality?1:3,.52);
    }
  }

  private emitAmbient(snapshot: RenderSnapshot): void {
    const catalog = this.catalog;
    if (!catalog) return;
    const buildings = snapshot.buildings;
    // Rotate through crowded districts. Leave the particle pool available
    // for confirmed contacts, rather than refilling it with ambient smoke.
    let budget = this.lowQuality ? 5 : 10;
    for (let i=0; i<buildings.length && budget; i++) {
      const b = buildings[(i + snapshot.tick) % buildings.length]!;
      if (b.hp >= .45 * b.hpMax) continue;
      const def = catalog.buildings[b.typeIndex];
      const id = catalog.buildingIdByTypeIndex[b.typeIndex] ?? def?.id;
      if (!id) continue;
      const kind = damagePlume(b, id);
      if (!kind) continue;
      const width = def?.footprintW ?? 2, depth = def?.footprintH ?? 2;
      const pose = buildingCenter(b, width, depth);
      if (this.era && !this.era.nearby(pose.x,pose.z,7)) continue;
      // Original timber buildings already have anchored Hearth fire and
      // smoke. Later workshop skins need a single, contained vent instead.
      const legacy = isAge1BuildingId(id) && kind === "fire";
      const x=pose.x+width*.21, z=pose.z-depth*.10;
      if (kind === "fire") {
        if (!legacy) this.particles.spawn("fire",x,.56+width*.29,z,1,.48);
        if (!this.lowQuality) this.particles.spawn("ember",x,.83+width*.36,z,1,.56);
      }
      if (!legacy) this.particles.spawn("smoke",x,.87+width*.37,z,1,.35);
      budget--;
    }
  }

  private rebuildOverlays(snapshot: RenderSnapshot): void {
    this.barFaceDirty=true;
    const selectedUnits = new Set(this.selection.units);
    const selectedBuildings = new Set(this.selection.buildings);
    let ringN = 0;
    let barN = 0;
    this.healBars.clear();
    const catalog = this.catalog;

    for (const entity of snapshot.entities) {
      const selected = selectedUnits.size!==0 && selectedUnits.has(entity.slot);
      const healed = this.healed.size!==0 ? this.healed.get(entity.slot) : undefined;
      const wantsRing = selected && ringN < MAX_RINGS;
      const wantsBar = barN < MAX_BARS && (selected || healed!==undefined || entity.hp<entity.hpMax);
      // Once the fixed instance budgets are full, later rows could not
      // write a sign anyway. Avoid camera/pose work without changing which
      // rows receive overlays or their ordering.
      if(!wantsRing && !wantsBar)continue;
      const pose = entityTile(entity);
      // Preserve the finite sign budget for units in the current lens.
      if(this.era && !this.era.nearby(pose.x,pose.z,4))continue;
      const unitId = catalog?.unitIdByTypeIndex[entity.typeIndex] ?? catalog?.units[entity.typeIndex]?.id ?? "";
      const spread = age1IdleSpread(unitId, entity.slot, entity.orderType ?? 0, entity.animBits ?? 0);
      if (wantsRing) {
        this.dummy.position.set(pose.x + spread.dx, 0.04, pose.z + spread.dz);
        this.dummy.rotation.set(0, 0, 0);
        const span=unitId==="spiked_ram_cart"?1.8:1;
        this.dummy.scale.set(span, 1, span);
        this.dummy.updateMatrix();
        this.rings.setMatrixAt(ringN, this.dummy.matrix);
        const rgb = teamColorRgb(entity.owner);
        this.color.setRGB(rgb.r, rgb.g, rgb.b);
        this.rings.setColorAt(ringN, this.color);
        ringN += 1;
      }
      if (wantsBar) {
        if(healed!==undefined)this.healBars.set(barN,Math.max(0,snapshot.tick-healed));
        const height = unitId === "spiked_ram_cart" ? 1.5 : isAge1RenderedUnit(unitId) ? 1.96 : this.era?.units[entity.typeIndex]?.top ?? 1.15;
        this.writeBar(barN, pose.x + spread.dx, height, pose.z + spread.dz, entity.hp, entity.hpMax);
        barN += 1;
      }
    }

    let scaffoldN = 0;
    for (const building of snapshot.buildings) {
      const selected = selectedBuildings.size!==0 && selectedBuildings.has(building.slot);
      const wantsRing = selected && ringN < MAX_RINGS;
      const wantsBar = barN < MAX_BARS && (selected || building.hp<building.hpMax);
      const wantsScaffold = scaffoldN + 4 <= MAX_SCAFFOLD && isConstructing(building);
      if(!wantsRing && !wantsBar && !wantsScaffold)continue;
      const id = catalog?.buildingIdByTypeIndex[building.typeIndex] ?? catalog?.buildings[building.typeIndex]?.id;
      const def = catalog?.buildings[building.typeIndex];
      const fw = def?.footprintW ?? 2;
      const fh = def?.footprintH ?? 2;
      const pose = buildingCenter(building, fw, fh);
      if(this.era && !this.era.nearby(pose.x,pose.z,7))continue;
      if (wantsRing) {
        this.dummy.position.set(pose.x, 0.05, pose.z);
        this.dummy.scale.set(Math.max(fw, fh) * 0.85, 1, Math.max(fw, fh) * 0.85);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.rings.setMatrixAt(ringN, this.dummy.matrix);
        const rgb = teamColorRgb(building.owner);
        this.color.setRGB(rgb.r, rgb.g, rgb.b);
        this.rings.setColorAt(ringN, this.color);
        ringN += 1;
      }
      if (wantsBar) {
        // Keep the meter just clear of the roof as the structure rises.
        const height=id==="home_base"?4.4:id==="farm_plot"?.9:Math.min(3.55,1.05+Math.max(fw,fh)*.5);
        // A newly visible refit may precede the kit's first paint.
        // Fall back to the original roof, never a later generation.
        const roof=id && !isConstructing(building)
          ? this.roofs.get(buildingStyle(id,building.ownerAge).key) ?? this.roofs.get(id)
          : undefined;
        this.writeBar(barN,pose.x,roof??(.46+height*Math.min(1,building.buildProgress/SCALE)),pose.z,building.hp,building.hpMax);
        barN += 1;
      }
      if (wantsScaffold) {
        const posts = [
          [building.tileX + 0.15, building.tileY + 0.15],
          [building.tileX + fw - 0.15, building.tileY + 0.15],
          [building.tileX + 0.15, building.tileY + fh - 0.15],
          [building.tileX + fw - 0.15, building.tileY + fh - 0.15],
        ] as const;
        const rise = 0.35 + 0.65 * Math.min(1, building.buildProgress / SCALE);
        for (const post of posts) {
          this.dummy.position.set(post[0], rise * 0.55, post[1]);
          this.dummy.scale.set(1, rise, 1);
          this.dummy.rotation.set(0, 0, 0);
          this.dummy.updateMatrix();
          this.scaffold.setMatrixAt(scaffoldN, this.dummy.matrix);
          scaffoldN += 1;
        }
      }
    }

    this.rings.count = ringN;
    this.rings.visible = ringN > 0;

    this.bars.count = barN;
    this.barFill.count = barN;
    this.bars.visible = barN > 0;
    this.barFill.visible = barN > 0;

    this.scaffold.count = scaffoldN;
    this.scaffold.visible = scaffoldN > 0;
    for(const mesh of [this.rings,this.barFill,this.scaffold]){
      if(!mesh.count)continue;
      // faceBars updates the two bar matrices after camera alignment.
      for(const attr of [mesh===this.barFill?null:mesh.instanceMatrix,mesh.instanceColor]){
        if(!attr)continue;
        attr.clearUpdateRanges();
        attr.addUpdateRange(0,mesh.count*attr.itemSize);
        attr.needsUpdate=true;
      }
    }
  }

  private writeBar(index: number, x: number, y: number, z: number, hp: number, hpMax: number): void {
    const ratio = hpMax <= 0 ? 0 : Math.max(0, Math.min(1, hp / hpMax));
    const offset=index*16+12;
    const centers=this.bars.instanceMatrix.array;
    centers[offset]=x;
    centers[offset+1]=y;
    centers[offset+2]=z;
    this.barFillRatio[index]=Math.max(.04,ratio);
    if (ratio > 0.55) this.color.setRGB(0.35, 0.78, 0.32);
    else if (ratio > 0.28) this.color.setRGB(0.9, 0.72, 0.22);
    else this.color.setRGB(0.82, 0.22, 0.18);
    this.barFill.setColorAt(index, this.color);
  }

  private faceBars(camera: THREE.Camera): void {
    // Centers, heal age and fill ratios are rebuilt together. With an
    // unchanged exact camera basis, preserve pending GPU writes and the
    // existing matrices rather than resubmitting every visible sign.
    if(!this.barFaceDirty&&this.lastBarFacing.equals(camera.quaternion))return;
    this.lastBarFacing.copy(camera.quaternion);this.barFaceDirty=false;
    this.heals.count=0;
    // Every sign has the same camera basis. Build its rotation once, then
    // offset the fill in local right / forward and the recovery cross in up.
    // Avoid decomposing and recomposing hundreds of matrices during a drag.
    const basis=this.barOrientation.makeRotationFromQuaternion(camera.quaternion);
    const right=basis.elements;
    const centers=this.bars.instanceMatrix.array;
    const mark=this.dummy.matrix;
    for (let i = 0; i < this.bars.count; i++) {
      const offset=i*16+12;
      const x=centers[offset]!,y=centers[offset+1]!,z=centers[offset+2]!;
      this.bars.setMatrixAt(i,basis.setPosition(x,y,z));
      const age=this.healBars.get(i);
      if(age!==undefined && this.heals.count<32) {
        mark.copy(basis).setPosition(
          x+.59*right[0]+age*.009*right[4],
          y+.59*right[1]+age*.009*right[5],
          z+.59*right[2]+age*.009*right[6]);
        mark.scale(this.dummy.scale.setScalar(.28-.005*age));
        this.heals.setMatrixAt(this.heals.count++,mark);
      }
      const ratio=this.barFillRatio[i]!;
      const shift=-.43*(1-ratio);
      mark.copy(basis).setPosition(
        x+shift*right[0]+.012*right[8],
        y+shift*right[1]+.012*right[9],
        z+shift*right[2]+.012*right[10]);
      mark.scale(this.dummy.scale.set(ratio,1,1));
      this.barFill.setMatrixAt(i,mark);
    }
    this.heals.visible=this.heals.count>0;
    for (const mesh of [this.bars, this.barFill, this.heals]) {
      if (!mesh.count) continue;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  timberImpact(x:number,z:number):void {
    this.particles.spawn("dust",x,.075,z,this.lowQuality?3:9,.95);
    this.particles.spawn("splinter",x,.36,z,this.lowQuality?2:6,.65);
  }

  primalFittedPending(actor:SnapshotEntity,tick:number):boolean{return this.primalSignatures?.pendingFitted(actor,tick)??false;}
  primalFittedSource(actor:SnapshotEntity,tick:number,x:number,y:number,z:number):boolean{return this.primalSignatures?.emitFitted(actor,tick,x,y,z)??false;}
  finishPrimalFitted(tick:number):void{this.primalSignatures?.finishFitted(tick);}
  primalResourceTransfer(resource:number,x:number,y:number,z:number,phase?:PeacefulPhase):void{
    this.primalSignatures?.resourceTransfer(resource,x,y,z);
    if(phase&&this.era?.nearby(x,z)&&this.era.reserve(this.lowQuality?4:8))
      paintPeacefulContact(this.particles,this.lowQuality,"civilian",{resource,phase},x,y,z,0,1,(this.prev?.tick??0)+Math.floor(x*47+z*13));
  }

  workImpact(clip: Age1Clip, x: number, z: number): void {
    if (clip === Age1Clip.Water) {
      this.particles.spawn("droplet", x, .15, z, this.lowQuality ? 3 : 7, .23);
      return;
    }
    if (clip === Age1Clip.Hunt) this.particles.spawn("chaff", x, .42, z, this.lowQuality ? 1 : 3, .19);
    else if (clip !== Age1Clip.Mine && clip !== Age1Clip.Chop && clip !== Age1Clip.Build) return;
    if (clip === Age1Clip.Chop) this.particles.spawn("splinter",x,.59,z,this.lowQuality?1:3,.12);
    if (clip === Age1Clip.Mine) this.particles.spawn("spark", x, .38, z, this.lowQuality ? 1 : 3, .11);
    this.particles.spawn("dust", x, .11, z, this.lowQuality ? 1 : 2, .14);
  }

  private spawnShot(fromX: number, fromZ: number, toX: number, toZ: number, stone: boolean, releaseSlot?: number, flight?:import("../types").SlingRelease,primalReceipt?:PrimalSlingIdentity): void {
    const slot = this.shotPool.find((shot) => !shot.alive) ?? this.shotPool[0];
    if (slot === undefined) return;
    slot.alive = true;
    slot.t = 0;
    const distance = Math.hypot(toX - fromX, toZ - fromZ);
    slot.sling = releaseSlot !== undefined;
    slot.flight=flight;
    slot.primalReceipt=primalReceipt;
    slot.duration = flight ? (flight.due-flight.tick)/20 : slot.sling ? .075 + .027 * distance : .38 + .04 * distance;
    slot.releaseSlot = releaseSlot;
    slot.fromX = fromX;
    slot.fromZ = fromZ;
    slot.toX = toX;
    slot.toZ = toZ;
    slot.stone = stone;
  }

  private stepShots(dt: number): void {
    let n = 0;
    for (const shot of this.shotPool) {
      if (!shot.alive) continue;
      // The visible pose may be interpolated behind the worker tick. Launch
      // from that pose exactly once, including on slow displays.
      if (shot.releaseSlot !== undefined) {
        const from = this.prev?.entities.find(e => e.slot === shot.releaseSlot);
        if (from && from.typeIndex === this.slingerIndex) {
          const shift = age1IdleSpread("rock_slinger", from.slot, from.orderType ?? 0, from.animBits ?? 0);
          const origin = slingOrigin(from.posX / SCALE + shift.dx, from.posY / SCALE + shift.dz, from.facing / SCALE);
          shot.fromX = origin.x;
          shot.fromZ = origin.z;
        }
        shot.releaseSlot = undefined;
      } else shot.t += dt / shot.duration;
      const flight=shot.flight;
      if (flight && this.prev) {
        const ticks=flight.due-flight.tick;
        const age=this.prev.tick-flight.tick;
        // Interpolate up to the next tick. Pause, fast game speed and late
        // frames all converge on the authoritative impact, never before it.
        shot.t=Math.max(age/ticks,Math.min(shot.t,(age+.999)/ticks));
        const victim=!flight.building && this.prev.entities.find(e=>e.slot===flight.target);
        if(victim) {
          const id = this.catalog?.unitIdByTypeIndex[victim.typeIndex] ?? "";
          const shift = age1IdleSpread(id, victim.slot, victim.orderType ?? 0, victim.animBits ?? 0);
          const dx = victim.posX / SCALE - shot.fromX, dz = victim.posY / SCALE - shot.fromZ;
          // Aim at the tunic or shield where the confirmed burst appears.
          const fraction = Math.min(.8, contactRadius(id === "spiked_ram_cart") / (Math.hypot(dx, dz) || 1));
          shot.toX = victim.posX / SCALE + shift.dx - dx * fraction;
          shot.toZ = victim.posY / SCALE + shift.dz - dz * fraction;
        }
      }
      if (shot.t >= 1) {
        shot.alive = false;
        // Unannotated recordings inferred this cast from an earlier HP loss.
        if (!flight && shot.sling) this.contacts.strike(shot.toX, shot.toZ, shot.toX - shot.fromX,
          shot.toZ - shot.fromZ, this.prev?.tick ?? 0, false, true, false);
        else if (!flight) this.particles.spawn("dust", shot.toX, 0.2, shot.toZ, 3, 0.25);
        continue;
      }
      const pose = shot.sling ? slingPose(shot.t, shot.fromX, shot.fromZ, shot.toX, shot.toZ, .88)
        : projectileArc(shot.t, shot.fromX, shot.fromZ, shot.toX, shot.toZ, shot.stone ? 1.4 : .9);
      if (shot.sling && shot.t > 0) {
        const tail = slingPose(shot.t - .12, shot.fromX, shot.fromZ, shot.toX, shot.toZ, .88);
        // The same existing visible stone exposure, with a different authored
        // tint only for the actual native release. No additional stone or trail.
        this.particles.trace(pose, tail, !!flight);
      }
      this.dummy.position.set(pose.x, pose.y, pose.z);
      if (shot.sling) this.dummy.scale.set(.75, .65, .69);
      else this.dummy.scale.setScalar(shot.stone ? 0.7 : 1.1);
      this.dummy.rotation.set(shot.t * 6, shot.t * 4, 0);
      this.dummy.updateMatrix();
      this.shots.setMatrixAt(n, this.dummy.matrix);
      this.dummy.position.set(pose.x + pose.y * .18, .04, pose.z - pose.y * .12);
      this.dummy.rotation.set(0,0,0);
      const width = .20 + pose.y * .07;
      this.dummy.scale.set(width,1,width);
      this.dummy.updateMatrix();
      this.stoneShadows.setMatrixAt(n,this.dummy.matrix);
      n += 1;
    }
    for (const mesh of [this.shots, this.stoneShadows]) {
      mesh.count = n;
      mesh.visible = n > 0;
      if (n) {
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, n * 16);
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  private spawnGhost(x: number, z: number, owner: number): void {
    const slot = this.ghostPool.find((ghost) => !ghost.alive) ?? this.ghostPool[0];
    if (slot === undefined) return;
    const rgb = teamColorRgb(owner);
    slot.alive = true;
    slot.x = x;
    slot.z = z;
    slot.life = 0.7;
    slot.r = rgb.r;
    slot.g = rgb.g;
    slot.b = rgb.b;
  }

  private stepGhosts(dt: number): void {
    let n = 0;
    for (const ghost of this.ghostPool) {
      if (!ghost.alive) continue;
      ghost.life -= dt;
      if (ghost.life <= 0) {
        ghost.alive = false;
        continue;
      }
      const fade = ghost.life / 0.7;
      this.dummy.position.set(ghost.x, 0.35 * fade, ghost.z);
      this.dummy.scale.set(1, fade, 1);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.ghosts.setMatrixAt(n, this.dummy.matrix);
      this.color.setRGB(ghost.r * fade, ghost.g * fade, ghost.b * fade);
      this.ghosts.setColorAt(n, this.color);
      n += 1;
    }
    this.ghosts.count = n;
    this.ghosts.visible = n > 0;
    this.ghosts.instanceMatrix.needsUpdate = true;
    if (this.ghosts.instanceColor !== null) this.ghosts.instanceColor.needsUpdate = true;
  }

  private stepMarkers(dt: number): void {
    for (const marker of this.pendingMarkers) {
      this.liveMarkers.push({ ...marker, life: 0.85 });
    }
    this.pendingMarkers = [];
    this.liveMarkers = this.liveMarkers.filter((marker) => {
      marker.life -= dt;
      return marker.life > 0;
    });
    let n = 0;
    for (const marker of this.liveMarkers) {
      if (n >= MAX_MARKERS) break;
      const pulse = 0.8 + (1 - marker.life / 0.85) * 0.7;
      this.dummy.position.set(marker.x, 0.06, marker.z);
      this.dummy.scale.set(pulse, 1, pulse);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.markers.setMatrixAt(n, this.dummy.matrix);
      if (marker.kind === "attack") this.color.setRGB(0.9, 0.25, 0.18);
      else this.color.setRGB(0.35, 0.85, 0.4);
      this.markers.setColorAt(n, this.color);
      n += 1;
    }
    this.markers.count = n;
    this.markers.visible = n > 0;
    this.markers.instanceMatrix.needsUpdate = true;
    if (this.markers.instanceColor !== null) this.markers.instanceColor.needsUpdate = true;
  }
}
