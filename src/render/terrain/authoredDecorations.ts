import {hash2} from './noise';
import {TerrainId,type TerrainMapView,type BuildingStamp,type ScatterInstance} from './types';
import type {PropResource} from '../age1/props/layout';
export interface AuthoredDecorations {rocks:ScatterInstance[];ferns:ScatterInstance[];grassClumps:ScatterInstance[];keys:Set<number>;}
/** Use actual existing native stone/plant geometry. Respect observed tiles,
 * real blocked cells, actual buildings and pavers; never modify the world. */
export function visibleAuthoredDecorations(map:TerrainMapView,buildings:readonly BuildingStamp[],sites:readonly PropResource[],paved:ReadonlySet<number>,known?:Uint8Array):AuthoredDecorations{
 const result:AuthoredDecorations={rocks:[],ferns:[],grassClumps:[],keys:new Set()};const resourceKeys=new Set(sites.map(s=>s.tileY*map.width+s.tileX));
 for(const cell of map.authoredDecorations??[]){const x=cell.tileX,z=cell.tileY,key=z*map.width+x,t=map.tiles[key];
  if((t!==TerrainId.Grass&&t!==TerrainId.Riverbank)||map.occupied[key]||paved.has(key)||resourceKeys.has(key)||known&&!(known[key]!>0)||buildings.some(b=>x>=b.tileX&&x<b.tileX+b.footprintW&&z>=b.tileY&&z<b.tileY+b.footprintH))continue;
  const rock=cell.kind==='rock',fern=cell.kind==='fern',list=rock?result.rocks:fern?result.ferns:result.grassClumps;
  list.push({x:x+.5,z:z+.5,yaw:hash2(x,z,27)*Math.PI*2,scale:rock?1.12:fern?1.35:1.55,kind:rock?0:fern?1:2});result.keys.add(key);
 }
 return result;
}
