/**
 * Compact QR encoder (byte mode, ECC M) for SDP / room-code signaling blobs.
 * Pure TypeScript — the lobby paints the matrix onto a canvas.
 */

export interface QrMatrix {
  size: number;
  modules: Uint8Array;
}

const ECC_M_CODEWORDS = [
  0, 10, 16, 26, 36, 48, 64, 72, 88, 110, 130, 150, 176, 198, 216, 240, 280, 308, 338, 364, 416,
];

const DATA_CODEWORDS_M = [
  0, 16, 28, 44, 64, 86, 108, 124, 154, 182, 216, 254, 290, 334, 365, 415, 453, 507, 563, 627, 669,
];

const ALIGNMENT = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

export function encodeQr(text: string): QrMatrix {
  const data = encodeUtf8Bytes(text);
  let version = 1;
  while (version <= 10) {
    const capacity = (DATA_CODEWORDS_M[version] ?? 0) - 2;
    if (data.length <= capacity) break;
    version += 1;
  }
  if (version > 10) {
    throw new RangeError("signaling blob is too large for QR; use copy-paste");
  }
  const size = 21 + (version - 1) * 4;
  const modules = new Uint8Array(size * size);
  const reserved = new Uint8Array(size * size);
  drawFinders(modules, reserved, size);
  drawAlignments(modules, reserved, size, version);
  drawTiming(modules, reserved, size);
  reserveFormat(reserved, size);
  const bits = buildBitStream(data, version);
  placeData(modules, reserved, size, bits);
  applyBestMask(modules, reserved, size);
  drawFormat(modules, size, 0);
  return { size, modules };
}

export function qrModule(matrix: QrMatrix, x: number, y: number): boolean {
  return (matrix.modules[y * matrix.size + x] ?? 0) === 1;
}

function encodeUtf8Bytes(text: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) out.push(code);
    else if (code < 0x800) out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    else out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
  }
  return out;
}

function buildBitStream(data: number[], version: number): number[] {
  const bits: number[] = [];
  const push = (value: number, width: number): void => {
    for (let i = width - 1; i >= 0; i--) bits.push((value >> i) & 1);
  };
  push(0b0100, 4);
  push(data.length, version < 10 ? 8 : 16);
  for (const b of data) push(b, 8);
  const capacityBits = (DATA_CODEWORDS_M[version] ?? 0) * 8;
  const remain = Math.min(4, capacityBits - bits.length);
  for (let i = 0; i < remain; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const pad = [0xec, 0x11];
  let p = 0;
  while (bits.length < capacityBits) {
    push(pad[p % 2] ?? 0xec, 8);
    p += 1;
  }
  const dataCodewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let b = 0; b < 8; b++) v = (v << 1) | (bits[i + b] ?? 0);
    dataCodewords.push(v);
  }
  const eccLen = ECC_M_CODEWORDS[version] ?? 10;
  const ecc = reedSolomon(dataCodewords, eccLen);
  const all = dataCodewords.concat(ecc);
  const out: number[] = [];
  for (const cw of all) {
    for (let i = 7; i >= 0; i--) out.push((cw >> i) & 1);
  }
  return out;
}

function reedSolomon(data: number[], eccLen: number): number[] {
  const gen = rsGenerator(eccLen);
  const ecc = new Array<number>(eccLen).fill(0);
  for (const b of data) {
    const factor = (b ^ (ecc[0] ?? 0)) & 0xff;
    ecc.shift();
    ecc.push(0);
    if (factor === 0) continue;
    for (let i = 0; i < eccLen; i++) {
      ecc[i] = (ecc[i] ?? 0) ^ gfMul(gen[i] ?? 0, factor);
    }
  }
  return ecc;
}

function rsGenerator(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    poly = polyMul(poly, [1, gfPow(2, i)]);
  }
  return poly.slice(1);
}

function polyMul(a: number[], b: number[]): number[] {
  const out = new Array<number>(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      out[i + j] = (out[i + j] ?? 0) ^ gfMul(a[i] ?? 0, b[j] ?? 0);
    }
  }
  return out;
}

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255] ?? 0;
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[(GF_LOG[a] ?? 0) + (GF_LOG[b] ?? 0)] ?? 0;
}

function gfPow(a: number, n: number): number {
  return GF_EXP[((GF_LOG[a] ?? 0) * n) % 255] ?? 0;
}

function setMod(modules: Uint8Array, reserved: Uint8Array, size: number, x: number, y: number, dark: boolean, lock: boolean): void {
  if (x < 0 || y < 0 || x >= size || y >= size) return;
  const i = y * size + x;
  modules[i] = dark ? 1 : 0;
  if (lock) reserved[i] = 1;
}

