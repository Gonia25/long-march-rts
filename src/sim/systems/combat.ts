import { recordContact } from "../world/visibleContacts";
import {rememberSlingReceipt,recordResolvedSlingReceipt} from "../world/delayedContactReceipt";
import { recordFieldAction } from "../world/fieldEvents";
import { commanderContact, commanderVolley, commandMultiplier, heroCooldown } from "./commanders";
import { damageAfterDome } from "./shieldAnchor";
import { getModernSim,isPoweredTurret } from "./powerGrid";
import { situationalDamage } from "./advancement";
/**
 * Deterministic combat pipeline: 10×10 matrix, cross-age, high ground,
 * ram-cart first-hit burst + knockback, assassin backstab / Twin Strike.
 */

import {
  FX_PI,
  fxAbs,
  fxAdd,
  fxAtan2,
  fxDistSq,
  fxDiv,
  fxFloorToInt,
  fxFromInt,
  fxMul,
  fxSub,
  type Fixed,
} from "../math/fixed";
import { buildingBox, nearestWall } from "../pathing/perimeter";
import { killUnit, killBuilding } from "./casualties";
import { type SimWorld } from "../worldState";
import { arePlayersHostile } from "../serialization/matchRules";
import { fxRoundToInt, secondsFxToTicks } from "../pathing/fxUtil";
import {
  TARGET_BUILDING,
  TARGET_UNIT,
  getCombatPathing,
  ORDER_PERSIST_MOVE,
  isStealthed,
  markCombat,
  playerAge,
  type CombatPathingSession,
} from "../pathing/session";
import type { ContentCombatStats } from "../pathing/rules";
import { breakStealth } from "./stealth";
import { applyMoraleToDamage, playerHasTech, tryGetAntiquity } from "./morale";
import {
  antiquityAttackFactorFx,
  antiquityIncomingFactorFx,
  applyHeroShield,
  noteHeroStrike,
} from "./heroes";
import { handleMercenaryStrike } from "./mercenaries";

function wrapAngle(delta: Fixed): Fixed {
  let d = delta | 0;
  const twoPi = FX_PI * 2;
  while (d > FX_PI) d -= twoPi;
  while (d < -FX_PI) d += twoPi;
  return d;
}

function inRearArc(session: CombatPathingSession, attacker: number, target: number, arcDeg: number): boolean {
  if (arcDeg <= 0) return false;
  const e = session.world.entities;
  const facing = e.facing[target] ?? 0;
  const rear = wrapAngle(fxAdd(facing, FX_PI));
  const toAttacker = fxAtan2(
    fxSub(e.posY[attacker] ?? 0, e.posY[target] ?? 0),
    fxSub(e.posX[attacker] ?? 0, e.posX[target] ?? 0),
  );
  const delta = fxAbs(wrapAngle(fxSub(toAttacker, rear)));
  const halfArc = fxDiv(fxMul(fxFromInt(arcDeg), FX_PI), fxFromInt(180 * 2));
  return delta <= halfArc;
}

function isRanged(stats: ContentCombatStats): boolean {
  return stats.rangeFx > fxFromInt(2);
}

function elevationOfUnit(session: CombatPathingSession, slot: number): number {
  const e = session.world.entities;
  return session.grid.elevationAt(fxFloorToInt(e.posX[slot] ?? 0), fxFloorToInt(e.posY[slot] ?? 0));
}

function attackRange(session: CombatPathingSession, attacker: number, targetElev: number): Fixed {
  const stats = session.statsForSlot(attacker);
  if (stats === undefined) return 0;
  let range = stats.rangeFx;
  if (isRanged(stats) && elevationOfUnit(session, attacker) > targetElev) {
    range = fxAdd(range, session.rules.highGround.downhillRangeBonusFx);
  }
  return range;
}

function ageDamageFactor(session: CombatPathingSession, atkOwner: number, defOwner: number): Fixed {
  const atkAge = playerAge(session, atkOwner);
  const defAge = playerAge(session, defOwner);
  const lead = atkAge - defAge;
  if (lead > 0) {
    let bonus = fxMul(session.rules.crossAge.leadBonusPerAgeFx, fxFromInt(lead));
    if (bonus > session.rules.crossAge.leadBonusCapFx) bonus = session.rules.crossAge.leadBonusCapFx;
    return fxAdd(fxFromInt(1), bonus);
  }
  if (lead < 0) {
    let penalty = fxMul(session.rules.crossAge.takenPenaltyPerAgeFx, fxFromInt(-lead));
    if (penalty > session.rules.crossAge.takenPenaltyCapFx) penalty = session.rules.crossAge.takenPenaltyCapFx;
    return fxSub(fxFromInt(1), penalty);
  }
  return fxFromInt(1);
}

