/**
 * Age 1 instanced VAT unit layer: sim-driven clips, team rings, carry props,
 * corpse fade, wildlife, and far-zoom impostors.
 */

import * as THREE from "three";
import { EntityFlag } from "../../../sim/worldState";
import { usesBillboardImpostors } from "../../lod";
import { writeInstanceTeamColors } from "../../shaders";
import { entityWorldPosition } from "../../snapshot";
import type { LodConfig, LodTier, RenderCatalog, RenderSnapshot, SnapshotEntity } from "../../types";
import { bakeVat, type BakedVat } from "./bake";
import { AGE1_FRAMES_PER_CLIP, Age1Clip, clipInfo, clipRowStart } from "./clips";
import { createAge1ImpostorMaterial, createAge1VatMaterial } from "./material";
import { age1GltfVisualIds, loadAge1GltfKit } from "./gltfKits";
import { buildAge1UnitKit, isAge1RenderedUnit, type Age1MeshKit } from "./meshes";
import { selectAge1Clip } from "./selectAnim";
import { age1IdleSpread } from "./spread";

const MAX_INSTANCES = 4096;
const CORPSE_FADE_SEC = 1.8;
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

interface CarryBatch {
  mesh: THREE.InstancedMesh;
  team: THREE.InstancedBufferAttribute;
}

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

function carryGeometry(kind: "log" | "food" | "stone" | "hide"): THREE.BufferGeometry {
  let geo: THREE.BufferGeometry;
  let color: number;
  if (kind === "log") {
    geo = new THREE.CylinderGeometry(0.07, 0.08, 0.55, 6);
    geo.rotateZ(Math.PI / 2);
    color = 0x6b4423;
  } else if (kind === "food") {
    geo = new THREE.SphereGeometry(0.12, 6, 5);
    color = 0xc45a38;
  } else if (kind === "hide") {
    geo = new THREE.BoxGeometry(0.28, 0.06, 0.2);
    color = 0x8a5a32;
  } else {
    geo = new THREE.DodecahedronGeometry(0.11, 0);
    color = 0x8e949e;
  }
  geo.translate(0, 0.72, 0.18);
  const painted = geo.index !== null ? geo.toNonIndexed() : geo;
  const count = painted.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  const masks = new Float32Array(count);
  const r = ((color >> 16) & 255) / 255;
  const g = ((color >> 8) & 255) / 255;
  const b = (color & 255) / 255;
  for (let i = 0; i < count; i++) {
    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;
    masks[i] = 0;
  }
  painted.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  painted.setAttribute("teamMask", new THREE.BufferAttribute(masks, 1));
  if (painted.getAttribute("normal") === undefined) painted.computeVertexNormals();
  return painted;
}

