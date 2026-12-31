import { fxFromInt } from "../math/fixed";
import { Terrain } from "../world/tileMap";
import type { DirectorContext } from "./types";
/** Known water frontier nearest the public search direction. A scout must
 * first explore a cell before the AI can use its terrain. */
export function knownWaterRoute(ctx:DirectorContext,slot:number,goal:{x:number;y:number}) {
 const m=ctx.world.match,fog=ctx.runtime.fogByPlayer[ctx.playerId];if(!fog)return;
 const px=(ctx.world.entities.posX[slot]??0)>>16,py=(ctx.world.entities.posY[slot]??0)>>16;
 const gx=goal.x>>16,gy=goal.y>>16;
 let best=Infinity,chosen:{x:number;y:number}|undefined;
 for(let dy=-14;dy<=14;dy++)for(let dx=-14;dx<=14;dx++){
   const x=px+dx,y=py+dy;
   if(x<1||y<1||x>=m.mapWidth-1||y>=m.mapHeight-1||dx*dx+dy*dy<16)continue;
   const i=y*m.mapWidth+x;
   if(fog.cells[i]!==2||m.occupied[i]||!(m.tiles[i]===Terrain.Water||m.tiles[i]===Terrain.Ford))continue;
   const frontier=[i-1,i+1,i-m.mapWidth,i+m.mapWidth].some(j=>!fog.cells[j]);
   const toward=(x-gx)**2+(y-gy)**2;
   const score=5*toward+2*(dx*dx+dy*dy)-(frontier?900:0);
   if(score>=best)continue;best=score;chosen={x:fxFromInt(x)+32768,y:fxFromInt(y)+32768};
 }
 return chosen;
}
