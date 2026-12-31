/**
 * Deterministic homesteads. Paint these after the geographic script and
 * before wood is indexed. Distances use squared half-tiles so a resource
 * sits at the center of its square and the 4x4 Hearth between squares.
 */
import type { DataRegistry } from "../../data/registry";
import { DeterministicRng } from "../../math/rng";
import { foragePatchRange, parseFootprint, resourceIndexOf } from "../dataAccess";
import { HUT_BLOCKER, Terrain, terrainAt, tileIndex, type TileMap } from "../tileMap";
import { clearHutBlockers, markHutBlockers } from "../hutBlockers";
import { workTrails, homeMask, connectLand, ensureNavalAccess } from "./approaches";
import type { GeneratedMap, GeneratedSite, GeneratedStart } from "./types";
import { SHEEP_FOOD, DEER_FOOD } from "../herds";

interface Point { x: number; y: number }
interface Cell extends Point {
  index: number;
  d2: number;
  steps: number;
  jitter: number;
}
const sq = (n: number) => n * n;
const gap = (p: Point, q: Point) => sq(p.x - q.x) + sq(p.y - q.y);
const hearth = (s: GeneratedStart) => ({ x: s.tileX + 2, y: s.tileY + 2 });
const distance = (x: number, y: number, c: Point) => sq(2 * (x - c.x) + 1) + sq(2 * (y - c.y) + 1);
const land = (t: number) => t !== Terrain.Water && t !== Terrain.Ford;
const bump = (p: Point, x: number, y: number) => ({ x: p.x + x, y: p.y + y });

// Keep the courtyards, starting workers and a 3x3 construction pad open.
// Distances here include an apron for a worker beside a resource.
const huts = [[-6, 0], [-4, 3], [-1, 6], [2, -6], [6, -1]] as const;
function courtyard(x: number, y: number): boolean {
  if (x >= 2 && x <= 6 && y >= -2 && y <= 0) return true;
  if (x >= -5 && x <= -4 && y === -3) return true; // Hide-drying rack.
  if (x >= -2 && x <= 1 && y >= -2 && y <= 1) return true;
  for (const [hx, hy] of huts) {
    if (sq(x * 2 + 1 - hx * 2) + sq(y * 2 + 1 - hy * 2) < 20) return true;
  }
  return false;
}

/** Find space *on the original side of the water*. Shifting the start a
 * few tiles inland is preferable to replacing the river with a land bridge.
 * Fragmented archipelagos get one contiguous, irregular home island each. */
function chooseCenters(g: GeneratedMap): Point[] {
  const { width, height, map } = g;
  const centers: Point[] = [];
  const mirror = g.typeId === "tournament";
  const water = new Uint32Array((width + 1) * (height + 1));
  const stride = width + 1;
  for (let y = 0; y < height; y++) {
    let count = 0;
    for (let x = 0; x < width; x++) {
      if (!land(map.tiles[y * width + x]!)) count++;
      water[(y + 1) * stride + x + 1] = count + water[y * stride + x + 1]!;
    }
  }
  function wet(x: number, y: number, r: number): number {
    const a = (y - r) * stride, b = (y + r) * stride;
    return water[b + x + r]! + water[a + x - r]! - water[a + x + r]! - water[b + x - r]!;
  }
  for (const start of g.starts) {
    const target = hearth(start);
    let at = target;
    let score = Infinity;
    if (mirror && start.playerId % 2 === 1) {
      const first = centers[start.playerId - 1]!;
      at = { x: width - first.x, y: first.y };
    } else {
      for (let y = 10; y <= height - 10; y++) {
        for (let x = 10; x <= width - 10; x++) {
          const candidate = { x, y };
          let cost = gap(candidate, target);
          if (cost >= score) continue;
          if (centers.some(q => gap(candidate, q) < sq(32))) continue;
          if (mirror && x > width / 2 - 16) continue;
          // A stray group of tiny islands shouldn't displace a starting player.
          if (g.typeId !== "archipelago") {
            cost += wet(x, y, 7) * 70 + wet(x, y, 5) * 1000;
          }
          if (cost < score) { at = candidate; score = cost; }
        }
      }
    }
    start.tileX = at.x - 2;
    start.tileY = at.y - 2;
    centers.push(at);
    const rng = new DeterministicRng(g.seed ^ Math.imul(start.playerId + 1, 71239));
    const radius = g.typeId === "archipelago" ? 13 : 7;
    for (let dy = -radius - 1; dy <= radius; dy++) {
      for (let dx = -radius - 1; dx <= radius; dx++) {
        const x = at.x + dx, y = at.y + dy;
        if (x < 1 || y < 1 || x >= width - 1 || y >= height - 1) continue;
        const i = tileIndex(map, x, y);
        const d2 = distance(x, y, at);
        if (!land(map.tiles[i]!) && (d2 < sq(2 * radius + rng.nextInt(3)) || courtyard(dx, dy))) {
          map.tiles[i] = Terrain.Grass;
          map.elevation[i] = 1;
        }
      }
    }
  }
  return centers;
}

