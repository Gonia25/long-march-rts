/**
 * Procedural UI material textures. Canvas noise, grain, bevels — no bitmap files.
 * Cached per era so iPad does not regenerate on every theme tick.
 */

import type { ThemeEraId } from "./types";

export interface EraMaterialMaps {
  panel: string;
  panelAlt: string;
  button: string;
  grain: string;
  metal: string;
}

const cache = new Map<ThemeEraId, EraMaterialMaps>();

function hash(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function valueNoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = hash(x0, y0, seed);
  const n10 = hash(x0 + 1, y0, seed);
  const n01 = hash(x0, y0 + 1, seed);
  const n11 = hash(x0 + 1, y0 + 1, seed);
  return lerp(lerp(n00, n10, sx), lerp(n01, n11, sx), sy);
}

function fbm(x: number, y: number, seed: number, octaves = 5): number {
  let amp = 0.5;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq, y * freq, seed + i * 19) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

function canvas(size: number): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (ctx === null) throw new Error("2d context unavailable");
  return { c, ctx };
}

function put(ctx: CanvasRenderingContext2D, size: number, paint: (x: number, y: number) => [number, number, number, number]): void {
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = paint(x, y);
      const i = (y * size + x) * 4;
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
      d[i + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function wood(size: number, base: [number, number, number], dark: [number, number, number], seed: number): string {
  const { c, ctx } = canvas(size);
  put(ctx, size, (x, y) => {
    const warp = fbm(x * 0.018, y * 0.01, seed) * 18;
    const grain = Math.sin((x + warp) * 0.22 + fbm(x * 0.04, y * 0.03, seed + 3) * 6);
    const ring = Math.sin((x * 0.04 + fbm(x * 0.01, y * 0.008, seed + 7) * 4) * 3.2);
    const knot = fbm(x * 0.05, y * 0.05, seed + 11);
    const t = 0.45 + grain * 0.22 + ring * 0.12 + (knot > 0.72 ? -0.18 : 0);
    const pore = hash(x, y, seed) * 18 - 9;
    return [
      clampByte(lerp(dark[0], base[0], t) + pore),
      clampByte(lerp(dark[1], base[1], t) + pore * 0.7),
      clampByte(lerp(dark[2], base[2], t) + pore * 0.4),
      255,
    ];
  });
  return c.toDataURL("image/png");
}

function stone(size: number, base: [number, number, number], mortar: [number, number, number], seed: number): string {
  const { c, ctx } = canvas(size);
  put(ctx, size, (x, y) => {
    const cell = 28;
    const ox = Math.floor(y / cell) % 2 === 0 ? 0 : cell * 0.5;
    const lx = (x + ox) % cell;
    const ly = y % cell;
    const edge = lx < 1.6 || ly < 1.6 || lx > cell - 1.8 || ly > cell - 1.8;
    const n = fbm(x * 0.07, y * 0.07, seed);
    const pit = hash(x, y, seed + 4);
    if (edge) {
      return [mortar[0], mortar[1], mortar[2], 255];
    }
    const shade = 0.72 + n * 0.38 - (pit > 0.93 ? 0.2 : 0);
    return [clampByte(base[0] * shade), clampByte(base[1] * shade), clampByte(base[2] * shade), 255];
  });
  return c.toDataURL("image/png");
}

function parchment(size: number, seed: number): string {
  const { c, ctx } = canvas(size);
  put(ctx, size, (x, y) => {
    const n = fbm(x * 0.03, y * 0.03, seed);
    const fiber = Math.sin(y * 0.7 + fbm(x * 0.08, y * 0.02, seed + 2) * 4) * 8;
    const stain = fbm(x * 0.012, y * 0.012, seed + 9);
    const r = 214 + n * 22 + fiber - (stain > 0.62 ? 28 : 0);
    const g = 190 + n * 16 + fiber * 0.7 - (stain > 0.62 ? 22 : 0);
    const b = 142 + n * 10 - (stain > 0.62 ? 18 : 0);
    return [clampByte(r), clampByte(g), clampByte(b), 255];
  });
  return c.toDataURL("image/png");
}

function walnutIron(size: number, seed: number): string {
  const { c, ctx } = canvas(size);
  put(ctx, size, (x, y) => {
    const warp = fbm(x * 0.02, y * 0.012, seed) * 14;
    const grain = Math.sin((x + warp) * 0.18);
    const band = y % 42 < 3 || y % 42 > 39;
    if (band) {
      const metal = 78 + hash(x, y, seed) * 30;
      return [clampByte(metal), clampByte(metal + 4), clampByte(metal + 8), 255];
    }
    const t = 0.42 + grain * 0.2;
    return [clampByte(lerp(42, 92, t)), clampByte(lerp(28, 62, t)), clampByte(lerp(16, 34, t)), 255];
  });
  return c.toDataURL("image/png");
}

function brushedSteel(size: number, seed: number, warm: boolean): string {
  const { c, ctx } = canvas(size);
  put(ctx, size, (x, y) => {
    const brush = Math.sin(y * 1.7 + hash(x, 0, seed) * 0.8) * 10 + fbm(x * 0.2, y * 0.02, seed) * 18;
    const rivetX = x % 36;
    const rivetY = y % 36;
    const rivet = (rivetX - 6) ** 2 + (rivetY - 6) ** 2 < 10;
    if (rivet) {
      const d = Math.sqrt((rivetX - 6) ** 2 + (rivetY - 6) ** 2);
      const hi = d < 2 ? 210 : 120;
      return [hi, hi + 2, hi + 4, 255];
    }
    const base = warm ? 92 : 78;
    const v = base + brush;
    return [
      clampByte(v + (warm ? 18 : 0)),
      clampByte(v + (warm ? 8 : 2)),
      clampByte(v + (warm ? -4 : 8)),
      255,
    ];
  });
  return c.toDataURL("image/png");
}

function glassHud(size: number, seed: number, hue: "cyan" | "violet"): string {
  const { c, ctx } = canvas(size);
  put(ctx, size, (x, y) => {
    const n = fbm(x * 0.04, y * 0.04, seed);
    const scan = y % 4 === 0 ? 18 : 0;
    const grid = x % 24 === 0 || y % 24 === 0 ? 10 : 0;
    if (hue === "cyan") {
      return [clampByte(10 + n * 18 + grid), clampByte(28 + n * 30 + scan), clampByte(36 + n * 34 + scan), 230];
    }
    return [clampByte(16 + n * 22 + grid), clampByte(14 + n * 16), clampByte(40 + n * 40 + scan), 230];
  });
  return c.toDataURL("image/png");
}

function grainOverlay(size: number, seed: number, alpha: number): string {
  const { c, ctx } = canvas(size);
  put(ctx, size, (x, y) => {
    const n = hash(x, y, seed);
    const v = n > 0.5 ? 255 : 0;
    return [v, v, v, Math.round(alpha * 255 * Math.abs(n - 0.5) * 2)];
  });
  return c.toDataURL("image/png");
}

function metalPlate(size: number, tint: [number, number, number], seed: number): string {
  const { c, ctx } = canvas(size);
  put(ctx, size, (x, y) => {
    const n = fbm(x * 0.08, y * 0.08, seed);
    const edge = x < 3 || y < 3 || x > size - 4 || y > size - 4;
    const shine = Math.max(0, 1 - Math.abs(x / size - 0.32) * 3) * 40;
    const k = edge ? 0.55 : 0.75 + n * 0.35;
    return [clampByte(tint[0] * k + shine), clampByte(tint[1] * k + shine), clampByte(tint[2] * k + shine * 0.6), 255];
  });
  return c.toDataURL("image/png");
}

export function materialMapsFor(era: ThemeEraId): EraMaterialMaps {
  const hit = cache.get(era);
  if (hit !== undefined) return hit;
  const size = 192;
  let maps: EraMaterialMaps;
  if (era === "ancient") {
    maps = {
      panel: wood(size, [118, 78, 42], [52, 32, 16], 3),
      panelAlt: wood(size, [86, 54, 28], [36, 22, 12], 5),
      button: wood(size, [132, 88, 46], [58, 34, 16], 8),
      grain: grainOverlay(96, 2, 0.18),
      metal: metalPlate(64, [196, 164, 106], 1),
    };
  } else if (era === "medieval") {
    maps = {
      panel: stone(size, [92, 88, 96], [48, 44, 50], 4),
      panelAlt: parchment(size, 6),
      button: stone(size, [78, 74, 84], [40, 36, 42], 9),
      grain: grainOverlay(96, 4, 0.14),
      metal: metalPlate(64, [212, 175, 55], 2),
    };
  } else if (era === "gunpowder") {
    maps = {
      panel: walnutIron(size, 7),
      panelAlt: parchment(size, 12),
      button: walnutIron(size, 11),
      grain: grainOverlay(96, 6, 0.16),
      metal: metalPlate(64, [201, 162, 39], 3),
    };
  } else if (era === "industrial") {
    maps = {
      panel: brushedSteel(size, 13, true),
      panelAlt: brushedSteel(size, 15, false),
      button: brushedSteel(size, 17, true),
      grain: grainOverlay(96, 8, 0.12),
      metal: metalPlate(64, [196, 122, 58], 4),
    };
  } else if (era === "modern") {
    maps = {
      panel: glassHud(size, 19, "cyan"),
      panelAlt: brushedSteel(size, 21, false),
      button: glassHud(size, 23, "cyan"),
      grain: grainOverlay(96, 10, 0.08),
      metal: metalPlate(64, [74, 208, 200], 5),
    };
  } else {
    maps = {
      panel: glassHud(size, 25, "violet"),
      panelAlt: glassHud(size, 27, "violet"),
      button: glassHud(size, 29, "violet"),
      grain: grainOverlay(96, 12, 0.1),
      metal: metalPlate(64, [122, 92, 255], 6),
    };
  }
  cache.set(era, maps);
  return maps;
}

export function applyMaterialTextures(root: HTMLElement, era: ThemeEraId): void {
  const maps = materialMapsFor(era);
  root.style.setProperty("--lm-tex-panel", `url("${maps.panel}")`);
  root.style.setProperty("--lm-tex-panel-alt", `url("${maps.panelAlt}")`);
  root.style.setProperty("--lm-tex-button", `url("${maps.button}")`);
  root.style.setProperty("--lm-tex-grain", `url("${maps.grain}")`);
  root.style.setProperty("--lm-tex-metal", `url("${maps.metal}")`);
}
