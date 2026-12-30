/**
 * Gathering, drop-off bonuses, site caps, populate, and Persistent Gather Orders.
 */

import {
  fxAdd,
  fxDistSq,
  fxDistSqLessOrEqual,
  fxDiv,
  fxFloorToInt,
  fxFromInt,
  fxMul,
  type Fixed,
} from "../math/fixed";
import { EntityFlag } from "../worldState";
import { SIM_TICK_HZ } from "../world/clock";
import {
  farmWorkersPerPlot,
  homeBaseBonusPctPerCivilian,
  homeBasePopulateCap,
  parsePercentBonusFx,
  persistentGatherRadiusFx,
  resourceTypeAt,
  unitDefAt,
  wellCivilianCap,
} from "../world/dataAccess";
import { nearestFootprintTile } from "../world/placement";
import {
  OrderKind,
  SiteKind,
  addStock,
  isCivilian,
  playerHasTech,
  type EconomySession,
} from "../world/session";
import { tryGetCombatPathing } from "../pathing/session";

export interface AssignResult {
  ok: boolean;
  reason?: string;
}

function ticksPerSecondFx(): Fixed {
  return fxFromInt(SIM_TICK_HZ);
}

function civilianSpeedFx(session: EconomySession, entitySlot: number): Fixed {
  const def = unitDefAt(session.registry, session.world.entities.typeIndex[entitySlot] ?? 0);
  return def.speedTilesFx;
}

function moveToward(session: EconomySession, entitySlot: number, targetX: Fixed, targetY: Fixed): boolean {
  const e = session.world.entities;
  const x = e.posX[entitySlot] ?? 0;
  const y = e.posY[entitySlot] ?? 0;
  const distSq = fxDistSq(x, y, targetX, targetY);
  const arrive = fxFromInt(1);
  if (fxDistSqLessOrEqual(distSq, arrive)) {
    e.posX[entitySlot] = targetX;
    e.posY[entitySlot] = targetY;
    return true;
  }
  if (tryGetCombatPathing(session.world) !== undefined) {
    e.orderX[entitySlot] = targetX;
    e.orderY[entitySlot] = targetY;
    return false;
  }
  const speed = civilianSpeedFx(session, entitySlot);
  const step = fxDiv(speed, ticksPerSecondFx());
  const dx = targetX - x;
  const dy = targetY - y;
  const ax = dx < 0 ? -dx : dx;
  const ay = dy < 0 ? -dy : dy;
  if (ax >= ay) {
    const dir = dx < 0 ? -1 : 1;
    const nx = x + dir * step;
    e.posX[entitySlot] = dir > 0 ? (nx > targetX ? targetX : nx) : nx < targetX ? targetX : nx;
    if (ay > 0) {
      const yStep = fxMul(step, fxDiv(fxFromInt(ay > ax ? ax : ay), fxFromInt(ax === 0 ? 1 : ax)));
      const yDir = dy < 0 ? -1 : 1;
      const ny = y + yDir * yStep;
      e.posY[entitySlot] = yDir > 0 ? (ny > targetY ? targetY : ny) : ny < targetY ? targetY : ny;
    }
  } else {
    const dir = dy < 0 ? -1 : 1;
    const ny = y + dir * step;
    e.posY[entitySlot] = dir > 0 ? (ny > targetY ? targetY : ny) : ny < targetY ? targetY : ny;
    if (ax > 0) {
      const xStep = fxMul(step, fxDiv(fxFromInt(ax), fxFromInt(ay === 0 ? 1 : ay)));
      const xDir = dx < 0 ? -1 : 1;
      const nx = x + xDir * xStep;
      e.posX[entitySlot] = xDir > 0 ? (nx > targetX ? targetX : nx) : nx < targetX ? targetX : nx;
    }
  }
  return fxDistSqLessOrEqual(
    fxDistSq(e.posX[entitySlot] ?? 0, e.posY[entitySlot] ?? 0, targetX, targetY),
    arrive,
  );
}

