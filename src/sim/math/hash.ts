/**
 * 64-bit FNV-1a hash used for lockstep desync detection.
 * Offset basis and prime are the canonical FNV-1a 64-bit constants.
 * The inner loop uses 32-bit limbs so hashing match tables stays cheap.
 */

const FNV64_OFFSET_HI = 0xcbf29ce4;
const FNV64_OFFSET_LO = 0x84222325;
const FNV64_MASK = (1n << 64n) - 1n;
// A zero byte does not XOR any bits into the state. Long entirely empty
// simulation columns can apply prime^length exactly in O(log length).
const ZERO_POWERS:bigint[]=[0x100000001b3n];
for(let i=1;i<53;i++)ZERO_POWERS[i]=(ZERO_POWERS[i-1]!**2n)&FNV64_MASK;
function allZero(bytes:Uint8Array):boolean {
  // Match columns are non-shared, aligned views. Keep exotic and short
  // inputs on the ordinary byte path; endian order is irrelevant to zero.
  if(bytes.length<1024||bytes.byteOffset%4!==0||!(bytes.buffer instanceof ArrayBuffer))return false;
  const words=new Uint32Array(bytes.buffer,bytes.byteOffset,Math.floor(bytes.length/4));
  // Quickly reject ordinary/mixed columns, including a nonzero last slot.
  if(words[0]||words[Math.floor(words.length/2)]||words[words.length-1])return false;
  for(let i=words.length*4;i<bytes.length;i++)if(bytes[i])return false;
  for(let i=1;i<words.length-1;i++)if(words[i])return false;
  return true;
}
function zeroBytes(hash:bigint,length:number):bigint {
  for(let i=0;length>0;i++,length=Math.floor(length/2))if(length%2)hash=(hash*ZERO_POWERS[i]!)&FNV64_MASK;
  return hash;
}

/** 64-bit FNV-1a digest stored as an unsigned BigInt. */
export type SimStateHash64 = bigint;

function digest64(hi: number, lo: number): SimStateHash64 {
  return (BigInt(hi >>> 0) << 32n) | BigInt(lo >>> 0);
}

/** Create a fresh FNV-1a 64-bit hasher. */
export function createFnv1a64(): {
  hashBytes: (bytes: ArrayLike<number>) => void;
  hashU32: (value: number) => void;
  hashI32: (value: number) => void;
  digest: () => SimStateHash64;
} {
  let hi = FNV64_OFFSET_HI;
  let lo = FNV64_OFFSET_LO;

  const hashByte = (b: number): void => {
    lo ^= b & 0xff;
    const p0 = (lo & 0xffff) * 0x1b3;
    const p1 = (lo >>> 16) * 0x1b3 + (p0 >>> 16);
    // High-word multiply needs only its low 32 bits. The two lower
    // half-word products above supply the exact carry from the low word;
    // the FNV prime's 2^40 term contributes the low word shifted by 8.
    hi = (Math.imul(hi, 0x1b3) + (p1 >>> 16) + (lo << 8)) >>> 0;
    lo = ((p1 << 16) | (p0 & 0xffff)) >>> 0;
  };

  return {
    hashBytes(bytes: ArrayLike<number>): void {
      // Preserve the generic ArrayLike behavior (including sparse arrays).
      // Match snapshots themselves always supply a contiguous byte view.
      if (!(bytes instanceof Uint8Array)) {
        for (let i = 0; i < bytes.length; i++) hashByte(bytes[i] ?? 0);
        return;
      }
      if(allZero(bytes)){
        const hash=zeroBytes(digest64(hi,lo),bytes.length);
        hi=Number(hash>>32n);lo=Number(hash&0xffffffffn);
        return;
      }
      // Keep hot limbs local throughout long contiguous table hashes.
      // Only publish them once after the loop; per-byte closure state
      // otherwise creates a dependency and generic function call in the
      // largest multiplayer checkpoint workload.
      let h = hi, l = lo;
      for (let i = 0; i < bytes.length; i++) {
        l ^= bytes[i]!;
        const p0 = (l & 0xffff) * 0x1b3;
        const p1 = (l >>> 16) * 0x1b3 + (p0 >>> 16);
        h = (Math.imul(h, 0x1b3) + (p1 >>> 16) + (l << 8)) >>> 0;
        l = ((p1 << 16) | (p0 & 0xffff)) >>> 0;
      }
      hi = h;
      lo = l;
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
      return digest64(hi, lo);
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

function hashViewBytes(hasher: ReturnType<typeof createFnv1a64>, values: ArrayBufferView): void {
  hasher.hashBytes(new Uint8Array(values.buffer, values.byteOffset, values.byteLength));
}

/** Hash every element of an Int32Array in little-endian byte order. */
export function hashInt32Array(
  hasher: ReturnType<typeof createFnv1a64>,
  values: Int32Array,
): void {
  hashViewBytes(hasher, values);
}

/** Hash every element of a Uint32Array in little-endian byte order. */
export function hashUint32Array(
  hasher: ReturnType<typeof createFnv1a64>,
  values: Uint32Array,
): void {
  hashViewBytes(hasher, values);
}

/** Hash every element of a Uint16Array in little-endian byte order. */
export function hashUint16Array(
  hasher: ReturnType<typeof createFnv1a64>,
  values: Uint16Array,
): void {
  hashViewBytes(hasher, values);
}

/** Hash every element of a Uint8Array. */
export function hashUint8Array(
  hasher: ReturnType<typeof createFnv1a64>,
  values: Uint8Array,
): void {
  hasher.hashBytes(values);
}
