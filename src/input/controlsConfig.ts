/**
 * Typed view of `/data/controls.json`.
 * Every timing, zoom bound, filter name, and hotkey is read from that file.
 */

import type { DataRegistry } from "../sim/data/registry";
import type { SelectionFilter } from "./types";

export interface MinimapBorderButtonDef {
  id: string;
  label: string;
  action: string;
}

export interface ControlsConfig {
  pitchDeg: number;
  zoomMinTiles: number;
  zoomDefaultTiles: number;
  zoomMaxTiles: number;
  doubleTapIntervalMs: number;
  controlGroupSlots: readonly number[];
  controlGroupLongPressMs: number;
  filterToggles: readonly SelectionFilter[];
  filterDefault: SelectionFilter;
  militaryFilterSelectsAllMilitary: boolean;
  dragModes: readonly string[];
  dragToBuildStandard: boolean;
  dragToBuildWalls: boolean;
  abilityDrag: boolean;
  autoGatherWhenIdle: boolean;
  multiSelectToggle: boolean;
  pcHotkeys: PcHotkeyConfig;
  commandGrid: readonly string[];
  hudLayouts: HudLayoutConfig;
  minimapButtons: readonly MinimapBorderButtonDef[];
  phoneMinimapPx: number;
  phoneUnobstructedPct: number;
}

export interface PcHotkeyConfig {
  attackMove: string;
  stop: string;
  holdPosition: string;
  idleCivilian: string;
  idleMilitary: string;
  jumpLastAlert: string;
  tacticalPause: string;
  buildMenu: string;
  populateGarrison: string;
  resetCameraNorth: string;
  filterAll: string;
  filterMilitary: string;
  filterCivilians: string;
  controlGroupSave: string;
  controlGroupSelect: string;
  controlGroupJump: string;
}

export interface HudLayoutConfig {
  ipadTopBar: string;
  ipadBottomLeft: string;
  ipadBottomCenterLeft: string;
  ipadBottomRight: string;
  phoneTopBar: string;
  phoneBottomLeft: string;
  phoneBottomCenter: string;
  phoneBottomRight: string;
}

function asRecord(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`controls.json ${path} must be an object`);
  }
  return value as Record<string, unknown>;
}

function asString(value: unknown, path: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`controls.json ${path} must be a non-empty string`);
  }
  return value;
}

function asNumber(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`controls.json ${path} must be a finite number`);
  }
  return value;
}

function asBoolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") {
    throw new Error(`controls.json ${path} must be a boolean`);
  }
  return value;
}

function asStringArray(value: unknown, path: string): string[] {
  if (!Array.isArray(value) || value.some((v) => typeof v !== "string")) {
    throw new Error(`controls.json ${path} must be a string array`);
  }
  return value as string[];
}

function asNumberArray(value: unknown, path: string): number[] {
  if (!Array.isArray(value) || value.some((v) => typeof v !== "number" || !Number.isInteger(v))) {
    throw new Error(`controls.json ${path} must be an integer array`);
  }
  return value as number[];
}

function parseFilter(value: string, path: string): SelectionFilter {
  if (value === "All" || value === "Military" || value === "Civilians") return value;
  throw new Error(`controls.json ${path} has unknown filter '${value}'`);
}

function parseMinimapPx(bottomLeft: string): number {
  const match = bottomLeft.match(/(\d+)\s*x\s*(\d+)\s*px/i);
  if (match === null || match[1] === undefined) {
    throw new Error("controls.json phone minimap size missing from hud_layouts.phone_landscape.bottom_left");
  }
  return Number(match[1]);
}

function parseUnobstructedPct(bottomRight: string): number {
  const match = bottomRight.match(/(\d+)\s*%/);
  if (match === null || match[1] === undefined) {
    throw new Error("controls.json phone unobstructed percent missing from hud_layouts.phone_landscape.bottom_right");
  }
  return Number(match[1]);
}

function parseBorderButtons(raw: unknown): MinimapBorderButtonDef[] {
  if (!Array.isArray(raw)) {
    throw new Error("controls.json touch_controls.minimap_border_buttons must be an array");
  }
  return raw.map((entry, i) => {
    const rec = asRecord(entry, `touch_controls.minimap_border_buttons[${i}]`);
    return {
      id: asString(rec.id, `touch_controls.minimap_border_buttons[${i}].id`),
      label: asString(rec.label, `touch_controls.minimap_border_buttons[${i}].label`),
      action: asString(rec.action, `touch_controls.minimap_border_buttons[${i}].action`),
    };
  });
}

