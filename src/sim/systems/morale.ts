/**
 * Dwellings Morale aura, incoming-damage reduction, Field Clinic healing,
 * and shared Antiquity runtime tables.
 *
 * Every radius, cap, and percent is parsed from `/data/*.json`.
 * Integration hooks in combat / fog / pathing / production / step.ts call
 * into this module; gameplay numbers never live in those hooks.
 */

import { registerEraColumns } from "../world/eraColumns";
import { friendlySupportMask } from "../world/friendlySupport";
import type { DataRegistry } from "../data/registry";
import { value } from "../data/advances";
import { hearthCiv } from "../data/hearthBonuses";
import {
  fxAdd,
  fxDistSq,
  fxDiv,
  fxFromInt,
  fxFromJsonNumber,
  fxMul,
  fxSub,
  type Fixed,
} from "../math/fixed";
import { fxRoundToInt, secondsFxToTicks } from "../pathing/fxUtil";
import { getCombatPathing, tryGetCombatPathing, type CombatPathingSession } from "../pathing/session";
import type { SimWorld } from "../worldState";
import { catalogIndices } from "../world/dataAccess";
import { SIM_TICK_HZ } from "../world/clock";

export interface MoraleRules {
  moralePerDwelling: number;
  damageReductionPerMoraleFx: Fixed;
  moraleMax: number;
  maxDamageReductionFx: Fixed;
  auraRadiusFx: Fixed;
  clinicHealPerSecondFx: Fixed;
  clinicRadiusFx: Fixed;
  clinicHealBonusFx: Fixed;
  wonderGlobalMorale: number;
  chaplainMorale: number;
}

export interface AntiquityRuntime {
  registry: DataRegistry;
  rules: MoraleRules;
  morale: Uint8Array;
  healFracFx: Int32Array;
  poisonStacks: Uint8Array;
  poisonRemainDmg: Int32Array;
  poisonTicksLeft: Int32Array;
  poisonTickPeriod: Int32Array;
  stealthGraceTicks: Int32Array;
  convertTarget: Int32Array;
  convertTicks: Int32Array;
  calamityEnergy: Int32Array;
  calamityCooldown: Int32Array;
  blightTicks: Int32Array;
  burnTicks: Int32Array;
  slowTicks: Int32Array;
  commanderReady: Int32Array;
  frontalHits: Uint8Array;
  pressureTicks: Uint8Array;
  suppressionTicks: Uint8Array;
  focusTicks: Uint8Array;
  focusOwner: Uint8Array;
  breachTicks: Uint8Array;
  inspired: Uint8Array;
  detonatorCd: Int32Array;
  plantTicks: Int32Array;
  plantTarget: Int32Array;
  plantIsBuilding: Uint8Array;
  fuseTicks: Int32Array;
  fuseTarget: Int32Array;
  fuseIsBuilding: Uint8Array;
  fuseDamage: Int32Array;
  heroHitCount: Uint8Array;
  heroFirstStrike: Uint8Array;
  heroShieldHp: Int32Array;
  armorCrackTicks: Int32Array;
  civBonusIds: string[][];
  researched: Array<Set<string>>;
  hpBonusApplied: Uint8Array;
  lastHp: Int32Array;
  lastAlive: Uint8Array;
  economyAttached: boolean;
  lastMercTick: number;
}

const runtimes = new WeakMap<SimWorld, AntiquityRuntime>();

function requireMatch(text: string, pattern: RegExp, label: string): RegExpExecArray {
  const match = pattern.exec(text);
  if (match === null) throw new Error(`Antiquity data: could not parse ${label} from "${text}"`);
  return match;
}

function requireCapturedNumber(text: string, pattern: RegExp, label: string): number {
  const match = requireMatch(text, pattern, label);
  const raw = match[1];
  if (raw === undefined) throw new Error(`Antiquity data: missing capture for ${label}`);
  const value = Number(raw);
  if (!Number.isFinite(value)) throw new Error(`Antiquity data: non-numeric ${label}`);
  return value;
}

