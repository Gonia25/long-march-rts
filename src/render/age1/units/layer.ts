/**
 * Age 1 instanced VAT unit layer: sim-driven clips, team rings, carry props,
 * corpse fade, wildlife, and far-zoom impostors.
 */

import { ClubmanMotion, usesStrikeTiming } from "./clubmanMotion";
import { merge, paint } from "../props/geom";
import { PoseBlend, healingDirection, isWork, settleWeight, workDirection } from "./poseBlend";
import { displayAtlas, unitTextureBytes as footprint } from "./atlasBudget";
import { Pasture } from "./wildlife";
import { GroundContacts } from "./contact";
import * as THREE from "three";
import { EntityFlag } from "../../../sim/worldState";
import { usesBillboardImpostors } from "../../lod";
import { writeInstanceTeamColors } from "../../shaders";
import { entityWorldPosition } from "../../snapshot";
import type { GraphicsQualityPreset, LodConfig, LodTier, RenderCatalog, RenderSnapshot, SnapshotEntity } from "../../types";
import { bakeVat, type BakedVat } from "./bake";
import { AGE1_FRAMES_PER_CLIP, Age1Clip, clipInfo, clipRowStart } from "./clips";
import { createAge1ImpostorMaterial, createAge1VatMaterial } from "./material";
import { age1GltfVisualIds, loadAge1GltfKit } from "./gltfKits";
import { buildAge1UnitKit, isAge1RenderedUnit, type Age1MeshKit } from "./meshes";
import { selectAge1Clip } from "./selectAnim";
import { age1IdleSpread, prepareAge1Spread } from "./spread";

const MAX_INSTANCES = 4096;
const CORPSE_FADE_SEC = 2.35;

function releaseBatch(batch: VatBatch): void {
  for (const mesh of [batch.opaque, batch.stealth, batch.impostorOpaque, batch.impostorStealth]) {
    mesh.removeFromParent();
    mesh.geometry.dispose();
    mesh.dispose();
  }
  for (const geo of new Set([batch.kit.close, batch.kit.combat, batch.kit.strategic])) geo.dispose();
  batch.vat.texture.dispose();
  batch.vat.normalTexture.dispose();
  batch.vat.hearth?.atlas.dispose();
  batch.vatMaterial.dispose();
  batch.vatStealth.dispose();
  if (!batch.vat.hearth) batch.impostorMaterial.dispose();
  if (!batch.vat.hearth) batch.impostorStealthMat.dispose();
}
const WILDLIFE_CAP = 72;
const FLEE_RADIUS = 3.4;

interface LivePose {
  x: number;
  z: number;
  unitId: string;
  visualId: string;
  owner: number;
  facing: number;
}

interface Corpse {
  visualId: string;
  owner: number;
  x: number;
  z: number;
  facing: number;
  age: number;
  fromRow: number;
}

interface VatBatch {
  visualId: string;
  kit: Age1MeshKit;
  vat: BakedVat;
  opaque: THREE.InstancedMesh;
  stealth: THREE.InstancedMesh;
  impostorOpaque: THREE.InstancedMesh;
  impostorStealth: THREE.InstancedMesh;
  opaqueTeam: THREE.InstancedBufferAttribute;
  stealthTeam: THREE.InstancedBufferAttribute;
  opaqueAnim: THREE.InstancedBufferAttribute;
  stealthAnim: THREE.InstancedBufferAttribute;
  impOpaqueTeam: THREE.InstancedBufferAttribute;
  impStealthTeam: THREE.InstancedBufferAttribute;
  impOpaqueAnim: THREE.InstancedBufferAttribute;
  impStealthAnim: THREE.InstancedBufferAttribute;
  vatMaterial: THREE.ShaderMaterial;
  vatStealth: THREE.ShaderMaterial;
  impostorMaterial: THREE.ShaderMaterial;
  impostorStealthMat: THREE.ShaderMaterial;
}

const LOADS = ["food", "water", "log", "stone", "gold", "copper"] as const;
type Load = typeof LOADS[number];

interface WildlifeActor {
  kind: string;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  facing: number;
  phase: number;
  flee: number;
}

function visualIdFor(unitId: string, slot: number): string {
  if (unitId === "civilian" && (slot & 1) === 1) return "civilian_f";
  return unitId;
}

