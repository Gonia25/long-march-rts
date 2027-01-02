import { recordTreatment,recordConversion } from "../world/visibleTreatments";
/**
 * Age 1–6 Warrior Heroes, Hearth Sanctuary priests, Calamity Seers,
 * 15 civilizations, and the 100-point Custom Civ Builder.
 *
 * Data source: units.json, buildings.json, technologies.json,
 * civilizations.json, civ_bonus_pool.json. Strategist / morale-hero
 * lines are absent from /data and are not invented here.
 */

import { killUnit } from "./casualties";
import { commandSpeed, heroRadius, stepCommanders } from "./commanders";
export { applyHeroShield } from "./commanders";
import type { CivBonusDef, CivilizationDef, UnitDef } from "../data/schema";
import { hearthCiv, hearthPct } from "../data/hearthBonuses";
import { arePlayersHostile, calamitiesEnabled } from "../serialization/matchRules";
import { friendlySupportMask } from "../world/friendlySupport";
import {
  fxAbs,
  fxAdd,
  fxAtan2,
  fxDistSq,
  fxDiv,
  fxFromInt,
  fxFromJsonNumber,
  fxMul,
  fxSub,
  FX_PI,
  type Fixed,
} from "../math/fixed";
import { fxRoundToInt } from "../pathing/fxUtil";
import {
  getCombatPathing,
  ORDER_ATTACK, ORDER_NONE, STANCE_AGGRESSIVE, TARGET_NONE, TARGET_BUILDING,
  type CombatPathingSession,
} from "../pathing/session";
import { EntityFlag, type SimWorld } from "../worldState";
import { embarked } from "../world/navalOrders";
import { concealedFrom } from "../world/visibility";
import { SIM_TICK_HZ } from "../world/clock";
import {
  antiquityTicks,
  attachAntiquity,
  buildingCenterFx,
  buildingId,
  buildingReady,
  dreadnoughtShield,
  entityId,
  getAntiquity,
  isBiologicalArmor,
  playerHasTech,
  setPlayerCivBonuses,
  withinRadius,
} from "./morale";

export interface CustomCivScore {
  ok: boolean;
  points: number;
  budget: number;
  reason?: string;
}

export interface HeroPassiveDef {
  heroId: string;
  text: string;
}

function wrapAngle(delta: Fixed): Fixed {
  let d = delta | 0;
  const twoPi = FX_PI * 2;
  while (d > FX_PI) d -= twoPi;
  while (d < -FX_PI) d += twoPi;
  return d;
}

function requireCapturedNumber(text: string, pattern: RegExp, label: string): number {
  const match = pattern.exec(text);
  if (match === null || match[1] === undefined) {
    throw new Error(`Hero/support data: could not parse ${label} from "${text}"`);
  }
  const value = Number(match[1]);
  if (!Number.isFinite(value)) throw new Error(`Hero/support data: non-numeric ${label}`);
  return value;
}

function optionalCapturedNumber(text: string, pattern: RegExp): number | undefined {
  const match = pattern.exec(text);
  if (match === null || match[1] === undefined) return undefined;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : undefined;
}

export function warriorHeroesForAge(world: SimWorld, maxAge: number): UnitDef[] {
  const registry = getAntiquity(world).registry;
  return registry.units.filter((unit) => unit.upgrade_line === "hero_warrior" && unit.age <= maxAge);
}

export function strategistHeroesInData(world: SimWorld): UnitDef[] {
  const registry = getAntiquity(world).registry;
  return registry.units.filter(
    (unit) => /strategist/i.test(unit.upgrade_line) || /strategist/i.test(unit.role),
  );
}

function escalatingExtra(registryCount: number, poolRule: string): number {
  if (registryCount <= 1) return 0;
  if (registryCount === 2) {
    return requireCapturedNumber(poolRule, /2nd costs base_pts \+ (\d+)/i, "civ 2nd extra");
  }
  if (registryCount === 3) {
    return requireCapturedNumber(poolRule, /3rd costs base_pts \+ (\d+)/i, "civ 3rd extra");
  }
  return requireCapturedNumber(poolRule, /4th\+ costs base_pts \+ (\d+)/i, "civ 4th extra");
}

/** Score a Custom Civ bonus list with the escalating category costs from civ_bonus_pool.json. */
export function scoreCustomCiv(world: SimWorld, bonusIds: readonly string[]): CustomCivScore {
  const registry = getAntiquity(world).registry;
  const budget = registry.civBonusPool.total_civ_points;
  const categoryCount = new Map<string, number>();
  let points = 0;
  const seen = new Set<string>();
  for (const bonusId of bonusIds) {
    if (seen.has(bonusId)) return { ok: false, points, budget, reason: "duplicate bonus" };
    seen.add(bonusId);
    const bonus = registry.civBonusPool.bonuses.find((entry) => entry.id === bonusId);
    if (bonus === undefined) return { ok: false, points, budget, reason: `unknown bonus ${bonusId}` };
    const next = (categoryCount.get(bonus.category) ?? 0) + 1;
    categoryCount.set(bonus.category, next);
    points += bonus.cost_pts + escalatingExtra(next, registry.civBonusPool.escalating_cost_rule);
  }
  if (points > budget) return { ok: false, points, budget, reason: "over budget" };
  return { ok: true, points, budget };
}

