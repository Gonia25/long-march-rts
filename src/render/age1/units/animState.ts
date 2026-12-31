/**
 * Presentation-only animation bits packed into the unused LMR1 entity trailer.
 * Encoding reads sim SoA fields and never writes back into the world.
 */

export { ANIM_BIT_MOVING, ANIM_BIT_ATTACKING, ANIM_BIT_HIT, ANIM_BIT_HUNT, packEntityAnimWord } from "../../../sim/world/siteDisplay";

export interface PackedEntityAnim {
  orderType: number;
  carryResource: number;
  carryAmount: number;
  animBits: number;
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