/** Bounded flood from the apron. A bank across the river is never a
 * player's first source of water, even if it is closer in a straight line. */
function walkableSites(map: TileMap, c: Point, rng: DeterministicRng) {
  const cells: Cell[] = [];
  const seed = tileIndex(map, c.x + 2, c.y);
  const seen = new Uint8Array(map.tiles.length);
  const parent = new Int32Array(map.tiles.length);
  seen[seed] = 1;
  parent[seed] = seed;
  const queue = [seed];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const i = queue[cursor]!;
    const x = i % map.width, y = Math.floor(i / map.width);
    const d2 = distance(x, y, c);
    if (d2 >= sq(8) && !courtyard(x - c.x, y - c.y) && land(map.tiles[i]!)) {
      cells.push({ x, y, index: i, d2, steps: seen[i]! - 1, jitter: rng.nextInt(64) });
    }
    if (seen[i]! > 36) continue;
    for (const j of [i + 1, i - 1, i + map.width, i - map.width]) {
      if (seen[j] || map.occupied[j] || map.tiles[j] === Terrain.Water) continue;
      const tx = j % map.width, ty = Math.floor(j / map.width);
      if (tx < 1 || ty < 1 || tx >= map.width - 1 || ty >= map.height - 1) continue;
      if (tx >= c.x - 2 && tx < c.x + 2 && ty >= c.y - 2 && ty < c.y + 2) continue;
      seen[j] = seen[i]! + 1;
      parent[j] = i;
      queue.push(j);
    }
  }
  // Reserve one complete approach to every new resource. In a narrow
  // cove the last animal in a herd must not block the rest of the herd.
  const path = new Uint8Array(map.tiles.length);
  function trail(i: number, reserve: boolean): boolean {
    if (path[i]) return false;
    while (i !== seed) {
      i = parent[i]!;
      if (map.occupied[i]) return false;
      if (reserve) path[i] = 1;
    }
    return true;
  }
  return { cells, trail };
}

