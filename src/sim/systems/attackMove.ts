/**
 * Attack-Move leash (aggro / chase / corridor) and military Persistent Orders.
 */

import { fxDistSq, fxFromInt, type Fixed } from "../math/fixed";
import type { PlayerCommand } from "../types";
import type { SimWorld } from "../worldState";
import { arePlayersHostile } from "../serialization/matchRules";
import {
  ORDER_ATTACK,
  ORDER_ATTACK_MOVE,
  ORDER_HOLD,
  ORDER_MOVE,
  ORDER_NONE,
  ORDER_PERSIST_MOVE,
  STANCE_AGGRESSIVE,
  STANCE_HOLD,
  TARGET_BUILDING,
  TARGET_NONE,
  TARGET_UNIT,
  getCombatPathing,
  isStealthed,
  stanceFromName,
  type CombatPathingSession,
} from "../pathing/session";

function distSqToCorridor(
  px: Fixed,
  py: Fixed,
  ax: Fixed,
  ay: Fixed,
  bx: Fixed,
  by: Fixed,
): bigint {
  const abx = BigInt(bx - ax);
  const aby = BigInt(by - ay);
  const apx = BigInt(px - ax);
  const apy = BigInt(py - ay);
  const abLenSq = abx * abx + aby * aby;
  if (abLenSq === 0n) return apx * apx + apy * apy;
  let tNumer = apx * abx + apy * aby;
  if (tNumer < 0n) tNumer = 0n;
  if (tNumer > abLenSq) tNumer = abLenSq;
  const cx = BigInt(ax) + (abx * tNumer) / abLenSq;
  const cy = BigInt(ay) + (aby * tNumer) / abLenSq;
  const dx = BigInt(px) - cx;
  const dy = BigInt(py) - cy;
  return dx * dx + dy * dy;
}

function visibleEnemy(session: CombatPathingSession, observer: number, enemy: number): boolean {
  if (!isStealthed(session, enemy)) return true;
  const owner = session.world.entities.owner[observer] ?? 0;
  const tx = (session.world.entities.posX[enemy] ?? 0) >> 16;
  const ty = (session.world.entities.posY[enemy] ?? 0) >> 16;
  return (session.detectors[owner]?.[session.grid.index(tx, ty)] ?? 0) !== 0;
}

function nearestEnemyInAggro(session: CombatPathingSession, slot: number): number {
  const e = session.world.entities;
  const aggro = session.rules.attackMove.aggroRadiusFx;
  const aggroSq = BigInt(aggro) * BigInt(aggro);
  let best = -1;
  let bestSq = aggroSq + 1n;
  for (let other = 0; other < e.count; other++) {
    if (other === slot || e.alive[other] !== 1) continue;
    if (!arePlayersHostile(session.world, e.owner[slot] ?? 0, e.owner[other] ?? 0)) continue;
    if (!visibleEnemy(session, slot, other)) continue;
    const dSq = fxDistSq(e.posX[slot] ?? 0, e.posY[slot] ?? 0, e.posX[other] ?? 0, e.posY[other] ?? 0);
    if (dSq <= aggroSq && (dSq < bestSq || (dSq === bestSq && other < best))) {
      best = other;
      bestSq = dSq;
    }
  }
  return best;
}

function rememberTarget(session: CombatPathingSession, slot: number, target: number, kind: number): void {
  const e = session.world.entities;
  session.targetKind[slot] = kind;
  e.orderTarget[slot] = target;
  if (kind === TARGET_UNIT && target >= 0) {
    session.lastTargetX[slot] = e.posX[target] ?? 0;
    session.lastTargetY[slot] = e.posY[target] ?? 0;
  } else if (kind === TARGET_BUILDING && target >= 0) {
    session.lastTargetX[slot] = fxFromInt(session.world.buildings.tileX[target] ?? 0);
    session.lastTargetY[slot] = fxFromInt(session.world.buildings.tileY[target] ?? 0);
  }
}

function beginPersist(session: CombatPathingSession, slot: number): void {
  const e = session.world.entities;
  e.orderType[slot] = ORDER_PERSIST_MOVE;
  e.orderX[slot] = session.lastTargetX[slot] ?? 0;
  e.orderY[slot] = session.lastTargetY[slot] ?? 0;
  e.orderTarget[slot] = -1;
  session.targetKind[slot] = TARGET_NONE;
  session.persistHold[slot] = 0;
}

function leashBroken(session: CombatPathingSession, slot: number): boolean {
  const e = session.world.entities;
  const leash = session.rules.attackMove.chaseLeashFx;
  const corridor = session.rules.attackMove.corridorMaxFx;
  const fromEngage = fxDistSq(
    e.posX[slot] ?? 0,
    e.posY[slot] ?? 0,
    session.engageX[slot] ?? 0,
    session.engageY[slot] ?? 0,
  );
  if (fromEngage > BigInt(leash) * BigInt(leash)) return true;
  const corridorSq = distSqToCorridor(
    e.posX[slot] ?? 0,
    e.posY[slot] ?? 0,
    session.corridorX[slot] ?? 0,
    session.corridorY[slot] ?? 0,
    e.orderX[slot] ?? 0,
    e.orderY[slot] ?? 0,
  );
  return corridorSq > BigInt(corridor) * BigInt(corridor);
}