export function parseMoraleRules(registry: DataRegistry): MoraleRules {
  const dwelling = registry.buildingsById.get("dwelling");
  if (dwelling === undefined) throw new Error("buildings.json missing dwelling");
  const clinic = registry.buildingsById.get("field_clinic");
  if (clinic === undefined) throw new Error("buildings.json missing field_clinic");
  const wonder = registry.buildingsById.get("wonder_iron_spire");
  const chaplain = registry.unitsById.get("field_chaplain");
  const triage = registry.technologiesById.get("tech_a5_util");
  const moralePerDwelling = requireCapturedNumber(dwelling.function, /grants \+(\d+) Morale/i, "morale per dwelling");
  const reductionPct = requireCapturedNumber(dwelling.function, /-(\d+(?:\.\d+)?)% dmg taken/i, "morale damage reduction");
  const moraleMax = requireCapturedNumber(dwelling.function, /max\s+(\d+)/i, "morale max");
  const maxReductionPct = requireCapturedNumber(dwelling.function, /max\s+\d+\s*=\s*-(\d+(?:\.\d+)?)%/i, "morale max reduction");
  const aura = requireCapturedNumber(dwelling.function, /(\d+(?:\.\d+)?)-tile Morale aura/i, "morale aura radius");
  const clinicHeal = requireCapturedNumber(clinic.function, /\+(\d+(?:\.\d+)?)\s*HP\/s/i, "clinic heal");
  const clinicRadius = requireCapturedNumber(clinic.function, /within\s+(\d+(?:\.\d+)?)\s+tiles/i, "clinic radius");
  const clinicBonusPct =
    triage === undefined ? 0 : requireCapturedNumber(triage.effect, /\+(\d+(?:\.\d+)?)%/i, "clinic triage bonus");
  const wonderMorale =
    wonder === undefined ? 0 : requireCapturedNumber(wonder.function, /\+(\d+)\s+global Morale/i, "wonder morale");
  return {
    moralePerDwelling,
    damageReductionPerMoraleFx: fxFromJsonNumber(reductionPct / 100),
    moraleMax,
    maxDamageReductionFx: fxFromJsonNumber(maxReductionPct / 100),
    auraRadiusFx: fxFromJsonNumber(aura),
    clinicHealPerSecondFx: fxFromJsonNumber(clinicHeal),
    clinicRadiusFx: fxFromJsonNumber(clinicRadius),
    clinicHealBonusFx: fxFromJsonNumber(clinicBonusPct / 100),
    wonderGlobalMorale: wonderMorale,
    chaplainMorale: chaplain ? requireCapturedNumber(chaplain.special_abilities.join(" "), /\+(\d+) Morale/i, "chaplain aura") : 0,
  };
}

function createRuntime(world: SimWorld, registry: DataRegistry): AntiquityRuntime {
  const cap = world.entities.capacity;
  return {
    registry,
    rules: parseMoraleRules(registry),
    morale: new Uint8Array(cap),
    healFracFx: world.match.healFracFx,
    poisonStacks: new Uint8Array(cap),
    poisonRemainDmg: new Int32Array(cap),
    poisonTicksLeft: new Int32Array(cap),
    poisonTickPeriod: new Int32Array(cap),
    stealthGraceTicks: new Int32Array(cap),
    convertTarget: new Int32Array(cap).fill(-1),
    convertTicks: new Int32Array(cap),
    calamityEnergy: new Int32Array(cap),
    calamityCooldown: new Int32Array(cap),
    blightTicks: new Int32Array(cap),
    burnTicks: new Int32Array(cap),
    slowTicks: new Int32Array(cap),
    commanderReady: new Int32Array(cap),
    frontalHits: new Uint8Array(cap),
    pressureTicks: new Uint8Array(cap),
    suppressionTicks: new Uint8Array(cap),
    focusTicks: new Uint8Array(cap),
    focusOwner: new Uint8Array(cap),
    breachTicks: new Uint8Array(cap),
    inspired: new Uint8Array(cap),
    detonatorCd: new Int32Array(cap),
    plantTicks: new Int32Array(cap),
    plantTarget: new Int32Array(cap).fill(-1),
    plantIsBuilding: new Uint8Array(cap),
    fuseTicks: new Int32Array(cap),
    fuseTarget: new Int32Array(cap).fill(-1),
    fuseIsBuilding: new Uint8Array(cap),
    fuseDamage: new Int32Array(cap),
    heroHitCount: world.match.heroHitCount,
    heroFirstStrike: world.match.heroFirstStrike,
    heroShieldHp: world.match.heroShieldHp,
    armorCrackTicks: world.match.armorCrackTicks,
    civBonusIds: Array.from({ length: 8 }, () => []),
    researched: Array.from({ length: 8 }, () => new Set<string>()),
    hpBonusApplied: world.match.hpBonusApplied,
    lastHp: new Int32Array(cap),
    lastAlive: new Uint8Array(cap),
    economyAttached: false,
    lastMercTick: -1,
  };
}

