/**
 * Wave 4 public map surface: ten deterministic scripts plus Random.
 */

import type { DataRegistry } from "../../data/registry";
import { DeterministicRng } from "../../math/rng";
import { hashGeneratedMap } from "./common";
import {
  generateArchipelago,
  generateDeepTimberlands,
  generateDesertOases,
  generateGreatPlains,
  generateHighlands,
  generateInlandSea,
  generateLargeIslands,
  generateRiverValleyScript,
  generateTournament,
  generateTwinContinents,
} from "./scripts";
import { MAP_SCRIPT_IDS, type GeneratedMap, type MapGenerateOptions, type MapScriptId } from "./types";

export type { GeneratedMap, GeneratedSite, GeneratedStart, MapGenerateOptions, MapLayoutVersion, MapScriptId } from "./types";
export { MAP_SCRIPT_IDS } from "./types";
export { hashGeneratedMap } from "./common";
export {
  generateArchipelago,
  generateDeepTimberlands,
  generateDesertOases,
  generateGreatPlains,
  generateHighlands,
  generateInlandSea,
  generateLargeIslands,
  generateRiverValleyScript,
  generateTournament,
  generateTwinContinents,
};

const GENERATORS: Record<MapScriptId, (seed: number, registry: DataRegistry, options?: MapGenerateOptions) => GeneratedMap> = {
  river_valley: generateRiverValleyScript,
  twin_continents: generateTwinContinents,
  highlands: generateHighlands,
  archipelago: generateArchipelago,
  large_islands: generateLargeIslands,
  inland_sea: generateInlandSea,
  great_plains: generateGreatPlains,
  deep_timberlands: generateDeepTimberlands,
  desert_oases: generateDesertOases,
  tournament: generateTournament,
};

export function listMapScripts(registry: DataRegistry): string[] {
  return registry.maps.types.filter((t) => t.id !== "random").map((t) => t.id);
}

export function resolveRandomMapType(seed: number, registry: DataRegistry): MapScriptId {
  const scripts = listMapScripts(registry);
  const rng = new DeterministicRng(seed >>> 0);
  const picked = scripts[rng.nextInt(Math.max(1, scripts.length))];
  if (picked === undefined || !isMapScriptId(picked)) {
    throw new Error("maps.json has no playable scripts");
  }
  return picked;
}

export function isMapScriptId(id: string): id is MapScriptId {
  return (MAP_SCRIPT_IDS as readonly string[]).includes(id);
}

/** Generate any maps.json type, including Random. */
export function generateMap(
  seed: number,
  registry: DataRegistry,
  options: MapGenerateOptions = {},
): GeneratedMap {
  const requested = options.typeId ?? "river_valley";
  const typeId = requested === "random" ? resolveRandomMapType(seed, registry) : requested;
  if (!isMapScriptId(typeId)) {
    throw new Error(`No generator registered for map type '${typeId}'`);
  }
  const generated = GENERATORS[typeId](seed, registry, { ...options, typeId });
  return generated;
}

export function generateMapDigest(
  seed: number,
  registry: DataRegistry,
  options: MapGenerateOptions = {},
): string {
  return hashGeneratedMap(generateMap(seed, registry, options));
}
