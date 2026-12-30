/** Remove combat losses before the allocator can reuse their entity or building slots. */
import { TARGET_BUILDING, TARGET_UNIT, type CombatPathingSession } from "../pathing/session";
import { buildingBox } from "../pathing/perimeter";
import { refreshHutBlockers } from "../world/hutBlockers";
import { SiteKind, type EconomySession } from "../world/session";
import { despawnEntity, type SimWorld } from "../worldState";

function forgetTarget(world: SimWorld, slot: number, building: boolean): void {
  const { entities: e, match } = world;
  const kind = building ? TARGET_BUILDING : TARGET_UNIT;
  for (let id = 0; id < e.count; id++) {
    if (match.targetKind[id] !== kind || e.orderTarget[id] !== slot) continue;
    e.orderTarget[id] = -1;
    match.targetKind[id] = 0;
  }
  for (const shot of match.slingImpacts) {
    if (shot.building === building && shot.target === slot) shot.target = -1;
  }
}

export function killUnit(session: CombatPathingSession, slot: number): void {
  const { world, registry } = session;
  const { players, entities: e, match: m, resourceSites: sites } = world;
  if (!e.alive[slot]) return;
  const owner = e.owner[slot] ?? 0;
  session.onLoss?.(owner, false);
  const i = e.typeIndex[slot] ?? 0;
  const unit = registry.units[i] ?? registry.mercenaries[i - registry.units.length];
  players.pop[owner] = Math.max(0, (players.pop[owner] ?? 0) - (unit?.pop ?? 0));
  const site = m.assignedSite[slot] ?? -1;
  if (site >= 0) sites.gatherers[site] = Math.max(0, (sites.gatherers[site] ?? 0) - 1);
  m.assignedSite[slot] = -1;
  e.hp[slot] = 0;
  forgetTarget(world, slot, false);
  despawnEntity(world, slot);
}

export function killBuilding(session: CombatPathingSession, slot: number): void {
  const { world, registry, grid } = session;
  const { buildings: b, match: m, resourceSites: sites, players } = world;
  if (!b.alive[slot]) return;
  const owner = b.owner[slot] ?? 0;
  session.onLoss?.(owner, true);
  const def = session.buildingStats(slot);
  const box = buildingBox(world, slot, def?.footprintW ?? 1, def?.footprintH ?? 1);
  b.hp[slot] = 0;
  b.alive[slot] = 0;
  b.queueCount[slot] = 0;
  m.buildingComplete[slot] = 0;
  m.gateOpen[slot] = 0;
  m.farmSilo[slot] = -1;
  m.rallyX[slot] = m.rallyY[slot] = -1;
  if (m.ageUpBuilding[owner] === slot) m.ageUpBuilding[owner] = -1;
  players.pop[owner] = Math.max(0, (players.pop[owner] ?? 0) - (m.populated[slot] ?? 0));
  m.populated[slot] = 0;
  // Recompute so that extra housing above a lobby cap is not lost.
  let cap = 0;
  for (let i = 0; i < b.count; i++) {
    if (b.alive[i] !== 1 || b.owner[i] !== owner || !m.buildingComplete[i]) continue;
    cap += registry.buildings[b.typeIndex[i] ?? 0]?.pop_provide ?? 0;
  }
  players.popCap[owner] = m.lobbyPopCap > 0 ? Math.min(m.lobbyPopCap, cap) : cap;
  for (let j = box.y; j < box.y + box.h; j++) {
    for (let i = box.x; i < box.x + box.w; i++) {
      if (!grid.inBounds(i, j)) continue;
      const index = grid.index(i, j);
      m.occupied[index] = grid.manualBlocked[index] = 0;
      grid.gateOwner[index] = -1;
    }
  }
  const gate = grid.gates.findIndex(g => g.slot === slot);
  if (gate >= 0) grid.gates.splice(gate, 1);
  if (def?.id === "farm_plot" || def?.id === "water_well") {
    for (let i = 0; i < sites.count; i++) {
      if (m.siteOwnerFarm[i] !== slot &&
          !(m.siteKind[i] === SiteKind.Well && sites.tileX[i] === box.x && sites.tileY[i] === box.y)) continue;
      sites.alive[i] = 0;
      sites.remaining[i] = 0;
      m.siteOwnerFarm[i] = -1;
    }
  }
  // A replacement in the same slot cannot claim an earlier delivery.
  for (let i = 0; i < world.entities.count; i++) {
    if (m.dropoffSlot[i] === slot) m.dropoffSlot[i] = -1;
  }
  refreshHutBlockers(world, registry);
  forgetTarget(world, slot, true);
}

export function discardDestroyedQueues(session: EconomySession): void {
  const b = session.world.buildings;
  for (let i = 0; i < b.count; i++) {
    const queue = session.queues[i];
    if (!b.alive[i] && queue?.length) queue.length = 0;
  }
}
