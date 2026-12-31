import { Terrain, isLandTerrain } from "../world/tileMap";
import { parseFootprint } from "./parseData";
import type { DirectorContext } from "./types";

/** A player-visible, usable dock foundation. No undiscovered terrain or enemy coordinates. */
export function visibleDockSite(ctx:DirectorContext, originX:number,originY:number){
  const def=ctx.runtime.registry.buildingsById.get("dockyard");
  const fog=ctx.runtime.fogByPlayer[ctx.playerId]; const m=ctx.world.match;
  if(!def||!fog)return;
  const {w,h}=parseFootprint(def.footprint);
  const width=m.mapWidth,height=m.mapHeight;
  const extent=Math.max(13,Math.min(24,Math.floor(Math.min(width,height)/3)));
  let best=Infinity, chosen:{x:number;y:number}|undefined;
  const visible=(x:number,y:number)=>x>=0&&y>=0&&x<width&&y<height&&fog.cells[y*width+x]===2;
  for(let dy=-extent;dy<=extent;dy++)for(let dx=-extent;dx<=extent;dx++){
    const x=originX+dx,y=originY+dy,score=dx*dx+dy*dy;
    if(score>=best||x<1||y<1||x+w>=width||y+h>=height)continue;
    let wet=false,dry=false,legal=true;
    for(let fy=0;fy<h&&legal;fy++)for(let fx=0;fx<w;fx++){
      const tx=x+fx,ty=y+fy,i=ty*width+tx,t=m.tiles[i];
      if(!visible(tx,ty)||m.occupied[i]!==0){legal=false;break;}
      if(t===Terrain.Water)wet=true;else if(t!==undefined&&isLandTerrain(t)&&t!==Terrain.Ford)dry=true;
    }
    if(!legal||!wet||!dry)continue;
    let entry=false,exit=false;
    for(let fy=-1;fy<=h;fy++)for(let fx=-1;fx<=w;fx++){
      if(fx>=0&&fy>=0&&fx<w&&fy<h)continue;
      const tx=x+fx,ty=y+fy,i=ty*width+tx;
      if(!visible(tx,ty)||m.occupied[i]!==0)continue;
      if(m.tiles[i]===Terrain.Water||m.tiles[i]===Terrain.Ford)exit=true;else entry=true;
    }
    if(!entry||!exit)continue;
    // Never build into a currently visible enemy force.
    if(ctx.perception.scoutedEnemies.some(e=>e.typeId!=="civilian" && ((e.x>>16)-x)**2+((e.y>>16)-y)**2<25))continue;
    chosen={x,y};best=score;
  }
  return chosen;
}