function drawFinders(modules: Uint8Array, reserved: Uint8Array, size: number): void {
  const origins: Array<[number, number]> = [
    [0, 0],
    [size - 7, 0],
    [0, size - 7],
  ];
  for (const [ox, oy] of origins) {
    for (let y = -1; y <= 7; y++) {
      for (let x = -1; x <= 7; x++) {
        const xx = ox + x;
        const yy = oy + y;
        const inCore = x >= 0 && x <= 6 && y >= 0 && y <= 6;
        const dark =
          inCore && (x === 0 || x === 6 || y === 0 || y === 6 || (x >= 2 && x <= 4 && y >= 2 && y <= 4));
        setMod(modules, reserved, size, xx, yy, dark, true);
      }
    }
  }
  setMod(modules, reserved, size, 8, size - 8, true, true);
}

function drawAlignments(modules: Uint8Array, reserved: Uint8Array, size: number, version: number): void {
  const pos = ALIGNMENT[version] ?? [];
  for (const y of pos) {
    for (const x of pos) {
      if (reserved[y * size + x] === 1) continue;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const dark = Math.max(dx < 0 ? -dx : dx, dy < 0 ? -dy : dy) !== 1;
          setMod(modules, reserved, size, x + dx, y + dy, dark, true);
        }
      }
    }
  }
}

function drawTiming(modules: Uint8Array, reserved: Uint8Array, size: number): void {
  for (let i = 8; i < size - 8; i++) {
    const dark = i % 2 === 0;
    if (reserved[6 * size + i] !== 1) setMod(modules, reserved, size, i, 6, dark, true);
    if (reserved[i * size + 6] !== 1) setMod(modules, reserved, size, 6, i, dark, true);
  }
}

function reserveFormat(reserved: Uint8Array, size: number): void {
  for (let i = 0; i < 9; i++) {
    reserved[8 * size + i] = 1;
    reserved[i * size + 8] = 1;
  }
  for (let i = 0; i < 8; i++) {
    reserved[8 * size + (size - 1 - i)] = 1;
    reserved[(size - 1 - i) * size + 8] = 1;
  }
}

function placeData(modules: Uint8Array, reserved: Uint8Array, size: number, bits: number[]): void {
  let bit = 0;
  let upward = true;
  for (let x = size - 1; x > 0; x -= 2) {
    if (x === 6) x -= 1;
    for (let i = 0; i < size; i++) {
      const y = upward ? size - 1 - i : i;
      for (let dx = 0; dx < 2; dx++) {
        const xx = x - dx;
        const idx = y * size + xx;
        if (reserved[idx] === 1) continue;
        modules[idx] = bits[bit] ?? 0;
        bit += 1;
      }
    }
    upward = !upward;
  }
}

function maskBit(mask: number, x: number, y: number): boolean {
  switch (mask) {
    case 0:
      return (x + y) % 2 === 0;
    case 1:
      return y % 2 === 0;
    case 2:
      return x % 3 === 0;
    case 3:
      return (x + y) % 3 === 0;
    case 4:
      return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0;
    case 5:
      return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6:
      return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    default:
      return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
  }
}

function applyBestMask(modules: Uint8Array, reserved: Uint8Array, size: number): void {
  let bestMask = 0;
  let bestScore = 1_000_000_000;
  let best = modules.slice();
  for (let mask = 0; mask < 8; mask++) {
    const trial = modules.slice();
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        if (reserved[i] === 1) continue;
        if (maskBit(mask, x, y)) trial[i] = (trial[i] ?? 0) ^ 1;
      }
    }
    drawFormatOn(trial, size, mask);
    const score = penalty(trial, size);
    if (score < bestScore) {
      bestScore = score;
      bestMask = mask;
      best = trial;
    }
  }
  modules.set(best);
  void bestMask;
}

function penalty(modules: Uint8Array, size: number): number {
  let score = 0;
  for (let y = 0; y < size; y++) {
    let run = 1;
    for (let x = 1; x < size; x++) {
      if ((modules[y * size + x] ?? 0) === (modules[y * size + x - 1] ?? 0)) run += 1;
      else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  return score;
}

function drawFormat(modules: Uint8Array, size: number, mask: number): void {
  drawFormatOn(modules, size, mask);
}

function drawFormatOn(modules: Uint8Array, size: number, mask: number): void {
  const bits = formatBits(mask);
  const set = (x: number, y: number, dark: boolean): void => {
    modules[y * size + x] = dark ? 1 : 0;
  };
  for (let i = 0; i < 6; i++) set(8, i, ((bits >> i) & 1) === 1);
  set(8, 7, ((bits >> 6) & 1) === 1);
  set(8, 8, ((bits >> 7) & 1) === 1);
  set(7, 8, ((bits >> 8) & 1) === 1);
  for (let i = 9; i < 15; i++) set(14 - i, 8, ((bits >> i) & 1) === 1);
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, ((bits >> i) & 1) === 1);
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, ((bits >> i) & 1) === 1);
}

function formatBits(mask: number): number {
  const data = (0b00 << 3) | mask; // ECC M = 00
  let bits = data << 10;
  const gen = 0b10100110111;
  for (let i = 14; i >= 10; i--) {
    if (((bits >> i) & 1) === 1) bits ^= gen << (i - 10);
  }
  return ((data << 10) | bits) ^ 0b101010000010010;
}
