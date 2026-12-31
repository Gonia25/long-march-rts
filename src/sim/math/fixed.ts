/**
 * Signed 16.16 fixed-point math for the deterministic simulation.
 *
 * All values are integers: `real = fixed / SCALE`. Common operations stay inside
 * the exact 53-bit integer range. Long squared distances still use BigInt.
 * This module never calls Math.sin, Math.cos, Math.atan2, or Math.sqrt, and it
 * stores no floating-point state.
 */

/** Scale factor: 1.0 in real units equals 65536 fixed units. */
export const SCALE = 65536;

/** log2(SCALE). */
export const FX_SHIFT = 16;

/** Signed 16.16 fixed-point integer. */
export type Fixed = number;

/** 16.16 representation of 0. */
export const FX_ZERO: Fixed = 0;

/** 16.16 representation of 1. */
export const FX_ONE: Fixed = SCALE;

/** 16.16 representation of 0.5. */
export const FX_HALF: Fixed = SCALE >> 1;

/** π in 16.16, rounded from the mathematical constant (not a gameplay value). */
export const FX_PI: Fixed = 205887;

/** π/2 in 16.16. */
export const FX_HALF_PI: Fixed = 102944;

/** 2π in 16.16. */
export const FX_TWO_PI: Fixed = 411775;

const INT32_MIN = -2147483648;
const INT32_MAX = 2147483647;

/**
 * CORDIC arctangent table: atan(2^-i) in 16.16 radians, i = 0..16.
 * Precomputed integer constants so runtime trig stays integer-only.
 */
const CORDIC_ATAN: readonly Fixed[] = [
  51472, 30386, 16055, 8150, 4091, 2047, 1024, 512, 256, 128, 64, 32, 16, 8, 4, 2, 1,
];

/** Saturate before truncation, including overflow in any 32-bit sum. */
function saturateInt32(value: number): Fixed {
  return value > INT32_MAX ? INT32_MAX : value < INT32_MIN ? INT32_MIN : value | 0;
}

/** Convert a whole integer into 16.16. */
export function fxFromInt(value: number): Fixed {
  if (!Number.isInteger(value)) {
    throw new RangeError(`fxFromInt expects an integer, got ${value}`);
  }
  return saturateInt32(value * SCALE);
}

/**
 * Convert a JSON gameplay number into 16.16 using round-to-nearest.
 * Call only at data-load time; simulation ticks must keep Fixed integers.
 */
export function fxFromJsonNumber(value: number): Fixed {
  if (!Number.isFinite(value)) {
    throw new RangeError(`fxFromJsonNumber expects a finite number, got ${value}`);
  }
  const scaled = value * SCALE;
  const rounded = scaled >= 0 ? Math.floor(scaled + 0.5) : Math.ceil(scaled - 0.5);
  return saturateInt32(rounded);
}

/** Truncate a 16.16 value toward zero and return the integer part. */
export function fxToInt(value: Fixed): number {
  const v = value | 0;
  return v >= 0 ? v >> FX_SHIFT : -((-v) >> FX_SHIFT);
}

/** Floor a 16.16 value toward -∞ and return the integer part. */
export function fxFloorToInt(value: Fixed): number {
  return (value | 0) >> FX_SHIFT;
}

/** Add two 16.16 values with int32 saturation. */
export function fxAdd(a: Fixed, b: Fixed): Fixed {
  return saturateInt32((a | 0) + (b | 0));
}

/** Subtract two 16.16 values with int32 saturation. */
export function fxSub(a: Fixed, b: Fixed): Fixed {
  return saturateInt32((a | 0) - (b | 0));
}

/** Multiply two 16.16 values: (a * b) / SCALE, round-to-nearest. */
export function fxMul(a: Fixed, b: Fixed): Fixed {
  // Every non-saturating product is at most 2^47. A larger product
  // could lose low bits, but is already far outside the output range.
  const product = (a | 0) * (b | 0);
  return saturateInt32((product + (product < 0 ? -FX_HALF : FX_HALF)) / SCALE);
}

