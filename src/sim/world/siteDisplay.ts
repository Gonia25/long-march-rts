import type { SimWorld } from "../worldState";

/** Measure assigned living workers once per snapshot, without changing simulation counters. */
export function countSiteWorkers(world: SimWorld): Uint16Array {
  const count = new Uint16Array(world.resourceSites.count);
  for (let i = 0; i < world.entities.count; i++) {
    if (!world.entities.alive[i]) continue;
    const slot = world.match.assignedSite[i] ?? -1;
    if (slot >= 0 && slot < count.length) count[slot] = (count[slot] ?? 0) + 1;
  }
  return count;
}

export function isHerdSite(kind = 0): boolean {
  return kind === 10 || kind === 11 || kind === 13;
}

export const ANIM_BIT_MOVING = 1 << 0;
export const ANIM_BIT_ATTACKING = 1 << 1;
export const ANIM_BIT_HIT = 1 << 2;
// Bits 3 and 4 carry stance. Only the kind of work crosses the wire, never
// the location or identity of an unseen animal. Pre-existing records read as forage.
export const ANIM_BIT_HUNT = 1 << 5;
// A successful special action and a delayed return shot have no unique
// cooldown shape. The two remaining high bits describe the visible actor
// only. They never convey a target, a location or the cause of the delay.
export const ANIM_BIT_CAST = 1 << 6;
export const ANIM_BIT_DELAY = 1 << 7;

/** The simulation worker and test/replay encoder share the LMR1 trailer. */
export function packEntityAnimWord(world: SimWorld, slot: number): number {
  const orderType = world.entities.orderType[slot] ?? 0;
  const carryResRaw = world.match.carryResource[slot] ?? -1;
  const lastResRaw = world.match.lastResource[slot] ?? -1;
  const workResRaw = carryResRaw >= 0 ? carryResRaw : lastResRaw;
  const carryResource = workResRaw < 0 ? 255 : Math.min(254, workResRaw);
  const carryAmount = Math.max(0, Math.min(255, world.match.carryAmount[slot] ?? 0));
  let animBits = ((world.entities.stance[slot] ?? 0) & 3) << 3;
  const site = world.match.assignedSite[slot] ?? -1;
  if (workResRaw === 0 && site >= 0 && isHerdSite(world.match.siteKind[site])) animBits |= ANIM_BIT_HUNT;
  if ((world.match.movedThisTick[slot] ?? 0) !== 0) animBits |= ANIM_BIT_MOVING;
  if ((world.entities.cooldown[slot] ?? 0) > 0) animBits |= ANIM_BIT_ATTACKING;
  const hp = world.entities.hp[slot] ?? 0;
  const hpMax = world.entities.hpMax[slot] ?? 0;
  if (hpMax > 0 && hp < hpMax && (world.match.lastCombatTick[slot] ?? -1) === world.tick) {
    animBits |= ANIM_BIT_HIT;
  }
  return (orderType & 0xff) | ((carryResource & 0xff) << 8) | ((carryAmount & 0xff) << 16) | ((animBits & 0xff) << 24);
}

/** Replicate only changes the player could have seen. Do not send a remote
 * opponent's building footprint through the placement-preview channel. */
export class ObservedTiles {
  private readonly terrain: Uint8Array;
  private readonly occupancy: Uint8Array;
  constructor(map:{tiles: Uint8Array; occupied: Uint8Array}) {
    this.terrain=map.tiles.slice();
    this.occupancy=map.occupied.slice();
  }
  snapshot(): { tiles: Uint8Array; occupied: Uint8Array } {
    return { tiles: this.terrain.slice(), occupied: this.occupancy.slice() };
  }

  changes(map:{tiles: Uint8Array; occupied: Uint8Array}, fog:Uint8Array): number[] {
    const out:number[]=[];
    const terrain=this.terrain,occupancy=this.occupancy,tiles=map.tiles,occupied=map.occupied;
    let i=0;
    // Most render tick deltas have no terrain/occupancy edits. Compare
    // aligned byte words before testing visibility and emitting changed
    // cells in the exact original ascending order.
    if(fog.length>=16384&&terrain.length>=fog.length&&occupancy.length>=fog.length&&tiles.length>=fog.length&&occupied.length>=fog.length&&
      ((terrain.byteOffset|occupancy.byteOffset|tiles.byteOffset|occupied.byteOffset|fog.byteOffset)&3)===0){
      const size=fog.length>>>2;
      const t=new Uint32Array(terrain.buffer,terrain.byteOffset,size),o=new Uint32Array(occupancy.buffer,occupancy.byteOffset,size);
      const nt=new Uint32Array(tiles.buffer,tiles.byteOffset,size),no=new Uint32Array(occupied.buffer,occupied.byteOffset,size);
      // During a large scenario edit or newly uncovered region, the
      // original scalar scan can be faster. A bounded evenly spaced sample
      // chooses only an implementation, never filters a changed byte.
      const stride=Math.max(1,size>>>5);
      let dirty=0,samples=0;
      for(let word=0;word<size&&samples<32;word+=stride,samples++){
        if(t[word]!==nt[word]||o[word]!==no[word])dirty++;
      }
      if(dirty*4<samples){
        for(let word=0;word<size;word++){
          if(t[word]===nt[word]&&o[word]===no[word])continue;
          const start=word*4;
          for(let j=start;j<start+4;j++){
            if(fog[j]!==2||(terrain[j]===tiles[j]&&occupancy[j]===occupied[j]))continue;
            terrain[j]=tiles[j]!;occupancy[j]=occupied[j]!;
            out.push(j,terrain[j]!,occupancy[j]!);
          }
        }
        i=size*4;
      }
    }
    for(;i<fog.length;i++){
      if(fog[i]!==2)continue;
      if(terrain[i]===tiles[i]&&occupancy[i]===occupied[i])continue;
      terrain[i]=tiles[i]!;occupancy[i]=occupied[i]!;
      out.push(i,terrain[i]!,occupancy[i]!);
    }
    return out;
  }
}