export function computeDamage(
  session: CombatPathingSession,
  attacker: number,
  target: number,
  targetIsBuilding: boolean,
): number {
  const atk = session.statsForSlot(attacker);
  if (atk === undefined) return 0;
  const defStats = targetIsBuilding ? session.buildingStats(target) : session.statsForSlot(target);
  if (defStats === undefined) return 0;

  let dmg = fxFromInt(atk.attack);
  const matrix = session.registry.damageMultiplierFx(atk.damageClass, defStats.armorClass);
  dmg = fxMul(dmg, commandMultiplier(session, attacker, target, atk, defStats, matrix));
  const defOwner = targetIsBuilding
    ? (session.world.buildings.owner[target] ?? 0)
    : (session.world.entities.owner[target] ?? 0);
  dmg = fxMul(dmg, ageDamageFactor(session, session.world.entities.owner[attacker] ?? 0, defOwner));

  if (isRanged(atk)) {
    const atkElev = elevationOfUnit(session, attacker);
    const defElev = targetIsBuilding
      ? session.grid.elevationAt(
          session.world.buildings.tileX[target] ?? 0,
          session.world.buildings.tileY[target] ?? 0,
        )
      : elevationOfUnit(session, target);
    if (atkElev < defElev) {
      dmg = fxMul(dmg, session.rules.highGround.uphillDamageFactorFx);
    }
  }

  if (!targetIsBuilding && atk.backstabArcDeg > 0 && inRearArc(session, attacker, target, atk.backstabArcDeg)) {
    dmg = fxMul(dmg, atk.backstabMultiplierFx);
  }

  if (atk.ramCharge && (session.firstHitReady[attacker] ?? 0) === 1) {
    dmg = fxMul(dmg, fxAdd(fxFromInt(1), session.rules.ramCharge.firstHitBonusFx));
    if (atk.id === "spiked_ram_cart" && playerHasTech(session.world, session.world.entities.owner[attacker] ?? 0, "tech_a1_mil")) {
      dmg = fxMul(dmg, fxDiv(fxFromInt(120), fxFromInt(100)));
    }
  }

  dmg = situationalDamage(session,attacker,target,targetIsBuilding,dmg);
  dmg = fxMul(dmg, antiquityAttackFactorFx(session.world, attacker, target, targetIsBuilding));
  if (!targetIsBuilding) {
    dmg = fxMul(dmg, antiquityIncomingFactorFx(session.world, target, attacker));
  }

  const rounded = fxRoundToInt(dmg);
  const raw = rounded < 0 ? 0 : rounded;
  if (targetIsBuilding) return raw;
  const shielded = applyHeroShield(session.world, target, raw, atk.id);
  return applyMoraleToDamage(session.world, target, shielded);
}

function applyKnockback(session: CombatPathingSession, attacker: number, target: number): void {
  const e = session.world.entities;
  const dx = fxSub(e.posX[target] ?? 0, e.posX[attacker] ?? 0);
  const dy = fxSub(e.posY[target] ?? 0, e.posY[attacker] ?? 0);
  const stats = session.statsForSlot(attacker);
  const push = stats?.rangeFx ?? fxFromInt(1);
  const ax = dx === 0 && dy === 0 ? push : dx;
  const ay = dx === 0 && dy === 0 ? 0 : dy;
  const lenSq = fxDistSq(0, 0, ax, ay);
  if (lenSq > 0n) {
    const len = Number(
      // integer length of the knockback vector
      ((): bigint => {
        let x0 = lenSq;
        let x1 = (x0 + 1n) >> 1n;
        while (x1 < x0) {
          x0 = x1;
          x1 = (x0 + lenSq / x0) >> 1n;
        }
        return x0;
      })(),
    );
    if (len > 0) {
      const x = fxAdd(e.posX[target] ?? 0, fxDiv(fxMul(ax, push), len));
      const y = fxAdd(e.posY[target] ?? 0, fxDiv(fxMul(ay, push), len));
      if (session.grid.isWalkable(x >> 16, y >> 16, e.owner[target] ?? 0)) {
        e.posX[target] = x;
        e.posY[target] = y;
      }
    }
  }
  session.stunTicks[target] = secondsFxToTicks(session.rules.ramCharge.knockbackSecondsFx, session.rules.ticksPerSecond);
}

