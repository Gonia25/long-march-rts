/**
 * Combat, leash, stealth, and detector rules loaded from DataRegistry + GDD text.
 */

import type { DataRegistry } from "../data/registry";
import type { BuildingDef, MercenaryDef, UnitDef } from "../data/schema";
import { fxFromInt, fxFromJsonNumber, type Fixed } from "../math/fixed";
import {
  asRecord,
  parseDetectionTiles,
  parseFirstNumber,
  parseFootprint,
  readRecordNumber,
  requireFx,
  requireNumber,
} from "./parse";

export interface AttackMoveRules {
  aggroRadiusFx: Fixed;
  chaseLeashFx: Fixed;
  corridorMaxFx: Fixed;
}

export interface CrossAgeRules {
  leadBonusPerAgeFx: Fixed;
  leadBonusCapFx: Fixed;
  takenPenaltyPerAgeFx: Fixed;
  takenPenaltyCapFx: Fixed;
}

export interface HighGroundRules {
  uphillDamageFactorFx: Fixed;
  downhillRangeBonusFx: Fixed;
}

export interface RamChargeRules {
  firstHitBonusFx: Fixed;
  knockbackSecondsFx: Fixed;
}

export interface TwinStrikeRules {
  extraKills: number;
  radiusFx: Fixed;
}

export interface CombatPathingRules {
  ticksPerSecond: number;
  attackMove: AttackMoveRules;
  crossAge: CrossAgeRules;
  highGround: HighGroundRules;
  ramCharge: RamChargeRules;
  twinStrike: TwinStrikeRules;
  persistSearchFx: Fixed;
  keenWatchBonusFx: Fixed;
}

export interface ContentCombatStats {
  id: string;
  isMercenary: boolean;
  isBuilding: boolean;
  hp: number;
  attack: number;
  cooldownFx: Fixed;
  rangeFx: Fixed;
  minRangeFx: Fixed;
  speedFx: Fixed;
  visionFx: Fixed;
  armorClass: string;
  damageClass: string;
  age: number;
  stealthCapable: boolean;
  restealthOocFx: Fixed;
  backstabArcDeg: number;
  backstabMultiplierFx: Fixed;
  escapeBoostPct: number;
  escapeBoostFx: Fixed;
  detectionFx: Fixed;
  ramCharge: boolean;
  footprintW: number;
  footprintH: number;
  buildingAttack: number;
  buildingRangeFx: Fixed;
}

function unitDetectionFx(unit: UnitDef): Fixed {
  for (const line of unit.special_abilities) {
    const tiles = parseDetectionTiles(line);
    if (tiles !== undefined) return fxFromJsonNumber(tiles);
  }
  return 0;
}

function buildingDetectionFx(building: BuildingDef): Fixed {
  const tiles = parseDetectionTiles(building.function);
  return tiles === undefined ? 0 : fxFromJsonNumber(tiles);
}

function buildingAttackStats(building: BuildingDef): { attack: number; rangeFx: Fixed } {
  const attack = parseFirstNumber(building.function, /(\d+(?:\.\d+)?)\s*dmg/);
  const range = parseFirstNumber(building.function, /(\d+(?:\.\d+)?)t\s+range/);
  return {
    attack: attack ?? 0,
    rangeFx: range === undefined ? 0 : fxFromJsonNumber(range),
  };
}

function ramChargeFromUnit(unit: UnitDef): boolean {
  return unit.special_abilities.some((line) => /first-hit Ram Charge/i.test(line) || /Ram Charge/i.test(line));
}

export function statsFromUnit(unit: UnitDef): ContentCombatStats {
  const cloak = unit.armor_class === "stealth_bio" || unit.id === "stealth_bomber";
  const recloak = cloak ? parseFirstNumber(unit.special_abilities.join(" "), /(\d+(?:\.\d+)?)s OOC re-stealth/i) : undefined;
  return {
    id: unit.id,
    isMercenary: false,
    isBuilding: false,
    hp: unit.hp,
    attack: unit.attack,
    cooldownFx: unit.attackCooldownFx,
    rangeFx: unit.rangeTilesFx,
    minRangeFx: unit.minRangeTilesFx,
    speedFx: unit.speedTilesFx,
    visionFx: unit.visionTilesFx,
    armorClass: unit.armor_class,
    damageClass: unit.damage_class,
    age: unit.age,
    stealthCapable: cloak,
    restealthOocFx: recloak === undefined ? 0 : fxFromJsonNumber(recloak),
    backstabArcDeg: 0,
    backstabMultiplierFx: fxFromInt(1),
    escapeBoostPct: 0,
    escapeBoostFx: 0,
    detectionFx: unitDetectionFx(unit),
    ramCharge: ramChargeFromUnit(unit),
    footprintW: 1,
    footprintH: 1,
    buildingAttack: 0,
    buildingRangeFx: 0,
  };
}

