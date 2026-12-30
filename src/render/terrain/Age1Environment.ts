/**
 * Age 1 terrain, water, and instanced scatter. Reads sim tiles / buildings
 * and never writes simulation state.
 */

import * as THREE from "three";
import { usesBillboardImpostors } from "../lod";
import type { GraphicsQualityPreset, LodConfig, LodTier, RenderCatalog, RenderSnapshot } from "../types";
import { buildAge1PropLayout, type Age1PropLayout, type PropBuilding } from "../age1/props/layout";
import { CanopyCover, canopyKit, canopyMaterials, loadCanopyAtlas } from "./canopy";
import { paintUndergrowth, plantKit, plantMaterial, type GroundPlant } from "./undergrowth";
import { FellingLayer } from "./felling";
import { ScatterWindow } from "./scatterWindow";
import { buildAge1EnvironmentLayout } from "./envLayout";
import {
  buildFernKit,
  buildGrassKit,
  buildLeafyTreeKit,
  buildPineTreeKit,
  buildReedKit,
  buildRockKit,
  createFoliageMaterial,
  disposeKit,
  fillInstances,
  geometryForLod,
  setFoliageTime,
  type EnvLod,
  type FoliageKit,
} from "./foliage";
import { loadLeafyTreeKit, loadOakTreeKit, loadPineTreeKit, loadStumpKit, buildStumpKit } from "./gltfFoliage";
import { bakeGroundContact } from "./groundContact";
import { lightGround } from "./lightGround";
import { buildSplatMaps } from "./splatMap";
import { bindSplatTextures, createTerrainMaterial, type TerrainMaterialHandles } from "./terrainMaterial";
import { disposeTextureSet, loadTerrainTextures, makeDataTexture, type TerrainTextureSet } from "./textures";
import type { BuildingStamp, DepletedWoodSite, ScatterInstance, SplatMaps, TerrainMapView } from "./types";
import { createWaterLayer, type WaterLayer } from "./water";

type Structure = BuildingStamp & PropBuilding;

interface ScatterBatch {
  window: ScatterWindow<ScatterInstance>;
  kit: FoliageKit;
  mesh: THREE.InstancedMesh;
  material: THREE.Material;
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
  private readonly felling=new FellingLayer(this.group);
  onTimberImpact?: (x:number,z:number)=>void;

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
  private propLayout?:Age1PropLayout;

