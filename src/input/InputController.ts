/**
 * Touch-first + PC mouse/keyboard controller.
 * Bindings, timings, zoom bounds, and filter names come from `/data/controls.json`.
 * Emits lockstep `PlayerCommand[]`; selection and camera stay client-side.
 */

import type { DataRegistry } from "../sim/data/registry";
import type { PlayerCommand } from "../sim/types";
import { clampZoomTiles, loadControlsConfig, type ControlsConfig } from "./controlsConfig";
import {
  buildingDamaged,
  entityPassesFilter,
  idleCivilians,
  idleMilitary,
  isMilitaryType,
  isPopulateBuilding,
  isWallBuilding,
  selectedCivilians,
} from "./classify";
import { distSq, midpoint, pathIsCurving, pointInPolygon, pointInRect, rectFromPoints } from "./geometry";
import { PlacementStub } from "./stubs";
import type {
  CameraAdapter,
  CameraIntent,
  HudAction,
  InputControllerOptions,
  InputHudState,
  InputWorldView,
  KeySample,
  PickAdapter,
  PickHit,
  PlacementPreview,
  PlacementValidator,
  PointerSample,
  QueuedFoundation,
  ScreenPoint,
  SelectionFilter,
  TilePoint,
} from "./types";
import { toFixed } from "./types";

interface ActivePointer {
  sample: PointerSample;
  start: ScreenPoint;
  last: ScreenPoint;
}

interface GroupPress {
  slot: number;
  downMs: number;
  saved: boolean;
}

