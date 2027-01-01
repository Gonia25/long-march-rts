import { isHerdSite } from "../../../sim/world/siteDisplay";
import { shelterShadows } from "../shelter";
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
  buildStonePileKit,
  disposePropKit,
  propGeometryForLod,
  type PropKit,
} from "./meshes";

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

  private dirty = false;

  bakedLayout(): Age1PropLayout | undefined {
    if (this.dirty) this.rebuild();
    return this.layout;
  }

  updateTiles(changes:readonly number[]):void {
    const view=this.mapView;
    if(!view || !changes.length) return;
    for (let i=0; i<changes.length; i+=3) {
      const tile = changes[i]!;
      if (view.tiles[tile] === changes[i+1] && view.occupied[tile] === changes[i+2]) continue;
      view.tiles[tile] = changes[i+1]!;
      view.occupied[tile] = changes[i+2]!;
      this.dirty = true;
    }
  }
  private currentLod: PropLod = "combat";

  constructor(quality: GraphicsQualityPreset, private readonly craft?: THREE.ShaderMaterial) {
    this.quality = quality;
    this.currentLod = "combat";
    this.buildBatches();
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
    this.dirty = true;
  }

  applySnapshot(snapshot: RenderSnapshot, catalog: RenderCatalog): void {
    let changed=false, buildingCount=0, resourceCount=0;
    // Preserve the first matching catalog entry, as the original find did;
    // large cities avoid scanning the full 18-age catalog for every building.
    const defs=snapshot.buildings.length>=128?new Map<string,RenderCatalog["buildings"][number]>():undefined;
    if(defs)for(let i=catalog.buildings.length-1;i>=0;i--){
      const def=catalog.buildings[i]!;defs.set(def.id,def);
    }
    for (const building of snapshot.buildings) {
      const id = catalog.buildingIdByTypeIndex[building.typeIndex] ?? catalog.buildings[building.typeIndex]?.id;
      if (id === undefined) continue;
      const def=defs?defs.get(id):catalog.buildings.find(entry=>entry.id===id);
      const footprintW=def?.footprintW??1, footprintH=def?.footprintH??1;
      const prev=this.buildings[buildingCount];
      const civic=((id==="home_base"||id==="dwelling")&&(building.ownerAge??1)>=4) ||
        ((id==="timber_yard"||id==="granary_silo")&&(building.ownerAge??1)>=9);
      const placementChanged=!prev||prev.tileX!==building.tileX||prev.tileY!==building.tileY||prev.id!==id||prev.owner!==building.owner||!!prev.civic!==civic;
      if(placementChanged||prev.footprintW!==footprintW||prev.footprintH!==footprintH){
        this.buildings[buildingCount]={id,tileX:building.tileX,tileY:building.tileY,footprintW,footprintH,owner:building.owner,...(civic?{civic:true as const}:{})};
      }
      if(placementChanged)changed=true;
      buildingCount++;
    }
    // Wood is represented by the woodland mask. Retain the immutable copy
    // of each accepted resource placement while stocks/counts change, instead
    // of allocating a filtered list and one object per site every tick.
    for(const site of snapshot.resources){
      if(site.resourceIndex===2||isHerdSite(site.siteKind)||site.siteKind===8||site.siteKind===9||!(site.remaining>0))continue;
      const prev=this.resources[resourceCount];
      if(!prev||prev.resourceIndex!==site.resourceIndex||prev.tileX!==site.tileX||prev.tileY!==site.tileY){
        this.resources[resourceCount]={resourceIndex:site.resourceIndex,tileX:site.tileX,tileY:site.tileY};
        changed=true;
      }
      resourceCount++;
    }
    if(this.buildings.length!==buildingCount){this.buildings.length=buildingCount;changed=true;}
    if(this.resources.length!==resourceCount){this.resources.length=resourceCount;changed=true;}
    if (changed || this.dirty) this.rebuild();
  }

  update(zoomTiles: number, lodTier: LodTier, lod: LodConfig, yawDeg: number, camera?: THREE.Camera): void {
    if (this.dirty) this.rebuild();
    const nextLod = toLod(lodTier, zoomTiles, lod);
    if (nextLod !== this.currentLod) {
      this.currentLod = nextLod;
      this.applyLod();
    }
    for (const batch of this.batches) {
      const right = batch.material.userData.right as { value: THREE.Vector3 } | undefined;
      if (right) {
        const yaw = THREE.MathUtils.degToRad(yawDeg);
        right.value.set(Math.cos(yaw), 0, -Math.sin(yaw));
      }
      const items = batch.window.update(camera, 1.6, 1.5, batch.mesh.castShadow);
      if (items) this.fill(batch.mesh, items);
    }
  }

  drawCalls(): number {
    let calls = 0;
    for (const batch of this.batches) if (batch.mesh.count > 0) calls += 1;
    return calls;
  }

  dispose(): void {
    for (const batch of this.batches) {
      batch.mesh.customDepthMaterial?.dispose();
      batch.material.map?.dispose();
      batch.material.dispose();
      batch.mesh.dispose();
      disposePropKit(batch.kit);
    }
    this.batches = [];
    this.group.clear();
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
    disposePropKit(batch.kit);
    batch.material = color;
    batch.mesh.material = color;
    batch.mesh.customDepthMaterial = depth;
    batch.kit = canopyKit(1.17, .28);
    batch.mesh.geometry = batch.kit.close;
    batch.mesh.computeBoundingSphere();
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
      const mesh = new THREE.InstancedMesh(kit.combat, worked ? this.craft! : material, MAX_INSTANCES);
      if (worked && key==="palisades") shelterShadows(mesh);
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
    // Rocks and small plants are drawn by the environment's three
    // existing batches, sharing their textures, movement and lighting.
  }

  private rebuild(): void {
    if (this.mapView === null) return;
    this.dirty = false;
    const layout = this.layout = buildAge1PropLayout(this.mapView, this.buildings, this.resources);
    for (const batch of this.batches) batch.window.set(layout[batch.key]);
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
    if (count) {
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, count * mesh.instanceMatrix.itemSize);
      mesh.instanceMatrix.needsUpdate = true;
    }
    mesh.computeBoundingSphere();
    mesh.visible = count > 0;
  }

  private applyLod(): void {
    for (const batch of this.batches) {
      // The kit owns its immutable buffers. Swap references on zoom rather
      // than copying each prop and uploading duplicate GPU buffers.
      const detailed = this.currentLod === "close" && (this.quality !== "low" || batch.key === "berryBushes");
      const source = propGeometryForLod(batch.kit, detailed ? "close" : "combat");
      if (batch.mesh.geometry !== source) {
        batch.mesh.geometry = source;
        batch.mesh.computeBoundingSphere();
      }
      batch.mesh.castShadow = batch.castShadow && this.currentLod !== "strategic" && this.quality !== "low";
    }
  }

  tick(timeSec: number): void {
    for (const batch of this.batches) {
      const uniform = batch.material.userData.uTime as { value: number } | undefined;
      if (uniform !== undefined) uniform.value = timeSec;
    }
  }
}