/** Match the renderer's 200 ms stone flight at 20 Hz. A shot is committed on release. */
export const SLING_FLIGHT_TICKS = 4;

function releaseStone(session: CombatPathingSession, attacker: number, target: number, building: boolean, damage: number): void {
  const { world } = session;
  const due = world.tick + SLING_FLIGHT_TICKS;
  const pending={due,owner:world.entities.owner[attacker]??0,target,building,damage};
  world.match.slingImpacts.push(pending);
  rememberSlingReceipt(world,pending,attacker,building?~target:target);
  session.onSlingRelease?.(attacker, target, building, due);
}

function resolveStones(session: CombatPathingSession): void {
  const { world } = session;
  const shots = world.match.slingImpacts;
  let keep = 0;
  for (const shot of shots) {
    if (shot.target < 0) continue;
    if (shot.due > world.tick) {
      shots[keep++] = shot;
      continue;
    }
    const { target, building } = shot;
    const table = building ? world.buildings : world.entities;
    if (!table.alive[target] || !arePlayersHostile(world, shot.owner, table.owner[target] ?? 0)) continue;
    const before=table.hp[target]??0;
    table.hp[target] = before - damageAfterDome(world,-1,target,shot.building,shot.damage);
    if(table.hp[target]!<before)recordResolvedSlingReceipt(world,shot,building?~target:target);
    if (!building) markCombat(session, target);
    if ((table.hp[target] ?? 0) <= 0) {
      if (building) killBuilding(session, target);
      else killUnit(session, target);
    }
  }
  shots.length = keep;
}

function applyTwinStrike(session: CombatPathingSession, attacker: number, primary: number): void {
  const owner = session.world.entities.owner[attacker] ?? 0;
  if ((session.twinStrike[owner] ?? 0) === 0) return;
  const e = session.world.entities;
  const radius = session.rules.twinStrike.radiusFx;
  const rSq = BigInt(radius) * BigInt(radius);
  let best = -1;
  let bestSq = rSq + 1n;
  for (let slot = 0; slot < e.count; slot++) {
    if (slot === primary || e.alive[slot] !== 1) continue;
    if (!arePlayersHostile(session.world, owner, e.owner[slot] ?? 0)) continue;
    const stats = session.statsForSlot(slot);
    if (stats === undefined) continue;
    if (stats.armorClass !== "light_bio" && stats.armorClass !== "heavy_bio" && stats.armorClass !== "stealth_bio") {
      continue;
    }
    const dSq = fxDistSq(e.posX[primary] ?? 0, e.posY[primary] ?? 0, e.posX[slot] ?? 0, e.posY[slot] ?? 0);
    if (dSq <= rSq && (dSq < bestSq || (dSq === bestSq && slot < best))) {
      best = slot;
      bestSq = dSq;
    }
  }
  if (best >= 0) killUnit(session, best);
}

function cooldownTicks(session: CombatPathingSession, stats: ContentCombatStats, attacker?: number): number {
  const ticks = Math.max(1, secondsFxToTicks(stats.cooldownFx, session.rules.ticksPerSecond));
  return attacker !== undefined && stats.id.startsWith("hero_a") ? heroCooldown(session.world, attacker, ticks) : ticks;
}

function canSeeTarget(session: CombatPathingSession, attacker: number, target: number): boolean {
  if (!isStealthed(session, target)) return true;
  const owner = session.world.entities.owner[attacker] ?? 0;
  const tx = fxFloorToInt(session.world.entities.posX[target] ?? 0);
  const ty = fxFloorToInt(session.world.entities.posY[target] ?? 0);
  const det = session.detectors[owner];
  if (det === undefined) return false;
  return (det[session.grid.index(tx, ty)] ?? 0) !== 0;
}