export function applyCivilization(world: SimWorld, playerId: number, civId: string): CivilizationDef {
  const registry = getAntiquity(world).registry;
  const civ = registry.civilizationsById.get(civId);
  if (civ === undefined) throw new Error(`Unknown civilization '${civId}'`);
  if (civ.points_spent !== registry.civBonusPool.total_civ_points) {
    throw new Error(`Civilization ${civId} points_spent must equal total_civ_points`);
  }
  for (const bonusId of civ.bonuses) {
    if (!registry.civBonusPool.bonuses.some((bonus) => bonus.id === bonusId)) {
      throw new Error(`Civilization ${civId} references unknown bonus ${bonusId}`);
    }
  }
  world.players.civIndex[playerId] = registry.civilizations.findIndex((entry) => entry.id === civId);
  setPlayerCivBonuses(world, playerId, civ.bonuses);
  return civ;
}

export function applyCustomCiv(world: SimWorld, playerId: number, bonusIds: readonly string[]): CustomCivScore {
  const scored = scoreCustomCiv(world, bonusIds);
  if (!scored.ok) return scored;
  setPlayerCivBonuses(world, playerId, bonusIds);
  return scored;
}

export function civBonusPct(world: SimWorld, playerId: number, stat: string, unitClass?: string): number {
  const runtime = getAntiquity(world);
  const civ = hearthCiv(world, playerId);
  if (civ >= 0) return hearthPct(runtime.registry, civ, stat, unitClass);
  let pct = 0;
  for (const bonusId of runtime.civBonusIds[playerId] ?? []) {
    const bonus: CivBonusDef | undefined = runtime.registry.civBonusPool.bonuses.find((entry) => entry.id === bonusId);
    if (bonus === undefined) continue;
    if (bonus.effect.stat !== stat) continue;
    if (unitClass !== undefined && bonus.effect.class !== undefined && bonus.effect.class !== unitClass) continue;
    pct += bonus.effect.pct;
  }
  return pct;
}

function heroAbility(unit: UnitDef | undefined): string {
  return unit?.special_abilities.join(" ") ?? "";
}

function unitClassOf(unit: UnitDef | undefined): string | undefined {
  if (unit === undefined) return undefined;
  if (unit.upgrade_line === "hero_warrior") return "hero";
  if (
    unit.upgrade_line === "shock_infantry" ||
    unit.upgrade_line === "archer_gun_line" ||
    unit.upgrade_line === "pierce_anti_armor_inf"
  ) {
    return unit.upgrade_line === "archer_gun_line" ? "ranged" : "infantry";
  }
  if (unit.upgrade_line === "cavalry_to_ap_tank" || unit.upgrade_line === "ranged_cav_to_skimmer") return "cavalry_armor";
  if (unit.upgrade_line === "siege_ram_assault" || unit.upgrade_line === "ranged_artillery") return "siege";
  return undefined;
}

/** Attack multiplier from Warrior Hero passives, Tempered Plate, and civ bonuses. */
export function antiquityAttackFactorFx(world: SimWorld, attacker: number, target: number, targetIsBuilding: boolean): Fixed {
  const session = getCombatPathing(world);
  const runtime = getAntiquity(world);
  const stats = session.statsForSlot(attacker);
  if (stats === undefined) return fxFromInt(1);
  const owner = world.entities.owner[attacker] ?? 0;
  let factor = fxFromInt(1);
  const unit = runtime.registry.unitsById.get(stats.id);
  const isHero = unit?.upgrade_line === "hero_warrior";
  if (!isHero && stats.attack > 0 && playerHasTech(world, owner, "tech_crucible_tempered_plate")) {
    const plate = runtime.registry.technologiesById.get("tech_crucible_tempered_plate");
    const pct = plate === undefined ? 0 : requireCapturedNumber(plate.effect, /\+(\d+(?:\.\d+)?)% Attack/i, "tempered plate atk");
    factor = fxMul(factor, fxAdd(fxFromInt(1), fxFromJsonNumber(pct / 100)));
  }
  const cls = unitClassOf(unit);
  const atkPct = cls ? civBonusPct(world, owner, "attack", cls) : 0;
  if (atkPct !== 0) factor = fxMul(factor, fxAdd(fxFromInt(1), fxFromJsonNumber(atkPct / 100)));

  if (unit === undefined || !isHero) return factor;
  const text = heroAbility(unit);
    if (unit.id === "hero_a2") {
    const targetStats = targetIsBuilding ? undefined : session.statsForSlot(target);
    const closing =
      targetStats !== undefined &&
      (targetStats.id === "rock_slinger" ||
        targetStats.id === "shortbowman" ||
        targetStats.id === "composite_bow" ||
        targetStats.damageClass === "ranged_arrow");
    if (closing && (runtime.heroFirstStrike[attacker] ?? 0) === 0 && /deals double damage/i.test(text)) {
      factor = fxMul(factor, fxFromInt(2));
    }
  }
  if (unit.id === "hero_a3") {
    const pct = requireCapturedNumber(text, /\+(\d+(?:\.\d+)?)%\s+bonus damage/i, "hero a3 bonus");
    const targetStats = targetIsBuilding ? session.buildingStats(target) : session.statsForSlot(target);
    const id = targetStats?.id ?? "";
    if (
      targetIsBuilding ||
      id.includes("cart") ||
      id.includes("ram") ||
      targetStats?.damageClass === "siege" ||
      targetStats?.armorClass === "light_machine"
    ) {
      factor = fxMul(factor, fxAdd(fxFromInt(1), fxFromJsonNumber(pct / 100)));
    }
  }
  if (unit.id === "hero_a6") {
    const mult = requireCapturedNumber(text, /(\d+(?:\.\d+)?)x damage/i, "hero a6 multiplier");
    const id = targetIsBuilding
      ? (session.buildingStats(target)?.id ?? "")
      : (session.statsForSlot(target)?.id ?? "");
    if (id === "wall_gate" || id.includes("ram") || id === "trebuchet" || id.includes("trebuchet")) {
      factor = fxMul(factor, fxFromInt(mult));
    }
  }
  return factor;
}