/** Divide two 16.16 values, rounding ties away from zero. */
export function fxDiv(a: Fixed, b: Fixed): Fixed {
  const num = (a | 0) * SCALE, den = b | 0;
  if (!den) throw new RangeError("fxDiv division by zero");
  // The biased numerator is integral and smaller than 2^48. The maximum
  // division rounding error is less than 1/|den|, the smallest non-zero
  // gap to a truncation boundary. Exact integer quotients remain exact.
  const half = Math.abs(den) >>> 1;
  return saturateInt32((num + (num < 0 ? -half : half)) / den);
}

/** Absolute value of a 16.16 number. */
export function fxAbs(value: Fixed): Fixed {
  return saturateInt32(Math.abs(value | 0));
}

/** Minimum of two 16.16 values. */
export function fxMin(a: Fixed, b: Fixed): Fixed {
  return (a | 0) < (b | 0) ? (a | 0) : (b | 0);
}

/** Maximum of two 16.16 values. */
export function fxMax(a: Fixed, b: Fixed): Fixed {
  return (a | 0) > (b | 0) ? (a | 0) : (b | 0);
}

/**
 * Squared Euclidean distance between two 16.16 points.
 * Returns a Q32.32 integer (BigInt) so a 256-tile map cannot overflow.
 */
export function fxDistSq(ax: Fixed, ay: Fixed, bx: Fixed, by: Fixed): bigint {
  const dx = BigInt(ax | 0) - BigInt(bx | 0);
  const dy = BigInt(ay | 0) - BigInt(by | 0);
  return dx * dx + dy * dy;
}

/**
 * Integer square root of a non-negative BigInt (floor).
 * Used by callers that need length from {@link fxDistSq}.
 */
export function fxSqrtInt(value: bigint): bigint {
  if (value < 0n) {
    throw new RangeError("fxSqrtInt expects a non-negative value");
  }
  if (value < 2n) return value;
  let x0 = value;
  let x1 = (x0 + 1n) >> 1n;
  while (x1 < x0) {
    x0 = x1;
    x1 = (x0 + value / x0) >> 1n;
  }
  return x0;
}

/**
 * Deterministic atan2(y, x) in 16.16 radians, range (-π, π].
 * Vectoring-mode CORDIC; no floating-point trig.
 */
export function fxAtan2(y: Fixed, x: Fixed): Fixed {
  const y0 = y | 0;
  const x0 = x | 0;
  if (x0 === 0 && y0 === 0) return 0;
  if (x0 === 0) return y0 > 0 ? FX_HALF_PI : -FX_HALF_PI;

  // CORDIC gain is below 2. Intermediates fit in 34 bits, so signed
  // floor division by powers of two is exact without wrapping to 32 bits.
  let xi = x0;
  let yi = y0;
  let angle = 0;

  if (xi < 0) {
    // Map left half-plane onto the right half-plane, then restore ±π.
    xi = -xi;
    yi = -yi;
    angle = y0 >= 0 ? FX_PI : -FX_PI;
  }

  for (let i = 0; i < CORDIC_ATAN.length; i++) {
    const atanI = CORDIC_ATAN[i];
    if (atanI === undefined) {
      throw new Error("CORDIC table index missing");
    }
    const scale = 1 << i;
    const xShift = Math.floor(xi / scale);
    const yShift = Math.floor(yi / scale);
    if (yi >= 0) {
      xi = xi + yShift;
      yi = yi - xShift;
      angle += atanI;
    } else {
      xi = xi - yShift;
      yi = yi + xShift;
      angle -= atanI;
    }
  }

  return saturateInt32(angle);
}

/** Compare two squared distances without converting to length. */
export function fxDistSqLessOrEqual(distSq: bigint, rangeFx: Fixed): boolean {
  const r = BigInt(rangeFx | 0);
  return distSq <= r * r;
}
