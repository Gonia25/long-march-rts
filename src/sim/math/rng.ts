/**
 * Deterministic 32-bit PRNG for lockstep simulation.
 * xorshift32: no floating-point state, identical across JS engines.
 */
export class DeterministicRng {
  private state: number;

  /**
   * @param seed Unsigned 32-bit seed. Zero is remapped so the generator cannot stick.
   */
  constructor(seed: number) {
    const s = seed >>> 0;
    this.state = s === 0 ? 0x9e3779b9 : s;
  }

  /** Current internal state (for hashing / save games). */
  getState(): number {
    return this.state >>> 0;
  }

  /** Restore a previously captured state. */
  setState(state: number): void {
    const s = state >>> 0;
    this.state = s === 0 ? 0x9e3779b9 : s;
  }

  /** Next unsigned 32-bit integer. */
  nextU32(): number {
    let x = this.state >>> 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.state = x >>> 0;
    return this.state;
  }

  /** Next signed 32-bit integer. */
  nextI32(): number {
    return this.nextU32() | 0;
  }

  /**
   * Uniform integer in `[0, maxExclusive)`.
   * `maxExclusive` must be a positive integer.
   */
  nextInt(maxExclusive: number): number {
    if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
      throw new RangeError(`nextInt expects a positive integer bound, got ${maxExclusive}`);
    }
    const bound = maxExclusive >>> 0;
    // 2^32 is divisible by every power-of-two bound, so remainder 0 means
    // every uint32 is already uniform and rejection must be skipped.
    // Using `>>> 0` on 2^32 would otherwise collapse the limit to 0 and hang.
    const range = 0x100000000;
    const remainder = range % bound;
    if (remainder === 0) {
      return this.nextU32() % bound;
    }
    const limit = range - remainder;
    let x = this.nextU32();
    while (x >= limit) {
      x = this.nextU32();
    }
    return x % bound;
  }

  /**
   * Uniform 16.16 value in `[0, 1)` — i.e. an integer in `[0, SCALE)`.
   */
  nextFixed01(): number {
    return this.nextU32() >>> 16;
  }
}