function applyCommand(session: CombatPathingSession, command: PlayerCommand): void {
  const e = session.world.entities;
  switch (command.type) {
    case "move":
      for (const id of command.entityIds) {
        if (e.alive[id] !== 1 || (e.owner[id] ?? 0) !== command.playerId) continue;
        e.orderType[id] = ORDER_MOVE;
        e.orderX[id] = command.x;
        e.orderY[id] = command.y;
        e.orderTarget[id] = -1;
        session.targetKind[id] = TARGET_NONE;
        session.persistHold[id] = 0;
      }
      break;
    case "attack":
      for (const id of command.entityIds) {
        if (e.alive[id] !== 1 || (e.owner[id] ?? 0) !== command.playerId) continue;
        e.orderType[id] = ORDER_ATTACK;
        rememberTarget(session, id, command.targetId, command.targetKind === "building" ? TARGET_BUILDING : TARGET_UNIT);
        session.engageX[id] = e.posX[id] ?? 0;
        session.engageY[id] = e.posY[id] ?? 0;
      }
      break;
    case "attackMove":
      for (const id of command.entityIds) {
        if (e.alive[id] !== 1 || (e.owner[id] ?? 0) !== command.playerId) continue;
        e.orderType[id] = ORDER_ATTACK_MOVE;
        e.orderX[id] = command.x;
        e.orderY[id] = command.y;
        e.orderTarget[id] = -1;
        session.targetKind[id] = TARGET_NONE;
        session.corridorX[id] = e.posX[id] ?? 0;
        session.corridorY[id] = e.posY[id] ?? 0;
        session.persistHold[id] = 0;
      }
      break;
    case "stop":
      for (const id of command.entityIds) {
        if (e.alive[id] !== 1) continue;
        e.orderType[id] = ORDER_NONE;
        e.orderTarget[id] = -1;
        session.targetKind[id] = TARGET_NONE;
      }
      break;
    case "holdPosition":
      for (const id of command.entityIds) {
        if (e.alive[id] !== 1) continue;
        e.orderType[id] = ORDER_HOLD;
        e.stance[id] = STANCE_HOLD;
        e.orderTarget[id] = -1;
      }
      break;
    case "stance":
      for (const id of command.entityIds) {
        if (e.alive[id] !== 1) continue;
        e.stance[id] = stanceFromName(command.stance);
      }
      break;
    default:
      break;
  }
}

export function applyQueuedCommands(world: SimWorld): void {
  const session = getCombatPathing(world);
  const queue = world.commandQueue;
  for (const command of queue.commands) {
    if (command.tick <= world.tick) applyCommand(session, command);
  }
  queue.commands = queue.commands.filter((c) => c.tick > world.tick);
  queue.count = queue.commands.length;
}

function targetAlive(session: CombatPathingSession, slot: number): boolean {
  const kind = session.targetKind[slot] ?? 0;
  const target = session.world.entities.orderTarget[slot] ?? -1;
  if (kind === TARGET_UNIT) return target >= 0 && session.world.entities.alive[target] === 1;
  if (kind === TARGET_BUILDING) return target >= 0 && session.world.buildings.alive[target] === 1;
  return false;
}

/** Acquire, leash, persist, and refresh military orders. */
export function stepAttackMove(world: SimWorld): void {
  const session = getCombatPathing(world);
  applyQueuedCommands(world);
  const e = world.entities;

  for (let slot = 0; slot < e.count; slot++) {
    if (e.alive[slot] !== 1) continue;
    const stats = session.statsForSlot(slot);
    if (stats === undefined) continue;
    const order = e.orderType[slot] ?? ORDER_NONE;
    const stance = e.stance[slot] ?? STANCE_AGGRESSIVE;

    if (order === ORDER_ATTACK) {
      if (targetAlive(session, slot)) {
        const target = e.orderTarget[slot] ?? -1;
        if ((session.targetKind[slot] ?? 0) === TARGET_UNIT) {
          session.lastTargetX[slot] = e.posX[target] ?? 0;
          session.lastTargetY[slot] = e.posY[target] ?? 0;
        }
      } else if ((session.lastTargetX[slot] ?? 0) !== 0 || (session.lastTargetY[slot] ?? 0) !== 0) {
        beginPersist(session, slot);
      }
      continue;
    }

    if (order === ORDER_PERSIST_MOVE) {
      continue;
    }

    if ((session.persistHold[slot] ?? 0) === 1 || order === ORDER_HOLD || stance === STANCE_AGGRESSIVE) {
      const enemy = nearestEnemyInAggro(session, slot);
      if (enemy >= 0 && (order === ORDER_HOLD || (session.persistHold[slot] ?? 0) === 1 || order === ORDER_NONE)) {
        e.orderType[slot] = ORDER_ATTACK;
        rememberTarget(session, slot, enemy, TARGET_UNIT);
        session.engageX[slot] = e.posX[slot] ?? 0;
        session.engageY[slot] = e.posY[slot] ?? 0;
        continue;
      }
    }

    if (order === ORDER_ATTACK_MOVE) {
      const current = e.orderTarget[slot] ?? -1;
      if (current >= 0 && e.alive[current] === 1 && (session.targetKind[slot] ?? 0) === TARGET_UNIT) {
        session.lastTargetX[slot] = e.posX[current] ?? 0;
        session.lastTargetY[slot] = e.posY[current] ?? 0;
        if (leashBroken(session, slot)) {
          e.orderTarget[slot] = -1;
          session.targetKind[slot] = TARGET_NONE;
        }
        continue;
      }
      if (current >= 0 && e.alive[current] !== 1) {
        e.orderTarget[slot] = -1;
        session.targetKind[slot] = TARGET_NONE;
      }
      const enemy = nearestEnemyInAggro(session, slot);
      if (enemy >= 0) {
        rememberTarget(session, slot, enemy, TARGET_UNIT);
        session.engageX[slot] = e.posX[slot] ?? 0;
        session.engageY[slot] = e.posY[slot] ?? 0;
      }
    }
  }
}
