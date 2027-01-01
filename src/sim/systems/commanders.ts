/**
 * Later Warrior Heroes use the same attack and movement orders as the
 * army. Percentages, reach and recovery are sourced from the roster. For
 * passives described as brief, one firing cycle bounds the effect. No
 * secondary hit recursively starts another volley or consumes RNG.
 */
import { recordFieldAction } from "../world/fieldEvents";
import type { DataRegistry } from "../data/registry";
import {
  FX_HALF, FX_HALF_PI, FX_PI, fxAtan2, fxFromInt, fxFromJsonNumber, fxMul, type Fixed,
} from "../math/fixed";
import { fxLen, fxRoundToInt, secondsFxToTicks } from "../pathing/fxUtil";
import type { ContentCombatStats } from "../pathing/rules";
import {
  isStealthed, markCombat, ORDER_HOLD, STANCE_HOLD, STANCE_STAND_GROUND, type CombatPathingSession,
} from "../pathing/session";
import { arePlayersAllied, arePlayersHostile } from "../serialization/matchRules";
import { SIM_TICK_HZ } from "../world/clock";
import type { SimWorld } from "../worldState";
import { killUnit } from "./casualties";
import { applyMoraleToDamage, getAntiquity, isInfantry, playerHasTech } from "./morale";
import { getModernSim } from "./powerGrid";
import { beginShieldRecharge, damageAfterDome, tryGetShieldRuntime } from "./shieldAnchor";

const ONE = fxFromInt(1);
const rulesByRegistry = new WeakMap<DataRegistry, ReturnType<typeof parseRules>>();

function parseRules(registry: DataRegistry) {
  const capture = (id: string, pattern: RegExp): number => {
    const text = registry.unitsById.get(id)?.special_abilities.join(" ") ?? registry.technologiesById.get(id)?.effect;
    const raw = text?.match(pattern)?.[1];
    if (!raw) throw new Error("Missing commander rule in " + id);
    return Number(raw);
  };
  const pct = (key: string, pattern: RegExp) => fxFromJsonNumber(capture(key, pattern) / 100);
  const recharge = (key: string) => capture(key, /every (\d+)s/i) * SIM_TICK_HZ;
  return {
    aura: ONE + pct("tech_a8_util", /\+(\d+)% Hero aura/i),
    cooldown: ONE - pct("tech_a8_util", /-(\d+)% Hero cooldown/i),
    salvo: ONE + pct("hero_a7", /\+(\d+)% dmg/i),
    counter: recharge("hero_a8"),
    pressure: ONE - pct("hero_a9", /slowing nearby enemies by (\d+)%/i),
    suppression: ONE - pct("gatling_team", /-(\d+)% speed/i),
    entrench: fxFromJsonNumber(100 / (100 + capture("trench_rifleman", /Entrench \+(\d+)%/i))),
    frontal: capture("hero_a11", /deflects (\d+)%/i),
    mark: ONE + pct("hero_a11", /\+(\d+)% allied focus/i),
    intercept: recharge("hero_a13"),
    infantry: ONE + pct("hero_a13", /infantry \+(\d+)% speed/i),
    chains: capture("hero_a14", /arcs to (\d+)/i),
    arcDamage: pct("hero_a14", /for (\d+)% damage/i),
    pulse: fxFromInt(capture("hero_a15", /(\d+)-tile EMP/i)),
    kinetic: recharge("hero_a16"),
    penetration: capture("hero_a17", /up to (\d+) units/i),
    bypass: pct("hero_a17", /ignoring (\d+)%/i),
    phase: recharge("hero_a18"),
  };
}

function rules(registry: DataRegistry) {
  let result = rulesByRegistry.get(registry);
  if (!result) rulesByRegistry.set(registry, result = parseRules(registry));
  return result;
}

export function heroCooldown(world: SimWorld, slot: number, ticks: number): number {
  if (!playerHasTech(world, world.entities.owner[slot]!, "tech_a8_util")) return ticks;
  return Math.max(1, fxRoundToInt(fxMul(fxFromInt(ticks), rules(getAntiquity(world).registry).cooldown)));
}

export function heroRadius(world: SimWorld, slot: number, base: Fixed): Fixed {
  return playerHasTech(world, world.entities.owner[slot]!, "tech_a8_util")
    ? fxMul(base, rules(getAntiquity(world).registry).aura) : base;
}

export function commandSpeed(world: SimWorld, slot: number): Fixed {
  const a = getAntiquity(world);
  if (!a.pressureTicks[slot] && !a.suppressionTicks[slot] && !a.inspired[slot]) return ONE;
  const r = rules(a.registry);
  const speed = a.inspired[slot] ? r.infantry : ONE;
  if (a.pressureTicks[slot]) return fxMul(speed, r.pressure);
  return a.suppressionTicks[slot] ? fxMul(speed, r.suppression) : speed;
}

