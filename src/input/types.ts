/**
 * Input-layer contracts for Wave 1D.
 * Camera, picking, and placement validation are provided by later slices;
 * local stubs live in this directory until those PRs merge.
 */

import { SCALE, type Fixed } from "../sim/math/fixed";
import type { EntityKind, PlayerCommand } from "../sim/types";

export type SelectionFilter = "All" | "Military" | "Civilians";

export type DragSelectMode = "rectangle" | "lasso";

export type PointerKind = "touch" | "mouse" | "pen";

export interface PointerSample {
  pointerId: number;
  pointerType: PointerKind;
  x: number;
  y: number;
  button: number;
  buttons: number;
  timeMs: number;
  shiftKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
}

export interface KeySample {
  key: string;
  code: string;
  timeMs: number;
  repeat: boolean;
  shiftKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface WorldPoint {
  x: number;
  y: number;
}

export interface TilePoint {
  tileX: number;
  tileY: number;
}

export type PickHit =
  | { kind: "ground"; x: number; y: number; tileX: number; tileY: number }
  | { kind: "unit"; slot: number; x: number; y: number; owner?:number; typeId?:string }
  | { kind: "building"; slot: number; x: number; y: number; owner?:number; typeId?:string; tileX?:number; tileY?:number }
  | { kind: "resource"; slot: number; x: number; y: number };

export interface InputEntityView {
  slot: number;
  owner: number;
  typeId: string;
  x: number;
  y: number;
  hp: number;
  hpMax: number;
  carryAmount?:number;
  carryResource?:number;
  orderType?:number;
  stance?:number;
  idle: boolean;
  alive: boolean;
}

export interface InputBuildingView {
  progress?:number;
  slot: number;
  owner: number;
  typeId: string;
  tileX: number;
  tileY: number;
  hp: number;
  hpMax: number;
  alive: boolean;
}

export interface InputResourceView {
  siteKind?: number;
  workers?: number;
  slot: number;
  resourceId: string;
  tileX: number;
  tileY: number;
  remaining: number;
  alive: boolean;
}

export interface InputWorldView {
  playerCivs?: readonly number[];
  /** Effective public relations of this player, provided by the worker. */
  playerRelations?:readonly ("Ally"|"Neutral"|"Enemy")[];
  gameModeId?: string;
  /** Persisted match rules marker, not a local UI preference. */
  gameplayRulesVersion?: number;
  /** Explicit solo feature capability; legacy network protocol does not support Patrol. */
  patrolAvailable?: boolean;
  /** Optional v1 home orders on marked solo matches only. */
  homeOrdersAvailable?: boolean;
  sovereign?:boolean;
  report?: import("../sim/world/playerLedger").PlayerReport;
  endAge?: number;
  exploration?: import("./exploration").Exploration;
  viewport?: readonly import("./exploration").MapPoint[];
  tick: number;
  playerId: number;
  mapWidth: number;
  mapHeight: number;
  age: number;
  pop: number;
  popCap: number;
  stocks: Readonly<Record<string, number>>;
  incomePerMin: Readonly<Record<string, number>>;
  era?:import("../sim/simWorker").EraReadout;
  wonders?:boolean;
  powerGenerated: number;
  powerUsed: number;
  entities: readonly InputEntityView[];
  buildings: readonly InputBuildingView[];
  resources: readonly InputResourceView[];
  lastAlert: WorldPoint | null;
}

export interface SelectionFrame {
  point(unit:InputEntityView):ScreenPoint|undefined;
  visible(unit:InputEntityView):boolean;
}

export interface PickAdapter {
  selectionFrame?():SelectionFrame;
  ground?(screenX:number,screenY:number): PickHit;
  pick(screenX: number, screenY: number, pointer?:PointerKind): PickHit;
  project(worldX: number, worldY: number): ScreenPoint;
  isOnScreen(worldX: number, worldY: number): boolean;
  viewport(): { width: number; height: number };
}

export interface CameraAdapter {
  panByScreen(dx: number, dy: number): void;
  setZoomTiles(tiles: number): void;
  getZoomTiles(): number;
  jumpToWorld(x: number, y: number): void;
  resetNorth(): void;
  rotateBy(radians: number): void;
  getLookAt(): WorldPoint;
}

export interface PlacementPreview {
  buildingId: string;
  tiles: readonly TilePoint[];
  valid: readonly boolean[];
  /** Sum of the proposed buildings' costs, including mixed plans. */
  total?: Readonly<Record<string,number>>;
  stoneCost: number;
  woodCost: number;
}

export interface PlacementValidator {
  problem?(proposal:QueuedFoundation, previous:readonly QueuedFoundation[],world:InputWorldView):string;
  validateBuildingPlacement(
    buildingId: string,
    tileX: number,
    tileY: number,
    world: InputWorldView,
  ): boolean;
  traceWallSegment(start: TilePoint, end: TilePoint): TilePoint[];
}

export type CameraIntent =
  | { type: "jump"; x: number; y: number }
  | { type: "pan"; dx: number; dy: number }
  | { type: "zoom"; tiles: number }
  | { type: "resetNorth" };

export type HudAction =
  | { type: "filter"; filter: SelectionFilter }
  | { type: "keepSelection"; filter:SelectionFilter }
  | { type: "toggleLasso" }
  | { type: "toggleMultiSelectIdle" }
  | { type: "toggleMultiBuild" }
  | { type: "cancelDeselect" }
  | { type:"staff"; buildingSlot:number; entitySlot:number }
  | { type:"assignIdle"; siteId:number; workerSlot?:number }
  | { type:"populate" }
  | { type:"sortie";slot:number }
  | { type:"toggleAutoGather";slot:number }
  | { type:"clearRally" }
  | { type:"releaseResidents";slot:number }
  | { type:"deliver" }
  | { type:"home" }
  | { type:"focusUnit"; slot:number }
  | { type:"dismissSite" }
  | { type:"locate"; resourceId:string }
  | { type:"ability"; action:TargetedAction; source:number }
  | { type: "attackMove" }
  | { type: "patrol" }
  | { type: "idleCiv" }
  | { type: "idleMil" }
  | { type: "alert" }
  | { type: "selectType"; typeId:string }
  | { type: "cancelGroupPress" }
  | { type: "groupDown"; slot: number; timeMs: number; receivedMs?: number }
  | { type: "groupUp"; slot: number; timeMs: number }
  | { type: "beginPlace"; buildingId: string }
  | { type: "rotatePlacement" }
  | { type: "confirmMultiBuild" }
  | { type: "cancelMultiBuild" }
  | { type: "commandSlot"; index: number }
  | { type: "train"; unitId: string }
  | { type: "research"; techId: string }
  | { type: "cancelLast"; expectedLength: number }
  | { type: "cancelGroupLast"; tails: readonly import("./productionBatch").RefundTail[] }
  | { type: "ageUp" }
  | { type: "stop" }
  | { type: "hold" }
  | { type: "stance"; stance:"aggressive"|"defensive" }
  | { type: "pauseMenu" }
  | { type: "mapOrder"; order: "move" | "attackMove" | "patrol" | "rally"; nx:number; ny:number }
  | { type: "minimapTap"; nx: number; ny: number }
  | { type: "minimapDrag"; nx: number; ny: number };

export interface QueuedFoundation {
  buildingId: string;
  tileX: number;
  tileY: number;
}

export interface InputHudState {
  pressedUnit?:number|null;
  selectedSite?: number | null;
  observed?: {kind:"unit"|"building";slot:number;owner:number;typeId:string;nonHostileTap?:boolean} | null;
  dragPath?: readonly ScreenPoint[];
  placementError?: string;
  filter: SelectionFilter;
  lassoMode: boolean;
  multiSelectIdle: boolean;
  multiBuild: boolean;
  armedAction?:TargetedAction;
  attackMoveArmed: boolean;
  patrolArmed?: boolean;
  selectedUnits: readonly number[];
  selectedBuildings: readonly number[];
  idleCivilianCount: number;
  idleMilitaryCount: number;
  showCancelDeselect: boolean;
  controlGroups: ReadonlyArray<readonly number[]>;
  placement: PlacementPreview | null;
  queuedFoundations: readonly QueuedFoundation[];
  commandPanelVisible: boolean;
  pausedMenu: boolean;
  lastCommands: readonly PlayerCommand[];
}

export interface InputControllerOptions {
  registry: import("../sim/data/registry").DataRegistry;
  playerId: number;
  getWorld: () => InputWorldView;
  pick: PickAdapter;
  camera: CameraAdapter;
  placement?: PlacementValidator;
  /** Optional live sink. One action, including a wall or crew, posts as a batch. */
  onOrders?:(orders:PlayerCommand[])=>void;
  requestSettlement?:()=>void;
  requestCommandSlot?:(index:number)=>void;
}

export function toFixed(n: number): Fixed {
  return Math.round(n * SCALE);
}

export type { EntityKind, PlayerCommand };

export type TargetedAction = import("../sim/data/actions").SpecialAction | "embark" | "land" | "garrison";