export function antiquityIncomingFactorFx(
  world: SimWorld,
  defender: number,
  attacker: number,
): Fixed {
  const session = getCombatPathing(world);
  const runtime = getAntiquity(world);
  let factor = fxFromInt(1);
  const defStats = session.statsForSlot(defender);
  const atkStats = session.statsForSlot(attacker);
  const defUnit = defStats === undefined ? undefined : runtime.registry.unitsById.get(defStats.id);
  if (defUnit?.id === "hero_a5") {
    const moved = (session.movedThisTick[defender] ?? 0) === 1;
    if (moved && atkStats?.damageClass === "ranged_arrow") {
      const pct = requireCapturedNumber(heroAbility(defUnit), /reduces incoming arrow fire by (\d+(?:\.\d+)?)%/i, "hero a5 arrows");
      factor = fxMul(factor, fxFromJsonNumber(1 - pct / 100));
    }
  }
  if ((runtime.armorCrackTicks[defender] ?? 0) > 0) {
    const hero = runtime.registry.unitsById.get("hero_a1");
    const pct = hero === undefined ? 0 : requireCapturedNumber(heroAbility(hero), /-(\d+(?:\.\d+)?)% effective HP/i, "hero a1 crack");
    // A defender with 75% effective HP takes 4/3 normal damage.
    factor = fxDiv(factor, fxFromJsonNumber(1 - pct / 100));
  }
  const shield = runtime.heroShieldHp[defender] ?? 0;
  if (shield > 0) {
    // Shield absorbs later in applyHeroShield; keep factor at 1 here.
  }
  return factor;
}

/** Returns true when the blow should knock back light infantry. */
export function noteHeroStrike(world: SimWorld, attacker: number, target: number, killed: boolean): boolean {
  const session = getCombatPathing(world);
  const runtime = getAntiquity(world);
  const stats = session.statsForSlot(attacker);
  const unit = stats === undefined ? undefined : runtime.registry.unitsById.get(stats.id);
  if (unit?.upgrade_line !== "hero_warrior") return false;
  runtime.heroHitCount[attacker] = ((runtime.heroHitCount[attacker] ?? 0) + 1) & 0xff;
  runtime.heroFirstStrike[attacker] = 1;
  const text = heroAbility(unit);
  if (unit.id === "hero_a1") {
    const every = requireCapturedNumber(text, /every\s+(\d+)(?:rd|th|nd|st)/i, "hero a1 cadence");
    if (((runtime.heroHitCount[attacker] ?? 0) % every) === 0) {
      const seconds = requireCapturedNumber(text, /for\s+(\d+(?:\.\d+)?)s/i, "hero a1 duration");
      runtime.heroHitCount[attacker] = 0;
      if (killed) return false;
      runtime.armorCrackTicks[target] = antiquityTicks(fxFromJsonNumber(seconds));
      return session.statsForSlot(target)?.armorClass === "light_bio";
    }
  }
  if (unit.id === "hero_a4") {
    cleaveHeroA4(world, session, attacker, target, text);
  }
  if (unit.id === "hero_a6" && killed) {
    const shield = requireCapturedNumber(text, /(\d+)-HP plate shield/i, "hero a6 shield");
    runtime.heroShieldHp[attacker] = shield;
  }
  return false;
}

