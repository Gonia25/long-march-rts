/**
 * Shared generated-map contracts for Wave 4 procedural scripts.
 * Capacities and dimensions always come from DataRegistry / maps.json.
 */

import type { GeneratedRiverValleyMap, GeneratedSite, GeneratedStart } from "../riverValley";

export type { GeneratedSite, GeneratedStart };

/** Same layout the economy session already consumes. */
export type GeneratedMap = GeneratedRiverValleyMap;

/** Version 1 is the original PR51 layout, retained for older saves/replays. */
export type MapLayoutVersion = 1 | 2;
/** Stage B enables corrected geography for new openings; both layouts stay readable. */
export const DEFAULT_MAP_LAYOUT_VERSION: MapLayoutVersion = 2;

export interface MapGenerateOptions {
  sizeId?: string;
  playerCount?: number;
  typeId?: string;
  mapLayoutVersion?: MapLayoutVersion;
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