  setPropLayout(layout?:Age1PropLayout):void {
    if(!layout || layout===this.propLayout)return;
    this.propLayout=layout;
    if(this.ground)this.ground.props=layout;
    this.markWorldDirty(false);
  }
  private rebuildPending = false;
  private ground: { maps: SplatMaps; ambient: Uint8Array; props: Age1PropLayout } | null = null;
  private buildings: Structure[] = [];
  private dressing: BuildingStamp[] = [];
  private depleted: DepletedWoodSite[] = [];
  private batches: ScatterBatch[] = [];
  private leafyKit: FoliageKit = buildLeafyTreeKit();
  private oakKit: FoliageKit = buildLeafyTreeKit();
  private pineKit: FoliageKit = buildPineTreeKit();
  private stumpKit: FoliageKit = buildStumpKit();
  private readonly dummy = new THREE.Object3D();
  private canopy: THREE.Texture | undefined;
  private plants: THREE.CanvasTexture | undefined;
  private readonly cover = new CanopyCover();
  private coverTime = 0;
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
    this.markWorldDirty(true);
  }

  setMapView(view: TerrainMapView): void {
    this.depleted=[];
    this.mapView = {
      width: view.width,
      height: view.height,
      tiles: view.tiles.slice(),
      elevation: view.elevation.slice(),
      occupied: view.occupied.slice(),
    };
    this.mapWidth = view.width;
    this.mapHeight = view.height;
    this.markWorldDirty(true);
  }

  updateTiles(changes: readonly number[],known?:Uint8Array): void {
    const view=this.mapView;
    if (!view) return;
    let chopped=false;
    for (let k=0;k<changes.length;k+=3) {
      const i=changes[k]!;
      if (view.tiles[i]===3 && changes[k+1]!==3) {
        const tileX=i%view.width,tileY=Math.floor(i/view.width);
        if(known?.[i]===2 && this.canopy) {
          for(const batch of this.batches) {
            if(batch.itemsKey.endsWith("Trees") && this.felling.start(batch.mesh,tileX,tileY))break;
          }
        }
        this.depleted.push({tileX,tileY});
        chopped=true;
      }
      view.tiles[i]=changes[k+1]!;
      view.occupied[i]=changes[k+2]!;
    }
    if (chopped) this.markWorldDirty(false);
  }

  setDressingStamps(stamps: readonly BuildingStamp[]): void {
    const changed =
      stamps.length !== this.dressing.length ||
      stamps.some((stamp, i) => {
        const prev = this.dressing[i];
        return !prev || prev.tileX !== stamp.tileX || prev.tileY !== stamp.tileY ||
          prev.yaw !== stamp.yaw || prev.footprintW !== stamp.footprintW || prev.footprintH !== stamp.footprintH;
      });
    if (!changed) return;
    this.dressing = stamps.map((stamp) => ({ ...stamp }));
    this.markWorldDirty(true);
  }

  applySnapshot(snapshot: RenderSnapshot, catalog: RenderCatalog): void {
    const next: Structure[] = [];
    for (const building of snapshot.buildings) {
      const id = catalog.buildingIdByTypeIndex[building.typeIndex] ?? catalog.buildings[building.typeIndex]?.id;
      const def = catalog.buildings.find((entry) => entry.id === id);
      next.push({
        tileX: building.tileX,
        id: id ?? "",
        owner: building.owner,
        centralHearth: id === "home_base",
        yaw: id === "home_base" ? .79 : 0,
        tileY: building.tileY,
        footprintW: def?.footprintW ?? 1,
        footprintH: def?.footprintH ?? 1,
      });
    }
    const buildingsChanged =
      next.length !== this.buildings.length ||
      next.some((stamp, i) => {
        const prev = this.buildings[i];
        return !prev || prev.id !== stamp.id || prev.owner !== stamp.owner || prev.tileX !== stamp.tileX || prev.tileY !== stamp.tileY ||
          prev.yaw !== stamp.yaw || prev.footprintW !== stamp.footprintW || prev.footprintH !== stamp.footprintH;
      });
    this.buildings = next;
    if (buildingsChanged) this.markWorldDirty(true);
  }

  update(timeSec: number, zoomTiles: number, lodTier: LodTier, lod: LodConfig, yawDeg: number, camera?: THREE.Camera, actors?: Iterable<{ x: number; z: number }>): void {
    if (this.rebuildPending) this.rebuildWorld();
    this.water?.update(timeSec);
    const nextLod = this.quality === "low" ? "strategic" : envLod(lodTier, zoomTiles, lod);
    if (nextLod !== this.currentLod) {
      this.currentLod = nextLod;
      this.applyLod();
    }
    const dt = Math.max(0, timeSec - this.coverTime);
    this.coverTime = timeSec;
    this.felling.step(dt,this.onTimberImpact);
    this.cover.reset(THREE.MathUtils.degToRad(yawDeg));
    if (actors) for (const actor of actors) this.cover.add(actor.x, actor.z);
    for (const batch of this.batches) {
      setFoliageTime(batch.material, timeSec);
      const right = batch.material.userData.right as { value: THREE.Vector3 } | undefined;
      const yaw = THREE.MathUtils.degToRad(yawDeg);
      right?.value.set(Math.cos(yaw), 0, -Math.sin(yaw));
      if (!camera) continue;
      const tree = batch.itemsKey.endsWith("Trees");
      const items = batch.window.update(camera, tree ? 2.45 : 1.15, tree ? 3.3 : 1, batch.mesh.castShadow);
      if (items) fillInstances(batch.mesh, items, this.dummy);
      if (tree && this.canopy) this.cover.update(batch.mesh, !!items, dt);
    }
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
    this.felling.dispose();
    this.canopy?.dispose();
    this.plants?.dispose();
    this.splat0?.dispose();
    this.splat1?.dispose();
    this.heightTex?.dispose();
    if (this.textures !== null) disposeTextureSet(this.textures);
    for (const batch of this.batches) {
      batch.mesh.geometry.dispose();
      batch.material.dispose();
      batch.mesh.customDepthMaterial?.dispose();
      batch.mesh.dispose();
      disposeKit(batch.kit);
    }
  }

  private async load(): Promise<void> {
    const light = this.quality === "low";
    const [textures, canopy, stump] = await Promise.all([
      loadTerrainTextures(),
      loadCanopyAtlas(),
      light ? buildStumpKit() : loadStumpKit(),
    ]);
    this.canopy = canopy;
    const [leafy, oak, pine] = canopy
      ? [canopyKit(), canopyKit(), canopyKit()] as const
      : light
        ? [this.leafyKit, this.oakKit, this.pineKit] as const
        : await Promise.all([loadLeafyTreeKit(), loadOakTreeKit(), loadPineTreeKit()]);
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
      this.water = createWaterLayer(this.mapWidth, this.mapHeight, this.textures.field);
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
      plant?: GroundPlant,
    ): void => {
      const cards = this.canopy && itemsKey.endsWith("Trees") ? canopyMaterials(this.canopy, itemsKey, wind) : undefined;
      const cover = plant && this.plants ? plantMaterial(plant, this.plants) : undefined;
      const material = cover ?? cards?.color ?? createFoliageMaterial({
        wind,
        roughness: itemsKey === "rocks" ? 0.78 : 0.88,
        ...(map !== undefined ? { map } : {}),
      });
      const mesh = new THREE.InstancedMesh(kit.combat.clone(), material, MAX_SCATTER);
      if (cards) { mesh.customDepthMaterial = cards.depth; mesh.renderOrder = 2; }
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.frustumCulled = true;
      mesh.castShadow = castShadow && this.quality !== "low";
      mesh.receiveShadow = true;
      mesh.visible = false;
      this.group.add(mesh);
      this.batches.push({ kit, mesh, material, itemsKey, castShadow, window: new ScatterWindow() });
    };
    this.plants = this.quality === "low" ? undefined : paintUndergrowth();
    const wind = this.quality === "low" ? 0 : 1;
    add(this.leafyKit, "leafyTrees", 0.055 * wind, undefined, true);
    add(this.oakKit, "oakTrees", 0.05 * wind, undefined, true);
    add(this.pineKit, "pineTrees", 0.035 * wind, undefined, true);
    add(buildRockKit(), "rocks", 0, this.textures.rockMeshDiff, true);
    add(this.plants ? plantKit("ferns") : buildFernKit(), "ferns", .08 * wind, undefined, false, "ferns");
    add(this.plants ? plantKit("grassClumps") : buildGrassKit(), "grassClumps", .1 * wind, undefined, false, "grassClumps");
    add(this.plants ? plantKit("reeds") : buildReedKit(), "reeds", .07 * wind, undefined, false, "reeds");
    add(this.stumpKit, "stumps", 0, undefined, true);
  }

  // Simulation buildings and decorative huts arrive separately each frame.
  // Bake both together. A depleted wood site only changes scatter and shadows.
  private markWorldDirty(groundChanged: boolean): void {
    this.rebuildPending = true;
    if (groundChanged) this.ground = null;
  }

  private rebuildWorld(): void {
    if (!this.loaded || this.mapView === null) return;
    this.rebuildPending = false;
    if (this.terrainMesh === null) this.rebuildTerrainMesh();
    if (this.quality === "low") {
      const layout = buildAge1EnvironmentLayout(this.mapView,this.buildings,this.depleted);
      for (const batch of this.batches) {
        const show=batch.itemsKey.endsWith("Trees") || batch.itemsKey==="stumps";
        batch.window.set(show ? layout[batch.itemsKey] : []);
      }
      this.updateLightTerrain(layout);
      return;
    }
    const wearStamps = [...this.buildings, ...this.dressing];
    if (!this.ground) {
      const maps = buildSplatMaps(this.mapView, wearStamps);
      const ambient = new Uint8Array(maps.width * maps.height);
      for (let i = 0; i < ambient.length; i++) ambient[i] = maps.splat1[i * 4 + 3]!;
      // Use the same deterministic prop placement as the settlement layer.
      // Cache it here for shadow updates even when a prop is off camera.
      const props = this.propLayout??buildAge1PropLayout(this.mapView, this.buildings);
      this.ground = { maps, ambient, props };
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
    } else {
      const { maps, ambient } = this.ground;
      for (let i = 0; i < ambient.length; i++) maps.splat1[i * 4 + 3] = ambient[i]!;
    }
    const maps = this.ground.maps;
    const layout = buildAge1EnvironmentLayout(this.mapView, wearStamps, this.depleted, maps);
    bakeGroundContact(maps, wearStamps, layout, this.ground.props);
    if (this.splat1) this.splat1.needsUpdate = true;

    for (const batch of this.batches) {
      batch.window.set(layout[batch.itemsKey]);
      fillInstances(batch.mesh, layout[batch.itemsKey], this.dummy);
    }
    this.applyLod();
  }

  /** Low quality still needs to show impassable rivers, crossings and forests. */
  private updateLightTerrain(layout:ReturnType<typeof buildAge1EnvironmentLayout>): void {
    const view=this.mapView;
    const material=this.terrainMesh?.material;
    if (!view || !(material instanceof THREE.MeshLambertMaterial)) return;
    const {width,height,rgba}=lightGround(view,[...this.buildings,...this.dressing],layout,
      this.propLayout??buildAge1PropLayout(view,this.buildings));
    if(this.splat1?.image.data && this.splat1.image.width===width && this.splat1.image.height===height
        && material.userData.ground===this.splat1) {
      this.splat1.image.data.set(rgba);
      this.splat1.needsUpdate=true;
      return;
    }
    this.splat1?.dispose();
    this.splat1=makeDataTexture(rgba,width,height,4);
    const mask=this.splat1;
    material.userData.ground=mask;
    material.onBeforeCompile=(shader)=>{
      shader.uniforms["uGround"]={value:mask};
      shader.uniforms["uMeters"]={value:new THREE.Vector2(1/(view.width*.35),1/(view.height*.35))};
      shader.fragmentShader="uniform sampler2D uGround; uniform vec2 uMeters;\n"+shader.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        vec2 st = vMapUv*uMeters;
        vec4 ground=texture2D(uGround, vec2(st.x,1.0-st.y));
        float detail=clamp(diffuseColor.g*5.2,.36,1.58);
        vec3 grass=diffuseColor.rgb * vec3(1.45,1.04,1.5) * (0.25+ground.r);
        vec3 earth=vec3(.39,.21,.103) * detail;
        vec3 stream=mix(vec3(.21,.32,.31),vec3(.037,.087,.113),smoothstep(.46,.79,ground.b));
        stream*=.49+ground.r;
        stream+=vec3(.31,.38,.45)*smoothstep(.819,.962,ground.r);
        vec3 land=mix(grass,earth,ground.g);
        diffuseColor.rgb=mix(land,stream*(.78+.22*detail),smoothstep(.18,.405,ground.b)) * ground.a;
        `);
    };
    material.needsUpdate=true;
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
      if (batch.material.userData.right) continue;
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
