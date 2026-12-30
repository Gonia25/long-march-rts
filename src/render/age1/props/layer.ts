import { isHerdSite } from "../../../sim/world/siteDisplay";
import { timberKit } from "../supplies";
import { canopyKit, canopyMaterials, loadCanopyAtlas } from "../../terrain/canopy";
import { ScatterWindow } from "../../terrain/scatterWindow";
/**
 * Instanced Age 1 settlement props. Reads snapshots / tiles; never writes sim state.
 */

import * as THREE from "three";
import { usesBillboardImpostors } from "../../lod";
import type { GraphicsQualityPreset, LodConfig, LodTier, RenderCatalog, RenderSnapshot } from "../../types";
import type { TerrainMapView } from "../../terrain/types";
import {
  buildAge1PropLayout,
  type Age1PropLayout,
  type PropBuilding,
  type PropInstance,
  type PropResource,
} from "./layout";
import {
  buildBerryBushKit,
  buildHideRackKit,
  buildLogPileKit,
  buildPalisadeKit,
  buildPropFernKit,
  buildPropGrassKit,
  buildPropRockKit,
  buildStonePileKit,
  disposePropKit,
  propGeometryForLod,
  type PropKit,
} from "./meshes";
import { loadPipelineGeometry } from "../pipelineGeom";

type PropLod = "close" | "combat" | "strategic";
type PropKey = keyof Age1PropLayout;

interface PropBatch {
  window: ScatterWindow<PropInstance>;
  key: PropKey;
  kit: PropKit;
  mesh: THREE.InstancedMesh;
  material: THREE.MeshLambertMaterial | THREE.MeshBasicMaterial;
  castShadow: boolean;
}

const MAX_INSTANCES = 1024;

function toLod(tier: LodTier, zoomTiles: number, lod: LodConfig): PropLod {
  if (usesBillboardImpostors(zoomTiles, lod)) return "strategic";
  return tier === "close" ? "close" : "combat";
}

export class Age1PropsLayer {
  readonly group = new THREE.Group();

  private readonly quality: GraphicsQualityPreset;
  private readonly dummy = new THREE.Object3D();
  private batches: PropBatch[] = [];
  private mapView: TerrainMapView | null = null;
  private buildings: PropBuilding[] = [];
  private resources: PropResource[] = [];
  private layout?: Age1PropLayout;

  bakedLayout():Age1PropLayout|undefined {return this.layout;}

  updateTiles(changes:readonly number[]):void {
    const view=this.mapView;
    if(!view || !changes.length) return;
    for(let i=0;i<changes.length;i+=3){
      view.tiles[changes[i]!]=changes[i+1]!;
      view.occupied[changes[i]!]=changes[i+2]!;
    }
    this.rebuild();
  }
  private currentLod: PropLod = "combat";

  constructor(quality: GraphicsQualityPreset, private readonly craft?: THREE.ShaderMaterial) {
    this.quality = quality;
    this.currentLod = "combat";
    this.buildBatches();
    void this.loadPipelineKits();
    void this.loadBerries();
  }

  setMapView(view: TerrainMapView): void {
    this.mapView = {
      width: view.width,
      height: view.height,
      tiles: view.tiles.slice(),
      elevation: view.elevation.slice(),
      occupied: view.occupied.slice(),
    };
    this.rebuild();
  }

  applySnapshot(snapshot: RenderSnapshot, catalog: RenderCatalog): void {
    const nextBuildings: PropBuilding[] = [];
    for (const building of snapshot.buildings) {
      const id = catalog.buildingIdByTypeIndex[building.typeIndex] ?? catalog.buildings[building.typeIndex]?.id;
      const def = catalog.buildings.find((entry) => entry.id === id);
      if (id === undefined) continue;
      nextBuildings.push({
        id,
        tileX: building.tileX,
        tileY: building.tileY,
        footprintW: def?.footprintW ?? 1,
        footprintH: def?.footprintH ?? 1,
        owner: building.owner,
      });
    }
    const nextResources: PropResource[] = snapshot.resources.filter((r) => !isHerdSite(r.siteKind) && r.siteKind !== 8 && r.siteKind!==9 && r.remaining>0).map((site) => ({
      resourceIndex: site.resourceIndex,
      tileX: site.tileX,
      tileY: site.tileY,
    }));
    const changed =
      nextBuildings.length !== this.buildings.length ||
      nextResources.length !== this.resources.length ||
      nextResources.some((r,i) => r.resourceIndex!==this.resources[i]?.resourceIndex || r.tileX!==this.resources[i]?.tileX || r.tileY!==this.resources[i]?.tileY) ||
      nextBuildings.some((stamp, i) => {
        const prev = this.buildings[i];
        return prev === undefined || prev.tileX !== stamp.tileX || prev.tileY !== stamp.tileY || prev.id !== stamp.id;
      });
    this.buildings = nextBuildings;
    this.resources = nextResources;
    if (changed) this.rebuild();
  }