const PC_GROUP_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export class InputController {
  readonly config: ControlsConfig;
  private readonly registry: DataRegistry;
  private readonly playerId: number;
  private readonly getWorld: () => InputWorldView;
  private readonly pick: PickAdapter;
  private readonly camera: CameraAdapter;
  private readonly placement: PlacementValidator;

  private filter: SelectionFilter;
  private lassoMode = false;
  private multiSelectIdle = false;
  private multiBuild = false;
  private attackMoveArmed = false;
  private selectedUnits: number[] = [];
  private selectedBuildings: number[] = [];
  private commands: PlayerCommand[] = [];
  private cameraIntents: CameraIntent[] = [];
  private lastCommands: PlayerCommand[] = [];
  private showCancelDeselect = false;
  private pausedMenu = false;
  private commandPanelForced = false;

  private readonly groups: number[][];
  private groupPress: GroupPress | null = null;
  private lastGroupTap: { slot: number; timeMs: number } | null = null;
  private lastKeyGroupTap: { slot: number; timeMs: number } | null = null;

  private lastUnitTap: { slot: number; timeMs: number } | null = null;
  private pointers = new Map<number, ActivePointer>();
  private dragPath: ScreenPoint[] = [];
  private dragKind: "none" | "select" | "wall" | "place" | "minimap" | "camera" = "none";
  private pinchStartDist = 0;
  private pinchStartZoom = 0;
  private twoFingerMid: ScreenPoint | null = null;
  private wallStart: TilePoint | null = null;
  private wallTiles: TilePoint[] = [];
  private placingBuildingId: string | null = null;
  private placementRotation = 0;
  private queuedFoundations: QueuedFoundation[] = [];
  private idleCivCursor = -1;
  private idleMilCursor = -1;
  private keysDown = new Set<string>();
  private lastNowMs = 0;
  private lastPointer: ScreenPoint | null = null;

  private boundTarget: HTMLElement | Window | null = null;
  private readonly onDomPointerDown = (ev: PointerEvent): void => {
    this.pointerDown(fromPointerEvent(ev));
  };
  private readonly onDomPointerMove = (ev: PointerEvent): void => {
    this.pointerMove(fromPointerEvent(ev));
  };
  private readonly onDomPointerUp = (ev: PointerEvent): void => {
    this.pointerUp(fromPointerEvent(ev));
  };
  private readonly onDomWheel = (ev: WheelEvent): void => {
    ev.preventDefault();
    this.wheel(ev.deltaY);
  };
  private readonly onDomKeyDown = (ev: KeyboardEvent): void => {
    this.keyDown(fromKeyEvent(ev));
  };
  private readonly onDomKeyUp = (ev: KeyboardEvent): void => {
    this.keyUp(fromKeyEvent(ev));
  };

  constructor(options: InputControllerOptions) {
    this.registry = options.registry;
    this.playerId = options.playerId;
    this.getWorld = options.getWorld;
    this.pick = options.pick;
    this.camera = options.camera;
    this.placement = options.placement ?? new PlacementStub(options.registry);
    this.config = loadControlsConfig(options.registry);
    this.filter = this.config.filterDefault;
    this.groups = PC_GROUP_SLOTS.map(() => []);
    this.camera.setZoomTiles(this.config.zoomDefaultTiles);
  }

  bindDom(target: HTMLElement | Window): void {
    this.unbindDom();
    this.boundTarget = target;
    target.addEventListener("pointerdown", this.onDomPointerDown as EventListener);
    target.addEventListener("pointermove", this.onDomPointerMove as EventListener);
    target.addEventListener("pointerup", this.onDomPointerUp as EventListener);
    target.addEventListener("pointercancel", this.onDomPointerUp as EventListener);
    target.addEventListener("wheel", this.onDomWheel as EventListener, { passive: false });
    const keyTarget: Window | HTMLElement = target instanceof HTMLElement ? window : target;
    keyTarget.addEventListener("keydown", this.onDomKeyDown as EventListener);
    keyTarget.addEventListener("keyup", this.onDomKeyUp as EventListener);
  }

  unbindDom(): void {
    const target = this.boundTarget;
    if (target === null) return;
    target.removeEventListener("pointerdown", this.onDomPointerDown as EventListener);
    target.removeEventListener("pointermove", this.onDomPointerMove as EventListener);
    target.removeEventListener("pointerup", this.onDomPointerUp as EventListener);
    target.removeEventListener("pointercancel", this.onDomPointerUp as EventListener);
    target.removeEventListener("wheel", this.onDomWheel as EventListener);
    const keyTarget: Window | HTMLElement = target instanceof HTMLElement ? window : target;
    keyTarget.removeEventListener("keydown", this.onDomKeyDown as EventListener);
    keyTarget.removeEventListener("keyup", this.onDomKeyUp as EventListener);
    this.boundTarget = null;
  }

  drainCommands(): PlayerCommand[] {
    const out = this.commands;
    this.commands = [];
    this.lastCommands = out;
    return out;
  }

  drainCameraIntents(): CameraIntent[] {
    const out = this.cameraIntents;
    this.cameraIntents = [];
    return out;
  }

  getState(): InputHudState {
    const world = this.getWorld();
    return {
      filter: this.filter,
      lassoMode: this.lassoMode,
      multiSelectIdle: this.multiSelectIdle,
      multiBuild: this.multiBuild,
      attackMoveArmed: this.attackMoveArmed,
      selectedUnits: [...this.selectedUnits],
      selectedBuildings: [...this.selectedBuildings],
      idleCivilianCount: idleCivilians(this.registry, world).length,
      idleMilitaryCount: idleMilitary(this.registry, world).length,
      showCancelDeselect: this.showCancelDeselect,
      controlGroups: this.groups.map((g) => [...g]),
      placement: this.currentPlacementPreview(),
      queuedFoundations: [...this.queuedFoundations],
      commandPanelVisible: this.selectedUnits.length > 0 || this.selectedBuildings.length > 0 || this.commandPanelForced,
      pausedMenu: this.pausedMenu,
      lastCommands: [...this.lastCommands],
    };
  }

  getLastEventTimeMs(): number {
    return this.lastNowMs;
  }

  getPlacementRotation(): number {
    return this.placementRotation;
  }

  setFilter(filter: SelectionFilter): void {
    this.filter = filter;
  }

  advanceTime(timeMs: number): void {
    this.lastNowMs = timeMs;
    this.maybeFireLongPress(timeMs);
    this.applyEdgeScroll();
  }

  pointerDown(sample: PointerSample): void {
    this.lastNowMs = sample.timeMs;
    this.lastPointer = { x: sample.x, y: sample.y };
    this.pointers.set(sample.pointerId, {
      sample,
      start: { x: sample.x, y: sample.y },
      last: { x: sample.x, y: sample.y },
    });

    if (this.touchPointerCount() >= 2) {
      this.beginTwoFingerCamera();
      return;
    }

    if (sample.pointerType === "mouse" && sample.button === 1) {
      this.dragKind = "camera";
      return;
    }

    if (this.placingBuildingId !== null && isWallBuilding(this.registry, this.placingBuildingId) && this.config.dragToBuildWalls) {
      const hit = this.pick.pick(sample.x, sample.y);
      this.wallStart = { tileX: hitTileX(hit), tileY: hitTileY(hit) };
      this.wallTiles = [{ ...this.wallStart }];
      this.dragKind = "wall";
      this.dragPath = [{ x: sample.x, y: sample.y }];
      return;
    }

    if (this.placingBuildingId !== null) {
      this.dragKind = "place";
      return;
    }

    const hit = this.pick.pick(sample.x, sample.y);
    if (hit.kind === "ground" && (sample.pointerType !== "mouse" || sample.button === 0)) {
      this.dragKind = "select";
      this.dragPath = [{ x: sample.x, y: sample.y }];
    } else {
      this.dragKind = "none";
    }
  }

  pointerMove(sample: PointerSample): void {
    this.lastNowMs = sample.timeMs;
    this.lastPointer = { x: sample.x, y: sample.y };
    const active = this.pointers.get(sample.pointerId);
    if (active === undefined) return;
    const prev = active.last;
    active.last = { x: sample.x, y: sample.y };
    active.sample = sample;

    if (this.touchPointerCount() >= 2) {
      this.updateTwoFingerCamera();
      return;
    }

    if (this.dragKind === "camera") {
      const dx = sample.x - prev.x;
      const dy = sample.y - prev.y;
      this.camera.panByScreen(dx, dy);
      this.cameraIntents.push({ type: "pan", dx, dy });
      return;
    }

    if (this.dragKind === "wall" && this.wallStart !== null) {
      this.dragPath.push({ x: sample.x, y: sample.y });
      const hit = this.pick.pick(sample.x, sample.y);
      const end = { tileX: hitTileX(hit), tileY: hitTileY(hit) };
      this.wallTiles = this.placement.traceWallSegment(this.wallStart, end);
      return;
    }

    if (this.dragKind === "select") {
      this.dragPath.push({ x: sample.x, y: sample.y });
    }
  }

  pointerUp(sample: PointerSample): void {
    this.lastNowMs = sample.timeMs;
    const active = this.pointers.get(sample.pointerId);
    this.pointers.delete(sample.pointerId);

    if (this.dragKind === "camera" && this.touchPointerCount() < 2) {
      this.dragKind = "none";
      this.twoFingerMid = null;
      return;
    }

    if (this.touchPointerCount() >= 1 && this.dragKind === "camera") {
      return;
    }

    if (this.dragKind === "wall") {
      this.finishWallPlacement();
      this.dragKind = "none";
      return;
    }

    if (this.dragKind === "place") {
      this.finishStandardOrMultiPlace(sample);
      this.dragKind = "none";
      return;
    }

    const start = active?.start ?? { x: sample.x, y: sample.y };
    const moved = distSq(start, { x: sample.x, y: sample.y }) > 0;
    if (this.dragKind === "select" && moved && this.dragPath.length > 1) {
      this.finishDragSelect();
      this.dragKind = "none";
      this.dragPath = [];
      return;
    }

    this.dragKind = "none";
    this.dragPath = [];
    this.handleTap(sample);
  }

  wheel(deltaY: number): void {
    const current = this.camera.getZoomTiles();
    const next = clampZoomTiles(deltaY > 0 ? current + 1 : current - 1, this.config);
    this.camera.setZoomTiles(next);
    this.cameraIntents.push({ type: "zoom", tiles: next });
  }

  keyDown(sample: KeySample): void {
    this.lastNowMs = sample.timeMs;
    const key = normalizeKey(sample);
    this.keysDown.add(key);
    if (sample.repeat) return;

    const hotkeys = this.config.pcHotkeys;
    if (matchHotkey(hotkeys.filterAll, sample)) {
      this.filter = "All";
      return;
    }
    if (matchHotkey(hotkeys.filterMilitary, sample)) {
      this.filter = "Military";
      return;
    }
    if (matchHotkey(hotkeys.filterCivilians, sample)) {
      this.filter = "Civilians";
      return;
    }
    if (matchHotkey(hotkeys.idleCivilian, sample)) {
      this.cycleIdle("civ");
      return;
    }
    if (matchHotkey(hotkeys.idleMilitary, sample)) {
      this.cycleIdle("mil");
      return;
    }
    if (matchHotkey(hotkeys.jumpLastAlert, sample)) {
      this.jumpAlert();
      return;
    }
    if (matchHotkey(hotkeys.tacticalPause, sample)) {
      this.pausedMenu = !this.pausedMenu;
      return;
    }
    if (matchHotkey(hotkeys.resetCameraNorth, sample)) {
      this.camera.resetNorth();
      this.cameraIntents.push({ type: "resetNorth" });
      return;
    }
    if (matchHotkey(hotkeys.buildMenu, sample)) {
      this.commandPanelForced = true;
      return;
    }
    if (matchHotkey(hotkeys.populateGarrison, sample)) {
      this.issuePopulateSelected();
      return;
    }

    const groupSlot = digitSlot(sample);
    if (groupSlot !== null) {
      if (sample.ctrlKey || sample.metaKey) {
        this.saveGroup(groupSlot);
        return;
      }
      this.handleKeyGroup(groupSlot, sample.timeMs);
      return;
    }

    if (this.selectedUnits.length > 0) {
      if (matchHotkey(hotkeys.attackMove, sample)) {
        this.attackMoveArmed = true;
        return;
      }
      if (matchHotkey(hotkeys.stop, sample)) {
        this.emitStop();
        return;
      }
      if (matchHotkey(hotkeys.holdPosition, sample)) {
        this.emitHold();
        return;
      }
    }

    const gridIndex = this.config.commandGrid.findIndex((k) => k.toLowerCase() === sample.key.toLowerCase());
    if (gridIndex >= 0) {
      this.activateCommandSlot(gridIndex);
    }
  }

  keyUp(sample: KeySample): void {
    this.keysDown.delete(normalizeKey(sample));
  }

  hudAction(action: HudAction): void {
    switch (action.type) {
      case "filter":
        this.filter = action.filter;
        break;
      case "toggleLasso":
        this.lassoMode = !this.lassoMode;
        break;
      case "toggleMultiSelectIdle":
        this.multiSelectIdle = !this.multiSelectIdle;
        break;
      case "toggleMultiBuild":
        this.multiBuild = !this.multiBuild;
        if (!this.multiBuild) this.queuedFoundations = [];
        break;
      case "cancelDeselect":
        this.selectedUnits = [];
        this.selectedBuildings = [];
        this.showCancelDeselect = false;
        break;
      case "attackMove":
        this.attackMoveArmed = this.selectedUnits.length > 0;
        break;
      case "idleCiv":
        this.cycleIdle("civ");
        break;
      case "idleMil":
        this.cycleIdle("mil");
        break;
      case "alert":
        this.jumpAlert();
        break;
      case "groupDown":
        this.groupPress = { slot: action.slot, downMs: action.timeMs, saved: false };
        this.lastNowMs = action.timeMs;
        break;
      case "groupUp":
        this.finishGroupPress(action.slot, action.timeMs);
        break;
      case "beginPlace":
        this.beginPlacement(action.buildingId);
        break;
      case "rotatePlacement":
        this.placementRotation = (this.placementRotation + 1) % 4;
        break;
      case "confirmMultiBuild":
        this.confirmMultiBuild();
        break;
      case "cancelMultiBuild":
        this.cancelPlacement();
        break;
      case "commandSlot":
        this.activateCommandSlot(action.index);
        break;
      case "train":
        this.emitTrain(action.unitId);
        break;
      case "research":
        this.emitResearch(action.techId);
        break;
      case "ageUp":
        this.emitAgeUp();
        break;
      case "stop":
        this.emitStop();
        break;
      case "hold":
        this.emitHold();
        break;
      case "pauseMenu":
        this.pausedMenu = !this.pausedMenu;
        break;
      case "minimapTap":
        this.jumpMinimap(action.nx, action.ny);
        break;
      case "minimapDrag":
        this.jumpMinimap(action.nx, action.ny);
        break;
      default: {
        const _exhaustive: never = action;
        return _exhaustive;
      }
    }
  }

  beginMinimapDrag(): void {
    this.dragKind = "minimap";
  }

  private handleTap(sample: PointerSample): void {
    if (sample.pointerType === "mouse" && sample.button === 2) {
      this.handleContext(sample, false);
      return;
    }
    if (this.attackMoveArmed && this.selectedUnits.length > 0) {
      const hit = this.pick.pick(sample.x, sample.y);
      this.emitAttackMove(hitWorldX(hit), hitWorldY(hit));
      this.attackMoveArmed = false;
      return;
    }
    if (sample.pointerType === "mouse" && sample.button === 0 && this.selectedUnits.length > 0) {
      const hit = this.pick.pick(sample.x, sample.y);
      if (hit.kind !== "unit" && hit.kind !== "building") {
        this.handleContext(sample, false);
        return;
      }
      const world = this.getWorld();
      if (hit.kind === "unit") {
        const entity = world.entities.find((e) => e.slot === hit.slot);
        if (entity !== undefined && entity.owner !== this.playerId) {
          this.handleContext(sample, false);
          return;
        }
      }
      if (hit.kind === "building") {
        const building = world.buildings.find((b) => b.slot === hit.slot);
        if (building !== undefined && building.owner !== this.playerId) {
          this.handleContext(sample, false);
          return;
        }
      }
    }

    const hit = this.pick.pick(sample.x, sample.y);
    if (hit.kind === "unit") {
      this.handleUnitTap(hit.slot, sample.timeMs, sample.shiftKey);
      return;
    }
    if (hit.kind === "building") {
      this.handleBuildingTap(hit.slot, sample.shiftKey);
      return;
    }
    if (this.selectedUnits.length > 0 || this.selectedBuildings.length > 0) {
      this.handleContext(sample, true);
      return;
    }
    this.selectedUnits = [];
    this.selectedBuildings = [];
    this.showCancelDeselect = false;
  }

  private handleUnitTap(slot: number, timeMs: number, additive: boolean): void {
    const world = this.getWorld();
    const entity = world.entities.find((e) => e.slot === slot && e.alive);
    if (entity === undefined) return;

    if (entity.owner !== this.playerId) {
      if (this.selectedUnits.length > 0) {
        this.emitAttack(slot, "unit");
      }
      return;
    }

    const last = this.lastUnitTap;
    const isDouble =
      last !== null && last.slot === slot && timeMs - last.timeMs <= this.config.doubleTapIntervalMs;
    this.lastUnitTap = { slot, timeMs };

    if (isDouble) {
      this.selectDoubleTap(entity.typeId);
      return;
    }

    if (!entityPassesFilter(this.registry, entity, this.filter) && this.filter !== "All") {
      this.selectedUnits = [slot];
      this.selectedBuildings = [];
      return;
    }

    if (additive) {
      if (!this.selectedUnits.includes(slot)) this.selectedUnits = [...this.selectedUnits, slot];
    } else {
      this.selectedUnits = [slot];
    }
    this.selectedBuildings = [];
    this.showCancelDeselect = false;
  }

  private handleBuildingTap(slot: number, additive: boolean): void {
    const world = this.getWorld();
    const building = world.buildings.find((b) => b.slot === slot && b.alive);
    if (building === undefined) return;
    if (building.owner !== this.playerId) {
      if (this.selectedUnits.length > 0) this.emitAttack(slot, "building");
      return;
    }
    if (this.selectedUnits.length > 0) {
      const civilians = selectedCivilians(this.registry, world, this.selectedUnits);
      if (civilians.length > 0) {
        if (buildingDamaged(building)) {
          this.emitRepair(civilians, slot);
          return;
        }
        if (isPopulateBuilding(this.registry, building.typeId)) {
          this.emitPopulate(civilians, slot);
          return;
        }
      }
    }
    if (additive) {
      if (!this.selectedBuildings.includes(slot)) this.selectedBuildings = [...this.selectedBuildings, slot];
    } else {
      this.selectedBuildings = [slot];
      this.selectedUnits = [];
    }
  }

  private handleContext(sample: PointerSample, fromTouch: boolean): void {
    void fromTouch;
    const world = this.getWorld();
    const hit = this.pick.pick(sample.x, sample.y);
    if (this.selectedBuildings.length > 0 && this.selectedUnits.length === 0) {
      if (hit.kind === "ground") {
        for (const slot of this.selectedBuildings) {
          this.emit({
            type: "rally",
            tick: world.tick,
            playerId: this.playerId,
            buildingSlot: slot,
            x: toFixed(hit.x),
            y: toFixed(hit.y),
          });
        }
      }
      return;
    }
    if (this.selectedUnits.length === 0) return;

    if (hit.kind === "unit") {
      const entity = world.entities.find((e) => e.slot === hit.slot && e.alive);
      if (entity !== undefined && entity.owner !== this.playerId) {
        this.emitAttack(hit.slot, "unit");
        return;
      }
    }
    if (hit.kind === "building") {
      const building = world.buildings.find((b) => b.slot === hit.slot && b.alive);
      if (building !== undefined && building.owner !== this.playerId) {
        this.emitAttack(hit.slot, "building");
        return;
      }
      if (building !== undefined && building.owner === this.playerId) {
        const civilians = selectedCivilians(this.registry, world, this.selectedUnits);
        if (civilians.length > 0 && buildingDamaged(building)) {
          this.emitRepair(civilians, building.slot);
          return;
        }
        if (civilians.length > 0 && isPopulateBuilding(this.registry, building.typeId)) {
          this.emitPopulate(civilians, building.slot);
          return;
        }
      }
    }
    if (hit.kind === "resource") {
      const civilians = selectedCivilians(this.registry, world, this.selectedUnits);
      if (civilians.length > 0) {
        this.emit({
          type: "gather",
          tick: world.tick,
          playerId: this.playerId,
          entityIds: civilians,
          siteId: hit.slot,
        });
        return;
      }
    }
    this.emitMove(hitWorldX(hit), hitWorldY(hit));
  }

  private selectDoubleTap(typeId: string): void {
    const world = this.getWorld();
    const militaryAll =
      this.filter === "Military" && isMilitaryType(this.registry, typeId) && this.config.militaryFilterSelectsAllMilitary;
    const selected: number[] = [];
    for (const entity of world.entities) {
      if (!entity.alive || entity.owner !== this.playerId) continue;
      if (!this.pick.isOnScreen(entity.x, entity.y)) continue;
      if (militaryAll) {
        if (isMilitaryType(this.registry, entity.typeId)) selected.push(entity.slot);
      } else if (entity.typeId === typeId && entityPassesFilter(this.registry, entity, this.filter)) {
        selected.push(entity.slot);
      }
    }
    this.selectedUnits = selected;
    this.selectedBuildings = [];
  }

  private finishDragSelect(): void {
    const world = this.getWorld();
    const useLasso = this.lassoMode || pathIsCurving(this.dragPath);
    const start = this.dragPath[0];
    const end = this.dragPath[this.dragPath.length - 1];
    if (start === undefined || end === undefined) return;
    const rect = rectFromPoints(start, end);
    const selected: number[] = [];
    for (const entity of world.entities) {
      if (!entity.alive || entity.owner !== this.playerId) continue;
      if (!entityPassesFilter(this.registry, entity, this.filter)) continue;
      const screen = this.pick.project(entity.x, entity.y);
      const inside = useLasso ? pointInPolygon(screen, this.dragPath) : pointInRect(screen, rect);
      if (inside) selected.push(entity.slot);
    }
    this.selectedUnits = selected;
    this.selectedBuildings = [];
    this.showCancelDeselect = false;
  }

  private finishGroupPress(slot: number, timeMs: number): void {
    const press = this.groupPress;
    this.groupPress = null;
    if (press === null || press.slot !== slot) return;
    this.maybeFireLongPress(timeMs);
    if (press.saved || timeMs - press.downMs >= this.config.controlGroupLongPressMs) {
      if (!press.saved) this.saveGroup(slot);
      return;
    }
    const last = this.lastGroupTap;
    const isDouble = last !== null && last.slot === slot && timeMs - last.timeMs <= this.config.doubleTapIntervalMs;
    this.lastGroupTap = { slot, timeMs };
    if (isDouble) {
      this.jumpToGroup(slot);
      return;
    }
    this.selectGroup(slot);
  }

  private maybeFireLongPress(timeMs: number): void {
    const press = this.groupPress;
    if (press === null || press.saved) return;
    if (timeMs - press.downMs >= this.config.controlGroupLongPressMs) {
      this.saveGroup(press.slot);
      press.saved = true;
    }
  }

  private handleKeyGroup(slot: number, timeMs: number): void {
    const last = this.lastKeyGroupTap;
    const isDouble = last !== null && last.slot === slot && timeMs - last.timeMs <= this.config.doubleTapIntervalMs;
    this.lastKeyGroupTap = { slot, timeMs };
    if (isDouble) {
      this.jumpToGroup(slot);
      return;
    }
    this.selectGroup(slot);
  }

  private saveGroup(slot: number): void {
    const index = slot - 1;
    if (index < 0 || index >= this.groups.length) return;
    this.groups[index] = [...this.selectedUnits];
  }

  private selectGroup(slot: number): void {
    const index = slot - 1;
    const group = this.groups[index];
    if (group === undefined) return;
    this.selectedUnits = [...group];
    this.selectedBuildings = [];
    this.showCancelDeselect = false;
  }

  private jumpToGroup(slot: number): void {
    const index = slot - 1;
    const group = this.groups[index];
    if (group === undefined || group.length === 0) return;
    const world = this.getWorld();
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (const id of group) {
      const entity = world.entities.find((e) => e.slot === id && e.alive);
      if (entity === undefined) continue;
      sx += entity.x;
      sy += entity.y;
      n += 1;
    }
    if (n === 0) return;
    const x = sx / n;
    const y = sy / n;
    this.camera.jumpToWorld(x, y);
    this.cameraIntents.push({ type: "jump", x, y });
    this.selectGroup(slot);
  }

  private cycleIdle(kind: "civ" | "mil"): void {
    const world = this.getWorld();
    const list = kind === "civ" ? idleCivilians(this.registry, world) : idleMilitary(this.registry, world);
    if (list.length === 0) return;
    if (this.multiSelectIdle && this.config.multiSelectToggle) {
      this.selectedUnits = list.map((e) => e.slot);
      this.selectedBuildings = [];
      this.showCancelDeselect = true;
      return;
    }
    if (kind === "civ") {
      this.idleCivCursor = (this.idleCivCursor + 1) % list.length;
      const entity = list[this.idleCivCursor];
      if (entity === undefined) return;
      this.selectedUnits = [entity.slot];
      this.selectedBuildings = [];
      this.camera.jumpToWorld(entity.x, entity.y);
      this.cameraIntents.push({ type: "jump", x: entity.x, y: entity.y });
    } else {
      this.idleMilCursor = (this.idleMilCursor + 1) % list.length;
      const entity = list[this.idleMilCursor];
      if (entity === undefined) return;
      this.selectedUnits = [entity.slot];
      this.selectedBuildings = [];
      this.camera.jumpToWorld(entity.x, entity.y);
      this.cameraIntents.push({ type: "jump", x: entity.x, y: entity.y });
    }
    this.showCancelDeselect = false;
  }

  private jumpAlert(): void {
    const alert = this.getWorld().lastAlert;
    if (alert === null) return;
    this.camera.jumpToWorld(alert.x, alert.y);
    this.cameraIntents.push({ type: "jump", x: alert.x, y: alert.y });
  }

  private jumpMinimap(nx: number, ny: number): void {
    const world = this.getWorld();
    const x = nx * world.mapWidth;
    const y = ny * world.mapHeight;
    this.camera.jumpToWorld(x, y);
    this.cameraIntents.push({ type: "jump", x, y });
  }

  private beginPlacement(buildingId: string): void {
    if (this.placingBuildingId !== null && this.placingBuildingId !== buildingId && this.multiBuild) {
      this.placingBuildingId = buildingId;
      return;
    }
    this.placingBuildingId = buildingId;
    this.wallStart = null;
    this.wallTiles = [];
  }

  private finishStandardOrMultiPlace(sample: PointerSample): void {
    const buildingId = this.placingBuildingId;
    if (buildingId === null) return;
    const hit = this.pick.pick(sample.x, sample.y);
    const tileX = hitTileX(hit);
    const tileY = hitTileY(hit);
    const world = this.getWorld();
    if (!this.placement.validateBuildingPlacement(buildingId, tileX, tileY, world)) return;
    if (this.multiBuild) {
      this.queuedFoundations = [...this.queuedFoundations, { buildingId, tileX, tileY }];
      return;
    }
    this.emitBuild(buildingId, tileX, tileY);
    this.placingBuildingId = null;
  }

  private finishWallPlacement(): void {
    const buildingId = this.placingBuildingId;
    if (buildingId === null) return;
    const world = this.getWorld();
    for (const tile of this.wallTiles) {
      if (!this.placement.validateBuildingPlacement(buildingId, tile.tileX, tile.tileY, world)) continue;
      if (this.multiBuild) {
        this.queuedFoundations = [
          ...this.queuedFoundations,
          { buildingId, tileX: tile.tileX, tileY: tile.tileY },
        ];
      } else {
        this.emitBuild(buildingId, tile.tileX, tile.tileY);
      }
    }
    this.wallStart = null;
    this.wallTiles = [];
    if (!this.multiBuild) this.placingBuildingId = null;
  }

  private confirmMultiBuild(): void {
    for (const foundation of this.queuedFoundations) {
      this.emitBuild(foundation.buildingId, foundation.tileX, foundation.tileY);
    }
    this.queuedFoundations = [];
    this.placingBuildingId = null;
    this.multiBuild = false;
  }

  private cancelPlacement(): void {
    this.queuedFoundations = [];
    this.placingBuildingId = null;
    this.wallStart = null;
    this.wallTiles = [];
    this.multiBuild = false;
  }

  private currentPlacementPreview(): PlacementPreview | null {
    const buildingId = this.placingBuildingId;
    if (buildingId === null) return null;
    const world = this.getWorld();
    const tiles = this.wallTiles.length > 0 ? this.wallTiles : this.queuedFoundations.map((f) => ({ tileX: f.tileX, tileY: f.tileY }));
    const def = this.registry.buildingsById.get(buildingId);
    const count = Math.max(tiles.length, 1);
    return {
      buildingId,
      tiles,
      valid: tiles.map((t) => this.placement.validateBuildingPlacement(buildingId, t.tileX, t.tileY, world)),
      stoneCost: (def?.cost.stone ?? 0) * count,
      woodCost: (def?.cost.wood ?? 0) * count,
    };
  }

  private activateCommandSlot(index: number): void {
    const world = this.getWorld();
    if (this.selectedBuildings.length > 0) {
      const building = world.buildings.find((b) => b.slot === this.selectedBuildings[0]);
      if (building === undefined) return;
      const trainable = this.registry.units.filter(
        (u) => u.building_id === building.typeId && u.age <= world.age,
      );
      const unit = trainable[index];
      if (unit !== undefined) {
        this.emitTrain(unit.id);
        return;
      }
      const techs = this.registry.technologies.filter(
        (t) => t.building_id === building.typeId && t.age <= world.age,
      );
      const tech = techs[index - trainable.length];
      if (tech !== undefined) this.emitResearch(tech.id);
      return;
    }
    if (selectedCivilians(this.registry, world, this.selectedUnits).length > 0) {
      const buildable = this.registry.buildings.filter((b) => b.age <= world.age && b.id !== "home_base");
      const building = buildable[index];
      if (building !== undefined) this.beginPlacement(building.id);
    }
  }

  private issuePopulateSelected(): void {
    const world = this.getWorld();
    const civilians = selectedCivilians(this.registry, world, this.selectedUnits);
    if (civilians.length === 0) return;
    const target = world.buildings.find(
      (b) => b.alive && b.owner === this.playerId && isPopulateBuilding(this.registry, b.typeId),
    );
    if (target === undefined) return;
    this.emitPopulate(civilians, target.slot);
  }

  private emitMove(x: number, y: number): void {
    const world = this.getWorld();
    this.emit({
      type: "move",
      tick: world.tick,
      playerId: this.playerId,
      entityIds: [...this.selectedUnits],
      x: toFixed(x),
      y: toFixed(y),
    });
  }

  private emitAttackMove(x: number, y: number): void {
    const world = this.getWorld();
    this.emit({
      type: "attackMove",
      tick: world.tick,
      playerId: this.playerId,
      entityIds: [...this.selectedUnits],
      x: toFixed(x),
      y: toFixed(y),
    });
  }

  private emitAttack(targetId: number, targetKind: "unit" | "building"): void {
    const world = this.getWorld();
    this.emit({
      type: "attack",
      tick: world.tick,
      playerId: this.playerId,
      entityIds: [...this.selectedUnits],
      targetId,
      targetKind,
    });
  }

  private emitRepair(entityIds: readonly number[], buildingSlot: number): void {
    const world = this.getWorld();
    this.emit({
      type: "repair",
      tick: world.tick,
      playerId: this.playerId,
      entityIds: [...entityIds],
      buildingSlot,
    });
  }

  private emitPopulate(entityIds: readonly number[], buildingSlot: number): void {
    const world = this.getWorld();
    this.emit({
      type: "populate",
      tick: world.tick,
      playerId: this.playerId,
      entityIds: [...entityIds],
      buildingSlot,
    });
  }

  private emitBuild(buildingId: string, tileX: number, tileY: number): void {
    const world = this.getWorld();
    const civilians = selectedCivilians(this.registry, world, this.selectedUnits);
    this.emit({
      type: "build",
      tick: world.tick,
      playerId: this.playerId,
      entityIds: civilians.length > 0 ? civilians : [...this.selectedUnits],
      buildingId,
      x: toFixed(tileX),
      y: toFixed(tileY),
    });
  }

  private emitStop(): void {
    if (this.selectedUnits.length === 0) return;
    const world = this.getWorld();
    this.emit({
      type: "stop",
      tick: world.tick,
      playerId: this.playerId,
      entityIds: [...this.selectedUnits],
    });
  }

  private emitHold(): void {
    if (this.selectedUnits.length === 0) return;
    const world = this.getWorld();
    this.emit({
      type: "holdPosition",
      tick: world.tick,
      playerId: this.playerId,
      entityIds: [...this.selectedUnits],
    });
  }

  private emitTrain(unitId: string): void {
    const slot = this.selectedBuildings[0];
    if (slot === undefined) return;
    const world = this.getWorld();
    this.emit({
      type: "train",
      tick: world.tick,
      playerId: this.playerId,
      buildingSlot: slot,
      unitId,
    });
  }

  private emitResearch(techId: string): void {
    const slot = this.selectedBuildings[0];
    if (slot === undefined) return;
    const world = this.getWorld();
    this.emit({
      type: "research",
      tick: world.tick,
      playerId: this.playerId,
      buildingSlot: slot,
      techId,
    });
  }

  private emitAgeUp(): void {
    const slot = this.selectedBuildings[0];
    if (slot === undefined) return;
    const world = this.getWorld();
    this.emit({
      type: "ageUp",
      tick: world.tick,
      playerId: this.playerId,
      buildingSlot: slot,
    });
  }

  private emit(command: PlayerCommand): void {
    this.commands.push(command);
  }

  private touchPointerCount(): number {
    let n = 0;
    for (const p of this.pointers.values()) {
      if (p.sample.pointerType === "touch") n += 1;
    }
    return n;
  }

  private beginTwoFingerCamera(): void {
    this.dragKind = "camera";
    this.dragPath = [];
    const pts = this.touchPoints();
    if (pts.length < 2) return;
    const a = pts[0];
    const b = pts[1];
    if (a === undefined || b === undefined) return;
    this.pinchStartDist = Math.max(distanceSafe(a, b), 1);
    this.pinchStartZoom = this.camera.getZoomTiles();
    this.twoFingerMid = midpoint(a, b);
  }

  private updateTwoFingerCamera(): void {
    const pts = this.touchPoints();
    if (pts.length < 2) return;
    const a = pts[0];
    const b = pts[1];
    if (a === undefined || b === undefined) return;
    const mid = midpoint(a, b);
    if (this.twoFingerMid !== null) {
      const dx = mid.x - this.twoFingerMid.x;
      const dy = mid.y - this.twoFingerMid.y;
      this.camera.panByScreen(dx, dy);
      this.cameraIntents.push({ type: "pan", dx, dy });
    }
    this.twoFingerMid = mid;
    const dist = Math.max(distanceSafe(a, b), 1);
    const next = clampZoomTiles(this.pinchStartZoom * (this.pinchStartDist / dist), this.config);
    this.camera.setZoomTiles(next);
    this.cameraIntents.push({ type: "zoom", tiles: next });
  }

  private touchPoints(): ScreenPoint[] {
    const pts: ScreenPoint[] = [];
    for (const p of this.pointers.values()) {
      if (p.sample.pointerType === "touch") pts.push(p.last);
    }
    return pts;
  }

  private applyEdgeScroll(): void {
    if (this.lastPointer === null) return;
    const view = this.pick.viewport();
    const edge = Math.max(1, Math.round(view.width / this.config.zoomMaxTiles));
    let dx = 0;
    let dy = 0;
    if (this.lastPointer.x <= edge) dx = edge;
    if (this.lastPointer.x >= view.width - edge) dx = -edge;
    if (this.lastPointer.y <= edge) dy = edge;
    if (this.lastPointer.y >= view.height - edge) dy = -edge;
    const panKeys = this.keysDown;
    if (panKeys.has("w") || panKeys.has("arrowup")) dy = edge;
    if (panKeys.has("s") && this.selectedUnits.length === 0) dy = -edge;
    if (panKeys.has("arrowdown")) dy = -edge;
    if (panKeys.has("a") && this.selectedUnits.length === 0) dx = edge;
    if (panKeys.has("arrowleft")) dx = edge;
    if (panKeys.has("d") || panKeys.has("arrowright")) dx = -edge;
    if (dx !== 0 || dy !== 0) {
      this.camera.panByScreen(dx, dy);
    }
  }
}