function fireAtUnit(session: CombatPathingSession, attacker: number, target: number): void {
  const e = session.world.entities;
  const stats = session.statsForSlot(attacker);
  if (stats === undefined) return;
  if (handleMercenaryStrike(session.world, attacker, target, false)) {
    markCombat(session, attacker);
    markCombat(session, target);
    return;
  }
  const dmg = commanderContact(session, attacker, target, computeDamage(session, attacker, target, false));
  e.facing[attacker] = fxAtan2(fxSub(e.posY[target] ?? 0, e.posY[attacker] ?? 0), fxSub(e.posX[target] ?? 0, e.posX[attacker] ?? 0));
  markCombat(session, attacker);
  if (stats.id === "rock_slinger") {
    releaseStone(session, attacker, target, false, dmg);
    e.cooldown[attacker] = cooldownTicks(session, stats, attacker);
    return;
  }
  const applied=damageAfterDome(session.world,attacker,target,false,dmg);
  e.hp[target] = (e.hp[target] ?? 0) - applied;
  if (applied>0) recordContact(session.world,attacker,target);
  markCombat(session, target);
  if (stats.stealthCapable) breakStealth(session, attacker);
  if (stats.ramCharge && (session.firstHitReady[attacker] ?? 0) === 1) {
    applyKnockback(session, attacker, target);
    session.firstHitReady[attacker] = 0;
  }
  e.cooldown[attacker] = cooldownTicks(session, stats, attacker);
  const killed = (e.hp[target] ?? 0) <= 0;
  if (killed) {
    killUnit(session, target);
    if (stats.damageClass === "assassin_blade") applyTwinStrike(session, attacker, target);
  }
  if (noteHeroStrike(session.world, attacker, target, killed)) applyKnockback(session, attacker, target);
  if (stats.age >= 7) commanderVolley(session, attacker, target, false, killed);
}

function fireAtBuilding(session: CombatPathingSession, attacker: number, target: number): void {
  const stats = session.statsForSlot(attacker);
  if (stats === undefined) return;
  if (handleMercenaryStrike(session.world, attacker, target, true)) {
    markCombat(session, attacker);
    return;
  }
  const dmg = commanderContact(session, attacker, target, computeDamage(session, attacker, target, true), true);
  const b = session.world.buildings;
  markCombat(session, attacker);
  if (stats.id === "rock_slinger") {
    releaseStone(session, attacker, target, true, dmg);
    session.world.entities.cooldown[attacker] = cooldownTicks(session, stats, attacker);
    return;
  }
  const applied=damageAfterDome(session.world,attacker,target,true,dmg);
  b.hp[target] = (b.hp[target] ?? 0) - applied;
  if (applied>0) recordContact(session.world,attacker,~target);
  if (stats.stealthCapable) breakStealth(session, attacker);
  if (stats.ramCharge) session.firstHitReady[attacker] = 0;
  session.world.entities.cooldown[attacker] = cooldownTicks(session, stats, attacker);
  if ((b.hp[target] ?? 0) <= 0) {
    killBuilding(session, target);
  }
  if (stats.age >= 7) commanderVolley(session, attacker, target, true, !b.alive[target]);
}

