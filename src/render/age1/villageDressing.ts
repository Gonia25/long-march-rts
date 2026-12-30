/**
 * Instanced visual thatched huts around the starting lodge.
 * Uses the Age 1 dwelling kit; never creates sim buildings.
 */

import * as THREE from "three";
import type { GraphicsQualityPreset, LodTier, RenderCatalog, RenderSnapshot } from "../types";
import type { TerrainMapView } from "../terrain/types";
import { buildAge1BuildingKit } from "./buildings";
import { villageHutsForHomes, type VillageHome, type VillageHut } from "./villageLayout";

const MAX_HUTS = 64;

export class VillageDressingLayer {
  readonly group = new THREE.Group();

  private readonly mesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly quality: GraphicsQualityPreset;
  private mapView: TerrainMapView | null = null;
  private homes: VillageHome[] = [];
  private placed: VillageHut[] = [];

  constructor(material: THREE.Material, quality: GraphicsQualityPreset) {
    this.quality = quality;
    const kit = buildAge1BuildingKit("dwelling", 2, 2, "complete");
    const geo = (quality === "low" ? kit.combat : kit.close).clone();
    this.mesh = new THREE.InstancedMesh(geo, material, MAX_HUTS);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.castShadow = quality !== "low";
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.group.add(this.mesh);
    kit.close.dispose();
    kit.combat.dispose();
    kit.strategic.dispose();
  }

  setMapView(view: TerrainMapView): void {
    this.mapView = view;
    this.rebuild();
  }

  applySnapshot(snapshot: RenderSnapshot, catalog: RenderCatalog): void {
    const next: VillageHome[] = [];
    for (const building of snapshot.buildings) {
      const id = catalog.buildingIdByTypeIndex[building.typeIndex] ?? catalog.buildings[building.typeIndex]?.id;
      const def = catalog.buildings.find((entry) => entry.id === id);
      if (id === undefined) continue;
      next.push({
        id,
        tileX: building.tileX,
        tileY: building.tileY,
        footprintW: def?.footprintW ?? 1,
        footprintH: def?.footprintH ?? 1,
      });
    }
    this.homes = next;
    this.rebuild();
  }

  huts(): readonly VillageHut[] {
    return this.placed;
  }

  update(lodTier: LodTier): void {
    this.mesh.castShadow = this.quality !== "low" && lodTier !== "strategic";
  }

  drawCalls(): number {
    return this.mesh.count > 0 ? 1 : 0;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
  }

  private rebuild(): void {
    this.placed = villageHutsForHomes(this.homes, this.mapView, this.homes);
    const count = Math.min(this.placed.length, MAX_HUTS);
    for (let i = 0; i < count; i++) {
      const hut = this.placed[i];
      if (hut === undefined) continue;
      this.dummy.position.set(hut.tileX + 1, 0, hut.tileY + 1);
      this.dummy.rotation.set(0, hut.yaw, 0);
      this.dummy.scale.setScalar(hut.scale);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = count > 0;
  }
}