function makeInstanced(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  team: THREE.InstancedBufferAttribute,
  anim: THREE.InstancedBufferAttribute,
): THREE.InstancedMesh {
  const geo = geometry.clone();
  geo.setAttribute("instanceTeamColor", team);
  geo.setAttribute("instanceAnim", anim);
  const mesh = new THREE.InstancedMesh(geo, material, MAX_INSTANCES);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.visible = false;
  return mesh;
}

function carryGeometry(kind: Load): THREE.BufferGeometry {
  const horizontal = (r: number, length: number, x: number, y: number, z: number, color: number) => {
    const geo = new THREE.CylinderGeometry(r * .96, r, length, 6);
    geo.rotateZ(Math.PI / 2);
    geo.translate(x, y, z);
    return paint(geo, color);
  };
  if (kind === "log") {
    // Bark, pale cut ends and a second log lashed to the first.
    return merge([
      horizontal(.069, .81, 0, .799, .27, 0x895025),
      horizontal(.061, .69, .03, .905, .255, 0x603417),
      ...[-1, 1].flatMap(side => [
        horizontal(.055, .007, side * .406, .799, .27, 0xedb979),
        horizontal(.12, .024, side * .158, .85, .266, 0xcc9554),
      ]),
    ]);
  }
  const parts = [
    paint(new THREE.CylinderGeometry(.221, .158, .18, 8).translate(0, .775, .295), 0x976138),
    paint(new THREE.CylinderGeometry(.233, .23, .024, 8, 1, true).translate(0, .861, .295), 0xdda05c),
    paint(new THREE.CylinderGeometry(.191, .188, .019, 8, 1, true).translate(0, .762, .295), 0x59351d),
  ];
  if (kind === "water") {
    const surface = new THREE.CircleGeometry(.207, 8).rotateX(-Math.PI / 2).translate(0, .868, .295);
    parts.push(paint(surface, 0x529cbb));
    return merge(parts);
  }
  const colors = {
    food: [0xb62f1b, 0xeaa83d], stone: [0x80776d, 0xb9b0a1],
    gold: [0xb57820, 0xf6ca4b], copper: [0x8e421f, 0xdb7c43],
  }[kind];
  for (let i = 0; i < 4; i++) {
    const lump = new THREE.IcosahedronGeometry(kind === "food" ? .078 : .092, 0);
    lump.translate(Math.cos(i * 1.57) * .112, .871 + (i % 2) * .024, .297 + Math.sin(i * 1.57) * .092);
    parts.push(paint(lump, colors[i % 2]!));
  }
  return merge(parts);
}

export class Age1UnitLayer {
  private readonly scene: THREE.Scene;
  private readonly dummy = new THREE.Object3D();
  private readonly batches = new Map<string, VatBatch>();
  private readonly carry = new Map<Load, THREE.InstancedMesh>();
  private readonly live = new Map<number, LivePose>();
  private readonly corpses: Corpse[] = [];
  private readonly lastPos = new Map<number, { x: number; z: number }>();
  readonly pasture = new Pasture();
  private wildTime = 0;
  private readonly wildlife: WildlifeActor[] = [];
  private wildlifeSeed = "";
  private elapsed = 0;
  private lod: LodConfig | null = null;
  private zoomTiles = 36;
  private yawDeg = 45;
  private readonly contacts = new GroundContacts(MAX_INSTANCES);
  private readonly motion = new ClubmanMotion();
  private readonly blend = new PoseBlend();
  private readonly frustum = new THREE.Frustum();
  private readonly projection = new THREE.Matrix4();
  private readonly sphere = new THREE.Sphere(new THREE.Vector3(), 1.75);
  private culling = false;
  private disposed = false;
  private tickId = 0;
  private gltfReady = false;
  textureBytes = 0;

  constructor(
    scene: THREE.Scene,
    private readonly workImpact?: (clip: Age1Clip, x: number, z: number) => void,
    private readonly quality: GraphicsQualityPreset = "high",
  ) {
    this.scene = scene;
    scene.add(this.contacts.mesh);
    const ids = [
      "civilian",
      "civilian_f",
      "clubman",
      "rock_slinger",
      "trail_scout",
      "hearth_shaman",
      "hero_a1",
      "spiked_ram_cart",
      "deer",
      "boar",
      "wolf",
    ];
    for (const id of ids) this.batches.set(id, this.createBatch(id));
    for (const kind of LOADS) this.carry.set(kind, this.createCarry(kind));
    void this.startGltfLoad();
  }

