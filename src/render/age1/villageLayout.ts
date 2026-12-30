/**
 * Visual-only hut cluster around each Age 1 home base.
 * Dressing never writes simulation occupancy, pathing, or placement.
 */

import type { TerrainMapView, BuildingStamp } from "../terrain/types";
import { visibleHuts, type VillageHome } from "../../sim/world/villagePlan";
export type { VillageHome } from "../../sim/world/villagePlan";

export interface VillageHut {
  readonly owner?: number;
  readonly tileX: number;
  readonly tileY: number;
  readonly yaw: number;
  readonly scale: number;
}

export function villageHutsForHomes(
  homes: readonly VillageHome[],
  map: TerrainMapView | null,
  occupiedBuildings: readonly VillageHome[] = homes,
): VillageHut[] {
  return visibleHuts(homes, map, occupiedBuildings).map(({ owner, x100, y100, yaw1000 }, i) => ({
    owner, tileX: x100 / 100 - 1, tileY: y100 / 100 - 1, yaw: yaw1000 / 1000,
    scale: .915 + ((i * 17) % 5) * .038,
  }));
}

export function villageHutStamps(huts: readonly VillageHut[]): BuildingStamp[] {
  return huts.map((hut) => ({
    tileX: hut.tileX,
    yaw: hut.yaw,
    tileY: hut.tileY,
    footprintW: 2,
    footprintH: 2,
  }));
}