function cleaveHeroA4(
  world: SimWorld,
  session: CombatPathingSession,
  attacker: number,
  primary: number,
  text: string,
): void {
  const maxTargets = requireCapturedNumber(text, /up to\s+(\d+)\s+frontline/i, "hero a4 targets");
  const arcDeg = requireCapturedNumber(text, /(\d+(?:\.\d+)?)-deg arc/i, "hero a4 arc");
  const e = world.entities;
  const owner = e.owner[attacker] ?? 0;
  const facing = e.facing[attacker] ?? 0;
  const halfArc = fxDiv(fxMul(fxFromInt(arcDeg), FX_PI), fxFromInt(180 * 2));
  const range = session.statsForSlot(attacker)?.rangeFx ?? 0;
  let hit = 1;
  for (let slot = 0; slot < e.count && hit < maxTargets; slot++) {
    if (slot === primary || e.alive[slot] !== 1) continue;
    if ((e.owner[slot] ?? 0) === owner) continue;
    const dSq = fxDistSq(e.posX[attacker] ?? 0, e.posY[attacker] ?? 0, e.posX[slot] ?? 0, e.posY[slot] ?? 0);
    if (dSq > BigInt(range) * BigInt(range)) continue;
    const toTarget = fxAtan2(fxSub(e.posY[slot] ?? 0, e.posY[attacker] ?? 0), fxSub(e.posX[slot] ?? 0, e.posX[attacker] ?? 0));
    if (fxAbs(wrapAngle(fxSub(toTarget, facing))) > halfArc) continue;
    const stats = session.statsForSlot(attacker);
    const dmg = stats?.attack ?? 0;
    e.hp[slot] = (e.hp[slot] ?? 0) - dmg;
    hit += 1;
    if ((e.hp[slot] ?? 0) <= 0) killUnit(session, slot);
  }
}

function priestHealPerSecond(unit: UnitDef): number {
  const text = unit.special_abilities.join(" ");
  return (
    optionalCapturedNumber(text, /\+(\d+(?:\.\d+)?)\s*HP\/s/i) ??
    optionalCapturedNumber(text, /heals \+(\d+(?:\.\d+)?)\s*HP\/s/i) ??
    0
  );
}

function convertChannelSeconds(unit: UnitDef): number {
  const text = unit.special_abilities.join(" ");
  return optionalCapturedNumber(text, /\((\d+(?:\.\d+)?)s channel/i) ?? optionalCapturedNumber(text, /(\d+(?:\.\d+)?)s channel/i) ?? 0;
}

function convertMinAge(unit: UnitDef): number {
  const text = unit.special_abilities.join(" ");
  return optionalCapturedNumber(text, /Age\s+(\d+)\+/i) ?? 1;
}

function acceptsConversion(unit: UnitDef, session: CombatPathingSession, target: number): boolean {
  const stats = session.statsForSlot(target);
  if (!stats) return false;
  switch (unit.id) {
    case "field_chaplain": return isBiologicalArmor(stats.armorClass);
    case "psi_splicer": return stats.armorClass === "heavy_armor" || stats.armorClass === "light_machine";
    case "singularity_harmonizer":
      return stats.id === "synth_construct" || stats.id === "hero_a15" || stats.id.includes("dreadnought");
    default: return true;
  }
}

function standDown(world: SimWorld, id: number): void {
  const { entities: e, match: m } = world;
  e.orderType[id] = ORDER_NONE;
  e.orderTarget[id] = -1;
  e.orderX[id] = e.posX[id]!;
  e.orderY[id] = e.posY[id]!;
  e.stance[id] = STANCE_AGGRESSIVE;
  e.stateFlags[id] = e.stateFlags[id]! | EntityFlag.Idle;
  m.formationCell[id] = -1;
  m.targetKind[id] = TARGET_NONE;
  m.persistHold[id] = 0;
}

/** Change allegiance at the end of a complete channel. Do not grant the
 * caster everyone aboard an occupied ship, strand them or reveal cargo.
 * This is a transfer, so there is no kill, free population or HP reset. */
function convert(session: CombatPathingSession, target: number, owner: number): void {
  const { world, registry } = session;
  const { entities: e, match: m, players, resourceSites: sites } = world;
  const type = e.typeIndex[target]!;
  const troop = registry.units[type] ?? registry.mercenaries[type - registry.units.length];
  if (!troop || players.pop[owner]! + troop.pop > players.popCap[owner]!) return;
  if (troop.upgrade_line === "naval_transport") {
    for (let i = 0; i < e.count; i++) if (embarked(e, i) && e.orderTarget[i] === target) return;
  }
  const prior = e.owner[target]!, site = m.assignedSite[target]!;
  if (site >= 0) sites.gatherers[site] = Math.max(0, sites.gatherers[site]! - 1);
  m.assignedSite[target] = m.buildTarget[target] = m.dropoffSlot[target] = -1;
  standDown(world, target);
  players.pop[prior] = Math.max(0, players.pop[prior]! - troop.pop);
  players.pop[owner] = players.pop[owner]! + troop.pop;
  e.owner[target] = owner;
}

function isPriest(unit: UnitDef | undefined): boolean {
  return unit?.upgrade_line === "mystic_priest";
}

function isSeer(unit: UnitDef | undefined): boolean {
  return unit?.upgrade_line === "calamity_seer";
}

// The upgrades inherit the line’s 100 Energy / 60s cooldown (GDD, Religion & Support).
function calamityEnergyCost(unit: UnitDef): number {
  return optionalCapturedNumber(unit.special_abilities.join(" "), /(\d+)\s+Energy/i) ?? 100;
}

function calamityCooldownSeconds(unit: UnitDef): number {
  return optionalCapturedNumber(unit.special_abilities.join(" "), /(\d+(?:\.\d+)?)s CD/i) ?? 60;
}

function academyWardRadiusFx(world: SimWorld, owner: number): Fixed {
  const runtime = getAntiquity(world);
  const tech = runtime.registry.technologiesById.get("tech_academy_calamity_ward");
  if (tech === undefined) return 0;
  let radius = requireCapturedNumber(tech.effect, /(\d+(?:\.\d+)?)-tile/i, "academy ward radius");
  const civIndex = world.players.civIndex[owner] ?? 0;
  const civ = runtime.registry.civilizations[civIndex];
  if (civ !== undefined) {
    const expanded = optionalCapturedNumber(civ.signature_perk, /from\s+\d+t to\s+(\d+(?:\.\d+)?)t/i);
    if (expanded !== undefined) radius = expanded;
  }
  return fxFromJsonNumber(radius);
}

export function isInsideCalamityWard(world: SimWorld, defenderOwner: number, x: Fixed, y: Fixed): boolean {
  if (!playerHasTech(world, defenderOwner, "tech_academy_calamity_ward")) return false;
  const session = getCombatPathing(world);
  const radius = academyWardRadiusFx(world, defenderOwner);
  if (radius <= 0) return false;
  const b = world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if (!buildingReady(world, slot)) continue;
    if ((b.owner[slot] ?? 0) !== defenderOwner) continue;
    if (buildingId(world, session, slot) !== "research_hall") continue;
    const center = buildingCenterFx(session, slot);
    if (withinRadius(center.x, center.y, x, y, radius)) return true;
  }
  return false;
}

