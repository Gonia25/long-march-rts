/**
 * Shared deterministic helpers for procedural map scripts.
 * Integer tile math only — no Math.sin / Math.cos / float state.
 */

import type { DataRegistry } from "../../data/registry";
import type { MapSizeDef, MapTypeDef } from "../../data/schema";
import { DeterministicRng } from "../../math/rng";
import { foragePatchRange, parseFootprint, resourceIndexOf } from "../dataAccess";
import {
  Terrain,
  createEmptyTileMap,
  inBounds,
  setTerrain,
  terrainAt,
  tileIndex,
  type TileMap,
} from "../tileMap";
import type { GeneratedMap, GeneratedSite, GeneratedStart, MapGenerateOptions } from "./types";

export function clampInt(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function requireSize(registry: DataRegistry, sizeId: string | undefined): MapSizeDef {
  const sizes = registry.maps.sizes;
  if (sizeId !== undefined) {
    const found = sizes.find((s) => s.id === sizeId);
    if (found === undefined) throw new Error(`Unknown map size '${sizeId}'`);
    return found;
  }
  const fallback = sizes.find((s) => s.id === "tiny") ?? sizes[0];
  if (fallback === undefined) throw new Error("maps.json has no sizes");
  return fallback;
}

export function requireType(registry: DataRegistry, typeId: string): MapTypeDef {
  const found = registry.maps.types.find((t) => t.id === typeId);
  if (found === undefined) throw new Error(`Unknown map type '${typeId}'`);
  return found;
}

export function resolvePlayerCount(size: MapSizeDef, requested: number | undefined): number {
  const maxPlayers = size.max_players;
  const count = requested ?? maxPlayers;
  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError(`playerCount must be a positive integer, got ${count}`);
  }
  return Math.min(count, maxPlayers);
}

export function resourceDef(registry: DataRegistry, id: string) {
  const def = registry.resources.types.find((t) => t.id === id);
  if (def === undefined) throw new Error(`resources.json missing '${id}'`);
  return def;
}

export function homeFootprint(registry: DataRegistry): { w: number; h: number } {
  const home = registry.buildingsById.get("home_base");
  if (home === undefined) throw new Error("home_base missing");
  return parseFootprint(home.footprint);
}

export interface MapCanvas {
  seed: number;
  size: MapSizeDef;
  mapType: MapTypeDef;
  playerCount: number;
  width: number;
  height: number;
  rng: DeterministicRng;
  map: TileMap;
  woodRemaining: Uint16Array;
  sites: GeneratedSite[];
  aquiferNodes: Array<{ tileX: number; tileY: number }>;
  starts: GeneratedStart[];
  fordTiles: Array<{ tileX: number; tileY: number }>;
  used: Set<string>;
}

export function createCanvas(
  seed: number,
  registry: DataRegistry,
  typeId: string,
  options: MapGenerateOptions,
): MapCanvas {
  const size = requireSize(registry, options.sizeId);
  const mapType = requireType(registry, typeId);
  const playerCount = resolvePlayerCount(size, options.playerCount);
  const width = size.width_tiles;
  const height = size.height_tiles;
  return {
    seed: seed >>> 0,
    size,
    mapType,
    playerCount,
    width,
    height,
    rng: new DeterministicRng(seed >>> 0),
    map: createEmptyTileMap(width, height),
    woodRemaining: new Uint16Array(width * height),
    sites: [],
    aquiferNodes: [],
    starts: [],
    fordTiles: [],
    used: new Set<string>(),
  };
}

export function fillGrass(canvas: MapCanvas, elevation = 1): void {
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      setTerrain(canvas.map, x, y, Terrain.Grass);
      canvas.map.elevation[tileIndex(canvas.map, x, y)] = elevation;
    }
  }
}

export function fillWater(canvas: MapCanvas): void {
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      setTerrain(canvas.map, x, y, Terrain.Water);
      canvas.map.elevation[tileIndex(canvas.map, x, y)] = 0;
    }
  }
}

export function paintDisk(
  canvas: MapCanvas,
  cx: number,
  cy: number,
  radius: number,
  terrain: number,
  elevation: number,
): void {
  const r2 = radius * radius;
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      if (!inBounds(canvas.map, x, y)) continue;
      if (distSq(x, y, cx, cy) > r2) continue;
      setTerrain(canvas.map, x, y, terrain);
      canvas.map.elevation[tileIndex(canvas.map, x, y)] = elevation;
    }
  }
}

