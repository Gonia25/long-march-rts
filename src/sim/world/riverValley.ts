/**
 * Deterministic River Valley generator.
 * Dimensions, water/forest ratios, and site capacities come from DataRegistry.
 */

import type { DataRegistry } from "../data/registry";
import { DeterministicRng } from "../math/rng";
import { foragePatchRange, resourceIndexOf } from "./dataAccess";
import {
  Terrain,
  createEmptyTileMap,
  inBounds,
  setTerrain,
  terrainAt,
  tileIndex,
  type TileMap,
} from "./tileMap";

export interface GeneratedSite {
  resourceId: string;
  resourceIndex: number;
  tileX: number;
  tileY: number;
  remaining: number;
  kind: "riverbank_water" | "aquifer" | "stone" | "gold" | "copper" | "forage" | "wood";
}

export interface GeneratedStart {
  playerId: number;
  tileX: number;
  tileY: number;
}

export interface GeneratedRiverValleyMap {
  seed: number;
  sizeId: string;
  typeId: string;
  width: number;
  height: number;
  map: TileMap;
  woodRemaining: Uint16Array;
  sites: GeneratedSite[];
  aquiferNodes: Array<{ tileX: number; tileY: number }>;
  starts: GeneratedStart[];
  fordTiles: Array<{ tileX: number; tileY: number }>;
}

export interface RiverValleyOptions {
  sizeId?: string;
  playerCount?: number;
  typeId?: string;
}

function requireSize(registry: DataRegistry, sizeId: string | undefined) {
  const sizes = registry.maps.sizes;
  if (sizeId !== undefined) {
    const found = sizes.find((s) => s.id === sizeId);
    if (found === undefined) throw new Error(`Unknown map size '${sizeId}'`);
    return found;
  }
  const tiny = sizes.find((s) => s.id === "tiny") ?? sizes[0];
  if (tiny === undefined) throw new Error("maps.json has no sizes");
  return tiny;
}

function resolveMapType(registry: DataRegistry, typeId: string | undefined, rng: DeterministicRng) {
  const requested = typeId ?? "river_valley";
  if (requested === "random") {
    const scripts = registry.maps.types.filter((t) => t.id !== "random");
    const picked = scripts[rng.nextInt(Math.max(1, scripts.length))];
    if (picked === undefined) throw new Error("maps.json has no scripts");
    return picked;
  }
  const type = registry.maps.types.find((t) => t.id === requested) ?? registry.maps.types.find((t) => t.id === "river_valley");
  if (type === undefined) throw new Error("river_valley map type missing");
  return type;
}

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * Generate the signature River Valley map: central navigable river, shallow
 * fords, riverbank water, inland aquifers, quarries, veins, seams, and forage.
 */
