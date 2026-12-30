/**
 * Parse structured gameplay values out of `/data/*.json` text fields.
 * Numeric results always originate in the loaded registry, never in literals
 * that duplicate unit/building stats.
 */

import type { BuildingDef, TechnologyDef, UnitDef } from "../data/schema";
import { fxFromJsonNumber, type Fixed } from "../math/fixed";
import type { AIDifficulty } from "./types";

const DETECTOR_RADIUS_RE =
  /(\d+(?:\.\d+)?)\s*(?:t|tile|tiles|-tile)\s+(?:stealth\s+)?detect(?:ion|or)/i;
const KEEN_WATCH_BONUS_RE = /\+(\d+(?:\.\d+)?)t detection radius/i;
const FARM_CAP_RE = /up to\s+(\d+)\s+infinite Farm Plots/i;
const FOOTPRINT_RE = /^(\d+)x(\d+)$/;
const DIFFICULTY_RE = /^(Easy|Normal|Hard|Brutal)\s+\((\d+(?:\.\d+)?)x/i;
const POPULATE_RE = /Populate(?: up to)?\s+(\d+)\s+Civilians/i;

export function parseFootprint(footprint: string): { w: number; h: number } {
  const match = FOOTPRINT_RE.exec(footprint);
  if (match === null || match[1] === undefined || match[2] === undefined) {
    throw new Error(`Invalid footprint '${footprint}'`);
  }
  return { w: Number.parseInt(match[1], 10), h: Number.parseInt(match[2], 10) };
}

export function parseDetectorRadiusTiles(text: string): number | undefined {
  const match = DETECTOR_RADIUS_RE.exec(text);
  if (match === null || match[1] === undefined) return undefined;
  return Number.parseFloat(match[1]);
}

export function unitDetectorRadiusFx(unit: UnitDef): Fixed | undefined {
  for (const ability of unit.special_abilities) {
    const tiles = parseDetectorRadiusTiles(ability);
    if (tiles !== undefined) return fxFromJsonNumber(tiles);
  }
  if (unit.role.toLowerCase().includes("detector")) {
    const tiles = parseDetectorRadiusTiles(unit.role);
    if (tiles !== undefined) return fxFromJsonNumber(tiles);
  }
  return undefined;
}

export function buildingDetectorRadiusFx(building: BuildingDef): Fixed | undefined {
  const tiles = parseDetectorRadiusTiles(building.function);
  return tiles === undefined ? undefined : fxFromJsonNumber(tiles);
}

export function keenWatchBonusTilesFx(tech: TechnologyDef | undefined): Fixed {
  if (tech === undefined) return 0;
  const match = KEEN_WATCH_BONUS_RE.exec(tech.effect);
  if (match === null || match[1] === undefined) return 0;
  return fxFromJsonNumber(Number.parseFloat(match[1]));
}

export function parseFarmPlotCap(silo: BuildingDef): number {
  const match = FARM_CAP_RE.exec(silo.function);
  if (match === null || match[1] === undefined) {
    throw new Error("granary_silo.function is missing the Farm Plot cap");
  }
  return Number.parseInt(match[1], 10);
}

export function parsePopulateCap(building: BuildingDef): number {
  const match = POPULATE_RE.exec(building.function);
  if (match === null || match[1] === undefined) return 0;
  return Number.parseInt(match[1], 10);
}

export function parseDifficultyTable(
  labels: readonly string[],
): Record<AIDifficulty, Fixed> {
  const table: Partial<Record<AIDifficulty, Fixed>> = {};
  for (const label of labels) {
    const match = DIFFICULTY_RE.exec(label);
    if (match === null || match[1] === undefined || match[2] === undefined) continue;
    const id = match[1].toLowerCase() as AIDifficulty;
    table[id] = fxFromJsonNumber(Number.parseFloat(match[2]));
  }
  if (
    table.easy === undefined ||
    table.normal === undefined ||
    table.hard === undefined ||
    table.brutal === undefined
  ) {
    throw new Error("modes.json ai_difficulties is missing a required difficulty");
  }
  return table as Record<AIDifficulty, Fixed>;
}

export function difficultyFromUnknown(value: unknown): AIDifficulty {
  if (value === "easy" || value === "normal" || value === "hard" || value === "brutal") {
    return value;
  }
  if (typeof value === "number") {
    if (value <= 0) return "easy";
    if (value === 1) return "normal";
    if (value === 2) return "hard";
    return "brutal";
  }
  if (typeof value === "string") {
    const lower = value.toLowerCase();
    if (lower.startsWith("easy")) return "easy";
    if (lower.startsWith("hard")) return "hard";
    if (lower.startsWith("brutal")) return "brutal";
  }
  return "normal";
}
