/**
 * Picks an Age 1 animation clip from snapshot presentation fields.
 * Reads sim-derived state only: orders, carry, motion, combat cooldown, HP.
 */

import { ANIM_BIT_ATTACKING, ANIM_BIT_HIT, ANIM_BIT_MOVING } from "./animState";
import { Age1Clip } from "./clips";

export const ORDER_NONE = 0;
export const ORDER_MOVE = 1;
export const ORDER_ATTACK = 2;
export const ORDER_ATTACK_MOVE = 3;
export const ORDER_HOLD = 4;
export const ORDER_GATHER = 10;
export const ORDER_BUILD = 11;
export const ORDER_DROPOFF = 12;
export const ORDER_POPULATE = 13;
export const ORDER_SEEK_LAST = 14;

const WOOD = 2;
const STONE = 3;
const GOLD = 4;
const COPPER = 5;

export interface AnimSelectInput {
  unitId: string;
  orderType: number;
  carryResource: number;
  carryAmount: number;
  animBits: number;
  hp: number;
  movingHint: boolean;
}

export function isAge1Thrower(unitId: string): boolean {
  return unitId === "rock_slinger" || unitId === "trail_scout";
}

export function isAge1Wildlife(unitId: string): boolean {
  return unitId === "deer" || unitId === "boar" || unitId === "wolf";
}

export function selectAge1Clip(input: AnimSelectInput): Age1Clip {
  if (input.hp <= 0) return Age1Clip.Death;
  if ((input.animBits & ANIM_BIT_HIT) !== 0) return Age1Clip.Hit;

  const moving = input.movingHint || (input.animBits & ANIM_BIT_MOVING) !== 0;
  const attacking =
    (input.animBits & ANIM_BIT_ATTACKING) !== 0 ||
    input.orderType === ORDER_ATTACK ||
    (input.orderType === ORDER_ATTACK_MOVE && !moving);

  if (attacking && !moving) {
    return isAge1Thrower(input.unitId) ? Age1Clip.AttackThrow : Age1Clip.AttackMelee;
  }

  if (input.unitId === "civilian" || input.unitId === "hearth_shaman") {
    if (input.orderType === ORDER_BUILD && !moving) return Age1Clip.Build;
    if (input.orderType === ORDER_GATHER && !moving) {
      const res = input.carryResource >= 0 ? input.carryResource : WOOD;
      if (res === WOOD) return Age1Clip.Chop;
      if (res === STONE || res === GOLD || res === COPPER) return Age1Clip.Mine;
      return Age1Clip.Gather;
    }
  }

  if (moving) {
    if (input.carryAmount > 0) return Age1Clip.Carry;
    if (input.unitId === "trail_scout" || input.unitId === "hero_a1" || isAge1Wildlife(input.unitId)) {
      return Age1Clip.Run;
    }
    return Age1Clip.Walk;
  }

  if (input.carryAmount > 0) return Age1Clip.Carry;
  if (attacking) {
    return isAge1Thrower(input.unitId) ? Age1Clip.AttackThrow : Age1Clip.AttackMelee;
  }
  return Age1Clip.Idle;
}
