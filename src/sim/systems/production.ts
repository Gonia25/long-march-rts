/**
 * Construction, Multi-build / wall foundations, Auto-Continue Building, and unit queues.
 */

import {
  fxAdd,
  fxDistSq,
  fxDistSqLessOrEqual,
  fxDiv,
  fxFloorToInt,
  fxFromInt,
  type Fixed,
} from "../math/fixed";
import { EntityFlag, spawnEntity } from "../worldState";
import { SIM_TICK_HZ } from "../world/clock";
import { autoContinueRadiusFx, parseFootprint, unitDefAt, unitTypeIndex } from "../world/dataAccess";
import {
  completeBuilding,
  nearestFootprintTile,
  placeBuildingFoundation,
  placeWallLine,
  type TilePoint,
} from "../world/placement";
import {
  OrderKind,
  canAfford,
  deductCost,
  isCivilian,
  syncSessionQueuesToMatch,
  type EconomySession,
  type QueueItem,
} from "../world/session";
import { tryGetCombatPathing } from "../pathing/session";
import { attachAntiquity } from "./morale";

function ticksPerSecondFx(): Fixed {
  return fxFromInt(SIM_TICK_HZ);
}

function moveToward(session: EconomySession, entitySlot: number, targetX: Fixed, targetY: Fixed): boolean {
  const e = session.world.entities;
  const x = e.posX[entitySlot] ?? 0;
  const y = e.posY[entitySlot] ?? 0;
  const arrive = fxFromInt(1);
  if (fxDistSqLessOrEqual(fxDistSq(x, y, targetX, targetY), arrive)) {
    e.posX[entitySlot] = targetX;
    e.posY[entitySlot] = targetY;
    return true;
  }
  if (tryGetCombatPathing(session.world) !== undefined) {
    e.orderX[entitySlot] = targetX;
    e.orderY[entitySlot] = targetY;
    return false;
  }
  const def = unitDefAt(session.registry, e.typeIndex[entitySlot] ?? 0);
  const step = fxDiv(def.speedTilesFx, ticksPerSecondFx());
  const dx = targetX - x;
  const dy = targetY - y;
  e.posX[entitySlot] = dx === 0 ? x : dx > 0 ? (x + step > targetX ? targetX : x + step) : x - step < targetX ? targetX : x - step;
  e.posY[entitySlot] = dy === 0 ? y : dy > 0 ? (y + step > targetY ? targetY : y + step) : y - step < targetY ? targetY : y - step;
  return fxDistSqLessOrEqual(
    fxDistSq(e.posX[entitySlot] ?? 0, e.posY[entitySlot] ?? 0, targetX, targetY),
    arrive,
  );
}

function unfinishedFriendly(session: EconomySession, playerId: number, slot: number): boolean {
  const b = session.world.buildings;
  if (b.alive[slot] !== 1) return false;
  if ((b.owner[slot] ?? 0) !== playerId) return false;
  return session.buildingComplete[slot] !== 1;
}

export function assignBuild(session: EconomySession, entitySlot: number, buildingSlot: number): boolean {
  if (!isCivilian(session, entitySlot)) return false;
  if (!unfinishedFriendly(session, session.world.entities.owner[entitySlot] ?? 0, buildingSlot)) return false;
  session.buildTarget[entitySlot] = buildingSlot;
  session.world.entities.orderType[entitySlot] = OrderKind.Build;
  session.world.entities.orderTarget[entitySlot] = buildingSlot;
  session.world.entities.stateFlags[entitySlot] =
    (session.world.entities.stateFlags[entitySlot] ?? 0) & ~EntityFlag.Idle;
  return true;
}

function findNearestUnfinished(
  session: EconomySession,
  entitySlot: number,
  excludeSlot: number,
): number {
  const radius = autoContinueRadiusFx(session.registry);
  const owner = session.world.entities.owner[entitySlot] ?? 0;
  const x = session.world.entities.posX[entitySlot] ?? 0;
  const y = session.world.entities.posY[entitySlot] ?? 0;
  let best = -1;
  let bestDist = -1n;
  const b = session.world.buildings;
  for (let i = 0; i < b.count; i++) {
    if (i === excludeSlot) continue;
    if (!unfinishedFriendly(session, owner, i)) continue;
    const nearest = nearestFootprintTile(session, i, fxFloorToInt(x), fxFloorToInt(y));
    const dist = fxDistSq(x, y, fxFromInt(nearest.x), fxFromInt(nearest.y));
    if (!fxDistSqLessOrEqual(dist, radius)) continue;
    if (best < 0 || dist < bestDist) {
      best = i;
      bestDist = dist;
    }
  }
  return best;
}

