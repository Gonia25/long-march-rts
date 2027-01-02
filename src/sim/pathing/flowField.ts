/**
 * Cached Dijkstra integration / flow fields on the 1×1 navgrid.
 * Shared by every unit marching to the same goal tile.
 */

import { TILE_GATE, type NavGrid } from "./navgrid";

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


/** A cached suffix packs remaining cost * tileCount + next tile. Every
 * suffix is present up to its destination. Evict complete destinations so
 * invalidation never has to trust a broken chain. */
class MarchTree extends Map<number, number> {
  expanded = 0;
  searches = 0;
}

interface MarchGraph {
  version: number;
  accessVersion:number;
  open: Uint8Array;
  edges: Uint16Array;
}

const MAX_HOPS = 65536;
const MASK_READY = 256;

/** Compute outgoing arcs on first expansion only. Bits follow DIRS, with
 * each diagonal requiring both orthogonal sides as well as its endpoint. */
function marchEdges(graph: MarchGraph, cell: number, x: number, width: number): number {
  const { open, edges } = graph;
  const known = edges[cell]!;
  if (known) return known;
  let mask = MASK_READY;
  if (x + 1 < width && open[cell + 1]) mask |= 1;
  if (x > 0 && open[cell - 1]) mask |= 2;
  if (cell + width < open.length && open[cell + width]) mask |= 4;
  if (cell >= width && open[cell - width]) mask |= 8;
  if ((mask & 5) === 5 && open[cell + width + 1]) mask |= 16;
  if ((mask & 9) === 9 && open[cell - width + 1]) mask |= 32;
  if ((mask & 6) === 6 && open[cell + width - 1]) mask |= 64;
  if ((mask & 10) === 10 && open[cell - width - 1]) mask |= 128;
  edges[cell] = mask;
  return mask;
}

/** Removing edges cannot improve the old shortest path or introduce a
 * preferred tie. Check every retained edge, including diagonal supports.
 *
 * An improvement or a new tie after an opening must touch a newly open
 * cell, or cut a diagonal past it. In the second case detouring via the
 * support costs exactly 2*10 - 14 more. Thus an octile lower bound via
 * each opening strictly greater than old cost + 6 excludes both cases.
 * In doubt discard the entire destination, never a partial chain. */
function stillOptimal(tree: MarchTree, goal: number, open: Uint8Array, width: number, added: number[]): boolean {
  if (!open[goal]) return false;
  const gx = goal % width, gy = (goal / width) | 0;
  const slack = 2 * CARDINAL_COST - DIAGONAL_COST;
  for (const [cell, value] of tree) {
    const next = value % open.length;
    if (!open[cell] || !open[next]) return false;
    const x = cell % width, y = (cell / width) | 0;
    const dx = next % width - x;
    if (dx && next !== cell + dx && (!open[cell + dx] || !open[next - dx])) return false;
    for (const via of added) {
      const vx = via % width, vy = (via / width) | 0;
      const low = octile(vx - x, vy - y) + octile(vx - gx, vy - gy);
      if (low <= Math.floor(value / open.length) + slack) return false;
    }
  }
  return true;
}

// Repeated failures to join a cached suffix can cost far more than searching
// the whole map. Only promote destinations that have spent substantial work.
// Bound the backing direction planes across *all* owners, not per player.
const FRONT_BYTES = 4 * 1024 * 1024;
const MAX_FRONTS = 80;

/**
 * Resumable reverse Dijkstra for a heavily shared, exact owner/goal pair.
 * Divide 10/14 by two: every pending distance lies in [current,current+7].
 * Eight circular queues therefore need no heap or absolute distance plane.
 * One byte per tile: 0 unseen, low nibble 1..8 incoming arc (9 root),
 * high nibble 1..8 queue + 1 while tentative, zero only when settled.
 */
class MarchFront {
  private readonly queues = Array.from({length: 8}, (): number[] => []);
  private cursor = 0;
  private pending = 1;

  constructor(readonly state: Uint8Array, goal: number) {
    state[goal] = 16 | 9;
    this.queues[0]!.push(goal);
  }

