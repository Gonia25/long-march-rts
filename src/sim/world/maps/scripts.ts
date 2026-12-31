/**
 * Deterministic painters for the ten maps.json scripts.
 * Water/forest ratios, sizes, and resource capacities come from DataRegistry.
 */

import type { DataRegistry } from "../../data/registry";
import { fxSqrtInt } from "../../math/fixed";
import { generateRiverValleyMap } from "../riverValley";
import { Terrain, inBounds, setTerrain, terrainAt, tileIndex } from "../tileMap";
import {
  clampInt,
  createCanvas,
  fillGrass,
  fillWater,
  findLandNear,
  finishResources,
  homeFootprint,
  paintDisk,
  placeRingStarts,
  toGeneratedMap,
  waterTarget,
  type MapCanvas,
} from "./common";
import type { GeneratedMap, MapGenerateOptions } from "./types";

function channelHalfWidth(canvas: MapCanvas): number {
  const target = waterTarget(canvas);
  return Math.max(2, Math.floor(target / (Math.max(canvas.width, canvas.height) * 2)));
}

export function generateRiverValleyScript(
  seed: number,
  registry: DataRegistry,
  options: MapGenerateOptions = {},
): GeneratedMap {
  return generateRiverValleyMap(seed, registry, {
    ...(options.sizeId !== undefined ? { sizeId: options.sizeId } : {}),
    ...(options.playerCount !== undefined ? { playerCount: options.playerCount } : {}),
    typeId: "river_valley",
    ...(options.mapLayoutVersion !== undefined ? { mapLayoutVersion: options.mapLayoutVersion } : {}),
  });
}

export function generateTwinContinents(
  seed: number,
  registry: DataRegistry,
  options: MapGenerateOptions = {},
): GeneratedMap {
  const canvas = createCanvas(seed, registry, "twin_continents", options);
  fillGrass(canvas, 1);
  const half = channelHalfWidth(canvas);
  const vertical = canvas.rng.nextInt(2) === 0;
  if (vertical) {
    const mid = Math.floor(canvas.width / 2);
    for (let y = 0; y < canvas.height; y++) {
      const drift = canvas.rng.nextInt(3) - 1;
      const cx = clampInt(mid + drift, half + 4, canvas.width - half - 5);
      for (let x = cx - half; x <= cx + half; x++) {
        if (!inBounds(canvas.map, x, y)) continue;
        setTerrain(canvas.map, x, y, Terrain.Water);
        canvas.map.elevation[tileIndex(canvas.map, x, y)] = 0;
      }
    }
  } else {
    const mid = Math.floor(canvas.height / 2);
    for (let x = 0; x < canvas.width; x++) {
      const drift = canvas.rng.nextInt(3) - 1;
      const cy = clampInt(mid + drift, half + 4, canvas.height - half - 5);
      for (let y = cy - half; y <= cy + half; y++) {
        if (!inBounds(canvas.map, x, y)) continue;
        setTerrain(canvas.map, x, y, Terrain.Water);
        canvas.map.elevation[tileIndex(canvas.map, x, y)] = 0;
      }
    }
  }
  finishResources(canvas, registry);
  const footprint = homeFootprint(registry);
  for (let p = 0; p < canvas.playerCount; p++) {
    const left = p % 2 === 0;
    const band = Math.floor(p / 2);
    const bands = Math.max(1, Math.ceil(canvas.playerCount / 2));
    // A horizontal channel separates north/south, not west/east. The old
    // two-seat horizontal layout placed both on the same continent.
    const horizontal = !vertical && canvas.mapLayoutVersion !== 1;
    const x = horizontal ? Math.floor(((band + 1) * canvas.width) / (bands + 1))
      : left ? Math.floor(canvas.width / 5) : Math.floor((canvas.width * 4) / 5);
    const y = horizontal ? (left ? Math.floor(canvas.height / 5) : Math.floor((canvas.height * 4) / 5))
      : Math.floor(((band + 1) * canvas.height) / (bands + 1));
    const land = findLandNear(canvas, x, y, footprint);
    canvas.starts.push({ playerId: p, tileX: land.tileX, tileY: land.tileY });
  }
  return toGeneratedMap(canvas, registry);
}

export function generateHighlands(
  seed: number,
  registry: DataRegistry,
  options: MapGenerateOptions = {},
): GeneratedMap {
  const canvas = createCanvas(seed, registry, "highlands", options);
  fillGrass(canvas, 1);
  const plateaus = Math.max(3, canvas.playerCount + 1);
  for (let i = 0; i < plateaus; i++) {
    const cx = 8 + canvas.rng.nextInt(Math.max(1, canvas.width - 16));
    const cy = 8 + canvas.rng.nextInt(Math.max(1, canvas.height - 16));
    const radius = 6 + canvas.rng.nextInt(8);
    const elev = 2 + (i % 3);
    paintDisk(canvas, cx, cy, radius, Terrain.Grass, elev);
  }
  const lakes = Math.max(2, Math.floor(waterTarget(canvas) / Math.max(1, canvas.width)));
  for (let i = 0; i < lakes; i++) {
    const cx = 6 + canvas.rng.nextInt(Math.max(1, canvas.width - 12));
    const cy = 6 + canvas.rng.nextInt(Math.max(1, canvas.height - 12));
    paintDisk(canvas, cx, cy, 2 + canvas.rng.nextInt(3), Terrain.Water, 0);
  }
  finishResources(canvas, registry);
  placeRingStarts(canvas, registry);
  return toGeneratedMap(canvas, registry);
}