  update(zoomTiles: number, lodTier: LodTier, lod: LodConfig, yawDeg: number, camera?: THREE.Camera): void {
    const nextLod = toLod(lodTier, zoomTiles, lod);
    if (nextLod !== this.currentLod) {
      this.currentLod = nextLod;
      this.applyLod();
    }
    if (camera) for (const batch of this.batches) {
      const right = batch.material.userData.right as { value: THREE.Vector3 } | undefined;
      if (right) {
        const yaw = THREE.MathUtils.degToRad(yawDeg);
        right.value.set(Math.cos(yaw), 0, -Math.sin(yaw));
      }
      const items = batch.window.update(camera, 1.6, 1.5, batch.mesh.castShadow);
      if (items) this.fill(batch.mesh, items);
    }
    if (nextLod === "strategic") this.orientBillboards(yawDeg);
  }

  drawCalls(): number {
    let calls = 0;
    for (const batch of this.batches) if (batch.mesh.count > 0) calls += 1;
    return calls;
  }

  dispose(): void {
    for (const batch of this.batches) {
      batch.mesh.geometry.dispose();
      batch.mesh.customDepthMaterial?.dispose();
      batch.material.map?.dispose();
      batch.material.dispose();
      batch.mesh.dispose();
      disposePropKit(batch.kit);
    }
    this.batches = [];
  }

  // The untextured mesh stays available while loading and on decode failure.
  // Bake the very small berries and leaves together, retaining a cutout shadow.
  private async loadBerries(): Promise<void> {
    if (typeof window === "undefined") return;
    const atlas = await loadCanopyAtlas("hearth_berries");
    if (!atlas) return;
    const batch = this.batches.find(b => b.key === "berryBushes");
    if (!batch) { atlas.dispose(); return; }
    const { color, depth } = canopyMaterials(atlas, batch.key, this.quality === "low" ? 0 : .012);
    batch.material.dispose();
    batch.mesh.geometry.dispose();
    disposePropKit(batch.kit);
    batch.material = color;
    batch.mesh.material = color;
    batch.mesh.customDepthMaterial = depth;
    batch.kit = canopyKit(1.17, .28);
    batch.mesh.geometry = batch.kit.close.clone();
    batch.mesh.computeBoundingSphere();
  }

  private async loadPipelineKits(): Promise<void> {
    if (typeof window === "undefined") return;
    const swaps: Array<{ key: PropKey; id: string; height: number; color: number }> = [
      { key: "palisades", id: "fence_simple", height: 1.25, color: 0x6b4423 },
      { key: "logPiles", id: "log_stack", height: 0.72, color: 0x6b4423 },
      { key: "stonePiles", id: "rock_large", height: 0.62, color: 0x8a8680 },
      { key: "berryBushes", id: "plant_bush_detailed", height: 0.78, color: 0x3d7a32 },
      { key: "rocks", id: "rock_medium", height: 0.55, color: 0x8a8680 },
    ];
    for (const swap of swaps) {
      if (["palisades","logPiles","stonePiles","berryBushes"].includes(swap.key)) continue;
      try {
        const close = await loadPipelineGeometry(swap.id, "close", swap.height, swap.color);
        const combat = await loadPipelineGeometry(swap.id, "combat", swap.height, swap.color);
        const batch = this.batches.find((entry) => entry.key === swap.key);
        if (batch === undefined) continue;
        disposePropKit(batch.kit);
        batch.kit = { close, combat, strategic: combat.clone() };
        batch.mesh.geometry.dispose();
        batch.mesh.geometry = propGeometryForLod(batch.kit, this.currentLod).clone();
        batch.material.vertexColors = true;
        batch.material.color.setHex(0xffffff);
        batch.material.needsUpdate = true;
      } catch (error) {
        console.warn(`Age 1 pipeline prop ${swap.id} failed; keeping procedural kit`, error);
      }
    }
  }