/** Refresh short status timers and non-stacking infantry auras for the
 * next march. The active flags are included in the save at this tick. */
export function stepCommanders(session: CombatPathingSession): void {
  const { world, registry } = session;
  const { entities: e } = world;
  if (!world.players.age.some(age => age >= 7)) return;
  const a = getAntiquity(world);
  a.inspired.fill(0, 0, e.count);
  for (let i = 0; i < e.count; i++) {
    if (!e.alive[i]) continue;
    if (a.suppressionTicks[i]) a.suppressionTicks[i] = a.suppressionTicks[i]! - 1;
    if (a.pressureTicks[i]) a.pressureTicks[i] = a.pressureTicks[i]! - 1;
    if (a.breachTicks[i]) a.breachTicks[i] = a.breachTicks[i]! - 1;
    if (a.focusTicks[i]) {
      a.focusTicks[i] = a.focusTicks[i]! - 1;
      if (!a.focusTicks[i]) a.focusOwner[i] = 0;
    }
    const commander = registry.units[e.typeIndex[i]!];
    if (commander?.id !== "hero_a13") continue;
    const radiusSq = heroRadius(world, i, commander.rangeTilesFx) ** 2;
    for (let id = 0; id < e.count; id++) {
      if (!e.alive[id] || e.owner[id] !== e.owner[i] || a.inspired[id]) continue;
      if ((e.posX[id]! - e.posX[i]!) ** 2 + (e.posY[id]! - e.posY[i]!) ** 2 > radiusSq) continue;
      const ally = registry.units[e.typeIndex[id]!];
      if (ally && isInfantry(ally.upgrade_line)) a.inspired[id] = 1;
    }
  }
}

/** This stage is safe to evaluate for a damage estimate: no cooldowns,
 * counterfire, target locks or random outcomes are advanced here. */
export function commandMultiplier(
  session: CombatPathingSession, attacker: number, target: number, atk: ContentCombatStats,
  victim: ContentCombatStats, base: Fixed,
): Fixed {
  const { world, registry } = session;
  const a = getAntiquity(world);
  let factor = base;
  if (atk.id === "hero_a17" && victim.armorClass === "heavy_armor" && base < ONE) {
    factor += fxMul(ONE - base, rules(registry).bypass);
  }
  if (atk.id === "hero_a7" && !(a.heroHitCount[attacker]! & 1)) {
    const line = registry.unitsById.get(victim.id)?.upgrade_line;
    if (line === "siege_ram_assault" || line === "ranged_artillery") factor = fxMul(factor, rules(registry).salvo);
  }
  if (victim.id === "trench_rifleman" && atk.id !== "hero_a10" && !a.breachTicks[target]) {
    const e = world.entities;
    if (e.orderType[target] === ORDER_HOLD || e.stance[target] === STANCE_HOLD || e.stance[target] === STANCE_STAND_GROUND) {
      factor = fxMul(factor, rules(registry).entrench);
    }
  }
  if (!victim.isBuilding && a.focusTicks[target] &&
      arePlayersAllied(world, world.entities.owner[attacker]!, a.focusOwner[target]!)) {
    factor = fxMul(factor, rules(registry).mark);
  }
  return factor;
}

export function applyHeroShield(world: SimWorld, defender: number, damage: number, attackerId?: string): number {
  const runtime = getAntiquity(world);
  const shield = runtime.heroShieldHp[defender]!;
  if (!shield || damage <= 0 || attackerId === "hero_a18") return damage;
  if (attackerId === "rail_lance_inf" &&
      runtime.registry.units[world.entities.typeIndex[defender]!]?.id === "hover_dreadnought") return damage;
  runtime.heroShieldHp[defender] = Math.max(0, shield - damage);
  return Math.max(0, damage - shield);
}

function frontal(world: SimWorld, attacker: number, target: number): boolean {
  const e = world.entities;
  const angle = fxAtan2(e.posY[attacker]! - e.posY[target]!, e.posX[attacker]! - e.posX[target]!);
  const delta = Math.abs(angle - e.facing[target]!);
  return Math.min(delta, 2 * FX_PI - delta) <= FX_HALF_PI;
}

/** Trigger only at contact. Recharge is a simulation deadline and a
 * fractional deflection accumulates deterministically on frontal hits. */