export class Age1UnitLayer {
  private readonly scene: THREE.Scene;
  private readonly dummy = new THREE.Object3D();
  private readonly batches = new Map<string, VatBatch>();
  private readonly carry = new Map<string, CarryBatch>();
  private readonly live = new Map<number, LivePose>();
  private readonly corpses: Corpse[] = [];
  private readonly lastPos = new Map<number, { x: number; z: number }>();
  private readonly wildlife: WildlifeActor[] = [];
  private wildlifeSeed = "";
  private workSites: Array<{ x: number; z: number }> = [];
  private elapsed = 0;
  private lod: LodConfig | null = null;
  private zoomTiles = 36;
  private yawDeg = 45;
  private gltfReady = false;
  textureBytes = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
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
    this.carry.set("log", this.createCarry("log"));
    this.carry.set("food", this.createCarry("food"));
    this.carry.set("stone", this.createCarry("stone"));
    this.carry.set("hide", this.createCarry("hide"));
    void this.startGltfLoad();
  }

  private async startGltfLoad(): Promise<void> {
    if (typeof window === "undefined") return;
    for (const id of age1GltfVisualIds()) {
      try {
        const loaded = await loadAge1GltfKit(id);
        if (loaded === undefined) continue;
        this.replaceBatch(id, loaded.kit, loaded.vat);
      } catch (error) {
        console.warn(`Age 1 glTF kit ${id} failed; keeping procedural fallback`, error);
      }
    }
    this.gltfReady = true;
  }

  private replaceBatch(visualId: string, kit: Age1MeshKit, vat: BakedVat): void {
    const prev = this.batches.get(visualId);
    if (prev !== undefined) {
      this.scene.remove(prev.opaque, prev.stealth, prev.impostorOpaque, prev.impostorStealth);
      prev.opaque.geometry.dispose();
      prev.stealth.geometry.dispose();
      prev.impostorOpaque.geometry.dispose();
      prev.impostorStealth.geometry.dispose();
      prev.kit.close.dispose();
      if (prev.kit.combat !== prev.kit.close) prev.kit.combat.dispose();
      prev.kit.strategic.dispose();
      prev.vat.texture.dispose();
      prev.vat.normalTexture.dispose();
      prev.vatMaterial.dispose();
      prev.vatStealth.dispose();
      prev.impostorMaterial.dispose();
      prev.impostorStealthMat.dispose();
    }
    this.batches.set(visualId, this.createBatchFrom(visualId, kit, vat));
  }

  setView(zoomTiles: number, yawDeg: number, lod: LodConfig): void {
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
    this.workSites = snapshot.resources
      .filter((site) => site.resourceIndex === 0 || site.resourceIndex === 2)
      .map((site) => ({ x: site.tileX + 0.5, z: site.tileY + 0.5 }));
    for (const batch of this.batches.values()) this.resetBatch(batch);
    for (const batch of this.carry.values()) {
      batch.mesh.count = 0;
      batch.mesh.visible = false;
    }

    const seen = new Set<number>();
    const owners = new Map<string, { opaque: number[]; stealth: number[] }>();
    const carryOwners = new Map<string, number[]>();

    for (const entity of snapshot.entities) {
      const unitId = catalog.unitIdByTypeIndex[entity.typeIndex] ?? catalog.units[entity.typeIndex]?.id;
      if (unitId === undefined || !isAge1RenderedUnit(unitId)) continue;
      seen.add(entity.slot);
      this.pushEntity(entity, unitId, catalog, owners, carryOwners, false);
    }

    for (const [slot, pose] of this.live) {
      if (seen.has(slot)) continue;
      this.corpses.push({
        visualId: pose.visualId,
        owner: pose.owner,
        x: pose.x,
        z: pose.z,
        facing: pose.facing,
        age: 0,
      });
    }
    this.live.clear();
    for (const entity of snapshot.entities) {
      const unitId = catalog.unitIdByTypeIndex[entity.typeIndex] ?? catalog.units[entity.typeIndex]?.id;
      if (unitId === undefined || !isAge1RenderedUnit(unitId)) continue;
      const pose = entityWorldPosition(entity);
      this.live.set(entity.slot, {
        x: pose.x,
        z: pose.z,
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

    this.spawnWildlife(snapshot, owners);

    this.flushOwners(owners);
    this.flushCarry(carryOwners);
  }

  instanceCount(): number {
    let n = 0;
    for (const batch of this.batches.values()) {
      n += batch.opaque.count + batch.stealth.count + batch.impostorOpaque.count + batch.impostorStealth.count;
    }
    for (const batch of this.carry.values()) n += batch.mesh.count;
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
    for (const batch of this.carry.values()) add(batch.mesh);
    return n;
  }

  triangles(tier: LodTier): number {
    let n = 0;
    for (const batch of this.batches.values()) {
      const geo = tier === "strategic" ? batch.kit.strategic : tier === "combat" ? batch.kit.combat : batch.kit.close;
      const tris = geo.getAttribute("position").count / 3;
      n += tris * (batch.opaque.count + batch.stealth.count + batch.impostorOpaque.count + batch.impostorStealth.count);
    }
    return n;
  }

  dispose(): void {
    for (const batch of this.batches.values()) {
      batch.opaque.geometry.dispose();
      batch.stealth.geometry.dispose();
      batch.impostorOpaque.geometry.dispose();
      batch.impostorStealth.geometry.dispose();
      batch.kit.close.dispose();
      batch.kit.combat.dispose();
      batch.kit.strategic.dispose();
      batch.vat.texture.dispose();
      batch.vat.normalTexture.dispose();
      batch.vatMaterial.dispose();
      batch.vatStealth.dispose();
      batch.impostorMaterial.dispose();
      batch.impostorStealthMat.dispose();
    }
    for (const batch of this.carry.values()) {
      batch.mesh.geometry.dispose();
      (batch.mesh.material as THREE.Material).dispose();
    }
  }

  private createBatch(visualId: string): VatBatch {
    const kit = buildAge1UnitKit(visualId);
    const vat = bakeVat(kit.close, kit.rig);
    return this.createBatchFrom(visualId, kit, vat);
  }

  private createBatchFrom(visualId: string, kit: Age1MeshKit, vat: BakedVat): VatBatch {
    this.textureBytes += vat.width * vat.height * 8 * 4;
    const vatMaterial = createAge1VatMaterial(vat.texture, vat.normalTexture, vat.width, vat.height, false);
    const vatStealth = createAge1VatMaterial(vat.texture, vat.normalTexture, vat.width, vat.height, true);
    const impostorMaterial = createAge1ImpostorMaterial(false);
    const impostorStealthMat = createAge1ImpostorMaterial(true);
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
    impostorOpaque.castShadow = false;
    impostorStealth.castShadow = false;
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

  private createCarry(kind: "log" | "food" | "stone" | "hide"): CarryBatch {
    const team = new THREE.InstancedBufferAttribute(new Float32Array(MAX_INSTANCES * 3), 3);
    const geo = carryGeometry(kind);
    geo.setAttribute("instanceTeamColor", team);
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mesh = new THREE.InstancedMesh(geo, material, MAX_INSTANCES);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.visible = false;
    this.scene.add(mesh);
    return { mesh, team };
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

  private nearWorkSite(x: number, z: number): boolean {
    for (const site of this.workSites) {
      if (Math.hypot(site.x - x, site.z - z) <= 3.2) return true;
    }
    return false;
  }

  private writeAnim(attr: THREE.InstancedBufferAttribute, index: number, clip: Age1Clip, opacity: number, phase: number): void {
    const info = clipInfo(clip);
    const cycle = info.loop ? (this.elapsed + phase) / info.durationSec : Math.min(1, phase);
    const frame = info.loop ? (cycle % 1) * (AGE1_FRAMES_PER_CLIP - 0.001) : cycle * (AGE1_FRAMES_PER_CLIP - 1);
    attr.setXYZW(index, clipRowStart(clip), frame, opacity, AGE1_FRAMES_PER_CLIP - 1);
  }

  private pushEntity(
    entity: SnapshotEntity,
    unitId: string,
    catalog: RenderCatalog,
    owners: Map<string, { opaque: number[]; stealth: number[] }>,
    carryOwners: Map<string, number[]>,
    _wildlife: boolean,
  ): void {
    void catalog;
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
    if (
      clip === Age1Clip.Idle &&
      (unitId === "civilian" || unitId === "civilian_f")
    ) {
      const beat = entity.slot % 4;
      if (this.nearWorkSite(pose.x, pose.z) || beat !== 3) {
        clip = beat === 0 ? Age1Clip.Chop : beat === 1 ? Age1Clip.Gather : beat === 2 ? Age1Clip.Carry : Age1Clip.Gather;
      }
    }
    const stealthed = (entity.flags & EntityFlag.Stealthed) !== 0;
    const spread = age1IdleSpread(unitId, entity.slot, entity.orderType ?? 0, entity.animBits ?? 0);
    this.dummy.position.set(pose.x + spread.dx, 0, pose.z + spread.dz);
    const impostor = this.impostors();
    this.dummy.rotation.set(0, impostor ? THREE.MathUtils.degToRad(this.yawDeg) : pose.facingRad, 0);
    const scale = unitId === "spiked_ram_cart" ? 1.05 : this.gltfReady ? 1 : 1.02;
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
    mesh.setMatrixAt(mesh.count, this.dummy.matrix);
    this.writeAnim(anim, mesh.count, clip, 1, entity.slot * 0.17);
    mesh.count += 1;
    const bucket = owners.get(visualId) ?? { opaque: [], stealth: [] };
    if (stealthed) bucket.stealth.push(entity.owner);
    else bucket.opaque.push(entity.owner);
    owners.set(visualId, bucket);

    if (((entity.carryAmount ?? 0) > 0 || clip === Age1Clip.Carry) && !impostor) {
      const res = (entity.carryAmount ?? 0) > 0 ? (entity.carryResource ?? 0) : entity.slot % 3 === 0 ? 2 : 0;
      const key = res === 2 ? "log" : res === 0 || res === 1 ? "food" : "stone";
      const carry = this.carry.get(key);
      if (carry !== undefined && carry.mesh.count < MAX_INSTANCES) {
        carry.mesh.setMatrixAt(carry.mesh.count, this.dummy.matrix);
        carry.mesh.count += 1;
        const list = carryOwners.get(key) ?? [];
        list.push(entity.owner);
        carryOwners.set(key, list);
      }
    }
  }

  private pushCorpse(corpse: Corpse, owners: Map<string, { opaque: number[]; stealth: number[] }>): void {
    const batch = this.batches.get(corpse.visualId);
    if (batch === undefined) return;
    const deathT = Math.min(1, corpse.age / clipInfo(Age1Clip.Death).durationSec);
    const fade = Math.max(0, 1 - Math.max(0, corpse.age - 0.7) / (CORPSE_FADE_SEC - 0.7));
    const impostor = this.impostors();
    this.dummy.position.set(corpse.x, 0, corpse.z);
    this.dummy.rotation.set(0, impostor ? THREE.MathUtils.degToRad(this.yawDeg) : corpse.facing, 0);
    this.dummy.scale.set(1.22, 1.22, 1.22);
    this.dummy.updateMatrix();
    const mesh = impostor ? batch.impostorOpaque : batch.opaque;
    const anim = impostor ? batch.impOpaqueAnim : batch.opaqueAnim;
    if (mesh.count >= MAX_INSTANCES) return;
    mesh.setMatrixAt(mesh.count, this.dummy.matrix);
    this.writeAnim(anim, mesh.count, Age1Clip.Death, fade, deathT);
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
        const x = site.tileX + 0.5 + Math.cos(ang) * rad;
        const z = site.tileY + 0.5 + Math.sin(ang) * rad;
        this.wildlife.push({
          kind,
          homeX: x,
          homeZ: z,
          x,
          z,
          facing: ang,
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
      if (nearest < FLEE_RADIUS) {
        actor.flee = Math.min(1, actor.flee + 0.18);
        const len = Math.hypot(nx, nz) || 1;
        actor.x += (nx / len) * 0.085;
        actor.z += (nz / len) * 0.085;
        actor.facing = Math.atan2(nx, nz);
      } else {
        actor.flee = Math.max(0, actor.flee - 0.04);
        actor.x += (actor.homeX - actor.x) * 0.03;
        actor.z += (actor.homeZ - actor.z) * 0.03;
      }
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
      const clip = actor.flee > 0.2 ? Age1Clip.Run : actor.kind === "wolf" ? Age1Clip.Idle : Age1Clip.Gather;
      this.writeAnim(anim, mesh.count, clip, 1, actor.phase);
      mesh.count += 1;
      const bucket = owners.get(actor.kind) ?? { opaque: [], stealth: [] };
      bucket.opaque.push(0);
      owners.set(actor.kind, bucket);
    }
  }

  private flushOwners(owners: Map<string, { opaque: number[]; stealth: number[] }>): void {
    const impostor = this.impostors();
    for (const [visualId, bucket] of owners) {
      const batch = this.batches.get(visualId);
      if (batch === undefined) continue;
      if (impostor) {
        writeInstanceTeamColors(batch.impOpaqueTeam, bucket.opaque);
        writeInstanceTeamColors(batch.impStealthTeam, bucket.stealth);
        batch.impOpaqueAnim.needsUpdate = true;
        batch.impStealthAnim.needsUpdate = true;
        batch.impostorOpaque.instanceMatrix.needsUpdate = true;
        batch.impostorStealth.instanceMatrix.needsUpdate = true;
        batch.impostorOpaque.visible = batch.impostorOpaque.count > 0;
        batch.impostorStealth.visible = batch.impostorStealth.count > 0;
      } else {
        writeInstanceTeamColors(batch.opaqueTeam, bucket.opaque);
        writeInstanceTeamColors(batch.stealthTeam, bucket.stealth);
        batch.opaqueAnim.needsUpdate = true;
        batch.stealthAnim.needsUpdate = true;
        batch.opaque.instanceMatrix.needsUpdate = true;
        batch.stealth.instanceMatrix.needsUpdate = true;
        batch.opaque.visible = batch.opaque.count > 0;
        batch.stealth.visible = batch.stealth.count > 0;
      }
    }
  }

  private flushCarry(carryOwners: Map<string, number[]>): void {
    if (this.impostors()) return;
    for (const [key, owners] of carryOwners) {
      const batch = this.carry.get(key);
      if (batch === undefined) continue;
      writeInstanceTeamColors(batch.team, owners);
      batch.mesh.instanceMatrix.needsUpdate = true;
      batch.mesh.visible = batch.mesh.count > 0;
    }
  }
}
