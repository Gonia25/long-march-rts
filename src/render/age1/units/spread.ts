/**
 * Visual-only idle spacing for starting civilians.
 * Sim positions stay authoritative for orders; render, pick, and selection
 * rings share this offset so clicks still land on the drawn unit.
 */

import { ANIM_BIT_MOVING } from "./animState";

export function age1IdleSpread(
  unitId: string,
  slot: number,
  orderType: number,
  animBits: number,
): { dx: number; dz: number } {
  if (unitId !== "civilian" && unitId !== "civilian_f") return { dx: 0, dz: 0 };
  if ((animBits & ANIM_BIT_MOVING) !== 0) return { dx: 0, dz: 0 };
  if (orderType !== 0) return { dx: 0, dz: 0 };
  const ang = slot * 2.399963229728653;
  const rad = 0.95 + (slot % 5) * 0.32;
  return { dx: Math.cos(ang) * rad, dz: Math.sin(ang) * rad };
}
