/**
 * Era III–IV catalog fields pulled from DataRegistry. Numeric gameplay
 * values are parsed from `/data/*.json` (including building `function`
 * strings) so this folder never invents power, silo, or age numbers.
 */

import type { DataRegistry } from "../../sim/data/registry";
import { isArchitectureSetId, parseFootprint } from "../renderConfig";
import type { ArchitectureSetId } from "../types";
import type { Era34Domain, Era34PowerGridDef, Era34SiloDef } from "./types";

export const ERA3_INDEX = 3;
export const ERA4_INDEX = 4;

/** Prompt nicknames mapped onto canonical `/data/units.json` ids. */
export const ERA34_PROMPT_ALIASES: Readonly<Record<string, string>> = {
  musketeer: "line_musketeer",
  musketeers: "line_musketeer",
  cannon: "field_cannon",
  cannons: "field_cannon",
  ironclad: "ironclad",
  ironclads: "ironclad",
  tank: "main_battle_tank",
  tanks: "main_battle_tank",
  airfield: "airfield",
  airfields: "airfield",
  jet: "supersonic_jet",
  jets: "supersonic_jet",
  helicopter: "attack_heli",
  helicopters: "attack_heli",
  radar: "radar_array",
  power_plant: "power_plant",
  strategic_silo: "strategic_silo",
  shadow_duelist: "hero_a8",
  trench_stalker: "hero_a10",
};

export function eraIndexForAge(registry: DataRegistry, age: number): number {
  const def = registry.agesById.get(age);
  if (def === undefined) throw new Error(`Unknown age ${age}`);
  return def.era_index;
}

export function isEra34Age(registry: DataRegistry, age: number): boolean {
  const era = eraIndexForAge(registry, age);
  return era === ERA3_INDEX || era === ERA4_INDEX;
}

export function era34AgeBounds(registry: DataRegistry): { ageMin: number; ageMax: number } {
  const ages = registry.ages.filter((age) => age.era_index === ERA3_INDEX || age.era_index === ERA4_INDEX);
  const first = ages[0];
  const last = ages[ages.length - 1];
  if (first === undefined || last === undefined) {
    throw new Error("ages.json is missing Era III–IV rows");
  }
  return { ageMin: first.id, ageMax: last.id };
}

export function domainForArmor(armorClass: string): Era34Domain {
  if (armorClass === "air_unit") return "air";
  if (armorClass === "naval_hull") return "naval";
  return "ground";
}

export function isStealthArmor(armorClass: string): boolean {
  return armorClass === "stealth_bio";
}

function requireMatch(text: string, pattern: RegExp, label: string): number {
  const match = pattern.exec(text);
  const raw = match?.[1];
  if (raw === undefined) {
    throw new Error(`Could not parse ${label} from data text: ${text}`);
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    throw new Error(`Non-numeric ${label} in data text: ${text}`);
  }
  return value;
}

export function powerGridFromRegistry(registry: DataRegistry): Era34PowerGridDef {
  const plant = registry.buildingsById.get("power_plant");
  if (plant === undefined) throw new Error("buildings.json missing power_plant");
  const radar = registry.buildingsById.get("radar_array");
  if (radar === undefined) throw new Error("buildings.json missing radar_array");
  const silo = registry.buildingsById.get("strategic_silo");
  if (silo === undefined) throw new Error("buildings.json missing strategic_silo");
  return {
    unlockAge: plant.age,
    plantId: plant.id,
    plantOutput: requireMatch(plant.function, /\+(\d+)\s+Grid Power/i, "power plant output"),
    fusionOutput: requireMatch(plant.function, /Fusion\s*\(\+(\d+)\)/i, "fusion output"),
    antimatterOutput: requireMatch(plant.function, /Antimatter\s*\(\+(\d+)\)/i, "antimatter output"),
    radarPower: requireMatch(radar.function, /Requires\s+(\d+)\s+Power/i, "radar power"),
    siloPower: requireMatch(silo.function, /Requires\s+(\d+)\s+Power/i, "silo power"),
  };
}

export function siloFromRegistry(registry: DataRegistry): Era34SiloDef {
  const silo = registry.buildingsById.get("strategic_silo");
  if (silo === undefined) throw new Error("buildings.json missing strategic_silo");
  return {
    buildingId: silo.id,
    unlockAge: silo.age,
    cooldownS: requireMatch(silo.function, /(\d+)s\s+CD/i, "silo cooldown"),
    warningS: requireMatch(silo.function, /(\d+)s\s+visible warning/i, "silo warning"),
    powerRequired: requireMatch(silo.function, /Requires\s+(\d+)\s+Power/i, "silo power"),
  };
}

export function buildingFootprint(registry: DataRegistry, buildingId: string): { w: number; h: number } {
  const building = registry.buildingsById.get(buildingId);
  if (building === undefined) throw new Error(`Unknown building ${buildingId}`);
  return parseFootprint(building.footprint);
}

export function architectureSetsFromRegistry(registry: DataRegistry): ArchitectureSetId[] {
  const sets = new Set<ArchitectureSetId>();
  for (const civ of registry.civilizations) {
    if (!isArchitectureSetId(civ.architecture_set)) {
      throw new Error(`Unknown architecture set: ${civ.architecture_set}`);
    }
    sets.add(civ.architecture_set);
  }
  return [...sets];
}

export function defaultPopulation(registry: DataRegistry): number {
  return registry.modes.population_per_player_default;
}

export function tinyMapSize(registry: DataRegistry): { width: number; height: number } {
  const tiny = registry.maps.sizes.find((size) => size.id === "tiny") ?? registry.maps.sizes[0];
  if (tiny === undefined) throw new Error("maps.json missing sizes");
  return { width: tiny.width_tiles, height: tiny.height_tiles };
}