export function siteCivilianCap(session: EconomySession, siteSlot: number): number {
  const kind = session.siteKind[siteSlot] ?? SiteKind.Generic;
  const resourceIndex = session.world.resourceSites.resourceIndex[siteSlot] ?? 0;
  const type = resourceTypeAt(session.registry, resourceIndex);
  if (kind === SiteKind.Farm) return farmWorkersPerPlot(session.registry);
  if (kind === SiteKind.Well) {
    const ownerWell = findWellOwner(session, siteSlot);
    const steam = ownerWell >= 0 && playerHasTech(session, session.world.buildings.owner[ownerWell] ?? 0, "tech_a9_eco");
    return wellCivilianCap(session.registry, steam);
  }
  if (type.max_civilians_per_site === 0) return Number.POSITIVE_INFINITY;
  if (type.id === "food" && kind === SiteKind.Forage) {
    return type.max_civilians_per_site;
  }
  return type.max_civilians_per_site;
}

function findWellOwner(session: EconomySession, siteSlot: number): number {
  const sx = session.world.resourceSites.tileX[siteSlot] ?? 0;
  const sy = session.world.resourceSites.tileY[siteSlot] ?? 0;
  const b = session.world.buildings;
  for (let i = 0; i < b.count; i++) {
    if (b.alive[i] !== 1) continue;
    const def = session.registry.buildings[b.typeIndex[i] ?? 0];
    if (def?.id !== "water_well") continue;
    if ((b.tileX[i] ?? 0) === sx && (b.tileY[i] ?? 0) === sy) return i;
  }
  return -1;
}

function siteIsFull(session: EconomySession, siteSlot: number): boolean {
  const cap = siteCivilianCap(session, siteSlot);
  if (!Number.isFinite(cap)) return false;
  return (session.world.resourceSites.gatherers[siteSlot] ?? 0) >= cap;
}

function releaseSite(session: EconomySession, entitySlot: number): void {
  const site = session.assignedSite[entitySlot] ?? -1;
  if (site < 0) return;
  const gatherers = session.world.resourceSites.gatherers[site] ?? 0;
  if (gatherers > 0) session.world.resourceSites.gatherers[site] = gatherers - 1;
  session.assignedSite[entitySlot] = -1;
}

export function assignGather(session: EconomySession, entitySlot: number, siteSlot: number): AssignResult {
  if (session.world.entities.alive[entitySlot] !== 1) return { ok: false, reason: "dead unit" };
  if (!isCivilian(session, entitySlot)) return { ok: false, reason: "not a civilian" };
  const sites = session.world.resourceSites;
  if (siteSlot < 0 || sites.alive[siteSlot] !== 1) return { ok: false, reason: "missing site" };
  if ((sites.remaining[siteSlot] ?? 0) <= 0) return { ok: false, reason: "depleted" };
  if (session.assignedSite[entitySlot] !== siteSlot && siteIsFull(session, siteSlot)) {
    return { ok: false, reason: "site cap" };
  }
  if (session.assignedSite[entitySlot] !== siteSlot) {
    releaseSite(session, entitySlot);
    sites.gatherers[siteSlot] = (sites.gatherers[siteSlot] ?? 0) + 1;
    session.assignedSite[entitySlot] = siteSlot;
  }
  session.lastSiteX[entitySlot] = fxFromInt(sites.tileX[siteSlot] ?? 0);
  session.lastSiteY[entitySlot] = fxFromInt(sites.tileY[siteSlot] ?? 0);
  session.lastResource[entitySlot] = sites.resourceIndex[siteSlot] ?? 0;
  session.world.entities.orderType[entitySlot] = OrderKind.Gather;
  session.world.entities.orderTarget[entitySlot] = siteSlot;
  session.world.entities.orderX[entitySlot] = session.lastSiteX[entitySlot] ?? 0;
  session.world.entities.orderY[entitySlot] = session.lastSiteY[entitySlot] ?? 0;
  session.world.entities.stateFlags[entitySlot] =
    (session.world.entities.stateFlags[entitySlot] ?? 0) & ~EntityFlag.Idle;
  return { ok: true };
}

function dropoffAccepts(session: EconomySession, buildingSlot: number, resourceIndex: number): boolean {
  if (session.buildingComplete[buildingSlot] !== 1) return false;
  const def = session.registry.buildings[session.world.buildings.typeIndex[buildingSlot] ?? 0];
  if (def === undefined) return false;
  const resourceId = resourceTypeAt(session.registry, resourceIndex).id;
  if (def.id === "home_base" || def.id === "supply_outpost") return true;
  if (def.id === "granary_silo") return resourceId === "food";
  if (def.id === "timber_yard") return resourceId === "wood";
  return false;
}

