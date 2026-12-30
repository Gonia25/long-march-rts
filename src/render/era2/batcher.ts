/**
 * Headless InstancedMesh batcher used by Era II tests and available to the
 * integrator. Draw calls equal visible batches (opaque + stealth), matching
 * the Wave 1 renderer contract.
 */

import * as THREE from "three";
import { buildBuildingMesh, buildResourceMesh, buildUnitMesh, type MeshKit } from "../meshes";
import { catalogFromRegistry } from "../renderConfig";
import { createGraphicRimOutlineMaterial, createStealthTranslucentMaterial, writeInstanceTeamColors } from "../shaders";
import type { ArchitectureSetId, LodTier, RenderCatalog } from "../types";
import type { DataRegistry } from "../../sim/data/registry";
import { geometryForLod, triangleCount } from "./geometry";
import { Era2OverlayLayer } from "./overlays";
import { createEra2ArchetypeRegistry, registerEra2Archetypes, type Era2ArchetypeRegistry } from "./registry";
import { heroAuraRadiusTiles, loadEra2VisualData, type Era2VisualData } from "./visualData";

const MAX_INSTANCES = 4096;

interface Batch {
  kit: MeshKit;
  opaque: THREE.InstancedMesh;
  stealth: THREE.InstancedMesh;
  opaqueTeam: THREE.InstancedBufferAttribute;
  stealthTeam: THREE.InstancedBufferAttribute;
}

export interface SceneUnit {
  id: string;
  owner: number;
  x: number;
  z: number;
  facingRad: number;
  stealthed: boolean;
  morale: number;
  hero: boolean;
}

export interface SceneBuilding {
  id: string;
  owner: number;
  architecture: ArchitectureSetId;
  tileX: number;
  tileY: number;
}

export interface SceneResource {
  id: string;
  tileX: number;
  tileY: number;
}

export interface DrawCallReport {
  drawCalls: number;
  visibleTriangles: number;
  unitCount: number;
  overlayDrawCalls: number;
}

function makeInstanced(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  teamAttr: THREE.InstancedBufferAttribute,
): THREE.InstancedMesh {
  const geo = geometry.clone();
  geo.setAttribute("instanceTeamColor", teamAttr);
  const mesh = new THREE.InstancedMesh(geo, material, MAX_INSTANCES);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.visible = false;
  return mesh;
}

export class Era2ArmyBatcher {
  readonly catalog: RenderCatalog;
  readonly visual: Era2VisualData;
  readonly registry: Era2ArchetypeRegistry;
  readonly overlays: Era2OverlayLayer;
  readonly scene: THREE.Scene;

  private readonly unitBatches = new Map<string, Batch>();
  private readonly buildingBatches = new Map<string, Batch>();
  private readonly resourceBatches = new Map<string, Batch>();
  private readonly opaqueMaterial: THREE.ShaderMaterial;
  private readonly stealthMaterial: THREE.ShaderMaterial;
  private readonly dummy = new THREE.Object3D();
  private lodTier: LodTier = "combat";
  private terrain: THREE.Mesh;

  constructor(data: DataRegistry) {
    this.catalog = catalogFromRegistry(data);
    this.visual = loadEra2VisualData(data);
    this.registry = createEra2ArchetypeRegistry();
    registerEra2Archetypes(this.registry, data);
    this.overlays = new Era2OverlayLayer(this.visual);
    this.scene = new THREE.Scene();
    this.opaqueMaterial = createGraphicRimOutlineMaterial();
    this.stealthMaterial = createStealthTranslucentMaterial();
    this.stealthMaterial.uniforms.uOpacity = { value: this.visual.stealthAlpha };

    const terrainGeo = new THREE.PlaneGeometry(96, 96, 1, 1);
    this.terrain = new THREE.Mesh(terrainGeo, new THREE.MeshLambertMaterial({ color: 0x6f8a4e }));
    this.scene.add(this.terrain);
    this.overlays.attach(this.scene);
    this.ensureBatches();
  }

  setLodTier(tier: LodTier): void {
    this.lodTier = tier;
    const apply = (batch: Batch): void => {
      const source = geometryForLod(batch.kit, tier);
      batch.opaque.geometry.dispose();
      batch.stealth.geometry.dispose();
      const opaqueGeo = source.clone();
      const stealthGeo = source.clone();
      opaqueGeo.setAttribute("instanceTeamColor", batch.opaqueTeam);
      stealthGeo.setAttribute("instanceTeamColor", batch.stealthTeam);
      batch.opaque.geometry = opaqueGeo;
      batch.stealth.geometry = stealthGeo;
    };
    for (const batch of this.unitBatches.values()) apply(batch);
    for (const batch of this.buildingBatches.values()) apply(batch);
    for (const batch of this.resourceBatches.values()) apply(batch);
  }

