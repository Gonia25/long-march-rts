/**
 * Read-only helpers over DataRegistry. Gameplay numbers are never declared here.
 */

import type { DataRegistry } from "../data/registry";
import type { BuildingDef, ResourceCost, ResourceTypeDef, UnitDef } from "../data/schema";
import { fxFromInt, fxFromJsonNumber, type Fixed } from "../math/fixed";
import { RESOURCE_CHANNEL_COUNT } from "../worldState";

export const RESOURCE_IDS = ["food", "water", "wood", "stone", "gold", "copper"] as const;
export type ResourceChannelId = (typeof RESOURCE_IDS)[number];

export function resourceIndexOf(registry: DataRegistry, resourceId: string): number {
  const index = registry.resources.types.findIndex((t) => t.id === resourceId);
  if (index < 0 || index >= RESOURCE_CHANNEL_COUNT) {
    throw new Error(`Unknown resource id '${resourceId}'`);
  }
  return index;
}

export function resourceTypeAt(registry: DataRegistry, resourceIndex: number): ResourceTypeDef {
  const def = registry.resources.types[resourceIndex];
  if (def === undefined) {
    throw new Error(`Missing resource type at index ${resourceIndex}`);
  }
  return def;
}

// The queue bit fields and combat research checks share catalogue order.
// Index an immutable registry once, instead of rescanning each definition
// on every hit and for every queued item on every simulation tick.
interface CatalogIndices {
  soldiers: ReadonlyMap<string, number>;
  technologies: ReadonlyMap<string, number>;
}
const cachedIndices = new WeakMap<DataRegistry, CatalogIndices>();

export function catalogIndices(registry: DataRegistry): CatalogIndices {
  let result = cachedIndices.get(registry);
  if (!result) {
    const roster = [...registry.units, ...registry.mercenaries];
    result = {
      soldiers: new Map(roster.map((unit, i) => [unit.id, i])),
      technologies: new Map(registry.technologies.map((tech, i) => [tech.id, i])),
    };
    cachedIndices.set(registry, result);
  }
  return result;
}

export function buildingTypeIndex(registry: DataRegistry, buildingId: string): number {
  const index = registry.buildings.findIndex((b) => b.id === buildingId);
  if (index < 0) throw new Error(`Unknown building '${buildingId}'`);
  return index;
}

export function unitTypeIndex(registry: DataRegistry, unitId: string): number {
  const index = registry.units.findIndex((u) => u.id === unitId);
  if (index < 0) throw new Error(`Unknown unit '${unitId}'`);
  return index;
}

export function buildingDefAt(registry: DataRegistry, typeIndex: number): BuildingDef {
  const def = registry.buildings[typeIndex];
  if (def === undefined) throw new Error(`Missing building type ${typeIndex}`);
  return def;
}

export function unitDefAt(registry: DataRegistry, typeIndex: number): UnitDef {
  const def = registry.units[typeIndex];
  if (def === undefined) throw new Error(`Missing unit type ${typeIndex}`);
  return def;
}

export function parseFootprint(footprint: string): { w: number; h: number } {
  const match = /^(\d+)x(\d+)$/.exec(footprint);
  if (match === null || match[1] === undefined || match[2] === undefined) {
    throw new Error(`Invalid footprint '${footprint}'`);
  }
  return { w: Number(match[1]), h: Number(match[2]) };
}

export function costAmount(cost: ResourceCost, resourceId: string): number {
  switch (resourceId) {
    case "food":
      return cost.food;
    case "water":
      return cost.water;
    case "wood":
      return cost.wood;
    case "stone":
      return cost.stone;
    case "gold":
      return cost.gold;
    case "copper":
      return cost.copper;
    default:
      return 0;
  }
}

/** Extract every unsigned integer appearing in a data string, in order. */
export function intsInText(text: string): number[] {
  const out: number[] = [];
  const re = /\d+/g;
  let match = re.exec(text);
  while (match !== null) {
    out.push(Number(match[0]));
    match = re.exec(text);
  }
  return out;
}

/** Extract the first decimal or integer in a data string as Fixed 16.16. */
export function firstNumberFx(text: string): Fixed {
  const match = /-?\d+(?:\.\d+)?/.exec(text);
  if (match === null) {
    throw new Error(`No number found in data text: ${text}`);
  }
  return fxFromJsonNumber(Number(match[0]));
}

export function firstInt(text: string): number {
  const values = intsInText(text);
  const value = values[0];
  if (value === undefined) {
    throw new Error(`No integer found in data text: ${text}`);
  }
  return value;
}

