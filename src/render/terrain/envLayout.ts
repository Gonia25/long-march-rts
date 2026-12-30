/**
 * Visual environment layout derived from the generated tile map.
 * Places trees, rocks, ferns, grass clumps, reeds, and stumps without touching sim state.
 */

import { sampleSplatChannel } from "./splatMap";
import { fbm, hash2 } from "./noise";
import {
  TerrainId,
  type Age1EnvironmentLayout,
  type BuildingStamp,
  type DepletedWoodSite,
  type ScatterInstance,
  type TerrainMapView,
  type SplatMaps,
} from "./types";

// Cap GPU instances *after* visibility culling. A row-major map-wide cap
// otherwise removes economic forests from the southern half of large maps.
const MAX_TREES = Infinity;
const MAX_PINES = Infinity;
const MAX_ROCKS = 480;
const MAX_FERNS = 1800;
const MAX_GRASS = 2600;
const MAX_REEDS = 1500;
const MAX_STUMPS = 400;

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
  depleted: readonly DepletedWoodSite[] = [],
  masks?: SplatMaps,
): Age1EnvironmentLayout {
  const cut = new Set(depleted.map(s => s.tileY * map.width + s.tileX));
  const leafyTrees: ScatterInstance[] = [];
  const pineTrees: ScatterInstance[] = [];
  const rocks: ScatterInstance[] = [];
  const ferns: ScatterInstance[] = [];
  const grassClumps: ScatterInstance[] = [];
  const reeds: ScatterInstance[] = [];
  const stumps: ScatterInstance[] = [];

  // A fixed prefix of the map left the south half bare. Keep deterministic
  // reservoir samples for the small plants without allocating a map-sized list.
  const seen = new Map<ScatterInstance[], number>();
  const plant = (list: ScatterInstance[], cap: number, item: ScatterInstance) => {
    if (masks && sampleSplatChannel(masks, item.x, item.z, 3, 0) > .12) return;
    const count = (seen.get(list) ?? 0) + 1;
    seen.set(list, count);
    if (list.length < cap) list.push(item);
    else {
      const index = Math.floor(hash2(item.x, item.z, 372) * count);
      if (index < cap) list[index] = item;
    }
  };

  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const terrain = tileAt(map, x, y);
      const h = hash2(x, y, 3);
      const h2 = hash2(x, y, 17);
      const h3 = hash2(x, y, 91);
      const jitterX = (hash2(x, y, 5) - 0.5) * 0.72;
      const jitterZ = (hash2(x, y, 8) - 0.5) * 0.72;
      const px = x + 0.5 + jitterX;
      const pz = y + 0.5 + jitterZ;
      const yaw = h * Math.PI * 2;
      const elev = elevAt(map, x, y);

      if (terrain === TerrainId.Water) {
        if (h > .78 && neighborTerrain(map, x, y, TerrainId.Riverbank)) {
          push(rocks, MAX_ROCKS, { x: px, z: pz, yaw, scale: 0.28 + h2 * 0.38, kind: 1 });
        }
        continue;
      }

      // A living wood tile is intentionally occupied in the simulation. Only
      // suppress non-forest scatter for occupancy. The exact felled tile gets
      // one stump, never a radius which erases the rest of the wood line.
      if (cut.has(y * map.width + x) && terrain !== TerrainId.Forest && occupiedAt(map,x,y)) continue;
      if (cut.has(y * map.width + x)) {
        push(stumps, MAX_STUMPS, { x:px, z:pz, yaw, scale:.92+h2*.25, kind:0 });
        continue;
      }
      if (terrain === TerrainId.Forest) {
        const pineBias = fbm(x * 0.08, y * 0.08, 4, 3);
        const scale = 0.73 + h2 * 0.38;
        // Forest regions still have a dominant species, with an occasional
        // evergreen breaking up a long, uniform margin of deciduous crowns.
        if (pineBias > 0.58 || (pineBias > .26 && hash2(x,y,813)<.19)) {
          push(pineTrees, MAX_PINES, { x: px, z: pz, yaw, scale, kind: 1 });
        } else {
          push(leafyTrees, MAX_TREES, { x: px, z: pz, yaw, scale, kind: 0 });
        }
        if (h3 > 0.5) {
          plant(ferns, MAX_FERNS, {
            x: px + (h - 0.5) * 0.4,
            z: pz + (h2 - 0.5) * 0.4,
            yaw: h3 * Math.PI * 2,
            scale: 0.7 + h * 0.5,
            kind: 0,
          });
        }
        continue;
      }

      if (occupiedAt(map,x,y) || nearBuilding(buildings,x,y,0)) continue;
      if (terrain === TerrainId.Riverbank || neighborTerrain(map, x, y, TerrainId.Water)) {
        if (terrain !== TerrainId.Ford && h > .34) {
          plant(reeds, MAX_REEDS, { x: px, z: pz, yaw, scale: .66 + h2 * .64, kind: 0 });
        }
        if (h3 > 0.72) {
          push(rocks, MAX_ROCKS, { x: px, z: pz, yaw, scale: .34 + h * .65, kind: 0 });
        }
        if (h2 > 0.62) {
          plant(ferns, MAX_FERNS, { x: px, z: pz, yaw, scale: 0.65 + h3 * 0.4, kind: 0 });
        }
        continue;
      }

      if (terrain === TerrainId.Ford) {
        if (h > 0.62) push(rocks, MAX_ROCKS, { x: px, z: pz, yaw, scale: 0.35 + h2 * 0.3, kind: 1 });
        continue;
      }

      if (elev >= 3 && h > 0.42) {
        push(rocks, MAX_ROCKS, { x: px, z: pz, yaw, scale: 0.7 + h2 * 0.8, kind: 0 });
      } else if (h > 0.93) {
        push(rocks, MAX_ROCKS, { x: px, z: pz, yaw, scale: 0.4 + h2 * 0.45, kind: 1 });
      }

      if (h2 + .47 * fbm(px * .27, pz * .27, 699, 2) > .91) {
        const scale = .42 + h * .63;
        plant(grassClumps, MAX_GRASS, { x: px, z: pz, yaw, scale, kind: 0 });
        if (h > .57) {
          plant(grassClumps, MAX_GRASS, {
            x: px + Math.cos(yaw) * .41, z: pz + Math.sin(yaw) * .41, yaw: yaw + 2.4, scale: scale * .73, kind: 0,
          });
        }
      }
      if (neighborTerrain(map, x, y, TerrainId.Forest) && h3 > 0.32) {
        plant(ferns, MAX_FERNS, { x: px, z: pz, yaw, scale: 0.7 + h * 0.45, kind: 0 });
      } else if (h3 > 0.9) {
        plant(ferns, MAX_FERNS, { x: px, z: pz, yaw, scale: 0.6 + h2 * 0.4, kind: 0 });
      }

    }
  }

  const oaks: ScatterInstance[] = [];
  const broadleaf: ScatterInstance[] = [];
  for (let i = 0; i < leafyTrees.length; i++) {
    const tree = leafyTrees[i];
    if (tree === undefined) continue;
    if (hash2(Math.floor(tree.x),Math.floor(tree.z),26) < .33) oaks.push({ ...tree, scale: tree.scale * 0.92 });
    else broadleaf.push(tree);
  }
  return {
    leafyTrees: broadleaf, oakTrees: oaks,
    pineTrees: pineTrees, rocks, ferns, grassClumps, reeds, stumps,
  };
}

export function layoutCounts(layout: Age1EnvironmentLayout): Record<string, number> {
  return {
    leafyTrees: layout.leafyTrees.length,
    oakTrees: layout.oakTrees.length,
    pineTrees: layout.pineTrees.length,
    rocks: layout.rocks.length,
    ferns: layout.ferns.length,
    grassClumps: layout.grassClumps.length,
    reeds: layout.reeds.length,
    stumps: layout.stumps.length,
  };
}