function populateCapFor(session: EconomySession, buildingSlot: number): number {
  const def = session.registry.buildings[session.world.buildings.typeIndex[buildingSlot] ?? 0];
  if (def === undefined) return 0;
  if (def.id === "home_base") return homeBasePopulateCap(session.registry);
  if (def.id === "supply_outpost") {
    const hub = session.registry.resources.dropoff_tiers.find((t) => t.structure === "Regional Hub");
    return hub?.populated_civilians ?? def.pop_provide;
  }
  if (def.id === "granary_silo") {
    const tier = session.registry.resources.dropoff_tiers.find((t) => t.structure.startsWith("Granary Silo"));
    return tier?.populated_civilians ?? 0;
  }
  if (def.id === "timber_yard") {
    const tier = session.registry.resources.dropoff_tiers.find((t) => t.structure.startsWith("Timber Yard"));
    return tier?.populated_civilians ?? 0;
  }
  return 0;
}

export function populateCap(session: EconomySession, buildingSlot: number): number {
  return populateCapFor(session, buildingSlot);
}

function dropoffBonusPct(session: EconomySession, buildingSlot: number): number {
  const populated = session.populated[buildingSlot] ?? 0;
  const def = session.registry.buildings[session.world.buildings.typeIndex[buildingSlot] ?? 0];
  if (def === undefined) return 0;
  if (def.id === "home_base") {
    const per = homeBaseBonusPctPerCivilian(session.registry);
    const maxTier = session.registry.resources.dropoff_tiers.find((t) => t.structure.startsWith("Grand Home Base"));
    const maxPct = maxTier?.bonus_pct ?? per * homeBasePopulateCap(session.registry);
    const pct = populated * per;
    return pct > maxPct ? maxPct : pct;
  }
  if (def.id === "supply_outpost") {
    const hub = session.registry.resources.dropoff_tiers.find((t) => t.structure === "Regional Hub");
    if (hub !== undefined && populated >= hub.populated_civilians) return hub.bonus_pct;
    return 0;
  }
  if (def.id === "granary_silo") {
    const tier = session.registry.resources.dropoff_tiers.find((t) => t.structure.startsWith("Granary Silo"));
    if (tier !== undefined && populated >= tier.populated_civilians) return tier.bonus_pct;
    return 0;
  }
  if (def.id === "timber_yard") {
    const tier = session.registry.resources.dropoff_tiers.find((t) => t.structure.startsWith("Timber Yard"));
    if (tier !== undefined && populated >= tier.populated_civilians) return tier.bonus_pct;
    return 0;
  }
  return 0;
}

function siteWithinBonusRadius(session: EconomySession, buildingSlot: number, siteX: number, siteY: number): boolean {
  const nearest = nearestFootprintTile(session, buildingSlot, siteX, siteY);
  const radius = session.registry.resources.dropoffBonusRadiusTilesFx;
  return fxDistSqLessOrEqual(
    fxDistSq(fxFromInt(nearest.x), fxFromInt(nearest.y), fxFromInt(siteX), fxFromInt(siteY)),
    radius,
  );
}

/** Delivered load for a drop-off. Bonus applies only inside the data radius. */
export function computeDeliveredLoad(
  session: EconomySession,
  buildingSlot: number,
  siteX: number,
  siteY: number,
  carried: number,
): number {
  const base = session.registry.resources.carry_load_base;
  const load = carried > 0 ? carried : base;
  if (!siteWithinBonusRadius(session, buildingSlot, siteX, siteY)) {
    return load;
  }
  const bonus = dropoffBonusPct(session, buildingSlot);
  return Math.floor((load * (100 + bonus) + 50) / 100);
}

function carryCapacity(session: EconomySession, playerId: number, resourceIndex: number): number {
  let load = session.registry.resources.carry_load_base;
  const resourceId = resourceTypeAt(session.registry, resourceIndex).id;
  if (playerHasTech(session, playerId, "tech_a1_util")) {
    const tech = session.registry.technologiesById.get("tech_a1_util");
    if (tech !== undefined) {
      const extra = /\+(\d+) carry/.exec(tech.effect);
      if (extra?.[1] !== undefined) load += Number(extra[1]);
    }
  }
  if (resourceId === "wood" && playerHasTech(session, playerId, "tech_timber_axes")) {
    const tech = session.registry.technologiesById.get("tech_timber_axes");
    if (tech !== undefined) {
      const extra = /\+(\d+) Wood carry/.exec(tech.effect);
      if (extra?.[1] !== undefined) load += Number(extra[1]);
    }
  }
  return load;
}

