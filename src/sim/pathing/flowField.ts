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

  get firstCost(): number {
    return this.keys[0] ?? UNREACHABLE;
  }

  push(key: number, val: number): void {
    this.keys.push(key);
    this.vals.push(val);
    this.bubbleUp(this.keys.length - 1);
  }

  popInto(out: { key: number; val: number }): boolean {
    if (this.keys.length === 0) return false;
    out.key = this.keys[0] ?? 0;
    out.val = this.vals[0] ?? 0;
    const lastKey = this.keys.pop();
    const lastVal = this.vals.pop();
    if (this.keys.length > 0 && lastKey !== undefined && lastVal !== undefined) {
      this.keys[0] = lastKey;
      this.vals[0] = lastVal;
      this.bubbleDown(0);
    }
    return true;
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

/**
 * A shared reverse search. A single worker turning a corner should not run
 * Dijkstra over the entire map. Stop when the requesting tile is settled,
 * then expand the same frontier for the next unit marching to this goal.
 * Only settled costs may be sampled, so cache eviction never affects orders.
 */
class FlowSearch {
  readonly field: FlowField;
  private readonly heap = new MinHeap();
  private readonly settled: Uint8Array;

  constructor(private readonly grid: NavGrid, goalX: number, goalY: number, owner: number) {
    const n = grid.width * grid.height;
    const goal = grid.nearestWalkable(goalX, goalY, owner);
    const index = grid.index(goal.x, goal.y);
    const integration = new Int32Array(n).fill(UNREACHABLE);
    integration[index] = 0;
    this.settled = new Uint8Array(n);
    this.field = {
      goalX: goal.x, goalY: goal.y, owner, costVersion: grid.costVersion,
      integration, flowX: new Int8Array(n), flowY: new Int8Array(n),
    };
    this.heap.push(0, index);
  }

  expandTo(origin = -1, maxCost = UNREACHABLE): FlowField {
    const { grid, heap, field, settled } = this;
    const { integration, flowX, flowY, owner } = field;
    if (settled[origin]) return field;
    const node = {key:0,val:0};
    while (heap.size > 0 && heap.firstCost <= maxCost) {
      if (!heap.popInto(node)) break;
      const idx = node.val;
      if (settled[idx] || node.key !== integration[idx]) continue;
      settled[idx] = 1;
      const tx = idx % grid.width, ty = (idx / grid.width) | 0;
      for (const dir of DIRS) {
        const nx = tx + dir.dx, ny = ty + dir.dy;
        if (!grid.isWalkable(nx, ny, owner)) continue;
        const next = grid.index(nx, ny);
        if (settled[next]) continue;
        const cost = node.key + dir.cost;
        if (cost >= (integration[next] ?? UNREACHABLE)) continue;
        if (dir.dx && dir.dy &&
            (!grid.isWalkable(tx, ny, owner) || !grid.isWalkable(nx, ty, owner))) continue;
        // Record the incoming step during relaxation. The deterministic
        // cost/index heap resolves ties and no diagonal can cross a wall.
        integration[next] = cost;
        flowX[next] = -dir.dx;
        flowY[next] = -dir.dy;
        heap.push(cost, next);
      }
      if (idx === origin) break;
    }
    return field;
  }
}

export function buildFlowField(grid: NavGrid, goalX: number, goalY: number, owner: number): FlowField {
  return new FlowSearch(grid, goalX, goalY, owner).expandTo();
}


/**
 * The formation solver can give every soldier a different landing cell.
 * Retaining a whole reverse field per soldier thrashes the field cache, even
 * if the next order only moves the origin one square. Keep just the settled
 * paths, with a single scratch search per grid. Shared radius/leash queries
 * still use the bounded Dijkstra fields below.
 *
 * Search backwards with consistent octile distance. Among all optimal
 * predecessors choose the lowest (cost, tile),
 * exactly the one that wins the original reverse Dijkstra relaxation.
 */
class MarchRoutes {
  private readonly buckets = Array.from({length: 15}, (): number[] => []);
  private readonly cost: Int32Array;
  private readonly parent: Int32Array;
  private readonly stamp: Int32Array;
  private serial = 0;
  private version = -1;
  private readonly hops = new Map<number,number>();

  constructor(private readonly grid: NavGrid) {
    const n = grid.walk.length;
    this.cost = new Int32Array(n);
    this.parent = new Int32Array(n);
    this.stamp = new Int32Array(n);
  }

  next(owner: number, from: number, goal: number): number {
    if (from === goal) return from;
    const { grid, cost, parent, stamp, hops } = this;
    const n = cost.length, width = grid.width;
    if (this.version !== grid.costVersion) {
      this.version = grid.costVersion;
      hops.clear();
    }
    const offset = (owner * n + goal) * n;
    const known = hops.get(offset + from);
    if (known !== undefined) return known;
    if (this.serial === 0x7fffffff) { this.stamp.fill(0); this.serial = 0; }
    const serial = ++this.serial;
    // Movement costs are 10/14. The octile priority is monotone, even,
    // and increases by at most 28 in a single step. Fifteen buckets cover
    // that entire frontier. FIFO order within a bucket is immaterial since
    // we finish every optimal tie before publishing any of the hops.
    const { buckets } = this;
    const ox = from % width, oy = (from / width) | 0;
    let priority = octile(goal % width - ox, ((goal / width) | 0) - oy);
    for (const bucket of buckets) bucket.length = 0;
    cost[goal] = 0;
    stamp[goal] = serial;
    buckets[(priority >> 1) % 15]!.push(goal);
    let pending = 1;
    let best = UNREACHABLE;
    for (; pending && priority <= best; priority += 2) {
      const queue = buckets[(priority >> 1) % 15]!;
      for (let cursor = 0; cursor < queue.length; ++cursor) {
        const idx = queue[cursor]!;
        pending--;
        if (stamp[idx] === -serial) continue; // stale entry after a shorter discovery
        stamp[idx] = -serial;
        if (idx === from) continue;
        const g = cost[idx]!;
        const x = idx % width, y = (idx / width) | 0;
        for (const dir of DIRS) {
          const nx = x + dir.dx, ny = y + dir.dy;
          if (!grid.inBounds(nx, ny)) continue;
          const next = ny * width + nx;
          const distance = g + dir.cost;
          const previous = Math.abs(stamp[next]!) === serial ? cost[next]! : UNREACHABLE;
          if (distance > previous || !grid.isWalkable(nx, ny, owner)) continue;
          if (dir.dx && dir.dy && (!grid.isWalkable(nx,y,owner) || !grid.isWalkable(x,ny,owner))) continue;
          if (distance === previous) {
            const prior = parent[next]!;
            if (g < cost[prior]! || (g === cost[prior] && idx < prior)) parent[next] = idx;
            continue;
          }
          const rank = distance + octile(nx-ox, ny-oy);
          if (rank > best) continue;
          stamp[next] = serial;
          cost[next] = distance;
          parent[next] = idx;
          if (next === from) best = distance;
          buckets[(rank >> 1) % 15]!.push(next);
          pending++;
        }
      }
      queue.length = 0;
    }
    if (best === UNREACHABLE) return from;
    if (hops.size >= 65536) hops.clear();
    for (let p = from; p !== goal; p = parent[p]!) {
      if (hops.has(offset + p)) break;
      hops.set(offset + p, parent[p]!);
    }
    return parent[from]!;

  }
}

function octile(dx: number, dy: number): number {
  const x = Math.abs(dx), y = Math.abs(dy);
  return CARDINAL_COST * Math.max(x,y) + (DIAGONAL_COST - CARDINAL_COST) * Math.min(x,y);
}

const routes = new WeakMap<NavGrid, MarchRoutes>();

/** A single exact step between tiles in the same connected region. */
export function marchStep(grid: NavGrid, owner: number, origin: number, goal: number): number {
  let cache = routes.get(grid);
  if (!cache) {
    cache = new MarchRoutes(grid);
    routes.set(grid, cache);
  }
  return cache.next(owner, origin, goal);
}

export class FlowFieldCache {
  private readonly fields = new Map<number, FlowSearch>();
  private grid?: NavGrid;
  private version = -1;

  private search(grid: NavGrid, goalX: number, goalY: number, owner: number): FlowSearch {
    if (grid !== this.grid || grid.costVersion !== this.version) {
      this.clear();
      this.grid = grid;
      this.version = grid.costVersion;
    }
    const cells = grid.width * grid.height;
    const key = owner * cells + grid.index(goalX, goalY);
    let search = this.fields.get(key);
    if (search) {
      // Retain hot destinations while waves containing one-off approaches
      // stream past them. Eviction still cannot change any settled path.
      this.fields.delete(key);
      this.fields.set(key, search);
    } else {
      search = new FlowSearch(grid, goalX, goalY, owner);
      this.fields.set(key, search);
      // Bound the integration arrays to ~24 MiB for very large maps.
      const limit = Math.max(4, Math.min(64, Math.floor(24 * 1024 * 1024 / (7 * cells))));
      if (this.fields.size > limit) {
        const first = this.fields.keys().next().value;
        if (first !== undefined) this.fields.delete(first);
      }
    }
    return search;
  }

  get(grid: NavGrid, goalX: number, goalY: number, owner: number, origin = -1): FlowField {
    return this.search(grid, goalX, goalY, owner).expandTo(origin);
  }

  /** Stop at the chase limit. A distant ford should never require a full
   * map search just to decide whether to break off from a march. */
  withinSteps(grid: NavGrid, goalX: number, goalY: number, owner: number, origin: number, steps: number): boolean {
    if (!grid.isWalkable(goalX, goalY, owner)) return false;
    const limit = steps * CARDINAL_COST;
    const field = this.search(grid, goalX, goalY, owner).expandTo(origin, limit);
    return field.integration[origin]! <= limit;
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
