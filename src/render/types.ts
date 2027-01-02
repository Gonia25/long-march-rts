/**
 * Public renderer contracts for Wave 1 camera, picking, selection, and perf.
 * Camera zoom/pitch values are loaded from `/data/controls.json`.
 */

export interface NdcPoint {
  x: number;
  y: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface ScreenRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface WorldTile {
  tileX: number;
  tileY: number;
}

export interface WorldHit {
  x: number;
  z: number;
  tileX: number;
  tileY: number;
}

export type LodTier = "close" | "combat" | "strategic";

export type GraphicsQualityPreset = "auto_ipad" | "low" | "medium" | "high";

export type ArchitectureSetId =
  | "Hearth-Timber"
  | "Ashlar-Imperial"
  | "Steppe-Nomad"
  | "Maritime-Brass"
  | "Obsidian-Industrial"
  | "Luminous-Cyber";

export interface CameraConfig {
  pitchDeg: number;
  zoomMinTiles: number;
  zoomDefaultTiles: number;
  zoomMaxTiles: number;
}

export interface LodConfig {
  closeMinTiles: number;
  closeMaxTiles: number;
  combatMaxTiles: number;
  strategicMaxTiles: number;
  impostorStartTiles: number;
}

export interface PerfBudgetConfig {
  maxDrawCalls: number;
  maxVisibleTriangles: number;
  maxTextureVramMb: number;
  shadowMapSize: number;
  dprCap: number;
  dprFloor: number;
  frameTimeThrottleMs: number;
}

export interface PerfStats {
  drawCalls: number;
  visibleTriangles: number;
  textureVramMb: number;
  dpr: number;
  frameTimeMs: number;
  lodTier: LodTier;
  zoomTiles: number;
  shadowMapSize: number;
  instanceCount: number;
}

export interface RenderCatalogUnit {
  id: string;
  age: number;
  pop: number;
  role: string;
}

export interface RenderCatalogBuilding {
  id: string;
  age: number;
  footprintW: number;
  footprintH: number;
  category: string;
}

export interface RenderCatalogResource {
  id: string;
  colorHex: string;
  siteCapacity: number;
}

export interface RenderCatalog {
  camera: CameraConfig;
  lod: LodConfig;
  units: readonly RenderCatalogUnit[];
  buildings: readonly RenderCatalogBuilding[];
  resources: readonly RenderCatalogResource[];
  architectureSets: readonly ArchitectureSetId[];
  unitIdByTypeIndex: readonly string[];
  buildingIdByTypeIndex: readonly string[];
}

export interface SnapshotEntity {
  slot: number;
  owner: number;
  typeIndex: number;
  flags: number;
  posX: number;
  posY: number;
  facing: number;
  hp: number;
  hpMax: number;
  /** Presentation trailer: OrderKind / pathing order id. */
  orderType?: number;
  /** Carry resource index, or -1 when empty. */
  carryResource?: number;
  carryAmount?: number;
  /** ANIM_BIT_MOVING | ANIM_BIT_ATTACKING | ANIM_BIT_HIT */
  animBits?: number;
  /** Remaining attack cooldown sampled from the sim, saturated to one byte. */
  cooldownTicks?: number;
}

export interface SnapshotBuilding {
  slot: number;
  owner: number;
  /** Presentation-only current age; absent/zero in legacy LMR1 records. */
  ownerAge?: number;
  typeIndex: number;
  flags: number;
  tileX: number;
  tileY: number;
  hp: number;
  hpMax: number;
  buildProgress: number;
}

export interface SnapshotResource {
  siteKind?: number;
  workers?: number;
  slot: number;
  resourceIndex: number;
  tileX: number;
  tileY: number;
  remaining: number;
}

export interface SlingRelease {
  from:number;
  target:number;
  building:boolean;
  /** Both times use completed snapshot ticks, independent of display FPS. */
  tick:number;
  due:number;
}

export interface RenderSnapshot {
  impacts?:readonly import("../sim/world/fieldEvents").ImpactEvent[];
  /** Presentation time between snapshots, never serialized or used by the sim. */
  displayTick?: number;
  /** Original visible native rows for pose continuity during interpolation only. */
  nativeEntities?: readonly SnapshotEntity[];
  slingReleases?: readonly SlingRelease[];
  /** Exact direct contacts in this tick, pairs of visible handles. A
   * building is encoded as ~slot. Absent only on older replay fixtures. */
  contacts?: Int32Array;
  /** Optional owner-only actual native status application pairs, no HP hit. */
  statusPairs?:Int32Array;
  /** Optional exact, fog-safe native successful medical treatment pairs. */
  treatmentPairs?:Int32Array;
  /** Optional owner-only actual logistics presentation receipts, no passenger IDs. */
  machineLogistics?:Int32Array;
  /** Optional exact fog-safe native completed allegiance change pairs. */
  conversionPairs?:Int32Array;
  tick: number;
  /** Local to a fog-filtered view. Omitted on full worker snapshots. */
  confirmedDeaths?: ReadonlySet<number>;
  destroyedBuildings?: ReadonlySet<number>;
  entities: SnapshotEntity[];
  buildings: SnapshotBuilding[];
  resources: SnapshotResource[];
  playerCivIndex: number[];
  /** Worker-authoritative support permissions, including eliminated seats.
   * Presentation only; old binary snapshots fall back to same-owner care. */
  friendlySupportMasks?: readonly number[];
  /** Sparse observer-filtered building activity triples; absent on legacy frames. */
  buildingActivity?: Int32Array;
}

export interface IsometricRendererOptions {
  canvas: HTMLCanvasElement;
  catalog: RenderCatalog;
  width: number;
  height: number;
  quality?: GraphicsQualityPreset;
  mapWidthTiles?: number;
  mapHeightTiles?: number;
  playerArchitecture?: readonly ArchitectureSetId[];
  hearthOnly?: boolean;
  registry?: import("../sim/data/registry").DataRegistry;
}
