/** Connected ground for a move order. A diagonal may not cut corners,
 * so a four-neighbour flood gives exactly the components used by flow.
 * Keep this derived cache out of saves. Reservations are never stored. */
import type { NavGrid } from "./navgrid";

interface Region {
  labels: Int32Array;
  tag: number;
  goals: Map<number, number>;
}

interface RegionMap {
  version: number;
  queue: Int32Array;
  sides: Map<number, { labels: Int32Array; regions: Region[] }>;
}

const cache = new WeakMap<NavGrid, RegionMap>();

export function regionAt(grid: NavGrid, owner: number, x: number, y: number): Region | undefined {
  if (!grid.isWalkable(x, y, owner)) return;
  let map = cache.get(grid);
  if (!map) {
    map = { version: grid.costVersion, queue: new Int32Array(grid.walk.length), sides: new Map() };
    cache.set(grid, map);
  } else if (map.version !== grid.costVersion) {
    map.sides.clear();
    map.version = grid.costVersion;
  }
  // With no gates all players can use the same search.
  const key = grid.gates.length ? owner : -1;
  let side = map.sides.get(key);
  if (!side) {
    side = { labels: new Int32Array(grid.walk.length), regions: [] };
    map.sides.set(key, side);
  }
  const { labels, regions } = side;
  const start = grid.index(x, y);
  const known = labels[start]!;
  if (known) return regions[known - 1];

  const tag = regions.length + 1;
  const region = { labels, tag, goals: new Map<number, number>() };
  regions.push(region);
  const { queue } = map;
  const { width } = grid;
  let end = 1;
  queue[0] = start;
  labels[start] = tag;
  const visit = (i: number, x: number, y: number) => {
    if (labels[i] || !grid.isWalkable(x, y, owner)) return;
    queue[end++] = i;
    labels[i] = tag;
  };
  for (let cursor = 0; cursor < end; cursor++) {
    const i = queue[cursor]!, tx = i % width, ty = Math.floor(i / width);
    visit(i - 1, tx - 1, ty);
    visit(i + 1, tx + 1, ty);
    visit(i - width, tx, ty - 1);
    visit(i + width, tx, ty + 1);
  }
  return region;
}

/** Preserve a reachable order verbatim. If a click is across a sealed
 * river or wall, project it onto the nearest tile on our side. */
export function landingCell(grid: NavGrid, region: Region, x: number, y: number): number {
  const { width, height } = grid;
  const tx = Math.min(width - 1, Math.max(0, x)), ty = Math.min(height - 1, Math.max(0, y));
  const goal = grid.index(tx, ty);
  if (region.labels[goal] === region.tag) return goal;
  const cached = region.goals.get(goal);
  if (cached !== undefined) return cached;
  let best = -1, distance = Infinity;
  for (let i = 0; i < region.labels.length; i++) {
    if (region.labels[i] !== region.tag) continue;
    const d = (i % width - tx) ** 2 + (Math.floor(i / width) - ty) ** 2;
    if (d >= distance) continue;
    distance = d;
    best = i;
  }
  region.goals.set(goal, best);
  return best;
}