function gatherRateFx(session: EconomySession, playerId: number, resourceIndex: number, siteKind: number): Fixed {
  const type = resourceTypeAt(session.registry, resourceIndex);
  let rate = type.baseGatherRatePerSecFx;
  const apply = (techId: string, match: (effect: string) => boolean): void => {
    if (!playerHasTech(session, playerId, techId)) return;
    const tech = session.registry.technologiesById.get(techId);
    if (tech === undefined || !match(tech.effect)) return;
    const bonus = parsePercentBonusFx(tech.effect);
    rate = fxAdd(rate, fxMul(type.baseGatherRatePerSecFx, bonus));
  };
  if (type.id === "food") {
    apply("tech_a1_eco", (e) => e.includes("Food"));
    if (siteKind === SiteKind.Farm) apply("tech_a4_eco", (e) => e.includes("Farm"));
  }
  if (type.id === "water") apply("tech_a1_util", (e) => e.includes("Water"));
  if (type.id === "stone") apply("tech_a2_eco", (e) => e.includes("Stone"));
  if (type.id === "gold" || type.id === "copper") apply("tech_a3_eco", (e) => e.includes("Gold") || e.includes("Copper"));
  if (type.id === "wood") apply("tech_timber_axes", (e) => e.includes("Wood"));
  return rate;
}

function findDropoff(session: EconomySession, entitySlot: number, resourceIndex: number): number {
  const owner = session.world.entities.owner[entitySlot] ?? 0;
  const x = session.world.entities.posX[entitySlot] ?? 0;
  const y = session.world.entities.posY[entitySlot] ?? 0;
  let best = -1;
  let bestDist = -1n;
  const b = session.world.buildings;
  for (let i = 0; i < b.count; i++) {
    if (b.alive[i] !== 1) continue;
    if ((b.owner[i] ?? 0) !== owner) continue;
    if (!dropoffAccepts(session, i, resourceIndex)) continue;
    const nearest = nearestFootprintTile(session, i, fxFloorToInt(x), fxFloorToInt(y));
    const dist = fxDistSq(x, y, fxFromInt(nearest.x), fxFromInt(nearest.y));
    if (best < 0 || dist < bestDist) {
      best = i;
      bestDist = dist;
    }
  }
  return best;
}

function findNearestSameType(
  session: EconomySession,
  entitySlot: number,
  resourceIndex: number,
  fromX: Fixed,
  fromY: Fixed,
): number {
  const radius = persistentGatherRadiusFx(session.registry);
  let best = -1;
  let bestDist = -1n;
  const sites = session.world.resourceSites;
  for (let i = 0; i < sites.count; i++) {
    if (sites.alive[i] !== 1) continue;
    if ((sites.resourceIndex[i] ?? 0) !== resourceIndex) continue;
    if ((sites.remaining[i] ?? 0) <= 0) continue;
    if (siteIsFull(session, i) && session.assignedSite[entitySlot] !== i) continue;
    const dist = fxDistSq(fromX, fromY, fxFromInt(sites.tileX[i] ?? 0), fxFromInt(sites.tileY[i] ?? 0));
    if (!fxDistSqLessOrEqual(dist, radius)) continue;
    if (best < 0 || dist < bestDist) {
      best = i;
      bestDist = dist;
    }
  }
  return best;
}

function depleteIfNeeded(session: EconomySession, siteSlot: number, amount: number): void {
  const type = resourceTypeAt(session.registry, session.world.resourceSites.resourceIndex[siteSlot] ?? 0);
  const kind = session.siteKind[siteSlot] ?? SiteKind.Generic;
  const infinite =
    kind === SiteKind.Farm ||
    kind === SiteKind.Well ||
    kind === SiteKind.RiverbankWater ||
    kind === SiteKind.Stone ||
    kind === SiteKind.Gold ||
    kind === SiteKind.Copper ||
    type.id === "water" ||
    type.id === "stone" ||
    type.id === "gold" ||
    type.id === "copper";
  if (infinite && kind !== SiteKind.Forage && kind !== SiteKind.Wood) {
    return;
  }
  const remaining = (session.world.resourceSites.remaining[siteSlot] ?? 0) - amount;
  if (kind === SiteKind.Wood) {
    depleteWoodTile(session, siteSlot, amount);
  }
  if (remaining <= 0) {
    session.world.resourceSites.remaining[siteSlot] = 0;
    session.world.resourceSites.alive[siteSlot] = 0;
  } else {
    session.world.resourceSites.remaining[siteSlot] = remaining;
  }
}

