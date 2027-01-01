import { ANIM_BIT_CAST, ANIM_BIT_DELAY } from "./siteDisplay";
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
// Presentation scratch only. A vehicle can fire, then have its return
// shot delayed later in the same step. In that case preserve the release.
// None of this participates in SimWorld, state hashes, RNG or saves.
const actions = new WeakMap<SimWorld, { tick:number; flags:Uint8Array }>();
const FIRED = 1;
export function recordFieldAction(world:SimWorld, slot:number, action:"cast"|"delay"|"fire"):void {
  const tick = world.tick + 1;
  let frame = actions.get(world);
  if (!frame) {
    frame = {tick, flags:new Uint8Array(world.entities.capacity)};
    actions.set(world,frame);
  } else if (frame.tick !== tick) {
    frame.tick = tick;
    frame.flags.fill(0);
  }
  const flags = frame.flags;
  if (action === "cast") flags[slot] = flags[slot]! | ANIM_BIT_CAST;
  else if (action === "fire") flags[slot] = (flags[slot]! & ~ANIM_BIT_DELAY) | FIRED;
  else if (!(flags[slot]! & FIRED)) flags[slot] = flags[slot]! | ANIM_BIT_DELAY;
}

export function fieldActionFlags(world:SimWorld):Uint8Array|undefined {
  const frame = actions.get(world);
  return frame?.tick === world.tick ? frame.flags : undefined;
}

export function resetFieldEvents(world:SimWorld):void {
  recent.delete(world);
  actions.delete(world);
}
