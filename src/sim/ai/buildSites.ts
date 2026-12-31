/** Legal, presently visible construction sites for live AI lobbies. */
import { fxFromInt } from "../math/fixed";
import { visibleDockSite } from "./dockSite";
import { findPad } from "./hearthEconomy";
import type { DirectorContext } from "./types";

export function visibleBuildSite(ctx: DirectorContext, id: string, originX:number, originY:number) {
  if(id !== "dockyard") {
    const p=findPad(ctx,{x:originX,y:originY},id);
    return p?{x:p.x>>16,y:p.y>>16}:undefined;
  }
  return visibleDockSite(ctx,originX,originY);
}

export function nearestBuilder(ctx:DirectorContext, builders:readonly number[], x:number,y:number):number|undefined {
  const e=ctx.world.entities;
  const tx=fxFromInt(x),ty=fxFromInt(y);
  return builders.slice().sort((a,b)=>((e.posX[a]??0)-tx)**2+((e.posY[a]??0)-ty)**2-(((e.posX[b]??0)-tx)**2+((e.posY[b]??0)-ty)**2)||a-b)[0];
}