export function castCalamity(world: SimWorld, seerSlot: number, targetX: Fixed, targetY: Fixed): { ok: boolean; reason?: string } {
  const session = getCombatPathing(world);
  const runtime = attachAntiquity(world, session.registry);
  const e = world.entities;
  if (!calamitiesEnabled(world)) return { ok: false, reason: "calamities disabled" };
  if (e.alive[seerSlot] !== 1) return { ok: false, reason: "missing seer" };
  const unit = runtime.registry.unitsById.get(entityId(session, seerSlot));
  if (!isSeer(unit) || unit === undefined) return { ok: false, reason: "not a seer" };
  if ((runtime.calamityCooldown[seerSlot] ?? 0) > 0) return { ok: false, reason: "cooldown" };
  const cost = calamityEnergyCost(unit);
  if (cost > 0 && (runtime.calamityEnergy[seerSlot] ?? 0) === 0) runtime.calamityEnergy[seerSlot] = cost;
  if (cost > 0 && (runtime.calamityEnergy[seerSlot] ?? 0) < cost) return { ok: false, reason: "energy" };
  const range = unit.rangeTilesFx;
  if (!withinRadius(e.posX[seerSlot] ?? 0, e.posY[seerSlot] ?? 0, targetX, targetY, range)) {
    return { ok: false, reason: "out of range" };
  }
  for (let p = 0; p < world.players.count; p++) {
    if (!arePlayersHostile(world,p,e.owner[seerSlot]??0)) continue;
    if (isInsideCalamityWard(world, p, targetX, targetY)) return { ok: false, reason: "calamity ward" };
  }
  if (cost > 0) runtime.calamityEnergy[seerSlot] = (runtime.calamityEnergy[seerSlot] ?? 0) - cost;
  const cd = calamityCooldownSeconds(unit);
  runtime.calamityCooldown[seerSlot] = cd > 0 ? antiquityTicks(fxFromJsonNumber(cd)) : 0;
  return { ok: true };
}

/** One Hearth shaman tends one nearby wounded ally. Assign in healer slot
 * order, nearest first, with slot order breaking ties. Stacking a dozen
 * shamans behind a narrow crossing must not create an invincible front. */
