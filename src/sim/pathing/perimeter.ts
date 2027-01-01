/** Work and melee range are measured to the nearest wall of a footprint. */
import { FX_HALF, fxFromInt, type Fixed } from "../math/fixed";
import { Terrain } from "../world/tileMap";
import type { SimWorld } from "../worldState";

export interface Footprint {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function buildingBox(world: SimWorld, slot: number, w: number, h: number): Footprint {
  return { x: world.buildings.tileX[slot] ?? 0, y: world.buildings.tileY[slot] ?? 0, w, h };
}

export function nearestWall(box: Footprint, px: Fixed, py: Fixed): { x: Fixed; y: Fixed } {
  return {
    x: Math.max(fxFromInt(box.x), Math.min(px, fxFromInt(box.x + box.w))),
    y: Math.max(fxFromInt(box.y), Math.min(py, fxFromInt(box.y + box.h))),
  };
}

export function openTile(world: SimWorld, x: number, y: number): boolean {
  const m = world.match;
  const i = y * m.mapWidth + x;
  return y >= 0 && x >= 0 && x < m.mapWidth && y < m.mapHeight &&
    m.tiles[i] !== Terrain.Water && m.occupied[i] === 0;
}

/** Fords are shared crossings. Open water is otherwise reserved for hulls. */
export function navigableWater(world: SimWorld, cell: number): boolean {
  const { tiles, occupied } = world.match;
  const terrain = tiles[cell];
  return (terrain === Terrain.Water || terrain === Terrain.Ford) && occupied[cell] === 0;
}

/** Find an open point around the rim, favouring the side the actor is on.
 * Spawning units prefer clear tiles over stacking on the doorway. */
export function perimeterPoint(
  world: SimWorld, box: Footprint, px: Fixed, py: Fixed, spawning: boolean | "ship" = false,
  additionalLandExit?: (x:number,y:number)=>boolean,
  waterExitFilter?: (x:number,y:number)=>boolean,
): { x: Fixed; y: Fixed } | undefined {
  let best: { x: Fixed; y: Fixed } | undefined;
  let cost = Infinity;
  const e = world.entities;
  for (let y = box.y - 1; y <= box.y + box.h; y++) {
    for (let x = box.x - 1; x <= box.x + box.w; x++) {
      if (x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h) continue;
      if (spawning === "ship") {
        const { mapWidth, mapHeight } = world.match;
        if (x < 0 || y < 0 || x >= mapWidth || y >= mapHeight || !navigableWater(world, y * mapWidth + x) || (waterExitFilter && !waterExitFilter(x,y))) continue;
      } else if (!openTile(world, x, y) && !additionalLandExit?.(x,y)) continue;
      const cx = fxFromInt(x) + FX_HALF;
      const cy = fxFromInt(y) + FX_HALF;
      // Level bounds keep squared fixed-point distances inside the exact integer range.
      const dx = cx - px, dy = cy - py;
      let d = dx * dx + dy * dy;
      if (spawning) {
        for (let i = 0; i < e.count; i++) {
          if (e.alive[i] !== 1) continue;
          if (((e.posX[i] ?? 0) >> 16) === x && ((e.posY[i] ?? 0) >> 16) === y) d += fxFromInt(16) ** 2;
        }
      }
      if (d < cost) {
        cost = d;
        best = { x: cx, y: cy };
      }
    }
  }
  return best;
}