export function attachAntiquity(world: SimWorld, registry: DataRegistry): AntiquityRuntime {
  const existing = runtimes.get(world);
  if (existing !== undefined) return existing;
  const runtime = createRuntime(world, registry);
  runtimes.set(world, runtime);
  registerEraColumns(world, "units", [
    "morale", "lastAlive", "poisonStacks", "poisonRemainDmg", "poisonTicksLeft", "poisonTickPeriod",
    "stealthGraceTicks", "convertTarget", "convertTicks", "calamityEnergy", "calamityCooldown",
    "commanderReady", "frontalHits", "pressureTicks", "suppressionTicks", "focusTicks", "focusOwner", "breachTicks", "inspired",
    "blightTicks", "burnTicks", "slowTicks", "detonatorCd", "plantTicks", "plantTarget",
    "plantIsBuilding", "fuseTicks", "fuseTarget", "fuseIsBuilding", "fuseDamage",
  ], runtime);
  (world as SimWorld & { antiquityRuntime?: AntiquityRuntime }).antiquityRuntime = runtime;
  return runtime;
}

export function tryGetAntiquity(world: SimWorld): AntiquityRuntime | undefined {
  return (world as SimWorld & { antiquityRuntime?: AntiquityRuntime }).antiquityRuntime ?? runtimes.get(world);
}

export function getAntiquity(world: SimWorld): AntiquityRuntime {
  const existing = tryGetAntiquity(world);
  if (existing !== undefined) return existing;
  const combat = tryGetCombatPathing(world);
  if (combat === undefined) {
    throw new Error("Antiquity runtime requires DataRegistry via attachAntiquity or attachCombatPathing");
  }
  return attachAntiquity(world, combat.registry);
}

export function markEconomyAttached(world: SimWorld, researched: Set<string>[]): void {
  const runtime = getAntiquity(world);
  runtime.economyAttached = true;
  // Share the authoritative research sets. An additive mirror retained
  // upgrades earned *after* a quicksave when rewinding the same runtime.
  runtime.researched = researched;
}

export function playerHasTech(world: SimWorld, playerId: number, techId: string): boolean {
  const runtime = getAntiquity(world);
  if (runtime.researched[playerId]?.has(techId) === true) return true;
  const techIndex = catalogIndices(runtime.registry).technologies.get(techId) ?? -1;
  if (techIndex < 0 || techIndex >= 64) return false;
  const bitIndex = playerId * 64 + techIndex;
  const byte = world.match.researchedBits[bitIndex >> 3] ?? 0;
  return (byte & (1 << (bitIndex & 7))) !== 0;
}

export function grantTech(world: SimWorld, playerId: number, techId: string): void {
  const runtime = getAntiquity(world);
  runtime.researched[playerId]?.add(techId);
  const techIndex = catalogIndices(runtime.registry).technologies.get(techId) ?? -1;
  if (techIndex < 0 || techIndex >= 64) return;
  const bitIndex = playerId * 64 + techIndex;
  const byte = bitIndex >> 3;
  world.match.researchedBits[byte] = (world.match.researchedBits[byte] ?? 0) | (1 << (bitIndex & 7));
}

export function setPlayerCivBonuses(world: SimWorld, playerId: number, bonusIds: readonly string[]): void {
  getAntiquity(world).civBonusIds[playerId] = [...bonusIds];
}

function buildingReady(world: SimWorld, slot: number): boolean {
  if (world.buildings.alive[slot] !== 1) return false;
  const runtime = tryGetAntiquity(world);
  if (runtime?.economyAttached === true) return (world.match.buildingComplete[slot] ?? 0) === 1;
  return true;
}

