/**
 * Instanced visual thatched huts around the starting lodge.
 * Uses the Age 1 dwelling kit; never creates sim buildings.
 */

import * as THREE from "three";
import type { GraphicsQualityPreset, LodTier, RenderCatalog, RenderSnapshot } from "../types";
import type { TerrainMapView } from "../terrain/types";
import { buildAge1BuildingKit } from "./buildings";
import { villageHutsForHomes, type VillageHome, type VillageHut } from "./villageLayout";

import { writeInstanceTeamColors } from "../shaders";
import { ScatterWindow } from "../terrain/scatterWindow";
type Placed = VillageHut & {x:number;z:number};
const MAX_HUTS = 64;

export class VillageDressingLayer {
  readonly group = new THREE.Group();

  private readonly window = new ScatterWindow<Placed>();
  private readonly colors = new THREE.InstancedBufferAttribute(new Float32Array(MAX_HUTS*3),3);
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
    geo.setAttribute("instanceTeamColor", this.colors);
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
        id, owner: building.owner,
        tileX: building.tileX,
        tileY: building.tileY,
        footprintW: def?.footprintW ?? 1,
        footprintH: def?.footprintH ?? 1,
      });
    }
    if (next.length===this.homes.length && next.every((h,i) => {
      const old=this.homes[i]!;
      return h.owner===old.owner && h.id===old.id && h.tileX===old.tileX && h.tileY===old.tileY;
    })) return;
    this.homes = next;
    this.rebuild();
  }

  huts(): readonly VillageHut[] {
    return this.placed;
  }

  update(lodTier: LodTier, camera?: THREE.Camera): void {
    this.mesh.castShadow = this.quality !== "low" && lodTier !== "strategic";
    if(camera) {
      const visible=this.window.update(camera,1.72,2.68,this.mesh.castShadow);
      if(visible) this.fill(visible);
    }
  }

  drawCalls(): number {
    return this.mesh.count > 0 ? 1 : 0;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }

  private rebuild(): void {
    this.placed = villageHutsForHomes(this.homes, this.mapView, this.homes);
    this.window.set(this.placed.map(h=>({...h,x:h.tileX+1,z:h.tileY+1})));
    this.fill(this.placed);
  }

  private fill(visible: readonly VillageHut[]): void {
    const count = Math.min(visible.length, MAX_HUTS);
    writeInstanceTeamColors(this.colors,visible.slice(0,count).map(h=>h.owner??0));
    for (let i = 0; i < count; i++) {
      const hut = visible[i];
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
