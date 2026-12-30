/**
 * 64-bit FNV-1a hash used for lockstep desync detection.
 * Offset basis and prime are the canonical FNV-1a 64-bit constants.
 */

const FNV64_OFFSET = 0xcbf29ce484222325n;
const FNV64_PRIME = 0x100000001b3n;
const FNV64_MASK = 0xffffffffffffffffn;

/** 64-bit FNV-1a digest stored as an unsigned BigInt. */
export type SimStateHash64 = bigint;

/** Create a fresh FNV-1a 64-bit hasher. */
export function createFnv1a64(): {
  hashBytes: (bytes: ArrayLike<number>) => void;
  hashU32: (value: number) => void;
  hashI32: (value: number) => void;
  digest: () => SimStateHash64;
} {
  let hash = FNV64_OFFSET;

  const hashByte = (b: number): void => {
    hash ^= BigInt(b & 0xff);
    hash = (hash * FNV64_PRIME) & FNV64_MASK;
  };

  return {
    hashBytes(bytes: ArrayLike<number>): void {
      for (let i = 0; i < bytes.length; i++) {
        const v = bytes[i];
        hashByte(v === undefined ? 0 : v);
      }
    },
    hashU32(value: number): void {
      const v = value >>> 0;
      hashByte(v & 0xff);
      hashByte((v >>> 8) & 0xff);
      hashByte((v >>> 16) & 0xff);
      hashByte((v >>> 24) & 0xff);
    },
    hashI32(value: number): void {
      this.hashU32(value | 0);
    },
    digest(): SimStateHash64 {
      return hash;
    },
  };
}

/** Hash an arbitrary byte sequence with FNV-1a 64-bit. */
export function fnv1a64(bytes: ArrayLike<number>): SimStateHash64 {
  const hasher = createFnv1a64();
  hasher.hashBytes(bytes);
  return hasher.digest();
}

/** Format a 64-bit hash as 16 lowercase hex digits. */
export function formatSimStateHash64(hash: SimStateHash64): string {
  return hash.toString(16).padStart(16, "0");
}

/** Hash every element of an Int32Array in little-endian byte order. */
export function hashInt32Array(
  hasher: ReturnType<typeof createFnv1a64>,
  values: Int32Array,
): void {
  for (let i = 0; i < values.length; i++) {
    hasher.hashI32(values[i] ?? 0);
  }
}

/** Hash every element of a Uint32Array in little-endian byte order. */
export function hashUint32Array(
  hasher: ReturnType<typeof createFnv1a64>,
  values: Uint32Array,
): void {
  for (let i = 0; i < values.length; i++) {
    hasher.hashU32(values[i] ?? 0);
  }
}

/** Hash every element of a Uint16Array in little-endian byte order. */
export function hashUint16Array(
  hasher: ReturnType<typeof createFnv1a64>,
  values: Uint16Array,
): void {
  for (let i = 0; i < values.length; i++) {
    const v = values[i] ?? 0;
    hasher.hashBytes([v & 0xff, (v >>> 8) & 0xff]);
  }
}

/** Hash every element of a Uint8Array. */
export function hashUint8Array(
  hasher: ReturnType<typeof createFnv1a64>,
  values: Uint8Array,
): void {
  hasher.hashBytes(values);
}