function buildingId(world: SimWorld, session: CombatPathingSession, slot: number): string {
  const cached = session.buildingContentId[slot];
  if (cached !== undefined && cached.length > 0) return cached;
  return session.registry.buildings[world.buildings.typeIndex[slot] ?? 0]?.id ?? "";
}

function entityId(session: CombatPathingSession, slot: number): string {
  const cached = session.entityContentId[slot];
  if (cached !== undefined && cached.length > 0) return cached;
  const stats = session.statsForSlot(slot);
  return stats?.id ?? "";
}

export function buildingCenterFx(
  session: CombatPathingSession,
  slot: number,
): { x: Fixed; y: Fixed } {
  const stats = session.buildingStats(slot);
  const w = stats?.footprintW ?? 1;
  const h = stats?.footprintH ?? 1;
  return {
    x: fxAdd(fxFromInt(session.world.buildings.tileX[slot] ?? 0), fxFromInt(w) >> 1),
    y: fxAdd(fxFromInt(session.world.buildings.tileY[slot] ?? 0), fxFromInt(h) >> 1),
  };
}

function withinRadius(ax: Fixed, ay: Fixed, bx: Fixed, by: Fixed, radiusFx: Fixed): boolean {
  const dx = ax - bx, dy = ay - by;
  // Position differences on 256-tile maps fit comfortably in 25 bits.
  if (Math.abs(dx) <= 0x1ffffff && Math.abs(dy) <= 0x1ffffff) return dx * dx + dy * dy <= radiusFx * radiusFx;
  return fxDistSq(ax, ay, bx, by) <= BigInt(radiusFx) * BigInt(radiusFx);
}

function dwellingMoraleForHome(
  world: SimWorld,
  session: CombatPathingSession,
  homeSlot: number,
  owner: number,
  rules: MoraleRules,
): number {
  const home = buildingCenterFx(session, homeSlot);
  let dwellings = 0;
  const b = world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if (!buildingReady(world, slot)) continue;
    if ((b.owner[slot] ?? 0) !== owner) continue;
    if (buildingId(world, session, slot) !== "dwelling") continue;
    const center = buildingCenterFx(session, slot);
    if (withinRadius(home.x, home.y, center.x, center.y, rules.auraRadiusFx)) {
      dwellings += rules.moralePerDwelling;
    }
  }
  return dwellings > rules.moraleMax ? rules.moraleMax : dwellings;
}

/** Morale pips for a live unit, capped by dwelling data. */
export function moraleForUnit(world: SimWorld, slot: number): number {
  const runtime = getAntiquity(world);
  return runtime.morale[slot] ?? 0;
}

export function moraleDamageFactorFx(world: SimWorld, defenderSlot: number): Fixed {
  const runtime = getAntiquity(world);
  const morale = runtime.morale[defenderSlot] ?? 0;
  if (morale <= 0) return fxFromInt(1);
  let reduction = fxMul(runtime.rules.damageReductionPerMoraleFx, fxFromInt(morale));
  if (reduction > runtime.rules.maxDamageReductionFx) reduction = runtime.rules.maxDamageReductionFx;
  return fxSub(fxFromInt(1), reduction);
}

export function applyMoraleToDamage(world: SimWorld, defenderSlot: number, damage: number): number {
  if (damage <= 0) return 0;
  const reduced = fxRoundToInt(fxMul(fxFromInt(damage), moraleDamageFactorFx(world, defenderSlot)));
  return reduced < 0 ? 0 : reduced;
}

function isBiologicalArmor(armorClass: string): boolean {
  return armorClass === "light_bio" || armorClass === "heavy_bio" || armorClass === "stealth_bio" || armorClass === "cavalry";
}