  next(graph: MarchGraph, from: number, width: number, offsets: readonly number[]): number {
    const { state, queues } = this;
    const cached = state[from]!;
    if (cached && cached < 16) return from - offsets[cached - 1]!;
    while (this.pending) {
      const q = queues[this.cursor]!;
      if (!q.length) {
        this.cursor = (this.cursor + 1) & 7;
        continue;
      }
      const cell = q.pop()!;
      this.pending--;
      const mark = state[cell]!;
      if (mark < 16) continue; // stale longer entry, already settled
      state[cell] = mark & 15;
      const mask = marchEdges(graph, cell, cell % width, width);
      for (let d = 0; d < 8; d++) {
        if (!(mask & (1 << d))) continue;
        const next = cell + offsets[d]!;
        const old = state[next]!;
        const step = d < 4 ? 5 : 7;
        if (old) {
          if (old < 16) continue;
          const ahead = ((old >> 4) - 1 - this.cursor) & 7;
          if (ahead < step) continue;
          if (ahead === step) {
            // Equal path length: the lower-cost predecessor took the
            // longer (diagonal) final edge. Then prefer smaller tile ID.
            const prior = (old & 15) - 1;
            if ((d >= 4 && prior < 4) ||
                ((d < 4) === (prior < 4) && offsets[d]! > offsets[prior]!)) {
              state[next] = (old & 240) | (d + 1);
            }
            continue;
          }
        }
        const bucket = (this.cursor + step) & 7;
        state[next] = ((bucket + 1) << 4) | (d + 1);
        queues[bucket]!.push(next);
        this.pending++;
      }
      // Expand before pausing, so later origins can travel via this tile.
      if (cell === from) return cell - offsets[(mark & 15) - 1]!;
    }
    return from;
  }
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
  private readonly graphs = new Map<number, MarchGraph>();
  private readonly trees = new Map<number, MarchTree>();
  private hopCount = 0;
  private readonly offsets: number[];
  private readonly fronts = new Map<number, MarchFront>();
  private readonly frontLimit: number;
  private readonly spare: Uint8Array[] = [];

  // Every owner with exactly the same access to the actual gates has
  // an identical graph, suffix tree and reverse search frontier. Maps
  // without gates (including maritime paths) share one cache across all
  // seats. Recompute the equivalence classes only when terrain/access
  // changes; use actual walk/owner columns, not just gate-record metadata.
  private passageVersion=-1;
  private passageAccessVersion=-1;
  private readonly passageOwners=new Uint8Array(8);

  private passageOwner(owner:number):number{
    if(owner<0||owner>=8)return owner;
    const {grid}=this;
    if(this.passageVersion!==grid.costVersion || this.passageAccessVersion!==grid.gateAccessVersion){
      let present=0;
      for(let i=grid.walk.indexOf(TILE_GATE);i>=0;i=grid.walk.indexOf(TILE_GATE,i+1)){
        const gate=grid.gateOwner[i]!;
        if(gate>=0&&gate<8)present|=1<<gate;
      }
      const classes=new Map<number,number>();
      for(let p=0;p<8;p++){
        let access=0;
        for(let g=0;g<8;g++)if((present&(1<<g))&&grid.canPassGate(p,g))access|=1<<g;
        let canonical=classes.get(access);
        if(canonical===undefined){canonical=p;classes.set(access,p);}
        this.passageOwners[p]=canonical;
      }
      this.passageVersion=grid.costVersion;
      this.passageAccessVersion=grid.gateAccessVersion;
    }
    return this.passageOwners[owner]!;
  }

  private promote(key: number, goal: number): MarchFront {
    if (this.fronts.size >= this.frontLimit) {
      const first = this.fronts.keys().next().value!;
      this.spare.push(this.fronts.get(first)!.state);
      this.fronts.delete(first);
    }
    const plane = this.spare.pop()?.fill(0) ?? new Uint8Array(this.cost.length);
    const front = new MarchFront(plane, goal);
    this.fronts.set(key, front);
    return front;
  }

  private forget(key: number, tree: MarchTree): void {
    this.hopCount -= tree.size;
    this.trees.delete(key);
  }