export function statsFromMercenary(merc: MercenaryDef): ContentCombatStats {
  return {
    id: merc.id,
    isMercenary: true,
    isBuilding: false,
    hp: merc.hp,
    attack: merc.attack,
    cooldownFx: merc.attackCooldownFx,
    rangeFx: merc.rangeTilesFx,
    minRangeFx: merc.minRangeTilesFx,
    speedFx: merc.speedTilesFx,
    visionFx: merc.visionTilesFx,
    armorClass: merc.armor_class,
    damageClass: merc.damage_class,
    age: merc.unlock_age,
    stealthCapable: merc.restealth_ooc_seconds !== undefined || merc.armor_class === "stealth_bio",
    restealthOocFx: merc.restealthOocFx ?? 0,
    backstabArcDeg: merc.backstab_arc_deg ?? 0,
    backstabMultiplierFx: merc.backstabMultiplierFx ?? fxFromInt(1),
    escapeBoostPct: merc.passive_escape_boost_pct ?? 0,
    escapeBoostFx: merc.passiveEscapeBoostFx ?? 0,
    detectionFx: 0,
    ramCharge: false,
    footprintW: 1,
    footprintH: 1,
    buildingAttack: 0,
    buildingRangeFx: 0,
  };
}

export function statsFromBuilding(building: BuildingDef): ContentCombatStats {
  const footprint = parseFootprint(building.footprint);
  const guns = buildingAttackStats(building);
  return {
    id: building.id,
    isMercenary: false,
    isBuilding: true,
    hp: building.hp,
    attack: guns.attack,
    cooldownFx: fxFromInt(1),
    rangeFx: guns.rangeFx,
    minRangeFx: 0,
    speedFx: 0,
    visionFx: building.id === "home_base" ? fxFromInt(15)
      : Math.max(buildingDetectionFx(building), guns.rangeFx, building.age === 1 && building.category !== "wall" ? fxFromInt(7) : 0),
    armorClass: building.armor_class,
    damageClass: "ranged_arrow",
    age: building.age,
    stealthCapable: false,
    restealthOocFx: 0,
    backstabArcDeg: 0,
    backstabMultiplierFx: fxFromInt(1),
    escapeBoostPct: 0,
    escapeBoostFx: 0,
    detectionFx: buildingDetectionFx(building),
    ramCharge: false,
    footprintW: footprint.w,
    footprintH: footprint.h,
    buildingAttack: guns.attack,
    buildingRangeFx: guns.rangeFx,
  };
}

function stripMd(text: string): string {
  return text.replace(/\*/g, "");
}

function parseGddCrossAgeTaken(gdd: string): { perAge: number; cap: number } {
  const plain = stripMd(gdd);
  const perAge = parseFirstNumber(plain, /-(\d+(?:\.\d+)?)%\s+damage taken/);
  const cap = parseFirstNumber(plain, /damage taken\s+\(cap\s+-(\d+(?:\.\d+)?)%\)/);
  return {
    perAge: requireNumber(perAge, "GDD cross-age damage taken per age") / 100,
    cap: requireNumber(cap, "GDD cross-age damage taken cap") / 100,
  };
}

function parseGddHighGround(gdd: string, registry: DataRegistry): HighGroundRules {
  const plain = stripMd(gdd);
  const uphillPct = parseFirstNumber(plain, /Uphill ranged fire takes\s+-(\d+(?:\.\d+)?)%\s+damage/);
  const uphill = requireNumber(uphillPct, "GDD uphill ranged damage penalty") / 100;
  let rangeBonus: number | undefined = parseFirstNumber(plain, /uphill units gain\s+\+(\d+(?:\.\d+)?)\s+range/);
  if (rangeBonus === undefined) {
    for (const unit of registry.units) {
      for (const line of unit.special_abilities) {
        const parsed = parseFirstNumber(line, /high-ground\s+\+(\d+(?:\.\d+)?)\s+range/);
        if (parsed !== undefined) {
          rangeBonus = parsed;
          break;
        }
      }
      if (rangeBonus !== undefined) break;
    }
  }
  return {
    uphillDamageFactorFx: fxFromJsonNumber(1 - uphill),
    downhillRangeBonusFx: requireFx(rangeBonus, "high-ground range bonus"),
  };
}

function parseRamCharge(registry: DataRegistry): RamChargeRules {
  const ram = registry.unitsById.get("spiked_ram_cart");
  if (ram === undefined) throw new Error("units.json missing spiked_ram_cart");
  const text = ram.special_abilities.join(" ");
  const bonusPct = parseFirstNumber(text, /\+(\d+(?:\.\d+)?)%\s+first-hit/);
  const knockback = parseFirstNumber(text, /(\d+(?:\.\d+)?)s\s+knockback/);
  return {
    firstHitBonusFx: fxFromJsonNumber(requireNumber(bonusPct, "ram-cart first-hit percent") / 100),
    knockbackSecondsFx: requireFx(knockback, "ram-cart knockback seconds"),
  };
}

