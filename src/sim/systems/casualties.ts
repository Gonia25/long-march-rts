/** Remove combat losses before the allocator can reuse their entity or building slots. */
import { TARGET_BUILDING, TARGET_UNIT, tryGetCombatPathing, type CombatPathingSession } from "../pathing/session";
import { buildingBox } from "../pathing/perimeter";
import { embarked, fortTarget, NavalOrder } from "../world/navalOrders";
import { refreshHutBlockers } from "../world/hutBlockers";
import { rebindGranaryFarms } from "../world/granaries";
import { OrderKind, SiteKind, type EconomySession } from "../world/session";
import { usesHomeOrdersRules } from "../serialization/matchRules";
import { clearResidentRelease } from "./homeResidents";
import { BuildingFlag, EntityFlag, despawnEntity, type SimWorld } from "../worldState";

export function forgetTarget(world: SimWorld, slot: number, building: boolean): void {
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
  if (unit?.upgrade_line === "naval_transport") {
    for (let id = 0; id < e.count; id++) {
      if (e.orderTarget[id] !== slot) continue;
      if (embarked(e, id)) {
        // Restore the occupant for normal loss accounting exactly once.
        e.alive[id] = 1;
        e.orderType[id] = 0;
        e.orderTarget[id] = -1;
        killUnit(session, id);
      } else if (e.orderType[id] === NavalOrder.Embark) {
        e.orderType[id] = 0;
        e.orderTarget[id] = -1;
        e.stateFlags[id] = e.stateFlags[id]! | EntityFlag.Idle;
      }
    }
  }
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
  if(def && registry.buildingsById.get(def.id)?.function.startsWith("Garrisonable")){
    const e=world.entities;
    for(let i=0;i<e.count;i++){
      if(embarked(e,i) && e.orderTarget[i]===fortTarget(slot)){
        e.alive[i]=1;
        e.orderType[i]=OrderKind.None;
        e.orderTarget[i]=-1;
        killUnit(session,i);
      }else if(e.alive[i] && e.orderType[i]===OrderKind.Populate && e.orderTarget[i]===slot){
        e.orderType[i]=OrderKind.None;
        e.orderTarget[i]=-1;
        e.stateFlags[i]=e.stateFlags[i]! | EntityFlag.Idle;
      }
    }
  }
  if(def?.id==="home_base"){
    b.stateFlags[slot]=b.stateFlags[slot]!&~BuildingFlag.AutoGather;
    clearResidentRelease(world,slot);
    const e=world.entities;
    for(let i=0;i<e.count;i++){
      if(embarked(e,i) && e.orderTarget[i]===fortTarget(slot) && (e.stateFlags[i]!&EntityFlag.HomeResident)){
        // The aggregate populated count below already accounts for this resident.
        e.hp[i]=0; e.orderType[i]=OrderKind.None; e.orderTarget[i]=-1;
        m.carryAmount[i]=0; m.carryResource[i]=-1; despawnEntity(world,i);
      }else if(usesHomeOrdersRules(world) && e.alive[i] && e.orderType[i]===OrderKind.Populate && e.orderTarget[i]===slot){
        // An inbound civilian is not a resident yet; never send it into a
        // new construction that might reuse the destroyed Home Base slot.
        e.orderType[i]=OrderKind.None; e.orderTarget[i]=-1;
        e.orderX[i]=e.posX[i]!; e.orderY[i]=e.posY[i]!;
        e.stateFlags[i]=e.stateFlags[i]!|EntityFlag.Idle;
      }
    }
  }
  const box = buildingBox(world, slot, def?.footprintW ?? 1, def?.footprintH ?? 1);
  b.hp[slot] = 0;
  b.alive[slot] = 0;
  b.queueCount[slot] = 0;
  m.buildingComplete[slot] = 0;
  m.gateOpen[slot] = 0;
  m.farmSilo[slot] = -1;
  if(def?.id==="granary_silo")rebindGranaryFarms(world,registry,owner);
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
  // A replacement in the same slot cannot claim an earlier delivery,
  // construction, or Populate order intended for the destroyed building.
  const e=world.entities;
  for (let i = 0; i < e.count; i++) {
    if (m.dropoffSlot[i] === slot) m.dropoffSlot[i] = -1;
    if (e.orderType[i] === NavalOrder.FishDropoff && e.orderTarget[i] === slot) {
      e.orderTarget[i] = -1;
    }
    if(m.buildTarget[i]===slot){
      m.buildTarget[i]=-1;
      // Preserve Build state so normal nearest-reachable auto-continue
      // can find an actual nearby unfinished foundation on the next tick.
      if(e.orderType[i]===OrderKind.Build && e.orderTarget[i]===slot)e.orderTarget[i]=-1;
    }
    if(e.alive[i] && e.orderType[i]===OrderKind.Populate && e.orderTarget[i]===slot){
      e.orderType[i]=OrderKind.None;
      e.orderTarget[i]=-1;
      e.orderX[i]=e.posX[i]!;
      e.orderY[i]=e.posY[i]!;
      e.stateFlags[i]=e.stateFlags[i]! | EntityFlag.Idle;
    }
  }
  refreshHutBlockers(world, registry);
  forgetTarget(world, slot, true);
}

/** Optional systems can also run in a standalone economy fixture with
 * no attached combat session. Live losses always use the full pipeline. */
export function resolveLoss(world: SimWorld, slot: number, building: boolean): void {
  const combat = tryGetCombatPathing(world);
  if (combat) {
    if (building) killBuilding(combat, slot);
    else killUnit(combat, slot);
  } else if (building) {
    world.buildings.hp[slot] = world.buildings.alive[slot] = 0;
  } else {
    world.entities.hp[slot] = 0;
    despawnEntity(world, slot);
  }
}

export function discardDestroyedQueues(session: EconomySession): void {
  const b = session.world.buildings;
  for (let i = 0; i < b.count; i++) {
    const queue = session.queues[i];
    if (!b.alive[i] && queue?.length) queue.length = 0;
  }
}
