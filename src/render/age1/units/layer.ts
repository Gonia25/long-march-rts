import {sampleSourceGrip} from "./sourceGrip";
import {corpseVisible,deathSignature} from "../../deathSignatures";
/**
 * Age 1 instanced VAT unit layer: sim-driven clips, team rings, carry props,
 * corpse fade, wildlife, and far-zoom impostors.
 */

import { ClubmanMotion, fallDuration, travelClip, usesStrikeTiming } from "./clubmanMotion";
import {primalRamCompression,observedPrimalTransferReceipt,observedPrimalResourceTransfer} from "./primalSignatures";
import type {PeacefulPhase} from "../../vfx/peacefulContactArt";
import { Workwear, enableWorkwear } from "./workwear";
import { LOADS, LoadMesh, type Load } from "./loads";
import { PoseBlend, HearthTriage, WorkSites, isWork, settleWeight, workDirection } from "./poseBlend";
import type { HearthFireLayer } from "../hearthFire";
import { EMBLEM_IDS } from "../emblems";
import { displayAtlas, unitTextureBytes as footprint } from "./atlasBudget";
import { scoopAngle, WATER_FILLED } from "./grip";
import { Herds, Pasture, wildlifeBlend, wildlifePhase, type WildlifeActor } from "./wildlife";
import { courtSculpt, drapeKey, installCourt, packDrape, type CourtCuts, type Drape } from "./court";
import { GroundContacts } from "./contact";
import { ShelteredUnits } from "./shelter";
import * as THREE from "three";
import { EntityFlag } from "../../../sim/worldState";
import { usesBillboardImpostors } from "../../lod";
import { writeInstanceTeamColors } from "../../shaders";
import { entityWorldPosition } from "../../snapshot";
import { isPoseDiscontinuity } from "../../poseContinuity";
import type { ArchitectureSetId, GraphicsQualityPreset, LodConfig, LodTier, RenderCatalog, RenderSnapshot, SnapshotEntity } from "../../types";
import { bakeVat, poseStart, type BakedVat } from "./bake";
import { AGE1_FRAMES_PER_CLIP, Age1Clip, clipInfo, clipRowStart } from "./clips";
import { createAge1ImpostorMaterial, createAge1VatMaterial, posedShadow } from "./material";
import { age1GltfVisualIds, loadAge1GltfKit } from "./gltfKits";
import { buildAge1UnitKit, isAge1RenderedUnit, type Age1MeshKit } from "./meshes";
import { ORDER_POPULATE, selectAge1Clip } from "./selectAnim";
import { ANIM_BIT_HIT, ANIM_BIT_HUNT } from "./animState";
import { age1IdleSpread, prepareAge1Spread, resetAge1Spread } from "./spread";

import { INITIAL_INSTANCES, MAX_INSTANCES, instanceAnim, instanceData, instanceGeometry, reserveInstance } from "./instanceBuffers";

type UnitDetail="close"|"combat"|"strategic";

/** Keep the full vertex budget for small squads. Count visible figures only,
 * and leave a band between entering and leaving a tier so panning across an
 * army does not repeatedly change its appearance. */
export function unitDetail(current: UnitDetail, count:number, quality:GraphicsQualityPreset):UnitDetail {
  const scale=quality==="high"?2.7:quality==="low"?.82:1;
  if(count>112*scale || (current==="strategic" && count>96*scale)) return "strategic";
  if(count>52*scale || (current!=="close" && count>43*scale)) return "combat";
  return "close";
}
/** Beyond a normal skirmish, leave about half of the 180k mobile triangle
 * budget for scenery. Hysteresis prevents popping when a patrol comes into
 * view. The extra tiers cost only index data and keep the full animations. */
export function formationTier(previous: number, count: number, quality: GraphicsQualityPreset): number {
  const scale = quality === "high" ? 2.7 : quality === "low" ? .82 : 1;
  const n = count / scale;
  if (n > (previous >= 3 ? 650 : 730)) return 3;
  if (n > (previous >= 2 ? 342 : 390)) return 2;
  if (n > (previous >= 1 ? 171 : 194)) return 1;
  return 0;
}

// Fabric pigments. Team bands and individual complexion remain independent.
const dyes: Record<ArchitectureSetId, number> = {
  "Hearth-Timber": 0, "Ashlar-Imperial": 1, "Steppe-Nomad": 2,
  "Maritime-Brass": 3, "Obsidian-Industrial": 4, "Luminous-Cyber": 5,
};

// A stable seed follows a unit through group reordering and into its final
// pose. Both sexes use the same distribution, independent of civilization.
function variation(id: string, slot: number): number {
  return id === "hero_a1" || id === "spiked_ram_cart" ? .5 : (Math.imul(slot + 1, 0x9e3779b9) >>> 0) / 4294967296;
}

function applyBuild(scale: THREE.Vector3, size: number, seed: number): void {
  const height = 1 + .064 * (seed - .5);
  const width = 1 + .105 * (((seed * 7) % 1) - .5);
  scale.set(size * width, size * height, size * width);
}

const CORPSE_FADE_SEC = 2.35;

function releaseBatch(batch: VatBatch): void {
  for (const mesh of [batch.opaque, batch.stealth, batch.impostorOpaque, batch.impostorStealth]) {
    mesh.removeFromParent();
    mesh.geometry.dispose();
    mesh.dispose();
  }
  for (const geo of new Set([batch.kit.close, batch.kit.combat, batch.kit.strategic, ...batch.kit.formations ?? []])) geo.dispose();
  batch.opaque.customDepthMaterial?.dispose();
  batch.vat.texture.dispose();
  batch.vat.normalTexture.dispose();
  batch.vat.hearth?.atlas.dispose();
  batch.vat.hearth?.court?.dispose();
  batch.vatMaterial.dispose();
  batch.vatStealth.dispose();
  if (batch.impostorMaterial !== batch.vatMaterial) batch.impostorMaterial.dispose();
  if (batch.impostorStealthMat !== batch.vatStealth) batch.impostorStealthMat.dispose();
}

interface LivePose {
  trailing?: Drape;
  entity: SnapshotEntity;
  seen: number;
  nativeTick: number;
  nativeEntity: SnapshotEntity;
  resourceCue?:{resource:number;phase?:PeacefulPhase};
  movingHint: boolean;
  gameMeat: boolean;
  workwear: number;
  spread: { dx: number; dz: number };
  rawX: number;
  rawZ: number;
  x: number;
  z: number;
  unitId: string;
  visualId: string;
  owner: number;
  facing: number;
}

interface Corpse {
  trailing: Drape | undefined;
  workwear: number;
  slot: number;
  visualId: string;
  owner: number;
  x: number;
  z: number;
  facing: number;
  age: number;
  fromRow: number;
  turn: number;
  duration: number;
  signature?:boolean;
}