function nearestPatient(
  session: CombatPathingSession, healer: number, reach: Fixed, claimed: Uint8Array, candidates: readonly number[], friendly:number,
): number {
  const e = session.world.entities;
  const x = e.posX[healer]!, y = e.posY[healer]!;
  let patient = -1, best = reach * reach + 1;
  for (const ally of candidates) {
    if (ally === healer || !e.alive[ally] || claimed[ally] || !(friendly&(1<<e.owner[ally]!))) continue;
    if (e.hp[ally]! <= 0 || e.hp[ally]! >= e.hpMax[ally]!) continue;
    const d = (e.posX[ally]! - x) ** 2 + (e.posY[ally]! - y) ** 2;
    if (d >= best) continue;
    const stats = session.statsForSlot(ally);
    if (!stats || !isBiologicalArmor(stats.armorClass)) continue;
    best = d;
    patient = ally;
  }
  return patient;
}

function stepPriests(world: SimWorld, session: CombatPathingSession): void {
  const runtime = getAntiquity(world);
  const e = world.entities;
  let treated: Uint8Array | undefined;
  let wounded: number[] | undefined;
  let patients: number[] | undefined;
  let supportMasks:number[]|undefined;
  function supportMask(owner:number):number{
    const masks=supportMasks??(supportMasks=[]);
    return masks[owner]??(masks[owner]=friendlySupportMask(world,owner));
  }
  function tend(source:number,ally: number, rate: Fixed, shieldMax = 0): void {
    const total = fxAdd(runtime.healFracFx[ally] ?? 0, rate);
    const whole = Math.max(0, fxRoundToInt(total));
    runtime.healFracFx[ally] = fxSub(total, fxFromInt(whole));
    if (whole && shieldMax > 0 && e.hp[ally] === e.hpMax[ally]) {
      runtime.heroShieldHp[ally] = Math.min(shieldMax, runtime.heroShieldHp[ally]! + whole);
    } else if (whole) {
      const before=e.hp[ally]!;
      e.hp[ally] = Math.min(e.hpMax[ally]!, before + whole);
      if(e.hp[ally]!>before)recordTreatment(world,source,ally);
    }
  }
  for (let slot = 0; slot < e.count; slot++) {
    if (e.alive[slot] !== 1 || world.players.defeated[e.owner[slot]!]) continue;
    const unit = runtime.registry.unitsById.get(entityId(session, slot));
    if (unit?.upgrade_line === "field_medic") {
      // The final upgrade adds an area effect and shield recharge, and
      // inherits the explicitly rated treatment of its predecessor.
      const area = unit.id === "bio_restorer";
      const machines = area || unit.id === "nano_medic";
      const cleanse = unit.id === "trauma_team";
      const predecessor = unit.upgrades_from ? runtime.registry.unitsById.get(unit.upgrades_from) : undefined;
      const rate = fxFromJsonNumber((priestHealPerSecond(unit) || (predecessor && priestHealPerSecond(predecessor)) || 0) / SIM_TICK_HZ);
      const shield = dreadnoughtShield(runtime.registry);
      if (!patients) {
        patients = [];
        for (let i = 0; i < e.count; i++) {
          if (!e.alive[i] || e.hp[i]! <= 0) continue;
          if (e.hp[i]! < e.hpMax[i]! || runtime.poisonTicksLeft[i] ||
              runtime.registry.units[e.typeIndex[i]!]?.id === "hover_dreadnought") patients.push(i);
        }
      }
      treated ??= new Uint8Array(e.count);
      const friendly=supportMask(e.owner[slot]!);
      let best = -1, bestSq = unit.rangeTilesFx ** 2 + 1;
      for (const id of patients) {
        if (id === slot || treated[id] || !(friendly&(1<<e.owner[id]!)) || !e.alive[id]) continue;
        const d = (e.posX[id]! - e.posX[slot]!) ** 2 + (e.posY[id]! - e.posY[slot]!) ** 2;
        if (d >= bestSq) continue;
        const stats = session.statsForSlot(id);
        if (!stats || !(isBiologicalArmor(stats.armorClass) ||
            (machines && (stats.armorClass === "heavy_armor" || stats.armorClass === "light_machine")))) continue;
        const recharge = area && stats.id === "hover_dreadnought" && runtime.heroShieldHp[id]! < shield;
        if (e.hp[id] === e.hpMax[id] && !recharge && !(cleanse && runtime.poisonTicksLeft[id])) continue;
        if (area) {
          treated[id] = 1;
          tend(slot,id, rate, recharge ? shield : 0);
        } else {
          best = id;
          bestSq = d;
        }
      }
      if (best >= 0) {
        treated[best] = 1;
        if (cleanse) {
          runtime.poisonStacks[best] = runtime.poisonTicksLeft[best] = 0;
          runtime.poisonTickPeriod[best] = runtime.poisonRemainDmg[best] = 0;
        }
        if (e.hp[best]! < e.hpMax[best]!) tend(slot,best, rate);
      }
      continue;
    }
    if (!isPriest(unit) || unit === undefined) continue;
    const owner = e.owner[slot] ?? 0;
    const age = world.players.age[owner] ?? 1;
    // These upgrades specify nano-healing and an area aura without
    // changing the Oracle's explicit healing rate.
    const nano = unit.id === "psi_splicer" || unit.id === "singularity_harmonizer";
    const heal = priestHealPerSecond(nano ? runtime.registry.unitsById.get("temple_oracle")! : unit);
    if (heal > 0) {
      const friendly=supportMask(owner);
      const rate = fxDiv(fxFromJsonNumber(heal), fxFromInt(SIM_TICK_HZ));
      if (age === 1 && unit.id === "hearth_shaman") {
        treated ??= new Uint8Array(e.count);
        // No priest action inflicts injury. Snapshot the possible patients
        // once, in exactly the original slot order. Re-check each live HP,
        // owner and claim when treating; conversion may change ownership.
        if (!wounded) {
          wounded=[];
          for (let ally=0;ally<e.count;ally++) {
            if(e.alive[ally] && e.hp[ally]!>0 && e.hp[ally]!<e.hpMax[ally]!) wounded.push(ally);
          }
        }
        const reach = session.statsForSlot(slot)?.rangeFx ?? unit.rangeTilesFx;
        const patient = nearestPatient(session, slot, reach, treated,wounded,friendly);
        if (patient >= 0) {
          treated[patient] = 1;
          tend(slot,patient, rate);
        }
      } else {
        for (let ally = 0; ally < e.count; ally++) {
          if (ally === slot || !e.alive[ally] || !(friendly&(1<<e.owner[ally]!))) continue;
          if (!withinRadius(e.posX[slot]!, e.posY[slot]!, e.posX[ally]!, e.posY[ally]!, unit.rangeTilesFx)) continue;
          const stats = session.statsForSlot(ally);
          if (stats && (isBiologicalArmor(stats.armorClass) ||
              (nano && (stats.armorClass === "heavy_armor" || stats.armorClass === "light_machine")))) tend(slot,ally, rate);
        }
      }
    }
    if (age < convertMinAge(unit)) continue;
    const target = e.orderTarget[slot] ?? -1;
    // Persistent pursuit stores a last-seen target. A channel requires
    // continuous sight, actual range and a hostile, eligible recipient.
    if ((e.orderType[slot] !== ORDER_ATTACK && e.orderType[slot] !== ORDER_NONE) ||
        target < 0 || !e.alive[target] || session.targetKind[slot] === TARGET_BUILDING ||
        !arePlayersHostile(world, owner, e.owner[target]!) || concealedFrom(world, owner, target) ||
        !acceptsConversion(unit, session, target) ||
        !withinRadius(e.posX[slot]!, e.posY[slot]!, e.posX[target]!, e.posY[target]!, unit.rangeTilesFx)) {
      runtime.convertTarget[slot] = -1;
      runtime.convertTicks[slot] = 0;
      continue;
    }
    const channel = convertChannelSeconds(unit.id === "singularity_harmonizer" ?
      runtime.registry.unitsById.get("psi_splicer")! : unit);
    if ((runtime.convertTarget[slot] ?? -1) !== target) {
      runtime.convertTarget[slot] = target;
      runtime.convertTicks[slot] = 0;
    }
    runtime.convertTicks[slot] = (runtime.convertTicks[slot] ?? 0) + 1;
    let needFx = fxFromJsonNumber(channel > 0 ? channel : unit.attack_cooldown_s);
    const targetOwner = e.owner[target] ?? 0;
    if (playerHasTech(world, targetOwner, "tech_faith_iron_will")) {
      const faith = runtime.registry.technologiesById.get("tech_faith_iron_will");
      const resist = faith === undefined ? 0 : requireCapturedNumber(faith.effect, /\+(\d+(?:\.\d+)?)%\s+resistance/i, "iron will");
      needFx = fxMul(needFx, fxAdd(fxFromInt(1), fxFromJsonNumber(resist / 100)));
    }
    const convResist = civBonusPct(world, targetOwner, "conversion_resist");
    if (convResist !== 0) needFx = fxMul(needFx, fxAdd(fxFromInt(1), fxFromJsonNumber(convResist / 100)));
    const need = antiquityTicks(needFx);
    if ((runtime.convertTicks[slot] ?? 0) >= need && need > 0) {
      convert(session, target, owner);
      if(targetOwner!==owner&&e.owner[target]===owner)recordConversion(world,slot,target);
      runtime.convertTarget[slot] = -1;
      runtime.convertTicks[slot] = 0;
      standDown(world, slot);
    }
  }
}

