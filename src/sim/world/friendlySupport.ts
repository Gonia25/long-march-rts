/** Friendly passive/support effects are own units plus explicit diplomatic
 * allies (never just non-hostile neutrals). Masks are derived at the
 * calling tick, so locked teams and mutable diplomacy use the actual rules.
 * Keep same-owner behavior unchanged; eliminated seats cannot provide or
 * receive newly added cross-owner support. */
import { arePlayersAllied } from "../serialization/matchRules";
import type { SimWorld } from "../worldState";

export function friendlySupportMask(world:SimWorld,owner:number):number {
  let mask=1<<owner;
  if(world.players.defeated[owner])return mask;
  for(let player=0;player<world.players.count;player++){
    if(player!==owner && !world.players.defeated[player] && arePlayersAllied(world,owner,player))mask|=1<<player;
  }
  return mask;
}

/** Presentation sideband: exact current support relations, no positions or
 * private fog information. The worker and replay use the same native rule. */
export function friendlySupportMasks(world:SimWorld):number[] {
  return Array.from({length:world.players.count},(_,owner)=>friendlySupportMask(world,owner));
}
