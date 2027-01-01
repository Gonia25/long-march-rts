/**
 * Visual-only settlement prop placement from buildings, resources, and tiles.
 * Never writes simulation state.
 */

import { TerrainId, type TerrainMapView } from "../../terrain/types";
import { villageHutsForHomes } from "../villageLayout";

export interface PropInstance {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly scale: number;
}

export interface PropBuilding {
  readonly id: string;
  readonly tileX: number;
  readonly tileY: number;
  readonly footprintW: number;
  readonly footprintH: number;
  readonly owner: number;
  /** Civic models replace primitive settlement props from Age 4. */
  readonly civic?: true;
}

export interface PropResource {
  readonly resourceIndex: number;
  readonly tileX: number;
  readonly tileY: number;
}

export interface Age1PropLayout {
  readonly palisades: PropInstance[];
  readonly logPiles: PropInstance[];
  readonly stonePiles: PropInstance[];
  readonly berryBushes: PropInstance[];
  readonly hideRacks: PropInstance[];
  readonly rocks: PropInstance[];
  readonly ferns: PropInstance[];
  readonly grassTufts: PropInstance[];
}

const MAX_PALISADE = 96;
const MAX_LOGS = 48;
const MAX_STONES = 48;
const MAX_BERRIES = 1024;
const MAX_RACKS = 24;
const MAX_ROCKS = 180;
const MAX_FERNS = 260;
const MAX_GRASS = 420;