// Spread the integer total over the authored duration without rounding loss.
// Overlapping casts of one type refresh the condition instead of stacking.
function affliction(timers:Int32Array, slot:number, seer:UnitDef|undefined, id:"flare"|"blight"):number {
  const ticks=timers[slot]??0;
  const spec=seer?.calamities?.find(item=>item.id===id);
  timers[slot]=ticks-1;
  if(!spec) return 0;
  const duration=spec.seconds*SIM_TICK_HZ;
  return Math.floor(ticks*spec.damage/duration)-Math.floor((ticks-1)*spec.damage/duration);
}

function stepSeers(world: SimWorld, session: CombatPathingSession): void {
  const runtime = getAntiquity(world);
  const e = world.entities;
  for (let slot = 0; slot < e.count; slot++) {
    if (e.alive[slot] !== 1) continue;
    const unit = runtime.registry.unitsById.get(entityId(session, slot));
    if(runtime.slowTicks[slot]) runtime.slowTicks[slot]=(runtime.slowTicks[slot]??1)-1;
    if(runtime.blightTicks[slot] || runtime.burnTicks[slot]){
      let harm=0;
      if(runtime.blightTicks[slot]) harm+=affliction(runtime.blightTicks,slot,runtime.registry.unitsById.get("storm_caller"),"blight");
      if(runtime.burnTicks[slot]) harm+=affliction(runtime.burnTicks,slot,runtime.registry.unitsById.get("singularity_harbinger"),"flare");
      e.hp[slot]=Math.max(0,(e.hp[slot]??0)-harm);
      if(!e.hp[slot]) {killUnit(session,slot);continue;}
    }
    if (!isSeer(unit) || unit === undefined) continue;
    if ((runtime.calamityEnergy[slot] ?? 0) === 0) {
      const cost = calamityEnergyCost(unit);
      runtime.calamityEnergy[slot] = cost > 0 ? cost : 0;
    }
    if ((runtime.calamityCooldown[slot] ?? 0) > 0) {
      runtime.calamityCooldown[slot] = (runtime.calamityCooldown[slot] ?? 0) - 1;
    }
  }
}

