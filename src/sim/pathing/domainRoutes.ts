/**
 * Derived navigation for the two non-land domains. Nothing is stored in
 * the replay: every route comes from the same tile, footprint and order
 * columns on both sides of a save. Idle matches allocate neither grid.
 */
import { fxAtan2, fxDiv, fxMul, type Fixed } from "../math/fixed";
import { SIM_TICK_HZ } from "../world/clock";
import type { EconomySession } from "../world/session";
import type { SimWorld } from "../worldState";
import { tileCenter, tileOf } from "./avoidance";
import { clampWorld, fxLen, speedPerTick } from "./fxUtil";
import { NavGrid, TILE_BLOCKED, TILE_OPEN } from "./navgrid";
import { navigableWater } from "./perimeter";
import { landingCell, regionAt } from "./regions";
import { routeStep } from "./route";

const water = new WeakMap<SimWorld, NavGrid>();
const sky = new WeakMap<SimWorld, NavGrid>();

/** Reuse the same flow fields until a water tile or an occupied slip changes. */
export function waterRoutes(world: SimWorld): NavGrid {
  const { mapWidth, mapHeight } = world.match;
  let grid = water.get(world);
  if (!grid || grid.width !== mapWidth || grid.height !== mapHeight) {
    water.set(world, grid = new NavGrid(mapWidth, mapHeight));
  }
  let changed = false;
  for (let i = 0; i < grid.walk.length; i++) {
    const next = navigableWater(world, i) ? TILE_OPEN : TILE_BLOCKED;
    if (next === grid.walk[i]) continue;
    grid.walk[i] = next;
    changed = true;
  }
  if (changed) grid.costVersion++;
  return grid;
}

/** Aircraft can cross land, rivers and buildings. An Energy Barrier is a
 * one-tile gate that only its own planes may traverse. Most flights need
 * no grid at all. Compare only the barrier list, once per active step. */
export function airRoutes(session: EconomySession): NavGrid | null {
  const { world, registry } = session;
  const { buildings: b, match: { mapWidth, mapHeight } } = world;
  let grid = sky.get(world);
  if (grid && (grid.width !== mapWidth || grid.height !== mapHeight)) grid = undefined;
  let seen = 0;
  for (let i = 0; i < b.count; i++) {
    if (!b.alive[i] || registry.buildings[b.typeIndex[i]!]?.id !== "energy_wall") continue;
    const gate = grid?.gates[seen];
    seen++;
    if (!gate || gate.slot !== i || gate.owner !== b.owner[i] ||
        gate.tiles[0] !== b.tileY[i]! * mapWidth + b.tileX[i]!) {
      grid = undefined;
      break;
    }
  }
  if (grid && seen === grid.gates.length) return grid;
  sky.delete(world);
  if (!seen) return null;
  grid = new NavGrid(mapWidth, mapHeight);
  for (let i = 0; i < b.count; i++) {
    const def = registry.buildings[b.typeIndex[i]!];
    if (!b.alive[i] || def?.id !== "energy_wall") continue;
    grid.addGate(i, b.owner[i]!, b.tileX[i]!, b.tileY[i]!, def.footprint);
  }
  sky.set(world, grid);
  return grid;
}

/** Project a vessel stranded by an older save or a new foundation back
 * onto its nearest legal tile. This never runs for a normal water route. */
function recoverCell(grid: NavGrid, owner: number, x: number, y: number): number {
  let best = -1, distance = Infinity;
  for (let i = 0; i < grid.walk.length; i++) {
    if (grid.walk[i] === TILE_BLOCKED) continue;
    const tx = i % grid.width, ty = Math.floor(i / grid.width);
    const d = (tx - x) ** 2 + (ty - y) ** 2;
    if (d < distance && grid.isWalkable(tx, ty, owner)) {
      best = i;
      distance = d;
    }
  }
  return best;
}

/** Advance by at most one simulation step, stopping at a reachable shore
 * for a land click. A route waypoint by itself never ends the order. */
export function moveTowardPoint(
  world: SimWorld, slot: number, targetX: Fixed, targetY: Fixed, speedFx: Fixed, grid?: NavGrid | null,
): boolean {
  const { entities: e, match: m } = world;
  const px = e.posX[slot]!, py = e.posY[slot]!, owner = e.owner[slot]!;
  const x = clampWorld(targetX, m.mapWidth), y = clampWorld(targetY, m.mapHeight);
  if (grid && !grid.isWalkable(tileOf(px), tileOf(py), owner)) {
    const cell = recoverCell(grid, owner, tileOf(px), tileOf(py));
    if (cell >= 0) {
      e.posX[slot] = tileCenter(cell % grid.width);
      e.posY[slot] = tileCenter(Math.floor(cell / grid.width));
      m.movedThisTick[slot] = 1;
    }
    return false;
  }
  const point = grid ? routeStep({ grid }, owner, px, py, x, y) : { x, y };
  const dx = point.x - px, dy = point.y - py;
  const dist = fxLen(dx, dy);
  const step = speedPerTick(speedFx, SIM_TICK_HZ);
  if (dist && step > 0) {
    e.posX[slot] = dist <= step ? point.x : px + fxDiv(fxMul(dx, step), dist);
    e.posY[slot] = dist <= step ? point.y : py + fxDiv(fxMul(dy, step), dist);
    e.facing[slot] = fxAtan2(dy, dx);
    m.movedThisTick[slot] = 1;
  }
  if (dist > step) return false;
  if (!grid || (point.x === x && point.y === y)) return true;
  // The last waypoint can be the center of the requested tile. Finish
  // the fractional step before marking the actual tap as reached.
  if (tileOf(point.x) === tileOf(x) && tileOf(point.y) === tileOf(y)) return false;
  const region = regionAt(grid, owner, tileOf(px), tileOf(py));
  return !!region && landingCell(grid, region, tileOf(x), tileOf(y)) === grid.index(tileOf(point.x), tileOf(point.y));
}
