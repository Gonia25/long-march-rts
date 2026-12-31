/**
 * WebGL2 Three.js isometric renderer.
 * InstancedMesh batches per archetype, 3-tier LOD, snapshot ingest, picking,
 * rectangle/lasso queries, and iPad perf telemetry.
 */

import { isHerdSite } from "../sim/world/siteDisplay";
import * as THREE from "three";
import { SCALE } from "../sim/math/fixed";
import { EntityFlag } from "../sim/worldState";
import { IsometricCameraController } from "./IsometricCameraController";
import { lodTierForZoom, usesBillboardImpostors } from "./lod";
import {
  buildBuildingMesh,
  buildResourceMesh,
  buildUnitMesh,
  geometryTriangleCount,
  type MeshKit,
} from "./meshes";
import { Shroud } from "./terrain/shroud";
import { ResolutionGovernor, clampDpr } from "./perfBudget";
import { age1IdleSpread } from "./age1/units/spread";
import { unitsInLasso, unitsInScreenRect, type ProjectedUnit } from "./projection";
import { budgetForQuality, detectDefaultQuality, isArchitectureSetId } from "./renderConfig";
import { createGraphicRimOutlineMaterial, createStealthTranslucentMaterial, writeInstanceTeamColors } from "./shaders";
import { decodeRenderSnapshot, entityWorldPosition } from "./snapshot";
import { Age1UnitLayer, isAge1RenderedUnit } from "./age1/units/index";
import { ColorGrade, LightingRig } from "./lighting/index";
import { Age1Environment, type TerrainMapView } from "./terrain/index";
import { Age1PropsLayer } from "./age1/props/index";
import { shelterShadows, structuralTier, structureInView } from "./age1/shelter";
import { buildingStage } from "./age1/raising";
import { BuildingInstances } from "./age1/buildingInstances";
import { PalisadeLayout } from "./age1/palisade";
import { buildingFinish, buildingLight } from "./age1/structuralDamage";
import { HearthFireLayer } from "./age1/hearthFire";
import { EMBLEM_IDS } from "./age1/emblems";
import { supplyKit } from "./age1/supplies";
import { VillageDressingLayer } from "./age1/villageDressing";
import { villageHutStamps } from "./age1/villageLayout";
import { registerEra2Archetypes, type Era2ArchetypeSink } from "./era2/index";
import { registerEra34Archetypes, type Era34ArchetypeSink } from "./era3_4/index";
import { createArchetypeRegistry, registerEra56Archetypes } from "./era5_6/index";
import { VfxLayer, type OrderMarker, type VfxSelection } from "./vfx/index";
import {
  age1ConstructionKey,
  isAge1BuildingId,
  buildAge1BuildingKit,
  createAge1BuildingMaterial,
  loadAge1BuildingAtlas,
  usesAge1BuildingVisual,
} from "./age1/index";
import type { DataRegistry } from "../sim/data/registry";
import type {
  ArchitectureSetId,
  GraphicsQualityPreset,
  IsometricRendererOptions,
  LodTier,
  NdcPoint,
  PerfStats,
  RenderCatalog,
  RenderSnapshot,
  ScreenPoint,
  ScreenRect,
  WorldTile,
} from "./types";

// Most archetypes have a handful of visible instances or none. Reserving
// a pair of 4,096-matrix buffers per archetype costs hundreds of MB on iPad.
const INITIAL_INSTANCES = 16;

interface Batch {
  key: string;
  kit: MeshKit;
  structure: THREE.Box3|null;
  opaque: THREE.InstancedMesh;
  stealth: THREE.InstancedMesh;
  opaqueTeam: THREE.InstancedBufferAttribute;
  stealthTeam: THREE.InstancedBufferAttribute;
  material: THREE.Material;
  trianglesClose: number;
  trianglesCombat: number;
  trianglesStrategic: number;
}

function geometryForTier(kit: MeshKit, tier: LodTier): THREE.BufferGeometry {
  if (tier === "close") return kit.close;
  if (tier === "combat") return kit.combat;
  return kit.strategic;
}

