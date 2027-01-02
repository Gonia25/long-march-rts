import { fxFromInt, type Fixed } from "../math/fixed";
import { tileCenter, tileOf } from "./avoidance";
import { marchStep } from "./flowField";
import { landingCell, regionAt } from "./regions";
import type { NavGrid } from "./navgrid";
import type { CombatPathingSession } from "./session";

/** Fixed-point grid traversal. Check both edges at an exact corner. */
export function clearRoute(
  grid: NavGrid, owner: number, x: Fixed, y: Fixed, gx: Fixed, gy: Fixed,
): boolean {
  const endX = tileOf(gx), endY = tileOf(gy);
  let tx = tileOf(x), ty = tileOf(y);
  const sx = gx > x ? 1 : -1, sy = gy > y ? 1 : -1;
  const dx = Math.abs(gx - x), dy = Math.abs(gy - y);
  let xCross = Math.abs(fxFromInt(tx + (sx > 0 ? 1 : 0)) - x) * dy;
  let yCross = Math.abs(fxFromInt(ty + (sy > 0 ? 1 : 0)) - y) * dx;
  while (tx !== endX || ty !== endY) {
    const moveX = tx !== endX && (ty === endY || xCross <= yCross);
    const moveY = ty !== endY && (tx === endX || yCross <= xCross);
    if (moveX && moveY && (!grid.isWalkable(tx + sx, ty, owner) || !grid.isWalkable(tx, ty + sy, owner))) return false;
    if (moveX) {
      tx += sx;
      xCross += fxFromInt(1) * dy;
    }
    if (moveY) {
      ty += sy;
      yCross += fxFromInt(1) * dx;
    }
    if (!grid.isWalkable(tx, ty, owner)) return false;
  }
  return true;
}

/** The eight surrounding cells can change corner line-of-sight. */
export function besideTerrainCorner(grid:NavGrid, owner:number, tx:number, ty:number):boolean {
  return !grid.isWalkable(tx-1,ty,owner)||!grid.isWalkable(tx+1,ty,owner)||
    !grid.isWalkable(tx,ty-1,owner)||!grid.isWalkable(tx,ty+1,owner)||
    !grid.isWalkable(tx-1,ty-1,owner)||!grid.isWalkable(tx+1,ty-1,owner)||
    !grid.isWalkable(tx-1,ty+1,owner)||!grid.isWalkable(tx+1,ty+1,owner);
}

/** Skip the full flow-field calculation when there is a direct route.
 * For longer paths aim at the furthest reachable waypoint in the next few
 * cells. This removes most of the visible zig-zagging on diagonal marches. */
export function routeStep(
  session: Pick<CombatPathingSession, "grid">, owner: number, px: Fixed, py: Fixed, x: Fixed, y: Fixed, stable=false, terrainCorner?:boolean,
): { x: Fixed; y: Fixed } {
  const grid = session.grid;
  let gx = tileOf(x), gy = tileOf(y);
  const tx = tileOf(px), ty = tileOf(py);
  // Within a narrow cell, choose its deterministic flow successor instead
  // of a different line-of-sight waypoint every time the actor shifts a
  // fraction of a tile. The same cell now requests the same route direction.
  const narrow=stable&&(tx!==gx||ty!==gy)&&(terrainCorner??besideTerrainCorner(grid,owner,tx,ty))&&!clearRoute(grid,owner,tileCenter(tx),tileCenter(ty),x,y);
  if (!narrow && clearRoute(grid, owner, px, py, x, y)) return { x, y };
  const region = regionAt(grid, owner, tx, ty);
  if (!region) return { x: px, y: py };
  const landing = landingCell(grid, region, gx, gy);
  if (!grid.inBounds(gx, gy) || landing !== grid.index(gx, gy)) {
    gx = landing % grid.width;
    gy = Math.floor(landing / grid.width);
    x = tileCenter(gx);
    y = tileCenter(gy);
    if (!narrow && clearRoute(grid, owner, px, py, x, y)) return { x, y };
  }
  const goal = grid.index(gx, gy);
  let cell = grid.index(tx, ty);
  let wx = tx, wy = ty;
  let goalX = tileCenter(tx), goalY = tileCenter(ty);
  for (let i = 0; i < (narrow?1:5); i++) {
    const next = marchStep(grid, owner, cell, goal);
    if (next === cell) break;
    cell = next;
    wx = cell % grid.width;
    wy = Math.floor(cell / grid.width);
    const nextX = tileCenter(wx), nextY = tileCenter(wy);
    if (!clearRoute(grid, owner, px, py, nextX, nextY)) break;
    goalX = nextX;
    goalY = nextY;
  }
  return { x: goalX, y: goalY };
}
