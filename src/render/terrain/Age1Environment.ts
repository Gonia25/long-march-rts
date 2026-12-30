/**
 * Age 1 terrain, water, and instanced scatter. Reads sim tiles / buildings
 * and never writes simulation state.
 */

import * as THREE from "three";
import { usesBillboardImpostors } from "../lod";
import type { GraphicsQualityPreset, LodConfig, LodTier, RenderCatalog, RenderSnapshot } from "../types";
import { buildAge1EnvironmentLayout } from "./envLayout";
import {
  buildFernKit,
  buildGrassKit,
  buildLeafyTreeKit,
  buildPineTreeKit,
  buildReedKit,
  buildRockKit,
  createFoliageMaterial,
  createLeafCardTexture,
  disposeKit,
  fillInstances,
  geometryForLod,
  setFoliageTime,
  type EnvLod,
  type FoliageKit,
} from "./foliage";
import { loadLeafyTreeKit, loadOakTreeKit, loadPineTreeKit, loadStumpKit, buildStumpKit } from "./gltfFoliage";
import { buildSplatMaps } from "./splatMap";
import { bindSplatTextures, createTerrainMaterial, type TerrainMaterialHandles } from "./terrainMaterial";
import { disposeTextureSet, loadTerrainTextures, makeDataTexture, type TerrainTextureSet } from "./textures";
import type { BuildingStamp, DepletedWoodSite, TerrainMapView } from "./types";
import { createWaterLayer, type WaterLayer } from "./water";

interface ScatterBatch {
  kit: FoliageKit;
  mesh: THREE.InstancedMesh;
  material: THREE.MeshLambertMaterial;
  itemsKey: "leafyTrees" | "oakTrees" | "pineTrees" | "rocks" | "ferns" | "grassClumps" | "reeds" | "stumps";
  castShadow: boolean;
}

const MAX_SCATTER = 4096;

function envLod(tier: LodTier, zoomTiles: number, lod: LodConfig): EnvLod {
  if (usesBillboardImpostors(zoomTiles, lod)) return "strategic";
  return tier === "close" ? "close" : "combat";
}

export class Age1Environment {
  readonly group = new THREE.Group();

  private mapWidth: number;
  private mapHeight: number;
  private readonly quality: GraphicsQualityPreset;
  private textures: TerrainTextureSet | null = null;
  private terrainHandles: TerrainMaterialHandles | null = null;
  private terrainMesh: THREE.Mesh | null = null;
  private water: WaterLayer | null = null;
  private splat0: THREE.DataTexture | null = null;
  private splat1: THREE.DataTexture | null = null;
  private heightTex: THREE.DataTexture | null = null;
  private mapView: TerrainMapView | null = null;
  private buildings: BuildingStamp[] = [];
  private dressing: BuildingStamp[] = [];
  private depleted: DepletedWoodSite[] = [];
  private batches: ScatterBatch[] = [];
  private leafyKit: FoliageKit = buildLeafyTreeKit();
  private oakKit: FoliageKit = buildLeafyTreeKit();
  private pineKit: FoliageKit = buildPineTreeKit();
  private stumpKit: FoliageKit = buildStumpKit();
  private readonly dummy = new THREE.Object3D();
  private loaded = false;
  private loadPromise: Promise<void> | null = null;
  private currentLod: EnvLod = "combat";
  private fallback: THREE.Mesh | null = null;

  constructor(mapWidth: number, mapHeight: number, quality: GraphicsQualityPreset) {
    this.mapWidth = Math.max(1, mapWidth);
    this.mapHeight = Math.max(1, mapHeight);
    this.quality = quality;
    this.currentLod = quality === "low" ? "strategic" : "combat";
    this.buildFallback();
  }

  startLoad(): Promise<void> {
    if (this.loadPromise === null) this.loadPromise = this.load();
    return this.loadPromise;
  }

  setMapSize(width: number, height: number): void {
    this.mapWidth = Math.max(1, width);
    this.mapHeight = Math.max(1, height);
    this.rebuildTerrainMesh();
  }

  setMapView(view: TerrainMapView): void {
    this.mapView = {
      width: view.width,
      height: view.height,
      tiles: view.tiles.slice(),
      elevation: view.elevation.slice(),
      occupied: view.occupied.slice(),
    };
    this.mapWidth = view.width;
    this.mapHeight = view.height;
    this.rebuildWorld();
  }

