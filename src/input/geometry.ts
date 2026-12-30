/**
 * Screen-space selection geometry for rectangle and freeform lasso.
 * Pure functions — no DOM, no gameplay numbers.
 */

import type { ScreenPoint } from "./types";

export interface ScreenRect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function rectFromPoints(a: ScreenPoint, b: ScreenPoint): ScreenRect {
  return {
    minX: Math.min(a.x, b.x),
    minY: Math.min(a.y, b.y),
    maxX: Math.max(a.x, b.x),
    maxY: Math.max(a.y, b.y),
  };
}

export function pointInRect(p: ScreenPoint, rect: ScreenRect): boolean {
  return p.x >= rect.minX && p.x <= rect.maxX && p.y >= rect.minY && p.y <= rect.maxY;
}

/** Even-odd ray cast. Degenerate polygons select nothing. */
export function pointInPolygon(p: ScreenPoint, polygon: readonly ScreenPoint[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const pi = polygon[i];
    const pj = polygon[j];
    if (pi === undefined || pj === undefined) continue;
    const intersect =
      pi.y > p.y !== pj.y > p.y && p.x < ((pj.x - pi.x) * (p.y - pi.y)) / (pj.y - pi.y + 0) + pi.x;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * A drag is treated as a freeform lasso when Lasso mode is on, or when the
 * polyline changes direction (curving path) rather than stretching a box.
 */
export function pathIsCurving(path: readonly ScreenPoint[]): boolean {
  if (path.length < 3) return false;
  let signX = 0;
  let signY = 0;
  let turns = 0;
  for (let i = 1; i < path.length; i++) {
    const prev = path[i - 1];
    const cur = path[i];
    if (prev === undefined || cur === undefined) continue;
    const dx = Math.sign(cur.x - prev.x);
    const dy = Math.sign(cur.y - prev.y);
    if (dx !== 0) {
      if (signX !== 0 && dx !== signX) turns += 1;
      signX = dx;
    }
    if (dy !== 0) {
      if (signY !== 0 && dy !== signY) turns += 1;
      signY = dy;
    }
  }
  return turns > 0;
}

export function distSq(a: ScreenPoint, b: ScreenPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

export function midpoint(a: ScreenPoint, b: ScreenPoint): ScreenPoint {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function distance(a: ScreenPoint, b: ScreenPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