export function paintRiverbankRing(canvas: MapCanvas): void {
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      if (terrainAt(canvas.map, x, y) !== Terrain.Grass) continue;
      if (touchesWater(canvas, x, y)) {
        setTerrain(canvas.map, x, y, Terrain.Riverbank);
      }
    }
  }
}

export function touchesWater(canvas: MapCanvas, x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      if (terrainAt(canvas.map, x + dx, y + dy) === Terrain.Water) return true;
    }
  }
  return false;
}

export function countTerrain(canvas: MapCanvas, terrain: number): number {
  let n = 0;
  for (let i = 0; i < canvas.map.tiles.length; i++) {
    if ((canvas.map.tiles[i] ?? 0) === terrain) n += 1;
  }
  return n;
}

export function waterTarget(canvas: MapCanvas): number {
  const pct = canvas.mapType.water_pct;
  if (pct < 0) return 0;
  return Math.floor((canvas.width * canvas.height * pct) / 100);
}

export function forestTarget(canvas: MapCanvas): number {
  const pct = canvas.mapType.forest_pct;
  if (pct < 0) return 0;
  return Math.floor((canvas.width * canvas.height * pct) / 100);
}

export function scatterForests(canvas: MapCanvas): void {
  const target = forestTarget(canvas);
  let forests = countTerrain(canvas, Terrain.Forest);
  let guard = 0;
  const limit = Math.max(1, target * 8);
  while (forests < target && guard < limit) {
    guard += 1;
    const x = canvas.rng.nextInt(canvas.width);
    const y = canvas.rng.nextInt(canvas.height);
    if (terrainAt(canvas.map, x, y) !== Terrain.Grass) continue;
    const radius = 2 + canvas.rng.nextInt(3);
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy > radius * radius) continue;
        const tx = x + dx;
        const ty = y + dy;
        if (!inBounds(canvas.map, tx, ty)) continue;
        if (terrainAt(canvas.map, tx, ty) !== Terrain.Grass) continue;
        setTerrain(canvas.map, tx, ty, Terrain.Forest);
        forests += 1;
        if (forests >= target) break;
      }
      if (forests >= target) break;
    }
  }
}

function occupy(canvas: MapCanvas, x: number, y: number): boolean {
  if (!inBounds(canvas.map, x, y)) return false;
  const key = `${x},${y}`;
  if (canvas.used.has(key)) return false;
  canvas.used.add(key);
  canvas.map.occupied[tileIndex(canvas.map, x, y)] = 1;
  return true;
}

export function addSite(
  canvas: MapCanvas,
  registry: DataRegistry,
  resourceId: string,
  x: number,
  y: number,
  remaining: number,
  kind: GeneratedSite["kind"],
): boolean {
  if (!occupy(canvas, x, y)) return false;
  canvas.sites.push({
    resourceId,
    resourceIndex: resourceIndexOf(registry, resourceId),
    tileX: x,
    tileY: y,
    remaining,
    kind,
  });
  return true;
}

export function placeRiverbankWater(canvas: MapCanvas, registry: DataRegistry): void {
  const water = resourceDef(registry, "water");
  const spacing = Math.max(water.max_civilians_per_site, Math.floor(canvas.height / 12));
  for (let y = 2; y < canvas.height - 2; y += spacing) {
    for (let x = 2; x < canvas.width - 2; x += spacing) {
      if (terrainAt(canvas.map, x, y) !== Terrain.Riverbank) continue;
      addSite(canvas, registry, "water", x, y, water.site_capacity, "riverbank_water");
    }
  }
}

export function placeAquifers(canvas: MapCanvas, registry: DataRegistry, count: number): void {
  const water = resourceDef(registry, "water");
  for (let i = 0; i < count; i++) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const x = 2 + canvas.rng.nextInt(Math.max(1, canvas.width - 4));
      const y = 2 + canvas.rng.nextInt(Math.max(1, canvas.height - 4));
      const terrain = terrainAt(canvas.map, x, y);
      if (terrain === Terrain.Water || terrain === Terrain.Ford) continue;
      if (!occupy(canvas, x, y)) continue;
      canvas.aquiferNodes.push({ tileX: x, tileY: y });
      canvas.sites.push({
        resourceId: "water",
        resourceIndex: resourceIndexOf(registry, "water"),
        tileX: x,
        tileY: y,
        remaining: water.site_capacity,
        kind: "aquifer",
      });
      break;
    }
  }
}

