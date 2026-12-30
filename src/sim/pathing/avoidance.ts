/**
 * Deterministic integer local avoidance.
 * Pairwise separation uses slot order so lockstep peers stay bit-identical.
 */

import { FX_HALF, fxAdd, fxDistSq, fxDiv, fxFromInt, fxMul, type Fixed } from "../math/fixed";
import type { SimWorld } from "../worldState";
import { fxLen } from "./fxUtil";

const SEPARATION_FX: Fixed = FX_HALF;

export function applyLocalAvoidance(world: SimWorld, slot: number, desiredX: Fixed, desiredY: Fixed): {
  x: Fixed;
  y: Fixed;
} {
  const e = world.entities;
  let pushX = 0;
  let pushY = 0;
  const ax = e.posX[slot] ?? 0;
  const ay = e.posY[slot] ?? 0;
  const sepSq = BigInt(SEPARATION_FX) * BigInt(SEPARATION_FX);

  for (let other = 0; other < e.count; other++) {
    if (other === slot || e.alive[other] !== 1) continue;
    const bx = e.posX[other] ?? 0;
    const by = e.posY[other] ?? 0;
    const distSq = fxDistSq(ax, ay, bx, by);
    if (distSq === 0n || distSq > sepSq) continue;
    const dx = ax - bx;
    const dy = ay - by;
    const len = fxLen(dx, dy);
    if (len <= 0) {
      // Identical positions: lower slot pushes +X, higher slot pushes -X.
      if (slot < other) pushX = fxAdd(pushX, SEPARATION_FX);
      else pushX = fxAdd(pushX, -SEPARATION_FX);
      continue;
    }
    const overlap = SEPARATION_FX - len;
    pushX = fxAdd(pushX, fxDiv(fxMul(dx, overlap), len));
    pushY = fxAdd(pushY, fxDiv(fxMul(dy, overlap), len));
  }

  return {
    x: fxAdd(desiredX, pushX),
    y: fxAdd(desiredY, pushY),
  };
}

export function clampToSpeed(dx: Fixed, dy: Fixed, maxStep: Fixed): { x: Fixed; y: Fixed } {
  const len = fxLen(dx, dy);
  if (len <= maxStep || len === 0) return { x: dx, y: dy };
  return {
    x: fxDiv(fxMul(dx, maxStep), len),
    y: fxDiv(fxMul(dy, maxStep), len),
  };
}

export function tileOf(pos: Fixed): number {
  return pos >> 16;
}

export function tileCenter(tile: number): Fixed {
  return fxFromInt(tile) + FX_HALF;
}
