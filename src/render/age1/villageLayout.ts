/**
 * Visual-only hut cluster around each Age 1 home base.
 * Dressing never writes simulation occupancy, pathing, or placement.
 */

import { TerrainId, type BuildingStamp, type TerrainMapView } from "../terrain/types";

export interface VillageHut {
  readonly owner?: number;
  readonly tileX: number;
  readonly tileY: number;
  readonly yaw: number;
  readonly scale: number;
}

export interface VillageHome {
  readonly owner?: number;
  readonly id: string;
  readonly tileX: number;
  readonly tileY: number;
  readonly footprintW: number;
  readonly footprintH: number;
}

const HUT_OFFSETS: ReadonlyArray<readonly [number, number, number]> = [
  [-6.12, .17, .81],
  [-3.68, 3.09, 1.46],
  [-1.28, 6.03, 1.07],
  [2.14, -5.58, .20],
  [6.54, -.56, .164],
];

function tileAt(map: TerrainMapView, x: number, y: number): number {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return TerrainId.Water;
  return map.tiles[ty * map.width + tx] ?? TerrainId.Water;
}

function overlapsHome(home: VillageHome, x: number, y: number): boolean {
  return (
    x + 2 > home.tileX - 0.4 &&
    y + 2 > home.tileY - 0.4 &&
    x < home.tileX + home.footprintW + 0.4 &&
    y < home.tileY + home.footprintH + 0.4
  );
}

export function villageHutsForHomes(
  homes: readonly VillageHome[],
  map: TerrainMapView | null,
  occupiedBuildings: readonly VillageHome[] = homes,
): VillageHut[] {
  const huts: VillageHut[] = [];
  for (const home of homes) {
    if (home.id !== "home_base") continue;
    const cx = home.tileX + home.footprintW * 0.5;
    const cz = home.tileY + home.footprintH * 0.5;
    for (const [ox, oz, yaw] of HUT_OFFSETS) {
      const tileX = cx + ox - 1;
      const tileY = cz + oz - 1;
      if (map !== null) {
        if (tileAt(map, tileX + 1, tileY + 1) === TerrainId.Water) continue;
        if (tileAt(map, tileX, tileY) === TerrainId.Water) continue;
      }
      if (occupiedBuildings.some((b) => overlapsHome(b, tileX, tileY) && b.id !== "home_base")) continue;
      if (overlapsHome(home, tileX, tileY)) continue;
      huts.push({ owner:home.owner ?? 0, tileX, tileY, yaw, scale: 0.915 + ((huts.length * 17) % 5) * 0.038 });
    }
  }
  return huts;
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