/** Load and type-check every control binding from DataRegistry.controls. */
export function loadControlsConfig(registry: DataRegistry): ControlsConfig {
  const root = asRecord(registry.controls, "root");
  const camera = asRecord(root.camera, "camera");
  const touch = asRecord(root.touch_controls, "touch_controls");
  const filter = asRecord(touch.selection_filter_bar, "touch_controls.selection_filter_bar");
  const doubleTap = asRecord(touch.double_tap_unit, "touch_controls.double_tap_unit");
  const drag = asRecord(touch.one_finger_drag_empty_ground, "touch_controls.one_finger_drag_empty_ground");
  const groups = asRecord(touch.control_groups, "touch_controls.control_groups");
  const placement = asRecord(touch.building_placement, "touch_controls.building_placement");
  const idle = asRecord(touch.idle_management, "touch_controls.idle_management");
  const pc = asRecord(root.pc_hotkeys, "pc_hotkeys");
  const layouts = asRecord(root.hud_layouts, "hud_layouts");
  const ipad = asRecord(layouts.ipad_landscape, "hud_layouts.ipad_landscape");
  const phone = asRecord(layouts.phone_landscape, "hud_layouts.phone_landscape");

  const toggles = asStringArray(filter.toggles, "touch_controls.selection_filter_bar.toggles").map((v, i) =>
    parseFilter(v, `touch_controls.selection_filter_bar.toggles[${i}]`),
  );
  const phoneBottomLeft = asString(phone.bottom_left, "hud_layouts.phone_landscape.bottom_left");
  const phoneBottomRight = asString(phone.bottom_right, "hud_layouts.phone_landscape.bottom_right");

  return {
    pitchDeg: asNumber(camera.pitch_deg, "camera.pitch_deg"),
    zoomMinTiles: asNumber(camera.zoom_min_tiles, "camera.zoom_min_tiles"),
    zoomDefaultTiles: asNumber(camera.zoom_default_tiles, "camera.zoom_default_tiles"),
    zoomMaxTiles: asNumber(camera.zoom_max_tiles, "camera.zoom_max_tiles"),
    doubleTapIntervalMs: asNumber(doubleTap.max_interval_ms, "touch_controls.double_tap_unit.max_interval_ms"),
    controlGroupSlots: asNumberArray(groups.slots, "touch_controls.control_groups.slots"),
    controlGroupLongPressMs: asNumber(groups.long_press_ms, "touch_controls.control_groups.long_press_ms"),
    filterToggles: toggles,
    filterDefault: parseFilter(asString(filter.default, "touch_controls.selection_filter_bar.default"), "filter.default"),
    militaryFilterSelectsAllMilitary: asString(
      doubleTap.military_filter_behavior,
      "touch_controls.double_tap_unit.military_filter_behavior",
    ).length > 0,
    dragModes: asStringArray(drag.modes, "touch_controls.one_finger_drag_empty_ground.modes"),
    dragToBuildStandard: asBoolean(
      placement.drag_to_build_standard_buildings,
      "touch_controls.building_placement.drag_to_build_standard_buildings",
    ),
    dragToBuildWalls: asBoolean(placement.drag_to_build_walls, "touch_controls.building_placement.drag_to_build_walls"),
    abilityDrag: asBoolean(touch.ability_drag_mechanic, "touch_controls.ability_drag_mechanic"),
    autoGatherWhenIdle: asBoolean(idle.auto_gather_when_idle, "touch_controls.idle_management.auto_gather_when_idle"),
    multiSelectToggle: asBoolean(idle.multi_select_toggle, "touch_controls.idle_management.multi_select_toggle"),
    pcHotkeys: {
      attackMove: asString(pc.attack_move, "pc_hotkeys.attack_move"),
      stop: asString(pc.stop, "pc_hotkeys.stop"),
      holdPosition: asString(pc.hold_position, "pc_hotkeys.hold_position"),
      idleCivilian: asString(pc.idle_civilian, "pc_hotkeys.idle_civilian"),
      idleMilitary: asString(pc.idle_military, "pc_hotkeys.idle_military"),
      jumpLastAlert: asString(pc.jump_last_alert, "pc_hotkeys.jump_last_alert"),
      tacticalPause: asString(pc.tactical_pause_sp, "pc_hotkeys.tactical_pause_sp"),
      buildMenu: asString(pc.build_menu, "pc_hotkeys.build_menu"),
      populateGarrison: asString(pc.populate_garrison, "pc_hotkeys.populate_garrison"),
      resetCameraNorth: asString(pc.reset_camera_north, "pc_hotkeys.reset_camera_north"),
      filterAll: asString(pc.selection_filter_all, "pc_hotkeys.selection_filter_all"),
      filterMilitary: asString(pc.selection_filter_military, "pc_hotkeys.selection_filter_military"),
      filterCivilians: asString(pc.selection_filter_civilians, "pc_hotkeys.selection_filter_civilians"),
      controlGroupSave: asString(pc.control_group_save, "pc_hotkeys.control_group_save"),
      controlGroupSelect: asString(pc.control_group_select, "pc_hotkeys.control_group_select"),
      controlGroupJump: asString(pc.control_group_jump, "pc_hotkeys.control_group_jump"),
    },
    commandGrid: asStringArray(pc.command_grid, "pc_hotkeys.command_grid"),
    hudLayouts: {
      ipadTopBar: asString(ipad.top_bar, "hud_layouts.ipad_landscape.top_bar"),
      ipadBottomLeft: asString(ipad.bottom_left, "hud_layouts.ipad_landscape.bottom_left"),
      ipadBottomCenterLeft: asString(ipad.bottom_center_left, "hud_layouts.ipad_landscape.bottom_center_left"),
      ipadBottomRight: asString(ipad.bottom_right, "hud_layouts.ipad_landscape.bottom_right"),
      phoneTopBar: asString(phone.top_bar, "hud_layouts.phone_landscape.top_bar"),
      phoneBottomLeft,
      phoneBottomCenter: asString(phone.bottom_center, "hud_layouts.phone_landscape.bottom_center"),
      phoneBottomRight,
    },
    minimapButtons: parseBorderButtons(touch.minimap_border_buttons),
    phoneMinimapPx: parseMinimapPx(phoneBottomLeft),
    phoneUnobstructedPct: parseUnobstructedPct(phoneBottomRight),
  };
}

export function clampZoomTiles(tiles: number, config: ControlsConfig): number {
  if (tiles < config.zoomMinTiles) return config.zoomMinTiles;
  if (tiles > config.zoomMaxTiles) return config.zoomMaxTiles;
  return tiles;
}
