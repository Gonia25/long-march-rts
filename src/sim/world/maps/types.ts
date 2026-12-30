/**
 * Shared generated-map contracts for Wave 4 procedural scripts.
 * Capacities and dimensions always come from DataRegistry / maps.json.
 */

import type { GeneratedRiverValleyMap, GeneratedSite, GeneratedStart } from "../riverValley";

export type { GeneratedSite, GeneratedStart };

/** Same layout the economy session already consumes. */
export type GeneratedMap = GeneratedRiverValleyMap;

export interface MapGenerateOptions {
  sizeId?: string;
  playerCount?: number;
  typeId?: string;
}

export const MAP_SCRIPT_IDS = [
  "river_valley",
  "twin_continents",
  "highlands",
  "archipelago",
  "large_islands",
  "inland_sea",
  "great_plains",
  "deep_timberlands",
  "desert_oases",
  "tournament",
] as const;

export type MapScriptId = (typeof MAP_SCRIPT_IDS)[number];
