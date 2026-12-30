import type { DataRegistry } from "../data/registry";
import { type SimWorld, worldTileMap } from "../worldState";
import { parseFootprint } from "./dataAccess";
import { HUT_BLOCKER, inBounds, tileIndex, type TileMap } from "./tileMap";
import { visibleHuts, type VillageHome } from "./villagePlan";

/** The roof overhangs its base. Only block tile centers inside the round
 * structure, leaving paths between dwellings. Real foundations and
 * harvestable resources always have priority over decorative housing. */
export function markHutBlockers(map: TileMap, buildings: readonly VillageHome[]): void {
  for (const { x100, y100 } of visibleHuts(buildings, map)) {
    const tx = Math.floor(x100 / 100), ty = Math.floor(y100 / 100);
    for (let y = ty - 1; y <= ty + 1; y++) {
      for (let x = tx - 1; x <= tx + 1; x++) {
        if (!inBounds(map, x, y)) continue;
        if ((100 * x + 50 - x100) ** 2 + (100 * y + 50 - y100) ** 2 > 100 ** 2) continue;
        const i = tileIndex(map, x, y);
        if (!map.occupied[i]) map.occupied[i] = HUT_BLOCKER;
      }
    }
  }
}

export function clearHutBlockers(map: TileMap): void {
  const occupied = map.occupied;
  for (let i = occupied.indexOf(HUT_BLOCKER); i >= 0; i = occupied.indexOf(HUT_BLOCKER, i + 1)) occupied[i] = 0;
}

/** Refresh only on settlement changes. Occupancy is already part of the
 * serialized world and the pathing grid's invalidation mechanism. */
export function refreshHutBlockers(world: SimWorld, registry: DataRegistry): void {
  const map = worldTileMap(world);
  clearHutBlockers(map);
  const buildings: VillageHome[] = [];
  const b = world.buildings;
  for (let i = 0; i < b.count; i++) {
    if (!b.alive[i]) continue;
    const def = registry.buildings[b.typeIndex[i]!];
    if (!def) continue;
    const { w, h } = parseFootprint(def.footprint);
    buildings.push({ id: def.id, tileX: b.tileX[i]!, tileY: b.tileY[i]!, footprintW: w, footprintH: h });
  }
  markHutBlockers(map, buildings);
}
