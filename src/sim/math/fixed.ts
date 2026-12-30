/**
 * Signed 16.16 fixed-point math for the deterministic simulation.
 *
 * All values are integers: `real = fixed / SCALE`. Arithmetic uses BigInt
 * intermediates so 32-bit overflow cannot silently wrap a multiply or divide.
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

const SCALE_BI = 65536n;
const HALF_SCALE_BI = 32768n;
const INT32_MIN = -2147483648;
const INT32_MAX = 2147483647;

/**
 * CORDIC arctangent table: atan(2^-i) in 16.16 radians, i = 0..16.
 * Precomputed integer constants so runtime trig stays integer-only.
 */
const CORDIC_ATAN: readonly Fixed[] = [
  51472, 30386, 16055, 8150, 4091, 2047, 1024, 512, 256, 128, 64, 32, 16, 8, 4, 2, 1,
];

function saturateInt32(value: bigint): Fixed {
  if (value > BigInt(INT32_MAX)) return INT32_MAX;
  if (value < BigInt(INT32_MIN)) return INT32_MIN;
  return Number(value);
}

function roundDiv(numer: bigint, denom: bigint): bigint {
  if (denom === 0n) {
    throw new RangeError("fxDiv division by zero");
  }
  const negative = numer < 0n !== denom < 0n;
  const n = numer < 0n ? -numer : numer;
  const d = denom < 0n ? -denom : denom;
  const q = n / d;
  const r = n % d;
  const rounded = r * 2n >= d ? q + 1n : q;
  return negative ? -rounded : rounded;
}

/** Convert a whole integer into 16.16. */
export function fxFromInt(value: number): Fixed {
  if (!Number.isInteger(value)) {
    throw new RangeError(`fxFromInt expects an integer, got ${value}`);
  }
  return saturateInt32(BigInt(value) * SCALE_BI);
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
  return saturateInt32(BigInt(rounded));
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
  return saturateInt32(BigInt(a | 0) + BigInt(b | 0));
}

/** Subtract two 16.16 values with int32 saturation. */
export function fxSub(a: Fixed, b: Fixed): Fixed {
  return saturateInt32(BigInt(a | 0) - BigInt(b | 0));
}

/** Multiply two 16.16 values: (a * b) / SCALE, round-to-nearest. */
export function fxMul(a: Fixed, b: Fixed): Fixed {
  const product = BigInt(a | 0) * BigInt(b | 0);
  const rounded = product >= 0n ? (product + HALF_SCALE_BI) >> 16n : -(((-product) + HALF_SCALE_BI) >> 16n);
  return saturateInt32(rounded);
}

/** Divide two 16.16 values: (a * SCALE) / b, round-to-nearest. */
export function fxDiv(a: Fixed, b: Fixed): Fixed {
  const numer = BigInt(a | 0) * SCALE_BI;
  return saturateInt32(roundDiv(numer, BigInt(b | 0)));
}

/** Absolute value of a 16.16 number. */
export function fxAbs(value: Fixed): Fixed {
  const v = value | 0;
  return v < 0 ? saturateInt32(-BigInt(v)) : v;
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

  let xi = BigInt(x0);
  let yi = BigInt(y0);
  let angle = 0n;

  if (xi < 0n) {
    // Map left half-plane onto the right half-plane, then restore ±π.
    xi = -xi;
    yi = -yi;
    angle = y0 >= 0 ? BigInt(FX_PI) : -BigInt(FX_PI);
  }

  for (let i = 0; i < CORDIC_ATAN.length; i++) {
    const atanI = CORDIC_ATAN[i];
    if (atanI === undefined) {
      throw new Error("CORDIC table index missing");
    }
    const xShift = xi >> BigInt(i);
    const yShift = yi >> BigInt(i);
    if (yi >= 0n) {
      xi = xi + yShift;
      yi = yi - xShift;
      angle += BigInt(atanI);
    } else {
      xi = xi - yShift;
      yi = yi + xShift;
      angle -= BigInt(atanI);
    }
  }

  return saturateInt32(angle);
}

/** Compare two squared distances without converting to length. */
export function fxDistSqLessOrEqual(distSq: bigint, rangeFx: Fixed): boolean {
  const r = BigInt(rangeFx | 0);
  return distSq <= r * r;
}
