/** A wood cell will be solid after indexing. Preserve narrow, walkable
 * routes to the accessible side of each deposit before planting timber. */
import { Terrain, tileIndex, type TileMap } from "../tileMap";
import type { GeneratedMap } from "./types";

interface Point { x: number; y: number }

function flood(map: TileMap, start: number, throughTrees: boolean, range = Infinity, throughWater = false) {
  const { width, tiles, occupied } = map;
  const from = new Int32Array(tiles.length).fill(-1);
  const steps = new Uint16Array(tiles.length);
  const queue = new Int32Array(tiles.length);
  const directions = [1, width, -1, -width];
  from[start] = start;
  queue[0] = start;
  let length = 1;
  for (let cursor = 0; cursor < length; cursor++) {
    const i = queue[cursor]!;
    if (steps[i]! >= range) break;
    for (const step of directions) {
      const j = i + step;
      if (j < 0 || j >= from.length || from[j] !== -1 || occupied[j]) continue;
      if (Math.abs(j % width - i % width) > 1) continue;
      if ((!throughWater && tiles[j] === Terrain.Water) || (!throughTrees && tiles[j] === Terrain.Forest)) continue;
      from[j] = i;
      steps[j] = steps[i]! + 1;
      queue[length++] = j;
    }
  }
  return { from, steps };
}

/** The finished map already marks timber, deposits and buildings occupied.
 * Only open water can be changed when laying down a new crossing. */
export function fordRoutes(map: TileMap, start: number) {
  return flood(map, start, true, Infinity, true);
}

function clearTrail(map: TileMap, from: Int32Array, goal: number, reserved?: Uint8Array) {
  let i = goal;
  if (from[i] === -1) return;
  while (from[i] !== i) {
    if (reserved) reserved[i] = 1;
    if (map.tiles[i] === Terrain.Forest) map.tiles[i] = Terrain.Grass;
    i = from[i]!;
  }
}

export function homeMask(map: TileMap, centers: readonly Point[], occupied: number): void {
  for (const c of centers) {
    for (let y = c.y - 2; y < c.y + 2; y++) {
      const i = tileIndex(map, c.x - 2, y);
      map.occupied.fill(occupied, i, i + 4);
    }
  }
}

export function workTrails(map: TileMap, c: Point, sites: readonly Point[]): Uint8Array {
  const { from, steps } = flood(map, tileIndex(map, c.x + 2, c.y - 1), true, 40);
  const reserved = new Uint8Array(map.tiles.length);
  for (const site of sites) {
    const i = tileIndex(map, site.x, site.y);
    let at = -1;
    for (const j of [i + 1, i - 1, i + map.width, i - map.width]) {
      if (from[j] === -1) continue;
      if (at === -1 || steps[j]! < steps[at]!) at = j;
      reserved[j] = 1;
      if (map.tiles[j] === Terrain.Forest) map.tiles[j] = Terrain.Grass;
    }
    if (at >= 0) clearTrail(map, from, at, reserved);
  }
  return reserved;
}

/** Never alter coastlines. On a continuous landmass, break a solid belt
 * of trees only if it would otherwise strand the two settlements. */
export function connectLand(g: GeneratedMap, centers: readonly Point[]): void {
  if (centers.length < 2) return;
  const { map } = g;
  const spawns = centers.map(c => tileIndex(map, c.x + 2, c.y - 1));
  const open = flood(map, spawns[0]!, false);
  if (spawns.every(i => open.from[i] !== -1)) return;
  const land = flood(map, spawns[0]!, true);
  for (const goal of spawns) {
    if (open.from[goal] !== -1 || land.from[goal] === -1) continue;
    // Backtrack only to the already reachable portion of the map.
    let i = goal;
    while (open.from[i] === -1) {
      if (map.tiles[i] === Terrain.Forest) map.tiles[i] = Terrain.Grass;
      if (g.typeId === "tournament") {
        const opposite = i + map.width - 1 - 2 * (i % map.width);
        if (map.tiles[opposite] === Terrain.Forest) map.tiles[opposite] = Terrain.Grass;
      }
      i = land.from[i]!;
    }
  }
}

/** Actual spawn positions, shared by selection, fog, pathing and rendering.
 * Leave a broad doorway and put workers on both village flanks. Prefer
 * exact reflected positions for opposing tournament starts. */
export function openingWorkers(map: TileMap, c: Point, count: number, mirror: boolean): Point[] {
  const hints = [[3, 2], [0, 3], [-4, 0], [2, -3], [-6, 5], [5, 2]] as const;
  return stagingTiles(map, c, Array.from({ length: count }, (_, i) => hints[i % hints.length]!), mirror, [], 5);
}

/** Optional reinforcements take up two diagonal ranks outside the door.
 * Stage around the actual workers and structures, including mirrored starts. */
export function openingArmy(
  map: TileMap, c: Point, count: number, mirror: boolean, occupied: Point[], hero: boolean,
): Point[] {
  const hints: [number, number][] = Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / 4);
    return [1 + (i % 4) + row, 4 - (i % 4) + row];
  });
  if (hero) hints.push([2, 1]);
  return stagingTiles(map, c, hints, mirror, occupied, 2);
}

function stagingTiles(
  map: TileMap, c: Point, hints: readonly (readonly [number, number])[],
  mirror: boolean, occupied: readonly Point[], separationSq: number,
): Point[] {
  const entry = tileIndex(map, c.x + 2, c.y - 1);
  const { from } = flood(map, entry, false, 16);
  const result: Point[] = [];
  for (const [dx, dy] of hints) {
    const startX = c.x + (mirror ? -dx - 1 : dx), startY = c.y + dy;
    let spot: Point | undefined;
    let cost = Infinity;
    for (let y = Math.max(0, c.y - 8); y < Math.min(c.y + 8, map.height); y++) {
      for (let x = Math.max(0, c.x - 8); x < Math.min(c.x + 8, map.width); x++) {
        const j = tileIndex(map, x, y);
        if (from[j] === -1 || map.occupied[j] || map.tiles[j] === Terrain.Water) continue;
        let d = (x - startX) ** 2 + (y - startY) ** 2;
        if (d >= cost) continue;
        const distance = (q: Point) => (x - q.x) ** 2 + (y - q.y) ** 2;
        if (result.some(q => distance(q) === 0) || occupied.some(q => distance(q) === 0)) continue;
        if (result.some(q => distance(q) < separationSq) || occupied.some(q => distance(q) < separationSq)) d += 1024;
        if (d >= cost) continue;
        spot = { x, y };
        cost = d;
      }
    }
    if (spot) result.push(spot);
  }
  return result;
}