function dressStart(g: GeneratedMap, registry: DataRegistry, c: Point, centers: Point[], seat: number): void {
  const { map } = g;
  const rng = new DeterministicRng(g.seed ^ Math.imul(0x9e3779b9, seat + 1));
  // The number and yield of animals is identical on every side of a match.
  const share = new DeterministicRng(g.seed ^ 0x7e67e53);
  const { cells: accessible, trail } = walkableSites(map, c, rng);
  const cells = g.typeId === "tournament"
    ? accessible.filter(p => !courtyard(c.x - p.x - 1, p.y - c.y))
    : accessible;
  const claimed: Cell[] = [];
  const local = cells.filter(p => p.d2 < sq(30) && p.steps <= 20);
  const nearOthers = (p: Point) => centers.some(q => q !== c && distance(p.x, p.y, q) < sq(32));
  const res = (id: string) => registry.resources.types[resourceIndexOf(registry, id)]!.site_capacity;
  // Ore needs dry working room on all sides and a clear line of sight.
  // Prefer an exposed shelf just beyond the decorative palisades.
  function orePenalty(p: Cell): number {
    let cost = p.d2 < 19 * 19 ? 160 : 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const t = terrainAt(map, p.x + dx, p.y + dy);
        if (!land(t)) cost += 340;
        if (t === Terrain.Forest) cost += 33;
      }
    }
    return cost;
  }
  // Prefer sites hugging a riverbank or a meadow edge, scatter grouped
  // objects around a shared seed point and leave working room between them.
  function choose(anchor: Point, min: number, max: number, spacing: number, feature?: "bank" | "ore"): Cell | undefined {
    let chosen: Cell | undefined;
    let cost = Infinity;
    for (const p of max <= 15 ? local : cells) {
      if (p.d2 < sq(2 * min) || p.d2 > sq(2 * max)) continue;
      if (map.occupied[p.index] || p.steps > max + 6) continue;
      if (g.typeId === "tournament" && p.x >= g.width / 2) continue;
      if (max > 15 && nearOthers(p)) continue;
      if (claimed.some(q => gap(p, q) < spacing)) continue;
      const edge = map.tiles[p.index] === Terrain.Riverbank;
      // Leave the drying rack and little courtyard piles unobstructed.
      const ax = p.x - c.x, ay = p.y - c.y;
      const clutter = ((ax >= -6 && ax <= -3 && ay >= -4 && ay <= -2) ||
        (ay === 4 && ax === 1) || (ay === 1 && ax === 4)) ? 750 : 0;
      const terrainCost = feature === "ore" ? orePenalty(p) : feature === "bank" && edge ? -4000 : 0;
      const score = gap(p, anchor) * 9 + p.jitter + p.steps + clutter + terrainCost;
      if (score < cost && trail(p.index, false)) { cost = score; chosen = p; }
    }
    return chosen;
  }
  function take(p: Cell, id: string, kind: GeneratedSite["kind"], amount: number): void {
    trail(p.index, true);
    claimed.push(p);
    if (map.tiles[p.index] === Terrain.Forest) map.tiles[p.index] = Terrain.Grass;
    map.occupied[p.index] = 1;
    g.sites.push({ resourceId: id, resourceIndex: resourceIndexOf(registry, id),
      tileX: p.x, tileY: p.y, remaining: amount, kind });
  }
  const bank = choose(bump(c, 7, 3 + rng.nextInt(3)), 5, 9, 4, "bank")!;
  take(bank, "water", map.tiles[bank.index] === Terrain.Riverbank ? "riverbank_water" : "spring", res("water"));
  const range = foragePatchRange(registry);
  const fruit = bump(c, 2 + rng.nextInt(3), 6 + rng.nextInt(2));
  for (let i = 0; i < 2; i++) {
    const p = choose(fruit, 6, 8, 4)!;
    take(p, "food", "forage", range.min + share.nextInt(range.max - range.min + 1));
  }
  function herd(sheep: boolean, n: number, target: Point): void {
    const min = sheep ? 4 : 9, max = sheep ? 7 : 13;
    for (let i = 0; i < n; i++) {
      const aim = sheep && i >= 2 ? bump(c, i === 4 ? -4 : -2, -5) : target;
      const p = choose(aim, min, max, sheep ? 2 : 4) ?? choose(aim, min, max, 2)!;
      take(p, "food", sheep ? "sheep" : "deer", sheep ? SHEEP_FOOD : DEER_FOOD);
    }
  }
  // Favor the lateral verge for sheep to leave the center lane free.
  herd(true, 4 + share.nextInt(3), bump(c, -6, 3 + rng.nextInt(4)));
  herd(false, 3 + share.nextInt(3), bump(c, -5 - rng.nextInt(6), 7 + rng.nextInt(4)));
  const ores = [
    ["stone", 8, 12, 8, -5],
    ["copper", 9, 14, -4, -10],
    ["gold", 10, 14, 12, 5],
  ] as const;
  for (const [id, min, max, ox, oy] of ores) {
    const target = bump(c, ox - 4 + rng.nextInt(9), oy - 4 + rng.nextInt(9));
    const p = choose(target, min, max, 16, "ore") ?? choose(target, min, max, 4, "ore")!;
    take(p, id, id, res(id));
  }
  const well = choose(bump(c, 9, -9), 10, 14, 9);
  if (well) take(well, "water", "aquifer", res("water"));
  // Reward exploration on connected land. Do not pave sea lanes or island
  // boundaries simply to fit an extra deposit.
  for (const [id] of ores) {
    const p = choose(bump(c, rng.nextInt(47) - 23, rng.nextInt(47) - 23), 18, 30, 36);
    if (p) take(p, id, id, res(id));
  }
  const trails = workTrails(map, c, claimed);
  function copse(target: Point, outer: boolean, count: number): void {
    const first = choose(target, outer ? 16 : 7, outer ? 22 : 9, 12) ??
      choose(target, outer ? 14 : 6, outer ? 22 : 10, 4) ?? target;
    const available = (outer ? cells : local).filter(p =>
      !trails[p.index] && !map.occupied[p.index] && p.d2 >= sq(outer ? 28 : 12) && p.d2 <= sq(outer ? 50 : 26) &&
      map.tiles[p.index] !== Terrain.Riverbank && !nearOthers(p) &&
      !claimed.some(q => gap(q, p) < 4) && (g.typeId !== "tournament" || p.x < g.width / 2));
    // A lopsided grove with a feathered edge instead of a stamped disk.
    const tip = bump(first, rng.nextInt(5) - 2, rng.nextInt(5) - 2);
    const score = (p: Cell) => Math.min(gap(p, first), gap(p, tip)) * 11 + p.jitter;
    available.sort((a, b) => score(a) - score(b));
    for (const p of available.slice(0, count)) map.tiles[p.index] = Terrain.Forest;
  }
  copse(bump(c, -7, -4 - rng.nextInt(4)), false, 28 + share.nextInt(16));
  copse(bump(c, 9 + rng.nextInt(8), -16), true, 38 + share.nextInt(23));
}

