import { wondersAllowed } from "../serialization/matchRules";
import { buildingHealthPct } from "../data/advances";
/**
 * Building placement, Multi-build queues, and tap-and-drag wall traces.
 */

import { refreshHutBlockers } from "./hutBlockers";
import { hearthBuildingStats, hearthCiv } from "../data/hearthBonuses";
import { fxFromInt } from "../math/fixed";
import { spawnBuilding, spawnResourceSite } from "../worldState";
import {
  buildingTypeIndex,
  farmsPerGranary,
  parseFootprint,
  resourceIndexOf,
} from "./dataAccess";
import {
  SiteKind,
  canAfford,
  deductCost,
  findBuildingAt,
  type EconomySession,
} from "./session";
import {
  HUT_BLOCKER,
  Terrain,
  inBounds,
  isLandTerrain,
  markOccupiedRect,
  rectOccupied,
  terrainAt,
  tileIndex,
} from "./tileMap";

export interface PlacementResult {
  ok: boolean;
  reason?: string;
}

export interface TilePoint {
  x: number;
  y: number;
}

function footprintFitsLand(
  session: EconomySession,
  tileX: number,
  tileY: number,
  w: number,
  h: number,
  allowShore: boolean,
): boolean {
  let sawWater = false;
  let sawLand = false;
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const x = tileX + dx;
      const y = tileY + dy;
      if (!inBounds(session.map, x, y)) return false;
      const terrain = terrainAt(session.map, x, y);
      if (terrain === Terrain.Water) sawWater = true;
      if (isLandTerrain(terrain) && terrain !== Terrain.Ford) sawLand = true;
      if (!allowShore && (terrain === Terrain.Water || terrain === Terrain.Ford)) return false;
    }
  }
  if (allowShore) return sawWater && sawLand;
  return true;
}

function nearAquifer(session: EconomySession, tileX: number, tileY: number, w: number, h: number): boolean {
  const nodes = session.generated?.aquiferNodes ?? [];
  for (const node of nodes) {
    if (node.tileX >= tileX && node.tileX < tileX + w && node.tileY >= tileY && node.tileY < tileY + h) {
      return true;
    }
  }
  return false;
}