export function placeInlandResource(
  canvas: MapCanvas,
  registry: DataRegistry,
  resourceId: string,
  kind: GeneratedSite["kind"],
  count: number,
  ridgeBias: boolean,
): void {
  const def = resourceDef(registry, resourceId);
  for (let i = 0; i < count; i++) {
    for (let attempt = 0; attempt < 48; attempt++) {
      const x = 2 + canvas.rng.nextInt(Math.max(1, canvas.width - 4));
      const y = 2 + canvas.rng.nextInt(Math.max(1, canvas.height - 4));
      const terrain = terrainAt(canvas.map, x, y);
      if (terrain === Terrain.Water || terrain === Terrain.Ford) continue;
      if (ridgeBias) {
        canvas.map.elevation[tileIndex(canvas.map, x, y)] = Math.max(
          canvas.map.elevation[tileIndex(canvas.map, x, y)] ?? 1,
          3,
        );
      }
      if (addSite(canvas, registry, resourceId, x, y, def.site_capacity, kind)) break;
    }
  }
}

export function placeForage(canvas: MapCanvas, registry: DataRegistry, count: number): void {
  const range = foragePatchRange(registry);
  const span = range.max - range.min + 1;
  for (let i = 0; i < count; i++) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const x = 2 + canvas.rng.nextInt(Math.max(1, canvas.width - 4));
      const y = 2 + canvas.rng.nextInt(Math.max(1, canvas.height - 4));
      if (terrainAt(canvas.map, x, y) !== Terrain.Grass) continue;
      const remaining = range.min + canvas.rng.nextInt(span);
      if (addSite(canvas, registry, "food", x, y, remaining, "forage")) break;
    }
  }
}

export function placeWoodClusters(canvas: MapCanvas, registry: DataRegistry): void {
  const wood = resourceDef(registry, "wood");
  const woodPerTree = wood.site_capacity;
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      if (terrainAt(canvas.map, x, y) !== Terrain.Forest) continue;
      canvas.woodRemaining[tileIndex(canvas.map, x, y)] = woodPerTree;
    }
  }
  const cluster = 4;
  for (let cy = 0; cy < canvas.height; cy += cluster) {
    for (let cx = 0; cx < canvas.width; cx += cluster) {
      let remaining = 0;
      let siteX = -1;
      let siteY = -1;
      for (let y = cy; y < Math.min(canvas.height, cy + cluster); y++) {
        for (let x = cx; x < Math.min(canvas.width, cx + cluster); x++) {
          const amount = canvas.woodRemaining[tileIndex(canvas.map, x, y)] ?? 0;
          if (amount <= 0) continue;
          remaining += amount;
          if (siteX < 0 && (canvas.map.occupied[tileIndex(canvas.map, x, y)] ?? 0) === 0) {
            siteX = x;
            siteY = y;
          }
        }
      }
      if (remaining <= 0 || siteX < 0) continue;
      addSite(canvas, registry, "wood", siteX, siteY, remaining, "wood");
    }
  }
}

export function isLandStart(canvas: MapCanvas, x: number, y: number, footprint: { w: number; h: number }): boolean {
  for (let dy = 0; dy < footprint.h; dy++) {
    for (let dx = 0; dx < footprint.w; dx++) {
      const tx = x + dx;
      const ty = y + dy;
      if (!inBounds(canvas.map, tx, ty)) return false;
      const terrain = terrainAt(canvas.map, tx, ty);
      if (terrain === Terrain.Water || terrain === Terrain.Ford) return false;
    }
  }
  return true;
}

