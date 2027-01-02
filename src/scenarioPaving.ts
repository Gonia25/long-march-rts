/** Scenario-author presentation layer. These values never participate in terrain,
 * pathfinding, economy, collision, saves of the authoritative world, or fog. */
export const MAX_AUTHORED_PAVERS=1536;
export type PavingKind="road"|"sidewalk"|"plaza";
export interface AuthoredPaver {tileX:number;tileY:number;kind:PavingKind;}
export interface ScenarioPaving {auto:boolean;cells:AuthoredPaver[];}
export type PavingBrush=PavingKind|"boulevard"|"erase";
export type TilePoint={x:number;y:number};

/** Optional v1 extension: absence keeps the original scenario JSON and
 * automatic civic decoration. Sort explicit cells for stable export. */
export function readScenarioPaving(value:unknown,width:number,height:number):ScenarioPaving|undefined {
  if(value===undefined)return undefined;
  if(!value||typeof value!=="object")throw new Error("Invalid scenario roads and plazas");
  const raw=value as Partial<ScenarioPaving>;
  if(typeof raw.auto!=="boolean"||!Array.isArray(raw.cells)||raw.cells.length>MAX_AUTHORED_PAVERS)
    throw new Error("Scenario paving must contain at most "+MAX_AUTHORED_PAVERS+" unique cells and an automatic-road setting");
  const seen=new Set<number>(),cells:AuthoredPaver[]=[];
  for(const cell of raw.cells){
    if(!cell||!Number.isInteger(cell.tileX)||!Number.isInteger(cell.tileY)||cell.tileX<0||cell.tileY<0||cell.tileX>=width||cell.tileY>=height||
       (cell.kind!=="road"&&cell.kind!=="sidewalk"&&cell.kind!=="plaza"))throw new Error("Invalid scenario paving cell");
    const key=cell.tileY*width+cell.tileX;
    if(seen.has(key))throw new Error("Duplicate scenario paving cell");
    seen.add(key);cells.push({tileX:cell.tileX,tileY:cell.tileY,kind:cell.kind});
  }
  cells.sort((a,b)=>a.tileY-b.tileY||a.tileX-b.tileX);
  return {auto:raw.auto,cells};
}

/** Orthogonally connected grid sampling for fast touch strokes, including
 * diagonal drags that would otherwise leave disconnected corner-only cells. */
export function connectedPavingLine(a:TilePoint,b:TilePoint):TilePoint[]{
  let x=a.x,y=a.y,ix=0,iy=0;const dx=Math.abs(b.x-x),dy=Math.abs(b.y-y),sx=Math.sign(b.x-x),sy=Math.sign(b.y-y),points=[{x,y}];
  while(ix<dx||iy<dy){
    if(ix<dx&&(iy>=dy||(1+2*ix)*dy<=(1+2*iy)*dx)){x+=sx;ix++;}
    else{y+=sy;iy++;}
    points.push({x,y});
  }
  return points;
}

/** Every road and plaza stays an explicitly painted ground tile. Automatic
 * sidewalks border the actual road footprint and never overwrite plazas or
 * other roads. The native renderer reservation is hard: no silent overflow. */
export function paintScenarioPaving(old:ScenarioPaving|undefined,width:number,height:number,
  track:readonly TilePoint[],brush:PavingBrush,brushWidth:number,canPaint:(x:number,y:number)=>boolean):
  {paving:ScenarioPaving|undefined;changed:boolean;blocked:number;atLimit:boolean} {
  const cells=new Map<number,AuthoredPaver>();for(const cell of old?.cells??[])cells.set(cell.tileY*width+cell.tileX,cell);
  const footprint=new Set<number>();const radius=brushWidth===5?2:brushWidth===3?1:0;
  for(const p of track)for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
    const x=p.x+dx,y=p.y+dy;if(x>=0&&y>=0&&x<width&&y<height)footprint.add(y*width+x);
  }
  let changed=false,blocked=0,atLimit=false;
  const apply=(key:number,kind:PavingKind,onlyEmpty=false):void=>{
    const previous=cells.get(key);if(previous?.kind===kind||onlyEmpty&&previous)return;
    const x=key%width,y=Math.floor(key/width);if(!canPaint(x,y)){blocked++;return;}
    if(!previous&&cells.size>=MAX_AUTHORED_PAVERS){atLimit=true;return;}
    cells.set(key,{tileX:x,tileY:y,kind});changed=true;
  };
  if(brush==="erase")for(const key of footprint){if(cells.delete(key))changed=true;}
  else for(const key of footprint)apply(key,brush==="boulevard"?"road":brush);
  if(brush==="boulevard"){
    const border=new Set<number>();for(const key of footprint){if(cells.get(key)?.kind!=="road")continue;
      const x=key%width,y=Math.floor(key/width);for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]] as const){
        const nx=x+dx,ny=y+dy,n=ny*width+nx;if(nx>=0&&ny>=0&&nx<width&&ny<height&&!footprint.has(n))border.add(n);
      }
    }
    for(const key of border)apply(key,"sidewalk",true);
  }
  if(!changed)return {paving:old,changed,blocked,atLimit};
  return {paving:{auto:old?.auto??false,cells:[...cells.values()].sort((a,b)=>a.tileY-b.tileY||a.tileX-b.tileX)},changed,blocked,atLimit};
}
