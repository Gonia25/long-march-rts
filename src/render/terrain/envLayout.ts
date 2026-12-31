/**
 * Visual environment layout derived from the generated tile map.
 * Places trees, rocks, ferns, grass clumps, reeds, and stumps without touching sim state.
 */

import type { Age1PropLayout, PropInstance } from "../age1/props/layout";
import { sampleSplatChannel } from "./splatMap";
import { fbm, hash2, valueNoise } from "./noise";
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
const MAX_ROCKS = 700;
const MAX_FERNS = 1800;
const MAX_GRASS = 2600;
const MAX_REEDS = 1500;
export const MAX_STUMPS = 400;

/** Reuse the terrain's camera-facing plant atlas and rock batch for the
 * settlement margins. Both now respect the same lane/footprint exclusions. */
export function dressVillage(layout: Pick<Age1EnvironmentLayout, "ferns" | "rocks" | "grassClumps">,
  props: Age1PropLayout, place?: (p: PropInstance) => boolean): void {
  function scatter(items: readonly PropInstance[], list: ScatterInstance[], kind: number) {
    for (const p of items) if (!place || place(p)) list.push({...p, kind});
  }
  scatter(props.ferns, layout.ferns, 1);
  scatter(props.rocks, layout.rocks, 0);
  scatter(props.grassTufts, layout.grassClumps, 2);
}

