import { SCALE } from "../sim/math/fixed";

/** Presentation-only continuity. A large observed displacement must not
 * blend one visible body into another; ordinary/coalesced steps still do. */
export function isPoseDiscontinuity(dx:number,dz:number,tickGap:number):boolean {
  const limit=1.5*SCALE*Math.max(1,tickGap);
  return dx*dx+dz*dz>limit*limit;
}
