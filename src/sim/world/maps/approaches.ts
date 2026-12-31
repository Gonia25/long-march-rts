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
  const handled = new Set<number>();
  // Earlier layouts only repaired the first player's landmass. There may
  // be multiple starts on a different continent, also separated by timber.
  for (const origin of g.mapLayoutVersion === 1 ? spawns.slice(0, 1) : spawns) {
    if (handled.has(origin)) continue;
    const open = flood(map, origin, false);
    if (spawns.every(i => open.from[i] !== -1)) return;
    const land = flood(map, origin, true);
    for (const goal of spawns) {
      if (land.from[goal] === -1) continue;
      handled.add(goal);
      if (open.from[goal] !== -1) continue;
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
}

/** A launch pond is not access to the shared sea. Label the largest
 * connected body using the same water/ford mask as naval movement. */
function largestSea(map:TileMap,excluded?:Uint8Array):Uint8Array {
  const {width,tiles,occupied}=map;
  const group=new Int32Array(tiles.length).fill(-1),queue=new Int32Array(tiles.length);
  let label=0,largest=-1,largestCount=0;
  const water=(i:number)=>!excluded?.[i]&&!occupied[i]&&(tiles[i]===Terrain.Water||tiles[i]===Terrain.Ford);
  for(let root=0;root<tiles.length;root++){
    if(group[root]!==-1||!water(root))continue;
    queue[0]=root;group[root]=label;let count=1;
    for(let cursor=0;cursor<count;cursor++){
      const i=queue[cursor]!;
      for(const j of [i-1,i+1,i-width,i+width]){
        if(j<0||j>=tiles.length||Math.abs(j%width-i%width)>1||group[j]!==-1||!water(j))continue;
        queue[count++]=j;group[j]=label;
      }
    }
    if(count>largestCount){largestCount=count;largest=label;}
    label++;
  }
  return Uint8Array.from(group,id=>Number(id===largest&&largest>=0));
}

interface ShoreSite { x:number; y:number; entry:number; exit:number }
/** Locate a free shore-straddling dock footprint with a usable path from
 * the village and room to launch a boat. Trees have not been indexed yet,
 * so a candidate may optionally allow brush to be cleared. */
function shoreSite(map:TileMap, route:ReturnType<typeof flood>, w:number,h:number, allowTrees:boolean, mainSea:Uint8Array):ShoreSite|undefined {
  const {width,height,tiles,occupied}=map;
  let best=Infinity,chosen:ShoreSite|undefined;
  for(let y=1;y+h<height;y++)for(let x=1;x+w<width;x++){
    let wet=false,dry=false,valid=true,wood=0;
    for(let fy=0;fy<h&&valid;fy++)for(let fx=0;fx<w;fx++){
      const i=(y+fy)*width+x+fx,t=tiles[i];
      if(occupied[i]||(!allowTrees&&t===Terrain.Forest)){valid=false;break;}
      if(t===Terrain.Water)wet=true;
      else if(t!==Terrain.Ford){dry=true;if(t===Terrain.Forest)wood++;}
    }
    if(!valid||!wet||!dry)continue;
    let entry=-1,exit=-1;
    // These are the same outside rim cells used by dock construction and
    // ship spawning. Include corners, not a fictional path through water.
    for(let fy=-1;fy<=h;fy++)for(let fx=-1;fx<=w;fx++){
      if(fx>=0&&fx<w&&fy>=0&&fy<h)continue;
      const i=(y+fy)*width+x+fx,t=tiles[i];
      if(occupied[i])continue;
      if(mainSea[i])exit=i;
      else if(t!==Terrain.Water&&t!==Terrain.Ford&&route.from[i]!==-1&&(entry<0||route.steps[i]!<route.steps[entry]!))entry=i;
    }
    if(exit<0||entry<0)continue;
    const cost=route.steps[entry]!*4+wood*12;
    if(cost<best){best=cost;chosen={x,y,entry,exit};}
  }
  return chosen;
}

/** Rare archipelagos can have two large seas joined only by diagonally
 * touching cells. Open one empty, remote shore tile as a navigable strait
 * only if a home would otherwise be confined to the other sea. */
function openSeaStrait(map:TileMap,source:number,mainSea:Uint8Array,centers:readonly Point[]):boolean {
  const {width,tiles,occupied,elevation}=map;
  const wet=(i:number)=>!occupied[i]&&(tiles[i]===Terrain.Water||tiles[i]===Terrain.Ford);
  const neighbors=(i:number)=>[i-1,i+1,i-width,i+width].filter(j=>j>=0&&j<tiles.length&&Math.abs(j%width-i%width)<=1);
  const local=new Uint8Array(tiles.length),queue=[source];local[source]=1;
  for(const i of queue)for(const j of neighbors(i))if(!local[j]&&wet(j)){local[j]=1;queue.push(j);}
  let best=-1,score=15*15;
  for(let i=0;i<tiles.length;i++){
    if(occupied[i]||(tiles[i]!==Terrain.Grass&&tiles[i]!==Terrain.Riverbank))continue;
    const near=neighbors(i);
    if(!near.some(j=>local[j])||!near.some(j=>mainSea[j]))continue;
    const x=i%width,y=Math.floor(i/width);
    const distance=Math.min(...centers.map(c=>(x-c.x)**2+(y-c.y)**2));
    if(distance>score){best=i;score=distance;}
  }
  if(best<0)return false;
  tiles[best]=Terrain.Water;elevation[best]=0;return true;
}

/** Naval maps should provide a viable route to the shore without making
 * sailors chop an entire belt of timber. Only repair homes that have no
 * usable reachable dock. Keep water, deposits and other terrain intact. */
export function ensureNavalAccess(g:GeneratedMap,centers:readonly Point[],w:number,h:number):void {
  if(g.mapLayoutVersion===1||!["archipelago","large_islands","twin_continents","inland_sea"].includes(g.typeId))return;
  const {map}=g;
  let sea=largestSea(map);
  for(const c of centers){
    const origin=tileIndex(map,c.x+2,c.y-1);
    const open=flood(map,origin,false);
    if(shoreSite(map,open,w,h,false,sea))continue;
    const land=flood(map,origin,true);
    let shore=shoreSite(map,land,w,h,true,sea);
    if(!shore&&g.typeId==="archipelago"){
      const secondSea=largestSea(map,sea);
      const anySea=Uint8Array.from(map.tiles,t=>Number(t===Terrain.Water||t===Terrain.Ford));
      const local=shoreSite(map,open,w,h,false,secondSea)??shoreSite(map,land,w,h,true,secondSea)??
        shoreSite(map,open,w,h,false,anySea)??shoreSite(map,land,w,h,true,anySea);
      if(local&&openSeaStrait(map,local.exit,sea,centers)){
        sea=largestSea(map);
        const revisedOpen=flood(map,origin,false);
        if(shoreSite(map,revisedOpen,w,h,false,sea))continue;
        shore=shoreSite(map,flood(map,origin,true),w,h,true,sea);
      }
    }
    if(!shore)continue;
    clearTrail(map,flood(map,origin,true).from,shore.entry);
    for(let y=shore.y;y<shore.y+h;y++)for(let x=shore.x;x<shore.x+w;x++){
      const i=tileIndex(map,x,y);
      if(map.tiles[i]===Terrain.Forest)map.tiles[i]=Terrain.Grass;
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