function parseTwinStrike(registry: DataRegistry): TwinStrikeRules {
  const merc = registry.mercenariesById.get("merc_veiled_blade");
  if (merc === undefined) throw new Error("mercenaries.json missing merc_veiled_blade");
  const text = merc.war_crucible_carryover ?? merc.stealth_mechanic;
  const radius = parseFirstNumber(text, /within\s+(\d+(?:\.\d+)?)t/);
  return {
    extraKills: 1,
    radiusFx: requireFx(radius, "Twin Strike radius"),
  };
}

function parsePersistSearch(registry: DataRegistry): Fixed {
  const persistent = asRecord(registry.controls.persistent_orders, "controls.persistent_orders");
  const note = persistent.no_wood_note;
  const missing = persistent.civilian_gather_target_missing;
  const text = `${typeof note === "string" ? note : ""} ${typeof missing === "string" ? missing : ""}`;
  const tiles = parseFirstNumber(text, /within\s+(\d+(?:\.\d+)?)\s+tiles/);
  return requireFx(tiles, "persistent order search radius");
}

function parseKeenWatchBonus(registry: DataRegistry): Fixed {
  const tech = registry.technologiesById.get("tech_crucible_keen_watch");
  if (tech === undefined) throw new Error("technologies.json missing tech_crucible_keen_watch");
  const tiles = parseFirstNumber(tech.effect, /\+(\d+(?:\.\d+)?)t detection/);
  return requireFx(tiles, "Keen Watch detection bonus");
}

function parseTicksPerSecond(buildPlanText: string): number {
  const plain = stripMd(buildPlanText);
  const hz = parseFirstNumber(plain, /fixed\s+(\d+)\s+Hz/) ?? parseFirstNumber(plain, /(\d+)\s+Hz/);
  return requireNumber(hz, "BUILD_PLAN simulation Hz");
}

export function loadCombatPathingRules(
  registry: DataRegistry,
  docs: { gameDesignDocument: string; buildPlan: string },
): CombatPathingRules {
  const attackMove = asRecord(registry.controls.attack_move, "controls.attack_move");
  const age0 = registry.ages[0];
  if (age0 === undefined) throw new Error("ages.json is empty");
  const taken = parseGddCrossAgeTaken(docs.gameDesignDocument);
  return {
    ticksPerSecond: parseTicksPerSecond(docs.buildPlan),
    attackMove: {
      aggroRadiusFx: fxFromJsonNumber(readRecordNumber(attackMove, "aggro_radius_tiles", "controls.attack_move")),
      chaseLeashFx: fxFromJsonNumber(readRecordNumber(attackMove, "chase_leash_tiles", "controls.attack_move")),
      corridorMaxFx: fxFromJsonNumber(
        readRecordNumber(attackMove, "corridor_max_deviation_tiles", "controls.attack_move"),
      ),
    },
    crossAge: {
      leadBonusPerAgeFx: age0.damageLeadBonusPerAgeFx,
      leadBonusCapFx: age0.damageLeadCapFx,
      takenPenaltyPerAgeFx: fxFromJsonNumber(taken.perAge),
      takenPenaltyCapFx: fxFromJsonNumber(taken.cap),
    },
    highGround: parseGddHighGround(docs.gameDesignDocument, registry),
    ramCharge: parseRamCharge(registry),
    twinStrike: parseTwinStrike(registry),
    persistSearchFx: parsePersistSearch(registry),
    keenWatchBonusFx: parseKeenWatchBonus(registry),
  };
}

// Definitions are immutable. Parse footprint, stealth and building text once per
// catalog entry rather than once per actor per system on every simulation step.
const statsByRegistry = new WeakMap<DataRegistry, Map<string, ContentCombatStats>>();

export function lookupStats(registry: DataRegistry, contentId: string): ContentCombatStats {
  let index = statsByRegistry.get(registry);
  if (!index) {
    index = new Map<string, ContentCombatStats>();
    statsByRegistry.set(registry, index);
  }
  let stats = index.get(contentId);
  if (!stats) {
    stats = resolveStats(registry, contentId);
    index.set(contentId, stats);
  }
  return stats;
}

function resolveStats(registry: DataRegistry, contentId: string): ContentCombatStats {
  const unit = registry.unitsById.get(contentId);
  if (unit !== undefined) {
    const stats = statsFromUnit(unit);
    // The line's later entries abbreviate the same "invisible until firing"
    // trait. Inherit its out-of-combat clock through the upgrade chain.
    if (unit.upgrade_line === "stealth_sniper" && !stats.restealthOocFx && unit.upgrades_from) {
      stats.restealthOocFx = lookupStats(registry, unit.upgrades_from).restealthOocFx;
    }
    return stats;
  }
  const merc = registry.mercenariesById.get(contentId);
  if (merc !== undefined) return statsFromMercenary(merc);
  const building = registry.buildingsById.get(contentId);
  if (building !== undefined) return statsFromBuilding(building);
  throw new Error(`Unknown content id '${contentId}'`);
}
