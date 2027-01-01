import type { SimWorld } from "../worldState";
import { concealedFrom } from "./visibility";
import { embarked } from "./navalOrders";

/** Optional paint information for immediate, direct damage only. One pair
 * is one actual source and one primary target, never collateral, healing,
 * predicted orders or the Primal sling (which has its own pending events).
 * Negative handles encode buildings as ~slot, including building zero.
 * No positions, damage amounts, extra commands or changes to saved state. */
interface Frame {
  tick:number;
  pairs:Int32Array;
  used:number;
}
const frames=new WeakMap<SimWorld,Frame>();
const empty=new Int32Array(0);
const MAX_PAIRS=4096;

export function recordContact(world:SimWorld, source:number, target:number):void {
  let f=frames.get(world);
  const tick=world.tick+1;
  if (!f) {
    f={tick,pairs:new Int32Array(128),used:0};
    frames.set(world,f);
  } else if (f.tick!==tick) {
    f.tick=tick;
    f.used=0;
  }
  if (f.used===f.pairs.length) {
    if (f.used>=MAX_PAIRS*2) return;
    const bigger=new Int32Array(f.used*2);
    bigger.set(f.pairs);
    f.pairs=bigger;
  }
  f.pairs[f.used++]=source;
  f.pairs[f.used++]=target;
}

function seen(world:SimWorld, observer:number, fog:Uint8Array, handle:number):boolean {
  const width=world.match.mapWidth;
  if (handle<0) {
    const b=world.buildings, slot=~handle;
    return b.owner[slot]===observer || fog[b.tileY[slot]!*width+b.tileX[slot]!]===2;
  }
  const e=world.entities;
  if (embarked(e,handle)) return false;
  if (e.owner[handle]===observer) return true;
  return !concealedFrom(world,observer,handle) &&
    fog[(e.posY[handle]!>>16)*width+(e.posX[handle]!>>16)]===2;
}

/** Cull both participants before posting to the client. Unseen handles must
 * not remain on the backing buffer, even in the case of a mixed volley. */
export function visibleContacts(world:SimWorld, observer:number, fog:Uint8Array):Int32Array {
  const f=frames.get(world);
  if (!f || f.tick!==world.tick) return empty;
  let result:Int32Array|undefined, used=0;
  for(let i=0;i<f.used;i+=2){
    const from=f.pairs[i]!, to=f.pairs[i+1]!;
    if (!seen(world,observer,fog,from) || !seen(world,observer,fog,to)) continue;
    result??=new Int32Array(f.used);
    result[used++]=from;
    result[used++]=to;
  }
  if (!result) return empty;
  return result.length===used ? result : result.slice(0,used);
}

export function clearContacts(world:SimWorld):void { frames.delete(world); }