function depleteWoodTile(session: EconomySession, siteSlot: number, amount: number): void {
  const match = session.world.match;
  const originX = session.world.resourceSites.tileX[siteSlot] ?? 0;
  const originY = session.world.resourceSites.tileY[siteSlot] ?? 0;
  const cluster = 4;
  const cx = Math.floor(originX / cluster) * cluster;
  const cy = Math.floor(originY / cluster) * cluster;
  let left = amount;
  for (let y = cy; y < cy + cluster && left > 0; y++) {
    for (let x = cx; x < cx + cluster && left > 0; x++) {
      if (x < 0 || y < 0 || x >= match.mapWidth || y >= match.mapHeight) continue;
      const idx = y * match.mapWidth + x;
      const wood = match.woodRemaining[idx] ?? 0;
      if (wood <= 0) continue;
      const take = wood < left ? wood : left;
      match.woodRemaining[idx] = wood - take;
      left -= take;
      if ((match.woodRemaining[idx] ?? 0) <= 0) {
        match.tiles[idx] = 0;
        match.occupied[idx] = 0;
      }
    }
  }
}

function processGatherCommands(session: EconomySession): void {
  const kept = [];
  for (const command of session.world.commandQueue.commands) {
    if (command.type === "gather") {
      for (const id of command.entityIds) assignGather(session, id, command.siteId);
      continue;
    }
    if (command.type === "populate") {
      for (const id of command.entityIds) {
        session.world.entities.orderType[id] = OrderKind.Populate;
        session.world.entities.orderTarget[id] = command.buildingSlot;
      }
      continue;
    }
    kept.push(command);
  }
  session.world.commandQueue.commands = kept;
  session.world.commandQueue.count = kept.length;
}

