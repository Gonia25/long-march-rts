import { fxFloorToInt } from "../math/fixed";
import { openTile } from "../pathing/perimeter";
import type { SimWorld } from "../worldState";

/** Food in one animal. The first collection fells the animal and the
 * remaining food, including partial hauls, survives save and load. */
export const SHEEP_FOOD = 110;
export const DEER_FOOD = 155;

/** A single short flight before the catch. Move the actual target so
 * hunters pursue it and the same slot can still be clicked or saved.
 * Do not leap a river, a tree or a neighboring animal. */
export function flushDeer(world: SimWorld, site: number, hunter: number): void {
  const { entities: e, resourceSites: sites, match: m } = world;
  const x = sites.tileX[site]!, y = sites.tileY[site]!;
  const hx = fxFloorToInt(e.posX[hunter]!), hy = fxFloorToInt(e.posY[hunter]!);
  const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const;
  let toX = x, toY = y, score = 0;
  for (const [dx, dy] of dirs) {
    if (dx * (x - hx) + dy * (y - hy) <= 0) continue;
    let tx = x, ty = y;
    for (let k = 0; k < (dx && dy ? 2 : 3); k++) {
      if (!openTile(world, tx + dx, ty + dy)) break;
      if (dx && dy && (!openTile(world, tx + dx, ty) || !openTile(world, tx, ty + dy))) break;
      tx += dx;
      ty += dy;
      const d = (tx - hx) ** 2 + (ty - hy) ** 2;
      if (d <= score) continue;
      let clear = true;
      for (let i = 0; i < e.count; i++) {
        if (e.alive[i] && fxFloorToInt(e.posX[i]!) === tx && fxFloorToInt(e.posY[i]!) === ty) {
          clear = false;
          break;
        }
      }
      if (clear) { score = d; toX = tx; toY = ty; }
    }
  }
  m.occupied[y * m.mapWidth + x] = 0;
  m.occupied[toY * m.mapWidth + toX] = 1;
  sites.tileX[site] = toX;
  sites.tileY[site] = toY;
}
