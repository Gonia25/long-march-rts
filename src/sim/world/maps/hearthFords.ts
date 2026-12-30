import { Terrain, type TileMap } from "../tileMap";
import type { GeneratedRiverValleyMap } from "../riverValley";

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
  function open(i:number):void{
    if(tiles[i]!==Terrain.Water || occupied[i])return;
    tiles[i]=Terrain.Ford;
    generated.map.tiles[i]=Terrain.Ford;
    generated.fordTiles.push({tileX:i%w,tileY:Math.floor(i/w)});
  }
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
      open(i);
      // A three-tile shoal accommodates opposing groups without opening
      // any occupied land or moving existing terrain and resources.
      for(const d of steps){
        const j=i+d;
        if(j>=0 && j<tiles.length && Math.abs(j%w-i%w)<=1)open(j);
      }
    }
    if(changed)previous.fill(0);
  }
}