interface VatBatch {
  sculpt?: { opaque:CourtCuts; stealth:CourtCuts };
  visualId: string;
  opaqueOwners: number[];
  stealthOwners: number[];
  kit: Age1MeshKit;
  vat: BakedVat;
  opaque: THREE.InstancedMesh;
  stealth: THREE.InstancedMesh;
  impostorOpaque: THREE.InstancedMesh;
  impostorStealth: THREE.InstancedMesh;
  vatMaterial: THREE.ShaderMaterial;
  vatStealth: THREE.ShaderMaterial;
  impostorMaterial: THREE.ShaderMaterial;
  impostorStealthMat: THREE.ShaderMaterial;
}

function visualIdFor(unitId: string, slot: number): string {
  if (unitId === "civilian" && (slot & 1) === 1) return "civilian_f";
  return unitId;
}

function makeInstanced(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
): THREE.InstancedMesh {
  const geo = instanceGeometry(geometry);
  geo.setAttribute("instanceTeamColor", instanceData(3));
  geo.setAttribute("instanceAnim", instanceData(4));
  const mesh = new THREE.InstancedMesh(geo, material, INITIAL_INSTANCES);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.visible = false;
  return mesh;
}

export class Age1UnitLayer {
  private readonly scene: THREE.Scene;
  private readonly dummy = new THREE.Object3D();
  private readonly batches = new Map<string, VatBatch>();
  private readonly carry = new Map<Load, LoadMesh>();
  private readonly live = new Map<number, LivePose>();
  private readonly corpses: Corpse[] = [];
  private regions: number[] = [];
  private readonly civilizations: (string | undefined)[] = [];
  private readonly stitching: number[] = [];
  private readonly triage = new HearthTriage();
  private readonly workSites = new WorkSites();
  private readonly workwear = new Workwear();

  setCivilization(owner: number, id: string | undefined): void {
    if (this.civilizations[owner] === id) return;
    this.civilizations[owner] = id;
    // Pack the embroidery index after the dye family in the existing
    // instance attribute. Sixteen values fit exactly in half of a unit.
    this.stitching[owner] = (1 + EMBLEM_IDS.indexOf(id ?? "")) / 32;
  }

  private costume(owner: number): number {
    return (this.regions[owner] ?? 0) + (this.stitching[owner] ?? 0);
  }

  setArchitecture(sets: readonly ArchitectureSetId[]): void {
    this.regions = sets.map(set => dyes[set]);
  }
  private readonly drawn: LivePose[] = [];
  private serial = 0;
  readonly pasture = new Pasture();
  readonly shelter = new ShelteredUnits();
  private readonly herds = new Herds();
  private readonly animalTargets: WildlifeActor[] = [];
  private elapsed = 0;
  private lod: LodConfig | null = null;
  private zoomTiles = 36;
  private detail: UnitDetail="close";
  private fieldView = false;
  private pixelsPerTile = Infinity;
  private distantPaint: UnitDetail = "close";
  private formation = 0;
  private yawDeg = 45;
  private readonly contacts = new GroundContacts(MAX_INSTANCES);
  private signs=true;

  showSigns(on:boolean):void{
    this.signs=on;
    this.contacts.mesh.material.uniforms.uShowTeam!.value=on?1:0;
  }
  private readonly motion = new ClubmanMotion();
  private readonly blend = new PoseBlend();
  private readonly frustum = new THREE.Frustum();
  private readonly projection = new THREE.Matrix4();
  private readonly sphere = new THREE.Sphere(new THREE.Vector3(), 1.75);
  private culling = false;
  private disposed = false;
  private tickId = 0;
  private gltfReady = false;
  private royalDetail?: Promise<void>;
  onCourtReady: (()=>void) | undefined;
  private readonly sourcePoint=new THREE.Vector3();
  readonly loaded: Promise<void>;
  textureBytes = 0;

  constructor(
    scene: THREE.Scene,
    private readonly workImpact?: (clip: Age1Clip, x: number, z: number) => void,
    private readonly quality: GraphicsQualityPreset = "high",
    private readonly radiance?: HearthFireLayer["radiance"],
    private readonly resourceImpact?: (resource:number,x:number,y:number,z:number,phase?:PeacefulPhase)=>void,
    private readonly sourceImpact?:{pending:(actor:SnapshotEntity,tick:number)=>boolean;emit:(actor:SnapshotEntity,tick:number,x:number,y:number,z:number)=>boolean},
  ) {
    this.scene = scene;
    this.contacts.mesh.material.uniforms.uFoot!.value = quality === "low" ? 0 : .036;
    scene.add(this.contacts.mesh);
    // Sheep are sculpted here. For everyone else defer the temporary rig
    // until the first time we draw them ahead of a download or after an error.
    this.batchFor("sheep");
    for (const kind of [...LOADS, "emptyPail", "meat"] as const) {
      const mesh = new LoadMesh(kind);
      this.carry.set(kind, mesh);
      scene.add(mesh);
    }
    this.loaded=this.startGltfLoad();
  }

  private async startGltfLoad(): Promise<void> {
    if (typeof window === "undefined") return;
    // Keep at most two character downloads in flight. Opening workers get
    // priority. A slow asset cannot stall the entire remainder of the cast.
    const opening=["civilian","civilian_f","deer"];
    const queue=age1GltfVisualIds().sort((a,b)=>
      (opening.includes(a)?opening.indexOf(a):3)-(opening.includes(b)?opening.indexOf(b):3));
    const loadNext=async()=>{
      while(queue.length) {
        const id=queue.shift()!;
        if (this.disposed) return;
        try {
          const loaded = await loadAge1GltfKit(id);
          if (loaded === undefined) continue;
          if (this.disposed) {
            loaded.vat.texture.dispose();
            loaded.vat.normalTexture.dispose();
            loaded.vat.hearth?.atlas.dispose();
            loaded.vat.hearth?.court?.dispose();
            loaded.kit.close.dispose();
            if(loaded.kit.combat!==loaded.kit.close) loaded.kit.combat.dispose();
            loaded.kit.strategic.dispose();
            for (const g of loaded.kit.formations ?? []) g.dispose();
            return;
          }
          displayAtlas(loaded.vat,this.quality,!!loaded.kit.field);
          this.replaceBatch(id, loaded.kit, loaded.vat);
        } catch (error) {
          console.warn(`Age 1 glTF kit ${id} failed; using procedural fallback`, error);
        }
      }
    };
    await Promise.all([loadNext(),loadNext()]);
    this.gltfReady = true;
  }

  private replaceBatch(visualId: string, kit: Age1MeshKit, vat: BakedVat): void {
    const prev = this.batches.get(visualId);
    if (prev !== undefined) {
      this.textureBytes -= footprint(prev.vat);
      releaseBatch(prev);
    }
    this.batches.set(visualId, this.createBatchFrom(visualId, kit, vat));
  }