function stepHeroTimers(world: SimWorld): void {
  const runtime = getAntiquity(world);
  const e = world.entities;
  for (let slot = 0; slot < e.count; slot++) {
    if ((runtime.armorCrackTicks[slot] ?? 0) > 0) {
      runtime.armorCrackTicks[slot] = (runtime.armorCrackTicks[slot] ?? 0) - 1;
    }
  }
}

function applyHeroA5AttackSpeed(world: SimWorld, session: CombatPathingSession): void {
  const runtime = getAntiquity(world);
  const hero = runtime.registry.unitsById.get("hero_a5");
  if (hero === undefined) return;
  const pct = optionalCapturedNumber(heroAbility(hero), /\+(\d+(?:\.\d+)?)%\s+attack speed/i);
  if (pct === undefined) return;
  const e = world.entities;
  for (let slot = 0; slot < e.count; slot++) {
    if (e.alive[slot] !== 1) continue;
    const unit = runtime.registry.unitsById.get(entityId(session, slot));
    if (unit?.id !== "hero_a5") continue;
    const owner = e.owner[slot] ?? 0;
    const range = heroRadius(world, slot, hero.rangeTilesFx);
    for (let ally = 0; ally < e.count; ally++) {
      if (e.alive[ally] !== 1) continue;
      if ((e.owner[ally] ?? 0) !== owner) continue;
      if (!withinRadius(e.posX[slot] ?? 0, e.posY[slot] ?? 0, e.posX[ally] ?? 0, e.posY[ally] ?? 0, range)) continue;
      const cd = e.cooldown[ally] ?? 0;
      if (cd > 1) {
        const reduced = fxRoundToInt(fxMul(fxFromInt(cd), fxFromJsonNumber(1 - pct / 100)));
        e.cooldown[ally] = reduced < 1 ? 1 : reduced;
      }
    }
  }
}

/** Tick Warrior Hero passives, priest heal/convert, and calamity cooldowns. */
export function stepHeroes(world: SimWorld): void {
  const session = getCombatPathing(world);
  attachAntiquity(world, session.registry);
  stepHeroTimers(world);
  stepCommanders(session);
  applyHeroA5AttackSpeed(world, session);
  stepPriests(world, session);
  stepSeers(world, session);
}

export function heroSpeedFactorFx(world: SimWorld, slot: number): Fixed {
  const session = getCombatPathing(world);
  const runtime = getAntiquity(world);
  const unit = runtime.registry.unitsById.get(entityId(session, slot));
  if (runtime.slowTicks[slot]) return fxFromInt(1) >> 1;
  if (unit?.id !== "hero_a2") return commandSpeed(world, slot);
  const target = world.entities.orderTarget[slot] ?? -1;
  if (target < 0 || world.entities.alive[target] !== 1) return fxFromInt(1);
  const targetStats = session.statsForSlot(target);
  if (targetStats === undefined) return fxFromInt(1);
  const closing =
    targetStats.damageClass === "ranged_arrow" ||
    targetStats.id === "rock_slinger" ||
    targetStats.id === "shortbowman" ||
    targetStats.id === "composite_bow";
  if (!closing) return fxFromInt(1);
  const pct = requireCapturedNumber(heroAbility(unit), /sprints\s+(\d+(?:\.\d+)?)%\s+faster/i, "hero a2 sprint");
  return fxAdd(fxFromInt(1), fxFromJsonNumber(pct / 100));
}