  setDressingStamps(stamps: readonly BuildingStamp[]): void {
    const changed =
      stamps.length !== this.dressing.length ||
      stamps.some((stamp, i) => {
        const prev = this.dressing[i];
        return prev === undefined || prev.tileX !== stamp.tileX || prev.tileY !== stamp.tileY;
      });
    this.dressing = stamps.map((stamp) => ({ ...stamp }));
    if (changed && this.mapView !== null) this.rebuildWorld();
  }

  applySnapshot(snapshot: RenderSnapshot, catalog: RenderCatalog): void {
    const next: BuildingStamp[] = [];
    for (const building of snapshot.buildings) {
      const id = catalog.buildingIdByTypeIndex[building.typeIndex] ?? catalog.buildings[building.typeIndex]?.id;
      const def = catalog.buildings.find((entry) => entry.id === id);
      next.push({
        tileX: building.tileX,
        tileY: building.tileY,
        footprintW: def?.footprintW ?? 1,
        footprintH: def?.footprintH ?? 1,
      });
    }
    const nextDepleted: DepletedWoodSite[] = [];
    for (const site of snapshot.resources) {
      const resource = catalog.resources[site.resourceIndex];
      if (resource?.id === "wood" && site.remaining <= 0) {
        nextDepleted.push({ tileX: site.tileX, tileY: site.tileY });
      }
    }
    const buildingsChanged =
      next.length !== this.buildings.length ||
      next.some((stamp, i) => {
        const prev = this.buildings[i];
        return prev === undefined || prev.tileX !== stamp.tileX || prev.tileY !== stamp.tileY;
      });
    const depletedChanged =
      nextDepleted.length !== this.depleted.length ||
      nextDepleted.some((site, i) => {
        const prev = this.depleted[i];
        return prev === undefined || prev.tileX !== site.tileX || prev.tileY !== site.tileY;
      });
    this.buildings = next;
    this.depleted = nextDepleted;
    if ((buildingsChanged || depletedChanged) && this.mapView !== null) this.rebuildWorld();
  }

  update(timeSec: number, zoomTiles: number, lodTier: LodTier, lod: LodConfig, yawDeg: number): void {
    if (this.terrainHandles !== null) this.terrainHandles.uniforms.uTime.value = timeSec;
    this.water?.update(timeSec);
    const nextLod = this.quality === "low" ? "strategic" : envLod(lodTier, zoomTiles, lod);
    if (nextLod !== this.currentLod) {
      this.currentLod = nextLod;
      this.applyLod();
    }
    for (const batch of this.batches) setFoliageTime(batch.material, timeSec);
    if (nextLod === "strategic") this.orientBillboards(yawDeg);
  }

  drawCalls(): number {
    let calls = this.terrainMesh !== null || this.fallback !== null ? 1 : 0;
    if (this.water !== null) calls += 1;
    for (const batch of this.batches) if (batch.mesh.count > 0) calls += 1;
    return calls;
  }

  dispose(): void {
    this.fallback?.geometry.dispose();
    (this.fallback?.material as THREE.Material | undefined)?.dispose();
    this.terrainMesh?.geometry.dispose();
    this.terrainHandles?.material.dispose();
    this.water?.dispose();
    this.splat0?.dispose();
    this.splat1?.dispose();
    this.heightTex?.dispose();
    if (this.textures !== null) disposeTextureSet(this.textures);
    for (const batch of this.batches) {
      batch.mesh.geometry.dispose();
      batch.material.dispose();
      disposeKit(batch.kit);
    }
  }

  private async load(): Promise<void> {
    const [textures, leafy, oak, pine, stump] = await Promise.all([
      loadTerrainTextures(),
      this.quality === "low" ? Promise.resolve(buildLeafyTreeKit()) : loadLeafyTreeKit(),
      this.quality === "low" ? Promise.resolve(buildLeafyTreeKit()) : loadOakTreeKit(),
      this.quality === "low" ? Promise.resolve(buildPineTreeKit()) : loadPineTreeKit(),
      this.quality === "low" ? Promise.resolve(buildStumpKit()) : loadStumpKit(),
    ]);
    this.textures = textures;
    this.leafyKit = leafy;
    this.oakKit = oak;
    this.pineKit = pine;
    this.stumpKit = stump;
    this.loaded = true;
    this.rebuildTerrainMesh();
    this.rebuildWorld();
  }