function tileAt(map: TerrainMapView, x: number, y: number): number {
  // Treat the map edge as empty space, not an extra riverbank.
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return -1;
  return map.tiles[y * map.width + x] ?? -1;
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

/** Long slabs tend to follow the shore. Keep irregular angles at bends
 * and when the contour cannot be resolved from the neighbouring tiles. */
function bankAngle(map: TerrainMapView, x: number, y: number, yaw: number): number {
  const water = TerrainId.Water;
  const dx = +(tileAt(map,x+1,y) === water) - +(tileAt(map,x-1,y) === water);
  const dz = +(tileAt(map,x,y+1) === water) - +(tileAt(map,x,y-1) === water);
  return dx || dz ? Math.atan2(dx,dz) + .21*(yaw-Math.PI) : yaw;
}

export function stumpAt(x: number, z: number): ScatterInstance {
  return {
    x: x + .5 + (hash2(x, z, 5) - .5) * .72,
    z: z + .5 + (hash2(x, z, 8) - .5) * .72,
    yaw: hash2(x, z, 3) * Math.PI * 2,
    scale: .92 + hash2(x, z, 17) * .25,
    kind: 0,
  };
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
  const scatter = (list: ScatterInstance[], cap: number, item: ScatterInstance) => {
    if (item.x < 0 || item.z < 0 || item.x >= map.width || item.z >= map.height) return;
    const x = Math.floor(item.x), y = Math.floor(item.z);
    const t = tileAt(map, x, y);
    // Check the displaced root, including secondary stones and grass at
    // the edge of a patch. Terrain never gains a new obstacle.
    if (occupiedAt(map, x, y) && t !== TerrainId.Forest) return;
    if (buildings.length && nearBuilding(buildings, x, y, 0)) return;
    if (list !== rocks && (t === TerrainId.Water || t === TerrainId.Ford)) return;
    if (list !== rocks && masks && sampleSplatChannel(masks, item.x, item.z, 3, 0) > .12) return;
    const count = (seen.get(list) ?? 0) + 1;
    seen.set(list, count);
    if (list.length < cap) list.push(item);
    else {
      const index = Math.floor(hash2(item.x * 64, item.z * 64, 372) * count);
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
        if (neighborTerrain(map, x, y, TerrainId.Riverbank)) {
          // An exposed slab in the shallows with smaller stones just
          // downstream. Leave long open stretches between outcrops.
          const shelf = valueNoise(px*.32, pz*.31, 624);
          if (h + shelf*.63 > .77) {
            const scale = neighborTerrain(map,x,y,TerrainId.Ford) ? .36+h2*.31 : .50+h2*.48+.54*shelf;
            const angle = bankAngle(map,x,y,yaw);
            scatter(rocks, MAX_ROCKS, { x: px, z: pz, yaw: angle, scale, kind: 2 });
            if (h3 > .39) {
              const reach = scale*(.54+.26*h2);
              const rx = px + Math.cos(angle)*reach, rz = pz - Math.sin(angle)*reach;
              if (tileAt(map, Math.floor(rx), Math.floor(rz)) === TerrainId.Water) {
                scatter(rocks, MAX_ROCKS, { x: rx, z: rz, yaw: angle+.89, scale: scale*(.32+.29*h3), kind: 2 });
              }
            }
          }
        } else if (h3 > .84 && neighborTerrain(map,x,y,TerrainId.Ford)) {
          scatter(rocks, MAX_ROCKS, { x: px, z: pz, yaw, scale: .43 + h2*.41, kind: 2 });
        }
        continue;
      }

      // A living wood tile is intentionally occupied in the simulation. Only
      // suppress non-forest scatter for occupancy. The exact felled tile gets
      // one stump, never a radius which erases the rest of the wood line.
      if (cut.has(y * map.width + x) && terrain !== TerrainId.Forest && occupiedAt(map,x,y)) continue;
      if (cut.has(y * map.width + x)) {
        if (stumps.length < MAX_STUMPS) stumps.push(stumpAt(x, y));
        continue;
      }
      if (terrain === TerrainId.Forest) {
        const pineBias = fbm(x * 0.08, y * 0.08, 4, 3);
        // Mix saplings and taller stems without shifting a single stump.
        // The regional term follows the grove, never its mutable neighbours.
        const scale = Math.max(.58, .61 + .475*h2 + .145*(h3-.5) + .15*(pineBias-.5));
        // Forest regions still have a dominant species, with an occasional
        // evergreen breaking up a long, uniform margin of deciduous crowns.
        if (pineBias > .565 || (pineBias > .23 && hash2(x,y,813) < .27)) {
          pineTrees.push({ x: px, z: pz, yaw, scale: scale * 1.075, kind: 1 });
        } else {
          leafyTrees.push({ x: px, z: pz, yaw, scale, kind: 0 });
        }
        if (h3 > .62) {
          scatter(ferns, MAX_FERNS, {
            x: px + (h - 0.5) * 0.4,
            z: pz + (h2 - 0.5) * 0.4,
            yaw: h3 * Math.PI * 2,
            scale: .75 + h * .55,
            kind: 1,
          });
        }
        continue;
      }

      if (occupiedAt(map,x,y) || (buildings.length && nearBuilding(buildings,x,y,0))) continue;
      if (terrain === TerrainId.Ford) {
        // A broken shoal of pale stones indicates where units can wade.
        if (h > .32) scatter(rocks, MAX_ROCKS, { x: px, z: pz, yaw, scale: .25 + h2 * .36, kind: 1 });
        continue;
      }

      if (terrain === TerrainId.Riverbank || neighborTerrain(map, x, y, TerrainId.Water)) {
        const damp = valueNoise(px*.36,pz*.37,196);
        // Dense, low tussocks occur together in a sheltered pocket. The
        // ground cache clears rock bases, ford approaches and work sites.
        if (h + damp*.88 > .81) {
          const count = damp > .61 ? 4 : 2;
          for (let i=0; i<count; ++i) {
            const a = yaw + i*2.4, d = .26 + .19*i;
            const rx = px + Math.cos(a)*d, rz = pz + Math.sin(a)*d;
            const shore = tileAt(map, Math.floor(rx), Math.floor(rz));
            if (shore === TerrainId.Riverbank || shore === TerrainId.Grass) {
              const scale = (.62+h2*.41+damp*.32) * (1-i*.185);
              scatter(reeds, MAX_REEDS, { x: rx, z: rz, yaw: a, scale, kind: 0 });
            }
          }
        }
        // Local outcrops grade into low shingle at a crossing. Bias the
        // broadest slabs towards the pockets that shelter the tall reeds.
        if (h3 + .39*(damp-.5) > .55) {
          const scale = neighborTerrain(map,x,y,TerrainId.Ford) ? .39+h*.28 : .33 + h*.72 + .35*damp;
          scatter(rocks, MAX_ROCKS, { x: px, z: pz, yaw: bankAngle(map,x,y,yaw), scale, kind: 0 });
        }
        if (h2 > .53) {
          scatter(ferns, MAX_FERNS, { x: px, z: pz, yaw, scale: .72 + h3*.38, kind: 1 });
        }
        if (h3 < .61) scatter(grassClumps, MAX_GRASS, { x: px, z: pz, yaw, scale: .56 + h*.51, kind: 2 });
        continue;
      }

      if (elev >= 3 && h > 0.42) {
        scatter(rocks, MAX_ROCKS, { x: px, z: pz, yaw, scale: 0.7 + h2 * 0.8, kind: 0 });
      } else if (h > .972) {
        scatter(rocks, MAX_ROCKS, { x: px, z: pz, yaw, scale: 0.4 + h2 * 0.45, kind: 1 });
      }

      const edge = neighborTerrain(map, x, y, TerrainId.Forest);
      const pocket = fbm(px*.27, pz*.27, 699, 2);
      if (h2 + 1.31*pocket > (edge ? 1.12 : 1.39)) {
        const scale = .46 + h*.49 + .45*pocket;
        scatter(grassClumps, MAX_GRASS, { x: px, z: pz, yaw, scale, kind: 2 });
        if (pocket > .48) {
          scatter(grassClumps, MAX_GRASS, {
            x: px + Math.cos(yaw)*.39, z: pz + Math.sin(yaw)*.39, yaw: yaw + 2.4, scale: scale*.68, kind: 2,
          });
        }
      }
      if (edge && h3 + .53*pocket > .50) {
        scatter(ferns, MAX_FERNS, { x: px, z: pz, yaw, scale: .76 + h*.47 + .31*pocket, kind: 1 });
      } else if (h3 + .53*pocket > 1.18) {
        scatter(ferns, MAX_FERNS, { x: px, z: pz, yaw, scale: .68 + h2*.43, kind: 1 });
      }

    }
  }

  const oaks: ScatterInstance[] = [];
  const broadleaf: ScatterInstance[] = [];
  for (let i = 0; i < leafyTrees.length; i++) {
    const tree = leafyTrees[i];
    if (tree === undefined) continue;
    if (hash2(Math.floor(tree.x),Math.floor(tree.z),26) < .33) oaks.push({ ...tree, kind: 2, scale: tree.scale * 0.92 });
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
