/**
 * Age 1 terrain, water, and instanced scatter. Reads sim tiles / buildings
 * and never writes simulation state.
 */

import * as THREE from "three";
import { usesBillboardImpostors } from "../lod";
import type { GraphicsQualityPreset, LodConfig, LodTier, RenderCatalog, RenderSnapshot } from "../types";
import { buildAge1PropLayout, type Age1PropLayout, type PropBuilding, type PropResource } from "../age1/props/layout";
import { CanopyCover, canopyKit, canopyMaterials, loadCanopyAtlas } from "./canopy";
import { plantKit, plantMaterial, type PlantTrails } from "./undergrowth";
import { FellingLayer } from "./felling";
import { ScatterWindow } from "./scatterWindow";
import {
  buildFernKit,
  buildGrassKit,
  buildLeafyTreeKit,
  buildPineTreeKit,
  buildReedKit,
  buildRockKit,
  buildStumpKit,
  createFoliageMaterial,
  disposeKit,
  fillInstances,
  geometryForLod,
  setFoliageTime,
  type EnvLod,
  type FoliageKit,
} from "./foliage";
import { loadLeafyTreeKit, loadOakTreeKit, loadPineTreeKit } from "./gltfFoliage";
import { GroundWindow } from "./groundWindow";
import { GroundCache } from "./groundCache";
import { Footpaths } from "./footpaths";
import { createLightMaterial } from "./lightGround";
import type { TerrainThemeId } from "../../terrainThemes";
import { groundThemeFallback, setGroundTerrainTheme, themeDecorativePlants } from "./groundThemes";
import { Pollinators } from "./pollinators";
import { bindSplatTextures, createTerrainMaterial, type TerrainMaterialHandles } from "./terrainMaterial";
import { disposeTextureSet, loadTerrainTextures, makeDataTexture, type TerrainTextureSet } from "./textures";
import { TerrainId, type BuildingStamp, type DepletedWoodSite, type ScatterInstance, type TerrainMapView, type Age1EnvironmentLayout } from "./types";
import { createWaterLayer, type WaterLayer } from "./water";
import {visibleAuthoredDecorations,type AuthoredDecorations} from "./authoredDecorations";
import {CivicPavingLayer,civicPavers,civicPavingStyle,authoredPavingStyle,type CivicStamp} from "./civicPaving";
import {SCALE} from "../../sim/math/fixed";