function nestedNumber(root: Record<string, unknown>, path: readonly string[]): number {
  let current: unknown = root;
  for (const key of path) {
    if (typeof current !== "object" || current === null) {
      throw new Error(`controls path '${path.join(".")}' missing`);
    }
    current = (current as Record<string, unknown>)[key];
  }
  if (typeof current !== "number" || !Number.isFinite(current)) {
    throw new Error(`controls path '${path.join(".")}' is not a number`);
  }
  return current;
}

function nestedString(root: Record<string, unknown>, path: readonly string[]): string {
  let current: unknown = root;
  for (const key of path) {
    if (typeof current !== "object" || current === null) {
      throw new Error(`controls path '${path.join(".")}' missing`);
    }
    current = (current as Record<string, unknown>)[key];
  }
  if (typeof current !== "string") {
    throw new Error(`controls path '${path.join(".")}' is not a string`);
  }
  return current;
}

export function autoContinueRadiusFx(registry: DataRegistry): Fixed {
  const tiles = nestedNumber(registry.controls, [
    "touch_controls",
    "building_placement",
    "auto_continue_building",
    "search_radius_tiles",
  ]);
  return fxFromJsonNumber(tiles);
}

export function persistentGatherRadiusFx(registry: DataRegistry): Fixed {
  const text = nestedString(registry.controls, ["persistent_orders", "civilian_gather_target_missing"]);
  return firstNumberFx(text);
}

export function foragePatchRange(registry: DataRegistry): { min: number; max: number } {
  const food = registry.resources.types.find((t) => t.id === "food");
  if (food === undefined) throw new Error("food resource missing");
  const match = /(\d+)\s*-\s*(\d+)/.exec(food.depletable);
  if (match === null || match[1] === undefined || match[2] === undefined) {
    throw new Error("food.depletable must declare a forage capacity range");
  }
  return { min: Number(match[1]), max: Number(match[2]) };
}

export function farmWorkersPerPlot(registry: DataRegistry): number {
  const farm = registry.buildingsById.get("farm_plot");
  if (farm === undefined) throw new Error("farm_plot missing");
  const match = /worked by (\d+)/.exec(farm.function);
  if (match === null || match[1] === undefined) {
    throw new Error("farm_plot.function must declare workers per plot");
  }
  return Number(match[1]);
}

export function farmsPerGranary(registry: DataRegistry): number {
  const silo = registry.buildingsById.get("granary_silo");
  if (silo === undefined) throw new Error("granary_silo missing");
  const values = intsInText(silo.function);
  const cap = values[0];
  if (cap === undefined) throw new Error("granary_silo.function must declare farm cap");
  return cap;
}

export function wellCivilianCap(registry: DataRegistry, steamPumpsResearched: boolean): number {
  const well = registry.buildingsById.get("water_well");
  if (well === undefined) throw new Error("water_well missing");
  const values = intsInText(well.function);
  const base = values[0];
  const pumped = values[1];
  if (base === undefined) throw new Error("water_well.function must declare civilian cap");
  if (steamPumpsResearched && pumped !== undefined) return pumped;
  return base;
}

export function homeBasePopulateCap(registry: DataRegistry): number {
  const tier = registry.resources.dropoff_tiers.find((t) => t.structure.startsWith("Grand Home Base"));
  if (tier !== undefined) return tier.populated_civilians;
  const home = registry.buildingsById.get("home_base");
  if (home === undefined) throw new Error("home_base missing");
  return firstInt(home.function);
}

export function homeBaseBonusPctPerCivilian(registry: DataRegistry): number {
  const home = registry.buildingsById.get("home_base");
  if (home === undefined) throw new Error("home_base missing");
  const match = /\+(\d+)% drop-off per Civilian/.exec(home.function);
  if (match === null || match[1] === undefined) {
    throw new Error("home_base.function must declare per-civilian drop-off percent");
  }
  return Number(match[1]);
}

export function parsePercentBonusFx(effect: string): Fixed {
  const match = /\+(\d+)%/.exec(effect);
  if (match === null || match[1] === undefined) return 0;
  return fxFromJsonNumber(Number(match[1]) / 100);
}

export function startingCivilianCount(registry: DataRegistry): number {
  const standard = registry.modes.lobby_settings.starting_units;
  const text = Array.isArray(standard)
    ? String(standard[0] ?? "")
    : typeof standard === "string"
      ? standard
      : "";
  if (text.length === 0) {
    throw new Error("lobby starting_units missing");
  }
  return firstInt(text);
}

export function tileCenter(tile: number): Fixed {
  return fxFromInt(tile);
}
