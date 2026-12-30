/**
 * Cached Dijkstra integration / flow fields on the 1×1 navgrid.
 * Shared by every unit marching to the same goal tile.
 */

import type { NavGrid } from "./navgrid";

const CARDINAL_COST = 10;
const DIAGONAL_COST = 14;
const UNREACHABLE = 0x3fffffff;

const DIRS: ReadonlyArray<{ dx: number; dy: number; cost: number }> = [
  { dx: 1, dy: 0, cost: CARDINAL_COST },
  { dx: -1, dy: 0, cost: CARDINAL_COST },
  { dx: 0, dy: 1, cost: CARDINAL_COST },
  { dx: 0, dy: -1, cost: CARDINAL_COST },
  { dx: 1, dy: 1, cost: DIAGONAL_COST },
  { dx: 1, dy: -1, cost: DIAGONAL_COST },
  { dx: -1, dy: 1, cost: DIAGONAL_COST },
  { dx: -1, dy: -1, cost: DIAGONAL_COST },
];

export interface FlowField {
  goalX: number;
  goalY: number;
  owner: number;
  costVersion: number;
  integration: Int32Array;
  flowX: Int8Array;
  flowY: Int8Array;
}

class MinHeap {
  private readonly keys: number[] = [];
  private readonly vals: number[] = [];

  get size(): number {
    return this.keys.length;
  }

  push(key: number, val: number): void {
    this.keys.push(key);
    this.vals.push(val);
    this.bubbleUp(this.keys.length - 1);
  }

  pop(): { key: number; val: number } | undefined {
    if (this.keys.length === 0) return undefined;
    const key = this.keys[0] ?? 0;
    const val = this.vals[0] ?? 0;
    const lastKey = this.keys.pop();
    const lastVal = this.vals.pop();
    if (this.keys.length > 0 && lastKey !== undefined && lastVal !== undefined) {
      this.keys[0] = lastKey;
      this.vals[0] = lastVal;
      this.bubbleDown(0);
    }
    return { key, val };
  }

  private less(i: number, j: number): boolean {
    const ki = this.keys[i] ?? 0;
    const kj = this.keys[j] ?? 0;
    if (ki !== kj) return ki < kj;
    return (this.vals[i] ?? 0) < (this.vals[j] ?? 0);
  }

  private bubbleUp(index: number): void {
    let i = index;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(i, p)) break;
      this.swap(i, p);
      i = p;
    }
  }

  private bubbleDown(index: number): void {
    let i = index;
    const n = this.keys.length;
    for (;;) {
      const l = i * 2 + 1;
      const r = l + 1;
      let best = i;
      if (l < n && this.less(l, best)) best = l;
      if (r < n && this.less(r, best)) best = r;
      if (best === i) break;
      this.swap(i, best);
      i = best;
    }
  }

  private swap(i: number, j: number): void {
    const tk = this.keys[i] ?? 0;
    const tv = this.vals[i] ?? 0;
    this.keys[i] = this.keys[j] ?? 0;
    this.vals[i] = this.vals[j] ?? 0;
    this.keys[j] = tk;
    this.vals[j] = tv;
  }
}

export function buildFlowField(grid: NavGrid, goalX: number, goalY: number, owner: number): FlowField {
  const n = grid.width * grid.height;
  const integration = new Int32Array(n);
  integration.fill(UNREACHABLE);
  const flowX = new Int8Array(n);
  const flowY = new Int8Array(n);
  const goal = grid.nearestWalkable(goalX, goalY, owner);
  const goalIdx = grid.index(goal.x, goal.y);
  integration[goalIdx] = 0;

  const heap = new MinHeap();
  heap.push(0, goalIdx);

  while (heap.size > 0) {
    const node = heap.pop();
    if (node === undefined) break;
    const idx = node.val;
    const cost = node.key;
    if (cost !== (integration[idx] ?? UNREACHABLE)) continue;
    const tx = idx % grid.width;
    const ty = (idx / grid.width) | 0;
    for (const dir of DIRS) {
      const nx = tx + dir.dx;
      const ny = ty + dir.dy;
      if (!grid.isWalkable(nx, ny, owner)) continue;
      if (dir.dx !== 0 && dir.dy !== 0) {
        if (!grid.isWalkable(tx + dir.dx, ty, owner) || !grid.isWalkable(tx, ty + dir.dy, owner)) {
          continue;
        }
      }
      const nIdx = grid.index(nx, ny);
      const nextCost = cost + dir.cost;
      if (nextCost < (integration[nIdx] ?? UNREACHABLE)) {
        integration[nIdx] = nextCost;
        heap.push(nextCost, nIdx);
      }
    }
  }

  for (let ty = 0; ty < grid.height; ty++) {
    for (let tx = 0; tx < grid.width; tx++) {
      const idx = grid.index(tx, ty);
      const here = integration[idx] ?? UNREACHABLE;
      if (here >= UNREACHABLE) continue;
      let best = here;
      let bestDx = 0;
      let bestDy = 0;
      let bestIdx = idx;
      for (const dir of DIRS) {
        const nx = tx + dir.dx;
        const ny = ty + dir.dy;
        if (!grid.isWalkable(nx, ny, owner)) continue;
        const nIdx = grid.index(nx, ny);
        const nCost = integration[nIdx] ?? UNREACHABLE;
        if (nCost < best || (nCost === best && nIdx < bestIdx && (dir.dx !== 0 || dir.dy !== 0))) {
          best = nCost;
          bestDx = dir.dx;
          bestDy = dir.dy;
          bestIdx = nIdx;
        }
      }
      flowX[idx] = bestDx;
      flowY[idx] = bestDy;
    }
  }

  return {
    goalX: goal.x,
    goalY: goal.y,
    owner,
    costVersion: grid.costVersion,
    integration,
    flowX,
    flowY,
  };
}

export class FlowFieldCache {
  private readonly fields = new Map<string, FlowField>();

  get(grid: NavGrid, goalX: number, goalY: number, owner: number): FlowField {
    const key = `${goalX},${goalY},${owner},${grid.costVersion}`;
    const cached = this.fields.get(key);
    if (cached !== undefined) return cached;
    const built = buildFlowField(grid, goalX, goalY, owner);
    this.fields.set(key, built);
    if (this.fields.size > 64) {
      const first = this.fields.keys().next().value;
      if (first !== undefined) this.fields.delete(first);
    }
    return built;
  }

  clear(): void {
    this.fields.clear();
  }
}

export function sampleFlow(grid: NavGrid, field: FlowField, tx: number, ty: number): { dx: number; dy: number } {
  if (!grid.inBounds(tx, ty)) return { dx: 0, dy: 0 };
  const idx = grid.index(tx, ty);
  return { dx: field.flowX[idx] ?? 0, dy: field.flowY[idx] ?? 0 };
}
