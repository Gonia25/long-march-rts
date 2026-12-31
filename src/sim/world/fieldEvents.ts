import type { Calamity } from "../data/actions";
import { SCALE, type Fixed } from "../math/fixed";
import type { SimWorld } from "../worldState";

export interface ImpactEvent {
  tick:number;
  x:number;
  y:number;
  radius:number;
  kind:Calamity|"warhead"|"intercept";
}

interface Stamp extends ImpactEvent {owner:number}
const recent=new WeakMap<SimWorld,Stamp[]>();
/** Presentation only, on the completed tick. A very short history covers
 * combined worker packets. It cannot consume RNG, affect a save or become a
 * targeting oracle. Silo warnings are public, but a Seer is not. */
export function recordImpact(world:SimWorld,owner:number,kind:ImpactEvent["kind"],x:Fixed,y:Fixed,radius:number){
  let events=recent.get(world);
  if(!events)recent.set(world,events=[]);
  if(events.length>=24)events.shift();
  events.push({tick:world.tick+1,x:x/SCALE,y:y/SCALE,kind,radius,owner});
}

export function fieldEvents(world:SimWorld,local:number,fog:Uint8Array|undefined):ImpactEvent[]|undefined{
  const events=recent.get(world);
  if(!events)return;
  let list:ImpactEvent[]|undefined;
  for(const event of events){
    if(event.tick<=world.tick-8 || event.tick>world.tick)continue;
    const {kind,tick,x,y,radius}=event;
    const visible=fog?.[Math.floor(y)*world.match.mapWidth+Math.floor(x)]===2;
    if(event.owner===local || visible || kind==="warhead" || kind==="intercept")
      (list??=[]).push({kind,tick,x,y,radius});
  }
  if(!list && events.at(-1)!.tick<=world.tick-8)recent.delete(world);
  return list;
}
export function resetFieldEvents(world:SimWorld):void{recent.delete(world);}