  private inView(x: number, z: number): boolean {
    if (!this.culling) return true;
    this.sphere.center.set(x, .8, z);
    return this.frustum.intersectsSphere(this.sphere);
  }

  setView(zoomTiles: number, yawDeg: number, lod: LodConfig, camera?: THREE.Camera, pixels?: number): void {
    this.pixelsPerTile = pixels ? pixels / zoomTiles : Infinity;
    this.shelter.begin(camera);
    this.culling = !!camera;
    if (camera) this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.zoomTiles = zoomTiles;
    this.yawDeg = yawDeg;
    this.lod = lod;
  }

  tick(dtSec: number): void {
    this.elapsed += Math.max(0, dtSec);
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const corpse = this.corpses[i];
      if (corpse === undefined) continue;
      corpse.age += dtSec;
      if (corpse.age >= CORPSE_FADE_SEC) this.corpses.splice(i, 1);
    }
  }

  /** A replay seek can jump forward, backward or to an earlier presentation
   * of the same tick. Keep the camera, styles and loaded meshes in place. */
  resetPlayback(): void {
    this.deathFog=undefined;this.deathFogWidth=0;
    this.elapsed = this.tickId = this.serial = 0;
    this.detail = "close";
    this.fieldView = false;
    this.distantPaint = "close";
    this.formation = 0;
    this.live.clear();
    this.drawn.length = this.corpses.length = this.animalTargets.length = 0;
    this.motion.clear();
    this.blend.clear();
    this.triage.clear();
    this.workSites.begin();
    this.herds.clear();
    resetAge1Spread();
    this.shelter.clearDraws();
    this.contacts.mesh.count = 0;
    for (const batch of this.batches.values()) this.resetBatch(batch);
    for (const mesh of this.carry.values()) {
      mesh.count = 0;
      mesh.visible = false;
    }
  }

  private deathFog:Uint8Array|undefined;
  private deathFogWidth=0;
  observeDeathVisibility(fog:Uint8Array|undefined,width:number):void {
    this.deathFog=fog;this.deathFogWidth=width;
    for(let i=this.corpses.length-1;i>=0;i--){const body=this.corpses[i]!;if(body.signature&&!corpseVisible(fog,width,body.x,body.z))this.corpses.splice(i,1);}
  }
  applySnapshot(snapshot: RenderSnapshot, catalog: RenderCatalog,
    actors:readonly SnapshotEntity[]=snapshot.entities): void {
    if (snapshot.tick < this.tickId) this.resetPlayback();
    this.contacts.mesh.count = 0;
    this.tickId = snapshot.tick;
    prepareAge1Spread(actors, catalog);
    this.triage.prepare(snapshot,catalog,this.civilizations,actors);
    this.workSites.begin(snapshot.resources);
    this.workwear.read(snapshot.buildings);
    // Refresh render positions once. Keep the off-camera entries to
    // distinguish movement and disappearances from a camera pan.
    const serial = ++this.serial;
    this.drawn.length = 0;
    let nativeCursor=0;
    for (const entity of actors) {
      const unitId = catalog.unitIdByTypeIndex[entity.typeIndex] ?? catalog.units[entity.typeIndex]?.id;
      if (unitId === undefined || !isAge1RenderedUnit(unitId)) continue;
      const { slot, owner } = entity;
      const p = entityWorldPosition(entity);
      const spread = age1IdleSpread(unitId, slot, entity.orderType ?? 0, entity.animBits ?? 0);
      let pose = this.live.get(slot);
      // A repeated render may lag behind the current packet. Compare only
      // original visible native positions on a new packet, not blend offsets.
      const nativeRows=snapshot.nativeEntities;
      let native=pose?.nativeEntity??entity, nativeFound=!nativeRows;
      if (!pose || pose.nativeTick!==snapshot.tick || pose.unitId!==unitId || pose.owner!==owner) {
        native=entity;
        if(nativeRows) {
          while(nativeCursor<nativeRows.length && nativeRows[nativeCursor]!.slot<slot)nativeCursor++;
          const row=nativeRows[nativeCursor]?.slot===slot?nativeRows[nativeCursor]:nativeRows.find(row=>row.slot===slot);
          nativeFound=!!row;native=row??entity;
        }
      }
      const differentBody=!pose || pose.unitId!==unitId || pose.owner!==owner;
      const discontinuity=!!pose && snapshot.tick>pose.nativeTick &&
        isPoseDiscontinuity(native.posX-pose.nativeEntity.posX,native.posY-pose.nativeEntity.posY,snapshot.tick-pose.nativeTick);
      if (!pose || differentBody || discontinuity) {
        this.blend.forget(slot);
        if(differentBody)this.motion.forget(slot);
        else this.motion.forgetDiscontinuity(slot);
        pose = { entity, owner, unitId, visualId: visualIdFor(unitId, slot), spread,
          seen: serial, nativeTick:snapshot.tick,nativeEntity:native,movingHint: false, gameMeat: false, workwear: 0, facing: p.facingRad, x: 0, z: 0, rawX: p.x, rawZ: p.z };
        this.live.set(slot, pose);
      }
      pose.seen = serial;
      if(snapshot.tick>pose.nativeTick){
        delete pose.resourceCue;
        if(unitId==="civilian"&&nativeFound){const cue=observedPrimalTransferReceipt(pose.nativeEntity,native,pose.nativeTick,snapshot.tick);if(cue)pose.resourceCue=cue;else {const resource=observedPrimalResourceTransfer(pose.nativeEntity,native,pose.nativeTick,snapshot.tick);if(resource!==undefined)pose.resourceCue={resource};}}
      }
      pose.nativeTick=snapshot.tick;pose.nativeEntity=native;
      if(unitId==="civilian") pose.workwear=this.workwear.forOwner(owner,entity);
      pose.entity = entity;
      pose.spread = spread;
      // The last cut can deplete the site and clear its assignment before
      // the return walk. Retain the kind of food until the load is delivered.
      pose.gameMeat = entity.carryResource === 0 && (((entity.animBits ?? 0) & ANIM_BIT_HUNT) !== 0 ||
        (pose.gameMeat && (entity.carryAmount ?? 0) > 0));
      pose.movingHint = (p.x - pose.rawX) ** 2 + (p.z - pose.rawZ) ** 2 > .0001;
      pose.rawX = p.x;
      pose.rawZ = p.z;
      pose.x = p.x + spread.dx;
      pose.z = p.z + spread.dz;
      pose.facing = p.facingRad;
      if (this.inView(pose.x, pose.z)) this.drawn.push(pose);
    }
    for (const [slot, pose] of this.live) {
      if (pose.seen === serial) continue;
      this.live.delete(slot);
      const lastPose = this.blend.get(slot);
      this.blend.forget(slot);
      this.motion.forget(slot);
      if (snapshot.confirmedDeaths && !snapshot.confirmedDeaths.has(slot)) continue;
      if (pose.entity.orderType === ORDER_POPULATE) continue;
      const cart = pose.visualId === "spiked_ram_cart";
      const fall = (Math.imul(slot + 1, 0x85ebca6b) >>> 0) / 4294967296;
      const signature=snapshot.confirmedDeaths?.has(slot)&&corpseVisible(this.deathFog,this.deathFogWidth,pose.x,pose.z)?deathSignature(pose.visualId):undefined;
      this.corpses.push({
        slot,
        visualId: pose.visualId,
        workwear: pose.workwear,
        owner: pose.owner,
        x: pose.x,
        z: pose.z,
        facing: lastPose?.facing ?? pose.facing,
        age: 0,
        fromRow: lastPose?.row ?? -1,
        trailing: pose.trailing,
        turn: signature?.turn ?? (cart ? 0 : 1.04 * (fall - .5)),
        duration: signature?.duration ?? fallDuration(slot, cart),
        signature:!!signature,
      });
    }
    let count = this.drawn.length;
    for (const body of this.corpses) if (this.inView(body.x, body.z)) count++;
    this.detail = unitDetail(this.detail, count, this.quality);
    // Choose the painted figure by its actual pixel footprint. The same
    // zoom may span a 4K monitor or a much smaller tablet drawing buffer.
    // This only changes triangle indices. Carry, impact, pose, contact and
    // camera logic keep the same original ranges. Hysteresis at each edge.
    const px = this.pixelsPerTile;
    this.fieldView = px < (this.fieldView ? 55 : 50)
      || (px < (this.fieldView ? 72 : 66) && count > (this.fieldView ? 42 : 55))
      || (!!this.lod && this.zoomTiles > this.lod.closeMaxTiles - (this.fieldView ? 6 : 4));
    this.distantPaint = px < (this.distantPaint === "strategic" ? 18 : 15) ? "strategic"
      : px < (this.distantPaint !== "close" ? 29 : 26) ? "combat" : "close";
    this.formation = formationTier(this.formation, count, this.quality);
    for (const batch of this.batches.values()) this.resetBatch(batch);
    for (const mesh of this.carry.values()) {
      mesh.count = 0;
      mesh.visible = false;
    }
    for (const pose of this.drawn) this.pushEntity(pose, catalog, snapshot);
    for (const corpse of this.corpses) this.pushCorpse(corpse);
    this.pasture.update(snapshot, catalog);
    this.spawnWildlife(snapshot);

    for (const site of snapshot.resources) {
      const id=catalog.resources[site.resourceIndex]?.id;
      if ((id==="gold" || id==="stone" || id==="copper") && this.inView(site.tileX+.5, site.tileY+.5)) {
        this.contacts.addOutcrop(site.tileX+.5, site.tileY+.5);
      }
    }
    this.contacts.flush();
    this.flushOwners();
    for(const batch of this.batches.values()){
      if(this.signs && batch.vat.hearth) {
        const far=this.distanceModel(batch);
        // Behind a roof, use the king's fully animated tactical outline.
        // Both close meshes retain those vertices at the same addresses.
        this.shelter.add(far?batch.impostorOpaque:batch.opaque,
          !far && batch.vat.hearth.court ? batch.kit.close.index : undefined);
      }
    }
    this.flushCarry();
  }

  *visibleActors(): IterableIterator<{x: number; z: number}> {
    yield* this.drawn;
  }

  instanceCount(): number {
    let n = 0;
    for (const batch of this.batches.values()) {
      n += batch.opaque.count + batch.stealth.count + batch.impostorOpaque.count + batch.impostorStealth.count;
    }
    for (const mesh of this.carry.values()) n += mesh.count;
    return n;
  }

  drawCalls(): number {
    let n = 0;
    const add = (mesh: THREE.InstancedMesh): void => {
      if (mesh.count > 0) n += 1;
    };
    for (const batch of this.batches.values()) {
      add(batch.opaque);
      add(batch.stealth);
      add(batch.impostorOpaque);
      add(batch.impostorStealth);
    }
    for (const mesh of this.carry.values()) add(mesh);
    return n + this.shelter.calls + (this.contacts.mesh.count ? 1 : 0);
  }

  triangles(_tier: LodTier): number {
    let n = 0;
    for (const batch of this.batches.values()) {
      for (const mesh of [batch.opaque, batch.stealth, batch.impostorOpaque, batch.impostorStealth]) {
        n += (mesh.geometry.index?.count ?? mesh.geometry.getAttribute("position").count) * mesh.count / 3;
      }
    }
    for (const mesh of this.carry.values()) {
      n += (mesh.geometry.index?.count ?? mesh.geometry.getAttribute("position").count) * mesh.count / 3;
    }
    return n + this.shelter.triangles + 2 * this.contacts.mesh.count;
  }

  dispose(): void {
    this.disposed = true;
    this.contacts.dispose();
    for (const batch of this.batches.values()) releaseBatch(batch);
    this.batches.clear();
    this.live.clear();
    this.drawn.length = this.corpses.length = 0;
    this.textureBytes = 0;
    for (const mesh of this.carry.values()) mesh.release();
    this.carry.clear();
  }

  private batchFor(visualId: string): VatBatch {
    const ready = this.batches.get(visualId);
    if (ready) return ready;
    const kit = buildAge1UnitKit(visualId);
    const vat = bakeVat(kit.close, kit.rig);
    const fallback = this.createBatchFrom(visualId, kit, vat);
    this.batches.set(visualId, fallback);
    return fallback;
  }

  private createBatchFrom(visualId: string, kit: Age1MeshKit, vat: BakedVat): VatBatch {
    this.textureBytes += footprint(vat);
    const layers = Math.ceil(vat.vertexCount / vat.width);
    const wildlife = kit.rig === "quadruped";
    const graded = this.quality !== "low";
    const vatMaterial = createAge1VatMaterial(vat.texture, vat.normalTexture, vat.width, vat.height, false, vat.hearth?.atlas, layers, wildlife, graded);
    const vatStealth = createAge1VatMaterial(vat.texture, vat.normalTexture, vat.width, vat.height, true, vat.hearth?.atlas, layers, wildlife, graded);
    if (this.quality === "high" && this.radiance && vat.hearth) {
      vatMaterial.defines.HEARTH_LIGHTS = this.radiance.uPits.value.length;
      Object.assign(vatMaterial.uniforms, this.radiance);
    }
    if (vat.hearth?.court) {
      const clock={value:0};
      for(const material of [vatMaterial,vatStealth]) {
        material.uniforms.uClothTime=clock;
        material.defines.SCORPION=1;
        material.uniforms.uCourt={value:vat.hearth.court};
      }
    }
    if (visualId === "spiked_ram_cart") {
      vatMaterial.defines.RAM = vatStealth.defines.RAM = 1;
    }
    if(visualId==="sheep"){
      vatMaterial.defines.FLEECE=vatStealth.defines.FLEECE=1;
    }
    const posedFar = !!vat.hearth || kit.animatedDistance;
    const impostorMaterial = posedFar ? vatMaterial : createAge1ImpostorMaterial(false, wildlife, graded);
    const impostorStealthMat = posedFar ? vatStealth : createAge1ImpostorMaterial(true, wildlife, graded);
    const opaque = makeInstanced(kit.close, vatMaterial);
    const stealth = makeInstanced(kit.close, vatStealth);
    const impostorOpaque = makeInstanced(kit.strategic, impostorMaterial);
    const impostorStealth = makeInstanced(kit.strategic, impostorStealthMat);
    opaque.name = "Age1/" + visualId + (vat.hearth ? "/authored" : "/legacy");
    if (vat.hearth || wildlife) {
      // Only a legacy unrigged billboard skips the far pose.
      const posed = posedFar ? [opaque, stealth, impostorOpaque, impostorStealth] : [opaque, stealth];
      for (const mesh of posed) {
        mesh.geometry.setAttribute("instancePoseMix", instanceData(vat.hearth ? 4 : 2));
      }
      // Reuse the existing sun map on High. Mobile and distant groups
      // retain the oriented analytic shadow in the contact batch.
      opaque.castShadow = this.quality === "high";
      if (opaque.castShadow) {
        opaque.customDepthMaterial = posedShadow(vatMaterial);
        // Distance kits collapse triangle lists, preserving vertex indices.
        // Borrow that outline only for depth, never for the colour pass.
        // Sheep use a separate topology and must keep their own indices.
        let full = opaque.geometry.index;
        // The first crowd outline has separate feet, weapon and articulated
        // hands. At shadow-map resolution it preserves the projected pose.
        const outline = (kit.field && kit.formations?.[0]?.index) || impostorOpaque.geometry.index;
        if (outline && (vat.hearth || kit.animatedDistance && visualId !== "sheep") &&
            kit.close.getAttribute("position").count === kit.strategic.getAttribute("position").count) {
          opaque.onBeforeShadow = () => {
            if(vat.hearth?.court)full=opaque.geometry.index;
            opaque.geometry.setIndex(outline);
          };
          opaque.onAfterShadow = () => { opaque.geometry.setIndex(full); };
          if (kit.field) {
            // A normal camera still gets the projected animated shadow.
            // The colour and depth lists address the same pose texture.
            impostorOpaque.customDepthMaterial = opaque.customDepthMaterial;
            let visible = kit.field;
            impostorOpaque.onBeforeShadow = () => {
              visible = impostorOpaque.geometry.index!;
              impostorOpaque.geometry.setIndex(outline);
            };
            impostorOpaque.onAfterShadow = () => { impostorOpaque.geometry.setIndex(visible); };
          }
        }
      }
      stealth.castShadow = false;
    }
    impostorOpaque.castShadow = false;
    impostorStealth.castShadow = false;
    impostorOpaque.name = opaque.name + "/distance";
    this.scene.add(opaque, stealth, impostorOpaque, impostorStealth);
    return {
      visualId,
      opaqueOwners: [], stealthOwners: [],
      kit,
      vat,
      opaque,
      stealth,
      impostorOpaque,
      impostorStealth,
      vatMaterial,
      vatStealth,
      impostorMaterial,
      impostorStealthMat,
    };
  }

  private resetBatch(batch: VatBatch): void {
    batch.opaqueOwners.length = batch.stealthOwners.length = 0;
    batch.opaque.count = 0;
    batch.stealth.count = 0;
    batch.impostorOpaque.count = 0;
    batch.impostorStealth.count = 0;
    batch.opaque.visible = false;
    batch.stealth.visible = false;
    batch.impostorOpaque.visible = false;
    batch.impostorStealth.visible = false;
  }

  private distanceModel(batch: VatBatch): boolean {
    return (this.fieldView && !!batch.kit.field) || this.impostors(batch);
  }

  private impostors(batch?:VatBatch): boolean {
    if ((batch?.vat.hearth || batch?.kit.animatedDistance) && this.detail !== "close") return true;
    // Authored Hearth field mesh retains real painted geometry until the
    // actor actually occupies the tiny strategic pixel footprint. Terrain
    // zoom tiers are not a reason to replace it with a distant proxy.
    if(batch?.vat.hearth && batch.kit.field)return this.distantPaint==="strategic";
    return this.lod !== null && usesBillboardImpostors(this.zoomTiles, this.lod);
  }

  private writeAnim(attr: THREE.InstancedBufferAttribute, index: number, clip: Age1Clip, opacity: number, phase: number): void {
    const info = clipInfo(clip);
    const cycle = info.loop ? (this.elapsed + phase) / info.durationSec : Math.min(1, phase);
    const frame = info.loop ? (cycle % 1) * (AGE1_FRAMES_PER_CLIP - 0.001) : cycle * (AGE1_FRAMES_PER_CLIP - 1);
    attr.setXYZW(index, clipRowStart(clip), frame, opacity, AGE1_FRAMES_PER_CLIP - 1);
  }

  private writePose(batch: VatBatch, attr: THREE.InstancedBufferAttribute, index: number,
    clip: Age1Clip, opacity: number, offset: number, normalized?: number, rowStart?: number): void {
    const range = batch.vat.hearth?.clips[clip];
    if (!range) {
      this.writeAnim(attr, index, clip, opacity, offset);
      return;
    }
    const info = clipInfo(clip);
    const phase = normalized ?? (info.loop ? ((this.elapsed + offset) / info.durationSec) % 1 : 0);
    attr.setXYZW(index, rowStart ?? range.start, THREE.MathUtils.clamp(phase, 0, 1) * (range.frames - 1), opacity, range.frames - 1);
  }

  private dressWorker(batch:VatBatch,owner:number,workwear:number):number {
    if(workwear && !batch.vatMaterial.defines.WORK_CREW && batch.kit.close.hasAttribute("workPanel")) {
      enableWorkwear(batch.vatMaterial);
      enableWorkwear(batch.vatStealth);
    }
    return this.costume(owner)+workwear;
  }

  /** A single draw and a single set of instance rows at all distances.
   * Only ask for the portrait sculpt when the hero actually enters a
   * near view. A failed optional transfer leaves the fitted model live. */
  private requestCourt(batch: VatBatch): void {
    this.royalDetail = courtSculpt(batch.kit.close).then(detail=>{
      if(!this.disposed && this.batches.get("hero_a1")===batch) {
        batch.sculpt={opaque:installCourt(batch.opaque,detail),stealth:installCourt(batch.stealth,detail)};
      }
      detail.dispose();
    }).catch(error=>console.warn("Scorpion II retains tactical mesh",error)).then(()=>{
      if(!this.disposed && batch.sculpt && (batch.opaque.count || batch.stealth.count))this.onCourtReady?.();
    });
  }

  private pushEntity(pose: LivePose, catalog: RenderCatalog, snapshot: RenderSnapshot): void {
    const { entity, unitId, visualId, movingHint, spread } = pose;
    const batch = this.batchFor(visualId);
    let clip = selectAge1Clip({
      unitId,
      orderType: entity.orderType ?? 0,
      carryResource: entity.carryResource ?? -1,
      carryAmount: entity.carryAmount ?? 0,
      animBits: (entity.animBits ?? 0) & (batch.vat.hearth ? ~ANIM_BIT_HIT : ~0),
      hp: entity.hp,
      movingHint,
    });
    const stealthed = (entity.flags & EntityFlag.Stealthed) !== 0;
    const seed = batch.vat.hearth ? variation(unitId, entity.slot) : .5;
    const scale = unitId === "spiked_ram_cart" ? 1.05 : batch.vat.hearth || this.gltfReady ? 1.22 : 1.20;
    applyBuild(this.dummy.scale, scale, seed);
    const combat = usesStrikeTiming(unitId) || (unitId === "civilian" && clip === Age1Clip.AttackMelee);
    const gait = combat ? travelClip(unitId) : clip;
    const stride = batch.vat.hearth?.clips[gait]?.stride;
    const cycleTiles = stride ? stride * this.dummy.scale.z : undefined;
    let normalized: number | undefined;
    if (combat) {
      const sample = this.motion.sample(entity, this.tickId, this.elapsed, unitId, spread, cycleTiles, pose.nativeEntity);
      clip = sample.clip;
      normalized = sample.phase;
    } else if (batch.vat.hearth) {
      normalized = this.motion.locomotion(entity, this.tickId, this.elapsed, clip, spread, cycleTiles, pose.nativeEntity);
    }
    let rowStart: number | undefined;
    let facing = pose.facing;
    let from = -1, weight = 0;
    let recoil = 0, bank = 0, twist = 0;
    if (batch.vat.hearth) {
      if (clip === Age1Clip.Idle) normalized = undefined;
      const last = this.blend.get(entity.slot);
      if (last?.at === this.elapsed) {
        facing = last.facing;
      } else if (isWork(clip)) {
        facing = workDirection(snapshot, catalog, entity, clip, this.workSites) ?? facing;
      } else if (unitId === "hearth_shaman" && clip === Age1Clip.Idle) {
        const direction = this.triage.direction(entity.slot);
        if (direction !== undefined) {
          facing = direction;
          clip = Age1Clip.Heal;
          normalized = undefined;
        }
      }
      if (clip === Age1Clip.Idle && (seed*3)%1 > .51) rowStart = batch.vat.hearth.alternateGuard;
      if (batch.vat.hearth.alternateStrike !== undefined && normalized !== undefined &&
          (clip === Age1Clip.AttackMelee || clip === Age1Clip.AttackThrow) &&
          this.motion.alternateStrike(entity.slot, clip, normalized)) {
        rowStart = batch.vat.hearth.alternateStrike;
      }
      const result = this.blend.sample(entity.slot, this.elapsed, clip, normalized, facing, batch.vat.hearth, rowStart);
      facing = result.facing;
      clip = result.clip;
      normalized = result.phase;
      // Raw and interpolated frames can share a presentation time.
      rowStart = result.rowStart;
      from = result.from;
      weight = result.weight;
      const flinch = this.motion.flinch(entity.slot, this.elapsed);
      if (flinch > 0 && clip !== Age1Clip.Death) {
        // Use the peak of the authored stagger while resting. Keep both
        // hands on a load and both feet in phase while moving. Never soften
        // the moment of a club strike or a sling release.
        if (clip === Age1Clip.Idle && weight < flinch) {
          const hit = batch.vat.hearth.clips[Age1Clip.Hit]!;
          from = hit.start + Math.round((hit.frames - 1) * .25);
          weight = flinch;
        } else if (clip === Age1Clip.AttackMelee || clip === Age1Clip.AttackThrow) {
          const contact = clip === Age1Clip.AttackMelee ? .5 : 9/16;
          recoil = .071 * flinch * THREE.MathUtils.smoothstep(Math.abs(normalized - contact), 0, .13);
        } else if (clip !== Age1Clip.Idle) recoil = .078 * flinch;
      }
      if (usesStrikeTiming(unitId) && clip !== Age1Clip.Death) {
        const cart = unitId === "spiked_ram_cart";
        // Keep the actual contact pose square to the target. Vary the
        // shoulder line through anticipation, follow-through and recoil.
        if (clip === Age1Clip.AttackMelee || clip === Age1Clip.AttackThrow) {
          const contact = clip === Age1Clip.AttackMelee ? .5 : 9 / 16;
          const arc = normalized < contact ? normalized / contact : (normalized - contact) / (1 - contact);
          const turn = Math.sin(arc * Math.PI) * (normalized < contact ? -1 : 1);
          twist = cart ? 0 : (.08 + .23 * (seed - .5)) * turn;
          bank = (seed - .5) * .135 * turn;
        } else if (weight === 0 && !flinch) {
          // An explicit approach can precede the first timer reset. Carry
          // the weapon high without dragging the feet out of the gait.
          const guard = this.motion.readiness(entity.slot) * THREE.MathUtils.smoothstep(this.elapsed - result.start, .115, .25);
          if (guard > .01) {
            const stance = unitId === "rock_slinger" ? Age1Clip.AttackThrow : Age1Clip.AttackMelee;
            const alt = batch.vat.hearth.alternateStrike;
            const ready = alt !== undefined && this.motion.alternateStrike(entity.slot, stance, 0)
              ? alt : batch.vat.hearth.clips[stance]!.start;
            from = ready + (unitId === "rock_slinger" ? 2 : cart ? 6 : 4);
            weight = -guard * (.85 + .25 * seed);
          }
        }
        const stagger = cart ? 0 : clip === Age1Clip.Idle ? flinch : recoil * 11;
        bank += (seed < .5 ? 1 : -1) * .105 * stagger;
        twist += (seed - .5) * .39 * stagger;
      }
      // Work tools touch on sample 9 of 16. Use the actual baked contact point,
      // including the pail at full reach, not a constant distance ahead.
      if (last && last.clip === clip && isWork(clip) && clip !== Age1Clip.Gather &&
          last.phase < 9 / 16 && normalized >= 9 / 16 && !stealthed && !this.impostors(batch)) {
        const { grip, clips } = batch.vat.hearth;
        const range = clips[clip]!;
        const tip = grip?.contact(clip, range.start + (range.frames - 1) * 9 / 16);
        const forward = tip ? tip.z * this.dummy.scale.z : .815, left = tip ? tip.x * this.dummy.scale.x : -.25;
        const c = Math.cos(facing), s = Math.sin(facing);
        this.workImpact?.(clip, pose.x + forward*c + left*s, pose.z + forward*s - left*c);
      }
    }
    let variationKey=seed;
    if(batch.vat.hearth?.court) {
      // Preserve build variation in the model matrix. Its unused shader
      // channel carries the inertia of the mantle and hanging ornaments.
      const trim=pose.trailing??={time:this.elapsed,direction:facing,turn:0,lift:0};
      variationKey=drapeKey(trim,this.elapsed,facing,clip===Age1Clip.Walk || clip===Age1Clip.Run);
    }
    if(unitId==="spiked_ram_cart"&&clip===Age1Clip.AttackMelee&&normalized!==undefined)this.dummy.scale.y*=primalRamCompression(normalized);
    // The fitted shoes use the same grounded pose sampler as the court
    // model. The chassis alone needs clearance for its moving suspension.
    this.dummy.position.set(pose.x, batch.vat.hearth ? (unitId === "spiked_ram_cart" ? .065 : .005) : 0, pose.z);
    const impostor = this.impostors(batch);
    this.dummy.rotation.set(0, batch.vat.hearth ? Math.PI / 2 - facing + twist : impostor ? THREE.MathUtils.degToRad(this.yawDeg) : pose.facing, 0);
    if (recoil) this.dummy.rotateX(-recoil);
    if (bank) this.dummy.rotateZ(bank);
    this.dummy.updateMatrix();
    if(pose.resourceCue!==undefined){
      const grip=batch.vat.hearth?.grip,range=batch.vat.hearth?.clips[clip],receipt=pose.resourceCue;delete pose.resourceCue;
      if(!stealthed&&!impostor&&grip&&range&&this.resourceImpact){
        const row=range.start+(normalized??0)*(range.frames-1);
        const socket=grip.carry(row,from,weight);const point=new THREE.Vector3().setFromMatrixPosition(socket).applyMatrix4(this.dummy.matrix);
        this.resourceImpact(receipt.resource,point.x,point.y,point.z,receipt.phase);
      }
    }
    const mesh = this.distanceModel(batch) ? (stealthed ? batch.impostorStealth : batch.impostorOpaque) : stealthed ? batch.stealth : batch.opaque;
    if (!reserveInstance(mesh)) return;
    const anim = instanceAnim(mesh);
    if (!stealthed && (batch.vat.hearth || (!impostor && unitId === "civilian" && entity.owner === 0))) {
      const stride = clip === Age1Clip.Walk || clip === Age1Clip.Run || clip === Age1Clip.Carry
        ? .22 * Math.cos((normalized ?? 0) * 2 * Math.PI) : 0;
      this.contacts.add(pose.x, pose.z, entity.owner,
        facing, stride, unitId === "spiked_ram_cart", false, !impostor && !!mesh.customDepthMaterial,
        !!batch.vat.hearth && !batch.vat.hearth.court);
    }
    mesh.setMatrixAt(mesh.count, this.dummy.matrix);
    if (batch.vat.hearth) mesh.geometry.getAttribute("instancePoseMix").setXYZW(mesh.count, from, weight, variationKey,
      this.dressWorker(batch,entity.owner,pose.workwear));
    this.writePose(batch, anim, mesh.count, clip, 1, entity.slot * 0.17, normalized, rowStart);
    const sourceGrip=batch.vat.hearth?.sourceGrip;
    if(sourceGrip&&!stealthed&&!impostor&&clip===Age1Clip.AttackMelee&&this.sourceImpact?.pending(pose.nativeEntity,pose.nativeTick)&&sampleSourceGrip(sourceGrip,anim.getX(mesh.count)+anim.getY(mesh.count),from,weight,this.dummy.matrix,this.sourcePoint)){
      const {x,y,z}=this.sourcePoint;this.sourceImpact.emit(pose.nativeEntity,pose.nativeTick,x,y,z);
    }
    mesh.count += 1;
    (stealthed ? batch.stealthOwners : batch.opaqueOwners).push(entity.owner);

    const carrying = (clip === Age1Clip.Carry || clip === Age1Clip.CarryIdle) && (entity.carryAmount ?? 0) > 0;
    const scooping = clip === Age1Clip.Water && batch.vat.hearth?.grip &&
      batch.vat.hearth.clips[Age1Clip.Water] !== batch.vat.hearth.clips[Age1Clip.Gather];
    if ((carrying || scooping) && !stealthed && (!impostor || batch.vat.hearth?.grip)) {
      const res = entity.carryResource ?? 0;
      const load = scooping ? ((normalized ?? 0) < WATER_FILLED ? "emptyPail" : "water")
        : pose.gameMeat ? "meat" : LOADS[res] ?? "stone";
      const carry = this.carry.get(load);
      if (carry !== undefined && reserveInstance(carry)) {
        const grip = batch.vat.hearth?.grip;
        if (grip) {
          const range = batch.vat.hearth!.clips[clip]!;
          const row = range.start + (normalized ?? 0) * (range.frames - 1);
          this.dummy.matrix.multiply(grip.carry(row, from, weight, scooping ? scoopAngle(normalized ?? 0) : 0));
        } else {
          this.dummy.translateY(.79);
          this.dummy.translateZ(.296);
          this.dummy.updateMatrix();
        }
        carry.setMatrixAt(carry.count, this.dummy.matrix);
        carry.count += 1;
      }
    }
  }

  private pushCorpse(corpse: Corpse): void {
    if (!this.inView(corpse.x, corpse.z)) return;
    const batch = this.batchFor(corpse.visualId);
    const deathT = Math.min(1, corpse.age / (batch.vat.hearth ? corpse.duration : clipInfo(Age1Clip.Death).durationSec));
    const facing = corpse.facing + corpse.turn * THREE.MathUtils.smoothstep(deathT,.08,.61);
    const fadeStart=corpse.signature?Math.max(1.55,corpse.duration):1.55;
    const fade = Math.max(0, 1 - Math.max(0, corpse.age - fadeStart) / (CORPSE_FADE_SEC - fadeStart));
    const impostor = this.impostors(batch);
    this.dummy.position.set(corpse.x, batch.vat.hearth ? (corpse.visualId === "spiked_ram_cart" ? .065 : .005) : 0, corpse.z);
    this.dummy.rotation.set(0, batch.vat.hearth ? Math.PI / 2 - facing : impostor ? THREE.MathUtils.degToRad(this.yawDeg) : corpse.facing, 0);
    const seed = batch.vat.hearth ? variation(corpse.visualId, corpse.slot) : .5;
    applyBuild(this.dummy.scale, corpse.visualId === "spiked_ram_cart" ? 1.05 : 1.22, seed);
    this.dummy.updateMatrix();
    const mesh = this.distanceModel(batch) ? batch.impostorOpaque : batch.opaque;
    if (!reserveInstance(mesh)) return;
    const anim = instanceAnim(mesh);
    mesh.setMatrixAt(mesh.count, this.dummy.matrix);
    if (batch.vat.hearth) mesh.geometry.getAttribute("instancePoseMix").setXYZW(mesh.count, corpse.fromRow,
      corpse.fromRow < 0 ? 0 : settleWeight(corpse.age),
      batch.vat.hearth.court ? packDrape(corpse.trailing,settleWeight(corpse.age)) : seed,
      this.dressWorker(batch,corpse.owner,corpse.workwear));
    this.writePose(batch, anim, mesh.count, Age1Clip.Death, fade, deathT, deathT,corpse.signature?batch.vat.hearth?.confirmedDeath:undefined);
    if (batch.vat.hearth) this.contacts.addFallen(corpse.x, corpse.z, facing, deathT, fade,
      corpse.visualId === "spiked_ram_cart");
    mesh.count += 1;
    batch.opaqueOwners.push(corpse.owner);
  }

  animalPositions(): readonly {slot: number; x: number; z: number}[] {
    return this.animalTargets;
  }

  private spawnWildlife(snapshot: RenderSnapshot): void {
    this.animalTargets.length = 0;
    for (const actor of this.herds.update(snapshot, this.pasture, this.live, this.elapsed)) {
      if (!this.inView(actor.x, actor.z)) continue;
      const batch = this.batchFor(actor.kind);
      const impostor = this.impostors(batch);
      const mesh = impostor ? batch.impostorOpaque : batch.opaque;
      if (!reserveInstance(mesh)) continue;
      const anim = instanceAnim(mesh);
      if (actor.slot >= 0) this.animalTargets.push(actor);
      this.dummy.position.set(actor.x, 0, actor.z);
      // The procedural rig faces +X and the authored deer faces +Z.
      const yaw = actor.facing - (actor.kind === "sheep" ? Math.PI / 2 : 0);
      this.dummy.rotation.set(0, impostor && !batch.kit.animatedDistance ? THREE.MathUtils.degToRad(this.yawDeg) : yaw, 0);
      this.dummy.scale.setScalar(actor.scale);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(mesh.count, this.dummy.matrix);
      const end = AGE1_FRAMES_PER_CLIP - 1;
      anim.setXYZW(mesh.count, poseStart(batch.vat, actor.clip), wildlifePhase(actor, this.elapsed) * end, 1, end);
      if (!impostor || batch.kit.animatedDistance) {
        const row = anim.getX(mesh.count) + anim.getY(mesh.count);
        const weight = wildlifeBlend(actor, this.elapsed, row);
        mesh.geometry.getAttribute("instancePoseMix").setXY(mesh.count, actor.fromRow, weight);
      }
      mesh.count += 1;
      const neutral = 7;
      this.contacts.add(actor.x, actor.z, neutral, Math.PI / 2 - actor.facing, Math.max(0, actor.fall), false, true, !!mesh.customDepthMaterial);
      batch.opaqueOwners.push(neutral);
    }
  }

  private flushOwners(): void {
    for (const batch of this.batches.values()) {
      if (!batch.opaqueOwners.length && !batch.stealthOwners.length) continue;
      if(batch.vat.hearth?.court) {
        batch.vatMaterial.uniforms.uClothTime!.value=this.elapsed;
        const count=batch.opaque.count+batch.stealth.count;
        const full=count>0 && count<=(this.quality==="high"?5:3);
        if(full && !this.royalDetail)this.requestCourt(batch);
        if(batch.sculpt && count) {
          // The inspection sculpt, lighter close cut and crowd fallback
          // share the same vertices. One index swap serves the entire batch.
          const portrait=this.pixelsPerTile>=120 && count<=(this.quality==="high"?3:1);
          const select=(cuts:CourtCuts)=>!full ? batch.kit.close.index : portrait?cuts.full:cuts.near;
          batch.opaque.geometry.setIndex(select(batch.sculpt.opaque));
          batch.stealth.geometry.setIndex(select(batch.sculpt.stealth));
        }
      }
      if (this.distanceModel(batch)) {
        if(batch.vat.hearth){
          const field = !this.impostors(batch) && batch.kit.field &&
            (this.distantPaint === "close" ? batch.kit.field : batch.kit[this.distantPaint].index);
          batch.impostorOpaque.castShadow = !!field && !!batch.impostorOpaque.customDepthMaterial;
          const smaller = batch.kit.formations?.[this.formation - 1];
          // Keep the embroidered mantle readable at normal play zoom.
          const king=field && batch.vat.hearth.court && this.pixelsPerTile>=32 &&
            batch.impostorOpaque.count+batch.impostorStealth.count<=3;
          const index = king ? batch.kit.close.index : field || (smaller ?? (this.detail==="combat" && !this.impostors()
            ? batch.kit.combat : batch.kit.strategic)).index;
          batch.impostorOpaque.geometry.setIndex(index);
          batch.impostorStealth.geometry.setIndex(index);
        }
        this.upload(batch.impostorOpaque, batch.opaqueOwners);
        this.upload(batch.impostorStealth, batch.stealthOwners);
      } else {
        this.upload(batch.opaque, batch.opaqueOwners);
        this.upload(batch.stealth, batch.stealthOwners);
      }
    }
  }

  // Visible instances are packed contiguously every frame. Avoid resending
  // the unused capacity of each buffer to the mobile GPU.
  private upload(mesh: THREE.InstancedMesh, owners: number[]): void {
    mesh.visible = mesh.count > 0;
    if (!mesh.visible) return;
    const team = mesh.geometry.getAttribute("instanceTeamColor") as THREE.InstancedBufferAttribute;
    const anim = instanceAnim(mesh);
    writeInstanceTeamColors(team, owners, true);
    const blend = mesh.geometry.getAttribute("instancePoseMix") as THREE.InstancedBufferAttribute | undefined;
    for (const attr of [mesh.instanceMatrix, anim, blend]) {
      if (!attr) continue;
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, mesh.count * attr.itemSize);
      attr.needsUpdate = true;
    }
  }

  private flushCarry(): void {
    const reduced = this.detail !== "close" || this.impostors();
    for (const mesh of this.carry.values()) if (mesh.count) mesh.show(reduced);
  }
}