function buildersOn(session: EconomySession, buildingSlot: number): number {
  let count = 0;
  const e = session.world.entities;
  for (let i = 0; i < e.count; i++) {
    if (e.alive[i] !== 1) continue;
    if ((e.orderType[i] ?? 0) !== OrderKind.Build) continue;
    if ((session.buildTarget[i] ?? -1) !== buildingSlot) continue;
    const nearest = nearestFootprintTile(session, buildingSlot, fxFloorToInt(e.posX[i] ?? 0), fxFloorToInt(e.posY[i] ?? 0));
    if (
      fxDistSqLessOrEqual(
        fxDistSq(e.posX[i] ?? 0, e.posY[i] ?? 0, fxFromInt(nearest.x), fxFromInt(nearest.y)),
        fxFromInt(1),
      )
    ) {
      count += 1;
    }
  }
  return count;
}

function processBuildCommands(session: EconomySession): void {
  const kept = [];
  for (const command of session.world.commandQueue.commands) {
    if (command.type === "build") {
      const tileX = fxFloorToInt(command.x);
      const tileY = fxFloorToInt(command.y);
      if (command.buildingId === "stone_wall" && command.entityIds.length > 0) {
        const start: TilePoint = { x: tileX, y: tileY };
        const end: TilePoint = { x: tileX, y: tileY };
        const placed = placeWallLine(session, command.playerId, start, end);
        const first = placed.slots[0];
        if (first !== undefined) {
          for (const id of command.entityIds) assignBuild(session, id, first);
        }
      } else {
        const placed = placeBuildingFoundation(session, command.playerId, command.buildingId, tileX, tileY);
        if (placed.ok && placed.slot !== undefined) {
          for (const id of command.entityIds) assignBuild(session, id, placed.slot);
        }
      }
      continue;
    }
    if (command.type === "train") {
      enqueueTrain(session, command.playerId, command.buildingSlot, command.unitId);
      continue;
    }
    kept.push(command);
  }
  session.world.commandQueue.commands = kept;
  session.world.commandQueue.count = kept.length;
}

export function enqueueTrain(
  session: EconomySession,
  playerId: number,
  buildingSlot: number,
  unitId: string,
): { ok: boolean; reason?: string } {
  const b = session.world.buildings;
  if (b.alive[buildingSlot] !== 1) return { ok: false, reason: "missing building" };
  if ((b.owner[buildingSlot] ?? 0) !== playerId) return { ok: false, reason: "not owner" };
  if (session.buildingComplete[buildingSlot] !== 1) return { ok: false, reason: "incomplete" };
  const building = session.registry.buildings[b.typeIndex[buildingSlot] ?? 0];
  const unit = session.registry.unitsById.get(unitId);
  if (building === undefined && unit === undefined) return { ok: false, reason: "unknown content" };
  if (unit === undefined && session.registry.mercenariesById.has(unitId)) {
    const merc = session.registry.mercenariesById.get(unitId);
    if (merc === undefined) return { ok: false, reason: "unknown content" };
    if (building === undefined || building.id !== "mercenary_guild") return { ok: false, reason: "wrong building" };
    const age = session.world.players.age[playerId] ?? 0;
    if (merc.unlock_age > age || merc.obsolete_age <= age) return { ok: false, reason: "age too low" };
    const pop = session.world.players.pop[playerId] ?? 0;
    const cap = session.world.players.popCap[playerId] ?? 0;
    if (pop + merc.pop > cap) return { ok: false, reason: "pop cap" };
    if (!canAfford(session, playerId, merc.cost)) return { ok: false, reason: "cannot afford" };
    deductCost(session, playerId, merc.cost);
    const item: QueueItem = { kind: "unit", id: unitId, remainingFx: merc.trainTimeFx };
    const queue = session.queues[buildingSlot];
    if (queue === undefined) return { ok: false, reason: "missing queue" };
    queue.push(item);
    b.queueCount[buildingSlot] = queue.length;
    return { ok: true };
  }
  if (building === undefined || unit === undefined) return { ok: false, reason: "unknown content" };
  if (unit.building_id !== building.id) return { ok: false, reason: "wrong building" };
  if (unit.age > (session.world.players.age[playerId] ?? 0)) return { ok: false, reason: "age too low" };
  const pop = session.world.players.pop[playerId] ?? 0;
  const cap = session.world.players.popCap[playerId] ?? 0;
  if (pop + unit.pop > cap) return { ok: false, reason: "pop cap" };
  if (!canAfford(session, playerId, unit.cost)) return { ok: false, reason: "cannot afford" };
  deductCost(session, playerId, unit.cost);
  const item: QueueItem = { kind: "unit", id: unitId, remainingFx: unit.trainTimeFx };
  const queue = session.queues[buildingSlot];
  if (queue === undefined) return { ok: false, reason: "missing queue" };
  queue.push(item);
  b.queueCount[buildingSlot] = queue.length;
  return { ok: true };
}