/** Resolve attacks, cooldowns, deaths, ram charges, and stealth breaks. */
export function stepCombat(world: SimWorld): void {
  const session = getCombatPathing(world);
  const e = world.entities;

  // Released projectiles stay committed even if the shooter's seat fell.
  resolveStones(session);

  for (let slot = 0; slot < e.count; slot++) {
    if (e.alive[slot] !== 1 || world.players.defeated[e.owner[slot]!]) continue;
    const stats = session.statsForSlot(slot);
    if (stats === undefined || stats.attack <= 0) continue;
    // stepAirUnits handles aircraft and gives mobile AA first refusal on
    // airborne targets. Land AA already advanced this cooldown. When no
    // aircraft was engaged, allow reduced ground damage per the matrix.
    if (stats.armorClass === "air_unit") continue;
    const mobileAa = stats.damageClass === "anti_air" && stats.armorClass !== "naval_hull";
    if (!mobileAa && e.cooldown[slot]! > 0) e.cooldown[slot] = e.cooldown[slot]! - 1;
    if ((session.stunTicks[slot] ?? 0) > 0 || (e.cooldown[slot] ?? 0) > 0) continue;
    if ((e.orderType[slot] ?? 0) >= 10 || e.orderType[slot] === ORDER_PERSIST_MOVE) continue;

    const kind = session.targetKind[slot] ?? 0;
    const target = e.orderTarget[slot] ?? -1;

    if (kind === TARGET_UNIT && target >= 0 && e.alive[target] === 1) {
      if (mobileAa && session.statsForSlot(target)?.armorClass === "air_unit") continue;
      if (!arePlayersHostile(world, e.owner[slot] ?? 0, e.owner[target] ?? 0)) continue;
      if (!canSeeTarget(session, slot, target)) continue;
      const range = attackRange(session, slot, elevationOfUnit(session, target));
      const dSq = fxDistSq(e.posX[slot] ?? 0, e.posY[slot] ?? 0, e.posX[target] ?? 0, e.posY[target] ?? 0);
      if (dSq <= BigInt(range) * BigInt(range) && dSq >= BigInt(stats.minRangeFx) * BigInt(stats.minRangeFx)) {
        fireAtUnit(session, slot, target);
        if (stats.armorClass === "light_machine" || stats.armorClass === "heavy_armor") recordFieldAction(world,slot,"fire");
      }
      continue;
    }

    if (kind === TARGET_BUILDING && target >= 0 && world.buildings.alive[target] === 1) {
      const b = world.buildings;
      if (!arePlayersHostile(world, e.owner[slot] ?? 0, b.owner[target] ?? 0)) continue;
      const def = session.buildingStats(target);
      const box = buildingBox(world, target, def?.footprintW ?? 1, def?.footprintH ?? 1);
      const x = e.posX[slot] ?? 0, y = e.posY[slot] ?? 0;
      const wall = nearestWall(box, x, y);
      const dx = wall.x - x, dy = wall.y - y;
      const range = attackRange(session, slot, session.grid.elevationAt(box.x, box.y));
      if (dx * dx + dy * dy <= range * range) {
        e.facing[slot] = fxAtan2(dy, dx);
        fireAtBuilding(session, slot, target);
        if (stats.armorClass === "light_machine" || stats.armorClass === "heavy_armor") recordFieldAction(world,slot,"fire");
      }
    }
  }

  const b = world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if (b.alive[slot] !== 1 || world.players.defeated[b.owner[slot]!]) continue;
    const stats = session.buildingStats(slot);
    if (stats === undefined || stats.buildingAttack <= 0) continue;
    if (tryGetAntiquity(world)?.economyAttached && !world.match.buildingComplete[slot]) continue;
    // The powered fire-control pass owns their cooldown, domains and low
    // power penalty. The ordinary tower pass must not produce a second hit.
    const def=session.registry.buildingsById.get(stats.id);
    if(def && getModernSim(world) && isPoweredTurret(def))continue;
    // Towers have a one-second reload, like the building combat definition.
    if ((world.tick + slot) % cooldownTicks(session, stats) !== 0) continue;
    // Towers auto-fire at the nearest visible enemy unit in range.
    let best = -1;
    let bestSq = BigInt(stats.buildingRangeFx) * BigInt(stats.buildingRangeFx) + 1n;
    const cx = fxFromInt(b.tileX[slot] ?? 0) + (fxFromInt(stats.footprintW) >> 1);
    const cy = fxFromInt(b.tileY[slot] ?? 0) + (fxFromInt(stats.footprintH) >> 1);
    for (let u = 0; u < e.count; u++) {
      if (e.alive[u] !== 1) continue;
      if (!arePlayersHostile(world, b.owner[slot] ?? 0, e.owner[u] ?? 0)) continue;
      if (isStealthed(session, u) && !canSeeTargetBuilding(session, slot, u)) continue;
      const dSq = fxDistSq(cx, cy, e.posX[u] ?? 0, e.posY[u] ?? 0);
      if (dSq <= BigInt(stats.buildingRangeFx) * BigInt(stats.buildingRangeFx) && dSq < bestSq) {
        best = u;
        bestSq = dSq;
      }
    }
    if (best >= 0) {
      let dmg = fxFromInt(stats.buildingAttack);
      const def = session.statsForSlot(best);
      if (def !== undefined) {
        dmg = fxMul(dmg, session.registry.damageMultiplierFx(stats.damageClass, def.armorClass));
      }
      const applied=damageAfterDome(world,-1,best,false,fxRoundToInt(dmg));
      e.hp[best] = (e.hp[best] ?? 0) - applied;
      if (applied>0) recordContact(world,~slot,best);
      markCombat(session, best);
      if ((e.hp[best] ?? 0) <= 0) killUnit(session, best);
    }
  }
}

function canSeeTargetBuilding(session: CombatPathingSession, buildingSlot: number, unitSlot: number): boolean {
  const owner = session.world.buildings.owner[buildingSlot] ?? 0;
  const tx = fxFloorToInt(session.world.entities.posX[unitSlot] ?? 0);
  const ty = fxFloorToInt(session.world.entities.posY[unitSlot] ?? 0);
  return (session.detectors[owner]?.[session.grid.index(tx, ty)] ?? 0) !== 0;
}
