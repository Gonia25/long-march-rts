/**
 * Fixed 16.16 helpers used by pathing and combat.
 * Integer-only; no Math.sin / Math.cos / Math.sqrt.
 */

import {
  FX_HALF,
  FX_ZERO,
  fxAdd,
  fxDistSq,
  fxDiv,
  fxFromInt,
  fxMul,
  fxSqrtInt,
  fxToInt,
  type Fixed,
} from "../math/fixed";

/** Euclidean length of a 16.16 vector, returned as 16.16. */
export function fxLen(dx: Fixed, dy: Fixed): Fixed {
  const sq = fxDistSq(FX_ZERO, FX_ZERO, dx, dy);
  return Number(fxSqrtInt(sq));
}

/** Round a 16.16 value to the nearest integer. */
export function fxRoundToInt(value: Fixed): number {
  const half = (value | 0) >= 0 ? FX_HALF : -FX_HALF;
  return fxToInt(fxAdd(value, half));
}

/** Seconds → simulation ticks using the architecture tick rate. */
export function secondsFxToTicks(secondsFx: Fixed, ticksPerSecond: number): number {
  return Math.max(0, fxRoundToInt(fxMulTicks(secondsFx, ticksPerSecond)));
}

function fxMulTicks(secondsFx: Fixed, ticksPerSecond: number): Fixed {
  return fxMul(secondsFx, fxFromInt(ticksPerSecond));
}

/** Per-tick displacement from a tiles/second speed. */
export function speedPerTick(speedFx: Fixed, ticksPerSecond: number): Fixed {
  return fxDiv(speedFx, fxFromInt(ticksPerSecond));
}

/** Clamp a world coordinate into `[0, maxTiles)`. */
export function clampWorld(value: Fixed, maxTiles: number): Fixed {
  const max = fxFromInt(maxTiles) - 1;
  if ((value | 0) < 0) return 0;
  if ((value | 0) > max) return max;
  return value | 0;
}

export function chebyshevTiles(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax > bx ? ax - bx : bx - ax;
  const dy = ay > by ? ay - by : by - ay;
  return dx > dy ? dx : dy;
}