function nearestCompletedSilo(session: EconomySession, playerId: number, tileX: number, tileY: number): number {
  const radius = session.registry.resources.dropoff_bonus_radius_tiles;
  let best = -1;
  let bestDist = Number.POSITIVE_INFINITY;
  const b = session.world.buildings;
  for (let i = 0; i < b.count; i++) {
    if (b.alive[i] !== 1) continue;
    if ((b.owner[i] ?? 0) !== playerId) continue;
    if (session.buildingComplete[i] !== 1) continue;
    const def = session.registry.buildings[b.typeIndex[i] ?? 0];
    if (def?.id !== "granary_silo") continue;
    const dx = (b.tileX[i] ?? 0) - tileX;
    const dy = (b.tileY[i] ?? 0) - tileY;
    const dist = dx * dx + dy * dy;
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  if (best < 0) return -1;
  if (bestDist > radius * radius) return -1;
  return best;
}

function farmsAssignedToSilo(session: EconomySession, siloSlot: number): number {
  let count = 0;
  for (let i = 0; i < session.world.buildings.count; i++) {
    if (session.world.buildings.alive[i] !== 1) continue;
    if (session.farmSilo[i] === siloSlot) count += 1;
  }
  return count;
}

export function validateBuildingPlacement(
  session: EconomySession,
  playerId: number,
  buildingId: string,
  tileX: number,
  tileY: number,
): PlacementResult {
  if (session.world.players.defeated[playerId]) return {ok:false,reason:"defeated"};
  const def = session.registry.buildingsById.get(buildingId);
  if (def === undefined) return { ok: false, reason: "unknown building" };
  const age = session.world.players.age[playerId] ?? 0;
  if (def.age > age) return { ok: false, reason: "age too low" };
  if(def.category==="wonder" && !wondersAllowed(session.world))return {ok:false,reason:"wonders disabled"};
  const fp = parseFootprint(def.footprint);
  if (!inBounds(session.map, tileX, tileY) || !inBounds(session.map, tileX + fp.w - 1, tileY + fp.h - 1)) {
    return { ok: false, reason: "out of bounds" };
  }
  const shore = buildingId === "dockyard";
  if (!footprintFitsLand(session, tileX, tileY, fp.w, fp.h, shore)) {
    return { ok: false, reason: "invalid terrain" };
  }
  if (rectOccupied(session.map, tileX, tileY, fp.w, fp.h, HUT_BLOCKER)) {
    return { ok: false, reason: "occupied" };
  }
  if (findBuildingAt(session, tileX, tileY) >= 0) {
    return { ok: false, reason: "occupied" };
  }
  if (buildingId === "water_well" && !nearAquifer(session, tileX, tileY, fp.w, fp.h)) {
    return { ok: false, reason: "requires aquifer node" };
  }
  if (buildingId === "farm_plot") {
    const silo = nearestCompletedSilo(session, playerId, tileX, tileY);
    if (silo < 0) return { ok: false, reason: "requires granary silo" };
    if (farmsAssignedToSilo(session, silo) >= farmsPerGranary(session.registry)) {
      return { ok: false, reason: "granary farm cap" };
    }
  }
  // A full allocator must reject the transaction before debiting materials.
  // Farm and well foundations also need a free site slot for real output.
  const buildings=session.world.buildings;
  if (buildings.count>=buildings.capacity && !buildings.alive.includes(0)) return {ok:false,reason:"world full"};
  const sites=session.world.resourceSites;
  if ((buildingId==="farm_plot"||buildingId==="water_well") &&
      sites.count>=sites.capacity && !sites.alive.includes(0)) return {ok:false,reason:"resource sites full"};
  if (!canAfford(session, playerId, def.cost)) {
    return { ok: false, reason: "cannot afford" };
  }
  return { ok: true };
}

export function placeBuildingFoundation(
  session: EconomySession,
  playerId: number,
  buildingId: string,
  tileX: number,
  tileY: number,
): PlacementResult & { slot?: number } {
  const check = validateBuildingPlacement(session, playerId, buildingId, tileX, tileY);
  if (!check.ok) return check;
  const def = session.registry.buildingsById.get(buildingId);
  if (def === undefined) return { ok: false, reason: "unknown building" };
  const slot = spawnBuilding(session.world, {
    owner: playerId,
    typeIndex: buildingTypeIndex(session.registry, buildingId),
    tileX,
    tileY,
    hp: hearthBuildingStats(session.registry, hearthCiv(session.world, playerId), def).hp+
      Math.round(def.hp*buildingHealthPct(session.registry,session.researched[playerId],def)/100),
  });
  if (slot < 0) return { ok: false, reason: "world full" };
  deductCost(session, playerId, def.cost);
  session.world.buildings.hp[slot] = 1;
  session.world.buildings.buildProgress[slot] = 0;
  session.buildingComplete[slot] = 0;
  const fp = parseFootprint(def.footprint);
  markOccupiedRect(session.map, tileX, tileY, fp.w, fp.h, 1);
  refreshHutBlockers(session.world, session.registry);

  if (buildingId === "farm_plot") {
    const silo = nearestCompletedSilo(session, playerId, tileX, tileY);
    session.farmSilo[slot] = silo;
    const food = session.registry.resources.types.find((t) => t.id === "food");
    const site = spawnResourceSite(session.world, {
      resourceIndex: resourceIndexOf(session.registry, "food"),
      tileX,
      tileY,
      remaining: food?.site_capacity ?? 0,
    });
    if (site >= 0) {
      session.siteKind[site] = SiteKind.Farm;
      session.siteOwnerFarm[site] = slot;
    }
  }
  if (buildingId === "water_well") {
    const water = session.registry.resources.types.find((t) => t.id === "water");
    const site = spawnResourceSite(session.world, {
      resourceIndex: resourceIndexOf(session.registry, "water"),
      tileX,
      tileY,
      remaining: water?.site_capacity ?? 0,
    });
    if (site >= 0) session.siteKind[site] = SiteKind.Well;
  }
  return { ok: true, slot };
}

/** Integer Bresenham trace used by tap-and-drag wall placement. */
export function traceWallSegment(start: TilePoint, end: TilePoint): TilePoint[] {
  const points: TilePoint[] = [];
  let x0 = start.x | 0;
  let y0 = start.y | 0;
  const x1 = end.x | 0;
  const y1 = end.y | 0;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  for (;;) {
    points.push({ x: x0, y: y0 });
    if (x0 === x1 && y0 === y1) break;
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y0 += sy;
    }
  }
  return points;
}

