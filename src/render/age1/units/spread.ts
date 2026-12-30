/**
 * Common offsets for rendering and hit testing. Fighters use local spacing.
 * Opening villagers shed their offsets on the first order and never return
 * to them, even when the villager becomes idle again.
 */
import { CrowdSpacing } from "./crowd";
import type { RenderCatalog, SnapshotEntity } from "../../types";
import { ANIM_BIT_MOVING } from "./animState";

const departures = new Map<number, number>();
let visualTime = 0;
const crowd = new CrowdSpacing();

export function prepareAge1Spread(entities: readonly SnapshotEntity[], catalog: RenderCatalog): void {
  crowd.update(entities, catalog, visualTime);
}

const center = { dx: 0, dz: 0 };

export function resetAge1Spread(): void {
  crowd.clear();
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
  if (unitId !== "civilian" && unitId !== "civilian_f") return crowd.offset(unitId, slot) ?? center;
  const active = (animBits & ANIM_BIT_MOVING) !== 0 || orderType !== 0;
  if (!departures.has(slot) && (active || visualTime < 0.1 || slot < 6)) {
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
  if (slot === 5) return { dx: .18 * reduction, dz: -.75 * reduction };
  if (slot === 4) return { dx: 0.55 * reduction, dz: -2.28 * reduction };
  return { dx: Math.cos(ang) * rad, dz: Math.sin(ang) * rad };
}