  private buildFallback(): void {
    const geo = new THREE.PlaneGeometry(this.mapWidth, this.mapHeight, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshLambertMaterial({ color: 0x5d7a40 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(this.mapWidth * 0.5, 0, this.mapHeight * 0.5);
    mesh.receiveShadow = true;
    this.fallback = mesh;
    this.group.add(mesh);
  }

  private rebuildTerrainMesh(): void {
    if (this.fallback !== null) {
      this.group.remove(this.fallback);
      this.fallback.geometry.dispose();
      (this.fallback.material as THREE.Material).dispose();
      this.fallback = null;
    }
    if (!this.loaded || this.textures === null) {
      this.buildFallback();
      return;
    }
    if (this.terrainMesh !== null) {
      this.group.remove(this.terrainMesh);
      this.terrainMesh.geometry.dispose();
    }
    this.terrainHandles?.material.dispose();
    const segments = this.quality === "low" ? 1 : Math.min(96, Math.max(this.mapWidth, this.mapHeight));
    const geo = new THREE.PlaneGeometry(this.mapWidth, this.mapHeight, segments, segments);
    geo.rotateX(-Math.PI / 2);
    let material: THREE.Material;
    if (this.quality === "low") {
      const grass = this.textures.grassDiff.clone();
      grass.wrapS = THREE.RepeatWrapping;
      grass.wrapT = THREE.RepeatWrapping;
      grass.repeat.set(this.mapWidth * 0.35, this.mapHeight * 0.35);
      grass.needsUpdate = true;
      material = new THREE.MeshLambertMaterial({ map: grass, color: 0xdde8c8 });
      this.terrainHandles = null;
    } else {
      this.terrainHandles = createTerrainMaterial(this.textures, this.mapWidth, this.mapHeight);
      const stub = makeDataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1, 4);
      const stubH = makeDataTexture(new Uint8Array([107]), 1, 1, 1);
      bindSplatTextures(this.terrainHandles, stub, stub, stubH, this.mapWidth, this.mapHeight);
      material = this.terrainHandles.material;
    }
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(this.mapWidth * 0.5, 0, this.mapHeight * 0.5);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    this.terrainMesh = mesh;
    this.group.add(mesh);

    if (this.water !== null) {
      this.group.remove(this.water.mesh);
      this.water.dispose();
      this.water = null;
    }
    if (this.quality !== "low") {
      this.water = createWaterLayer(this.mapWidth, this.mapHeight);
      this.group.add(this.water.mesh);
    }
    this.ensureScatter();
  }

  private ensureScatter(): void {
    if (this.textures === null || this.batches.length > 0) return;
    const add = (
      kit: FoliageKit,
      itemsKey: ScatterBatch["itemsKey"],
      wind: number,
      map: THREE.Texture | undefined,
      castShadow: boolean,
      alphaMap?: THREE.Texture,
    ): void => {
      const material = createFoliageMaterial({
        wind,
        roughness: itemsKey === "rocks" ? 0.78 : 0.88,
        ...(map !== undefined ? { map } : {}),
        ...(alphaMap !== undefined ? { alphaMap } : {}),
      });
      const mesh = new THREE.InstancedMesh(kit.combat.clone(), material, MAX_SCATTER);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.frustumCulled = true;
      mesh.castShadow = castShadow && this.quality !== "low";
      mesh.receiveShadow = true;
      mesh.visible = false;
      this.group.add(mesh);
      this.batches.push({ kit, mesh, material, itemsKey, castShadow });
    };
    const grassAlpha = typeof document !== "undefined" ? createLeafCardTexture("grass") : undefined;
    const fernAlpha = typeof document !== "undefined" ? createLeafCardTexture("fern") : undefined;
    const reedAlpha = typeof document !== "undefined" ? createLeafCardTexture("reed") : undefined;
    const wind = this.quality === "low" ? 0 : 1;
    add(this.leafyKit, "leafyTrees", 0.055 * wind, undefined, true);
    add(this.oakKit, "oakTrees", 0.05 * wind, undefined, true);
    add(this.pineKit, "pineTrees", 0.035 * wind, undefined, true);
    add(buildRockKit(), "rocks", 0, this.textures.rockMeshDiff, true);
    add(buildFernKit(), "ferns", 0.08 * wind, undefined, false, fernAlpha);
    add(buildGrassKit(), "grassClumps", 0.1 * wind, undefined, false, grassAlpha);
    add(buildReedKit(), "reeds", 0.07 * wind, undefined, false, reedAlpha);
    add(this.stumpKit, "stumps", 0, undefined, true);
  }

  private rebuildWorld(): void {
    if (!this.loaded || this.mapView === null) return;
    if (this.terrainMesh === null) this.rebuildTerrainMesh();
    if (this.quality === "low") {
      for (const batch of this.batches) fillInstances(batch.mesh, [], this.dummy);
      return;
    }
    const wearStamps = [...this.buildings, ...this.dressing];
    const maps = buildSplatMaps(this.mapView, wearStamps);
    const layout = buildAge1EnvironmentLayout(this.mapView, wearStamps, this.depleted);
    // Bake localized penumbrae into the existing AO channel.
    const scale = maps.width / this.mapView.width;
    const shade = (x: number, z: number, radius: number, strength: number): void => {
      const r = radius * scale, ix=x*scale, iy=z*scale;
      for(let y=Math.max(0, Math.floor(iy-r)); y<=Math.min(maps.height-1,iy+r); y++) {
        for(let xx=Math.max(0, Math.floor(ix-r)); xx<=Math.min(maps.width-1,ix+r); xx++) {
          const d2 = ((xx+.5-ix)**2+(y+.5-iy)**2)/(r*r);
          if(d2>=1) continue;
          const i = 4*(y*maps.width+xx)+3;
          maps.splat1[i]=Math.round((maps.splat1[i] ?? 235)*(1-strength*(1-d2)**2));
        }
      }
    };
    for(const s of wearStamps) {
      const x=s.tileX+s.footprintW*.5, z=s.tileY+s.footprintH*.5;
      const r=Math.max(s.footprintW,s.footprintH)*.5;
      shade(x,z,r*1.50+.32,.94);
      shade(x-.26,z-.18,r*1.14+.24,.82);
    }
    for(const tree of [...layout.pineTrees,...layout.leafyTrees,...layout.oakTrees]) {
      shade(tree.x,tree.z,tree.scale*1.38,.55);
      shade(tree.x,tree.z,tree.scale*.50,.94);
    }
    for(const rock of layout.rocks) shade(rock.x,rock.z,rock.scale*.95,.80);
    this.splat0?.dispose();
    this.splat1?.dispose();
    this.heightTex?.dispose();
    this.splat0 = makeDataTexture(maps.splat0, maps.width, maps.height, 4);
    this.splat1 = makeDataTexture(maps.splat1, maps.width, maps.height, 4);
    this.heightTex = makeDataTexture(maps.heightMap, maps.width, maps.height, 1);
    if (this.terrainHandles !== null) {
      bindSplatTextures(this.terrainHandles, this.splat0, this.splat1, this.heightTex, this.mapView.width, this.mapView.height);
    }
    this.water?.setMaps(this.splat1, this.mapView.width, this.mapView.height);

    for (const batch of this.batches) {
      fillInstances(batch.mesh, layout[batch.itemsKey], this.dummy);
    }
    this.applyLod();
  }

  private applyLod(): void {
    for (const batch of this.batches) {
      const source = geometryForLod(batch.kit, this.currentLod);
      if (batch.mesh.geometry.getAttribute("position").count !== source.getAttribute("position").count) {
        batch.mesh.geometry.dispose();
        batch.mesh.geometry = source.clone();
      }
      batch.mesh.castShadow = batch.castShadow && this.currentLod !== "strategic" && this.quality !== "low";
    }
  }

  private orientBillboards(yawDeg: number): void {
    const yaw = THREE.MathUtils.degToRad(yawDeg);
    for (const batch of this.batches) {
      if (batch.itemsKey === "rocks" || batch.itemsKey === "stumps") continue;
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
}