export function commanderContact(
  session: CombatPathingSession, attacker: number, target: number, damage: number, building = false,
): number {
  if (damage <= 0) return damage;
  const { world, registry } = session;
  const { entities: e, buildings: b } = world;
  const source = registry.units[e.typeIndex[attacker]!];
  const victim = building ? undefined : registry.units[e.typeIndex[target]!];
  if (source?.id !== "hero_a16" && victim?.upgrade_line !== "hero_warrior") return damage;
  const a = getAntiquity(world);
  if (source?.id === "hero_a16" && world.tick >= a.commanderReady[attacker]! &&
      (building || victim?.armor_class === "heavy_armor")) {
    const name = building ? registry.buildings[b.typeIndex[target]!]?.id : victim?.id;
    const priority = name === "shield_anchor" || name?.includes("dreadnought");
    damage += priority ? damage : Math.floor(damage / 2);
    a.commanderReady[attacker] = world.tick + heroCooldown(world, attacker, rules(registry).kinetic);
  }
  if (!victim || world.tick < a.commanderReady[target]!) return damage;
  if (victim.id === "hero_a8" && (source?.id === "line_musketeer" || source?.upgrade_line === "stealth_sniper")) {
    a.commanderReady[target] = world.tick + heroCooldown(world, target, rules(registry).counter);
    secondary(session, target, attacker, victim.attack, victim.damage_class);
    return 0;
  }
  if (victim.id === "hero_a11" && source?.damage_class === "anti_armor" && frontal(world, attacker, target)) {
    const charge = a.frontalHits[target]! + rules(registry).frontal;
    a.frontalHits[target] = charge % 100;
    if (charge >= 100) return 0;
  }
  if (victim.id === "hero_a13" && source && (source.upgrade_line === "ranged_artillery" ||
      /missile|rocket/i.test(source.role + " " + source.id + " " + source.special_abilities.join(" ")))) {
    a.commanderReady[target] = world.tick + heroCooldown(world, target, rules(registry).intercept);
    return 0;
  }
  // A heavy hit matches the Warden's own unmodified lance, or is lethal.
  if (victim.id === "hero_a18" && damage >= Math.min(victim.attack, e.hp[target]!)) {
    a.commanderReady[target] = world.tick + heroCooldown(world, target, rules(registry).phase);
    return 0;
  }
  return damage;
}

function secondary(session: CombatPathingSession, attacker: number, id: number, amount: number, kind: string): void {
  const { world, registry } = session;
  const e = world.entities;
  const from = session.statsForSlot(attacker), victim = session.statsForSlot(id);
  if (!from || !victim || !e.alive[id]) return;
  const matrix = commandMultiplier(session, attacker, id, from, victim, registry.damageMultiplierFx(kind, victim.armorClass));
  const raw = fxRoundToInt(fxMul(fxFromInt(amount), matrix));
  const shielded = applyHeroShield(world, id, raw, from.id);
  const damage = commanderContact(session, attacker, id, applyMoraleToDamage(world, id, shielded));
  e.hp[id] = e.hp[id]! - damageAfterDome(world, attacker, id, false, damage);
  markCombat(session, attacker);
  markCombat(session, id);
  if (e.hp[id]! <= 0) killUnit(session, id);
}

/** Stable nearest-first order is essential when slots change after a kill. */
function nearby(session: CombatPathingSession, from: number, x: Fixed, y: Fixed, reach: Fixed): number[] {
  const { world } = session;
  const e = world.entities;
  const hits: { id: number; d: number }[] = [];
  for (let id = 0; id < e.count; id++) {
    if (!e.alive[id] || e.owner[from] === e.owner[id]) continue;
    const d = (x - e.posX[id]!) ** 2 + (y - e.posY[id]!) ** 2;
    if (d > reach ** 2 || !arePlayersHostile(world, e.owner[from]!, e.owner[id]!)) continue;
    if (isStealthed(session, id) && !session.detectors[e.owner[from]!]?.[session.grid.index(e.posX[id]! >> 16, e.posY[id]! >> 16)]) continue;
    hits.push({ id, d });
  }
  hits.sort((left, right) => left.d - right.d || left.id - right.id);
  return hits.map(h => h.id);
}

function pulse(session: CombatPathingSession, slot: number, radius: Fixed): void {
  const { world, registry } = session;
  const { buildings: b, entities: e } = world;
  const x = e.posX[slot]!, y = e.posY[slot]!;
  const a = getAntiquity(world);
  for (const id of nearby(session, slot, x, y, radius)) a.heroShieldHp[id] = 0;
  const shields = tryGetShieldRuntime(world);
  if (!shields) return;
  for (let i = 0; i < b.count; i++) {
    if (!b.alive[i] || !shields.domeHp[i] || registry.buildings[b.typeIndex[i]!]?.id !== "shield_anchor" ||
        !arePlayersHostile(world, e.owner[slot]!, b.owner[i]!)) continue;
    const stats = session.buildingStats(i)!;
    const dx = fxFromInt(b.tileX[i]!) + stats.footprintW * FX_HALF - x;
    const dy = fxFromInt(b.tileY[i]!) + stats.footprintH * FX_HALF - y;
    if (dx * dx + dy * dy <= radius ** 2) beginShieldRecharge(shields, getModernSim(world)?.session, world, i);
  }
}