export function generateRiverValleyMap(
  seed: number,
  registry: DataRegistry,
  options: RiverValleyOptions = {},
): GeneratedRiverValleyMap {
  const size = requireSize(registry, options.sizeId);
  const playerCount = options.playerCount ?? size.max_players;
  const width = size.width_tiles;
  const height = size.height_tiles;
  const rng = new DeterministicRng(seed >>> 0);
  const mapType = resolveMapType(registry, options.typeId, rng);
  const map = createEmptyTileMap(width, height);
  const woodRemaining = new Uint16Array(width * height);

  const waterTarget = Math.floor((width * height * mapType.water_pct) / 100);
  const riverHalf = Math.max(2, Math.floor(waterTarget / (height * 2)));
  const centerX = Math.floor(width / 2);
  const riverCenter: number[] = new Array<number>(height);
  let cx = centerX;
  for (let y = 0; y < height; y++) {
    const drift = rng.nextInt( 3) - 1;
    cx = clamp(cx + drift, riverHalf + 2, width - riverHalf - 3);
    riverCenter[y] = cx;
  }

  for (let y = 0; y < height; y++) {
    const mid = riverCenter[y] ?? centerX;
    for (let x = 0; x < width; x++) {
      const dist = Math.abs(x - mid);
      if (dist <= riverHalf) {
        setTerrain(map, x, y, Terrain.Water);
      } else if (dist === riverHalf + 1) {
        setTerrain(map, x, y, Terrain.Riverbank);
      } else {
        setTerrain(map, x, y, Terrain.Grass);
      }
      const elevBase = dist <= riverHalf ? 0 : dist <= riverHalf + 3 ? 1 : 2;
      map.elevation[tileIndex(map, x, y)] = elevBase;
    }
  }

  const fordCount = Math.max(2, Math.floor(height / 32));
  const fordTiles: Array<{ tileX: number; tileY: number }> = [];
  for (let i = 0; i < fordCount; i++) {
    const y = Math.floor(((i + 1) * height) / (fordCount + 1));
    const mid = riverCenter[y] ?? centerX;
    for (let x = mid - riverHalf; x <= mid + riverHalf; x++) {
      if (!inBounds(map, x, y)) continue;
      setTerrain(map, x, y, Terrain.Ford);
      fordTiles.push({ tileX: x, tileY: y });
      if (y + 1 < height) {
        setTerrain(map, x, y + 1, Terrain.Ford);
        fordTiles.push({ tileX: x, tileY: y + 1 });
      }
    }
  }

  const forestTarget = Math.floor((width * height * mapType.forest_pct) / 100);
  let forests = 0;
  let guard = 0;
  while (forests < forestTarget && guard < forestTarget * 8) {
    guard += 1;
    const x = rng.nextInt( width);
    const y = rng.nextInt( height);
    if (terrainAt(map, x, y) !== Terrain.Grass) continue;
    const radius = 2 + rng.nextInt( 3);
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy > radius * radius) continue;
        const tx = x + dx;
        const ty = y + dy;
        if (!inBounds(map, tx, ty)) continue;
        if (terrainAt(map, tx, ty) !== Terrain.Grass) continue;
        setTerrain(map, tx, ty, Terrain.Forest);
        forests += 1;
        if (forests >= forestTarget) break;
      }
      if (forests >= forestTarget) break;
    }
  }

  const sites: GeneratedSite[] = [];
  const aquiferNodes: Array<{ tileX: number; tileY: number }> = [];
  const used = new Set<string>();
  const keyOf = (x: number, y: number) => `${x},${y}`;

  const occupy = (x: number, y: number): boolean => {
    if (!inBounds(map, x, y)) return false;
    const key = keyOf(x, y);
    if (used.has(key)) return false;
    used.add(key);
    map.occupied[tileIndex(map, x, y)] = 1;
    return true;
  };

  const waterDef = registry.resources.types.find((t) => t.id === "water");
  const stoneDef = registry.resources.types.find((t) => t.id === "stone");
  const goldDef = registry.resources.types.find((t) => t.id === "gold");
  const copperDef = registry.resources.types.find((t) => t.id === "copper");
  const woodDef = registry.resources.types.find((t) => t.id === "wood");
  const foodDef = registry.resources.types.find((t) => t.id === "food");
  if (!waterDef || !stoneDef || !goldDef || !copperDef || !woodDef || !foodDef) {
    throw new Error("resources.json missing a required type");
  }
  const forageRange = foragePatchRange(registry);

  const addSite = (
    resourceId: string,
    x: number,
    y: number,
    remaining: number,
    kind: GeneratedSite["kind"],
  ): void => {
    if (!occupy(x, y)) return;
    sites.push({
      resourceId,
      resourceIndex: resourceIndexOf(registry, resourceId),
      tileX: x,
      tileY: y,
      remaining,
      kind,
    });
  };

  const bankSpacing = Math.max(6, Math.floor(height / 12));
  for (let y = 4; y < height - 4; y += bankSpacing) {
    const mid = riverCenter[y] ?? centerX;
    addSite("water", mid - riverHalf - 1, y, waterDef.site_capacity, "riverbank_water");
    addSite("water", mid + riverHalf + 1, y, waterDef.site_capacity, "riverbank_water");
  }

  const aquiferCount = Math.max(playerCount * 2, 4);
  for (let i = 0; i < aquiferCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const y = 8 + rng.nextInt( Math.max(1, height - 16));
    const mid = riverCenter[y] ?? centerX;
    const x = clamp(mid + side * (riverHalf + 8 + rng.nextInt( 10)), 2, width - 3);
    if (terrainAt(map, x, y) === Terrain.Water) continue;
    if (!occupy(x, y)) continue;
    aquiferNodes.push({ tileX: x, tileY: y });
    sites.push({
      resourceId: "water",
      resourceIndex: resourceIndexOf(registry, "water"),
      tileX: x,
      tileY: y,
      remaining: waterDef.site_capacity,
      kind: "aquifer",
    });
  }

  const placeInland = (
    resourceId: string,
    remaining: number,
    kind: GeneratedSite["kind"],
    count: number,
    ridgeBias: boolean,
  ): void => {
    for (let i = 0; i < count; i++) {
      for (let attempt = 0; attempt < 40; attempt++) {
        const y = 3 + rng.nextInt( Math.max(1, height - 6));
        const mid = riverCenter[y] ?? centerX;
        const side = rng.nextInt( 2) === 0 ? -1 : 1;
        const inland = ridgeBias ? riverHalf + 10 + rng.nextInt( 14) : riverHalf + 5 + rng.nextInt( 12);
        const x = clamp(mid + side * inland, 2, width - 3);
        const terrain = terrainAt(map, x, y);
        if (terrain === Terrain.Water || terrain === Terrain.Ford) continue;
        if (ridgeBias) {
          map.elevation[tileIndex(map, x, y)] = 3;
        }
        addSite(resourceId, x, y, remaining, kind);
        break;
      }
    }
  };

  const perPlayer = Math.max(2, playerCount);
  placeInland("stone", stoneDef.site_capacity, "stone", perPlayer * 2, false);
  placeInland("gold", goldDef.site_capacity, "gold", perPlayer * 2, true);
  placeInland("copper", copperDef.site_capacity, "copper", perPlayer * 2, true);

  const forageCount = perPlayer * 3;
  for (let i = 0; i < forageCount; i++) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const x = 2 + rng.nextInt( Math.max(1, width - 4));
      const y = 2 + rng.nextInt( Math.max(1, height - 4));
      if (terrainAt(map, x, y) !== Terrain.Grass) continue;
      const span = forageRange.max - forageRange.min + 1;
      const remaining = forageRange.min + rng.nextInt( span);
      addSite("food", x, y, remaining, "forage");
      break;
    }
  }

  const woodPerTree = woodDef.site_capacity;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (terrainAt(map, x, y) !== Terrain.Forest) continue;
      woodRemaining[tileIndex(map, x, y)] = woodPerTree;
    }
  }
  const cluster = 4;
  for (let cy = 0; cy < height; cy += cluster) {
    for (let cx = 0; cx < width; cx += cluster) {
      let remaining = 0;
      let siteX = -1;
      let siteY = -1;
      for (let y = cy; y < Math.min(height, cy + cluster); y++) {
        for (let x = cx; x < Math.min(width, cx + cluster); x++) {
          const wood = woodRemaining[tileIndex(map, x, y)] ?? 0;
          if (wood <= 0) continue;
          remaining += wood;
          if (siteX < 0 && (map.occupied[tileIndex(map, x, y)] ?? 0) === 0) {
            siteX = x;
            siteY = y;
          }
        }
      }
      if (remaining <= 0 || siteX < 0) continue;
      addSite("wood", siteX, siteY, remaining, "wood");
    }
  }

  const starts: GeneratedStart[] = [];
  for (let p = 0; p < playerCount; p++) {
    const side = p % 2 === 0 ? -1 : 1;
    const band = Math.floor(p / 2);
    const y = clamp(Math.floor(((band + 1) * height) / (Math.floor((playerCount + 1) / 2) + 1)), 8, height - 9);
    const mid = riverCenter[y] ?? centerX;
    const x = clamp(mid + side * (riverHalf + 12), 6, width - 7);
    starts.push({ playerId: p, tileX: x, tileY: y });
  }

  return {
    seed: seed >>> 0,
    sizeId: size.id,
    typeId: mapType.id,
    width,
    height,
    map,
    woodRemaining,
    sites,
    aquiferNodes,
    starts,
    fordTiles,
  };
}