  sync(units: readonly SceneUnit[], buildings: readonly SceneBuilding[], resources: readonly SceneResource[]): void {
    this.resetBatches();
    const unitOpaqueOwners = new Map<string, number[]>();
    const unitStealthOwners = new Map<string, number[]>();
    const moraleUnits: Array<{ x: number; z: number; morale: number }> = [];
    const heroes: Array<{ x: number; z: number; radiusTiles: number }> = [];

    for (const unit of units) {
      const batch = this.unitBatches.get(unit.id);
      if (batch === undefined) continue;
      this.dummy.position.set(unit.x, 0, unit.z);
      this.dummy.rotation.set(0, unit.facingRad, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      const mesh = unit.stealthed ? batch.stealth : batch.opaque;
      mesh.setMatrixAt(mesh.count, this.dummy.matrix);
      const owners = unit.stealthed
        ? (unitStealthOwners.get(unit.id) ?? [])
        : (unitOpaqueOwners.get(unit.id) ?? []);
      owners.push(unit.owner);
      mesh.count += 1;
      if (unit.stealthed) unitStealthOwners.set(unit.id, owners);
      else unitOpaqueOwners.set(unit.id, owners);
      if (unit.morale > 0) moraleUnits.push({ x: unit.x, z: unit.z, morale: unit.morale });
      if (unit.hero) {
        const def = this.visual.heroes.find((hero) => hero.id === unit.id);
        const radius = def === undefined ? 1 : heroAuraRadiusTiles(def);
        heroes.push({ x: unit.x, z: unit.z, radiusTiles: radius });
      }
    }
    this.flushUnits(unitOpaqueOwners, unitStealthOwners);

    const buildingOwners = new Map<string, number[]>();
    for (const building of buildings) {
      const key = `${building.id}::${building.architecture}`;
      const batch = this.buildingBatches.get(key);
      if (batch === undefined) continue;
      const def = this.catalog.buildings.find((b) => b.id === building.id);
      const cx = building.tileX + (def?.footprintW ?? 1) * 0.5;
      const cz = building.tileY + (def?.footprintH ?? 1) * 0.5;
      this.dummy.position.set(cx, 0, cz);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      batch.opaque.setMatrixAt(batch.opaque.count, this.dummy.matrix);
      const owners = buildingOwners.get(key) ?? [];
      owners.push(building.owner);
      buildingOwners.set(key, owners);
      batch.opaque.count += 1;
    }
    for (const [key, owners] of buildingOwners) {
      const batch = this.buildingBatches.get(key);
      if (batch === undefined) continue;
      writeInstanceTeamColors(batch.opaqueTeam, owners);
      batch.opaque.instanceMatrix.needsUpdate = true;
      batch.opaque.visible = batch.opaque.count > 0;
    }

    const resourceOwners = new Map<string, number[]>();
    for (const site of resources) {
      const batch = this.resourceBatches.get(site.id);
      if (batch === undefined) continue;
      this.dummy.position.set(site.tileX + 0.5, 0, site.tileY + 0.5);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      batch.opaque.setMatrixAt(batch.opaque.count, this.dummy.matrix);
      const owners = resourceOwners.get(site.id) ?? [];
      owners.push(0);
      resourceOwners.set(site.id, owners);
      batch.opaque.count += 1;
    }
    for (const [id, owners] of resourceOwners) {
      const batch = this.resourceBatches.get(id);
      if (batch === undefined) continue;
      writeInstanceTeamColors(batch.opaqueTeam, owners);
      batch.opaque.instanceMatrix.needsUpdate = true;
      batch.opaque.visible = batch.opaque.count > 0;
    }

    this.overlays.setMoralePips(moraleUnits);
    this.overlays.setHeroAuras(heroes);
  }

  setWatchtowerPlacementPreview(x: number, z: number, keenWatch: boolean): void {
    const radius = keenWatch
      ? this.visual.watchtowerDetectionTiles + this.visual.keenWatchBonusTiles
      : this.visual.watchtowerDetectionTiles;
    this.overlays.setDetectorRings([{ x, z, radiusTiles: radius }]);
  }

  report(unitCount: number): DrawCallReport {
    let drawCalls = 1;
    let visibleTriangles = 2;
    const countBatch = (batch: Batch): void => {
      const tris = triangleCount(geometryForLod(batch.kit, this.lodTier));
      if (batch.opaque.count > 0) {
        drawCalls += 1;
        visibleTriangles += tris * batch.opaque.count;
      }
      if (batch.stealth.count > 0) {
        drawCalls += 1;
        visibleTriangles += tris * batch.stealth.count;
      }
    };
    for (const batch of this.unitBatches.values()) countBatch(batch);
    for (const batch of this.buildingBatches.values()) countBatch(batch);
    for (const batch of this.resourceBatches.values()) countBatch(batch);
    const overlayDrawCalls = this.overlays.overlayDrawCalls();
    drawCalls += overlayDrawCalls;
    visibleTriangles += triangleCount(this.overlays.moralePips.geometry) * this.overlays.moralePips.count;
    visibleTriangles += triangleCount(this.overlays.heroAuras.geometry) * this.overlays.heroAuras.count;
    visibleTriangles += triangleCount(this.overlays.detectorRings.geometry) * this.overlays.detectorRings.count;
    return { drawCalls, visibleTriangles, unitCount, overlayDrawCalls };
  }

  dispose(): void {
    this.opaqueMaterial.dispose();
    this.stealthMaterial.dispose();
    this.overlays.dispose();
    this.terrain.geometry.dispose();
    const disposeBatch = (batch: Batch): void => {
      batch.opaque.geometry.dispose();
      batch.stealth.geometry.dispose();
      batch.kit.close.dispose();
      batch.kit.combat.dispose();
      batch.kit.strategic.dispose();
    };
    for (const batch of this.unitBatches.values()) disposeBatch(batch);
    for (const batch of this.buildingBatches.values()) disposeBatch(batch);
    for (const batch of this.resourceBatches.values()) disposeBatch(batch);
  }

  private ensureBatches(): void {
    for (const unit of this.catalog.units) {
      if (unit.age > 3) continue;
      this.unitBatches.set(unit.id, this.createBatch(buildUnitMesh(unit.id)));
    }
    for (const archetype of this.registry.units.values()) {
      this.unitBatches.set(archetype.id, this.createBatch(archetype.kit));
    }
    const architectures =
      this.catalog.architectureSets.length > 0 ? this.catalog.architectureSets : (["Hearth-Timber"] as const);
    for (const building of this.catalog.buildings) {
      if (building.age > 3) continue;
      for (const architecture of architectures) {
        const key = `${building.id}::${architecture}`;
        this.buildingBatches.set(
          key,
          this.createBatch(buildBuildingMesh(building.id, building.footprintW, building.footprintH, architecture)),
        );
      }
    }
    for (const archetype of this.registry.buildings.values()) {
      this.buildingBatches.set(`${archetype.id}::${archetype.architecture}`, this.createBatch(archetype.kit));
    }
    for (const resource of this.catalog.resources) {
      this.resourceBatches.set(resource.id, this.createBatch(buildResourceMesh(resource.id, resource.colorHex)));
    }
  }

  private createBatch(kit: MeshKit): Batch {
    const opaqueTeam = new THREE.InstancedBufferAttribute(new Float32Array(MAX_INSTANCES * 3), 3);
    const stealthTeam = new THREE.InstancedBufferAttribute(new Float32Array(MAX_INSTANCES * 3), 3);
    const geometry = geometryForLod(kit, this.lodTier);
    return {
      kit,
      opaque: makeInstanced(geometry, this.opaqueMaterial, opaqueTeam),
      stealth: makeInstanced(geometry, this.stealthMaterial, stealthTeam),
      opaqueTeam,
      stealthTeam,
    };
  }

  private resetBatches(): void {
    const reset = (batch: Batch): void => {
      batch.opaque.count = 0;
      batch.stealth.count = 0;
      batch.opaque.visible = false;
      batch.stealth.visible = false;
    };
    for (const batch of this.unitBatches.values()) reset(batch);
    for (const batch of this.buildingBatches.values()) reset(batch);
    for (const batch of this.resourceBatches.values()) reset(batch);
  }

  private flushUnits(opaque: Map<string, number[]>, stealth: Map<string, number[]>): void {
    for (const [id, owners] of opaque) {
      const batch = this.unitBatches.get(id);
      if (batch === undefined) continue;
      writeInstanceTeamColors(batch.opaqueTeam, owners);
      batch.opaque.instanceMatrix.needsUpdate = true;
      batch.opaque.visible = batch.opaque.count > 0;
    }
    for (const [id, owners] of stealth) {
      const batch = this.unitBatches.get(id);
      if (batch === undefined) continue;
      writeInstanceTeamColors(batch.stealthTeam, owners);
      batch.stealth.instanceMatrix.needsUpdate = true;
      batch.stealth.visible = batch.stealth.count > 0;
    }
  }
}