export function stepGather(session: EconomySession): void {
  processGatherCommands(session);
  const e = session.world.entities;
  const sites = session.world.resourceSites;
  for (let i = 0; i < e.count; i++) {
    if (e.alive[i] !== 1) continue;
    if (!isCivilian(session, i)) continue;
    const order = e.orderType[i] ?? OrderKind.None;

    if (order === OrderKind.Populate) {
      const building = e.orderTarget[i] ?? -1;
      if (building < 0 || session.world.buildings.alive[building] !== 1) {
        e.orderType[i] = OrderKind.None;
        continue;
      }
      const nearest = nearestFootprintTile(
        session,
        building,
        fxFloorToInt(e.posX[i] ?? 0),
        fxFloorToInt(e.posY[i] ?? 0),
      );
      const arrived = moveToward(session, i, fxFromInt(nearest.x), fxFromInt(nearest.y));
      if (!arrived) continue;
      const cap = populateCapFor(session, building);
      if ((session.populated[building] ?? 0) < cap) {
        session.populated[building] = (session.populated[building] ?? 0) + 1;
        e.stateFlags[i] = (e.stateFlags[i] ?? 0) | EntityFlag.Garrisoned;
        e.alive[i] = 0;
      }
      e.orderType[i] = OrderKind.None;
      continue;
    }

    if ((session.carryAmount[i] ?? 0) > 0 && order !== OrderKind.Dropoff && order !== OrderKind.Gather) {
      // keep carrying toward drop-off if a previous gather filled the load
    }

    const carried = session.carryAmount[i] ?? 0;
    const carryRes = session.carryResource[i] ?? -1;
    const atCapacity =
      carried > 0 && carryRes >= 0 && carried >= carryCapacity(session, e.owner[i] ?? 0, carryRes);
    if (order === OrderKind.Dropoff || atCapacity) {
      let drop = session.dropoffSlot[i] ?? -1;
      const resource = carryRes >= 0 ? carryRes : 0;
      if (drop < 0 || session.world.buildings.alive[drop] !== 1) {
        drop = findDropoff(session, i, resource);
        session.dropoffSlot[i] = drop;
      }
      if (drop < 0) continue;
      e.orderType[i] = OrderKind.Dropoff;
      const nearest = nearestFootprintTile(
        session,
        drop,
        fxFloorToInt(e.posX[i] ?? 0),
        fxFloorToInt(e.posY[i] ?? 0),
      );
      const arrived = moveToward(session, i, fxFromInt(nearest.x), fxFromInt(nearest.y));
      if (!arrived) continue;
      const siteX = fxFloorToInt(session.lastSiteX[i] ?? 0);
      const siteY = fxFloorToInt(session.lastSiteY[i] ?? 0);
      const delivered = computeDeliveredLoad(session, drop, siteX, siteY, session.carryAmount[i] ?? 0);
      addStock(session, e.owner[i] ?? 0, resource, delivered);
      session.carryAmount[i] = 0;
      session.dropoffSlot[i] = -1;
      const resume = session.assignedSite[i] ?? -1;
      if (resume >= 0 && sites.alive[resume] === 1) {
        e.orderType[i] = OrderKind.Gather;
      } else {
        e.orderType[i] = OrderKind.SeekLast;
      }
      continue;
    }

    if (order === OrderKind.SeekLast) {
      const arrived = moveToward(session, i, session.lastSiteX[i] ?? 0, session.lastSiteY[i] ?? 0);
      if (!arrived) continue;
      const next = findNearestSameType(
        session,
        i,
        session.lastResource[i] ?? 0,
        session.lastSiteX[i] ?? 0,
        session.lastSiteY[i] ?? 0,
      );
      if (next >= 0) {
        assignGather(session, i, next);
      } else {
        releaseSite(session, i);
        e.orderType[i] = OrderKind.None;
        e.stateFlags[i] = (e.stateFlags[i] ?? 0) | EntityFlag.Idle;
      }
      continue;
    }

    if (order !== OrderKind.Gather) continue;

    const site = e.orderTarget[i] ?? -1;
    const missing = site < 0 || sites.alive[site] !== 1 || (sites.remaining[site] ?? 0) <= 0;
    const filled = !missing && siteIsFull(session, site) && session.assignedSite[i] !== site;
    if (missing || filled) {
      releaseSite(session, i);
      e.orderType[i] = OrderKind.SeekLast;
      continue;
    }

    const tx = fxFromInt(sites.tileX[site] ?? 0);
    const ty = fxFromInt(sites.tileY[site] ?? 0);
    session.lastSiteX[i] = tx;
    session.lastSiteY[i] = ty;
    session.lastResource[i] = sites.resourceIndex[site] ?? 0;
    const arrived = moveToward(session, i, tx, ty);
    if (!arrived) continue;

    const playerId = e.owner[i] ?? 0;
    const resourceIndex = sites.resourceIndex[site] ?? 0;
    const rate = gatherRateFx(session, playerId, resourceIndex, session.siteKind[site] ?? 0);
    const perTick = fxDiv(rate, ticksPerSecondFx());
    session.gatherProgressFx[i] = fxAdd(session.gatherProgressFx[i] ?? 0, perTick);
    session.carryResource[i] = resourceIndex;
    while ((session.gatherProgressFx[i] ?? 0) >= fxFromInt(1)) {
      session.gatherProgressFx[i] = (session.gatherProgressFx[i] ?? 0) - fxFromInt(1);
      const cap = carryCapacity(session, playerId, resourceIndex);
      if ((session.carryAmount[i] ?? 0) < cap) {
        session.carryAmount[i] = (session.carryAmount[i] ?? 0) + 1;
        depleteIfNeeded(session, site, 1);
      }
      if ((sites.alive[site] ?? 0) !== 1) {
        releaseSite(session, i);
        e.orderType[i] = OrderKind.SeekLast;
        break;
      }
    }
  }
}

export function setBuildingPopulated(session: EconomySession, buildingSlot: number, count: number): void {
  session.populated[buildingSlot] = count;
}

/** Test helper: force a civilian to drop off immediately at a building. */
export function forceDropoff(
  session: EconomySession,
  entitySlot: number,
  buildingSlot: number,
  siteX: number,
  siteY: number,
  carried: number,
  resourceIndex: number,
): number {
  session.lastSiteX[entitySlot] = fxFromInt(siteX);
  session.lastSiteY[entitySlot] = fxFromInt(siteY);
  const delivered = computeDeliveredLoad(session, buildingSlot, siteX, siteY, carried);
  addStock(session, session.world.entities.owner[entitySlot] ?? 0, resourceIndex, delivered);
  return delivered;
}
