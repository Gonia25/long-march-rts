/**
 * Era III–IV InstancedMesh layer: one opaque batch per archetype, a stealth
 * batch only for stealth_bio kits, plus a single air-shadow batch and a
 * single naval-wake batch. Draw-call counts include only visible batches.
 */

import * as THREE from "three";
import { SIM_WORLD_CAPACITY } from "../../sim/worldState";
import { createGraphicRimOutlineMaterial, createStealthTranslucentMaterial, writeInstanceTeamColors } from "../shaders";
import type { LodTier } from "../types";
import { airAltitudeForUnit, airShadowScale, createAirShadowMesh, writeAirShadowMatrices, type AirPose } from "./airLayer";
import { geometryTriangleCount } from "./geometry";
import { createNavalWakeMesh, tickWakeMaterial, writeWakeMatrices, type WakePose } from "./navalWakes";
import type { Era34ArchetypeRegistry } from "./registry";
import type { Era34BattleFrame, Era34DrawStats, Era34Domain } from "./types";

interface LayerBatch {
  key: string;
  domain: Era34Domain;
  stealthCapable: boolean;
  speedTilesS: number;
  visionTiles: number;
  opaque: THREE.InstancedMesh;
  stealth: THREE.InstancedMesh | null;
  opaqueTeam: THREE.InstancedBufferAttribute;
  stealthTeam: THREE.InstancedBufferAttribute | null;
  kitClose: THREE.BufferGeometry;
  kitCombat: THREE.BufferGeometry;
  kitStrategic: THREE.BufferGeometry;
}

function makeInstanced(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  teamAttr: THREE.InstancedBufferAttribute,
): THREE.InstancedMesh {
  const geo = geometry.clone();
  geo.setAttribute("instanceTeamColor", teamAttr);
  const mesh = new THREE.InstancedMesh(geo, material, SIM_WORLD_CAPACITY);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.visible = false;
  return mesh;
}

function kitGeometry(
  batch: LayerBatch,
  tier: LodTier,
): THREE.BufferGeometry {
  if (tier === "close") return batch.kitClose;
  if (tier === "combat") return batch.kitCombat;
  return batch.kitStrategic;
}

export class Era34RenderLayer {
  readonly scene: THREE.Scene;
  readonly registry: Era34ArchetypeRegistry;

  private readonly unitBatches = new Map<string, LayerBatch>();
  private readonly buildingBatches = new Map<string, LayerBatch>();
  private readonly mercBatches = new Map<string, LayerBatch>();
  private readonly opaqueMaterial: THREE.ShaderMaterial;
  private readonly stealthMaterial: THREE.ShaderMaterial;
  private readonly airShadows: THREE.InstancedMesh;
  private readonly wakes: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly terrain: THREE.Mesh;
  private lodTier: LodTier = "combat";
  private viewportWidth = 1;
  private viewportHeight = 1;
  private timeS = 0;

  constructor(registry: Era34ArchetypeRegistry, scene?: THREE.Scene) {
    this.registry = registry;
    this.scene = scene ?? new THREE.Scene();
    this.opaqueMaterial = createGraphicRimOutlineMaterial();
    this.stealthMaterial = createStealthTranslucentMaterial();
    this.airShadows = createAirShadowMesh(SIM_WORLD_CAPACITY);
    this.wakes = createNavalWakeMesh(SIM_WORLD_CAPACITY);
    this.scene.add(this.airShadows);
    this.scene.add(this.wakes);

    const terrainGeo = new THREE.PlaneGeometry(1, 1);
    terrainGeo.rotateX(-Math.PI / 2);
    this.terrain = new THREE.Mesh(terrainGeo, new THREE.MeshLambertMaterial({ color: 0x6f8a4e }));
    this.terrain.receiveShadow = true;
    this.scene.add(this.terrain);

    for (const unit of registry.units.values()) {
      this.unitBatches.set(unit.id, this.createBatch(`unit:${unit.id}`, unit.kit, unit.domain, unit.stealth, unit.speedTilesS, unit.visionTiles));
    }
    for (const merc of registry.mercenaries.values()) {
      this.mercBatches.set(
        merc.id,
        this.createBatch(`merc:${merc.id}`, merc.kit, "ground", merc.stealth, merc.speedTilesS, 0),
      );
    }
    for (const building of registry.buildings.values()) {
      const key = `${building.id}::${building.architecture}`;
      this.buildingBatches.set(
        key,
        this.createBatch(`bldg:${key}`, building.kit, "ground", false, 0, 0),
      );
    }
  }

