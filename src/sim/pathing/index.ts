/**
 * Deterministic flow-field pathing, local avoidance, and friendly gates.
 */

import {
  FX_HALF_PI,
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
import type { SimWorld } from "../worldState";
import { applyLocalAvoidance, clampToSpeed, tileOf } from "./avoidance";
import { sampleFlow } from "./flowField";
import { clampWorld, fxLen, speedPerTick } from "./fxUtil";
import { stepGates } from "./gates";
import {
  ORDER_ATTACK,
  ORDER_ATTACK_MOVE,
  ORDER_HOLD,
  ORDER_MOVE,
  ORDER_NONE,
  ORDER_PERSIST_MOVE,
  STANCE_HOLD,
  STANCE_STAND_GROUND,
  getCombatPathing,
  isStealthed,
  type CombatPathingSession,
} from "./session";
import { heroSpeedFactorFx } from "../systems/heroes";
import { mercenarySpeedFactorFx } from "../systems/mercenaries";

export { attachCombatPathing, getCombatPathing, spawnCatalogBuilding, spawnCatalogUnit } from "./session";
export type { AttachCombatPathingOptions, CombatPathingDocs, CombatPathingSession } from "./session";
export { NavGrid } from "./navgrid";
export { FlowFieldCache, buildFlowField } from "./flowField";
export { loadCombatPathingRules } from "./rules";

function wrapAngle(delta: Fixed): Fixed {
  let d = delta | 0;
  while (d > FX_PI) d -= FX_PI * 2;
  while (d < -FX_PI) d += FX_PI * 2;
  return d;
}

function rearArcGoal(
  session: CombatPathingSession,
  slot: number,
  targetSlot: number,
): { x: Fixed; y: Fixed } | undefined {
  const stats = session.statsForSlot(slot);
  if (stats === undefined || stats.backstabArcDeg <= 0) return undefined;
  const e = session.world.entities;
  const facing = e.facing[targetSlot] ?? 0;
  const rear = wrapAngle(fxAdd(facing, FX_PI));
  const tx = e.posX[targetSlot] ?? 0;
  const ty = e.posY[targetSlot] ?? 0;
  const range = stats.rangeFx;
  // Place the assassin on the rear axis at melee range using integer octant steps
  // derived from the rear angle, avoiding Math.sin/cos.
  const oct = rearOctant(rear);
  const step = range;
  return {
    x: fxAdd(tx, oct.dx === 0 ? 0 : oct.dx > 0 ? step : -step),
    y: fxAdd(ty, oct.dy === 0 ? 0 : oct.dy > 0 ? step : -step),
  };
}

function rearOctant(angle: Fixed): { dx: number; dy: number } {
  const a = wrapAngle(angle);
  const eighth = (FX_PI / 8) | 0;
  if (fxAbs(a) <= eighth) return { dx: 1, dy: 0 };
  if (fxAbs(fxSub(a, FX_PI)) <= eighth || fxAbs(fxAdd(a, FX_PI)) <= eighth) return { dx: -1, dy: 0 };
  if (fxAbs(fxSub(a, FX_HALF_PI)) <= eighth) return { dx: 0, dy: 1 };
  if (fxAbs(fxAdd(a, FX_HALF_PI)) <= eighth) return { dx: 0, dy: -1 };
  if (a > 0 && a < FX_HALF_PI) return { dx: 1, dy: 1 };
  if (a > FX_HALF_PI) return { dx: -1, dy: 1 };
  if (a < 0 && a > -FX_HALF_PI) return { dx: 1, dy: -1 };
  return { dx: -1, dy: -1 };
}

function desiredGoal(session: CombatPathingSession, slot: number): { x: Fixed; y: Fixed } | undefined {
  const e = session.world.entities;
  const order = e.orderType[slot] ?? ORDER_NONE;
  if (order === ORDER_HOLD || (e.stance[slot] ?? 0) === STANCE_HOLD) return undefined;
  if ((session.stunTicks[slot] ?? 0) > 0) return undefined;

  if (order === ORDER_ATTACK) {
    const target = e.orderTarget[slot] ?? -1;
    const kind = session.targetKind[slot] ?? 0;
    if (kind === 1 && target >= 0 && e.alive[target] === 1) {
      const rear = rearArcGoal(session, slot, target);
      if (rear !== undefined && isStealthed(session, slot)) return rear;
      return { x: e.posX[target] ?? 0, y: e.posY[target] ?? 0 };
    }
    if (kind === 2 && target >= 0 && session.world.buildings.alive[target] === 1) {
      const b = session.world.buildings;
      return {
        x: fxAdd(fxFromInt(b.tileX[target] ?? 0), fxFromInt(0)),
        y: fxAdd(fxFromInt(b.tileY[target] ?? 0), fxFromInt(0)),
      };
    }
    return { x: session.lastTargetX[slot] ?? 0, y: session.lastTargetY[slot] ?? 0 };
  }

  if (order === ORDER_ATTACK_MOVE) {
    const target = e.orderTarget[slot] ?? -1;
    if (target >= 0 && e.alive[target] === 1 && (session.targetKind[slot] ?? 0) === 1) {
      return { x: e.posX[target] ?? 0, y: e.posY[target] ?? 0 };
    }
    return { x: e.orderX[slot] ?? 0, y: e.orderY[slot] ?? 0 };
  }

  if (order === ORDER_MOVE || order === ORDER_PERSIST_MOVE) {
    return { x: e.orderX[slot] ?? 0, y: e.orderY[slot] ?? 0 };
  }

  if (order >= 10) {
    return { x: e.orderX[slot] ?? 0, y: e.orderY[slot] ?? 0 };
  }

  return undefined;
}

function currentSpeed(session: CombatPathingSession, slot: number): Fixed {
  const stats = session.statsForSlot(slot);
  if (stats === undefined) return 0;
  let speed = stats.speedFx;
  const escapeLeft = session.escapeTicks[slot] ?? 0;
  if (escapeLeft > 0 && stats.escapeBoostPct > 0) {
    speed = fxAdd(speed, fxDiv(fxMul(speed, fxFromInt(stats.escapeBoostPct)), fxFromInt(100)));
  }
  speed = fxMul(speed, mercenarySpeedFactorFx(session.world, slot));
  speed = fxMul(speed, heroSpeedFactorFx(session.world, slot));
  return speed;
}

function tryStep(
  session: CombatPathingSession,
  slot: number,
  nextX: Fixed,
  nextY: Fixed,
): { x: Fixed; y: Fixed } {
  const owner = session.world.entities.owner[slot] ?? 0;
  const tx = fxFloorToInt(nextX);
  const ty = fxFloorToInt(nextY);
  if (session.grid.isWalkable(tx, ty, owner)) {
    return { x: nextX, y: nextY };
  }
  const curX = session.world.entities.posX[slot] ?? 0;
  const curY = session.world.entities.posY[slot] ?? 0;
  if (session.grid.isWalkable(fxFloorToInt(nextX), fxFloorToInt(curY), owner)) {
    return { x: nextX, y: curY };
  }
  if (session.grid.isWalkable(fxFloorToInt(curX), fxFloorToInt(nextY), owner)) {
    return { x: curX, y: nextY };
  }
  return { x: curX, y: curY };
}

/** Advance every live unit one deterministic pathing tick. */
export function stepPathing(world: SimWorld): void {
  const session = getCombatPathing(world);
  session.grid.syncFromTileMap({
    width: world.match.mapWidth,
    height: world.match.mapHeight,
    tiles: world.match.tiles,
    elevation: world.match.elevation,
    occupied: world.match.occupied,
  });
  stepGates(session);
  const e = world.entities;
  session.movedThisTick.fill(0);

  for (let slot = 0; slot < e.count; slot++) {
    if (e.alive[slot] !== 1) continue;
    if ((session.stunTicks[slot] ?? 0) > 0) {
      session.stunTicks[slot] = (session.stunTicks[slot] ?? 0) - 1;
      continue;
    }
    const stance = e.stance[slot] ?? 0;
    if (stance === STANCE_HOLD || stance === STANCE_STAND_GROUND) continue;

    const goal = desiredGoal(session, slot);
    if (goal === undefined) continue;

    const stats = session.statsForSlot(slot);
    if (stats === undefined) continue;

    const px = e.posX[slot] ?? 0;
    const py = e.posY[slot] ?? 0;
    const arriveSq = fxDistSq(px, py, goal.x, goal.y);
    const arriveRange = stats.rangeFx > 0 ? stats.rangeFx : fxFromInt(0);
    if ((e.orderType[slot] ?? 0) === ORDER_ATTACK && arriveSq <= BigInt(arriveRange) * BigInt(arriveRange)) {
      continue;
    }

    const owner = e.owner[slot] ?? 0;
    const gx = tileOf(goal.x);
    const gy = tileOf(goal.y);
    const field = session.flowCache.get(session.grid, gx, gy, owner);
    const tx = tileOf(px);
    const ty = tileOf(py);
    const flow = sampleFlow(session.grid, field, tx, ty);

    let dirX: Fixed;
    let dirY: Fixed;
    if (flow.dx === 0 && flow.dy === 0) {
      dirX = fxSub(goal.x, px);
      dirY = fxSub(goal.y, py);
    } else {
      dirX = fxFromInt(flow.dx);
      dirY = fxFromInt(flow.dy);
    }

    const len = fxLen(dirX, dirY);
    const step = speedPerTick(currentSpeed(session, slot), session.rules.ticksPerSecond);
    let vx = 0;
    let vy = 0;
    if (len > 0) {
      vx = fxDiv(fxMul(dirX, step), len);
      vy = fxDiv(fxMul(dirY, step), len);
    }

    const avoided = applyLocalAvoidance(world, slot, vx, vy);
    const clamped = clampToSpeed(avoided.x, avoided.y, step);
    const nextX = clampWorld(fxAdd(px, clamped.x), session.grid.width);
    const nextY = clampWorld(fxAdd(py, clamped.y), session.grid.height);
    const placed = tryStep(session, slot, nextX, nextY);
    if (placed.x !== px || placed.y !== py) {
      e.facing[slot] = fxAtan2(fxSub(placed.y, py), fxSub(placed.x, px));
      e.posX[slot] = placed.x;
      e.posY[slot] = placed.y;
      session.movedThisTick[slot] = 1;
      if (stats.ramCharge) session.firstHitReady[slot] = 1;
    }

    const order = e.orderType[slot] ?? 0;
    if (order === ORDER_MOVE || order === ORDER_PERSIST_MOVE) {
      const distSq = fxDistSq(e.posX[slot] ?? 0, e.posY[slot] ?? 0, goal.x, goal.y);
      if (distSq <= BigInt(fxFromInt(0) + 4096) * BigInt(fxFromInt(0) + 4096) || distSq <= BigInt(step) * BigInt(step)) {
        if (order === ORDER_PERSIST_MOVE) {
          e.orderType[slot] = ORDER_HOLD;
          e.stance[slot] = 0;
          session.persistHold[slot] = 1;
        } else {
          e.orderType[slot] = ORDER_NONE;
        }
      }
    }
  }
}