function applyClinicHealing(world: SimWorld, session: CombatPathingSession, runtime: AntiquityRuntime): void {
  const b = world.buildings;
  const e = world.entities;
  const healPerTick = fxDiv(runtime.rules.clinicHealPerSecondFx, fxFromInt(SIM_TICK_HZ));
  let supportMasks:number[]|undefined;
  for (let clinic = 0; clinic < b.count; clinic++) {
    if (!buildingReady(world, clinic)) continue;
    if (buildingId(world, session, clinic) !== "field_clinic") continue;
    const owner = b.owner[clinic] ?? 0;
    const masks=supportMasks??(supportMasks=[]);
    const friendly=masks[owner]??(masks[owner]=friendlySupportMask(world,owner));
    let rate = healPerTick;
    if (playerHasTech(world, owner, "tech_a5_util")) {
      rate = fxAdd(rate, fxMul(rate, runtime.rules.clinicHealBonusFx));
    }
    const repair=playerHasTech(world,owner,"tech_a14_util") ?
      fxDiv(fxFromInt(value(runtime.registry,"tech_a14_util")),fxFromInt(SIM_TICK_HZ)):0;
    const center = buildingCenterFx(session, clinic);
    for (let slot = 0; slot < e.count; slot++) {
      if (e.alive[slot] !== 1) continue;
      if (!(friendly&(1<<e.owner[slot]!))) continue;
      const stats = session.statsForSlot(slot);
      if (!stats)continue;
      const recovery=isBiologicalArmor(stats.armorClass)?rate:repair;
      if(!recovery)continue;
      if (!withinRadius(center.x, center.y, e.posX[slot] ?? 0, e.posY[slot] ?? 0, runtime.rules.clinicRadiusFx)) {
        continue;
      }
      runtime.healFracFx[slot] = fxAdd(runtime.healFracFx[slot] ?? 0, recovery);
      const whole = fxRoundToInt(runtime.healFracFx[slot] ?? 0);
      if (whole <= 0) continue;
      runtime.healFracFx[slot] = fxSub(runtime.healFracFx[slot] ?? 0, fxFromInt(whole));
      const max = e.hpMax[slot] ?? 0;
      const next = (e.hp[slot] ?? 0) + whole;
      e.hp[slot] = next > max ? max : next;
    }
  }
}

function applyTemperedAndCivHp(world: SimWorld, session: CombatPathingSession, runtime: AntiquityRuntime): void {
  const e = world.entities;
  const plate = runtime.registry.technologiesById.get("tech_crucible_tempered_plate");
  const platePct =
    plate === undefined ? 0 : requireCapturedNumber(plate.effect, /\+(\d+(?:\.\d+)?)% HP/i, "tempered plate hp");
  for (let slot = 0; slot < e.count; slot++) {
    if (e.alive[slot] !== 1) continue;
    if ((runtime.hpBonusApplied[slot] ?? 0) === 1) continue;
    const stats = session.statsForSlot(slot);
    if (stats === undefined) continue;
    const owner = e.owner[slot] ?? 0;
    let pct = 0;
    const unit = runtime.registry.unitsById.get(stats.id);
    const isHero = unit?.upgrade_line === "hero_warrior";
    if (!isHero && stats.attack > 0 && playerHasTech(world, owner, "tech_crucible_tempered_plate")) {
      pct += platePct;
    }
    // Hearth recruits already have their class-specific HP on spawn.
    // Reapplying a civilization through an editor or scenario must not
    // stack it again or classify a slinger as a second infantry unit.
    const bonuses = hearthCiv(world, owner) < 0 ? runtime.civBonusIds[owner] ?? [] : [];
    for (const bonusId of bonuses) {
      const bonus = runtime.registry.civBonusPool.bonuses.find((entry) => entry.id === bonusId);
      if (bonus === undefined) continue;
      if (bonus.effect.stat === "hp" && unit !== undefined) {
        if (bonus.effect.class === "infantry" && isInfantry(unit.upgrade_line)) pct += bonus.effect.pct;
        if (bonus.effect.class === "cavalry_armor" && (unit.armor_class === "cavalry" || unit.armor_class === "heavy_armor" || unit.armor_class === "light_machine")) {
          pct += bonus.effect.pct;
        }
        if (bonus.effect.class === "hero" && isHero) pct += bonus.effect.pct;
      }
      if (bonus.effect.stat === "hp_time" && isHero) pct += bonus.effect.pct;
      if (bonus.effect.stat === "hp_speed" && unit?.armor_class === "naval_hull") pct += bonus.effect.pct;
    }
    if (unit?.id === "hover_dreadnought") runtime.heroShieldHp[slot] = dreadnoughtShield(runtime.registry);
    runtime.hpBonusApplied[slot] = 1;
    if (pct === 0) continue;
    const boosted = fxRoundToInt(fxMul(fxFromInt(e.hpMax[slot] ?? 0), fxAdd(fxFromInt(1), fxFromJsonNumber(pct / 100))));
    const delta = boosted - (e.hpMax[slot] ?? 0);
    e.hpMax[slot] = boosted;
    e.hp[slot] = (e.hp[slot] ?? 0) + delta;
  }
}