export function generateArchipelago(
  seed: number,
  registry: DataRegistry,
  options: MapGenerateOptions = {},
): GeneratedMap {
  const canvas = createCanvas(seed, registry, "archipelago", options);
  fillWater(canvas);
  const landTarget = canvas.width * canvas.height - waterTarget(canvas);
  let land = 0;
  const islands = Math.max(canvas.playerCount * 3, 8);
  for (let i = 0; i < islands && land < landTarget; i++) {
    const cx = 6 + canvas.rng.nextInt(Math.max(1, canvas.width - 12));
    const cy = 6 + canvas.rng.nextInt(Math.max(1, canvas.height - 12));
    const radius = 4 + canvas.rng.nextInt(6);
    paintDisk(canvas, cx, cy, radius, Terrain.Grass, 1);
  }
  land = 0;
  for (let i = 0; i < canvas.map.tiles.length; i++) {
    if ((canvas.map.tiles[i] ?? 0) !== Terrain.Water) land += 1;
  }
  let guard = 0;
  while (land < landTarget && guard < landTarget) {
    guard += 1;
    const x = canvas.rng.nextInt(canvas.width);
    const y = canvas.rng.nextInt(canvas.height);
    if (terrainAt(canvas.map, x, y) !== Terrain.Water) continue;
    setTerrain(canvas.map, x, y, Terrain.Grass);
    canvas.map.elevation[tileIndex(canvas.map, x, y)] = 1;
    land += 1;
  }
  finishResources(canvas, registry);
  placeRingStarts(canvas, registry);
  return toGeneratedMap(canvas, registry);
}