  private buildBatches(): void {
    const add = (key: PropKey, kit: PropKit, castShadow: boolean, wind: boolean): void => {
      const material = new THREE.MeshLambertMaterial({
        color: 0xffffff,
        vertexColors: true,
        side: THREE.DoubleSide,
      });
      if (wind && this.quality !== "low") {
        const timeUniform = { value: 0 };
        material.userData.uTime = timeUniform;
        material.onBeforeCompile = (shader) => {
          shader.uniforms.uTime = timeUniform;
          shader.vertexShader = shader.vertexShader.replace(
            "#include <common>",
            "#include <common>\nuniform float uTime;",
          );
          shader.vertexShader = shader.vertexShader.replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>
            #ifdef USE_INSTANCING
              vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
            #else
              vec3 instPos = vec3(0.0);
            #endif
            float sway = sin(uTime * 1.4 + instPos.x * 0.4 + instPos.z * 0.3) * 0.06 * max(transformed.y, 0.0);
            transformed.x += sway;`,
          );
        };
      }
      const worked = this.craft && ["palisades","logPiles","stonePiles","hideRacks"].includes(key);
      const mesh = new THREE.InstancedMesh(kit.combat.clone(), worked ? this.craft! : material, MAX_INSTANCES);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.frustumCulled = true;
      mesh.castShadow = castShadow && this.quality !== "low";
      mesh.receiveShadow = true;
      mesh.visible = false;
      this.group.add(mesh);
      this.batches.push({ key, kit, mesh, material, castShadow, window: new ScatterWindow() });
    };
    add("palisades", this.craft ? timberKit("palisades") : buildPalisadeKit(), true, false);
    add("logPiles", this.craft ? timberKit("logPiles") : buildLogPileKit(), true, false);
    add("stonePiles", this.craft ? timberKit("stonePiles") : buildStonePileKit(), true, false);
    add("berryBushes", buildBerryBushKit(), true, true);
    add("hideRacks", this.craft ? timberKit("hideRacks") : buildHideRackKit(), true, false);
    add("rocks", buildPropRockKit(), true, false);
    add("ferns", buildPropFernKit(), false, true);
    add("grassTufts", buildPropGrassKit(), false, true);
  }

  private rebuild(): void {
    if (this.mapView === null) return;
    const layout = this.layout = buildAge1PropLayout(this.mapView, this.buildings, this.resources);
    for (const batch of this.batches) {
      const limited = this.quality === "low" && (batch.key === "grassTufts" || batch.key === "ferns");
      const items = limited ? layout[batch.key].slice(0, 48) : layout[batch.key];
      batch.window.set(items);
      this.fill(batch.mesh, items);
    }
    this.applyLod();
  }

  private fill(mesh: THREE.InstancedMesh, items: readonly PropInstance[]): void {
    const count = Math.min(items.length, mesh.instanceMatrix.count);
    for (let i = 0; i < count; i++) {
      const item = items[i];
      if (item === undefined) continue;
      this.dummy.position.set(item.x, .04, item.z);
      this.dummy.rotation.set(0, item.yaw, 0);
      this.dummy.scale.setScalar(item.scale);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.visible = count > 0;
  }

  private applyLod(): void {
    for (const batch of this.batches) {
      const sculpted = ["palisades", "logPiles", "stonePiles", "berryBushes", "hideRacks"].includes(batch.key);
      const source = propGeometryForLod(batch.kit, sculpted && this.currentLod === "strategic" ? "combat" : this.currentLod);
      if (batch.mesh.geometry.getAttribute("position").count !== source.getAttribute("position").count) {
        batch.mesh.geometry.dispose();
        batch.mesh.geometry = source.clone();
      }
      batch.mesh.castShadow = batch.castShadow && this.currentLod !== "strategic" && this.quality !== "low" && (batch.key !== "rocks" || this.quality === "high");
    }
  }

  private orientBillboards(yawDeg: number): void {
    const yaw = THREE.MathUtils.degToRad(yawDeg);
    for (const batch of this.batches) {
      if (batch.key !== "grassTufts" && batch.key !== "ferns") continue;
      for (let i = 0; i < batch.mesh.count; i++) {
        batch.mesh.getMatrixAt(i, this.dummy.matrix);
        this.dummy.matrix.decompose(this.dummy.position, this.dummy.quaternion, this.dummy.scale);
        this.dummy.rotation.set(0, yaw, 0);
        this.dummy.updateMatrix();
        batch.mesh.setMatrixAt(i, this.dummy.matrix);
      }
      batch.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  tick(timeSec: number): void {
    for (const batch of this.batches) {
      const uniform = batch.material.userData.uTime as { value: number } | undefined;
      if (uniform !== undefined) uniform.value = timeSec;
    }
  }
}
