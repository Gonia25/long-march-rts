import {corpseVisible,deathMarchState,deathSignature,updateDeathLod} from "./deathSignatures";
import {NONMACHINE_PRESENCE,PRESENCE_ATTRIBUTES,PRESENCE_RIG_KIND,quantizedPresence,validPresence,type NonMachinePresence} from "./signatures/nonmachinePresence";
import { presentation } from "../sim/data/presentation";
/**
 * WebGL2 Three.js isometric renderer.
 * InstancedMesh batches per archetype, 3-tier LOD, snapshot ingest, picking,
 * rectangle/lasso queries, and iPad perf telemetry.
 */

import { isHerdSite } from "../sim/world/siteDisplay";
import * as THREE from "three";
import { SCALE } from "../sim/math/fixed";
import { EntityFlag } from "../sim/worldState";
import type { TerrainThemeId } from "../terrainThemes";
import { IsometricCameraController } from "./IsometricCameraController";
import { lodTierForZoom, usesBillboardImpostors } from "./lod";
import { eraUnitLods, type EraUnitLodBatch } from "./eraUnitLod";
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
import { shelterShadows, structuralTier, structureInView, translatedStructureInView } from "./age1/shelter";
import { buildingStage } from "./age1/raising";
import { buildCapital, capitalVisualKey } from "./era2/capitals";
import { buildingStyle } from "./era2/buildingStyle";
import { BuildingInstances } from "./age1/buildingInstances";
import { PalisadeLayout } from "./age1/palisade";
import { buildingWear } from "./buildingWear";
import { BuildingAftermath } from "./buildingAftermath";
import { BuildingActivityLayer } from "./buildingActivityLayer";
import { HearthFireLayer } from "./age1/hearthFire";
import { EMBLEM_IDS } from "./age1/emblems";
import { supplyKit } from "./age1/supplies";
import { VillageDressingLayer } from "./age1/villageDressing";
import { villageHutStamps } from "./age1/villageLayout";
import { buildEraUnitKit, buildHeroPortrait, hasEraUnit } from "./eraUnits";
import { airAnchor } from "./eraUnits/air";
import { eraDepth,createGateMaterial } from "./era2/masonryMaterial";
import {GatePresentation} from "./gatePresentation";
import { buildEraBuilding, createEraBuildingMaterial, EraWallLayout, hasEraBuilding } from "./era2/architecture";
import { instanceData, instanceGeometry, MAX_INSTANCES } from "./age1/units/instanceBuffers";
import { GroundContacts, walkerStance } from "./age1/units/contact";
import { MarchPoses, marchRig, type MarchRig, marchDepthMaterial, marchMaterial, marchSheetBytes, writeMarchTransform, type MarchActionStyle } from "./march";
import { motionSignature,setSignatureValues,uploadSignatureRange,type MotionSignatureProfile } from "./motionSignatures";
import { SIM_TICK_HZ } from "../sim/world/clock";
import { teamColorRgb } from "./teamColors";
import { VfxLayer, type OrderMarker, type VfxSelection } from "./vfx/index";
import type { DisplayContactNotice } from "./vfx/displayContact";
import { AvatarHelices, visibleAvatarHelix } from "./vfx/avatarHelices";
import { AgeCelebration } from "./vfx/ageCelebration";
import {
  age1ConstructionKey,
  isAge1BuildingId,
  buildAge1BuildingKit,
  createAge1BuildingMaterial,
  loadAge1BuildingAtlas,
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
// Only the directional shadow camera can see this layer. Main-camera
// colour, selection and contact streams remain on the ordinary layer.
const UNIT_SHADOW_LAYER = 1;

interface Batch {
  key: string;
  kit: MeshKit;
  lodSource: THREE.BufferGeometry;
  commander?: string;
  portrait?: THREE.BufferGeometry;
  shadowProxy?: THREE.InstancedMesh;
  unitBounds: THREE.Box3|null;
  structure: THREE.Box3|null;
  opaque: THREE.InstancedMesh;
  stealth: THREE.InstancedMesh;
  opaqueTeam: THREE.InstancedBufferAttribute;
  stealthTeam: THREE.InstancedBufferAttribute;
  material: THREE.Material;
  animated:boolean;
  signature?:MotionSignatureProfile|undefined;
  lastUsed: number;
  wideContact: boolean;
  soleOffset: number;
  opaqueRootEnd:number;
  deathStart:number;
  stealthRootEnd:number;
  opaqueSignatureStart:number;opaqueSignatureEnd:number;
  stealthSignatureStart:number;stealthSignatureEnd:number;
  opaqueTintChanged?: boolean;
  stealthTintChanged?: boolean;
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
  const geo = structure ? geometry : instanceGeometry(geometry);
  if (geo.hasAttribute("marchMotion")) {
    geo.setAttribute("instanceMarch", instanceData(4,teamAttr.count));
    geo.setAttribute("instancePlanar", instanceData(4,teamAttr.count));
    if(material instanceof THREE.ShaderMaterial&&material.defines.MARCH_SIGNATURE)geo.setAttribute("instanceSignature",instanceData(4,teamAttr.count));
  }
  if(structure&&geo.hasAttribute("gateLeafSide"))geo.setAttribute("instanceGatePose",instanceData(3,teamAttr.count));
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

// Render slots follow culling, concealment, transfers and falls. Compare the
// actual three floats at the destination instead of assuming stable indices.
function setActorInk(batch:Batch,hidden:boolean,index:number,rgb:ReturnType<typeof teamColorRgb>):void {
  const tint=hidden?batch.stealthTeam:batch.opaqueTeam;
  const k=index*3, a=tint.array;
  if(a[k]===Math.fround(rgb.r) && a[k+1]===Math.fround(rgb.g) && a[k+2]===Math.fround(rgb.b))return;
  tint.setXYZ(index,rgb.r,rgb.g,rgb.b);
  if(hidden)batch.stealthTintChanged=true;
  else batch.opaqueTintChanged=true;
}

function upload(attr:THREE.BufferAttribute,count:number):void {
  attr.clearUpdateRanges();
  attr.addUpdateRange(0,count*attr.itemSize);
  attr.needsUpdate=true;
}

function uploadActors(mesh:THREE.InstancedMesh,tint:THREE.InstancedBufferAttribute,rootEnd:number,changed:boolean|undefined,signatureStart:number,signatureEnd:number):void {
  mesh.visible=true;
  const pose=mesh.geometry.getAttribute("instanceMarch") as THREE.InstancedBufferAttribute|undefined;
  const planar=mesh.geometry.getAttribute("instancePlanar") as THREE.InstancedBufferAttribute|undefined;
  const root=planar ?? mesh.instanceMatrix;
  if(!pose) upload(root,mesh.count);
  else if(rootEnd) upload(root,Math.max(rootEnd,(root.updateRanges[0]?.count??0)/root.itemSize));
  if (pose) upload(pose,mesh.count);
  const signature=mesh.geometry.getAttribute("instanceSignature");
  if(signature)uploadSignatureRange(signature as THREE.BufferAttribute,signatureStart,signatureEnd);
  if (changed) {
    // A camera update may reduce count before WebGL consumes this range.
    // Preserve any wider pending write so a later reveal gets the right dye.
    upload(tint,Math.max(mesh.count,(tint.updateRanges[0]?.count??0)/3));
  }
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
  private readonly buildingActivity: BuildingActivityLayer;
  private readonly buildingAftermath: BuildingAftermath;
  private readonly celebrations:AgeCelebration;
  private readonly colorGrade: ColorGrade | null;
  private elapsedSec = 0;
  private showSigns=true;
  private treeShadows=true;
  private dynamicShadows=true;
  private cinematicColorGrade=true;
  private crowdShadowProxy=false;

  get hasLightingPresets():boolean{return this.colorGrade!==null;}

  setTreeShadows(enabled:boolean):void {
    this.treeShadows=enabled;this.environment.setTreeShadows(enabled);
  }

  setDynamicShadows(enabled:boolean):void {
    this.dynamicShadows=enabled;
    const active=enabled && this.budget.shadowMapSize>0;
    this.lighting.sun.castShadow=active;
    if(this.renderer)this.renderer.shadowMap.enabled=active;
    // Contact shadows and conservative view bounds must refresh even on a
    // paused camera, without changing any simulation or visibility packet.
    if(this.snapshot)this.placeUnits(this.snapshot);
  }

  setCinematicColorGrade(enabled:boolean):void { this.cinematicColorGrade=enabled; }

  getDisplaySettings():{dynamicShadows:boolean;treeShadows:boolean;cinematicColorGrade:boolean} {
    const dynamicShadows=this.dynamicShadows && this.budget.shadowMapSize>0;
    return {dynamicShadows,treeShadows:dynamicShadows && this.treeShadows && this.quality!=="low",
      cinematicColorGrade:this.cinematicColorGrade && this.colorGrade!==null};
  }

  // Photo mode sleeps between camera gestures. Repaint once if a deferred
  // sculpt arrives while the camera is still and the clock is paused.
  private readonly redrawPortrait=()=>this.render(0);

  setPortrait(enabled:boolean,light:import("./lighting/skylight").LightPreset="noon",signs=false):void{
    this.showSigns=!enabled||signs;
    this.colorGrade?.light(enabled?light:"noon",enabled?1:0);
    this.age1Units.showSigns(this.showSigns);
    this.age1Units.onCourtReady=enabled ? this.redrawPortrait : undefined;
    if (this.contacts) this.contacts.mesh.material.uniforms.uShowTeam!.value=this.showSigns?1:0;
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
  private readonly byUnitType: (Batch|undefined)[]=[];
  private readonly buildingBatches = new Map<string, Batch>();
  private readonly placements = new BuildingInstances();
  private readonly palisades = new PalisadeLayout();
  private eraWalls?: EraWallLayout;
  private masonry?: THREE.ShaderMaterial;
  private gateMasonry?:THREE.ShaderMaterial;
  private readonly gatePresentation=new GatePresentation();
  private readonly gateBindings=new Map<number,{batch:Batch;index:number}>();
  private masonryBytes = 0;
  private readonly march: THREE.ShaderMaterial;
  private readonly infantry:THREE.ShaderMaterial;
  // The PCF receiver compares the sun's depth texture. A duplicate
  // packed colour output is redundant even on a static building.
  private readonly structureDepth=new THREE.MeshDepthMaterial({colorWrite:false});
  private readonly infantryDepth:THREE.MeshDepthMaterial;
  private readonly marchDepth: THREE.MeshDepthMaterial;
  private readonly concealed: THREE.ShaderMaterial;
  private avatarMaterials?:{general:THREE.ShaderMaterial;concealed:THREE.ShaderMaterial;generalDepth:THREE.MeshDepthMaterial};
  private signatureMaterials?:{general:THREE.ShaderMaterial;foot:THREE.ShaderMaterial;concealed:THREE.ShaderMaterial;generalDepth:THREE.MeshDepthMaterial;footDepth:THREE.MeshDepthMaterial};
  private presenceMaterials=new Map<string,{general:THREE.ShaderMaterial;foot:THREE.ShaderMaterial;concealed:THREE.ShaderMaterial;generalDepth:THREE.MeshDepthMaterial;footDepth:THREE.MeshDepthMaterial}>();
  private readonly poses = new MarchPoses();
  private readonly marchStyles:MarchActionStyle[];
  private readonly marchRigs:MarchRig[];
  private readonly marchTracking:boolean;
  private readonly marchEligible:Uint8Array;
  private readonly observedRecipes:(NonNullable<MotionSignatureProfile["observed"]>|undefined)[];
  private readonly hearthActors:RenderSnapshot["entities"]=[];
  private readonly inks = Array.from({length:8}, (_,i)=>teamColorRgb(i));
  private contacts?: GroundContacts;
  private serial = 0;
  private groundMap?:TerrainMapView;
  private surveyed:Uint8Array|undefined;
  private civicSurveyed:Uint8Array|undefined;
  private readonly resourceBatches = new Map<string, Batch>();
  private readonly resourceLayout:number[]=[];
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
  private avatarHelices?:AvatarHelices;
  private readonly age1Units: Age1UnitLayer;
  private signatureDeathFog:Uint8Array|undefined;

  private readonly shroud=new Shroud();
  private readonly governor=new ResolutionGovernor();
  private buildingTier:LodTier="close";
  private staticTick=-1;
  private readonly viewFromWorld=new THREE.Matrix4();
  private readonly staticView=new THREE.Matrix4();
  private readonly sceneryFrustum=new THREE.Frustum();
  private readonly sceneryBounds=new THREE.Sphere();
  private readonly structureBox=new THREE.Box3();
  private readonly unitView=new THREE.Matrix4();
  private readonly unitProjection=new THREE.Matrix4();
  private readonly unitFrustum=new THREE.Frustum();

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
    this.marchTracking=!options.hearthOnly;
    if(this.marchTracking) {
      const limit=this.quality==="auto_ipad" || this.quality==="low" ? 32 : 64;
      this.vfx.onMarchFall=(actor,tick,side)=>this.poses.fall(actor,tick,limit,corpseVisible(this.signatureDeathFog,this.mapWidthTiles,actor.posX/SCALE,actor.posY/SCALE)?deathSignature(this.catalog.unitIdByTypeIndex[actor.typeIndex]):undefined,side);
    }
    this.marchEligible=Uint8Array.from(this.catalog.unitIdByTypeIndex,id=>isAge1RenderedUnit(id)?0:1);
    const profiles=this.registry&&this.marchTracking?presentation(this.registry):undefined;
    if(profiles)this.vfx.setProfiles(profiles);
    this.vfx.setDisplayHeading(slot=>this.poses.displayHeading(slot));
    this.vfx.setTerminalDisplayHeading(actor=>this.poses.terminalDisplayHeading(actor));
    this.marchRigs=this.catalog.unitIdByTypeIndex.map(marchRig);
    this.observedRecipes=this.catalog.unitIdByTypeIndex.map(id=>motionSignature(id)?.movement.observed);
    this.marchStyles=this.catalog.unitIdByTypeIndex.map(id=>{
      const profile=profiles?.get(id);
      if(profile?.strike==="heal")return "support";
      if(id==="fishing_raft"||id==="fishing_boat"||id==="steam_trawler"||id==="auto_harvester_ship")return "work";
      return profile?.strike==="blade"||profile?.strike==="siege"&&profile.range<=2?"melee":"ranged";
    });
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
    this.march = marchMaterial(this.age1Material,false);
    this.marchDepth = marchDepthMaterial(this.march);
    this.infantry = marchMaterial(this.age1Material,false,true);
    this.infantry.uniforms.uMarchTime=this.march.uniforms.uMarchTime!;
    this.infantryDepth = marchDepthMaterial(this.infantry);
    this.concealed = marchMaterial(this.age1Material,true);
    const baseUrl = typeof import.meta !== "undefined" && import.meta.env?.BASE_URL ? import.meta.env.BASE_URL : "/";
    loadAge1BuildingAtlas(this.age1Material, baseUrl, (texture) => {
      this.age1Atlas = texture;
    });

    this.renderer = this.createRenderer();
    this.lighting = new LightingRig(this.scene, this.renderer, {
      quality: this.quality,
      shadowMapSize: this.budget.shadowMapSize,
    });
    this.lighting.sun.shadow.camera.layers.enable(UNIT_SHADOW_LAYER);
    this.environment = new Age1Environment(this.mapWidthTiles, this.mapHeightTiles, this.quality);
    this.environment.onTimberImpact=(x,z)=>this.vfx.timberImpact(x,z);
    this.scene.add(this.environment.group);
    void this.environment.startLoad().catch(()=>{ /* The procedural fallback stays playable. */ });
    this.age1Props = new Age1PropsLayer(this.quality, this.age1Material);
    this.scene.add(this.age1Props.group);
    this.villageDressing = new VillageDressingLayer(this.age1Material, this.quality);
    this.scene.add(this.villageDressing.group);
    this.hearthFire = new HearthFireLayer(this.quality);
    this.buildingActivity=new BuildingActivityLayer();
    this.buildingAftermath=new BuildingAftermath();
    this.scene.add(this.buildingAftermath.mesh);
    this.scene.add(this.buildingActivity.group);
    this.age1Material.uniforms.uPulse=this.hearthFire.radiance.uPulse;
    this.scene.add(this.hearthFire.group);
    this.celebrations=new AgeCelebration(this.catalog);
    this.scene.add(this.celebrations.group);
    this.colorGrade = this.quality === "low" || this.renderer === null ? null : new ColorGrade(this.width, this.height,this.quality==="high"||this.quality==="auto_ipad");
    this.colorGrade?.setSize(this.width,this.height,this.dpr);
    this.age1Units = new Age1UnitLayer(this.scene, (clip, x, z) => this.vfx.workImpact(clip, x, z), this.quality, this.hearthFire.radiance,(resource,x,y,z,phase)=>this.vfx.primalResourceTransfer(resource,x,y,z,phase),{pending:(a,t)=>this.vfx.primalFittedPending(a,t),emit:(a,t,x,y,z)=>this.vfx.primalFittedSource(a,t,x,y,z)});
    this.ensureCatalogBatches(!!options.hearthOnly);
    // Decode the single masonry sheet alongside the opening on multi-age maps.
    if(!options.hearthOnly && typeof Image!=="undefined")this.eraMaterial();
    this.cameraController.jumpToWorld(this.mapWidthTiles * 0.5, this.mapHeightTiles * 0.5);
  }

  async prepareOpening():Promise<void> {
    await Promise.allSettled([this.age1Units.loaded,this.environment.startLoad()]);
  }

  resetPlayback():void {
    this.poses.begin(-1);
    this.vfx.resetPlayback();
    this.avatarHelices?.reset();
    this.buildingActivity.reset();
    this.gatePresentation.reset();this.gateBindings.clear();
    this.buildingAftermath.reset();
    this.celebrations.reset();
    this.age1Units.resetPlayback();
    this.staticTick=-1;
    this.placements.reset();
    this.snapshot=null;
    this.civicSurveyed=undefined;
    this.signatureDeathFog=undefined;
    this.hearthActors.length=0;
    if (this.contacts) this.contacts.mesh.count=0;
  }

  /** Ingest every simulation tick even if multiple packets precede a draw. */
  observeTick(snapshot:RenderSnapshot,fog?:Uint8Array):void {
    if(fog)this.civicSurveyed=fog;
    this.signatureDeathFog=fog;
    this.age1Units.observeDeathVisibility(fog,this.mapWidthTiles);
    this.poses.cullSignatureFalls(fog,this.mapWidthTiles);
    if(fog && (snapshot.tick<3 || snapshot.tick%3===0)) this.shroud.observe(fog,this.mapWidthTiles,this.mapHeightTiles);
    // Tile changes arrive every fourth tick, before the next visibility sample.
    if(snapshot.tick%4===0)this.surveyed=fog;
    // Match VFX ingestion: a native release cannot disappear merely because
    // a worker packet arrived between displayed frames.
    if(this.marchTracking){
      this.poses.begin(snapshot.tick);
      for(const entity of snapshot.entities)if(this.marchEligible[entity.typeIndex])this.poses.observe(entity,this.marchRigs[entity.typeIndex],snapshot.confirmedDeaths?.has(entity.slot)?undefined:this.observedRecipes[entity.typeIndex],!snapshot.confirmedDeaths?.has(entity.slot));
    }
    this.environment.observeTraffic(snapshot);
    this.buildingActivity.observe(snapshot,this.catalog);
    this.gatePresentation.observe(snapshot,this.catalog,this.elapsedSec);
    this.buildingAftermath.observe(snapshot,this.catalog,fog,this.mapWidthTiles);
    this.vfx.ingest(snapshot,false);
    this.celebrations.observe(snapshot);
  }

  applySnapshot(input: ArrayBuffer | RenderSnapshot, deferred = false): void {
    // Keep local visibility metadata on already decoded, interpolated frames.
    this.snapshot = input instanceof ArrayBuffer ? decodeRenderSnapshot(input) : input;
    this.gatePresentation.observe(this.snapshot,this.catalog,this.elapsedSec);
    this.rebuildInstances(deferred);
    if (this.snapshot !== null) {
      this.buildingActivity.observe(this.snapshot,this.catalog);
      this.vfx.ingest(this.snapshot);
      this.celebrations.observe(this.snapshot);
    }
  }

  setSelection(selection: VfxSelection): void {
    this.vfx.setSelection(selection);
  }

  /** Read-only presentation timing receipt for an existing native pair.
   * Audio may subscribe to the admitted visual arrival, not predict a flight. */
  setDisplayContactObserver(observer?: (notice:DisplayContactNotice)=>void):void {
    this.vfx.onDisplayContact=observer;
  }

  pushOrderMarker(marker: OrderMarker): void {
    this.vfx.pushMarker(marker);
  }

  /** Presentation-only landscape identity; the native terrain and map
   * data, occupancy, terrain costs, simulation and replay remain untouched. */
  getTerrainTheme():TerrainThemeId {return this.environment.getTerrainTheme();}
  getAuthoredDecorationCount():number{return this.environment.getAuthoredDecorationCount();}
  getCivicPavingStats():{count:number;styles:number[]} {return {count:this.environment.civicPaverCount,styles:this.environment.civicPaverStyles};}
  setTerrainTheme(theme:TerrainThemeId):void {
    this.environment.setTerrainTheme(theme);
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
    this.civicSurveyed=undefined;
    this.signatureDeathFog=undefined;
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
      shadowMapSize: this.getDisplaySettings().dynamicShadows?this.budget.shadowMapSize:0,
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
    this.buildingTier=tier;
    // A paused or interpolated frame can still have a new camera position.
    if(this.snapshot && this.sceneryViewChanged()) this.placeScenery(this.snapshot);
    // A camera-only pan or photo mode must reveal the same actors without a
    // simulation packet; use the view matrix from the last unit placement.
    if(this.snapshot && this.unitViewChanged()) this.placeUnits(this.snapshot);
    // Geometry is refreshed only for batches that will really be drawn.
    // In a full 18-age match most registered archetypes are absent.
    this.applyLodGeometry();
    this.orientImpostors();
    this.vfx.update(frameTimeMs, this.cameraController.camera);
    this.celebrations.update(frameTimeMs);
    if(!this.showSigns)this.vfx.showSigns(false);
    this.age1Units.tick(frameTimeMs / 1000);
    this.age1Units.setView(
      this.cameraController.getZoomTiles(),
      this.cameraController.getYawDeg(),
      this.catalog.lod,
      this.cameraController.camera,
      this.canvas.width,
    );
    if (this.snapshot !== null) this.age1Units.applySnapshot(this.snapshot, this.catalog,
      this.marchTracking ? this.hearthActors : this.snapshot.entities);
    if(this.snapshot!==null)this.vfx.finishPrimalFitted(this.snapshot.tick);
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
    this.flushGatePoses();
    this.hearthFire.update(Math.max(0, frameTimeMs) / 1000);
    this.buildingActivity.update(frameTimeMs/1000,this.cameraController.camera);
    this.buildingAftermath.update(frameTimeMs/1000,this.cameraController.camera);
    if (this.renderer === null) return;
    this.shroud.project(corners);
    if(lastDpr!==this.dpr){
      this.renderer.setPixelRatio(this.dpr);
      this.colorGrade?.setSize(this.width,this.height,this.dpr);
    }
    if (this.colorGrade !== null && this.cinematicColorGrade) {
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
    this.poses.begin(-1);
    this.contacts?.dispose();
    this.gateMasonry?.dispose();
    this.masonry?.dispose();
    this.infantryDepth.dispose();
    this.structureDepth.dispose();
    this.infantry.dispose();
    this.marchDepth.dispose();
    this.march.dispose();
    this.concealed.dispose();
    if(this.signatureMaterials)for(const m of Object.values(this.signatureMaterials))m.dispose();
    if(this.avatarMaterials)for(const m of Object.values(this.avatarMaterials))m.dispose();
    for (const batch of [...this.unitBatches.values(), ...this.buildingBatches.values(), ...this.resourceBatches.values()]) {
      this.releaseBatch(batch);
    }
    this.environment.dispose();
    this.age1Props.dispose();
    this.villageDressing.dispose();
    this.hearthFire.dispose();
    this.buildingActivity.dispose();
    this.buildingAftermath.dispose();
    this.colorGrade?.dispose();
    this.vfx.dispose();
    this.avatarHelices?.dispose();
    this.celebrations.dispose();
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
    // Custom scenario actors without a canonical art family retain the
    // compatibility mesh. No later-age model is built at a Hearth opening.
    for (const unit of this.catalog.units) {
      if ((hearthOnly && unit.age > 1) || hasEraUnit(unit.id) || isAge1RenderedUnit(unit.id)) continue;
      this.unitBatches.set(unit.id, this.createBatch(`unit:${unit.id}`, buildUnitMesh(unit.id)));
    }
    for (const resource of this.catalog.resources) {
      if(resource.id==="water"){
        this.resourceBatches.set("river_access",this.createBatch("res:river_access",supplyKit("river_access")!,this.age1Material));
      }
      const site = supplyKit(resource.id);
      this.resourceBatches.set(resource.id, this.createBatch(`res:${resource.id}`, site ?? buildResourceMesh(resource.id, resource.colorHex), site ? this.age1Material : this.opaqueMaterial));
    }
  }

  private gateMaterial():THREE.ShaderMaterial{return this.gateMasonry??=createGateMaterial(this.eraMaterial());}

  private eraMaterial(): THREE.ShaderMaterial {
    return this.masonry ??= createEraBuildingMaterial(this.age1Material, import.meta.env?.BASE_URL ?? "/", sheet=>{
      const {width,height} = sheet.image as HTMLImageElement;
      this.masonryBytes = Math.ceil(width*height*4*4/3);
    });
  }

  /** Opt-in materials are lazy: a Primal-only match or any other unit kit
   * pays no additional shader or instance-buffer cost. */
  private signatureMaterialSet(){
    if(!this.signatureMaterials){
      const general=marchMaterial(this.age1Material,false,false,true),foot=marchMaterial(this.age1Material,false,true,true),concealed=marchMaterial(this.age1Material,true,false,true);
      for(const m of [general,foot,concealed])m.uniforms.uMarchTime=this.march.uniforms.uMarchTime!;
      this.signatureMaterials={general,foot,concealed,generalDepth:marchDepthMaterial(general),footDepth:marchDepthMaterial(foot)};
    }
    return this.signatureMaterials;
  }

  /** Only the Avatar's lazy material compiles its independent arm branch.
   * Other roster entries use the unchanged shared shader variants. */
  private presenceMaterialSet(presence:NonMachinePresence,foot:boolean){
    const cached=this.presenceMaterials.get(presence.id);if(cached)return cached;
    // Same quantized coefficients as the packed proof; calculate once, not
    // in the vertex shader. Per-archetype materials share the shader program
    // and surface/time uniforms, and are released with their unit batch.
    const [idle,gait,action]=quantizedPresence(presence);
    const values=[new THREE.Vector4(...idle),new THREE.Vector4(...gait),new THREE.Vector4(...action)] as const;
    const visible=marchMaterial(this.age1Material,false,foot,true,false,true,values),concealed=marchMaterial(this.age1Material,true,false,true,false,true,values);
    for(const m of [visible,concealed])m.uniforms.uMarchTime=this.march.uniforms.uMarchTime!;
    const depth=marchDepthMaterial(visible),set={general:visible,foot:visible,concealed,generalDepth:depth,footDepth:depth};
    this.presenceMaterials.set(presence.id,set);return set;
  }

  private avatarMaterialSet(){
    if(!this.avatarMaterials){
      const general=marchMaterial(this.age1Material,false,false,true,true),
        concealed=marchMaterial(this.age1Material,true,false,true,true);
      for(const m of [general,concealed])m.uniforms.uMarchTime=this.march.uniforms.uMarchTime!;
      this.avatarMaterials={general,concealed,generalDepth:marchDepthMaterial(general)};
    }
    return this.avatarMaterials;
  }

  private unitBatch(id:string):Batch {
    const existing = this.unitBatches.get(id);
    if (existing) return existing;
    const kit = hasEraUnit(id) ? buildEraUnitKit(id) : buildUnitMesh(id);
    const active = kit.close.hasAttribute("marchMotion");
    const foot=active && marchRig(id).kind===0;
    const signature=active?motionSignature(id)?.movement:undefined;
    const avatar=signature&&id==="singularity_avatar"?this.avatarMaterialSet():undefined;
    const authored=NONMACHINE_PRESENCE[id];
    const presence=active&&signature&&authored&&validPresence(authored)&&marchRig(id).kind===PRESENCE_RIG_KIND[authored.body]?authored:undefined;
    const special=signature&&!avatar?(presence?this.presenceMaterialSet(presence,foot):this.signatureMaterialSet()):undefined;
    const batch = this.createBatch("unit:"+id,kit,active?(foot?(special?.foot??this.infantry):(avatar?.general??special?.general??this.march)):this.opaqueMaterial,signature,presence);
    if(active && id.startsWith("hero_a"))batch.commander=id;
    if(active)batch.opaque.customDepthMaterial=foot?(special?.footDepth??this.infantryDepth):(avatar?.generalDepth??special?.generalDepth??this.marchDepth);
    if(active && kit.close.boundingBox)this.vfx.setUnitBounds(id,kit.close.boundingBox,kit.close);
    const def = this.registry?.unitsById.get(id) ?? this.registry?.mercenariesById.get(id);
    batch.wideContact = !!def && !["light_bio","heavy_bio","stealth_bio"].includes(def.armor_class);
    // Keep ring size coupled to the catalogue. Only the soft ground
    // contact follows the actual chassis instead of the armour class.
    batch.soleOffset=foot && batch.wideContact ? -.2 : walkerStance[id] ?? 0;
    this.unitBatches.set(id,batch);
    return batch;
  }

  private releaseBatch(batch:Batch):void {
    const presenceId=batch.key.startsWith("unit:")?batch.key.slice(5):"";
    const presenceSet=this.presenceMaterials.get(presenceId);
    if(presenceSet){for(const m of new Set(Object.values(presenceSet)))m.dispose();this.presenceMaterials.delete(presenceId);}
    batch.opaque.removeFromParent();
    batch.stealth.removeFromParent();
    if (!batch.structure) batch.opaque.geometry.dispose();
    batch.stealth.geometry.dispose();
    batch.opaque.dispose();
    batch.stealth.dispose();
    batch.portrait?.dispose();
    if(batch.shadowProxy){batch.shadowProxy.removeFromParent();batch.shadowProxy.geometry.dispose();batch.shadowProxy.dispose();}
    for (const g of new Set([batch.kit.close,batch.kit.combat,batch.kit.strategic])) g.dispose();
  }

  /** Long matches can pass through hundreds of different kit combinations.
   * Keep small, recently visited collections warm. A visible batch or a
   * still-present actor can never be evicted during placement. */
  private retireDormant(batches:Map<string,Batch>):void {
    if (batches.size <= 64) return;
    for (const [key,batch] of batches) {
      if (batch.opaque.count || batch.stealth.count || batch.lastUsed+300 >= this.serial) continue;
      this.releaseBatch(batch);
      batches.delete(key);
      if (batches===this.unitBatches) this.byUnitType.length=0;
    }
  }

  private createBatch(key: string, kit: MeshKit, material: THREE.Material = this.opaqueMaterial,signature?:MotionSignatureProfile,presence?:NonMachinePresence): Batch {
    const animated=material===this.march || material===this.infantry || !!signature;
    const surface=material===this.age1Material || material===this.masonry || material===this.gateMasonry;
    const size=surface ? 4 : 3;
    const opaqueTeam = new THREE.InstancedBufferAttribute(new Float32Array(INITIAL_INSTANCES * size), size);
    // Structural kits belong to one batch. Bind the instances to the
    // original buffers. No stealth duplicate and no deep clone per pinch.
    const structure=surface && kit.close.userData.shadowCount!==undefined;
    const stealthTeam = new THREE.InstancedBufferAttribute(new Float32Array((structure?1:INITIAL_INSTANCES)*3),3);
    const tier=structure ? this.buildingTier : this.lodTier;
    const geometry = geometryForTier(kit,surface && tier==="strategic"?"combat":tier);
    // Bound every LOD conservatively, including arbitrary yaw and billboard
    // rotation. The bounds are independent of snapshot selection or gameplay.
    let unitBounds:THREE.Box3|null=null;
    if(key.startsWith("unit:") || key.startsWith("merc:")) {
      const bound=new THREE.Box3();
      for(const source of [kit.close,kit.combat,kit.strategic]){
        if(!source.boundingBox)source.computeBoundingBox();
        if(source.boundingBox) bound.union(source.boundingBox);
      }
      if(!bound.isEmpty()){
        const radius=Math.max(Math.hypot(bound.min.x,bound.min.z),Math.hypot(bound.min.x,bound.max.z),
          Math.hypot(bound.max.x,bound.min.z),Math.hypot(bound.max.x,bound.max.z));
        bound.min.x=bound.min.z=-radius;
        bound.max.x=bound.max.z=radius;
        // Airframes and their ground rings can cross opposite screen edges
        // independently. Keep either end visible even with shadows off.
        if(animated) bound.min.y=Math.min(0,bound.min.y);
        // Account for the reach of a thrust, overhead cuts and aircraft bank.
        if (animated) {
          const reach=bound.max.y>1.82 && bound.max.z<1.6 ? 1.16 : .8;
          bound.expandByVector(this.dummy.position.set(reach,.51,reach));
          if(signature)bound.expandByScalar(.24);
          // The lifted counterweight arm clears the stowed bounding box.
          if(key==="unit:trebuchet")bound.max.y+=.97;
        }
        unitBounds=bound;
      }
    }
    const opaque = makeInstanced(geometry, material, opaqueTeam, structure);
    if(structure)opaque.customDepthMaterial=material===this.masonry||material===this.gateMasonry
      ? eraDepth(material as THREE.ShaderMaterial,!!kit.close.userData.motion) : this.structureDepth;
    const stealth = makeInstanced(structure ? new THREE.BufferGeometry() : geometry, animated ? (signature?(key==="unit:singularity_avatar"?this.avatarMaterialSet():presence?this.presenceMaterialSet(presence,marchRig(presence.id).kind===0):this.signatureMaterialSet()).concealed:this.concealed) : this.stealthMaterial, stealthTeam);
    opaque.castShadow = this.lodTier !== "strategic";
    stealth.castShadow = false;
    opaque.visible = false;
    stealth.visible = false;
    this.scene.add(opaque);
    if (!structure) this.scene.add(stealth);
    return {
      key, lastUsed:this.serial, wideContact:false, soleOffset:0, animated, signature, opaqueRootEnd:0, stealthRootEnd:0,deathStart:-1,
      opaqueSignatureStart:Infinity,opaqueSignatureEnd:0,stealthSignatureStart:Infinity,stealthSignatureEnd:0,
      kit,
      lodSource: geometry,
      unitBounds,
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
    const oldGate=mesh.geometry.getAttribute("instanceGatePose");
    const next=makeInstanced(batch.lodSource,mesh.material as THREE.Material,colors,batch.structure!==null);
    if(oldGate)next.geometry.getAttribute("instanceGatePose").array.set(oldGate.array);
    if (batch.animated) {
      next.geometry.getAttribute("instanceMarch").array.set(mesh.geometry.getAttribute("instanceMarch").array);
      const planar=mesh.geometry.getAttribute("instancePlanar");
      if (planar) next.geometry.getAttribute("instancePlanar").array.set(planar.array);
      const poseSignature=mesh.geometry.getAttribute("instanceSignature");
      if(poseSignature)next.geometry.getAttribute("instanceSignature").array.set(poseSignature.array);
      for(const name of PRESENCE_ATTRIBUTES){const attribute=mesh.geometry.getAttribute(name);if(attribute)next.geometry.setAttribute(name,attribute);}
    }
    colors.array.set((hidden ? batch.stealthTeam : batch.opaqueTeam).array);
    next.count=mesh.count;
    next.instanceMatrix.array.set(mesh.instanceMatrix.array);
    next.castShadow=mesh.castShadow;next.visible=mesh.visible;
    if (mesh.customDepthMaterial) next.customDepthMaterial=mesh.customDepthMaterial;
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

  /** On crowded tablet views keep the painted colour pass, not the pale
   * proxy. Its far silhouette is useful in the directional depth pass,
   * where tiny trim has no perceptible benefit. Reuse the live matrix and
   * pose buffers: this is one replacement shadow draw, no visible draw,
   * no new pose calculation or per-unit shadow instance upload. */
  private syncUnitShadow(batch:Batch,useProxy:boolean):void {
    const opaque=batch.opaque;
    if(!useProxy || !opaque.count){
      if(batch.shadowProxy){batch.shadowProxy.count=0;batch.shadowProxy.visible=false;}
      return;
    }
    let proxy=batch.shadowProxy;
    if(!proxy){
      const geo=instanceGeometry(batch.kit.strategic);
      proxy=new THREE.InstancedMesh(geo,batch.material,opaque.instanceMatrix.count);
      proxy.layers.set(UNIT_SHADOW_LAYER);proxy.frustumCulled=false;proxy.castShadow=true;proxy.receiveShadow=false;
      proxy.name="Era field shadow · "+batch.key;
      if(opaque.customDepthMaterial)proxy.customDepthMaterial=opaque.customDepthMaterial;
      batch.shadowProxy=proxy;this.scene.add(proxy);
    }
    // Opaque capacity can grow and the painted LOD can replace its VAO.
    // Keep references synchronized without copying even on those frames.
    proxy.instanceMatrix=opaque.instanceMatrix;
    for(const name of ["instanceMarch","instancePlanar","instanceSignature","instanceTeamColor",...PRESENCE_ATTRIBUTES]){
      const attribute=opaque.geometry.getAttribute(name);
      if(attribute && proxy.geometry.getAttribute(name)!==attribute)proxy.geometry.setAttribute(name,attribute);
    }
    proxy.count=opaque.count;proxy.visible=true;
    opaque.castShadow=false;
  }

  private applyLodGeometry(): void {
    // The regular camera stops at 18 tiles. Let a few commanders show
    // their full cut there, even without a paused inspection camera.
    // Keep formations on the regular kit. Both passes share the streams
    // and release this geometry with its owning archetype.
    const zoom=this.cameraController.getZoomTiles();
    let inspect=this.lodTier==="close" && this.quality!=="low" &&
      zoom<=19 && this.width*this.dpr>=34*zoom;
    if(inspect){
      let leaders=0;
      for(const batch of this.unitBatches.values()) {
        if(batch.commander)leaders+=batch.opaque.count+batch.stealth.count;
      }
      inspect=leaders<=(zoom<=12 ? 12 : 3);
    }
    const impostor=usesBillboardImpostors(zoom,this.catalog.lod);
    // Terrain keeps its cheap strategic tier at normal zoom. Painted,
    // articulated actors retain their real meshes as long as their screen
    // footprint and the explicit unit triangle allowance justify it. CSS
    // pixels are used deliberately: the dynamic resolution governor must
    // not cause a second abrupt costume/geometry change when DPR falls.
    const rows:EraUnitLodBatch[]=[];
    for(const batch of this.unitBatches.values()) {
      const count=batch.opaque.count+batch.stealth.count;
      if(!batch.animated||!count)continue;
      const previous=batch.lodSource===batch.kit.strategic?"strategic":batch.lodSource===batch.kit.combat?"combat":"close";
      rows.push({id:batch.key,count,previous,triangles:{close:batch.trianglesClose,combat:batch.trianglesCombat,strategic:batch.trianglesStrategic}});
    }
    const army=this.snapshot?.entities.length??0;
    this.crowdShadowProxy=this.quality!=="high" && this.budget.shadowMapSize>0 &&
      army>(this.crowdShadowProxy?110:160);
    const share=this.quality==="high"?.46:this.budget.shadowMapSize===0?.73:this.crowdShadowProxy?.70:.43;
    const allowance=Math.floor(this.budget.maxVisibleTriangles*share);
    const eraTiers=eraUnitLods(rows,this.width/zoom,allowance);
    const apply = (batch: Batch): void => {
      // A later age or camera pan can reveal a previously dormant batch.
      // Refresh newly visible batches even if the zoom tier is unchanged.
      if (!batch.opaque.count && !batch.stealth.count) { this.syncUnitShadow(batch,false);return; }
      if (batch.structure) {
        const geo=this.buildingTier==="close" ? batch.kit.close : batch.kit.combat;
        if (batch.lodSource !== geo) {
          geo.setAttribute("instanceTeamColor",batch.opaqueTeam);
          const gate=batch.opaque.geometry.getAttribute("instanceGatePose");if(gate)geo.setAttribute("instanceGatePose",gate);
          batch.opaque.geometry=geo;
          batch.lodSource=geo;
        }
        batch.opaque.castShadow=this.budget.shadowMapSize>0;
        return;
      }
      const tier = eraTiers.get(batch.key) ?? (batch.material === this.age1Material && this.lodTier === "strategic" ? "combat" : this.lodTier);
      const source = inspect && batch.commander
        ? (batch.portrait??=buildHeroPortrait(batch.commander))
        : geometryForTier(batch.kit,tier);
      if (batch.lodSource !== source) {
        batch.opaque.geometry.dispose();
        batch.stealth.geometry.dispose();
        const opaqueGeo = instanceGeometry(source);
        const stealthGeo = instanceGeometry(source);
        if (batch.animated) {
          for (const name of ["instanceMarch","instancePlanar","instanceSignature",...PRESENCE_ATTRIBUTES]) {
            if (!batch.opaque.geometry.hasAttribute(name)) continue;
            opaqueGeo.setAttribute(name, batch.opaque.geometry.getAttribute(name));
            stealthGeo.setAttribute(name, batch.stealth.geometry.getAttribute(name));
          }
        }
        opaqueGeo.setAttribute("instanceTeamColor", batch.opaqueTeam);
        stealthGeo.setAttribute("instanceTeamColor", batch.stealthTeam);
        batch.opaque.geometry = opaqueGeo;
        batch.stealth.geometry = stealthGeo;
        batch.lodSource=source;
        if(batch.deathStart>=0){
          const attr=batch.opaque.geometry.getAttribute("instanceMarch") as THREE.InstancedBufferAttribute;
          const lod=source===batch.kit.strategic?2:source===batch.kit.combat?1:0;
          let changed=false;
          for(let i=batch.deathStart;i<batch.opaque.count;i++){const prior=attr.getW(i),next=updateDeathLod(prior,lod);if(next===prior)continue;attr.setW(i,next);attr.addUpdateRange(i*4+3,1);changed=true;}
          if(changed)attr.needsUpdate=true;
        }
      }
      batch.opaque.castShadow = this.budget.shadowMapSize>0 && (batch.animated || !impostor);
      batch.stealth.castShadow = false;
      this.syncUnitShadow(batch,this.crowdShadowProxy && batch.animated && this.dynamicShadows);
    };
    for (const batch of this.unitBatches.values()) apply(batch);
    for (const batch of this.buildingBatches.values()) apply(batch);
    for (const batch of this.resourceBatches.values()) apply(batch);
  }

  private orientImpostors(): void {
    if (!usesBillboardImpostors(this.cameraController.getZoomTiles(), this.catalog.lod)) return;
    const yaw = THREE.MathUtils.degToRad(this.cameraController.getYawDeg());
    const face = (mesh: THREE.InstancedMesh): void => {
      if (!mesh.count) return;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, this.dummy.matrix);
        this.dummy.matrix.decompose(this.dummy.position, this.dummy.quaternion, this.dummy.scale);
        this.dummy.rotation.set(0, yaw, 0);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix);
      }
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);
      mesh.instanceMatrix.needsUpdate = true;
    };
    for (const batch of this.unitBatches.values()) {
      if (batch.animated) continue;
      face(batch.opaque);
      face(batch.stealth);
    }
  }

  private rebuildInstances(deferred=false): void {
    const snap = this.snapshot;
    if (snap === null) return;
    this.serial++;
    if(!deferred) {
      this.age1Units.setView(this.cameraController.getZoomTiles(),this.cameraController.getYawDeg(),this.catalog.lod,this.cameraController.camera,this.canvas.width);
      this.age1Units.applySnapshot(snap,this.catalog);
    }
    // Interpolated frames move units only. Update buildings and terrain
    // once for the completed simulation tick, even on a 120 Hz display.
    const sceneryChanged=!deferred || this.staticTick!==snap.tick;
    this.staticTick=snap.tick;
    if (sceneryChanged) {
      this.environment.applySnapshot(snap, this.catalog,this.civicSurveyed);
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
    this.placeUnits(snap);
    if (sceneryChanged) this.placeScenery(snap);
    if ((this.serial & 127) === 0) {
      this.retireDormant(this.unitBatches);
      this.retireDormant(this.buildingBatches);
    }
  }

  private unitViewChanged():boolean {
    const camera=this.cameraController.camera;
    this.unitProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    return !this.unitView.equals(this.unitProjection);
  }

  private placeUnits(snap:RenderSnapshot):void {
    this.unitViewChanged();
    this.unitView.copy(this.unitProjection);
    this.unitFrustum.setFromProjectionMatrix(this.unitView);
    // Preserve offscreen cast shadows. Use the same conservative shadow
    // projection as the scenery layer; no simulation or fog state is changed.
    const shadow=this.lighting.sun.castShadow ? this.lighting.sunDirection : null;
    const impostor=usesBillboardImpostors(this.cameraController.getZoomTiles(),this.catalog.lod);
    for (const batch of this.unitBatches.values()) {
      batch.opaque.count = 0;
      batch.deathStart=-1;
      batch.stealth.count = 0;
      batch.opaque.visible = false;
      batch.stealth.visible = false;
    }
    const frame = snap.displayTick ?? snap.tick;
    this.march.uniforms.uMarchTime!.value=this.concealed.uniforms.uMarchTime!.value=frame/SIM_TICK_HZ;
    this.poses.begin(snap.tick);
    if (this.contacts) this.contacts.mesh.count=0;
    // Keep source order, including off-camera and injured actors. Skip
    // three redundant scans of every later unit during Hearth animation.
    this.hearthActors.length=0;
    const lowHelix=this.quality==="low"||this.quality==="auto_ipad";
    this.avatarHelices?.begin(lowHelix);
    for (const entity of snap.entities) {
      const type=entity.typeIndex;
      if(this.marchEligible[type]===0){
        if(this.marchTracking)this.hearthActors.push(entity);
        continue;
      }
      const x=entity.posX/SCALE, z=entity.posY/SCALE;
      let batch=this.byUnitType[type];
      if(!batch){
        const id=this.catalog.unitIdByTypeIndex[type] ?? this.catalog.units[type]?.id;
        if(id===undefined)continue;
        if(isAge1RenderedUnit(id)) {
          if(this.marchTracking)this.hearthActors.push(entity);
          continue;
        }
        batch=this.unitBatches.get(id);
        // Keep distant, never-drawn archetypes lazy. Allow space for a
        // large ship and its projected shadow on first contact.
        if(!batch){
          if(!this.unitFrustum.intersectsSphere(this.sceneryBounds.set(this.dummy.position.set(x,1,z),10)))continue;
          batch=this.unitBatch(id);
        }
        this.byUnitType[type]=batch;
      }
      const stealthed = (entity.flags & EntityFlag.Stealthed) !== 0;
      if(batch.unitBounds && !translatedStructureInView(this.unitFrustum,batch.unitBounds,x,z,stealthed||(!batch.animated&&impostor)?null:shadow))continue;
      batch.lastUsed=this.serial;
      const animated=batch.animated;
      const mesh=this.instanceSlot(batch,stealthed);
      const rgb=this.inks[entity.owner] ?? teamColorRgb(entity.owner);
      setActorInk(batch,stealthed,mesh.count,rgb);
      if (animated) {
        const attr=mesh.geometry.getAttribute("instanceMarch") as THREE.InstancedBufferAttribute;
        const style=this.marchStyles[entity.typeIndex]??"ranged";
        const support=style==="support" ? this.vfx.supportGesture(entity.slot,frame) : 0;
        const rig=this.marchRigs[entity.typeIndex];
        const stride=this.poses.write(entity,frame,attr,mesh.count,style,true,support,rig);
        if(batch.signature&&rig&&this.poses.writeSignature(entity,frame,mesh.geometry.getAttribute("instanceSignature") as THREE.BufferAttribute,mesh.count,batch.signature,rig)){
          if(stealthed){batch.stealthSignatureStart=Math.min(batch.stealthSignatureStart,mesh.count);batch.stealthSignatureEnd=mesh.count+1;}
          else{batch.opaqueSignatureStart=Math.min(batch.opaqueSignatureStart,mesh.count);batch.opaqueSignatureEnd=mesh.count+1;}
        }
        if(writeMarchTransform(mesh,mesh.count,x,z,this.poses.facingRad)){
          if(stealthed)batch.stealthRootEnd=mesh.count+1;
          else batch.opaqueRootEnd=mesh.count+1;
        }
        // The Avatar's living light follows exactly the same visible body
        // placement and pose. No additional scan and nothing for hidden,
        // housed, fallen or off-camera actors.
        if(rig?.avatarRhythm && visibleAvatarHelix(true,entity.flags,entity.hp,this.unitFrustum.intersectsSphere(this.sceneryBounds.set(this.dummy.position.set(x,1.3,z),2)))){
          const sig=mesh.geometry.getAttribute("instanceSignature");
          if(sig){
            if(!this.avatarHelices){this.avatarHelices=new AvatarHelices(this.scene);this.avatarHelices.begin(lowHelix);}
            this.avatarHelices.add({seconds:frame/SIM_TICK_HZ,x,z,facing:this.poses.facingRad,packedDrive:attr.getY(mesh.count),bank:attr.getX(mesh.count),gesture:attr.getZ(mesh.count),state:attr.getW(mesh.count),left:sig.getX(mesh.count),right:sig.getY(mesh.count)});
          }
        }
        if (!stealthed) {
          if (!this.contacts) {
            this.contacts=new GroundContacts(MAX_INSTANCES);
            this.contacts.mesh.material.uniforms.uShowTeam!.value=this.showSigns?1:0;
            this.contacts.mesh.material.uniforms.uFoot!.value=this.quality==="low"?0:.036;
            this.scene.add(this.contacts.mesh);
          }
          const bases=mesh.instanceMatrix.array, offset=16*mesh.count;
          this.contacts.addAligned(x,z,entity.owner,bases[offset+8]!,bases[offset]!,stride,batch.wideContact,false,!!shadow,true,batch.soleOffset);
        }
      } else {
        this.dummy.position.set(x,0,z);
        this.dummy.rotation.set(0,entity.facing/SCALE,0);
        this.dummy.scale.set(1,1,1);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(mesh.count,this.dummy.matrix);
      }
      mesh.count++;
    }
    // Append only retained, previously visible losses. No new mesh,
    // simulation slot, picker, ring or health bar follows a falling actor.
    for (const f of this.poses.fallen) {
      const batch=this.unitBatches.get(this.catalog.unitIdByTypeIndex[f.type]!);
      const rig=this.marchRigs[f.type];
      if (!rig || !batch || !this.unitFrustum.intersectsSphere(
        this.sceneryBounds.set(this.dummy.position.set(f.x,1,f.z),4))) continue;
      const t=Math.max(0,Math.min(1,(frame-f.tick+1)/f.duration));
      const mesh=this.instanceSlot(batch);
      const i=mesh.count++;
      if(batch.deathStart<0)batch.deathStart=i;
      const lod=batch.lodSource===batch.kit.strategic?2:batch.lodSource===batch.kit.combat?1:0;
      batch.lastUsed=this.serial;
      const rgb=this.inks[f.owner] ?? teamColorRgb(f.owner);
      setActorInk(batch,false,i,rgb);
      const facing=f.facing+(f.visualTurn??0)*THREE.MathUtils.smoothstep(t,.12,.68);
      if(writeMarchTransform(mesh,i,f.x,f.z,facing))batch.opaqueRootEnd=i+1;
      mesh.geometry.getAttribute("instanceMarch").setXYZW(i,f.driveX,f.driveY,
        f.gesture*Math.max(0,1-t*3),deathMarchState(rig.kind,t,f.signature??0,lod,f.terminalSide));
      const signature=mesh.geometry.getAttribute("instanceSignature");
      if(signature&&setSignatureValues(signature as THREE.BufferAttribute,i,0,0,0,0)){batch.opaqueSignatureStart=Math.min(batch.opaqueSignatureStart,i);batch.opaqueSignatureEnd=i+1;}
      if (rig.kind<4) this.contacts?.addFallen(f.x,f.z,facing,t,1-t,rig.kind!==0);
    }
    this.avatarHelices?.flush();
    this.contacts?.flush();
    for (const batch of this.unitBatches.values()) {
      if (batch.opaque.count) uploadActors(batch.opaque,batch.opaqueTeam,batch.opaqueRootEnd,batch.opaqueTintChanged,batch.opaqueSignatureStart,batch.opaqueSignatureEnd);
      if (batch.stealth.count) uploadActors(batch.stealth,batch.stealthTeam,batch.stealthRootEnd,batch.stealthTintChanged,batch.stealthSignatureStart,batch.stealthSignatureEnd);
      batch.opaqueRootEnd=batch.stealthRootEnd=0;
      batch.opaqueSignatureStart=batch.stealthSignatureStart=Infinity;
      batch.opaqueSignatureEnd=batch.stealthSignatureEnd=0;
      batch.opaqueTintChanged=batch.stealthTintChanged=false;
    }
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

  private flushGatePoses():void {
    const dirty=this.gatePresentation.dirty;
    if(!dirty.size)return;
    const changed=new Map<THREE.BufferAttribute,{lo:number;hi:number}>();
    for(const slot of dirty){
      const b=this.gateBindings.get(slot);if(!b)continue;
      const attr=b.batch.opaque.geometry.getAttribute("instanceGatePose") as THREE.BufferAttribute|undefined;
      if(!attr||b.index>=b.batch.opaque.count)continue;
      attr.setXYZ(b.index,...this.gatePresentation.pose(slot));
      const p=changed.get(attr);if(p){p.lo=Math.min(p.lo,b.index);p.hi=Math.max(p.hi,b.index);}else changed.set(attr,{lo:b.index,hi:b.index});
    }
    for(const [attr,p]of changed){attr.addUpdateRange(p.lo*3,(p.hi-p.lo+1)*3);attr.needsUpdate=true;}
    dirty.clear();
  }

  private placeBuildings(snap:RenderSnapshot):void {
    this.gateBindings.clear();
    for(const {opaque} of this.buildingBatches.values()){
      opaque.count=0;
      opaque.visible=false;
    }
    const sun=this.lighting.sun.castShadow ? this.lighting.sunDirection : null;
    const buildingOwners = new Map<string, RenderSnapshot["buildings"][number][]>();
    const towns:RenderSnapshot["buildings"][number][]=[];
    this.palisades.prepare(snap.buildings,this.catalog.buildingIdByTypeIndex.indexOf("palisade_wall"));
    if (!this.eraWalls && snap.buildings.some(b=>{
      const id=this.catalog.buildingIdByTypeIndex[b.typeIndex];
      return id==="stone_wall" || id==="concrete_wall" || id==="energy_wall";
    })) this.eraWalls=new EraWallLayout();
    this.eraWalls?.prepare(snap.buildings,this.catalog.buildingIdByTypeIndex);
    for (const building of snap.buildings) {
      const buildingId =
        this.catalog.buildingIdByTypeIndex[building.typeIndex] ?? this.catalog.buildings[building.typeIndex]?.id;
      if (buildingId === undefined) continue;
      if(buildingId==="home_base" && (building.ownerAge??1)>=4)towns[building.owner]=building;
      const architecture = this.architectureForPlayer(building.owner);
      const def = this.catalog.buildings[building.typeIndex];
      const cx=building.tileX+(def?.footprintW??1)*.5;
      const cz=building.tileY+(def?.footprintH??1)*.5;
      // Margin includes the largest roof, plus the length of its shadow.
      const margin=buildingId==="palisade_wall" && sun ? 4.6 : Math.max(def?.footprintW??1,def?.footprintH??1)*1.6+2;
      if(!this.inView(cx,cz,margin))continue;
      const progress = building.buildProgress / SCALE;
      let wall = buildingId==="palisade_wall" ? this.palisades.get(building.slot) : this.eraWalls?.get(buildingId,building.slot);
      const hpRatio = building.hpMax > 0 ? building.hp / building.hpMax : 1;
      const age1 = isAge1BuildingId(buildingId);
      const state=hpRatio < .4 ? "damaged" : "complete";
      let key = `${buildingId}::${architecture}`;
      const {key:style,capital,evolutionKey,retained}=buildingStyle(buildingId,building.ownerAge);
      if (progress < 1) {
        const regional=age1 && !capital && !evolutionKey && !retained;
        const stage=regional?buildingStage(progress):progress<.34?"foundation":"scaffold";
        if (stage==="foundation" || stage==="scaffold") wall=undefined;
        const w=def?.footprintW??1,d=def?.footprintH??1;
        key = stage==="frame"||stage==="roof" ? buildingId+"::"+stage+"::"+architecture :
          age1ConstructionKey(stage,w,d)+(regional?"::"+buildingId:"");
        if(!this.buildingBatches.has(key)){
          const kit=buildAge1BuildingKit(buildingId,w,d,stage,architecture);
          this.buildingBatches.set(key,this.createBatch("bldg:"+key,kit,this.age1Material));
        }
      } else if (capital) {
        key=this.townBatch(buildingId,building.ownerAge!,architecture,capital);
      } else if (def && (evolutionKey || retained || !age1)) {
        key=style+"::"+architecture;
        if (!this.buildingBatches.has(key)) {
          const evolved = evolutionKey ? (building.ownerAge!>=16 ? 6 : 5) : undefined;
          const native = !!retained || hasEraBuilding(buildingId) || (buildingId==="farm_plot" && evolved!==undefined);
          const kit = native
            ? buildEraBuilding(buildingId,def.footprintW,def.footprintH,architecture,evolved,retained)
            : buildBuildingMesh(buildingId,def.footprintW,def.footprintH,architecture);
          this.buildingBatches.set(key,this.createBatch("bldg:"+key,kit,native?(buildingId==="wall_gate"?this.gateMaterial():this.eraMaterial()):this.opaqueMaterial));
          if(native && kit.close.boundingBox)this.vfx.setBuildingBounds(style,kit.close.boundingBox);
        }
      } else if (age1 && def) {
        const dawnAge=(buildingId==="home_base"||buildingId==="dwelling")&&(building.ownerAge===2||building.ownerAge===3)?building.ownerAge:1;
        key = `${buildingId}::age1::${state}::${architecture}`+(dawnAge===1?"":"::dawn"+dawnAge);
        if (wall && !wall.standard) key+="::plain";
        if (!this.buildingBatches.has(key)) {
          this.buildingBatches.set(key, this.createBatch(`bldg:${key}`,
            buildAge1BuildingKit(buildingId,def.footprintW,def.footprintH,state,architecture,wall?.standard,dawnAge),this.age1Material));
        }
      }
      const batch = this.buildingBatches.get(key);
      if (batch === undefined) continue;
      batch.lastUsed=this.serial;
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
        this.dummy.rotation.set(0, buildingId==="home_base" && !capital ? .79 : 0, 0);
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
    // Use the same kit and draw as ordinary houses, at the original
    // decorative hut positions. No extra pickables or changes to pathing.
    if(towns.length)for(const hut of this.villageDressing.huts()){
      const home=towns[hut.owner??0];
      const age=home?.ownerAge;
      if(!home || !age || !this.inView(hut.tileX+1,hut.tileY+1,4))continue;
      const style=capitalVisualKey("dwelling",age);
      if(!style)continue;
      const key=this.townBatch("dwelling",age,this.architectureForPlayer(home.owner),style);
      const batch=this.buildingBatches.get(key)!;
      const owners=buildingOwners.get(key)??[];
      this.dummy.position.set(hut.tileX+1,0,hut.tileY+1);
      this.dummy.rotation.set(0,hut.yaw,0);
      this.dummy.scale.setScalar(.82*hut.scale);
      this.dummy.updateMatrix();
      this.instanceSlot(batch).setMatrixAt(batch.opaque.count++,this.dummy.matrix);
      owners.push(home);
      buildingOwners.set(key,owners);
    }
    for (const [key, owners] of buildingOwners) {
      const batch = this.buildingBatches.get(key);
      if (batch === undefined) continue;
      if(batch.opaqueTeam.itemSize===4){
        owners.forEach((b,i)=>{
          const id=this.catalog.buildingIdByTypeIndex[b.typeIndex] ?? this.catalog.buildings[b.typeIndex]?.id;
          const emblem=this.emblems[b.owner]??1;
          const dressing=id==="home_base" && key.startsWith("dwelling::");
          batch.opaqueTeam.setW(i,dressing ? emblem : buildingWear(b,id,emblem,this.catalog.buildings[b.typeIndex]));
        });
      }
      const gate=batch.opaque.geometry.getAttribute("instanceGatePose") as THREE.BufferAttribute|undefined;
      if(gate){for(let i=0;i<owners.length;i++){const slot=owners[i]!.slot;this.gateBindings.set(slot,{batch,index:i});gate.setXYZ(i,...this.gatePresentation.pose(slot));}upload(gate,owners.length);}
      writeInstanceTeamColors(batch.opaqueTeam, owners.map(b=>b.owner));
      batch.opaqueTeam.clearUpdateRanges();
      batch.opaqueTeam.addUpdateRange(0,owners.length*batch.opaqueTeam.itemSize);
      batch.opaque.instanceMatrix.clearUpdateRanges();
      batch.opaque.instanceMatrix.addUpdateRange(0,owners.length*16);
      batch.opaque.instanceMatrix.needsUpdate = true;
      batch.opaque.visible = batch.opaque.count > 0;
    }
  }

  private townBatch(id:string,age:number,architecture:ArchitectureSetId,style:string):string{
    const key=style+"::"+architecture;
    if(!this.buildingBatches.has(key)){
      const kit=buildCapital(id,age,architecture);
      this.buildingBatches.set(key,this.createBatch("bldg:"+key,kit,this.eraMaterial()));
      if(kit.close.boundingBox)this.vfx.setBuildingBounds(style,kit.close.boundingBox);
    }
    return key;
  }

  /** Geometry of resource instances depends on location/type and river
   * orientation, not remaining stock or workers. Copy scalar placement values
   * rather than retaining mutable snapshots. Compare exact terrain rotation
   * too, so direct scenario/observed terrain changes cannot leave stale kits. */
  private resourceLayoutChanged(snap:RenderSnapshot):boolean{
    const layout=this.resourceLayout;
    let i=0,changed=false;
    for(const s of snap.resources){
      const orientation=s.siteKind===1&&this.groundMap&&this.inView(s.tileX+.5,s.tileY+.5,2.25)?shoreAngle(this.groundMap,s.tileX,s.tileY):0;
      const kind=s.siteKind??0;
      if(layout[i]!==s.resourceIndex||layout[i+1]!==kind||layout[i+2]!==s.tileX||layout[i+3]!==s.tileY||!Object.is(layout[i+4],orientation)){
        layout[i]=s.resourceIndex;layout[i+1]=kind;layout[i+2]=s.tileX;layout[i+3]=s.tileY;layout[i+4]=orientation;changed=true;
      }
      i+=5;
    }
    if(layout.length!==i){layout.length=i;changed=true;}
    return changed;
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
    const resourcesChanged=this.resourceLayoutChanged(snap);
    if(!resourcesChanged&&!moved)return;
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
      const screen = this.cameraController.worldToScreen(pose.x + offset.dx, airAnchor(id) || 0.6, pose.z + offset.dz);
      out.push({ slot: entity.slot, screenX: screen.x, screenY: screen.y });
    }
    return out;
  }

  private liveInstanceCount(): number {
    let n = 0;
    for (const batch of this.unitBatches.values()) n += batch.opaque.count + batch.stealth.count;
    n += this.age1Units.instanceCount()+this.buildingActivity.instanceCount()+this.buildingAftermath.instanceCount();
    for (const batch of this.buildingBatches.values()) n += batch.opaque.count;
    for (const batch of this.resourceBatches.values()) n += batch.opaque.count;
    return n;
  }

  private estimateDrawCalls(): number {
    let calls = this.buildingAftermath.drawCalls()+this.buildingActivity.drawCalls()+this.environment.drawCalls() + this.age1Props.drawCalls() + this.villageDressing.drawCalls() + this.hearthFire.drawCalls()+this.celebrations.count*3;
    const countBatch = (batch: Batch): void => {
      if (batch.opaque.count > 0) calls += 1;
      if (batch.stealth.count > 0) calls += 1;
    };
    for (const batch of this.unitBatches.values()) countBatch(batch);
    if (this.contacts?.mesh.count) calls++;
    calls += this.age1Units.drawCalls();
    for (const batch of this.buildingBatches.values()) countBatch(batch);
    for (const batch of this.resourceBatches.values()) countBatch(batch);
    return calls;
  }

  private estimateTriangles(): number {
    let tris = 2 + this.mapWidthTiles * this.mapHeightTiles * 2 + this.environment.civicPaverCount*2 + this.celebrations.count*384;
    const add = (batch: Batch): void => {
      const per=geometryTriangleCount(batch.opaque.geometry);
      tris += per * (batch.opaque.count + batch.stealth.count);
    };
    for (const batch of this.unitBatches.values()) add(batch);
    tris += this.buildingAftermath.triangles()+this.buildingActivity.triangles()+this.age1Units.triangles(this.lodTier) + 2*(this.contacts?.mesh.count ?? 0);
    for (const batch of this.buildingBatches.values()) add(batch);
    for (const batch of this.resourceBatches.values()) add(batch);
    return tris;
  }

  private estimateTextureVramMb(): number {
    const shadow = this.budget.shadowMapSize;
    const shadowBytes = shadow > 0 ? shadow * shadow * 4 : 0;
    // Count only resident sheets, including the optional later-age masonry.
    const sheets = Number(this.age1Atlas !== null);
    const atlasBytes = sheets * Math.ceil(1024 * 1024 * 4 * 4 / 3);
    return (shadowBytes + atlasBytes + this.masonryBytes + marchSheetBytes(this.march) + this.age1Units.textureBytes + this.environment.civicTextureBytes) / (1024 * 1024);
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
