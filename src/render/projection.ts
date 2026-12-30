/**
 * Screen-rect and lasso selection math against projected unit positions.
 * Pure functions so Vitest can cover them without a WebGL context.
 */

import type { ScreenPoint, ScreenRect } from "./types";

export interface ProjectedUnit {
  slot: number;
  screenX: number;
  screenY: number;
}

export function normalizeRect(rect: ScreenRect): ScreenRect {
  return {
    x0: Math.min(rect.x0, rect.x1),
    y0: Math.min(rect.y0, rect.y1),
    x1: Math.max(rect.x0, rect.x1),
    y1: Math.max(rect.y0, rect.y1),
  };
}

export function pointInRect(x: number, y: number, rect: ScreenRect): boolean {
  const n = normalizeRect(rect);
  return x >= n.x0 && x <= n.x1 && y >= n.y0 && y <= n.y1;
}

/** Even-odd point-in-polygon test. */
export function pointInPolygon(x: number, y: number, polygon: readonly ScreenPoint[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const pi = polygon[i];
    const pj = polygon[j];
    if (pi === undefined || pj === undefined) continue;
    const intersect =
      pi.y > y !== pj.y > y && x < ((pj.x - pi.x) * (y - pi.y)) / (pj.y - pi.y + Number.EPSILON) + pi.x;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function unitsInScreenRect(units: readonly ProjectedUnit[], rect: ScreenRect): number[] {
  const hits: number[] = [];
  for (const unit of units) {
    if (pointInRect(unit.screenX, unit.screenY, rect)) hits.push(unit.slot);
  }
  return hits;
}

export function unitsInLasso(units: readonly ProjectedUnit[], polygon: readonly ScreenPoint[]): number[] {
  const hits: number[] = [];
  for (const unit of units) {
    if (pointInPolygon(unit.screenX, unit.screenY, polygon)) hits.push(unit.slot);
  }
  return hits;
}

export function ndcToScreen(ndcX: number, ndcY: number, width: number, height: number): ScreenPoint {
  return {
    x: (ndcX * 0.5 + 0.5) * width,
    y: (-ndcY * 0.5 + 0.5) * height,
  };
}

export function screenToNdc(screenX: number, screenY: number, width: number, height: number): { x: number; y: number } {
  return {
    x: (screenX / width) * 2 - 1,
    y: -(screenY / height) * 2 + 1,
  };
}
