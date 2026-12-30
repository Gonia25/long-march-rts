/**
 * Temporary visual spacing for the opening village. All rendering and hit
 * testing read the same offsets. Release each offset over the first order
 * and keep it at zero thereafter, even when the villager becomes idle again.
 */
import { ANIM_BIT_MOVING } from "./animState";

const departures = new Map<number, number>();
let visualTime = 0;
const center = { dx: 0, dz: 0 };

export function resetAge1Spread(): void {
  departures.clear();
  visualTime = 0;
}

export function tickAge1Spread(dt: number): void {
  visualTime += Math.max(0, Math.min(0.08, dt));
}

export function age1IdleSpread(
  unitId: string,
  slot: number,
  orderType: number,
  animBits: number,
): { dx: number; dz: number } {
  if (unitId !== "civilian" && unitId !== "civilian_f") return center;
  const active = (animBits & ANIM_BIT_MOVING) !== 0 || orderType !== 0;
  if (!departures.has(slot) && (active || visualTime < 0.1)) {
    departures.set(slot, active ? -Infinity : Infinity);
  }
  let start = departures.get(slot);
  if (start === undefined) return center;
  if (active && start === Infinity) {
    start = visualTime;
    departures.set(slot, start);
  }
  const t = Math.max(0, (visualTime - start) / 0.68);
  if (t >= 1) return center;
  const ang = slot * 2.399963229728653;
  const reduction = 1 - t * t * (3 - 2 * t);
  const rad = (0.95 + (slot % 5) * 0.32) * reduction;
  if (slot === 1) return { dx: 1.28 * reduction, dz: 1.77 * reduction };
  if (slot === 2) return { dx: -1.4 * reduction, dz: 1.15 * reduction };
  if (slot === 4) return { dx: 0.55 * reduction, dz: -2.28 * reduction };
  return { dx: Math.cos(ang) * rad, dz: Math.sin(ang) * rad };
}