/** Resolve the extra effects of a primary weapon, never a chained shot. */
export function commanderVolley(
  session: CombatPathingSession, slot: number, target: number, building: boolean, killed: boolean,
): void {
  const { world, registry } = session;
  const e = world.entities;
  const unit = registry.units[e.typeIndex[slot]!];
  if (!unit || !e.alive[slot]) return;
  const victim = building ? undefined : registry.units[e.typeIndex[target]!];
  if (unit.upgrade_line === "anti_infantry_suppression" && victim && victim.id !== "hero_a10" &&
      (isInfantry(victim.upgrade_line) || victim.armor_class === "heavy_bio")) {
    if (!killed) getAntiquity(world).suppressionTicks[target] = e.cooldown[slot]!;
    return;
  }
  if (unit.upgrade_line !== "hero_warrior" || unit.age < 9) return;
  const a = getAntiquity(world), r = rules(registry);
  const x = e.posX[slot]!, y = e.posY[slot]!, reach = unit.rangeTilesFx;
  const cycle = e.cooldown[slot]!;
  if (unit.id === "hero_a9") {
    const enemies = nearby(session, slot, x, y, reach >> 1);
    if (enemies.length < 3) return;
    // Require threats on opposite sides, not just a packed firing line.
    const dx = e.posX[enemies[0]!]! - x, dy = e.posY[enemies[0]!]! - y;
    if (!enemies.some(id => (e.posX[id]! - x) * dx + (e.posY[id]! - y) * dy <= 0)) return;
    for (const id of enemies) {
      if (building || id !== target) secondary(session, slot, id, unit.attack, unit.damage_class);
      if (e.alive[id]) a.pressureTicks[id] = cycle;
    }
  }
  if (unit.id === "hero_a10" && !building) {
    for (const id of nearby(session, slot, e.posX[target]!, e.posY[target]!, reach >> 1)) {
      if (registry.units[e.typeIndex[id]!]?.id === "trench_rifleman") a.breachTicks[id] = cycle;
    }
  }
  if (unit.id === "hero_a11" && !killed && victim?.upgrade_line === "cavalry_to_ap_tank" &&
      victim.armor_class === "heavy_armor") {
    a.focusTicks[target] = cycle;
    a.focusOwner[target] = e.owner[slot]!;
  }
  if (unit.id === "hero_a12") {
    const seekAir = victim?.armor_class !== "air_unit";
    for (const id of nearby(session, slot, x, y, reach)) {
      if (!building && id === target) continue;
      if (session.statsForSlot(id)?.armorClass !== (seekAir ? "air_unit" : "heavy_armor")) continue;
      secondary(session, slot, id, unit.attack, seekAir ? "anti_air" : unit.damage_class);
      break;
    }
  }
  if (unit.id === "hero_a14" && !building) {
    let remaining = r.chains;
    const amount = fxRoundToInt(fxMul(fxFromInt(unit.attack), r.arcDamage));
    for (const id of nearby(session, slot, e.posX[target]!, e.posY[target]!, reach >> 1)) {
      if (id === target) continue;
      const stats = session.statsForSlot(id);
      if (!stats || (stats.armorClass !== "heavy_armor" && stats.armorClass !== "light_machine")) continue;
      secondary(session, slot, id, amount, unit.damage_class);
      // Briefly delay one return shot, bounded to one extra half cycle.
      if (e.alive[id]) {
        const period = secondsFxToTicks(stats.cooldownFx, SIM_TICK_HZ);
        const wait = e.cooldown[id]!;
        recordFieldAction(world,id,"delay");
        e.cooldown[id] = Math.max(wait, Math.min(period, wait) + (period >> 1));
      }
      if (--remaining === 0) break;
    }
  }
  if (unit.id === "hero_a15" && killed) pulse(session, slot, heroRadius(world, slot, r.pulse));
  if (unit.id === "hero_a17" && !building) {
    const dx = e.posX[target]! - x, dy = e.posY[target]! - y;
    const length = fxLen(dx, dy);
    if (!length) return;
    let remaining = r.penetration - 1;
    for (const id of nearby(session, slot, x, y, reach)) {
      const tx = e.posX[id]! - x, ty = e.posY[id]! - y;
      if (id === target || dx * tx + dy * ty <= dx * dx + dy * dy) continue;
      if (Math.abs(tx * dy - ty * dx) > length * FX_HALF) continue;
      secondary(session, slot, id, unit.attack, unit.damage_class);
      if (--remaining === 0) break;
    }
  }
}