  applyFrame(frame: Era34BattleFrame): Era34DrawStats {
    this.lodTier = frame.lodTier;
    this.viewportWidth = frame.viewportWidth;
    this.viewportHeight = frame.viewportHeight;
    this.applyLod();
    this.resetBatches();

    const airPoses: AirPose[] = [];
    const wakePoses: WakePose[] = [];
    const unitOpaqueOwners = new Map<string, number[]>();
    const unitStealthOwners = new Map<string, number[]>();
    const mercOpaqueOwners = new Map<string, number[]>();
    const mercStealthOwners = new Map<string, number[]>();

    for (const pose of frame.units) {
      const unitBatch = this.unitBatches.get(pose.id);
      const mercBatch = this.mercBatches.get(pose.id);
      const batch = unitBatch ?? mercBatch;
      if (batch === undefined) continue;
      const altitude = airAltitudeForUnit(batch.domain, batch.visionTiles, batch.speedTilesS);
      this.dummy.position.set(pose.x, altitude, pose.z);
      this.dummy.rotation.set(0, pose.facingRad, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      const stealthed = pose.stealthed && batch.stealth !== null;
      const mesh = stealthed && batch.stealth !== null ? batch.stealth : batch.opaque;
      mesh.setMatrixAt(mesh.count, this.dummy.matrix);
      mesh.count += 1;
      const ownerMap = stealthed
        ? unitBatch !== undefined
          ? unitStealthOwners
          : mercStealthOwners
        : unitBatch !== undefined
          ? unitOpaqueOwners
          : mercOpaqueOwners;
      const owners = ownerMap.get(pose.id) ?? [];
      owners.push(pose.owner);
      ownerMap.set(pose.id, owners);
      if (batch.domain === "air") {
        airPoses.push({
          x: pose.x,
          z: pose.z,
          altitude,
          shadowScale: airShadowScale(altitude),
        });
      }
      if (batch.domain === "naval") {
        wakePoses.push({
          x: pose.x,
          z: pose.z,
          facingRad: pose.facingRad,
          speedTilesS: batch.speedTilesS,
        });
      }
    }

    this.flushOwners(this.unitBatches, unitOpaqueOwners, false);
    this.flushOwners(this.unitBatches, unitStealthOwners, true);
    this.flushOwners(this.mercBatches, mercOpaqueOwners, false);
    this.flushOwners(this.mercBatches, mercStealthOwners, true);

    const buildingOwners = new Map<string, number[]>();
    for (const pose of frame.buildings) {
      const key = `${pose.id}::${pose.architecture}`;
      const batch = this.buildingBatches.get(key);
      if (batch === undefined) continue;
      const def = this.registry.buildings.get(key);
      const cx = pose.tileX + (def?.footprintW ?? 1) * 0.5;
      const cz = pose.tileY + (def?.footprintH ?? 1) * 0.5;
      this.dummy.position.set(cx, 0, cz);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      batch.opaque.setMatrixAt(batch.opaque.count, this.dummy.matrix);
      batch.opaque.count += 1;
      const owners = buildingOwners.get(key) ?? [];
      owners.push(pose.owner);
      buildingOwners.set(key, owners);
    }
    this.flushOwners(this.buildingBatches, buildingOwners, false);

    writeAirShadowMatrices(this.airShadows, airPoses, this.dummy);
    writeWakeMatrices(this.wakes, wakePoses, this.dummy);
    return this.getDrawStats();
  }

  tick(timeS: number): void {
    this.timeS = timeS;
    tickWakeMaterial(this.wakes, this.timeS);
  }

  getDrawStats(): Era34DrawStats {
    let drawCalls = 1;
    let visibleTriangles = 2;
    let instanceCount = 0;
    const countBatch = (batch: LayerBatch): void => {
      const tris = geometryTriangleCount(kitGeometry(batch, this.lodTier));
      if (batch.opaque.count > 0) {
        drawCalls += 1;
        visibleTriangles += tris * batch.opaque.count;
        instanceCount += batch.opaque.count;
      }
      if (batch.stealth !== null && batch.stealth.count > 0) {
        drawCalls += 1;
        visibleTriangles += tris * batch.stealth.count;
        instanceCount += batch.stealth.count;
      }
    };
    for (const batch of this.unitBatches.values()) countBatch(batch);
    for (const batch of this.mercBatches.values()) countBatch(batch);
    for (const batch of this.buildingBatches.values()) countBatch(batch);
    if (this.airShadows.count > 0) {
      drawCalls += 1;
      visibleTriangles += geometryTriangleCount(this.airShadows.geometry) * this.airShadows.count;
      instanceCount += this.airShadows.count;
    }
    if (this.wakes.count > 0) {
      drawCalls += 1;
      visibleTriangles += geometryTriangleCount(this.wakes.geometry) * this.wakes.count;
      instanceCount += this.wakes.count;
    }
    return {
      drawCalls,
      visibleTriangles,
      instanceCount,
      lodTier: this.lodTier,
      viewportWidth: this.viewportWidth,
      viewportHeight: this.viewportHeight,
    };
  }

  dispose(): void {
    this.opaqueMaterial.dispose();
    this.stealthMaterial.dispose();
    this.airShadows.geometry.dispose();
    (this.airShadows.material as THREE.Material).dispose();
    this.wakes.geometry.dispose();
    (this.wakes.material as THREE.Material).dispose();
    this.terrain.geometry.dispose();
    (this.terrain.material as THREE.Material).dispose();
    const disposeBatch = (batch: LayerBatch): void => {
      batch.opaque.geometry.dispose();
      batch.stealth?.geometry.dispose();
    };
    for (const batch of this.unitBatches.values()) disposeBatch(batch);
    for (const batch of this.mercBatches.values()) disposeBatch(batch);
    for (const batch of this.buildingBatches.values()) disposeBatch(batch);
  }

  altitudeFor(unitId: string): number {
    const batch = this.unitBatches.get(unitId);
    if (batch === undefined) return 0;
    return airAltitudeForUnit(batch.domain, batch.visionTiles, batch.speedTilesS);
  }

  private createBatch(
    key: string,
    kit: { close: THREE.BufferGeometry; combat: THREE.BufferGeometry; strategic: THREE.BufferGeometry },
    domain: Era34Domain,
    stealthCapable: boolean,
    speedTilesS: number,
    visionTiles: number,
  ): LayerBatch {
    const opaqueTeam = new THREE.InstancedBufferAttribute(new Float32Array(SIM_WORLD_CAPACITY * 3), 3);
    const opaque = makeInstanced(kit.combat, this.opaqueMaterial, opaqueTeam);
    this.scene.add(opaque);
    let stealth: THREE.InstancedMesh | null = null;
    let stealthTeam: THREE.InstancedBufferAttribute | null = null;
    if (stealthCapable) {
      stealthTeam = new THREE.InstancedBufferAttribute(new Float32Array(SIM_WORLD_CAPACITY * 3), 3);
      stealth = makeInstanced(kit.combat, this.stealthMaterial, stealthTeam);
      stealth.castShadow = false;
      this.scene.add(stealth);
    }
    return {
      key,
      domain,
      stealthCapable,
      speedTilesS,
      visionTiles,
      opaque,
      stealth,
      opaqueTeam,
      stealthTeam,
      kitClose: kit.close,
      kitCombat: kit.combat,
      kitStrategic: kit.strategic,
    };
  }

  private applyLod(): void {
    const apply = (batch: LayerBatch): void => {
      const source = kitGeometry(batch, this.lodTier);
      if (batch.opaque.geometry.getAttribute("position").count !== source.getAttribute("position").count) {
        batch.opaque.geometry.dispose();
        const opaqueGeo = source.clone();
        opaqueGeo.setAttribute("instanceTeamColor", batch.opaqueTeam);
        batch.opaque.geometry = opaqueGeo;
        if (batch.stealth !== null && batch.stealthTeam !== null) {
          batch.stealth.geometry.dispose();
          const stealthGeo = source.clone();
          stealthGeo.setAttribute("instanceTeamColor", batch.stealthTeam);
          batch.stealth.geometry = stealthGeo;
        }
      }
    };
    for (const batch of this.unitBatches.values()) apply(batch);
    for (const batch of this.mercBatches.values()) apply(batch);
    for (const batch of this.buildingBatches.values()) apply(batch);
  }

  private resetBatches(): void {
    const reset = (batch: LayerBatch): void => {
      batch.opaque.count = 0;
      batch.opaque.visible = false;
      if (batch.stealth !== null) {
        batch.stealth.count = 0;
        batch.stealth.visible = false;
      }
    };
    for (const batch of this.unitBatches.values()) reset(batch);
    for (const batch of this.mercBatches.values()) reset(batch);
    for (const batch of this.buildingBatches.values()) reset(batch);
    this.airShadows.count = 0;
    this.airShadows.visible = false;
    this.wakes.count = 0;
    this.wakes.visible = false;
  }

  private flushOwners(batches: Map<string, LayerBatch>, ownersById: Map<string, number[]>, stealth: boolean): void {
    for (const [id, owners] of ownersById) {
      const batch = batches.get(id);
      if (batch === undefined) continue;
      if (stealth) {
        if (batch.stealth === null || batch.stealthTeam === null) continue;
        writeInstanceTeamColors(batch.stealthTeam, owners);
        batch.stealth.instanceMatrix.needsUpdate = true;
        batch.stealth.visible = batch.stealth.count > 0;
      } else {
        writeInstanceTeamColors(batch.opaqueTeam, owners);
        batch.opaque.instanceMatrix.needsUpdate = true;
        batch.opaque.visible = batch.opaque.count > 0;
      }
    }
  }
}