export function dreadnoughtShield(registry: DataRegistry): number {
  const unit = registry.unitsById.get("hover_dreadnought");
  return requireCapturedNumber(unit?.special_abilities.join(" ") ?? "", /(\d+)-HP shield/i, "Dreadnought shield");
}

function isInfantry(upgradeLine: string): boolean {
  return (
    upgradeLine === "shock_infantry" ||
    upgradeLine === "archer_gun_line" ||
    upgradeLine === "pierce_anti_armor_inf" ||
    upgradeLine === "anti_infantry_suppression" ||
    upgradeLine === "anti_air_infantry" ||
    upgradeLine === "stealth_sniper"
  );
}

/** Recompute morale pips, apply clinic healing, and stamp HP bonuses from data. */
export function stepMorale(world: SimWorld): void {
  const session = getCombatPathing(world);
  const runtime = attachAntiquity(world, session.registry);
  const e = world.entities;
  const b = world.buildings;
  // Dwellings and wonders do not change between soldiers in one tick.
  // Compute each aura once. Overlapping home circles still take the best.
  const wonders = new Set<number>();
  const homes: { owner: number; x: Fixed; y: Fixed; morale: number }[] = [];
  for (let i = 0; i < b.count; i++) {
    if (!buildingReady(world, i)) continue;
    const owner = b.owner[i]!, id = buildingId(world, session, i);
    if (id === "wonder_iron_spire") wonders.add(owner);
    if (id === "home_base") {
      const morale = dwellingMoraleForHome(world, session, i, owner, runtime.rules);
      if (morale) homes.push({ ...buildingCenterFx(session, i), owner, morale });
    }
  }
  // Like Home Base morale, overlapping Chaplain auras do not stack.
  let chaplains: number[] | undefined;
  if (world.players.age.some(age => age >= 7)) {
    for (let id = 0; id < e.count; id++) {
      if (e.alive[id] && runtime.registry.units[e.typeIndex[id]!]?.id === "field_chaplain") (chaplains ??= []).push(id);
    }
  }
  for (let slot = 0; slot < e.count; slot++) {
    runtime.morale[slot] = 0;
    runtime.lastHp[slot] = e.hp[slot] ?? 0;
    runtime.lastAlive[slot] = e.alive[slot] ?? 0;
    if (e.alive[slot] !== 1) continue;
    const owner = e.owner[slot] ?? 0;
    let best = 0;
    for (const home of homes) {
      if (home.owner !== owner || home.morale <= best) continue;
      if (withinRadius(home.x, home.y, e.posX[slot]!, e.posY[slot]!, runtime.rules.auraRadiusFx)) best = home.morale;
    }
    if (wonders.has(owner)) best += runtime.rules.wonderGlobalMorale;
    if (chaplains && best < runtime.rules.moraleMax) for (const id of chaplains) {
      if (e.owner[id] !== owner) continue;
      const reach = runtime.registry.units[e.typeIndex[id]!]!.rangeTilesFx;
      if ((e.posX[id]! - e.posX[slot]!) ** 2 + (e.posY[id]! - e.posY[slot]!) ** 2 > reach * reach) continue;
      best += runtime.rules.chaplainMorale;
      break;
    }
    runtime.morale[slot] = best > runtime.rules.moraleMax ? runtime.rules.moraleMax : best;
  }
  applyClinicHealing(world, session, runtime);
  applyTemperedAndCivHp(world, session, runtime);
}

export function antiquityTicks(secondsFx: Fixed): number {
  return secondsFxToTicks(secondsFx, SIM_TICK_HZ);
}

export { entityId, buildingId, buildingReady, isBiologicalArmor, isInfantry, withinRadius };