function spawnTrainedUnit(session: EconomySession, buildingSlot: number, unitId: string): void {
  const merc = session.registry.mercenariesById.get(unitId);
  if (merc !== undefined) {
    if (tryGetCombatPathing(session.world) === undefined) return;
    attachAntiquity(session.world, session.registry);
    const owner = session.world.buildings.owner[buildingSlot] ?? 0;
    const mercIndex = session.registry.mercenaries.findIndex((entry) => entry.id === unitId);
    const slot = spawnEntity(session.world, {
      owner,
      typeIndex: session.registry.units.length + mercIndex,
      kind: 1,
      x: fxFromInt(session.world.buildings.tileX[buildingSlot] ?? 0),
      y: fxFromInt((session.world.buildings.tileY[buildingSlot] ?? 0) + 3),
      facing: 0,
      hp: merc.hp,
    });
    if (slot >= 0) {
      session.world.players.pop[owner] = (session.world.players.pop[owner] ?? 0) + merc.pop;
      const combat = tryGetCombatPathing(session.world);
      if (combat !== undefined) combat.entityContentId[slot] = unitId;
      if (merc.armor_class === "stealth_bio") {
        session.world.entities.stateFlags[slot] =
          (session.world.entities.stateFlags[slot] ?? 0) | EntityFlag.Stealthed;
      }
    }
    return;
  }
  const unit = session.registry.unitsById.get(unitId);
  if (unit === undefined) return;
  const owner = session.world.buildings.owner[buildingSlot] ?? 0;
  const nearest = nearestFootprintTile(
    session,
    buildingSlot,
    session.world.buildings.tileX[buildingSlot] ?? 0,
    (session.world.buildings.tileY[buildingSlot] ?? 0) + parseFootprint(
      session.registry.buildings[session.world.buildings.typeIndex[buildingSlot] ?? 0]?.footprint ?? "1x1",
    ).h,
  );
  const slot = spawnEntity(session.world, {
    owner,
    typeIndex: unitTypeIndex(session.registry, unitId),
    kind: 0,
    x: fxFromInt(nearest.x),
    y: fxFromInt(nearest.y + 1),
    facing: 0,
    hp: unit.hp,
  });
  if (slot >= 0) {
    session.world.players.pop[owner] = (session.world.players.pop[owner] ?? 0) + unit.pop;
  }
}

function stepConstruction(session: EconomySession): void {
  const e = session.world.entities;
  for (let i = 0; i < e.count; i++) {
    if (e.alive[i] !== 1) continue;
    if (!isCivilian(session, i)) continue;
    if ((e.orderType[i] ?? 0) !== OrderKind.Build) continue;
    const target = session.buildTarget[i] ?? -1;
    if (target < 0 || !unfinishedFriendly(session, e.owner[i] ?? 0, target)) {
      const next = findNearestUnfinished(session, i, target);
      if (next >= 0) {
        assignBuild(session, i, next);
      } else {
        e.orderType[i] = OrderKind.None;
        e.stateFlags[i] = (e.stateFlags[i] ?? 0) | EntityFlag.Idle;
        session.buildTarget[i] = -1;
      }
      continue;
    }
    const nearest = nearestFootprintTile(
      session,
      target,
      fxFloorToInt(e.posX[i] ?? 0),
      fxFloorToInt(e.posY[i] ?? 0),
    );
    moveToward(session, i, fxFromInt(nearest.x), fxFromInt(nearest.y));
  }

  const b = session.world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if (b.alive[slot] !== 1) continue;
    if (session.buildingComplete[slot] === 1) continue;
    const builders = buildersOn(session, slot);
    if (builders <= 0) continue;
    const def = session.registry.buildings[b.typeIndex[slot] ?? 0];
    if (def === undefined) continue;
    const totalTicks = def.build_time_s * SIM_TICK_HZ;
    const progressPerTick = fxDiv(fxFromInt(builders), fxFromInt(totalTicks));
    b.buildProgress[slot] = fxAdd(b.buildProgress[slot] ?? 0, progressPerTick);
    if ((b.buildProgress[slot] ?? 0) >= fxFromInt(1)) {
      completeBuilding(session, slot);
      for (let i = 0; i < e.count; i++) {
        if (e.alive[i] !== 1) continue;
        if ((session.buildTarget[i] ?? -1) !== slot) continue;
        const next = findNearestUnfinished(session, i, slot);
        if (next >= 0) assignBuild(session, i, next);
        else {
          e.orderType[i] = OrderKind.None;
          e.stateFlags[i] = (e.stateFlags[i] ?? 0) | EntityFlag.Idle;
          session.buildTarget[i] = -1;
        }
      }
    }
  }
}

function stepQueues(session: EconomySession): void {
  const b = session.world.buildings;
  const dt = fxDiv(fxFromInt(1), ticksPerSecondFx());
  for (let slot = 0; slot < b.count; slot++) {
    if (b.alive[slot] !== 1) continue;
    if (session.buildingComplete[slot] !== 1) continue;
    const queue = session.queues[slot];
    if (queue === undefined || queue.length === 0) continue;
    const head = queue[0];
    if (head === undefined || head.kind !== "unit") continue;
    head.remainingFx = head.remainingFx - dt;
    if (head.remainingFx <= 0) {
      queue.shift();
      b.queueCount[slot] = queue.length;
      spawnTrainedUnit(session, slot, head.id);
    }
  }
}

export function stepProduction(session: EconomySession): void {
  processBuildCommands(session);
  stepConstruction(session);
  stepQueues(session);
  syncSessionQueuesToMatch(session);
}
