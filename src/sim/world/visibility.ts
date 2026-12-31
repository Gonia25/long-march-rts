import { EntityFlag, type SimWorld } from "../worldState";

/** Actual detector coverage stamped by the last sim tick. In particular,
 * terrain, low power and research all affect the same grid for attack
 * orders, pilots, mobile AA, worker snapshots and live AI perception. */
export function concealedFrom(world: SimWorld, observer: number, slot: number): boolean {
  const e = world.entities;
  if (!(e.stateFlags[slot]! & EntityFlag.Stealthed) || e.owner[slot] === observer) return false;
  const m = world.match;
  const x = e.posX[slot]! >> 16, y = e.posY[slot]! >> 16;
  if (x < 0 || y < 0 || x >= m.mapWidth || y >= m.mapHeight) return true;
  return !m.detectors[(observer * m.mapHeight + y) * m.mapWidth + x];
}