function mirrorTournament(g: GeneratedMap): void {
  const { width, height, map } = g;
  g.fordTiles = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width / 2; x++) {
      const i = y * width + x, j = (y + 1) * width - 1 - x;
      map.tiles[j] = map.tiles[i]!;
      map.elevation[j] = map.elevation[i]!;
      map.occupied[j] = map.occupied[i]!;
      if (map.tiles[i] === Terrain.Ford) g.fordTiles.push({ tileX: x, tileY: y }, { tileX: width - 1 - x, tileY: y });
    }
  }
  g.sites = g.sites.filter(s => s.tileX < width / 2);
  g.sites.push(...g.sites.map(s => ({ ...s, tileX: width - 1 - s.tileX })));
}

/** Every wood tile is accounted for exactly once. Place each 4×4 cluster's
 * first work point on its village-facing edge. Depletion advances it. */
function indexWood(g: GeneratedMap, registry: DataRegistry, centers: Point[]): void {
  const { width, height, map, woodRemaining } = g;
  const resourceIndex = resourceIndexOf(registry, "wood");
  const amount = registry.resources.types[resourceIndex]!.site_capacity;
  // Favor the side facing the village, but only where a lumberjack can
  // actually stand. Deeper clumps become accessible from a felled edge.
  const exposed = (x: number, y: number) => {
    const t = terrainAt(map, x, y);
    return t !== Terrain.Water && t !== Terrain.Forest && !map.occupied[tileIndex(map, x, y)];
  };
  for (let cy = 0; cy < height; cy += 4) {
    for (let cx = 0; cx < width; cx += 4) {
      let best = Infinity, at = -1, remaining = 0;
      const flip = g.typeId === "tournament" && cx >= width / 2;
      for (let y = cy; y < Math.min(cy + 4, height); y++) {
        for (let j = 0; j < 4 && cx + j < width; j++) {
          const x = cx + (flip ? 3 - j : j), i = y * width + x;
          if (map.tiles[i] !== Terrain.Forest) continue;
          woodRemaining[i] = amount;
          map.occupied[i] = 1;
          remaining += amount;
          let dist = Infinity;
          for (const c of centers) dist = Math.min(dist, distance(x, y, c));
          if (!exposed(x - 1, y) && !exposed(x + 1, y) && !exposed(x, y - 1) && !exposed(x, y + 1)) {
            dist += sq(width + height) * 4;
          }
          if (dist < best) { best = dist; at = i; }
        }
      }
      if (at >= 0) g.sites.push({ resourceId: "wood", resourceIndex, tileX: at % width, tileY: Math.floor(at / width), remaining, kind: "wood" });
    }
  }
}

