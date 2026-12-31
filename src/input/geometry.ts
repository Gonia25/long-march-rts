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
 * Automatic lasso requires a deliberate bend. A one-pixel reversal from
 * hand tremor or a trackpad correction should leave the rectangle intact.
 * Both the HUD and release handler use this test.
 */
export function pathIsCurving(path: readonly ScreenPoint[]): boolean {
  if (path.length < 3) return false;
  const start = path[0]!, end = path[path.length - 1]!;
  const dx = end.x - start.x, dy = end.y - start.y;
  let minX = start.x, maxX = start.x, minY = start.y, maxY = start.y, bend = 0;
  for (const p of path) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
    bend = Math.max(bend, Math.abs((p.x - start.x) * dy - (p.y - start.y) * dx));
  }
  const width = maxX - minX, height = maxY - minY;
  if (Math.min(width, height) < 10) return false;
  const chord = Math.hypot(dx, dy), span = Math.hypot(width, height);
  if (chord < span * .35) return true;
  const reversal = Math.max(width - Math.abs(dx), height - Math.abs(dy));
  return reversal > Math.max(8, span * .055) && bend > chord * Math.max(8, span * .08);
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