function makeInstanced(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  teamAttr: THREE.InstancedBufferAttribute,
  structure = false,
): THREE.InstancedMesh {
  const geo = structure ? geometry : geometry.clone();
  geo.setAttribute("instanceTeamColor", teamAttr);
  const mesh = new THREE.InstancedMesh(geo, material, teamAttr.count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (structure) shelterShadows(mesh);
  return mesh;
}

export class IsometricRenderer {
  readonly cameraController: IsometricCameraController;
  readonly catalog: RenderCatalog;

  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer | null;
  private readonly scene: THREE.Scene;
  private readonly lighting: LightingRig;
  private readonly environment: Age1Environment;
  private readonly age1Props: Age1PropsLayer;
  private readonly villageDressing: VillageDressingLayer;
  private readonly hearthFire: HearthFireLayer;
  private readonly colorGrade: ColorGrade | null;
  private elapsedSec = 0;
  private showSigns=true;

  get hasLightingPresets():boolean{return this.colorGrade!==null;}

  setPortrait(enabled:boolean,light:import("./lighting/skylight").LightPreset="noon",signs=false):void{
    this.showSigns=!enabled||signs;
    this.colorGrade?.light(enabled?light:"noon",enabled?1:0);
    this.age1Units.showSigns(this.showSigns);
    this.vfx.showSigns(this.showSigns);
  }

  /** Render and start reading the drawing buffer in the same frame.
   * Keeping preserveDrawingBuffer off is important on mobile GPUs. */
  photograph():Promise<Blob>{
    this.render(0);
    return new Promise((resolve,reject)=>this.canvas.toBlob(blob=>{
      if(!blob)reject(new Error("Cannot encode this frame"));
      else resolve(blob);
    },"image/png"));
  }
  private readonly unitBatches = new Map<string, Batch>();
  private readonly buildingBatches = new Map<string, Batch>();
  private readonly placements = new BuildingInstances();
  private readonly palisades = new PalisadeLayout();
  private groundMap?:TerrainMapView;
  private surveyed:Uint8Array|undefined;
  private readonly resourceBatches = new Map<string, Batch>();
  private readonly opaqueMaterial: THREE.ShaderMaterial;
  private readonly stealthMaterial: THREE.ShaderMaterial;
  private readonly age1Material: THREE.ShaderMaterial;
  private age1Atlas: THREE.Texture | null = null;
  private readonly dummy = new THREE.Object3D();
  private snapshot: RenderSnapshot | null = null;
  private quality: GraphicsQualityPreset;
  private lodTier: LodTier;
  private dpr: number;
  private lastFrameTimeMs = 16;
  private width: number;
  private height: number;
  private mapWidthTiles: number;
  private mapHeightTiles: number;
  private readonly playerArchitecture: ArchitectureSetId[];
  private readonly emblems:number[]=[];
  private readonly explicitArchitecture: readonly ArchitectureSetId[];
  private readonly budget;
  private readonly registry: DataRegistry | undefined;
  private readonly vfx: VfxLayer;
  private readonly age1Units: Age1UnitLayer;

  private readonly shroud=new Shroud();
  private readonly governor=new ResolutionGovernor();
  private appliedTier:LodTier|undefined;
  private buildingTier:LodTier="close";
  private staticTick=-1;
  private readonly viewFromWorld=new THREE.Matrix4();
  private readonly staticView=new THREE.Matrix4();
  private readonly sceneryFrustum=new THREE.Frustum();
  private readonly sceneryBounds=new THREE.Sphere();
  private readonly structureBox=new THREE.Box3();

  constructor(options: IsometricRendererOptions) {
    this.canvas = options.canvas;
    this.catalog = options.catalog;
    this.width = Math.max(1, options.width);
    this.height = Math.max(1, options.height);
    this.quality = options.quality ?? detectDefaultQuality();
    this.budget = budgetForQuality(this.quality);
    this.mapWidthTiles = options.mapWidthTiles ?? 96;
    this.mapHeightTiles = options.mapHeightTiles ?? 96;
    this.explicitArchitecture = options.playerArchitecture ?? [];
    this.playerArchitecture = [...this.explicitArchitecture];
    this.registry = options.registry;
    this.cameraController = new IsometricCameraController(options.catalog.camera, this.width, this.height);
    this.lodTier = lodTierForZoom(this.cameraController.getZoomTiles(), options.catalog.lod);
    this.dpr = clampDpr(typeof window === "undefined" ? 1 : window.devicePixelRatio, this.budget.dprCap);

    this.scene = new THREE.Scene();
    this.scene.add(this.shroud.mesh);
    this.vfx = new VfxLayer(this.quality === "low" || this.quality === "auto_ipad");
    this.vfx.setCatalog(this.catalog);
    if (this.registry !== undefined) {
      this.vfx.setUnitRanges([
        ...this.registry.units.map((unit) => unit.range_tiles),
        ...this.registry.mercenaries.map((merc) => merc.range_tiles),
      ]);
    }
    this.scene.add(this.vfx.group);

    this.opaqueMaterial = createGraphicRimOutlineMaterial();
    this.stealthMaterial = createStealthTranslucentMaterial();
    this.age1Material = createAge1BuildingMaterial(this.quality !== "low", this.quality !== "high");
    const baseUrl = typeof import.meta !== "undefined" && import.meta.env?.BASE_URL ? import.meta.env.BASE_URL : "/";
    loadAge1BuildingAtlas(this.age1Material, baseUrl, (texture) => {
      this.age1Atlas = texture;
    });

    this.renderer = this.createRenderer();
    this.lighting = new LightingRig(this.scene, this.renderer, {
      quality: this.quality,
      shadowMapSize: this.budget.shadowMapSize,
    });
    this.environment = new Age1Environment(this.mapWidthTiles, this.mapHeightTiles, this.quality);
    this.environment.onTimberImpact=(x,z)=>this.vfx.timberImpact(x,z);
    this.scene.add(this.environment.group);
    void this.environment.startLoad().catch(()=>{ /* The procedural fallback stays playable. */ });
    this.age1Props = new Age1PropsLayer(this.quality, this.age1Material);
    this.scene.add(this.age1Props.group);
    this.villageDressing = new VillageDressingLayer(this.age1Material, this.quality);
    this.scene.add(this.villageDressing.group);
    this.hearthFire = new HearthFireLayer(this.quality);
    this.age1Material.uniforms.uPulse=this.hearthFire.radiance.uPulse;
    this.scene.add(this.hearthFire.group);
    this.colorGrade = this.quality === "low" || this.renderer === null ? null : new ColorGrade(this.width, this.height,this.quality==="high"||this.quality==="auto_ipad");
    this.colorGrade?.setSize(this.width,this.height,this.dpr);
    this.age1Units = new Age1UnitLayer(this.scene, (clip, x, z) => this.vfx.workImpact(clip, x, z), this.quality, this.hearthFire.radiance);
    this.ensureCatalogBatches(!!options.hearthOnly);
    this.cameraController.jumpToWorld(this.mapWidthTiles * 0.5, this.mapHeightTiles * 0.5);
  }

  async prepareOpening():Promise<void> {
    await Promise.allSettled([this.age1Units.loaded,this.environment.startLoad()]);
  }

  resetPlayback():void {
    this.vfx.resetPlayback();
    this.age1Units.resetPlayback();
    this.staticTick=-1;
    this.placements.reset();
    this.snapshot=null;
  }

  /** Ingest every simulation tick even if multiple packets precede a draw. */
  observeTick(snapshot:RenderSnapshot,fog?:Uint8Array):void {
    if(fog && (snapshot.tick<3 || snapshot.tick%3===0)) this.shroud.observe(fog,this.mapWidthTiles,this.mapHeightTiles);
    // Tile changes arrive every fourth tick, before the next visibility sample.
    if(snapshot.tick%4===0)this.surveyed=fog;
    this.environment.observeTraffic(snapshot);
    this.vfx.ingest(snapshot,false);
  }

  applySnapshot(input: ArrayBuffer | RenderSnapshot, deferred = false): void {
    // Keep local visibility metadata on already decoded, interpolated frames.
    this.snapshot = input instanceof ArrayBuffer ? decodeRenderSnapshot(input) : input;
    this.rebuildInstances(deferred);
    if (this.snapshot !== null) this.vfx.ingest(this.snapshot);
  }

  setSelection(selection: VfxSelection): void {
    this.vfx.setSelection(selection);
  }

  pushOrderMarker(marker: OrderMarker): void {
    this.vfx.pushMarker(marker);
  }

  setMapSize(widthTiles: number, heightTiles: number): void {
    this.mapWidthTiles = Math.max(1, widthTiles);
    this.mapHeightTiles = Math.max(1, heightTiles);
    this.environment.setMapSize(this.mapWidthTiles, this.mapHeightTiles);
    this.cameraController.setBounds(this.mapWidthTiles, this.mapHeightTiles);
  }

  setWorldTerrain(view: TerrainMapView): void {
    this.mapWidthTiles = Math.max(1, view.width);
    this.mapHeightTiles = Math.max(1, view.height);
    this.groundMap=view;
    this.environment.setMapView(view);
    this.age1Props.setMapView(view);
    this.villageDressing.setMapView(view);
    this.age1Units.pasture.setTerrain(view);
  }

  villageHuts() { return this.villageDressing.huts(); }

  animalPositions(): readonly {slot:number; x:number; z:number}[] {
    return this.age1Units.animalPositions();
  }

  updateTiles(changes: readonly number[]): void {
    this.environment.updateTiles(changes,this.surveyed);
    this.age1Props.updateTiles(changes);
  }

  pickWorldTile(ndc: NdcPoint): WorldTile | null {
    return this.cameraController.pickWorldTile(ndc);
  }

  getUnitsInScreenRect(rect: ScreenRect): number[] {
    return unitsInScreenRect(this.projectLiveUnits(), rect);
  }

  getUnitsInLasso(points: readonly ScreenPoint[]): number[] {
    return unitsInLasso(this.projectLiveUnits(), points);
  }

  getPerfStats(): PerfStats {
    const info = this.renderer?.info.render;
    return {
      drawCalls: info?.calls ?? this.estimateDrawCalls(),
      visibleTriangles: info?.triangles ?? this.estimateTriangles(),
      textureVramMb: this.estimateTextureVramMb(),
      dpr: this.dpr,
      frameTimeMs: this.lastFrameTimeMs,
      lodTier: this.lodTier,
      zoomTiles: this.cameraController.getZoomTiles(),
      shadowMapSize: this.budget.shadowMapSize,
      instanceCount: this.liveInstanceCount(),
    };
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.cameraController.setViewSize(this.width, this.height);
    this.renderer?.setSize(this.width, this.height, false);
    this.colorGrade?.setSize(this.width, this.height, this.dpr);
  }

  setQuality(quality: GraphicsQualityPreset): void {
    this.quality = quality;
  }

  render(frameTimeMs = 16): void {
    this.lastFrameTimeMs = frameTimeMs;
    this.elapsedSec += Math.max(0, frameTimeMs) / 1000;
    const deviceDpr = typeof window === "undefined" ? 1 : window.devicePixelRatio;
    const lastDpr=this.dpr;
    this.dpr = this.governor.sample(this.dpr,frameTimeMs,this.budget,deviceDpr);
    this.lodTier = lodTierForZoom(this.cameraController.getZoomTiles(), this.catalog.lod);
    const spacing=this.width*this.dpr / this.cameraController.getZoomTiles();
    const tier=structuralTier(this.lodTier,spacing,this.buildingTier);
    if(this.lodTier!==this.appliedTier || tier!==this.buildingTier) {
      this.buildingTier=tier;
      this.applyLodGeometry();
      this.appliedTier=this.lodTier;
    }
    // A paused or interpolated frame can still have a new camera position.
    if(this.snapshot && this.sceneryViewChanged()) this.placeScenery(this.snapshot);
    this.orientImpostors();
    this.vfx.update(frameTimeMs, this.cameraController.camera);
    if(!this.showSigns)this.vfx.showSigns(false);
    this.age1Units.tick(frameTimeMs / 1000);
    this.age1Units.setView(
      this.cameraController.getZoomTiles(),
      this.cameraController.getYawDeg(),
      this.catalog.lod,
      this.cameraController.camera,
      this.canvas.width,
    );
    if (this.snapshot !== null) this.age1Units.applySnapshot(this.snapshot, this.catalog);
    const target = this.cameraController.getTarget();
    const corners = this.cameraController.groundCorners();
    this.lighting.follow(target.x, target.z, this.cameraController.getZoomTiles(), corners);
    this.environment.update(
      this.elapsedSec,
      this.cameraController.getZoomTiles(),
      this.lodTier,
      this.catalog.lod,
      this.cameraController.getYawDeg(),
      this.cameraController.camera,
      this.age1Units.visibleActors(),
      corners,
    );
    this.age1Props.tick(this.elapsedSec);
    this.age1Props.update(
      this.cameraController.getZoomTiles(),
      this.lodTier,
      this.catalog.lod,
      this.cameraController.getYawDeg(),
      this.cameraController.camera,
    );
    this.villageDressing.update(this.buildingTier, this.cameraController.camera);
    this.age1Material.uniforms.uTime!.value = this.elapsedSec;
    this.hearthFire.update(Math.max(0, frameTimeMs) / 1000);
    if (this.renderer === null) return;
    this.shroud.project(corners);
    if(lastDpr!==this.dpr){
      this.renderer.setPixelRatio(this.dpr);
      this.colorGrade?.setSize(this.width,this.height,this.dpr);
    }
    if (this.colorGrade !== null) {
      this.colorGrade.project(corners,this.elapsedSec);
      this.colorGrade.render(this.renderer, this.scene, this.cameraController.camera);
    } else {
      this.renderer.render(this.scene, this.cameraController.camera);
    }
  }

  dispose(): void {
    this.shroud.dispose();
    this.renderer?.dispose();
    // Each viewer owns a new canvas. Drop the driver context immediately
    // on exit so repeated viewing cannot exhaust mobile WebGL slots.
    this.renderer?.forceContextLoss();
    this.opaqueMaterial.dispose();
    this.stealthMaterial.dispose();
    this.age1Material.dispose();
    for (const batch of [...this.unitBatches.values(), ...this.buildingBatches.values(), ...this.resourceBatches.values()]) {
      if (!batch.structure) batch.opaque.geometry.dispose();
      batch.stealth.geometry.dispose();
      batch.opaque.dispose();
      batch.stealth.dispose();
      batch.kit.close.dispose();
      batch.kit.combat.dispose();
      batch.kit.strategic.dispose();
    }
    this.environment.dispose();
    this.age1Props.dispose();
    this.villageDressing.dispose();
    this.hearthFire.dispose();
    this.colorGrade?.dispose();
    this.vfx.dispose();
    this.age1Units.dispose();
  }

  private createRenderer(): THREE.WebGLRenderer | null {
    try {
      const renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        // The scene is already rendered into the graded target. Multisampling
        // the final fullscreen plane wastes bandwidth and misses scene edges.
        antialias: false,
        alpha: false,
        powerPreference: "high-performance",
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = this.quality === "low" ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.38;
      renderer.shadowMap.enabled = this.budget.shadowMapSize > 0;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setPixelRatio(this.dpr);
      renderer.setSize(this.width, this.height, false);
      return renderer;
    } catch {
      return null;
    }
  }

  private architectureForPlayer(playerId: number): ArchitectureSetId {
    return this.playerArchitecture[playerId] ?? this.catalog.architectureSets[0] ?? "Hearth-Timber";
  }

  private ensureCatalogBatches(hearthOnly:boolean): void {
    for (const unit of this.catalog.units) {
      if (unit.age > (hearthOnly?1:3)) continue;
      if (isAge1RenderedUnit(unit.id)) continue;
      this.unitBatches.set(unit.id, this.createBatch(`unit:${unit.id}`, buildUnitMesh(unit.id)));
    }
    const architectures = this.catalog.architectureSets.length > 0 ? this.catalog.architectureSets : (["Hearth-Timber"] as const);
    for (const building of this.catalog.buildings) {
      if (building.age > (hearthOnly?1:3)) continue;
      for (const architecture of architectures) {
        // A 15-civilization catalog should not force a tablet to generate
        // all the regional roof variants before it can display a single one.
        if (!usesAge1BuildingVisual(building.id, architecture)) {
          const key = `${building.id}::${architecture}`;
          if(!this.buildingBatches.has(key)) {
            this.buildingBatches.set(key,this.createBatch(`bldg:${key}`,
              buildBuildingMesh(building.id,building.footprintW,building.footprintH,architecture)));
          }
        }
      }
    }
    for (const resource of this.catalog.resources) {
      if(resource.id==="water"){
        this.resourceBatches.set("river_access",this.createBatch("res:river_access",supplyKit("river_access")!,this.age1Material));
      }
      const site = supplyKit(resource.id);
      this.resourceBatches.set(resource.id, this.createBatch(`res:${resource.id}`, site ?? buildResourceMesh(resource.id, resource.colorHex), site ? this.age1Material : this.opaqueMaterial));
    }
    if (!hearthOnly && this.registry !== undefined) this.registerLaterEraArchetypes(this.registry, architectures);
  }

  private registerLaterEraArchetypes(
    registry: DataRegistry,
    architectures: readonly ArchitectureSetId[],
  ): void {
    const era2Sink: Era2ArchetypeSink = {
      registerUnitArchetype: (archetype) => {
        if (!this.unitBatches.has(archetype.id)) {
          this.unitBatches.set(archetype.id, this.createBatch(`unit:${archetype.id}`, archetype.kit));
        }
      },
      registerBuildingArchetype: (archetype) => {
        const key = `${archetype.id}::${archetype.architecture}`;
        if (!this.buildingBatches.has(key)) {
          this.buildingBatches.set(key, this.createBatch(`bldg:${key}`, archetype.kit));
        }
      },
    };
    registerEra2Archetypes(era2Sink, registry);

    const era34Sink: Era34ArchetypeSink = {
      registerUnit: (archetype) => {
        if (!this.unitBatches.has(archetype.id)) {
          this.unitBatches.set(archetype.id, this.createBatch(`unit:${archetype.id}`, archetype.kit));
        }
      },
      registerMercenary: (archetype) => {
        if (!this.unitBatches.has(archetype.id)) {
          this.unitBatches.set(archetype.id, this.createBatch(`merc:${archetype.id}`, archetype.kit));
        }
      },
      registerBuilding: (archetype) => {
        const key = `${archetype.id}::${archetype.architecture}`;
        if (!this.buildingBatches.has(key)) {
          this.buildingBatches.set(key, this.createBatch(`bldg:${key}`, archetype.kit));
        }
      },
    };
    registerEra34Archetypes(registry, era34Sink);

    const era56 = createArchetypeRegistry();
    registerEra56Archetypes(era56, registry);
    for (const entry of era56.list()) {
      if (entry.kind === "unit") {
        if (!this.unitBatches.has(entry.id)) {
          this.unitBatches.set(entry.id, this.createBatch(`unit:${entry.id}`, entry.kit));
        }
        continue;
      }
      const architecture = entry.architecture ?? "Luminous-Cyber";
      const keys =
        entry.kind === "buildingSkin"
          ? [`${entry.id}::${architecture}`]
          : architectures.map((set) => `${entry.id}::${set}`);
      for (const key of keys) {
        if (!this.buildingBatches.has(key)) {
          this.buildingBatches.set(key, this.createBatch(`bldg:${key}`, entry.kit));
        }
      }
    }
  }

  private createBatch(key: string, kit: MeshKit, material: THREE.Material = this.opaqueMaterial): Batch {
    const size=material===this.age1Material ? 4 : 3;
    const opaqueTeam = new THREE.InstancedBufferAttribute(new Float32Array(INITIAL_INSTANCES * size), size);
    // Structural kits belong to one batch. Bind the instances to the
    // original buffers. No stealth duplicate and no deep clone per pinch.
    const structure=material===this.age1Material && kit.close.userData.shadowCount!==undefined;
    const stealthTeam = new THREE.InstancedBufferAttribute(new Float32Array((structure?1:INITIAL_INSTANCES)*3),3);
    const tier=structure ? this.buildingTier : this.lodTier;
    const geometry = geometryForTier(kit,material===this.age1Material && tier==="strategic"?"combat":tier);
    const opaque = makeInstanced(geometry, material, opaqueTeam, structure);
    const stealth = makeInstanced(structure ? new THREE.BufferGeometry() : geometry, this.stealthMaterial, stealthTeam);
    opaque.castShadow = this.lodTier !== "strategic";
    stealth.castShadow = false;
    opaque.visible = false;
    stealth.visible = false;
    this.scene.add(opaque);
    if (!structure) this.scene.add(stealth);
    return {
      key,
      kit,
      structure: structure ? kit.close.boundingBox!.clone().union(kit.combat.boundingBox!) : null,
      opaque,
      stealth,
      opaqueTeam,
      stealthTeam,
      material,
      trianglesClose: geometryTriangleCount(kit.close),
      trianglesCombat: geometryTriangleCount(kit.combat),
      trianglesStrategic: geometryTriangleCount(kit.strategic),
    };
  }

  /** Grow only the full batch. Three.js cannot resize an uploaded attribute
   * in place. The owner colors are written as one span after placement. */
  private instanceSlot(batch:Batch,hidden=false):THREE.InstancedMesh {
    const mesh=hidden?batch.stealth:batch.opaque;
    if(mesh.count < mesh.instanceMatrix.count)return mesh;
    const capacity=mesh.instanceMatrix.count*2;
    const size=hidden?batch.stealthTeam.itemSize:batch.opaqueTeam.itemSize;
    const colors=new THREE.InstancedBufferAttribute(new Float32Array(capacity*size),size);
    if (batch.structure) {
      // Retire both VAOs before replacing the shared team attribute.
      batch.kit.close.dispose();
      batch.kit.combat.dispose();
    }
    const next=makeInstanced(mesh.geometry,hidden?this.stealthMaterial:batch.material,colors,batch.structure!==null);
    next.count=mesh.count;
    next.instanceMatrix.array.set(mesh.instanceMatrix.array);
    next.castShadow=mesh.castShadow;next.visible=mesh.visible;
    this.scene.remove(mesh);
    if (!batch.structure) mesh.geometry.dispose();
    mesh.dispose();
    this.scene.add(next);
    if(hidden){
      batch.stealth=next;batch.stealthTeam=colors;
    }else{
      batch.opaque=next;batch.opaqueTeam=colors;
    }
    return next;
  }

  private applyLodGeometry(): void {
    const apply = (batch: Batch): void => {
      if (batch.structure) {
        const geo=this.buildingTier==="close" ? batch.kit.close : batch.kit.combat;
        geo.setAttribute("instanceTeamColor",batch.opaqueTeam);
        batch.opaque.geometry=geo;
        batch.opaque.castShadow=this.lodTier!=="strategic";
        return;
      }
      const tier = batch.material === this.age1Material && this.lodTier === "strategic" ? "combat" : this.lodTier;
      const source = geometryForTier(batch.kit, tier);
      if (batch.opaque.geometry.getAttribute("position").count !== source.getAttribute("position").count) {
        batch.opaque.geometry.dispose();
        batch.stealth.geometry.dispose();
        const opaqueGeo = source.clone();
        const stealthGeo = source.clone();
        opaqueGeo.setAttribute("instanceTeamColor", batch.opaqueTeam);
        stealthGeo.setAttribute("instanceTeamColor", batch.stealthTeam);
        batch.opaque.geometry = opaqueGeo;
        batch.stealth.geometry = stealthGeo;
      }
      const impostor = usesBillboardImpostors(this.cameraController.getZoomTiles(), this.catalog.lod);
      batch.opaque.castShadow = !impostor;
      batch.stealth.castShadow = false;
    };
    for (const batch of this.unitBatches.values()) apply(batch);
    for (const batch of this.buildingBatches.values()) apply(batch);
    for (const batch of this.resourceBatches.values()) apply(batch);
  }

  private orientImpostors(): void {
    if (!usesBillboardImpostors(this.cameraController.getZoomTiles(), this.catalog.lod)) return;
    const yaw = THREE.MathUtils.degToRad(this.cameraController.getYawDeg());
    const face = (mesh: THREE.InstancedMesh): void => {
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, this.dummy.matrix);
        this.dummy.matrix.decompose(this.dummy.position, this.dummy.quaternion, this.dummy.scale);
        this.dummy.rotation.set(0, yaw, 0);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
    for (const batch of this.unitBatches.values()) {
      face(batch.opaque);
      face(batch.stealth);
    }
  }

  private rebuildInstances(deferred=false): void {
    const snap = this.snapshot;
    if (snap === null) return;
    if(!deferred) {
      this.age1Units.setView(this.cameraController.getZoomTiles(),this.cameraController.getYawDeg(),this.catalog.lod,this.cameraController.camera,this.canvas.width);
      this.age1Units.applySnapshot(snap,this.catalog);
    }
    // Interpolated frames move units only. Update buildings and terrain
    // once for the completed simulation tick, even on a 120 Hz display.
    const sceneryChanged=!deferred || this.staticTick!==snap.tick;
    this.staticTick=snap.tick;
    for (const batch of this.unitBatches.values()) {
      batch.opaque.count = 0;
      batch.stealth.count = 0;
      batch.opaque.visible = false;
      batch.stealth.visible = false;
    }
    if (sceneryChanged) {
      this.environment.applySnapshot(snap, this.catalog);
      this.age1Props.applySnapshot(snap, this.catalog);
      this.environment.setPropLayout(this.age1Props.bakedLayout());
      for(const [owner,index] of snap.playerCivIndex.entries()){
        const civ=this.registry?.civilizations[index];
        const style=civ?.architecture_set;
        this.age1Units.setCivilization(owner,civ?.id);
        this.emblems[owner]=1+Math.max(0,EMBLEM_IDS.indexOf(civ?.id??""));
        this.playerArchitecture[owner]=this.explicitArchitecture[owner] ??
          (style && isArchitectureSetId(style) ? style : "Hearth-Timber");
      }
      this.age1Units.setArchitecture(this.playerArchitecture);
      this.villageDressing.applySnapshot(snap, this.catalog, this.playerArchitecture);
      this.age1Units.shelter.setRoofs(snap, this.catalog, this.villageDressing.huts());
      this.environment.setDressingStamps(villageHutStamps(this.villageDressing.huts()));
    }
    const unitOpaqueOwners = new Map<string, number[]>();
    const unitStealthOwners = new Map<string, number[]>();
    for (const entity of snap.entities) {
      const unitId = this.catalog.unitIdByTypeIndex[entity.typeIndex] ?? this.catalog.units[entity.typeIndex]?.id;
      if (unitId === undefined) continue;
      if (isAge1RenderedUnit(unitId)) continue;
      const batch = this.unitBatches.get(unitId);
      if (batch === undefined) continue;
      const pose = entityWorldPosition(entity);
      this.dummy.position.set(pose.x, 0, pose.z);
      this.dummy.rotation.set(0, pose.facingRad, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      const stealthed = (entity.flags & EntityFlag.Stealthed) !== 0;
      const mesh = this.instanceSlot(batch,stealthed);
      const owners = stealthed
        ? (unitStealthOwners.get(unitId) ?? [])
        : (unitOpaqueOwners.get(unitId) ?? []);
      mesh.setMatrixAt(mesh.count, this.dummy.matrix);
      owners.push(entity.owner);
      mesh.count += 1;
      if (stealthed) unitStealthOwners.set(unitId, owners);
      else unitOpaqueOwners.set(unitId, owners);
    }
    for (const [unitId, owners] of unitOpaqueOwners) {
      const batch = this.unitBatches.get(unitId);
      if (batch === undefined) continue;
      writeInstanceTeamColors(batch.opaqueTeam, owners);
      batch.opaque.instanceMatrix.needsUpdate = true;
      batch.opaque.visible = batch.opaque.count > 0;
    }
    for (const [unitId, owners] of unitStealthOwners) {
      const batch = this.unitBatches.get(unitId);
      if (batch === undefined) continue;
      writeInstanceTeamColors(batch.stealthTeam, owners);
      batch.stealth.instanceMatrix.needsUpdate = true;
      batch.stealth.visible = batch.stealth.count > 0;
    }

    if (sceneryChanged) this.placeScenery(snap);
  }

  private sceneryViewChanged():boolean {
    const camera=this.cameraController.camera;
    this.viewFromWorld.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    return !this.staticView.equals(this.viewFromWorld);
  }

  private inView(x:number,z:number,radius:number):boolean {
    this.sceneryBounds.center.set(x,0,z);
    this.sceneryBounds.radius=radius;
    return this.sceneryFrustum.intersectsSphere(this.sceneryBounds);
  }

  private placeBuildings(snap:RenderSnapshot):void {
    for(const {opaque} of this.buildingBatches.values()){
      opaque.count=0;
      opaque.visible=false;
    }
    const sun=this.lighting.sun.castShadow ? this.lighting.sunDirection : null;
    const buildingOwners = new Map<string, RenderSnapshot["buildings"][number][]>();
    this.palisades.prepare(snap.buildings,this.catalog.buildingIdByTypeIndex.indexOf("palisade_wall"));
    for (const building of snap.buildings) {
      const buildingId =
        this.catalog.buildingIdByTypeIndex[building.typeIndex] ?? this.catalog.buildings[building.typeIndex]?.id;
      if (buildingId === undefined) continue;
      const architecture = this.architectureForPlayer(building.owner);
      const def = this.catalog.buildings[building.typeIndex];
      const cx=building.tileX+(def?.footprintW??1)*.5;
      const cz=building.tileY+(def?.footprintH??1)*.5;
      // Margin includes the largest roof, plus the length of its shadow.
      const margin=buildingId==="palisade_wall" && sun ? 4.6 : Math.max(def?.footprintW??1,def?.footprintH??1)*1.6+2;
      if(!this.inView(cx,cz,margin))continue;
      const progress = building.buildProgress / SCALE;
      let wall = buildingId==="palisade_wall" ? this.palisades.get(building.slot) : undefined;
      const hpRatio = building.hpMax > 0 ? building.hp / building.hpMax : 1;
      const age1 = usesAge1BuildingVisual(buildingId, architecture);
      const state=hpRatio < .4 ? "damaged" : "complete";
      let key = `${buildingId}::${architecture}`;
      if (progress < 1) {
        const regional=isAge1BuildingId(buildingId);
        const stage=regional?buildingStage(progress):progress<.34?"foundation":"scaffold";
        if (stage==="foundation" || stage==="scaffold") wall=undefined;
        const w=def?.footprintW??1,d=def?.footprintH??1;
        key = stage==="frame"||stage==="roof" ? buildingId+"::"+stage+"::"+architecture :
          age1ConstructionKey(stage,w,d)+(regional?"::"+buildingId:"");
        if(!this.buildingBatches.has(key)){
          const kit=buildAge1BuildingKit(buildingId,w,d,stage,architecture);
          this.buildingBatches.set(key,this.createBatch("bldg:"+key,kit,this.age1Material));
        }
      } else if (age1 && def) {
        key = `${buildingId}::age1::${state}::${architecture}`;
        if (wall && !wall.standard) key+="::plain";
        if (!this.buildingBatches.has(key)) {
          this.buildingBatches.set(key, this.createBatch(`bldg:${key}`,
            buildAge1BuildingKit(buildingId,def.footprintW,def.footprintH,state,architecture,wall?.standard),this.age1Material));
        }
      }
      const batch = this.buildingBatches.get(key);
      if (batch === undefined) continue;
      const owners = buildingOwners.get(key) ?? [];
      if (wall) {
        for (const matrix of wall.panels) {
          if(batch.structure && !structureInView(this.sceneryFrustum,
            this.structureBox.copy(batch.structure).applyMatrix4(matrix),sun)) continue;
          this.instanceSlot(batch).setMatrixAt(batch.opaque.count, matrix);
          owners.push(building);
          batch.opaque.count++;
        }
      } else {
        this.dummy.position.set(cx, 0, cz);
        this.dummy.rotation.set(0, buildingId==="home_base" ? .79 : 0, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        if(batch.structure && !structureInView(this.sceneryFrustum,
          this.structureBox.copy(batch.structure).applyMatrix4(this.dummy.matrix),sun)) continue;
        this.instanceSlot(batch).setMatrixAt(batch.opaque.count, this.dummy.matrix);
        owners.push(building);
        batch.opaque.count++;
      }
      if (owners.length) buildingOwners.set(key, owners);
    }
    for (const [key, owners] of buildingOwners) {
      const batch = this.buildingBatches.get(key);
      if (batch === undefined) continue;
      if(batch.opaqueTeam.itemSize===4){
        owners.forEach((b,i)=>{
          const id=this.catalog.buildingIdByTypeIndex[b.typeIndex] ?? this.catalog.buildings[b.typeIndex]?.id;
          batch.opaqueTeam.setW(i,buildingFinish(b,this.emblems[b.owner]??1)+buildingLight(b,id));
        });
      }
      writeInstanceTeamColors(batch.opaqueTeam, owners.map(b=>b.owner));
      batch.opaqueTeam.clearUpdateRanges();
      batch.opaqueTeam.addUpdateRange(0,owners.length*batch.opaqueTeam.itemSize);
      batch.opaque.instanceMatrix.clearUpdateRanges();
      batch.opaque.instanceMatrix.addUpdateRange(0,owners.length*16);
      batch.opaque.instanceMatrix.needsUpdate = true;
      batch.opaque.visible = batch.opaque.count > 0;
    }
  }

  private placeScenery(snap:RenderSnapshot):void {
    const moved=this.sceneryViewChanged();
    if(moved){
      this.staticView.copy(this.viewFromWorld);
      this.sceneryFrustum.setFromProjectionMatrix(this.staticView);
    }
    const changed=this.placements.changed(snap,this.villageDressing.huts());
    if(changed) this.hearthFire.applySnapshot(snap,this.catalog,this.playerArchitecture,this.villageDressing.vents);
    if(changed || moved) this.placeBuildings(snap);
    for(const {opaque} of this.resourceBatches.values()){
      opaque.count=0;
      opaque.visible=false;
    }
    const resourceOwners = new Map<string, number[]>();
    for (const site of snap.resources) {
      const resource = this.catalog.resources[site.resourceIndex];
      if (resource === undefined) continue;
      if (resource.id === "wood" || isHerdSite(site.siteKind) || site.siteKind === 8 || site.siteKind === 9) continue;
      if(!this.inView(site.tileX+.5,site.tileY+.5,2.25))continue;
      const resourceKey=site.siteKind===1?"river_access":resource.id;
      const batch = this.resourceBatches.get(resourceKey);
      if (batch === undefined) continue;
      this.dummy.position.set(site.tileX + 0.5, 0, site.tileY + 0.5);
      let rotation=(site.tileX*1.73+site.tileY*2.37)%(2*Math.PI);
      if(resourceKey==="river_access" && this.groundMap) rotation=shoreAngle(this.groundMap,site.tileX,site.tileY);
      this.dummy.rotation.set(0,rotation,0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      this.instanceSlot(batch).setMatrixAt(batch.opaque.count, this.dummy.matrix);
      const owners = resourceOwners.get(resourceKey) ?? [];
      owners.push(0);
      resourceOwners.set(resourceKey, owners);
      batch.opaque.count += 1;
    }
    for (const [id, owners] of resourceOwners) {
      const batch = this.resourceBatches.get(id);
      if (batch === undefined) continue;
      writeInstanceTeamColors(batch.opaqueTeam, owners);
      batch.opaque.instanceMatrix.needsUpdate = true;
      batch.opaque.visible = batch.opaque.count > 0;
    }
  }

  private projectLiveUnits(): ProjectedUnit[] {
    const snap = this.snapshot;
    if (snap === null) return [];
    const out: ProjectedUnit[] = [];
    for (const entity of snap.entities) {
      const pose = entityWorldPosition(entity);
      const id = this.catalog.unitIdByTypeIndex[entity.typeIndex] ?? this.catalog.units[entity.typeIndex]?.id ?? "";
      const offset = age1IdleSpread(id, entity.slot, entity.orderType ?? 0, entity.animBits ?? 0);
      const screen = this.cameraController.worldToScreen(pose.x + offset.dx, 0.6, pose.z + offset.dz);
      out.push({ slot: entity.slot, screenX: screen.x, screenY: screen.y });
    }
    return out;
  }

  private liveInstanceCount(): number {
    let n = 0;
    for (const batch of this.unitBatches.values()) n += batch.opaque.count + batch.stealth.count;
    n += this.age1Units.instanceCount();
    for (const batch of this.buildingBatches.values()) n += batch.opaque.count;
    for (const batch of this.resourceBatches.values()) n += batch.opaque.count;
    return n;
  }

  private estimateDrawCalls(): number {
    let calls = this.environment.drawCalls() + this.age1Props.drawCalls() + this.villageDressing.drawCalls() + this.hearthFire.drawCalls();
    const countBatch = (batch: Batch): void => {
      if (batch.opaque.count > 0) calls += 1;
      if (batch.stealth.count > 0) calls += 1;
    };
    for (const batch of this.unitBatches.values()) countBatch(batch);
    calls += this.age1Units.drawCalls();
    for (const batch of this.buildingBatches.values()) countBatch(batch);
    for (const batch of this.resourceBatches.values()) countBatch(batch);
    return calls;
  }

  private estimateTriangles(): number {
    let tris = 2 + this.mapWidthTiles * this.mapHeightTiles * 2;
    const add = (batch: Batch): void => {
      const per = batch.structure ? geometryTriangleCount(batch.opaque.geometry) :
        this.lodTier === "close"
          ? batch.trianglesClose
          : this.lodTier === "combat"
            ? batch.trianglesCombat
            : batch.trianglesStrategic;
      tris += per * (batch.opaque.count + batch.stealth.count);
    };
    for (const batch of this.unitBatches.values()) add(batch);
    tris += this.age1Units.triangles(this.lodTier);
    for (const batch of this.buildingBatches.values()) add(batch);
    for (const batch of this.resourceBatches.values()) add(batch);
    return tris;
  }

  private estimateTextureVramMb(): number {
    const shadow = this.budget.shadowMapSize;
    const shadowBytes = shadow > 0 ? shadow * shadow * 4 : 0;
    // One resident building atlas (including mips), plus character and shadow storage.
    const sheets = Number(this.age1Atlas !== null);
    const atlasBytes = sheets * Math.ceil(1024 * 1024 * 4 * 4 / 3);
    return (shadowBytes + atlasBytes + this.age1Units.textureBytes) / (1024 * 1024);
  }
}

/** The planks run from dry ground into the prevailing river channel. */
export function shoreAngle(terrain:TerrainMapView,x:number,y:number):number{
  let sx=0,sz=0;
  for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++){
    const tx=x+dx,tz=y+dz;
    if(tx<0||tz<0||tx>=terrain.width||tz>=terrain.height||(!dx&&!dz))continue;
    const type=terrain.tiles[tz*terrain.width+tx];
    if(type!==1 && type!==2)continue;
    const force=1/(dx*dx+dz*dz);
    sx+=dx*force;
    sz+=dz*force;
  }
  return Math.atan2(sx,sz);
}
