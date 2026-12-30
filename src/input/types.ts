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
  | { kind: "unit"; slot: number; x: number; y: number }
  | { kind: "building"; slot: number; x: number; y: number }
  | { kind: "resource"; slot: number; x: number; y: number };

export interface InputEntityView {
  slot: number;
  owner: number;
  typeId: string;
  x: number;
  y: number;
  hp: number;
  hpMax: number;
  idle: boolean;
  alive: boolean;
}

export interface InputBuildingView {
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
  slot: number;
  resourceId: string;
  tileX: number;
  tileY: number;
  remaining: number;
  alive: boolean;
}

export interface InputWorldView {
  tick: number;
  playerId: number;
  mapWidth: number;
  mapHeight: number;
  age: number;
  pop: number;
  popCap: number;
  stocks: Readonly<Record<string, number>>;
  incomePerMin: Readonly<Record<string, number>>;
  powerGenerated: number;
  powerUsed: number;
  entities: readonly InputEntityView[];
  buildings: readonly InputBuildingView[];
  resources: readonly InputResourceView[];
  lastAlert: WorldPoint | null;
}

export interface PickAdapter {
  pick(screenX: number, screenY: number): PickHit;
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
  stoneCost: number;
  woodCost: number;
}

export interface PlacementValidator {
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
  | { type: "toggleLasso" }
  | { type: "toggleMultiSelectIdle" }
  | { type: "toggleMultiBuild" }
  | { type: "cancelDeselect" }
  | { type: "attackMove" }
  | { type: "idleCiv" }
  | { type: "idleMil" }
  | { type: "alert" }
  | { type: "groupDown"; slot: number; timeMs: number }
  | { type: "groupUp"; slot: number; timeMs: number }
  | { type: "beginPlace"; buildingId: string }
  | { type: "rotatePlacement" }
  | { type: "confirmMultiBuild" }
  | { type: "cancelMultiBuild" }
  | { type: "commandSlot"; index: number }
  | { type: "train"; unitId: string }
  | { type: "research"; techId: string }
  | { type: "ageUp" }
  | { type: "stop" }
  | { type: "hold" }
  | { type: "pauseMenu" }
  | { type: "minimapTap"; nx: number; ny: number }
  | { type: "minimapDrag"; nx: number; ny: number };

export interface QueuedFoundation {
  buildingId: string;
  tileX: number;
  tileY: number;
}

export interface InputHudState {
  filter: SelectionFilter;
  lassoMode: boolean;
  multiSelectIdle: boolean;
  multiBuild: boolean;
  attackMoveArmed: boolean;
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
}

export function toFixed(n: number): Fixed {
  return Math.round(n * SCALE);
}

export type { EntityKind, PlayerCommand };
