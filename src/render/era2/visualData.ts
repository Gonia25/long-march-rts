/**
 * Era II visual constants loaded from DataRegistry / `/data/*.json`.
 * Gameplay radii, morale caps, detection ranges, and stealth opacity are
 * parsed from the source-of-truth JSON fields — never hardcoded here.
 */

import type { DataRegistry } from "../../sim/data/registry";
import type { BuildingDef, MercenaryDef, TechnologyDef, UnitDef } from "../../sim/data/schema";

export const ERA2_INDEX = 2;

export interface Era2VisualData {
  eraIndex: number;
  ageIds: readonly number[];
  moraleMax: number;
  moraleAuraRadiusTiles: number;
  watchtowerDetectionTiles: number;
  bastionDetectionTiles: number;
  scoutDetectionTiles: number;
  keenWatchBonusTiles: number;
  stealthAlpha: number;
  clinicHealRadiusTiles: number;
  academyWardRadiusTiles: number;
  units: readonly UnitDef[];
  mercenaries: readonly MercenaryDef[];
  buildings: readonly BuildingDef[];
  heroes: readonly UnitDef[];
}

function requireMatch(text: string, pattern: RegExp, label: string): RegExpExecArray {
  const match = pattern.exec(text);
  if (match === null) {
    throw new Error(`Era II visual data: could not parse ${label} from "${text}"`);
  }
  return match;
}

function requireNumber(text: string, pattern: RegExp, label: string): number {
  const match = requireMatch(text, pattern, label);
  const raw = match[1];
  if (raw === undefined) throw new Error(`Era II visual data: missing capture for ${label}`);
  const value = Number(raw);
  if (!Number.isFinite(value)) throw new Error(`Era II visual data: non-numeric ${label}`);
  return value;
}

function buildingById(registry: DataRegistry, id: string): BuildingDef {
  const building = registry.buildingsById.get(id);
  if (building === undefined) throw new Error(`Era II visual data: missing building '${id}'`);
  return building;
}

function unitById(registry: DataRegistry, id: string): UnitDef {
  const unit = registry.unitsById.get(id);
  if (unit === undefined) throw new Error(`Era II visual data: missing unit '${id}'`);
  return unit;
}

function mercById(registry: DataRegistry, id: string): MercenaryDef {
  const merc = registry.mercenariesById.get(id);
  if (merc === undefined) throw new Error(`Era II visual data: missing mercenary '${id}'`);
  return merc;
}

function techById(registry: DataRegistry, id: string): TechnologyDef {
  const tech = registry.technologiesById.get(id);
  if (tech === undefined) throw new Error(`Era II visual data: missing technology '${id}'`);
  return tech;
}

export function era2AgeIds(registry: DataRegistry): number[] {
  return registry.ages.filter((age) => age.era_index === ERA2_INDEX).map((age) => age.id);
}

export function loadEra2VisualData(registry: DataRegistry): Era2VisualData {
  const ageIds = era2AgeIds(registry);
  if (ageIds.length === 0) throw new Error("Era II visual data: ages.json has no era_index 2 ages");
  const ageSet = new Set(ageIds);
  const minAge = Math.min(...ageIds);
  const maxAge = Math.max(...ageIds);

  const dwelling = buildingById(registry, "dwelling");
  const home = buildingById(registry, "home_base");
  const watchtower = buildingById(registry, "watchtower");
  const bastion = buildingById(registry, "citadel_fort");
  const clinic = buildingById(registry, "field_clinic");
  const scout = unitById(registry, "scout_hound");
  const veiled = mercById(registry, "merc_veiled_blade");
  const keen = techById(registry, "tech_crucible_keen_watch");
  const ward = techById(registry, "tech_academy_calamity_ward");

  const moraleMax = requireNumber(dwelling.function, /max\s+(\d+)/i, "morale max");
  const moraleAuraRadiusTiles = requireNumber(
    `${dwelling.function} ${home.function}`,
    /(\d+(?:\.\d+)?)-tile Morale aura/i,
    "morale aura radius",
  );
  const watchtowerDetectionTiles = requireNumber(
    watchtower.function,
    /(\d+(?:\.\d+)?)-tile Stealth Detection/i,
    "watchtower detection",
  );
  const bastionDetectionTiles = requireNumber(
    bastion.function,
    /(\d+(?:\.\d+)?)t detection aura/i,
    "bastion detection",
  );
  const scoutAbility = scout.special_abilities.join(" ");
  const scoutDetectionTiles = requireNumber(scoutAbility, /(\d+(?:\.\d+)?)t stealth detector/i, "scout detection");
  const keenWatchBonusTiles = requireNumber(keen.effect, /\+(\d+(?:\.\d+)?)t detection/i, "keen watch bonus");
  const stealthPct = requireNumber(veiled.stealth_mechanic, /(\d+(?:\.\d+)?)%\s+translucent/i, "stealth opacity");
  const clinicHealRadiusTiles = requireNumber(clinic.function, /within\s+(\d+(?:\.\d+)?)\s+tiles/i, "clinic heal radius");
  const academyWardRadiusTiles = requireNumber(ward.effect, /(\d+(?:\.\d+)?)-tile/i, "academy ward radius");

  const units = registry.units.filter((unit) => ageSet.has(unit.age));
  const heroes = units.filter((unit) => unit.upgrade_line === "hero_warrior");
  const mercenaries = registry.mercenaries.filter(
    (merc) => merc.unlock_age <= maxAge && merc.obsolete_age > minAge && merc.unlock_age >= minAge,
  );
  const buildings = registry.buildings.filter((building) => ageSet.has(building.age));

  return {
    eraIndex: ERA2_INDEX,
    ageIds,
    moraleMax,
    moraleAuraRadiusTiles,
    watchtowerDetectionTiles,
    bastionDetectionTiles,
    scoutDetectionTiles,
    keenWatchBonusTiles,
    stealthAlpha: stealthPct / 100,
    clinicHealRadiusTiles,
    academyWardRadiusTiles,
    units,
    mercenaries,
    buildings,
    heroes,
  };
}

export function detectionRadiusTiles(
  data: Era2VisualData,
  kind: "watchtower" | "bastion" | "scout",
  keenWatch: boolean,
): number {
  const base =
    kind === "watchtower"
      ? data.watchtowerDetectionTiles
      : kind === "bastion"
        ? data.bastionDetectionTiles
        : data.scoutDetectionTiles;
  return keenWatch ? base + data.keenWatchBonusTiles : base;
}

export function heroAuraRadiusTiles(hero: UnitDef): number {
  return hero.vision_tiles;
}