function hash2(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function tileAt(map: TerrainMapView, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return TerrainId.Water;
  return map.tiles[y * map.width + x] ?? TerrainId.Water;
}

function occupiedAt(map: TerrainMapView, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return true;
  return (map.occupied[y * map.width + x] ?? 0) !== 0;
}

function push(list: PropInstance[], cap: number, item: PropInstance): void {
  if (list.length < cap) list.push(item);
}

function centerOf(building: PropBuilding): { x: number; z: number } {
  return {
    x: building.tileX + building.footprintW * 0.5,
    z: building.tileY + building.footprintH * 0.5,
  };
}

function nearBuilding(buildings: readonly PropBuilding[], x: number, z: number, pad: number): boolean {
  for (const building of buildings) {
    if (
      x >= building.tileX - pad &&
      z >= building.tileY - pad &&
      x < building.tileX + building.footprintW + pad &&
      z < building.tileY + building.footprintH + pad
    ) {
      return true;
    }
  }
  return false;
}

export function buildAge1PropLayout(
  map: TerrainMapView,
  buildings: readonly PropBuilding[],
  resources: readonly PropResource[] = [],
): Age1PropLayout {
  const palisades: PropInstance[] = [];
  const logPiles: PropInstance[] = [];
  const stonePiles: PropInstance[] = [];
  const berryBushes: PropInstance[] = [];
  const hideRacks: PropInstance[] = [];
  const rocks: PropInstance[] = [];
  const ferns: PropInstance[] = [];
  const grassTufts: PropInstance[] = [];

  // Only the nine neighbouring tiles can intersect a section of fence.
  const deposits = new Uint8Array(map.width * map.height);
  for (const site of resources) {
    deposits[site.tileY * map.width + site.tileX] = site.resourceIndex === 0 ? 2 : 1;
  }

  for (const building of buildings) {
    const c = centerOf(building);
    const seed = building.tileX * 17 + building.tileY * 31 + building.owner * 13;
    if (building.id === "home_base") {
      if(!building.civic){
        const huts = villageHutsForHomes([building], map, buildings);
        const start = logPiles.length;
        for (const [index, hut] of huts.entries()) {
          if (index===0 || index===2) push(logPiles, MAX_LOGS, { x: hut.tileX - 0.4, z: hut.tileY + 2.2, yaw: hut.yaw + 0.6, scale: .98 });
        }

        // Step the fence around deposits and tree stands. If the ends are
        // blocked, turn the flank by one panel while keeping the lanes open.
        const panel = (i: number): boolean => {
          const a = i * Math.PI / 8 + .18;
          const dx = Math.cos(a), dz = Math.sin(a);
          const scale = 1.04 + hash2(i, seed, 3) * .15;
          for (const r of [8.4, 9.02, 9.59, 7.85, 10.13, 7.56]) {
            const item = { x: c.x + dx*r, z: c.z + dz*r, yaw: Math.PI/2-a, scale };
            if (!clear(item,1.17,true)) continue;
            // Project each nearby pile onto the beam. A dry piece of
            // bank may already be supporting a stack of timber.
            const overlaps = (x: number, z: number, radius: number) => {
              const half = scale*1.17;
              const t = Math.max(-half,Math.min(half,(x-item.x)*dz-(z-item.z)*dx));
              return (x-item.x-t*dz)**2 + (z-item.z+t*dx)**2 < radius*radius;
            };
            if (huts.some(h=>overlaps(h.tileX+1,h.tileY+1,1.48)) ||
                logPiles.some((p,j)=>j>=start && overlaps(p.x,p.z,.97))) continue;
            push(palisades, MAX_PALISADE, item);
            return true;
          }
          return false;
        };
        if (!panel(7)) panel(6);
        for (const i of [9,10,11,12,14]) panel(i);
        if (!panel(15)) panel(0);
        push(logPiles, MAX_LOGS, { x: c.x - 1.23, z: c.z + 3.02, yaw: 1.1, scale: 0.88 });
        push(stonePiles, MAX_STONES, { x: c.x + 4.84, z: c.z + 1.10, yaw: 0.2, scale: .88 });
        push(hideRacks, MAX_RACKS, { x: c.x - 3.92, z: c.z - 2.65, yaw: 0.16, scale: 1 });
        push(logPiles, MAX_LOGS, { x: c.x + .64, z: c.z - 3.43, yaw: 1.19, scale: .98 });
        push(stonePiles, MAX_STONES, { x: c.x + 1.16, z: c.z + 4.48, yaw: 0.94, scale: 1.04 });
      }
      // Terrain already scatters the entire map. Only accent the village
      // margins here so a new house doesn't revisit every tile on the map.
      // Give each home the same budget, including the southernmost start.
      for (let i = 0; i < 88; i++) {
        const a = i * 2.39996 + hash2(seed, i, 26) * .44;
        const r = 3.2 + hash2(seed, i, 16) * 7.7;
        const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
        const tx = Math.floor(x), ty = Math.floor(z);
        if (tileAt(map, tx, ty) !== TerrainId.Grass || occupiedAt(map, tx, ty)) continue;
        if (nearBuilding(buildings, x, z, .45)) continue;
        const scale = hash2(seed, i, 7);
        if (i % 12 === 0 && r > 6) {
          push(rocks, MAX_ROCKS, { x, z, yaw: a, scale: .34 + scale * .38 });
        } else if (i % 3 === 0) {
          push(ferns, MAX_FERNS, { x, z, yaw: a, scale: .47 + scale * .57 });
        } else {
          push(grassTufts, MAX_GRASS, { x, z, yaw: a, scale: .42 + scale * .66 });
        }
      }
    } else if (!building.civic && (building.id === "dwelling" || building.id === "timber_yard" || building.id === "granary_silo")) {
      push(logPiles, MAX_LOGS, {
        x: c.x + 1.5,
        z: c.z + 1.2,
        yaw: hash2(seed, 2, 9) * Math.PI,
        scale: 0.85,
      });
    }
  }

  // Red fruit always means a clickable food source. Leave room on the
  // near side for the picker and its gathering basket.
  for (const site of resources) {
    if (site.resourceIndex !== 0) continue;
    const seed=hash2(site.tileX,site.tileY,21);
    for(let i=0;i<7;i++) {
      const yaw=2.39*i+seed*3.14;
      const radius=.24+.118*i;
      const x=site.tileX+.37+Math.cos(yaw)*radius;
      const z=site.tileY+.36+Math.sin(yaw)*radius*.84;
      if(i>1 && (tileAt(map,Math.floor(x),Math.floor(z))===TerrainId.Water || nearBuilding(buildings,x,z,.15))) continue;
      push(berryBushes,MAX_BERRIES,{x,z,yaw,scale:1.75+seed*.26-.086*i});
    }
  }

  // Keep the decorative village perimeter clear of working deposits,
  // stream crossings and later construction. Test along the whole beam.
  function clear(item:PropInstance,halfLength:number,fence=false):boolean{
    const dx=Math.cos(item.yaw)*halfLength*item.scale,dz=-Math.sin(item.yaw)*halfLength*item.scale;
    for(const t of [-1,-.5,0,.5,1]){
      const x=item.x+dx*t,z=item.z+dz*t;
      const tile=tileAt(map,Math.floor(x),Math.floor(z));
      if (tile===TerrainId.Water || tile===TerrainId.Ford || tile===TerrainId.Forest || nearBuilding(buildings,x,z,.13)) return false;
      const tx = Math.floor(x), ty = Math.floor(z);
      for (let j=Math.max(0,ty-1); j<=Math.min(map.height-1,ty+1); j++) {
        for (let i=Math.max(0,tx-1); i<=Math.min(map.width-1,tx+1); i++) {
          const site = deposits[j*map.width+i];
          if (site && (x-i-.5)**2+(z-j-.5)**2 < (fence ? 2.25 : site===2 ? 1.56 : 1.21)) return false;
        }
      }
    }
    return true;
  }
  return {
    palisades,
    logPiles:logPiles.filter(p=>clear(p,.55)),
    stonePiles:stonePiles.filter(p=>clear(p,.42)),
    hideRacks:hideRacks.flatMap(item=>{
      for(const [x,z] of [[0,0],[.6,-.4],[-1.2,.7],[1.8,-1.9],[-.83,-1.31]] as const) {
        const test={...item,x:item.x+x,z:item.z+z};
        if(clear(test,.80))return [test];
      }
      return [];
    }),
    berryBushes,rocks,ferns,grassTufts,
  };
}

export function propLayoutCounts(layout: Age1PropLayout): Record<string, number> {
  return {
    palisades: layout.palisades.length,
    logPiles: layout.logPiles.length,
    stonePiles: layout.stonePiles.length,
    berryBushes: layout.berryBushes.length,
    hideRacks: layout.hideRacks.length,
    rocks: layout.rocks.length,
    ferns: layout.ferns.length,
    grassTufts: layout.grassTufts.length,
  };
}