export function findLandNear(
  canvas: MapCanvas,
  x: number,
  y: number,
  footprint: { w: number; h: number },
): { tileX: number; tileY: number } {
  const startX = clampInt(x, 2, canvas.width - footprint.w - 2);
  const startY = clampInt(y, 2, canvas.height - footprint.h - 2);
  if (isLandStart(canvas, startX, startY, footprint)) return { tileX: startX, tileY: startY };
  const maxRadius = Math.max(canvas.width, canvas.height);
  for (let radius = 1; radius < maxRadius; radius++) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
        const tx = clampInt(startX + dx, 2, canvas.width - footprint.w - 2);
        const ty = clampInt(startY + dy, 2, canvas.height - footprint.h - 2);
        if (isLandStart(canvas, tx, ty, footprint)) return { tileX: tx, tileY: ty };
      }
    }
  }
  return { tileX: startX, tileY: startY };
}

export function placeRingStarts(canvas: MapCanvas, registry: DataRegistry): void {
  const footprint = homeFootprint(registry);
  const cx = Math.floor(canvas.width / 2);
  const cy = Math.floor(canvas.height / 2);
  const radius = Math.floor(Math.min(canvas.width, canvas.height) / 2) - Math.max(footprint.w, footprint.h) - 6;
  for (let p = 0; p < canvas.playerCount; p++) {
    const angleIndex = p;
    const steps = Math.max(1, canvas.playerCount);
    // Integer circle approximation: walk the diamond/square ring by player index.
    const perimeter = Math.max(8, radius * 8);
    const pos = Math.floor((angleIndex * perimeter) / steps);
    let x = cx;
    let y = cy;
    const side = Math.floor(perimeter / 4);
    if (pos < side) {
      x = cx - radius + Math.floor((pos * (radius * 2)) / Math.max(1, side));
      y = cy - radius;
    } else if (pos < side * 2) {
      x = cx + radius;
      y = cy - radius + Math.floor(((pos - side) * (radius * 2)) / Math.max(1, side));
    } else if (pos < side * 3) {
      x = cx + radius - Math.floor(((pos - side * 2) * (radius * 2)) / Math.max(1, side));
      y = cy + radius;
    } else {
      x = cx - radius;
      y = cy + radius - Math.floor(((pos - side * 3) * (radius * 2)) / Math.max(1, side));
    }
    const land = findLandNear(canvas, x, y, footprint);
    canvas.starts.push({ playerId: p, tileX: land.tileX, tileY: land.tileY });
  }
}

export function finishResources(canvas: MapCanvas, registry: DataRegistry): void {
  scatterForests(canvas);
  paintRiverbankRing(canvas);
  placeRiverbankWater(canvas, registry);
  const perPlayer = Math.max(2, canvas.playerCount);
  placeAquifers(canvas, registry, Math.max(canvas.playerCount * 2, 4));
  placeInlandResource(canvas, registry, "stone", "stone", perPlayer * 2, false);
  placeInlandResource(canvas, registry, "gold", "gold", perPlayer * 2, true);
  placeInlandResource(canvas, registry, "copper", "copper", perPlayer * 2, true);
  placeForage(canvas, registry, perPlayer * 3);
  placeWoodClusters(canvas, registry);
}

export function toGeneratedMap(canvas: MapCanvas): GeneratedMap {
  return {
    seed: canvas.seed,
    sizeId: canvas.size.id,
    typeId: canvas.mapType.id,
    width: canvas.width,
    height: canvas.height,
    map: canvas.map,
    woodRemaining: canvas.woodRemaining,
    sites: canvas.sites,
    aquiferNodes: canvas.aquiferNodes,
    starts: canvas.starts,
    fordTiles: canvas.fordTiles,
  };
}

export function hashGeneratedMap(generated: GeneratedMap): string {
  let hash = 2166136261;
  const mix = (value: number): void => {
    hash ^= value >>> 0;
    hash = Math.imul(hash, 16777619);
  };
  mix(generated.seed);
  mix(generated.width);
  mix(generated.height);
  for (let i = 0; i < generated.map.tiles.length; i++) {
    mix(generated.map.tiles[i] ?? 0);
    mix(generated.map.elevation[i] ?? 0);
  }
  for (const site of generated.sites) {
    mix(site.tileX);
    mix(site.tileY);
    mix(site.remaining);
    mix(site.resourceIndex);
  }
  for (const start of generated.starts) {
    mix(start.tileX);
    mix(start.tileY);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
