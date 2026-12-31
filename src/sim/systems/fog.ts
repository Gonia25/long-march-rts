/**
 * Per-player fog of war (Unexplored / Shroud / Visible) and detector auras.
 */

import { fxFloorToInt, fxFromInt, fxAdd, FX_HALF, FX_ONE, type Fixed } from "../math/fixed";
import type { SimWorld } from "../worldState";
import {
  FOG_SHROUD,
  FOG_UNEXPLORED,
  FOG_VISIBLE,
  getCombatPathing,
  type CombatPathingSession,
} from "../pathing/session";
import { radarDetectRadiusFx } from "./powerGrid";
import { keenWatchActive } from "./mercenaries";

/** A spotter can see one elevation step uphill. The targeting pass also
 * uses this before a new soldier's first visibility stamp. */
export function maxVisibleElevation(session: CombatPathingSession, x: Fixed, y: Fixed): number {
  return session.grid.elevationAt(x >> 16, y >> 16) + 1;
}

function stampCircle(
  session: CombatPathingSession,
  grid: Uint8Array,
  cx: Fixed,
  cy: Fixed,
  radiusFx: Fixed,
  value: number,
  mode: "fog" | "detect",
): void {
  if (radiusFx <= 0) return;
  // Clip the circle to candidate tile centers once. World bounds keep
  // every squared offset within the exact integer range of Number.
  const { width, height, elevation } = session.grid;
  const left = Math.max(0, (cx - radiusFx - FX_HALF + FX_ONE - 1) >> 16);
  const right = Math.min(width - 1, (cx + radiusFx - FX_HALF) >> 16);
  const top = Math.max(0, (cy - radiusFx - FX_HALF + FX_ONE - 1) >> 16);
  const bottom = Math.min(height - 1, (cy + radiusFx - FX_HALF) >> 16);
  const maxElev = maxVisibleElevation(session, cx, cy);
  const rSq = radiusFx * radiusFx;
  const startDx = (left << 16) + FX_HALF - cx;
  const isFog = mode === "fog";
  for (let ty = top; ty <= bottom; ty++) {
    const dy = (ty << 16) + FX_HALF - cy;
    const rowSq = rSq - dy * dy;
    let idx = ty * width + left, dx = startDx;
    for (let tx = left; tx <= right; tx++, idx++, dx += FX_ONE) {
      if (dx * dx > rowSq || elevation[idx]! > maxElev) continue;
      if (isFog || grid[idx]! < value) grid[idx] = value;
    }
  }
}

function buildingCenter(session: CombatPathingSession, slot: number): { x: Fixed; y: Fixed } {
  const b = session.world.buildings;
  const stats = session.buildingStats(slot);
  const w = stats?.footprintW ?? 1;
  const h = stats?.footprintH ?? 1;
  return {
    x: fxAdd(fxFromInt(b.tileX[slot] ?? 0), fxFromInt(w) >> 1),
    y: fxAdd(fxFromInt(b.tileY[slot] ?? 0), fxFromInt(h) >> 1),
  };
}

/** Rebuild visibility and detector coverage for every player. */
export function stepFog(world: SimWorld): void {
  const session = getCombatPathing(world);
  const tiles = session.grid.width * session.grid.height;

  for (let p = 0; p < world.players.count; p++) {
    const fog = session.fog[p];
    const det = session.detectors[p];
    if (fog === undefined || det === undefined) continue;
    for (let i = 0; i < tiles; i++) {
      if ((fog[i] ?? FOG_UNEXPLORED) === FOG_VISIBLE) fog[i] = FOG_SHROUD;
    }
    det.fill(0);
  }

  const e = world.entities;
  for (let slot = 0; slot < e.count; slot++) {
    if (e.alive[slot] !== 1) continue;
    const owner = e.owner[slot] ?? 0;
    const stats = session.statsForSlot(slot);
    if (stats === undefined) continue;
    const fog = session.fog[owner];
    const det = session.detectors[owner];
    if (fog === undefined || det === undefined) continue;
    let vision = stats.visionFx;
    const elev = session.grid.elevationAt(fxFloorToInt(e.posX[slot] ?? 0), fxFloorToInt(e.posY[slot] ?? 0));
    if (elev > 0) {
      vision = vision + session.rules.highGround.downhillRangeBonusFx;
    }
    stampCircle(session, fog, e.posX[slot] ?? 0, e.posY[slot] ?? 0, vision, FOG_VISIBLE, "fog");
    let detect = stats.detectionFx;
    if (detect > 0 && (session.keenWatch || keenWatchActive(world, owner))) {
      detect = detect + session.rules.keenWatchBonusFx;
    }
    if (detect > 0) {
      stampCircle(session, det, e.posX[slot] ?? 0, e.posY[slot] ?? 0, detect, 1, "detect");
    }
  }

  const b = world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if (b.alive[slot] !== 1) continue;
    const owner = b.owner[slot] ?? 0;
    const stats = session.buildingStats(slot);
    if (stats === undefined) continue;
    const fog = session.fog[owner];
    const det = session.detectors[owner];
    if (fog === undefined || det === undefined) continue;
    const center = buildingCenter(session, slot);
    // The Hearth surveys its own starting resources. This raises daylight
    // visibility only and leaves the separate stealth detector aura alone.
    const vision = stats.id === "home_base" ? fxFromInt(15)
      : stats.visionFx > 0 ? stats.visionFx : stats.detectionFx;
    if (vision > 0) stampCircle(session, fog, center.x, center.y, vision, FOG_VISIBLE, "fog");
    let detect = stats.detectionFx;
    const radarRadius = radarDetectRadiusFx(world, owner, stats.id);
    if (radarRadius !== undefined) detect = radarRadius;
    if (detect > 0 && (session.keenWatch || keenWatchActive(world, owner))) {
      detect = detect + session.rules.keenWatchBonusFx;
    }
    if (detect > 0) stampCircle(session, det, center.x, center.y, detect, 1, "detect");
  }
}

export function isTileVisible(world: SimWorld, playerId: number, tx: number, ty: number): boolean {
  const session = getCombatPathing(world);
  if (!session.grid.inBounds(tx, ty)) return false;
  return (session.fog[playerId]?.[session.grid.index(tx, ty)] ?? 0) === FOG_VISIBLE;
}
