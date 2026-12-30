/**
 * Safe integer sampling for map generation.
 * Wave 0 DeterministicRng.nextInt hangs when the bound is a power of two
 * because the rejection limit truncates to 0. This helper never calls nextInt
 * with those bounds.
 */

import type { DeterministicRng } from "../math/rng";

export function rngBelow(rng: DeterministicRng, maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new RangeError(`rngBelow expects a positive integer bound, got ${maxExclusive}`);
  }
  if (maxExclusive === 1) return 0;
  if ((maxExclusive & (maxExclusive - 1)) === 0) {
    return rng.nextU32() & (maxExclusive - 1);
  }
  return rng.nextInt(maxExclusive);
}
