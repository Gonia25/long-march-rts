import { Terrain, type TileMap } from "../tileMap";
import type { GeneratedRiverValleyMap } from "../riverValley";
import { fordRoutes } from "./approaches";

function ford(map: TileMap, generated: GeneratedRiverValleyMap, i: number): void {
  if (map.tiles[i] !== Terrain.Water || map.occupied[i]) return;
  map.tiles[i] = generated.map.tiles[i] = Terrain.Ford;
  generated.fordTiles.push({ tileX: i % map.width, tileY: Math.floor(i / map.width) });
}

/** Join the hill to the opening roads without clearing any timber or
 * deposits. Prefer dead centre unless it lies within a starting village.
 * A deterministic shortest path from each shore avoids one-sided access. */
export function openHillApproaches(map: TileMap, generated: GeneratedRiverValleyMap, radius: number) {
  const { width, height } = map;
  const cx = width >> 1, cy = height >> 1;
  const origins = generated.starts.map(s => (s.tileY + 1) * width + s.tileX + 4);
  const routes = fordRoutes(map, origins[0]!);
  let goal = origins[0]!, best = Infinity;
  for (let i = 0; i < routes.from.length; i++) {
    if (routes.from[i] === -1) continue;
    const x = i % width, y = Math.floor(i / width);
    const distance = (x - cx) ** 2 + (y - cy) ** 2;
    if (distance >= best || generated.starts.some(s =>
      (s.tileX + 2 - x) ** 2 + (s.tileY + 2 - y) ** 2 < (3 * radius) ** 2)) continue;
    goal = i;
    best = distance;
  }
  const x = goal % width, y = Math.floor(goal / width);
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy <= radius * radius) ford(map, generated, goal + dy * width + dx);
    }
  }
  const { steps } = fordRoutes(map, goal);
  const directions = [1, width, -1, -width];
  for (const origin of origins) {
    const dx = origin % width - x, dy = Math.floor(origin / width) - y;
    for (let cell = origin; cell !== goal && steps[cell];) {
      // Prefer steps close to the direct line among equally short routes.
      let next = -1, error = Infinity;
      for (const d of directions) {
        const j = cell + d;
        if (steps[j] !== steps[cell]! - 1 || routes.from[j] === -1 ||
            Math.abs(j % width - cell % width) > 1) continue;
        const cross = Math.abs(dx * (Math.floor(j / width) - y) - dy * (j % width - x));
        if (cross < error) { next = j; error = cross; }
      }
      if (next < 0) break;
      cell = next;
      if (map.tiles[cell] === Terrain.Water) {
        ford(map, generated, cell);
        for (const d of directions) if (Math.abs((cell + d) % width - cell % width) <= 1) ford(map, generated, cell + d);
      }
    }
  }
  // An occupied central resource can still be encircled and contested.
  return best <= radius ** 2 ? { x: cx, y: cy } : { x, y };
}

/** Single-age rosters have no transport ships. Connect isolated starting
 * shores by wading routes, only where armies could otherwise never meet.
 * Land costs nothing, open water costs one. Each flood stops at the next
 * disconnected home and subsequent routes can reuse its crossing. */
export function addHearthFords(map:TileMap,generated:GeneratedRiverValleyMap):void {
  const {width:w,tiles,occupied}=map;
  const {starts,typeId}=generated;
  if(starts.length<2 || !["archipelago","twin_continents","large_islands"].includes(typeId))return;
  const reaches=starts.map(s=>(s.tileY+1)*w+s.tileX+4);
  const previous=new Int32Array(tiles.length);
  const queue=new Int32Array(tiles.length);
  const shores=new Int32Array(tiles.length);
  const steps=[1,w,-1,-w];
  for(const end of reaches.slice(1)){
    if(previous[end])continue;
    previous.fill(0);
    const start=reaches[0]!;
    previous[start]=-1;
    queue[0]=start;
    let read=0,write=1,next=0;
    while(read<write && !previous[end]){
      const cell=queue[read++]!;
      for(const d of steps){
        const i=cell+d;
        if(i<0 || i>=tiles.length || previous[i] || occupied[i] ||
          (d===1 && i%w===0) || (d===-1 && cell%w===0))continue;
        // Index plus one reserves zero as the unvisited marker.
        previous[i]=cell+1;
        if(tiles[i]===Terrain.Water)shores[next++]=i;
        else queue[write++]=i;
      }
      if(read===write && next){
        queue.set(shores.subarray(0,next),write);
        write+=next;
        next=0;
      }
    }
    if(!previous[end])continue;
    let changed=false;
    for(let i=end;i!==start;i=previous[i]!-1){
      if(tiles[i]!==Terrain.Water)continue;
      changed=true;
      ford(map,generated,i);
      // A three-tile shoal accommodates opposing groups without opening
      // any occupied land or moving existing terrain and resources.
      for(const d of steps){
        const j=i+d;
        if(j>=0 && j<tiles.length && Math.abs(j%w-i%w)<=1)ford(map,generated,j);
      }
    }
    if(changed)previous.fill(0);
  }
}