export function establishOpenings(g: GeneratedMap, registry: DataRegistry): GeneratedMap {
  const { map, width } = g;
  const centers = chooseCenters(g);
  const ordinary = g.sites;
  g.sites = [];
  map.occupied.fill(0);
  // Retain the outer map's identity while keeping a clearing and access
  // routes around each base. Timber claims are indexed only at the end.
  for (const c of centers) {
    const level = Math.max(1, map.elevation[tileIndex(map, c.x, c.y)]!);
    for (let y = Math.max(0, c.y - 15); y < Math.min(g.height, c.y + 15); y++) {
      for (let x = Math.max(0, c.x - 15); x < Math.min(width, c.x + 15); x++) {
        const i = tileIndex(map, x, y);
        if (!land(map.tiles[i]!)) continue;
        const d = distance(x, y, c);
        if (x >= c.x - 2 && x < c.x + 2 && y >= c.y - 2 && y < c.y + 2) map.elevation[i] = level;
        else if (d < sq(30)) map.elevation[i] = Math.min(map.elevation[i]!, level + 1);
        if (d < sq(20) && map.tiles[i] === Terrain.Forest) map.tiles[i] = Terrain.Grass;
      }
    }
  }
  for (const s of ordinary) {
    const { tileX: x, tileY: y } = s;
    if (centers.some(c => distance(x, y, c) < sq(30))) continue;
    const i = tileIndex(map, x, y);
    if (map.occupied[i] || !land(terrainAt(map, x, y))) continue;
    if (map.tiles[i] === Terrain.Forest) map.tiles[i] = Terrain.Grass;
    map.occupied[i] = 1;
    g.sites.push(s);
  }
  homeMask(map, centers, 1);
  // Reserve actual hut walls when cutting routes through timber. The
  // broad courtyard already excludes the hut sites from resource choices.
  markHutBlockers(map, g.starts.map(s => ({ ...s, id: "home_base", footprintW: 4, footprintH: 4 })));
  if (g.typeId === "tournament") {
    // Hut art faces the camera on both sides. A mirrored path must pass
    // both the original and the reflected footprints.
    for (let i = map.occupied.indexOf(HUT_BLOCKER); i >= 0; i = map.occupied.indexOf(HUT_BLOCKER, i + 1)) {
      const opposite = i + width - 1 - 2 * (i % width);
      if (!map.occupied[opposite]) map.occupied[opposite] = HUT_BLOCKER;
    }
  }
  for (const [seat, c] of centers.entries()) {
    if (g.typeId === "tournament" && seat % 2 === 1) continue;
    dressStart(g, registry, c, centers, seat);
  }
  if (g.typeId === "tournament") mirrorTournament(g);
  connectLand(g, centers);
  const dock = registry.buildingsById.get("dockyard");
  if (dock) { const fp = parseFootprint(dock.footprint); ensureNavalAccess(g, centers, fp.w, fp.h); }
  clearHutBlockers(map);
  homeMask(map, centers, 0);
  g.fordTiles = g.fordTiles.filter(t => terrainAt(map, t.tileX, t.tileY) === Terrain.Ford);
  g.aquiferNodes = g.sites.filter(s => s.kind === "aquifer").map(({ tileX, tileY }) => ({ tileX, tileY }));
  // An aquifer is reserved during the scatter passes, but must be
  // available for the well itself when the game begins.
  for (const a of g.aquiferNodes) map.occupied[tileIndex(map, a.tileX, a.tileY)] = 0;
  indexWood(g, registry, centers);
  return g;
}