export function generateLargeIslands(
  seed: number,
  registry: DataRegistry,
  options: MapGenerateOptions = {},
): GeneratedMap {
  const canvas = createCanvas(seed, registry, "large_islands", options);
  fillWater(canvas);
  const footprint = homeFootprint(registry);
  const dimensions = Math.min(canvas.width, canvas.height);
  let radius = Math.max(10, Math.floor(dimensions / (canvas.playerCount <= 2 ? 4 : 6)));
  const cx = Math.floor(canvas.width / 2);
  const cy = Math.floor(canvas.height / 2);
  function islandCenters(r: number) {
    const ring = Math.floor(dimensions / 2) - r - 4;
    const perimeter = Math.max(8, ring * 8);
    const side = Math.floor(perimeter / 4);
    return Array.from({ length: canvas.playerCount }, (_, p) => {
      const pos = Math.floor((p * perimeter) / canvas.playerCount);
      let x = cx, y = cy;
      if (pos < side) {
        x = cx - ring + Math.floor((pos * (ring * 2)) / side);
        y = cy - ring;
      } else if (pos < side * 2) {
        x = cx + ring;
        y = cy - ring + Math.floor(((pos - side) * (ring * 2)) / side);
      } else if (pos < side * 3) {
        x = cx + ring - Math.floor(((pos - side * 2) * (ring * 2)) / side);
        y = cy + ring;
      } else {
        x = cx - ring;
        y = cy + ring - Math.floor(((pos - side * 3) * (ring * 2)) / side);
      }
      return { x, y };
    });
  }
  let centers = islandCenters(radius);
  if (canvas.mapLayoutVersion !== 1) {
    // With six/eight seats the former disk diameter exceeded the shortest
    // centre separation, merging intended islands into one landmass. Keep
    // the largest radius that leaves at least four tiles of water between
    // every pair; current map-size caps still leave roomy local openings.
    while (radius > 10 && centers.some((a, i) => centers.slice(i + 1).some(b =>
      (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < (2 * radius + 4) ** 2))) {
      centers = islandCenters(--radius);
    }
  }
  for (const [p, { x, y }] of centers.entries()) {
    paintDisk(canvas, x, y, radius, Terrain.Grass, 1);
    const land = findLandNear(canvas, x - Math.floor(footprint.w / 2), y - Math.floor(footprint.h / 2), footprint);
    canvas.starts.push({ playerId: p, tileX: land.tileX, tileY: land.tileY });
  }
  finishResources(canvas, registry);
  return toGeneratedMap(canvas, registry);
}

export function generateInlandSea(
  seed: number,
  registry: DataRegistry,
  options: MapGenerateOptions = {},
): GeneratedMap {
  const canvas = createCanvas(seed, registry, "inland_sea", options);
  fillGrass(canvas, 1);
  const cx = Math.floor(canvas.width / 2);
  const cy = Math.floor(canvas.height / 2);
  const radius = Math.max(8, Number(fxSqrtInt(BigInt(Math.floor(waterTarget(canvas) / 3)))));
  paintDisk(canvas, cx, cy, radius, Terrain.Water, 0);
  finishResources(canvas, registry);
  placeRingStarts(canvas, registry);
  return toGeneratedMap(canvas, registry);
}

export function generateGreatPlains(
  seed: number,
  registry: DataRegistry,
  options: MapGenerateOptions = {},
): GeneratedMap {
  const canvas = createCanvas(seed, registry, "great_plains", options);
  fillGrass(canvas, 1);
  const wells = Math.max(canvas.playerCount, 3);
  const cx = Math.floor(canvas.width / 2);
  const cy = Math.floor(canvas.height / 2);
  for (let i = 0; i < wells; i++) {
    const ox = canvas.rng.nextInt(9) - 4;
    const oy = canvas.rng.nextInt(9) - 4;
    paintDisk(canvas, cx + ox, cy + oy, 2, Terrain.Water, 0);
  }
  finishResources(canvas, registry);
  placeRingStarts(canvas, registry);
  return toGeneratedMap(canvas, registry);
}

export function generateDeepTimberlands(
  seed: number,
  registry: DataRegistry,
  options: MapGenerateOptions = {},
): GeneratedMap {
  const canvas = createCanvas(seed, registry, "deep_timberlands", options);
  fillGrass(canvas, 1);
  const ponds = Math.max(2, Math.floor(waterTarget(canvas) / Math.max(1, canvas.width * 2)));
  for (let i = 0; i < ponds; i++) {
    const x = 6 + canvas.rng.nextInt(Math.max(1, canvas.width - 12));
    const y = 6 + canvas.rng.nextInt(Math.max(1, canvas.height - 12));
    paintDisk(canvas, x, y, 2 + canvas.rng.nextInt(3), Terrain.Water, 0);
  }
  finishResources(canvas, registry);
  placeRingStarts(canvas, registry);
  return toGeneratedMap(canvas, registry);
}

export function generateDesertOases(
  seed: number,
  registry: DataRegistry,
  options: MapGenerateOptions = {},
): GeneratedMap {
  const canvas = createCanvas(seed, registry, "desert_oases", options);
  fillGrass(canvas, 1);
  const oases = Math.max(2, canvas.playerCount);
  const cx = Math.floor(canvas.width / 2);
  const cy = Math.floor(canvas.height / 2);
  for (let i = 0; i < oases; i++) {
    const ox = canvas.rng.nextInt(17) - 8;
    const oy = canvas.rng.nextInt(17) - 8;
    paintDisk(canvas, cx + ox, cy + oy, 3 + canvas.rng.nextInt(2), Terrain.Water, 0);
  }
  finishResources(canvas, registry);
  placeRingStarts(canvas, registry);
  return toGeneratedMap(canvas, registry);
}

export function generateTournament(
  seed: number,
  registry: DataRegistry,
  options: MapGenerateOptions = {},
): GeneratedMap {
  const canvas = createCanvas(seed, registry, "tournament", options);
  fillGrass(canvas, 1);
  const half = channelHalfWidth(canvas);
  const mid = Math.floor(canvas.width / 2);
  for (let y = 0; y < canvas.height; y++) {
    for (let x = mid - half; x <= mid + half; x++) {
      if (!inBounds(canvas.map, x, y)) continue;
      setTerrain(canvas.map, x, y, Terrain.Water);
      canvas.map.elevation[tileIndex(canvas.map, x, y)] = 0;
    }
  }
  const fordCount = Math.max(2, Math.floor(canvas.height / 32));
  for (let i = 0; i < fordCount; i++) {
    const y = Math.floor(((i + 1) * canvas.height) / (fordCount + 1));
    for (let x = mid - half; x <= mid + half; x++) {
      if (!inBounds(canvas.map, x, y)) continue;
      setTerrain(canvas.map, x, y, Terrain.Ford);
      canvas.fordTiles.push({ tileX: x, tileY: y });
    }
  }
  finishResources(canvas, registry);
  const footprint = homeFootprint(registry);
  for (let p = 0; p < canvas.playerCount; p++) {
    const left = p % 2 === 0;
    const band = Math.floor(p / 2);
    const bands = Math.max(1, Math.ceil(canvas.playerCount / 2));
    const x = left ? Math.floor(canvas.width / 6) : Math.floor((canvas.width * 5) / 6);
    const y = Math.floor(((band + 1) * canvas.height) / (bands + 1));
    const land = findLandNear(canvas, x, y, footprint);
    canvas.starts.push({ playerId: p, tileX: land.tileX, tileY: land.tileY });
  }
  return toGeneratedMap(canvas, registry);
}