  private async startGltfLoad(): Promise<void> {
    if (typeof window === "undefined") return;
    // Keep at most two character downloads in flight. Opening workers get
    // priority. A slow asset cannot stall the entire remainder of the cast.
    const queue=age1GltfVisualIds();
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
            loaded.kit.close.dispose();
            loaded.kit.strategic.dispose();
            return;
          }
          displayAtlas(loaded.vat,this.quality);
          this.replaceBatch(id, loaded.kit, loaded.vat);
        } catch (error) {
          console.warn(`Age 1 glTF kit ${id} failed; keeping procedural fallback`, error);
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

  setView(zoomTiles: number, yawDeg: number, lod: LodConfig, camera?: THREE.Camera): void {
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

  applySnapshot(snapshot: RenderSnapshot, catalog: RenderCatalog): void {
    this.contacts.mesh.count = 0;
    this.tickId = snapshot.tick;
    prepareAge1Spread(snapshot.entities, catalog);
    for (const batch of this.batches.values()) this.resetBatch(batch);
    for (const mesh of this.carry.values()) {
      mesh.count = 0;
      mesh.visible = false;
    }

    const seen = new Set<number>();
    const owners = new Map<string, { opaque: number[]; stealth: number[] }>();

    for (const entity of snapshot.entities) {
      const unitId = catalog.unitIdByTypeIndex[entity.typeIndex] ?? catalog.units[entity.typeIndex]?.id;
      if (unitId === undefined || !isAge1RenderedUnit(unitId)) continue;
      seen.add(entity.slot);
      this.pushEntity(entity, unitId, catalog, owners, snapshot);
    }

    for (const [slot, pose] of this.live) {
      if (seen.has(slot)) continue;
      const lastPose = this.blend.get(slot);
      this.blend.forget(slot);
      this.motion.forget(slot);
      this.lastPos.delete(slot);
      if (snapshot.confirmedDeaths && !snapshot.confirmedDeaths.has(slot)) continue;
      this.corpses.push({
        visualId: pose.visualId,
        owner: pose.owner,
        x: pose.x,
        z: pose.z,
        facing: lastPose?.facing ?? pose.facing,
        age: 0,
        fromRow: lastPose?.row ?? -1,
      });
    }
    this.live.clear();
    for (const entity of snapshot.entities) {
      const unitId = catalog.unitIdByTypeIndex[entity.typeIndex] ?? catalog.units[entity.typeIndex]?.id;
      if (unitId === undefined || !isAge1RenderedUnit(unitId)) continue;
      const pose = entityWorldPosition(entity);
      const offset = age1IdleSpread(unitId, entity.slot, entity.orderType ?? 0, entity.animBits ?? 0);
      this.live.set(entity.slot, {
        x: pose.x + offset.dx,
        z: pose.z + offset.dz,
        unitId,
        visualId: visualIdFor(unitId, entity.slot),
        owner: entity.owner,
        facing: pose.facingRad,
      });
      this.lastPos.set(entity.slot, { x: pose.x, z: pose.z });
    }

    for (const corpse of this.corpses) {
      this.pushCorpse(corpse, owners);
    }

    if(this.pasture.update(snapshot,catalog)) this.wildlifeSeed="";
    this.spawnWildlife(snapshot, owners);

    this.contacts.flush();
    this.flushOwners(owners);
    this.flushCarry();
  }

  *visibleActors(): IterableIterator<{x: number; z: number}> {
    for (const pose of this.live.values()) if (this.inView(pose.x, pose.z)) yield pose;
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
    return n + (this.contacts.mesh.count ? 1 : 0);
  }

  triangles(_tier: LodTier): number {
    let n = 0;
    for (const batch of this.batches.values()) {
      for (const mesh of [batch.opaque, batch.stealth, batch.impostorOpaque, batch.impostorStealth]) {
        n += (mesh.geometry.index?.count ?? mesh.geometry.getAttribute("position").count) * mesh.count / 3;
      }
    }
    for (const mesh of this.carry.values()) n += mesh.geometry.getAttribute("position").count * mesh.count / 3;
    return n + 2 * this.contacts.mesh.count;
  }

  dispose(): void {
    this.disposed = true;
    this.contacts.dispose();
    for (const batch of this.batches.values()) releaseBatch(batch);
    this.batches.clear();
    this.textureBytes = 0;
    for (const mesh of this.carry.values()) {
      mesh.removeFromParent();
      mesh.dispose();
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
  }

  private createBatch(visualId: string): VatBatch {
    const kit = buildAge1UnitKit(visualId);
    const vat = bakeVat(kit.close, kit.rig);
    return this.createBatchFrom(visualId, kit, vat);
  }

  private createBatchFrom(visualId: string, kit: Age1MeshKit, vat: BakedVat): VatBatch {
    this.textureBytes += footprint(vat);
    const layers = Math.ceil(vat.vertexCount / vat.width);
    const vatMaterial = createAge1VatMaterial(vat.texture, vat.normalTexture, vat.width, vat.height, false, vat.hearth?.atlas, layers);
    const vatStealth = createAge1VatMaterial(vat.texture, vat.normalTexture, vat.width, vat.height, true, vat.hearth?.atlas, layers);
    const impostorMaterial = vat.hearth ? vatMaterial : createAge1ImpostorMaterial(false);
    const impostorStealthMat = vat.hearth ? vatStealth : createAge1ImpostorMaterial(true);
    const opaqueTeam = new THREE.InstancedBufferAttribute(new Float32Array(MAX_INSTANCES * 3), 3);
    const stealthTeam = new THREE.InstancedBufferAttribute(new Float32Array(MAX_INSTANCES * 3), 3);
    const opaqueAnim = new THREE.InstancedBufferAttribute(new Float32Array(MAX_INSTANCES * 4), 4);
    const stealthAnim = new THREE.InstancedBufferAttribute(new Float32Array(MAX_INSTANCES * 4), 4);
    const impOpaqueTeam = new THREE.InstancedBufferAttribute(new Float32Array(MAX_INSTANCES * 3), 3);
    const impStealthTeam = new THREE.InstancedBufferAttribute(new Float32Array(MAX_INSTANCES * 3), 3);
    const impOpaqueAnim = new THREE.InstancedBufferAttribute(new Float32Array(MAX_INSTANCES * 4), 4);
    const impStealthAnim = new THREE.InstancedBufferAttribute(new Float32Array(MAX_INSTANCES * 4), 4);
    const opaque = makeInstanced(kit.close, vatMaterial, opaqueTeam, opaqueAnim);
    const stealth = makeInstanced(kit.close, vatStealth, stealthTeam, stealthAnim);
    const impostorOpaque = makeInstanced(kit.strategic, impostorMaterial, impOpaqueTeam, impOpaqueAnim);
    const impostorStealth = makeInstanced(kit.strategic, impostorStealthMat, impStealthTeam, impStealthAnim);
    opaque.name = "Age1/" + visualId + (vat.hearth ? "/authored" : "/legacy");
    if (vat.hearth) {
      // Only authored character meshes use the short pose transition.
      for (const mesh of [opaque, stealth, impostorOpaque, impostorStealth]) {
        mesh.geometry.setAttribute("instancePoseMix",
          new THREE.InstancedBufferAttribute(new Float32Array(MAX_INSTANCES * 2), 2).setUsage(THREE.DynamicDrawUsage));
      }
      opaque.castShadow = false;
      stealth.castShadow = false;
    }
    // Animated wildlife use a small oriented contact patch, since their
    // vertex texture is unavailable to the default depth-only material.
    if (kit.rig==="quadruped") opaque.castShadow = false;
    impostorOpaque.castShadow = false;
    impostorStealth.castShadow = false;
    impostorOpaque.name = opaque.name + "/distance";
    this.scene.add(opaque, stealth, impostorOpaque, impostorStealth);
    return {
      visualId,
      kit,
      vat,
      opaque,
      stealth,
      impostorOpaque,
      impostorStealth,
      opaqueTeam,
      stealthTeam,
      opaqueAnim,
      stealthAnim,
      impOpaqueTeam,
      impStealthTeam,
      impOpaqueAnim,
      impStealthAnim,
      vatMaterial,
      vatStealth,
      impostorMaterial,
      impostorStealthMat,
    };
  }

  private createCarry(kind: Load): THREE.InstancedMesh {
    const geo = carryGeometry(kind);
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mesh = new THREE.InstancedMesh(geo, material, MAX_INSTANCES);
    mesh.name = "Age1/Load/" + kind;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.visible = false;
    this.scene.add(mesh);
    return mesh;
  }

  private resetBatch(batch: VatBatch): void {
    batch.opaque.count = 0;
    batch.stealth.count = 0;
    batch.impostorOpaque.count = 0;
    batch.impostorStealth.count = 0;
    batch.opaque.visible = false;
    batch.stealth.visible = false;
    batch.impostorOpaque.visible = false;
    batch.impostorStealth.visible = false;
  }

  private impostors(): boolean {
    return this.lod !== null && usesBillboardImpostors(this.zoomTiles, this.lod);
  }

  private writeAnim(attr: THREE.InstancedBufferAttribute, index: number, clip: Age1Clip, opacity: number, phase: number): void {
    const info = clipInfo(clip);
    const cycle = info.loop ? (this.elapsed + phase) / info.durationSec : Math.min(1, phase);
    const frame = info.loop ? (cycle % 1) * (AGE1_FRAMES_PER_CLIP - 0.001) : cycle * (AGE1_FRAMES_PER_CLIP - 1);
    attr.setXYZW(index, clipRowStart(clip), frame, opacity, AGE1_FRAMES_PER_CLIP - 1);
  }

  private writePose(batch: VatBatch, attr: THREE.InstancedBufferAttribute, index: number,
    clip: Age1Clip, opacity: number, offset: number, normalized?: number): void {
    const range = batch.vat.hearth?.clips[clip];
    if (!range) {
      this.writeAnim(attr, index, clip, opacity, offset);
      return;
    }
    const info = clipInfo(clip);
    const phase = normalized ?? (info.loop ? ((this.elapsed + offset) / info.durationSec) % 1 : 0);
    attr.setXYZW(index, range.start, THREE.MathUtils.clamp(phase, 0, 1) * (range.frames - 1), opacity, range.frames - 1);
  }

  private pushEntity(
    entity: SnapshotEntity,
    unitId: string,
    catalog: RenderCatalog,
    owners: Map<string, { opaque: number[]; stealth: number[] }>,
    snapshot: RenderSnapshot,
  ): void {
    const visualId = visualIdFor(unitId, entity.slot);
    const batch = this.batches.get(visualId);
    if (batch === undefined) return;
    const pose = entityWorldPosition(entity);
    const prev = this.lastPos.get(entity.slot);
    const movingHint = prev !== undefined && Math.hypot(pose.x - prev.x, pose.z - prev.z) > 0.01;
    let clip = selectAge1Clip({
      unitId,
      orderType: entity.orderType ?? 0,
      carryResource: entity.carryResource ?? -1,
      carryAmount: entity.carryAmount ?? 0,
      animBits: entity.animBits ?? 0,
      hp: entity.hp,
      movingHint,
    });
    const stealthed = (entity.flags & EntityFlag.Stealthed) !== 0;
    const spread = age1IdleSpread(unitId, entity.slot, entity.orderType ?? 0, entity.animBits ?? 0);
    if (!this.inView(pose.x + spread.dx, pose.z + spread.dz)) return;
    let normalized: number | undefined;
    if (usesStrikeTiming(unitId)) {
      const sample = this.motion.sample(entity, this.tickId, this.elapsed, unitId, spread);
      clip = sample.clip;
      normalized = sample.phase;
    } else if (batch.vat.hearth) {
      normalized = this.motion.locomotion(entity, this.tickId, this.elapsed, clip, spread);
    }
    // The six starting workers face different parts of the village. Ease
    // them into simulation yaw as their existing idle offsets dissolve.
    const facingOffset = (unitId === "civilian" && entity.slot < 6)
      ? Math.min(1, Math.hypot(spread.dx, spread.dz)) * ([.68, -.94, -.48, -1.32, .21, -1.74][entity.slot] ?? 0)
      : 0;
    let facing = pose.facingRad - facingOffset;
    let from = -1, weight = 0;
    if (batch.vat.hearth) {
      const last = this.blend.get(entity.slot);
      if (last?.at === this.elapsed) {
        facing = last.facing;
      } else if (isWork(clip)) {
        facing = workDirection(snapshot, catalog, entity, clip) ?? facing;
      } else if (unitId === "hearth_shaman" && clip === Age1Clip.Idle) {
        const direction = healingDirection(snapshot, catalog, entity);
        if (direction !== undefined) {
          facing = direction;
          clip = Age1Clip.AttackMelee;
          normalized = ((this.elapsed + entity.slot * .17) / 1.5) % 1;
        }
      }
      const result = this.blend.sample(entity.slot, this.elapsed, clip, normalized, facing, batch.vat.hearth);
      facing = result.facing;
      clip = result.clip;
      normalized = result.phase;
      from = result.from;
      weight = result.weight;
      // The baked axes touch the site 9/16 of the way through a stroke.
      if (last && last.clip === clip && isWork(clip) && last.phase < 9 / 16 && normalized >= 9 / 16 &&
          !stealthed && !this.impostors()) {
        const c = Math.cos(facing), s = Math.sin(facing);
        this.workImpact?.(clip, pose.x + spread.dx + .815 * c - .25 * s, pose.z + spread.dz + .815 * s + .25 * c);
      }
    }
    this.dummy.position.set(pose.x + spread.dx, batch.vat.hearth ? .065 : 0, pose.z + spread.dz);
    const impostor = this.impostors();
    this.dummy.rotation.set(0, batch.vat.hearth ? Math.PI / 2 - facing : impostor ? THREE.MathUtils.degToRad(this.yawDeg) : pose.facingRad, 0);
    const scale = unitId === "spiked_ram_cart" ? 1.05 : batch.vat.hearth || this.gltfReady ? 1.22 : 1.20;
    this.dummy.scale.set(scale, scale, scale);
    this.dummy.updateMatrix();
    const mesh = impostor ? (stealthed ? batch.impostorStealth : batch.impostorOpaque) : stealthed ? batch.stealth : batch.opaque;
    const anim = impostor
      ? stealthed
        ? batch.impStealthAnim
        : batch.impOpaqueAnim
      : stealthed
        ? batch.stealthAnim
        : batch.opaqueAnim;
    if (mesh.count >= MAX_INSTANCES) return;
    if (!stealthed && (batch.vat.hearth || (!impostor && unitId === "civilian" && entity.owner === 0))) {
      const stride = clip === Age1Clip.Walk || clip === Age1Clip.Run || clip === Age1Clip.Carry
        ? .22 * Math.cos((normalized ?? 0) * 2 * Math.PI) : 0;
      this.contacts.add(pose.x + spread.dx, pose.z + spread.dz, entity.owner,
        facing, stride, unitId === "spiked_ram_cart");
    }
    mesh.setMatrixAt(mesh.count, this.dummy.matrix);
    if (batch.vat.hearth) mesh.geometry.getAttribute("instancePoseMix").setXY(mesh.count, from, weight);
    this.writePose(batch, anim, mesh.count, clip, 1, entity.slot * 0.17, normalized);
    mesh.count += 1;
    const bucket = owners.get(visualId) ?? { opaque: [], stealth: [] };
    if (stealthed) bucket.stealth.push(entity.owner);
    else bucket.opaque.push(entity.owner);
    owners.set(visualId, bucket);

    if ((entity.carryAmount ?? 0) > 0 && !impostor && clip === Age1Clip.Carry) {
      const res = entity.carryResource ?? 0;
      const carry = this.carry.get(LOADS[res] ?? "stone");
      if (carry !== undefined && carry.count < MAX_INSTANCES) {
        // The basket travels between the palms, with the same roll as the carry stride.
        const sway = Math.sin((normalized ?? 0) * 2 * Math.PI);
        this.dummy.rotateZ(-.08 * sway);
        this.dummy.translateX(-.065 * sway);
        this.dummy.updateMatrix();
        carry.setMatrixAt(carry.count, this.dummy.matrix);
        carry.count += 1;
      }
    }
  }

  private pushCorpse(corpse: Corpse, owners: Map<string, { opaque: number[]; stealth: number[] }>): void {
    const batch = this.batches.get(corpse.visualId);
    if (batch === undefined) return;
    if (!this.inView(corpse.x, corpse.z)) return;
    const deathT = Math.min(1, corpse.age / (batch.vat.hearth ? 1.5 : clipInfo(Age1Clip.Death).durationSec));
    const fade = Math.max(0, 1 - Math.max(0, corpse.age - 1.55) / (CORPSE_FADE_SEC - 1.55));
    const impostor = this.impostors();
    this.dummy.position.set(corpse.x, batch.vat.hearth ? .065 : 0, corpse.z);
    this.dummy.rotation.set(0, batch.vat.hearth ? Math.PI / 2 - corpse.facing : impostor ? THREE.MathUtils.degToRad(this.yawDeg) : corpse.facing, 0);
    this.dummy.scale.setScalar(corpse.visualId === "spiked_ram_cart" ? 1.05 : 1.22);
    this.dummy.updateMatrix();
    const mesh = impostor ? batch.impostorOpaque : batch.opaque;
    const anim = impostor ? batch.impOpaqueAnim : batch.opaqueAnim;
    if (mesh.count >= MAX_INSTANCES) return;
    mesh.setMatrixAt(mesh.count, this.dummy.matrix);
    if (batch.vat.hearth) mesh.geometry.getAttribute("instancePoseMix").setXY(mesh.count, corpse.fromRow,
      corpse.fromRow < 0 ? 0 : settleWeight(corpse.age));
    this.writePose(batch, anim, mesh.count, Age1Clip.Death, fade, deathT, deathT);
    mesh.count += 1;
    const bucket = owners.get(corpse.visualId) ?? { opaque: [], stealth: [] };
    bucket.opaque.push(corpse.owner);
    owners.set(corpse.visualId, bucket);
  }

  private rebuildWildlifeHomes(snapshot: RenderSnapshot): void {
    const seed = snapshot.resources.map((site) => `${site.slot}:${site.tileX}:${site.tileY}:${site.resourceIndex}`).join("|");
    if (seed === this.wildlifeSeed && this.wildlife.length > 0) return;
    this.wildlifeSeed = seed;
    this.wildlife.length = 0;
    for (const site of snapshot.resources) {
      if (this.wildlife.length >= WILDLIFE_CAP) break;
      if (site.resourceIndex !== 0 && site.resourceIndex !== 2) continue;
      const seedN = (site.tileX * 73856093) ^ (site.tileY * 19349663) ^ site.slot;
      if (site.resourceIndex === 2) {
        if (seedN % 7 !== 0) continue;
        const x = site.tileX + 0.5 + (((seedN >>> 3) % 7) - 3) * 0.4;
        const z = site.tileY + 0.5 + (((seedN >>> 8) % 7) - 3) * 0.4;
        if (!this.pasture.open(x,z)) continue;
        this.wildlife.push({
          kind: "wolf",
          homeX: x,
          homeZ: z,
          x,
          z,
          facing: ((seedN >>> 12) % 628) / 100,
          phase: site.slot * 0.2,
          flee: 0,
        });
        continue;
      }
      const herd = 3 + (seedN % 2);
      for (let i = 0; i < herd && this.wildlife.length < WILDLIFE_CAP; i++) {
        const kind = i === 0 && seedN % 5 === 0 ? "boar" : "deer";
        const ang = ((seedN >>> (i + 2)) % 628) / 100;
        const rad = 0.55 + i * 0.38;
        const p=this.pasture.locate(site.tileX+.5+Math.cos(ang)*rad,site.tileY+.5+Math.sin(ang)*rad,i,this.wildlife);
        if(!p) continue;
        const {x,z}=p;
        this.wildlife.push({
          kind,
          homeX: x,
          homeZ: z,
          x,
          z,
          facing: ang + (kind==="boar"?.94:i===1?.74:.09),
          phase: site.slot * 0.17 + i * 0.31,
          flee: 0,
        });
      }
    }
  }

  private spawnWildlife(
    snapshot: RenderSnapshot,
    owners: Map<string, { opaque: number[]; stealth: number[] }>,
  ): void {
    this.rebuildWildlifeHomes(snapshot);
    const dt=Math.max(0,Math.min(.11,this.elapsed-this.wildTime));
    this.wildTime=this.elapsed;
    const threats: Array<{ x: number; z: number }> = [];
    for (const entity of snapshot.entities) {
      const pose = entityWorldPosition(entity);
      threats.push({ x: pose.x, z: pose.z });
    }
    for (const actor of this.wildlife) {
      let nearest = FLEE_RADIUS + 1;
      let nx = 0;
      let nz = 0;
      for (const threat of threats) {
        const dx = actor.x - threat.x;
        const dz = actor.z - threat.z;
        const d = Math.hypot(dx, dz);
        if (d < nearest) {
          nearest = d;
          nx = dx;
          nz = dz;
        }
      }
      // A decoded snapshot and a rendered frame can share the same time.
      // Move only once, in tiles per second, independent of snapshot count.
      const running=nearest<FLEE_RADIUS;
      const speed=running?3.05:.86;
      if(!running) {nx=actor.homeX-actor.x;nz=actor.homeZ-actor.z;}
      const len=Math.hypot(nx,nz);
      if(dt>0 && len>.07) {
        const step=Math.min(speed*dt,len)/len;
        const x=actor.x+nx*step,z=actor.z+nz*step;
        if(this.pasture.open(x,z)) {
          actor.x=x;actor.z=z;
          const turn=Math.atan2(nx,nz)-actor.facing;
          actor.facing+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-11*dt));
        }
      }
      actor.flee=running?Math.min(1,actor.flee+5*dt):Math.max(0,actor.flee-4*dt);
      if (!this.inView(actor.x, actor.z)) continue;
      const batch = this.batches.get(actor.kind);
      if (batch === undefined) continue;
      const impostor = this.impostors();
      this.dummy.position.set(actor.x, 0, actor.z);
      this.dummy.rotation.set(0, impostor ? THREE.MathUtils.degToRad(this.yawDeg) : actor.facing, 0);
      const animalScale = actor.kind === "deer" ? 1.12 : 1.04;
      this.dummy.scale.set(animalScale, animalScale, animalScale);
      this.dummy.updateMatrix();
      const mesh = impostor ? batch.impostorOpaque : batch.opaque;
      const anim = impostor ? batch.impOpaqueAnim : batch.opaqueAnim;
      if (mesh.count >= MAX_INSTANCES) continue;
      mesh.setMatrixAt(mesh.count, this.dummy.matrix);
      const clip = actor.flee > 0.2 ? Age1Clip.Run : len>.07 ? Age1Clip.Walk : actor.kind === "wolf" ? Age1Clip.Idle : Age1Clip.Gather;
      this.writeAnim(anim, mesh.count, clip, 1, actor.phase);
      mesh.count += 1;
      const bucket = owners.get(actor.kind) ?? { opaque: [], stealth: [] };
      const neutral=7;
      this.contacts.add(actor.x,actor.z,neutral,Math.PI/2-actor.facing,0,false,true);
      bucket.opaque.push(neutral);
      owners.set(actor.kind, bucket);
    }
  }

  private flushOwners(owners: Map<string, { opaque: number[]; stealth: number[] }>): void {
    const impostor = this.impostors();
    for (const [visualId, bucket] of owners) {
      const batch = this.batches.get(visualId);
      if (batch === undefined) continue;
      if (impostor) {
        this.upload(batch.impostorOpaque, batch.impOpaqueTeam, bucket.opaque, batch.impOpaqueAnim);
        this.upload(batch.impostorStealth, batch.impStealthTeam, bucket.stealth, batch.impStealthAnim);
      } else {
        this.upload(batch.opaque, batch.opaqueTeam, bucket.opaque, batch.opaqueAnim);
        this.upload(batch.stealth, batch.stealthTeam, bucket.stealth, batch.stealthAnim);
      }
    }
  }

  // Visible instances are packed contiguously every frame. Avoid resending
  // the unused capacity of each 4,096-instance buffer to the mobile GPU.
  private upload(mesh: THREE.InstancedMesh, team: THREE.InstancedBufferAttribute, owners: number[], anim?: THREE.InstancedBufferAttribute): void {
    mesh.visible = mesh.count > 0;
    if (!mesh.visible) return;
    writeInstanceTeamColors(team, owners);
    const blend = mesh.geometry.getAttribute("instancePoseMix") as THREE.InstancedBufferAttribute | undefined;
    for (const attr of [mesh.instanceMatrix, team, anim, blend]) {
      if (!attr) continue;
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, mesh.count * attr.itemSize);
      if (attr !== team) attr.needsUpdate = true;
    }
  }

  private flushCarry(): void {
    if (this.impostors()) return;
    for (const mesh of this.carry.values()) {
      if (!mesh.count) continue;
      mesh.visible = true;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
