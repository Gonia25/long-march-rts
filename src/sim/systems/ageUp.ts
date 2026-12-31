/**
 * Age advancement. Costs, timers, and building requirements come from ages.json.
 */

import { ageBuildingPrerequisiteAge } from "../data/agePrerequisite";
import { fxDiv, fxFromInt, type Fixed } from "../math/fixed";
import { QUEUE_SLOT_CAP } from "../world/matchState";
import { SIM_TICK_HZ } from "../world/clock";
import { endAgeReached } from "../serialization/matchRules";
import { canAfford, deductCost, syncSessionQueuesToMatch, type EconomySession, type QueueItem } from "../world/session";

function ticksPerSecondFx(): Fixed {
  return fxFromInt(SIM_TICK_HZ);
}

export function countBuildingsOfAge(session: EconomySession, playerId: number, age: number): number {
  let count = 0;
  const b = session.world.buildings;
  for (let i = 0; i < b.count; i++) {
    if (b.alive[i] !== 1) continue;
    if ((b.owner[i] ?? 0) !== playerId) continue;
    if (session.buildingComplete[i] !== 1) continue;
    const def = session.registry.buildings[b.typeIndex[i] ?? 0];
    if (def !== undefined && def.age === age) count += 1;
  }
  return count;
}

export function canAgeUp(session: EconomySession, playerId: number, buildingSlot: number): { ok: boolean; reason?: string } {
  if (session.world.players.defeated[playerId]) return {ok:false,reason:"defeated"};
  const current = session.world.players.age[playerId] ?? 0;
  if (endAgeReached(session.world, playerId)) return { ok: false, reason: "lobby end age" };
  const next = session.registry.agesById.get(current + 1);
  if (next === undefined) return { ok: false, reason: "max age" };
  const b = session.world.buildings;
  if (b.alive[buildingSlot] !== 1) return { ok: false, reason: "missing building" };
  if ((b.owner[buildingSlot] ?? 0) !== playerId) return { ok: false, reason: "not owner" };
  if (session.buildingComplete[buildingSlot] !== 1) return { ok: false, reason: "incomplete" };
  const def = session.registry.buildings[b.typeIndex[buildingSlot] ?? 0];
  if (def?.id !== "home_base") return { ok: false, reason: "age-up requires home base" };
  if (countBuildingsOfAge(session, playerId, ageBuildingPrerequisiteAge(session.registry, current)) < next.req_buildings) {
    return { ok: false, reason: "requires buildings of current age" };
  }
  if (!canAfford(session, playerId, next.cost)) return { ok: false, reason: "cannot afford" };
  const queue = session.queues[buildingSlot];
  if (!queue || queue.length >= QUEUE_SLOT_CAP) return { ok: false, reason: "queue full" };
  if ((session.ageUpBuilding[playerId] ?? -1) >= 0 || queue.some((item) => item.kind === "age")) {
    return { ok: false, reason: "already aging" };
  }
  return { ok: true };
}

export function beginAgeUp(
  session: EconomySession,
  playerId: number,
  buildingSlot: number,
): { ok: boolean; reason?: string } {
  const check = canAgeUp(session, playerId, buildingSlot);
  if (!check.ok) return check;
  const current = session.world.players.age[playerId] ?? 0;
  const next = session.registry.agesById.get(current + 1);
  if (next === undefined) return { ok: false, reason: "max age" };
  deductCost(session, playerId, next.cost);
  const item: QueueItem = {
    kind: "age",
    id: String(next.id),
    remainingFx: fxFromInt(next.research_time_s),
  };
  const queue = session.queues[buildingSlot];
  if (queue === undefined) return { ok: false, reason: "missing queue" };
  queue.unshift(item);
  session.world.buildings.queueCount[buildingSlot] = queue.length;
  session.ageUpBuilding[playerId] = buildingSlot;
  return { ok: true };
}

function processAgeCommands(session: EconomySession): void {
  const kept = [];
  for (const command of session.world.commandQueue.commands) {
    if (command.tick > session.world.tick) {
      kept.push(command);
      continue;
    }
    if (command.type === "ageUp") {
      beginAgeUp(session, command.playerId, command.buildingSlot);
      continue;
    }
    kept.push(command);
  }
  session.world.commandQueue.commands = kept;
  session.world.commandQueue.count = kept.length;
}

export function stepAgeUp(session: EconomySession, persist = true): void {
  processAgeCommands(session);
  const dt = fxDiv(fxFromInt(1), ticksPerSecondFx());
  const b = session.world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if (b.alive[slot] !== 1 || session.world.players.defeated[b.owner[slot]!]) continue;
    const queue = session.queues[slot];
    if (queue === undefined || queue.length === 0) continue;
    const head = queue[0];
    if (head === undefined || head.kind !== "age") continue;
    head.remainingFx = head.remainingFx - dt;
    if (head.remainingFx > 0) continue;
    queue.shift();
    b.queueCount[slot] = queue.length;
    const owner = b.owner[slot] ?? 0;
    const nextAge = Number(head.id);
    session.world.players.age[owner] = nextAge;
    session.ageUpBuilding[owner] = -1;
  }
  if (persist) syncSessionQueuesToMatch(session);
}