  private graph(owner: number): MarchGraph {
    const { grid } = this;
    const n = grid.walk.length, width = grid.width;
    let graph = this.graphs.get(owner);
    if (graph?.version === grid.costVersion && graph.accessVersion===grid.gateAccessVersion) return graph;
    const fresh = !graph;
    if (!graph) {
      graph = { version: grid.costVersion, accessVersion:grid.gateAccessVersion, open: new Uint8Array(n), edges: new Uint16Array(n) };
      this.graphs.set(owner, graph);
    }
    const { open } = graph;
    const added: number[] = [];
    let changed = false;
    for (let cell = 0; cell < n; cell++) {
      const pass = grid.isWalkable(cell % width, (cell / width) | 0, owner) ? 1 : 0;
      if (open[cell] === pass) continue;
      if (!fresh && pass && added.length <= 16) added.push(cell);
      open[cell] = pass;
      changed = true;
    }
    graph.version = grid.costVersion;
    graph.accessVersion=grid.gateAccessVersion;
    if (!changed || fresh) return graph;
    graph.edges.fill(0);
    const base = owner * n;
    // A frontier includes tentative as well as settled cells. It cannot
    // use the weaker suffix test: restart on any actual owner graph edit.
    for (const [key, front] of this.fronts) {
      if (key < base || key >= base + n) continue;
      this.spare.push(front.state);
      this.fronts.delete(key);
    }
    for (const [key, tree] of this.trees) {
      const goal = key - base;
      if (goal < 0 || goal >= n) continue;
      tree.expanded = tree.searches = 0;
      // Large terrain edits are cheaper to rebuild than to prove unchanged.
      if (added.length > 16 || !stillOptimal(tree, goal, open, width, added)) this.forget(key, tree);
    }
    return graph;
  }

  constructor(private readonly grid: NavGrid) {
    const n = grid.walk.length;
    this.offsets = DIRS.map(dir => dir.dx + dir.dy * grid.width);
    this.frontLimit = Math.min(MAX_FRONTS, Math.floor(FRONT_BYTES / n));
    this.cost = new Int32Array(n);
    this.parent = new Int32Array(n);
    this.stamp = new Int32Array(n);
  }

  next(owner: number, from: number, goal: number): number {
    if (from === goal) return from;
    owner=this.passageOwner(owner);
    const { grid, cost, parent, stamp, trees } = this;
    const n = cost.length, width = grid.width;
    const graph = this.graph(owner);
    const key = owner * n + goal;
    let tree = trees.get(key);
    const known = tree?.get(from);
    if (known !== undefined) return known % n;
    const hot = this.fronts.get(key);
    if (hot) return hot.next(graph, from, width, this.offsets);
    if (this.frontLimit && tree && tree.searches >= 2 && tree.expanded >= n / 4) {
      tree.expanded = tree.searches = 0;
      return this.promote(key, goal).next(graph, from, width, this.offsets);
    }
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
    let expanded = 0;
    let pending = 1;
    let best = UNREACHABLE;
    for (; pending && priority <= best; priority += 2) {
      const queue = buckets[(priority >> 1) % 15]!;
      for (let cursor = 0; cursor < queue.length; ++cursor) {
        const idx = queue[cursor]!;
        pending--;
        if (stamp[idx] === -serial) continue; // stale entry after a shorter discovery
        expanded++;
        stamp[idx] = -serial;
        if (idx === from) continue;
        const g = cost[idx]!;
        const x = idx % width, y = (idx / width) | 0;
        const mask = marchEdges(graph, idx, x, width);
        for (let d = 0; d < 8; d++) {
          if (!(mask & (1 << d))) continue;
          const dir = DIRS[d]!;
          const nx = x + dir.dx, ny = y + dir.dy;
          const next = ny * width + nx;
          const distance = g + dir.cost;
          const previous = Math.abs(stamp[next]!) === serial ? cost[next]! : UNREACHABLE;
          if (distance > previous) continue;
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
    if (!tree) trees.set(key, tree = new MarchTree());
    tree.expanded += expanded;
    tree.searches++;
    for (let p = from; p !== goal && !tree.has(p); p = parent[p]!) {
      tree.set(p, cost[p]! * n + parent[p]!);
      this.hopCount++;
    }
    // Bound all players together. Retire oldest destinations in small
    // batches, amortizing Map iteration without flushing the other fronts.
    if (this.hopCount > MAX_HOPS) {
      for (const [oldKey, oldTree] of trees) {
        this.forget(oldKey, oldTree);
        if (this.hopCount <= MAX_HOPS * 7 / 8) break;
      }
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