function fromPointerEvent(ev: PointerEvent): PointerSample {
  const pointerType: PointerSample["pointerType"] =
    ev.pointerType === "touch" || ev.pointerType === "pen" ? ev.pointerType : "mouse";
  return {
    pointerId: ev.pointerId,
    pointerType,
    x: ev.clientX,
    y: ev.clientY,
    button: ev.button,
    buttons: ev.buttons,
    timeMs: ev.timeStamp,
    shiftKey: ev.shiftKey,
    ctrlKey: ev.ctrlKey,
    altKey: ev.altKey,
    metaKey: ev.metaKey,
  };
}

function fromKeyEvent(ev: KeyboardEvent): KeySample {
  return {
    key: ev.key,
    code: ev.code,
    timeMs: ev.timeStamp,
    repeat: ev.repeat,
    shiftKey: ev.shiftKey,
    ctrlKey: ev.ctrlKey,
    altKey: ev.altKey,
    metaKey: ev.metaKey,
  };
}

function normalizeKey(sample: KeySample): string {
  return sample.key.length === 1 ? sample.key.toLowerCase() : sample.key.toLowerCase();
}

function matchHotkey(binding: string, sample: KeySample): boolean {
  const parts = binding.split("+").map((p) => p.trim());
  const keyPart = parts[parts.length - 1];
  if (keyPart === undefined) return false;
  const needShift = parts.some((p) => p.toLowerCase() === "shift");
  const needCtrl = parts.some((p) => p.toLowerCase() === "ctrl");
  if (needShift !== sample.shiftKey) return false;
  if (needCtrl !== (sample.ctrlKey || sample.metaKey)) return false;
  if (parts.some((p) => p.toLowerCase() === "alt") !== sample.altKey) return false;
  const want = keyPart.toLowerCase();
  const got = sample.key.toLowerCase();
  if (want === "tab") return got === "tab";
  if (want === "space") return got === " " || got === "space" || sample.code === "Space";
  if (want === "home") return got === "home";
  return got === want;
}

function digitSlot(sample: KeySample): number | null {
  if (sample.key >= "1" && sample.key <= "9") return Number(sample.key);
  const digit = sample.code.match(/^Digit([1-9])$/);
  if (digit !== null && digit[1] !== undefined) return Number(digit[1]);
  return null;
}

function hitTileX(hit: PickHit): number {
  if (hit.kind === "ground") return hit.tileX;
  return Math.floor(hit.x);
}

function hitTileY(hit: PickHit): number {
  if (hit.kind === "ground") return hit.tileY;
  return Math.floor(hit.y);
}

function hitWorldX(hit: PickHit): number {
  return hit.x;
}

function hitWorldY(hit: PickHit): number {
  return hit.y;
}

function distanceSafe(a: ScreenPoint, b: ScreenPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