type Structure = CivicStamp & PropBuilding;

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
  private readonly paving=new CivicPavingLayer();
  private readonly felling=new FellingLayer(this.group);
  onTimberImpact?: (x:number,z:number)=>void;

  private mapWidth: number;
  private mapHeight: number;
  private readonly quality: GraphicsQualityPreset;
  private terrainTheme:TerrainThemeId="original";
  private scatterLayout:Age1EnvironmentLayout|undefined;
  private readonly pollinators?: Pollinators;
  private disposed = false;
  private textures: TerrainTextureSet | null = null;
  private terrainHandles: TerrainMaterialHandles | null = null;
  private readonly lightMask: THREE.IUniform<THREE.Texture | null> = {value: null};
  private readonly lightClock = {value: 0};
  private groundWindow: GroundWindow | undefined;
  private terrainMesh: THREE.Mesh | null = null;
  private water: WaterLayer | null = null;
  private splat0: THREE.DataTexture | null = null;
  private splat1: THREE.DataTexture | null = null;
  private heightTex: THREE.DataTexture | null = null;
  private mapView: TerrainMapView | null = null;
  private civicKnown:Uint8Array|undefined;
  private authoredAge=1;
  private authoredKnown:Uint8Array|undefined;
  private decorationsKnown:Uint8Array|undefined;
  private authoredDecorations:AuthoredDecorations|undefined;
  private propLayout?:Age1PropLayout;

  getAuthoredDecorationCount():number{return this.authoredDecorations?.keys.size??0;}

  setPropLayout(layout?:Age1PropLayout):void {
    if(!layout || layout===this.propLayout)return;
    this.propLayout=layout;
    this.markWorldDirty(false);
  }
  private rebuildPending = false;
  private ground: GroundCache | null = null;
  private traffic: Footpaths | null = null;
  private paths: THREE.DataTexture | null = null;
  private sites: readonly PropResource[] = [];
  private buildings: Structure[] = [];
  private dressing: BuildingStamp[] = [];
  private depleted: DepletedWoodSite[] = [];
  private batches: ScatterBatch[] = [];
  private readonly dummy = new THREE.Object3D();
  private canopy: THREE.Texture | undefined;
  private treeRoots: readonly ScatterInstance[] | undefined;
  private plants: THREE.Texture | undefined;
  private readonly plantTrails: PlantTrails = {
    tracks: { value: null },
    extent: { value: new THREE.Vector2() },
  };
  private readonly cover = new CanopyCover();
  private coverTime = 0;
  private loaded = false;
  private loadPromise: Promise<void> | null = null;
  private currentLod: EnvLod = "combat";
  private treeShadows = true;
  private fallback: THREE.Mesh | null = null;

  constructor(mapWidth: number, mapHeight: number, quality: GraphicsQualityPreset) {
    this.mapWidth = Math.max(1, mapWidth);
    this.mapHeight = Math.max(1, mapHeight);
    this.quality = quality;
    this.group.add(this.paving.group);
    if (quality !== "low") {
      this.pollinators = new Pollinators();
      this.group.add(this.pollinators.mesh);
    }
    this.currentLod = quality === "low" ? "strategic" : "combat";
    this.buildFallback();
  }

  /** Canopy uses the same two-triangle cutout in every tier. The light
   * camera already scales its texels with view size, so far shadows become
   * softer instead of disappearing at the strategic boundary. */
  setTreeShadows(enabled:boolean):void {
    this.treeShadows=enabled;this.applyLod();this.felling.setShadows(enabled && this.quality!=="low");
  }

  /** Explicit visual ground choice only; does not invalidate world maps,
   * resource placement, traffic, foliage, or any simulation data. */
  getTerrainTheme():TerrainThemeId {return this.terrainTheme;}
  setTerrainTheme(theme:TerrainThemeId):void {
    if(this.terrainTheme===theme)return;
    this.terrainTheme=theme;
    if(this.fallback)(this.fallback.material as THREE.MeshLambertMaterial).color.setHex(groundThemeFallback(theme));
    if(this.terrainMesh)setGroundTerrainTheme(this.terrainMesh.material as THREE.Material,theme);
    if(this.scatterLayout)for(const batch of this.batches)this.applyThemePlantWindow(batch,this.scatterLayout);
  }

  startLoad(): Promise<void> {
    if (this.loadPromise === null) this.loadPromise = this.load();
    return this.loadPromise;
  }

  setMapSize(width: number, height: number): void {
    if (this.mapWidth === width && this.mapHeight === height) return;
    this.mapWidth = Math.max(1, width);
    this.mapHeight = Math.max(1, height);
    this.rebuildTerrainMesh();
    this.markWorldDirty(true);
  }

  setMapView(view: TerrainMapView): void {
    this.setMapSize(view.width, view.height);
    this.depleted=[];
    this.civicKnown=undefined;
    this.authoredAge=view.authoredAge??1;
    this.authoredKnown=view.authoredPaving===undefined?undefined:new Uint8Array(view.authoredPaving.cells.length);
    this.decorationsKnown=view.authoredDecorations===undefined?undefined:new Uint8Array(view.authoredDecorations.length);this.authoredDecorations=undefined;
    this.scatterLayout=undefined;
    this.mapView = {
      width: view.width,
      height: view.height,
      tiles: view.tiles.slice(),
      elevation: view.elevation.slice(),
      occupied: view.occupied.slice(),
      ...(view.authoredPaving===undefined?{}:{authoredPaving:{auto:view.authoredPaving.auto,cells:view.authoredPaving.cells.map(c=>({...c}))}}),
      ...(view.authoredAge===undefined?{}:{authoredAge:view.authoredAge}),
      ...(view.authoredDecorations===undefined?{}:{authoredDecorations:view.authoredDecorations.map(c=>({...c}))}),
    };
    this.traffic = this.quality === "low" ? null : new Footpaths(this.mapView);
    this.markWorldDirty(true);
  }

  updateTiles(changes: readonly number[],known?:Uint8Array): void {
    const view=this.mapView;
    if (!view) return;
    let changed=false;
    for (let k=0;k<changes.length;k+=3) {
      const i=changes[k]!;
      if (view.tiles[i]===changes[k+1] && view.occupied[i]===changes[k+2]) continue;
      changed=true;
      if (view.tiles[i]===TerrainId.Forest && changes[k+1]!==TerrainId.Forest) {
        const tileX=i%view.width,tileY=Math.floor(i/view.width);
        if(known?.[i]===2 && this.canopy) {
          for(const batch of this.batches) {
            if(batch.itemsKey.endsWith("Trees") && this.felling.start(batch.mesh,tileX,tileY))break;
          }
        }
        this.depleted.push({tileX,tileY});
      }
      view.tiles[i]=changes[k+1]!;
      view.occupied[i]=changes[k+2]!;
    }
    if (changed) this.markWorldDirty(false);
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
    this.markWorldDirty(false);
  }

  /** Receive every visible tick, even when several arrive between draws. */
  observeTraffic(snapshot: RenderSnapshot): void {
    if (this.traffic?.update(snapshot.tick, snapshot.entities, this.water?.disturb) && this.paths) {
      this.paths.needsUpdate = true;
    }
  }

  applySnapshot(snapshot: RenderSnapshot, catalog: RenderCatalog,known?:Uint8Array): void {
    this.civicKnown=known;
    // Only explicitly painted cells are scanned, once per native tick. A
    // road becoming explored must not wait for a structure to be built.
    let pavingChanged=false;
    const authored=this.mapView?.authoredPaving;
    if(authored&&this.authoredKnown){
      const age=snapshot.buildings.find(b=>b.owner===0)?.ownerAge;
      if(age!==undefined&&authoredPavingStyle(age)!==authoredPavingStyle(this.authoredAge))pavingChanged=true;
      if(age!==undefined)this.authoredAge=age;
      for(let i=0;i<authored.cells.length;i++){
        const cell=authored.cells[i]!,visible=!known||known[cell.tileY*this.mapView!.width+cell.tileX]!>0?1:0;
        if(this.authoredKnown[i]!==visible){this.authoredKnown[i]=visible;pavingChanged=true;}
      }
    }
    if(this.mapView?.authoredDecorations&&this.decorationsKnown){for(let i=0;i<this.mapView.authoredDecorations.length;i++){const cell=this.mapView.authoredDecorations[i]!,visible=!known||known[cell.tileY*this.mapView.width+cell.tileX]!>0?1:0;if(this.decorationsKnown[i]!==visible){this.decorationsKnown[i]=visible;pavingChanged=true;}}}
    // Only the observed resources can leave a contact shadow.
    this.sites = snapshot.resources;
    this.observeTraffic(snapshot);
    let buildingsChanged=false;
    const defs=snapshot.buildings.length>=128?new Map<string,RenderCatalog["buildings"][number]>():undefined;
    if(defs)for(let i=catalog.buildings.length-1;i>=0;i--){
      const def=catalog.buildings[i]!;defs.set(def.id,def);
    }
    let n=0;
    for (const building of snapshot.buildings) {
      const id = catalog.buildingIdByTypeIndex[building.typeIndex] ?? catalog.buildings[building.typeIndex]?.id;
      const def=defs?(id===undefined?undefined:defs.get(id)):catalog.buildings.find(entry=>entry.id===id);
      const name=id??"",centralHearth=id==="home_base",civic=(centralHearth||id==="dwelling")&&(building.ownerAge??1)>=4,
        yaw=centralHearth&&!civic ? .79 : 0;
      const paving=centralHearth?civicPavingStyle(building.ownerAge??1,building.buildProgress>=SCALE):undefined;
      const footprintW=def?.footprintW??1,footprintH=def?.footprintH??1;
      const prev=this.buildings[n];
      if(!prev||prev.id!==name||prev.owner!==building.owner||prev.tileX!==building.tileX||prev.tileY!==building.tileY||
          prev.yaw!==yaw||prev.footprintW!==footprintW||prev.footprintH!==footprintH||!!prev.civic!==civic||prev.paving!==paving){
        this.buildings[n]={tileX:building.tileX,id:name,owner:building.owner,centralHearth,yaw,tileY:building.tileY,footprintW,footprintH,...(civic?{civic:true as const}:{}),...(paving===undefined?{}:{paving})};
        buildingsChanged=true;
      }
      n++;
    }
    if(this.buildings.length!==n){this.buildings.length=n;buildingsChanged=true;}
    if (buildingsChanged||pavingChanged) this.markWorldDirty(false);
  }

  update(timeSec: number, zoomTiles: number, lodTier: LodTier, lod: LodConfig, yawDeg: number, camera?: THREE.Camera, actors?: Iterable<{ x: number; z: number }>, corners?: readonly { x:number; y:number }[]): void {
    if (this.rebuildPending) this.rebuildWorld();
    this.groundWindow?.update(corners);
    this.water?.update(timeSec);
    this.lightClock.value = timeSec;
    this.pollinators?.update(timeSec, zoomTiles, camera);
    const nextLod = this.quality === "low" ? "strategic" : envLod(lodTier, zoomTiles, lod);
    if (nextLod !== this.currentLod) {
      this.currentLod = nextLod;
      this.applyLod();
    }
    const dt = Math.max(0, timeSec - this.coverTime);
    this.coverTime = timeSec;
    this.felling.step(dt,this.onTimberImpact);
    const yaw = THREE.MathUtils.degToRad(yawDeg), rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
    this.cover.reset(yaw);
    if (this.canopy && actors) for (const actor of actors) this.cover.add(actor.x, actor.z);
    for (const batch of this.batches) {
      setFoliageTime(batch.material, timeSec);
      const right = batch.material.userData.right as { value: THREE.Vector3 } | undefined;
      right?.value.set(rightX, 0, rightZ);
      const tree = batch.itemsKey.endsWith("Trees");
      const items = batch.window.update(camera, tree ? 2.45 : 1.15, tree ? 3.3 : 1, batch.mesh.castShadow);
      if (items) fillInstances(batch.mesh, items, this.dummy);
      if (tree && this.canopy) this.cover.update(batch.mesh, !!items, dt);
    }
    if (nextLod === "strategic") this.orientBillboards(yawDeg);
  }

  get civicTextureBytes():number{return this.paving.textureBytes;}
  get civicPaverCount():number{return this.paving.instanceCount;}
  get civicPaverStyles():number[]{return this.paving.activeStyles;}

  drawCalls(): number {
    let calls = 0;
    for (const mesh of this.group.children) if (mesh.visible&&mesh!==this.paving.group) calls++;
    calls+=this.paving.drawCalls();
    return calls;
  }

  dispose(): void {
    this.disposed = true;
    this.paving.dispose();
    this.fallback?.geometry.dispose();
    (this.fallback?.material as THREE.Material | undefined)?.dispose();
    this.releaseSurface();
    this.water?.dispose();
    this.pollinators?.dispose();
    this.felling.dispose();
    this.canopy?.dispose();
    this.plants?.dispose();
    this.splat0?.dispose();
    this.splat1?.dispose();
    this.heightTex?.dispose();
    this.paths?.dispose();
    if (this.textures !== null) disposeTextureSet(this.textures);
    for (const batch of this.batches) {
      batch.mesh.geometry.dispose();
      batch.material.dispose();
      batch.mesh.customDepthMaterial?.dispose();
      batch.mesh.dispose();
      disposeKit(batch.kit);
    }
    this.group.clear();
  }

  private async load(): Promise<void> {
    const light = this.quality === "low";
    const [textures, canopy, plants] = await Promise.all([
      loadTerrainTextures(light),
      loadCanopyAtlas(),
      loadCanopyAtlas("hearth_flora"),
    ]);
    const [leafy, oak, pine] = canopy
      ? [canopyKit()] as const
      : light
        ? [buildLeafyTreeKit(), buildLeafyTreeKit(), buildPineTreeKit()] as const
        : await Promise.all([loadLeafyTreeKit(), loadOakTreeKit(), loadPineTreeKit()]);
    if (this.disposed) {
      disposeTextureSet(textures);
      canopy?.dispose();
      plants?.dispose();
      for (const kit of [leafy, oak, pine]) if (kit) disposeKit(kit);
      return;
    }
    // At the fixed 45-degree pitch a ground texel projects to at most
    // 1.42:1. Normalized trilinear mip filtering keeps thin marks stable
    // without paying for a multi-tap anisotropic kernel on each layer.
    // Upright rock faces keep the original anisotropic filter.
    for (const texture of Object.values(textures)) {
      if (texture !== textures.rockMeshDiff) texture.anisotropy = 1;
    }
    this.canopy = canopy;
    this.plants = plants;
    this.textures = textures;
    this.loaded = true;
    this.rebuildTerrainMesh();
    this.buildScatter(leafy, oak, pine);
    this.rebuildWorld();
  }

  private buildFallback(): void {
    const geo = new THREE.PlaneGeometry(this.mapWidth, this.mapHeight, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshLambertMaterial({ color: groundThemeFallback(this.terrainTheme) });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(this.mapWidth * 0.5, 0, this.mapHeight * 0.5);
    mesh.receiveShadow = true;
    this.fallback = mesh;
    this.group.add(mesh);
  }

  private releaseSurface(): void {
    if (!this.terrainMesh) return;
    this.group.remove(this.terrainMesh);
    this.terrainMesh.geometry.dispose();
    (this.terrainMesh.material as THREE.Material).dispose();
    this.groundWindow = undefined;
    this.terrainMesh = null;
    this.terrainHandles = null;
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
    this.releaseSurface();
    // Curvature is subtle. Real shoreline detail lives in the filtered
    // splat maps, not a triangle grid spanning the whole battlefield.
    const segments = this.quality === "low" ? 1 : Math.min(64, Math.ceil(Math.max(this.mapWidth, this.mapHeight) * .63));
    const geo = new THREE.PlaneGeometry(this.mapWidth, this.mapHeight, segments, segments);
    geo.rotateX(-Math.PI / 2);
    let material: THREE.Material;
    if (this.quality === "low") {
      material = createLightMaterial(this.textures, this.mapWidth, this.mapHeight, this.lightMask, this.lightClock,this.terrainTheme);
      this.terrainHandles = null;
    } else {
      this.groundWindow = new GroundWindow(geo);
      this.terrainHandles = createTerrainMaterial(this.textures, this.mapWidth, this.mapHeight,this.terrainTheme);
      // All maps are bound together as soon as the worker sends the terrain.
      // Keep the new surface hidden until then, avoiding placeholder uploads.
      material = this.terrainHandles.material;
    }
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(this.mapWidth * 0.5, 0, this.mapHeight * 0.5);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    // Fill opaque scenery first. The depth test then rejects hidden
    // ground before the soil and shadow layers have to run.
    mesh.renderOrder = 4;
    this.terrainMesh = mesh;
    mesh.visible = false;
    this.group.add(mesh);

    if (this.water !== null) {
      this.group.remove(this.water.mesh);
      this.water.dispose();
      this.water = null;
    }
    if (this.quality !== "low") {
      this.water = createWaterLayer(this.mapWidth, this.mapHeight, this.textures.field);
      this.water.mesh.visible = false;
      this.group.add(this.water.mesh);
    }
  }

  private buildScatter(leafy: FoliageKit, oak?: FoliageKit, pine?: FoliageKit): void {
    if (this.textures === null) return;
    const add = (
      kit: FoliageKit,
      itemsKey: ScatterBatch["itemsKey"],
      wind: number,
      map: THREE.Texture | undefined,
      castShadow: boolean,
    ): void => {
      const cards = this.canopy && itemsKey.endsWith("Trees") ? canopyMaterials(this.canopy, "mixedTrees", wind) : undefined;
      const cover = itemsKey === "ferns" && this.plants ? plantMaterial(this.plants, this.quality === "low" ? undefined : this.plantTrails, this.canopy) : undefined;
      const material = cover ?? cards?.color ?? createFoliageMaterial({
        wind,
        roughness: itemsKey === "rocks" ? 0.78 : 0.88,
        ...(map !== undefined ? { map } : {}),
      });
      // Retain the total capacity of the three source layers, including
      // wide, tall and unculled views. One byte picks the atlas row.
      const shared = cards || cover;
      const mesh = new THREE.InstancedMesh(kit.combat.clone(), material, shared ? 3*MAX_SCATTER : MAX_SCATTER);
      if (shared) {
        mesh.geometry.setAttribute("species", new THREE.InstancedBufferAttribute(
          new Uint8Array(mesh.instanceMatrix.count), 1).setUsage(THREE.DynamicDrawUsage));
      }
      mesh.name = itemsKey;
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
    const wind = this.quality === "low" ? 0 : 1;
    add(leafy, "leafyTrees", 0.055 * wind, undefined, true);
    if (oak) add(oak, "oakTrees", 0.05 * wind, undefined, true);
    if (pine) add(pine, "pineTrees", 0.035 * wind, undefined, true);
    add(buildRockKit(), "rocks", 0, this.textures.rockMeshDiff, true);
    if (this.plants) {
      // Use the tallest plant's envelope for the shared frustum bound.
      add(plantKit("reeds"), "ferns", .08 * wind, undefined, false);
    } else {
      add(buildFernKit(), "ferns", .08 * wind, undefined, false);
      add(buildGrassKit(), "grassClumps", .1 * wind, undefined, false);
      add(buildReedKit(), "reeds", .07 * wind, undefined, false);
    }
    add(buildStumpKit(), "stumps", 0, undefined, true);
  }

  // Simulation buildings and decorative huts arrive separately each frame.
  // Bake both together. A depleted wood site only changes scatter and shadows.
  private markWorldDirty(mapChanged: boolean): void {
    this.rebuildPending = true;
    if (mapChanged) this.ground = null;
  }

  /** Keep original plant placement lists independent of visible decorative
   * density. No tree, rock, reed, resource or sim identity is removed. */
  private applyThemePlantWindow(batch:ScatterBatch,layout:Age1EnvironmentLayout):boolean {
    if(batch.itemsKey==="ferns"){
      const nativeFerns=themeDecorativePlants(layout.ferns,this.terrainTheme,"ferns");
      const ferns=this.authoredDecorations?.ferns.length?[...this.authoredDecorations.ferns,...nativeFerns]:nativeFerns;
      if(this.plants){
        const nativeGrass=themeDecorativePlants(layout.grassClumps,this.terrainTheme,"grassClumps");
        const grass=this.authoredDecorations?.grassClumps.length?[...this.authoredDecorations.grassClumps,...nativeGrass]:nativeGrass;
        batch.window.set([...ferns,...grass,...layout.reeds]);
      }else batch.window.set(ferns);
      return true;
    }
    if(batch.itemsKey==="grassClumps"){
      const nativeGrass=themeDecorativePlants(layout.grassClumps,this.terrainTheme,"grassClumps");
      batch.window.set(this.authoredDecorations?.grassClumps.length?[...this.authoredDecorations.grassClumps,...nativeGrass]:nativeGrass);return true;
    }
    return false;
  }

  private rebuildWorld(): void {
    if (!this.loaded || this.mapView === null) return;
    this.rebuildPending = false;
    if (this.terrainMesh === null) this.rebuildTerrainMesh();
    const wearStamps = [...this.buildings, ...this.dressing];
    if (!this.ground) {
      const light = this.quality === "low";
      this.ground = new GroundCache(this.mapView, light);
      const { maps } = this.ground;
      this.splat1?.dispose();
      this.splat1 = makeDataTexture(maps.splat1, maps.width, maps.height, 4);
      if (light) {
        this.lightMask.value = this.splat1;
      } else {
        this.splat0?.dispose();
        this.heightTex?.dispose();
        this.paths?.dispose();
        this.splat0 = makeDataTexture(maps.splat0, maps.width, maps.height, 4);
        this.heightTex = makeDataTexture(maps.heightMap, maps.width, maps.height, 1);
        const trails = this.traffic ?? (this.traffic = new Footpaths(this.mapView));
        this.paths = makeDataTexture(trails.pixels, trails.width, trails.height, 1);
        this.paths.unpackAlignment = 1;
        this.plantTrails.tracks.value = this.paths;
        this.plantTrails.extent.value.set(this.mapView.width, this.mapView.height);
        if (this.terrainHandles !== null) {
          bindSplatTextures(this.terrainHandles, this.splat0, this.splat1, this.heightTex, this.mapView.width, this.mapView.height);
          this.terrainHandles.uniforms.uTracks.value = this.paths;
        }
        this.water?.setMaps(this.splat1, this.mapView.width, this.mapView.height, this.mapView);
        if (this.water) this.water.mesh.visible = true;
      }
      if (this.terrainMesh) this.terrainMesh.visible = true;
    }
    const props = this.propLayout ?? buildAge1PropLayout(this.mapView, this.buildings);
    const paved=civicPavers(this.mapView,this.buildings,this.dressing,this.sites,this.civicKnown,this.authoredAge);
    let layout = this.ground.repaint(wearStamps, props, this.sites, this.depleted,paved.length?new Set(paved.map(p=>p.key)):undefined);
    if(this.mapView.authoredDecorations?.length){
      this.authoredDecorations=visibleAuthoredDecorations(this.mapView,wearStamps,this.sites,new Set(paved.map(p=>p.key)),this.civicKnown);
      const keys=this.authoredDecorations.keys,width=this.mapView.width;const clear=(p:{x:number;z:number})=>!keys.has(Math.floor(p.z)*width+Math.floor(p.x));
      layout={...layout,rocks:layout.rocks.filter(clear),ferns:layout.ferns.filter(clear),grassClumps:layout.grassClumps.filter(clear)};
    }else this.authoredDecorations=undefined;
    this.scatterLayout=layout;
    if(this.splat1)this.paving.set(paved,this.mapView,this.splat1);
    this.pollinators?.scatter(layout);
    if (this.splat0 && this.ground.lanesChanged) this.splat0.needsUpdate = true;
    if (this.splat1) this.splat1.needsUpdate = true;
    // The visibility window commits matrices for the current camera below.
    for (const batch of this.batches) {
      if (this.canopy && batch.itemsKey === "leafyTrees") {
        // GroundCache replaces the three immutable arrays together on a
        // cut or a new map. Repainting a trail need not re-index the woods.
        if (this.treeRoots === layout.leafyTrees) continue;
        this.treeRoots = layout.leafyTrees;
        batch.window.set(layout.leafyTrees.concat(layout.oakTrees, layout.pineTrees));
      } else if (!this.applyThemePlantWindow(batch,layout)) {
        batch.window.set(batch.itemsKey==="rocks"&&this.authoredDecorations?[...this.authoredDecorations.rocks,...layout.rocks]:layout[batch.itemsKey]);
      }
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
      const tree=batch.itemsKey.endsWith("Trees");
      batch.mesh.castShadow=batch.castShadow && this.quality!=="low" && (tree?this.treeShadows:this.currentLod!=="strategic");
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
