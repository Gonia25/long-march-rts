/** Shared village plan, using integer hundredths of a tile. The same
 * clearance and water tests drive visible huts and navigation blockers. */
import { Terrain, type TileMap } from "./tileMap";

export interface VillageHome {
  readonly owner?: number;
  readonly id: string;
  readonly tileX: number;
  readonly tileY: number;
  readonly footprintW: number;
  readonly footprintH: number;
}

export interface HutAnchor {
  owner: number;
  x100: number;
  y100: number;
  yaw1000: number;
}

const HUTS = [
  [-612, 17, 810],
  [-368, 309, 1460],
  [-128, 603, 1070],
  [214, -558, 200],
  [654, -56, 164],
] as const;

type Ground = Pick<TileMap, "width" | "height" | "tiles">;

function dry(map: Ground, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < map.width && y < map.height && map.tiles[y * map.width + x] !== Terrain.Water;
}

function overlaps(b: VillageHome, x: number, y: number): boolean {
  return x + 140 > b.tileX * 100 && y + 140 > b.tileY * 100 &&
    x - 140 < (b.tileX + b.footprintW) * 100 && y - 140 < (b.tileY + b.footprintH) * 100;
}

export function visibleHuts(
  homes: readonly VillageHome[], map: Ground | null, buildings: readonly VillageHome[] = homes,
): HutAnchor[] {
  const anchors: HutAnchor[] = [];
  for (const home of homes) {
    if (home.id !== "home_base") continue;
    const cx = home.tileX * 100 + home.footprintW * 50;
    const cy = home.tileY * 100 + home.footprintH * 50;
    for (const [ox, oy, yaw1000] of HUTS) {
      const x100 = cx + ox, y100 = cy + oy;
      const tx = Math.floor(x100 / 100), ty = Math.floor(y100 / 100);
      if (map && (!dry(map, tx, ty) || !dry(map, tx - 1, ty - 1))) continue;
      if (overlaps(home, x100, y100)) continue;
      if (buildings.some(b => b.id !== "home_base" && overlaps(b, x100, y100))) continue;
      anchors.push({ owner: home.owner ?? 0, x100, y100, yaw1000 });
    }
  }
  return anchors;
}
