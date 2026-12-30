/** Shared presentation offsets for rendering and hit tests. Villagers use
 * their actual walkable positions from spawn through hauling and reloading. */
import { CrowdSpacing } from "./crowd";
import type { RenderCatalog, SnapshotEntity } from "../../types";

let visualTime = 0;
const crowd = new CrowdSpacing();

export function prepareAge1Spread(entities: readonly SnapshotEntity[], catalog: RenderCatalog): void {
  crowd.update(entities, catalog, visualTime);
}

const center = { dx: 0, dz: 0 };

export function resetAge1Spread(): void {
  crowd.clear();
  visualTime = 0;
}

export function tickAge1Spread(dt: number): void {
  visualTime += Math.max(0, Math.min(0.08, dt));
}

export function age1IdleSpread(
  unitId: string,
  slot: number,
  _orderType: number,
  _animBits: number,
): { dx: number; dz: number } {
  return crowd.offset(unitId, slot) ?? center;
}
