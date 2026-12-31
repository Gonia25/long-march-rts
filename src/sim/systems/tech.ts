import { refreshResearch } from "./advancement";
/**
 * Technology research. Age 1–3 Copper+Food eco techs and later ages share this path.
 * Costs and timers come from technologies.json.
 */

import { fxDiv, fxFromInt, type Fixed } from "../math/fixed";
import { QUEUE_SLOT_CAP } from "../world/matchState";
import { SIM_TICK_HZ } from "../world/clock";
import { canAfford, deductCost, syncSessionQueuesToMatch, type EconomySession, type QueueItem } from "../world/session";

function ticksPerSecondFx(): Fixed {
  return fxFromInt(SIM_TICK_HZ);
}

export function canResearch(
  session: EconomySession,
  playerId: number,
  buildingSlot: number,
  techId: string,
): { ok: boolean; reason?: string } {
  if (session.world.players.defeated[playerId]) return {ok:false,reason:"defeated"};
  const tech = session.registry.technologiesById.get(techId);
  if (tech === undefined) return { ok: false, reason: "unknown tech" };
  const b = session.world.buildings;
  if (b.alive[buildingSlot] !== 1) return { ok: false, reason: "missing building" };
  if ((b.owner[buildingSlot] ?? 0) !== playerId) return { ok: false, reason: "not owner" };
  if (session.buildingComplete[buildingSlot] !== 1) return { ok: false, reason: "incomplete" };
  const building = session.registry.buildings[b.typeIndex[buildingSlot] ?? 0];
  if (building === undefined || building.id !== tech.building_id) {
    return { ok: false, reason: "wrong building" };
  }
  if (tech.age > (session.world.players.age[playerId] ?? 0)) return { ok: false, reason: "age too low" };
  if (session.researched[playerId]?.has(techId) === true) return { ok: false, reason: "already researched" };
  const queue = session.queues[buildingSlot];
  if (!queue || queue.length >= QUEUE_SLOT_CAP) return { ok: false, reason: "queue full" };
  for (let i = 0; i < b.count; i++) {
    if (b.alive[i] !== 1 || b.owner[i] !== playerId) continue;
    if (session.queues[i]?.some((item) => item.kind === "tech" && item.id === techId)) {
      return { ok: false, reason: "already researching" };
    }
  }
  if (!canAfford(session, playerId, tech.cost)) return { ok: false, reason: "cannot afford" };
  return { ok: true };
}

export function beginResearch(
  session: EconomySession,
  playerId: number,
  buildingSlot: number,
  techId: string,
): { ok: boolean; reason?: string } {
  const check = canResearch(session, playerId, buildingSlot, techId);
  if (!check.ok) return check;
  const tech = session.registry.technologiesById.get(techId);
  if (tech === undefined) return { ok: false, reason: "unknown tech" };
  deductCost(session, playerId, tech.cost);
  const item: QueueItem = { kind: "tech", id: techId, remainingFx: tech.researchTimeFx };
  const queue = session.queues[buildingSlot];
  if (queue === undefined) return { ok: false, reason: "missing queue" };
  queue.push(item);
  session.world.buildings.queueCount[buildingSlot] = queue.length;
  return { ok: true };
}

function processResearchCommands(session: EconomySession): void {
  const kept = [];
  for (const command of session.world.commandQueue.commands) {
    if (command.tick > session.world.tick) {
      kept.push(command);
      continue;
    }
    if (command.type === "research") {
      beginResearch(session, command.playerId, command.buildingSlot, command.techId);
      continue;
    }
    kept.push(command);
  }
  session.world.commandQueue.commands = kept;
  session.world.commandQueue.count = kept.length;
}

export function stepTech(session: EconomySession, persist = true): void {
  processResearchCommands(session);
  const dt = fxDiv(fxFromInt(1), ticksPerSecondFx());
  const b = session.world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if (b.alive[slot] !== 1 || session.world.players.defeated[b.owner[slot]!]) continue;
    const queue = session.queues[slot];
    if (queue === undefined || queue.length === 0) continue;
    const head = queue[0];
    if (head === undefined || head.kind !== "tech") continue;
    head.remainingFx = head.remainingFx - dt;
    if (head.remainingFx > 0) continue;
    queue.shift();
    b.queueCount[slot] = queue.length;
    const owner = b.owner[slot] ?? 0;
    session.researched[owner]?.add(head.id);
    refreshResearch(session,owner,head.id);
  }
  if (persist) syncSessionQueuesToMatch(session);
}

/** Age 1–3 economy techs whose costs include Copper and Food, loaded from data. */
export function age1to3CopperFoodEcoTechs(session: EconomySession): string[] {
  return session.registry.technologies
    .filter((tech) => tech.age >= 1 && tech.age <= 3 && tech.category === "economy")
    .filter((tech) => tech.cost.copper > 0 && tech.cost.food > 0)
    .map((tech) => tech.id);
}