export function placeWallLine(
  session: EconomySession,
  playerId: number,
  start: TilePoint,
  end: TilePoint,
): { placed: number; slots: number[] } {
  const tiles = traceWallSegment(start, end);
  const slots: number[] = [];
  for (const tile of tiles) {
    const result = placeBuildingFoundation(session, playerId, "stone_wall", tile.x, tile.y);
    if (result.ok && result.slot !== undefined) slots.push(result.slot);
  }
  return { placed: slots.length, slots };
}

export function beginMultiBuild(session: EconomySession, playerId: number, buildingId: string): void {
  session.multiBuild = { playerId, buildingId, spots: [] };
}

export function queueMultiBuildSpot(session: EconomySession, tileX: number, tileY: number): PlacementResult {
  const state = session.multiBuild;
  if (state === undefined) return { ok: false, reason: "multi-build inactive" };
  const check = validateBuildingPlacement(session, state.playerId, state.buildingId, tileX, tileY);
  if (!check.ok) return check;
  state.spots.push({ tileX, tileY });
  return { ok: true };
}

export function confirmMultiBuild(session: EconomySession): number[] {
  const state = session.multiBuild;
  if (state === undefined) return [];
  const slots: number[] = [];
  for (const spot of state.spots) {
    const result = placeBuildingFoundation(session, state.playerId, state.buildingId, spot.tileX, spot.tileY);
    if (result.ok && result.slot !== undefined) slots.push(result.slot);
  }
  session.multiBuild = undefined;
  return slots;
}

export function cancelMultiBuild(session: EconomySession): void {
  session.multiBuild = undefined;
}

export function completeBuilding(session: EconomySession, slot: number): void {
  const b = session.world.buildings;
  if (b.alive[slot] !== 1) return;
  const def = session.registry.buildings[b.typeIndex[slot] ?? 0];
  if (def === undefined) return;
  session.buildingComplete[slot] = 1;
  b.buildProgress[slot] = fxFromInt(1);
  b.hp[slot] = b.hpMax[slot] ?? def.hp;
  const owner = b.owner[slot] ?? 0;
  const lobbyCap = session.world.match.lobbyPopCap;
  const nextCap = (session.world.players.popCap[owner] ?? 0) + def.pop_provide;
  session.world.players.popCap[owner] = lobbyCap > 0 ? Math.min(nextCap, lobbyCap) : nextCap;
}

export function footprintCenter(session: EconomySession, buildingSlot: number): { x: number; y: number } {
  const b = session.world.buildings;
  const def = session.registry.buildings[b.typeIndex[buildingSlot] ?? 0];
  const fp = def === undefined ? { w: 1, h: 1 } : parseFootprint(def.footprint);
  return {
    x: (b.tileX[buildingSlot] ?? 0) + Math.floor((fp.w - 1) / 2),
    y: (b.tileY[buildingSlot] ?? 0) + Math.floor((fp.h - 1) / 2),
  };
}

export function nearestFootprintTile(
  session: EconomySession,
  buildingSlot: number,
  tileX: number,
  tileY: number,
): { x: number; y: number } {
  const b = session.world.buildings;
  const def = session.registry.buildings[b.typeIndex[buildingSlot] ?? 0];
  const fp = def === undefined ? { w: 1, h: 1 } : parseFootprint(def.footprint);
  const x0 = b.tileX[buildingSlot] ?? 0;
  const y0 = b.tileY[buildingSlot] ?? 0;
  let bestX = x0;
  let bestY = y0;
  let best = Number.POSITIVE_INFINITY;
  for (let dy = 0; dy < fp.h; dy++) {
    for (let dx = 0; dx < fp.w; dx++) {
      const x = x0 + dx;
      const y = y0 + dy;
      const d = (x - tileX) * (x - tileX) + (y - tileY) * (y - tileY);
      if (d < best) {
        best = d;
        bestX = x;
        bestY = y;
      }
    }
  }
  return { x: bestX, y: bestY };
}

export function tileOccupiedByResource(session: EconomySession, tileX: number, tileY: number): boolean {
  return (session.map.occupied[tileIndex(session.map, tileX, tileY)] ?? 0) !== 0;
}
