/**
 * Presentation-only animation bits packed into the unused LMR1 entity trailer.
 * Encoding reads sim SoA fields and never writes back into the world.
 */

import type { SimWorld } from "../../../sim/worldState";

export const ANIM_BIT_MOVING = 1 << 0;
export const ANIM_BIT_ATTACKING = 1 << 1;
export const ANIM_BIT_HIT = 1 << 2;

export interface PackedEntityAnim {
  orderType: number;
  carryResource: number;
  carryAmount: number;
  animBits: number;
}

export function packEntityAnimWord(world: SimWorld, slot: number): number {
  const orderType = world.entities.orderType[slot] ?? 0;
  const carryResRaw = world.match.carryResource[slot] ?? -1;
  const lastResRaw = world.match.lastResource[slot] ?? -1;
  const workResRaw = carryResRaw >= 0 ? carryResRaw : lastResRaw;
  const carryResource = workResRaw < 0 ? 255 : Math.min(254, workResRaw);
  const carryAmount = Math.max(0, Math.min(255, world.match.carryAmount[slot] ?? 0));
  let animBits = ((world.entities.stance[slot]??0)&3)<<3;
  if ((world.match.movedThisTick[slot] ?? 0) !== 0) animBits |= ANIM_BIT_MOVING;
  if ((world.entities.cooldown[slot] ?? 0) > 0) animBits |= ANIM_BIT_ATTACKING;
  const hp = world.entities.hp[slot] ?? 0;
  const hpMax = world.entities.hpMax[slot] ?? 0;
  if (hpMax > 0 && hp < hpMax && (world.match.lastCombatTick[slot] ?? -1) === world.tick) {
    animBits |= ANIM_BIT_HIT;
  }
  return (orderType & 0xff) | ((carryResource & 0xff) << 8) | ((carryAmount & 0xff) << 16) | ((animBits & 0xff) << 24);
}

export function unpackEntityAnimWord(word: number): PackedEntityAnim {
  const orderType = word & 0xff;
  const carryResourceByte = (word >>> 8) & 0xff;
  return {
    orderType,
    carryResource: carryResourceByte === 255 ? -1 : carryResourceByte,
    carryAmount: (word >>> 16) & 0xff,
    animBits: (word >>> 24) & 0xff,
  };
}

export function writePackedAnimFields(
  target: {
    orderType?: number;
    carryResource?: number;
    carryAmount?: number;
    animBits?: number;
  },
  word: number,
): void {
  const unpacked = unpackEntityAnimWord(word);
  target.orderType = unpacked.orderType;
  target.carryResource = unpacked.carryResource;
  target.carryAmount = unpacked.carryAmount;
  target.animBits = unpacked.animBits;
}
