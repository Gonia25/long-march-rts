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

  for (const building of buildings) {
    const c = centerOf(building);
    const seed = building.tileX * 17 + building.tileY * 31 + building.owner * 13;
    if (building.id === "home_base") {
      const radius = 8.4;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + 0.18;
        if(i===0 ||i===1 ||i===2 ||i===3 || i===4 ||i===13 || i===8 ||i===5 || i===6) continue;
        push(palisades, MAX_PALISADE, {
          x: c.x + Math.cos(a) * radius,
          z: c.z + Math.sin(a) * radius,
          yaw: 1.57-a,
          scale: 1.04 + hash2(i, seed, 3) * 0.15,
        });
      }
      const huts = villageHutsForHomes(
        [{ id: "home_base", tileX: building.tileX, tileY: building.tileY, footprintW: building.footprintW, footprintH: building.footprintH }],
        null,
      );
      for (const [index, hut] of huts.entries()) {
        if (index===0 || index===2) push(logPiles, MAX_LOGS, { x: hut.tileX - 0.4, z: hut.tileY + 2.2, yaw: hut.yaw + 0.6, scale: .98 });
      }
      push(logPiles, MAX_LOGS, { x: c.x - 1.23, z: c.z + 3.02, yaw: 1.1, scale: 0.88 });
      push(stonePiles, MAX_STONES, { x: c.x + 4.84, z: c.z + 1.10, yaw: 0.2, scale: .88 });
      push(hideRacks, MAX_RACKS, { x: c.x - 3.92, z: c.z - 2.65, yaw: 0.16, scale: 1 });
      push(logPiles, MAX_LOGS, { x: c.x + .64, z: c.z - 3.43, yaw: 1.19, scale: .98 });
      push(stonePiles, MAX_STONES, { x: c.x + 1.16, z: c.z + 4.48, yaw: 0.94, scale: 1.04 });
      for(let i=0;i<64;i++){
        const a=i*2.39,r=3.0+hash2(i,13,16)*6.7;
        const x=c.x+Math.cos(a)*r,z=c.z+Math.sin(a)*r;
        if(tileAt(map,Math.floor(x),Math.floor(z))!==TerrainId.Water){
          push(ferns,MAX_FERNS,{x,z,yaw:a,scale:.34+hash2(i,3,7)*.7});
        }
      }
    } else if (building.id === "dwelling" || building.id === "timber_yard" || building.id === "granary_silo") {
      push(logPiles, MAX_LOGS, {
        x: c.x + 1.5,
        z: c.z + 1.2,
        yaw: hash2(seed, 2, 9) * Math.PI,
        scale: 0.85,
      });
    }
  }

  // Red fruit means a real, clickable food source. Keep a gap on the
  // near side of the patch for the picker and its gathering basket.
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

  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const terrain = tileAt(map, x, y);
      if (terrain === TerrainId.Water) continue;
      if (occupiedAt(map, x, y) || nearBuilding(buildings, x + 0.5, y + 0.5, 0.4)) continue;
      const h = hash2(x, y, 41);
      const h2 = hash2(x, y, 57);
      const px = x + 0.5 + (h - 0.5) * 0.65;
      const pz = y + 0.5 + (h2 - 0.5) * 0.65;
      const yaw = h * Math.PI * 2;
      const nearHome = buildings.some((b) => {
        if (b.id !== "home_base") return false;
        const c = centerOf(b);
        return Math.hypot(px - c.x, pz - c.z) < 9;
      });

      if (h > 0.94) {
        push(rocks, MAX_ROCKS, { x: px, z: pz, yaw, scale: 0.55 + h2 * 0.55 });
      }
      if (terrain === TerrainId.Forest || nearHome) {
        if (h2 > 0.42) push(ferns, MAX_FERNS, { x: px, z: pz, yaw, scale: 0.75 + h * 0.4 });
      } else if (h2 > 0.86) {
        push(ferns, MAX_FERNS, { x: px, z: pz, yaw, scale: 0.65 + h * 0.3 });
      }
      if (terrain !== TerrainId.Forest && h > 0.22) {
        push(grassTufts, MAX_GRASS, { x: px, z: pz, yaw, scale: 0.8 + h2 * 0.5 });
      }
    }
  }

  // Keep the decorative village perimeter clear of working deposits,
  // stream crossings and later construction. Test along the whole beam.
  function clear(item:PropInstance,halfLength:number):boolean{
    const dx=Math.cos(item.yaw)*halfLength*item.scale,dz=-Math.sin(item.yaw)*halfLength*item.scale;
    for(const t of [-1,-.5,0,.5,1]){
      const x=item.x+dx*t,z=item.z+dz*t;
      const tile=tileAt(map,Math.floor(x),Math.floor(z));
      if(tile===TerrainId.Water || tile===TerrainId.Ford || nearBuilding(buildings,x,z,.13))return false;
      for(const src of resources){
        if((x-src.tileX-.5)**2+(z-src.tileY-.5)**2<(src.resourceIndex===0?1.32:1.04))return false;
      }
    }
    return true;
  }
  return {
    palisades:palisades.filter(p=>clear(p,1.17)),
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
