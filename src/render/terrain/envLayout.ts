/**
 * Visual environment layout derived from the generated tile map.
 * Places trees, rocks, ferns, grass clumps, and reeds without touching sim state.
 */

import { fbm, hash2 } from "./noise";
import { TerrainId, type Age1EnvironmentLayout, type BuildingStamp, type ScatterInstance, type TerrainMapView } from "./types";

const MAX_TREES = 1100;
const MAX_PINES = 700;
const MAX_ROCKS = 420;
const MAX_FERNS = 700;
const MAX_GRASS = 900;
const MAX_REEDS = 700;

function tileAt(map: TerrainMapView, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return TerrainId.Water;
  return map.tiles[y * map.width + x] ?? TerrainId.Water;
}

function elevAt(map: TerrainMapView, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return 0;
  return map.elevation[y * map.width + x] ?? 0;
}

function occupiedAt(map: TerrainMapView, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return true;
  return (map.occupied[y * map.width + x] ?? 0) !== 0;
}

function nearBuilding(stamps: readonly BuildingStamp[], x: number, y: number, pad: number): boolean {
  for (const stamp of stamps) {
    if (
      x >= stamp.tileX - pad &&
      y >= stamp.tileY - pad &&
      x < stamp.tileX + stamp.footprintW + pad &&
      y < stamp.tileY + stamp.footprintH + pad
    ) {
      return true;
    }
  }
  return false;
}

function neighborTerrain(map: TerrainMapView, x: number, y: number, terrain: number): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (tileAt(map, x + dx, y + dy) === terrain) return true;
    }
  }
  return false;
}

function push(list: ScatterInstance[], cap: number, item: ScatterInstance): void {
  if (list.length < cap) list.push(item);
}

export function buildAge1EnvironmentLayout(
  map: TerrainMapView,
  buildings: readonly BuildingStamp[] = [],
): Age1EnvironmentLayout {
  const leafyTrees: ScatterInstance[] = [];
  const pineTrees: ScatterInstance[] = [];
  const rocks: ScatterInstance[] = [];
  const ferns: ScatterInstance[] = [];
  const grassClumps: ScatterInstance[] = [];
  const reeds: ScatterInstance[] = [];

  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const terrain = tileAt(map, x, y);
      if (terrain === TerrainId.Water) continue;
      if (occupiedAt(map, x, y) || nearBuilding(buildings, x, y, 0)) continue;

      const h = hash2(x, y, 3);
      const h2 = hash2(x, y, 17);
      const h3 = hash2(x, y, 91);
      const jitterX = (hash2(x, y, 5) - 0.5) * 0.7;
      const jitterZ = (hash2(x, y, 8) - 0.5) * 0.7;
      const px = x + 0.5 + jitterX;
      const pz = y + 0.5 + jitterZ;
      const yaw = h * Math.PI * 2;
      const elev = elevAt(map, x, y);

      if (terrain === TerrainId.Forest) {
        if (h < 0.28) continue;
        const pineBias = fbm(x * 0.08, y * 0.08, 4, 3);
        const scale = 0.82 + h2 * 0.45;
        if (pineBias > 0.58) {
          push(pineTrees, MAX_PINES, { x: px, z: pz, yaw, scale, kind: 1 });
        } else {
          push(leafyTrees, MAX_TREES, { x: px, z: pz, yaw, scale, kind: 0 });
        }
        if (h3 > 0.55) {
          push(ferns, MAX_FERNS, {
            x: px + (h - 0.5) * 0.4,
            z: pz + (h2 - 0.5) * 0.4,
            yaw: h3 * Math.PI * 2,
            scale: 0.7 + h * 0.5,
            kind: 0,
          });
        }
        continue;
      }

      if (terrain === TerrainId.Riverbank || neighborTerrain(map, x, y, TerrainId.Water)) {
        if (h > 0.28) {
          push(reeds, MAX_REEDS, { x: px, z: pz, yaw, scale: 0.75 + h2 * 0.5, kind: 0 });
        }
        if (h3 > 0.78) {
          push(rocks, MAX_ROCKS, { x: px, z: pz, yaw, scale: 0.45 + h * 0.55, kind: 0 });
        }
        if (h2 > 0.62) {
          push(ferns, MAX_FERNS, { x: px, z: pz, yaw, scale: 0.65 + h3 * 0.4, kind: 0 });
        }
        continue;
      }

      if (terrain === TerrainId.Ford) {
        if (h > 0.7) push(rocks, MAX_ROCKS, { x: px, z: pz, yaw, scale: 0.35 + h2 * 0.3, kind: 1 });
        continue;
      }

      if (elev >= 3 && h > 0.42) {
        push(rocks, MAX_ROCKS, { x: px, z: pz, yaw, scale: 0.7 + h2 * 0.8, kind: 0 });
      } else if (h > 0.93) {
        push(rocks, MAX_ROCKS, { x: px, z: pz, yaw, scale: 0.4 + h2 * 0.45, kind: 1 });
      }

      if (h2 > 0.62) {
        push(grassClumps, MAX_GRASS, { x: px, z: pz, yaw, scale: 0.85 + h * 0.6, kind: 0 });
      }
      if (neighborTerrain(map, x, y, TerrainId.Forest) && h3 > 0.48) {
        push(ferns, MAX_FERNS, { x: px, z: pz, yaw, scale: 0.7 + h * 0.45, kind: 0 });
      } else if (h3 > 0.9) {
        push(ferns, MAX_FERNS, { x: px, z: pz, yaw, scale: 0.6 + h2 * 0.4, kind: 0 });
      }

      if (h > 0.985) {
        const scale = 0.9 + h2 * 0.3;
        if (h2 > 0.5) push(pineTrees, MAX_PINES, { x: px, z: pz, yaw, scale, kind: 1 });
        else push(leafyTrees, MAX_TREES, { x: px, z: pz, yaw, scale, kind: 0 });
      }
    }
  }

  return { leafyTrees, pineTrees, rocks, ferns, grassClumps, reeds };
}

export function layoutCounts(layout: Age1EnvironmentLayout): Record<string, number> {
  return {
    leafyTrees: layout.leafyTrees.length,
    pineTrees: layout.pineTrees.length,
    rocks: layout.rocks.length,
    ferns: layout.ferns.length,
    grassClumps: layout.grassClumps.length,
    reeds: layout.reeds.length,
  };
}
