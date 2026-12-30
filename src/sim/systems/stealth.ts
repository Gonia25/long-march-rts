/**
 * Revised assassin stealth: cloak until attack, 5.0s OOC re-stealth,
 * detector reveal, and the combined stepStealthAndFog tick.
 */

import { fxFloorToInt } from "../math/fixed";
import { EntityFlag, type SimWorld } from "../worldState";
import { secondsFxToTicks } from "../pathing/fxUtil";
import {
  getCombatPathing,
  isDetected,
  isStealthed,
  setStealthed,
  type CombatPathingSession,
} from "../pathing/session";
import { stepFog } from "./fog";

function enemyDetects(session: CombatPathingSession, slot: number): boolean {
  const e = session.world.entities;
  const owner = e.owner[slot] ?? 0;
  const tx = fxFloorToInt(e.posX[slot] ?? 0);
  const ty = fxFloorToInt(e.posY[slot] ?? 0);
  for (let p = 0; p < session.world.players.count; p++) {
    if (p === owner) continue;
    if (isDetected(session, p, tx, ty)) return true;
  }
  return false;
}

export function breakStealth(session: CombatPathingSession, slot: number): void {
  const stats = session.statsForSlot(slot);
  if (stats === undefined || !stats.stealthCapable) return;
  setStealthed(session, slot, false);
  session.revealed[slot] = 1;
  session.oocTicks[slot] = 0;
  if (stats.escapeBoostFx > 0) {
    session.escapeTicks[slot] = secondsFxToTicks(stats.escapeBoostFx, session.rules.ticksPerSecond);
  }
}

export function stepStealth(world: SimWorld): void {
  const session = getCombatPathing(world);
  const e = world.entities;
  for (let slot = 0; slot < e.count; slot++) {
    if (e.alive[slot] !== 1) continue;
    const stats = session.statsForSlot(slot);
    if (stats === undefined || !stats.stealthCapable) continue;

    if ((session.escapeTicks[slot] ?? 0) > 0) {
      session.escapeTicks[slot] = (session.escapeTicks[slot] ?? 0) - 1;
    }

    const detected = enemyDetects(session, slot);
    if (detected) {
      setStealthed(session, slot, false);
      session.revealed[slot] = 1;
      session.oocTicks[slot] = 0;
      continue;
    }

    if (!isStealthed(session, slot)) {
      if ((session.lastCombatTick[slot] ?? -1) === world.tick) {
        session.oocTicks[slot] = 0;
        continue;
      }
      session.oocTicks[slot] = (session.oocTicks[slot] ?? 0) + 1;
      const need = secondsFxToTicks(stats.restealthOocFx, session.rules.ticksPerSecond);
      if ((session.oocTicks[slot] ?? 0) >= need && need > 0) {
        setStealthed(session, slot, true);
        session.revealed[slot] = 0;
        e.stateFlags[slot] = (e.stateFlags[slot] ?? 0) | EntityFlag.Stealthed;
      }
    }
  }
}

/** Fog, detectors, then stealth state. */
export function stepStealthAndFog(world: SimWorld): void {
  stepFog(world);
  stepStealth(world);
}

export { isTileVisible, stepFog } from "./fog";
