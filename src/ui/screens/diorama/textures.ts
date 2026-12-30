/**
 * Runtime canvas textures for the menu diorama. Original procedural work.
 */

import * as THREE from "three";

const cache = new Map<string, THREE.CanvasTexture>();

function canvas(size: number): { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (ctx === null) throw new Error("2d context unavailable");
  return { c, ctx };
}

function hash(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function wrap(tex: THREE.CanvasTexture, repeat = 1): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function cached(key: string, make: () => THREE.CanvasTexture): THREE.CanvasTexture {
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const tex = make();
  cache.set(key, tex);
  return tex;
}

function fbmHash(x: number, y: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < 4; i++) {
    sum += hash(x * freq, y * freq, seed + i * 13) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.05;
  }
  return sum / norm;
}

export function grassTexture(tint: number, seed: number): THREE.CanvasTexture {
  return cached(`grass-${tint}-${seed}`, () => {
    const size = 512;
    const { c, ctx } = canvas(size);
    const img = ctx.createImageData(size, size);
    const r0 = (tint >> 16) & 255;
    const g0 = (tint >> 8) & 255;
    const b0 = tint & 255;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const meadow = fbmHash(x * 0.012, y * 0.012, seed);
        const clump = fbmHash(x * 0.038, y * 0.038, seed + 5);
        const blade = fbmHash(x * 0.16, y * 0.22, seed + 3);
        const wear = fbmHash(x * 0.01, y * 0.01, seed + 9);
        const dirt = wear > 0.62 ? (wear - 0.62) * 1.6 : 0;
        const shade = 0.62 + meadow * 0.24 + clump * 0.16 + (blade - 0.5) * 0.12 - dirt * 0.24;
        const warm = meadow > 0.58 ? 10 : 0;
        const i = (y * size + x) * 4;
        img.data[i] = Math.max(0, Math.min(255, r0 * shade + dirt * 48 + warm));
        img.data[i + 1] = Math.max(0, Math.min(255, g0 * shade + clump * 12 - dirt * 10));
        img.data[i + 2] = Math.max(0, Math.min(255, b0 * shade + dirt * 6));
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return wrap(new THREE.CanvasTexture(c), 5);
  });
}

export function rockTexture(seed = 6): THREE.CanvasTexture {
  return cached(`rock-${seed}`, () => {
    const size = 256;
    const { c, ctx } = canvas(size);
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const n = fbmHash(x * 0.022, y * 0.022, seed);
        const grain = fbmHash(x * 0.07, y * 0.07, seed + 2);
        const crack = hash(Math.floor(x / 9), Math.floor(y / 13), seed + 4);
        const strata = Math.sin(y * 0.09 + n * 6.2) * 18;
        const shade = 78 + n * 46 + grain * 18 + strata - (crack > 0.88 ? 22 : 0);
        const i = (y * size + x) * 4;
        img.data[i] = shade + 8;
        img.data[i + 1] = shade + 4;
        img.data[i + 2] = shade;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return wrap(new THREE.CanvasTexture(c), 8);
  });
}

export function stoneTexture(seed = 4): THREE.CanvasTexture {
  return cached(`stone-${seed}`, () => {
    const size = 128;
    const { c, ctx } = canvas(size);
    const img = ctx.createImageData(size, size);
    const cell = 16;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const ox = Math.floor(y / cell) % 2 === 0 ? 0 : cell * 0.5;
        const lx = (x + ox) % cell;
        const ly = y % cell;
        const edge = lx < 1.1 || ly < 1.1 || lx > cell - 1.2 || ly > cell - 1.2;
        const n = hash(x * 0.25, y * 0.25, seed);
        const pit = hash(x, y, seed + 2);
        const i = (y * size + x) * 4;
        if (edge) {
          img.data[i] = 92;
          img.data[i + 1] = 86;
          img.data[i + 2] = 78;
        } else {
          const shade = 148 + n * 28 - (pit > 0.95 ? 16 : 0);
          img.data[i] = shade;
          img.data[i + 1] = shade - 3;
          img.data[i + 2] = shade - 8;
        }
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return wrap(new THREE.CanvasTexture(c), 3);
  });
}

export function brickTexture(seed = 8): THREE.CanvasTexture {
  return cached(`brick-${seed}`, () => {
    const size = 256;
    const { c, ctx } = canvas(size);
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const row = Math.floor(y / 16);
        const ox = row % 2 === 0 ? 0 : 16;
        const lx = (x + ox) % 32;
        const ly = y % 16;
        const mortar = lx < 1.5 || ly < 1.5;
        const n = hash(x, y, seed);
        const i = (y * size + x) * 4;
        if (mortar) {
          img.data[i] = 72;
          img.data[i + 1] = 64;
          img.data[i + 2] = 56;
        } else {
          img.data[i] = 118 + n * 28;
          img.data[i + 1] = 62 + n * 16;
          img.data[i + 2] = 42 + n * 10;
        }
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return wrap(new THREE.CanvasTexture(c), 2);
  });
}

export function thatchTexture(seed = 2): THREE.CanvasTexture {
  return cached(`thatch-${seed}`, () => {
    const size = 128;
    const { c, ctx } = canvas(size);
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const straw = Math.sin(x * 0.7 + hash(0, y, seed) * 4) * 18;
        const n = hash(x, y, seed);
        const i = (y * size + x) * 4;
        img.data[i] = 118 + straw + n * 16;
        img.data[i + 1] = 78 + straw * 0.6 + n * 10;
        img.data[i + 2] = 32 + n * 8;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return wrap(new THREE.CanvasTexture(c), 2);
  });
}

export function woodTexture(seed = 3): THREE.CanvasTexture {
  return cached(`wood-${seed}`, () => {
    const size = 128;
    const { c, ctx } = canvas(size);
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const grain = Math.sin(x * 0.28 + hash(0, y, seed) * 3) * 16;
        const n = hash(x, y, seed);
        const i = (y * size + x) * 4;
        img.data[i] = 92 + grain + n * 10;
        img.data[i + 1] = 58 + grain * 0.6;
        img.data[i + 2] = 28;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return wrap(new THREE.CanvasTexture(c), 1);
  });
}

export function facadeTexture(kind: "glass" | "neon", seed: number): THREE.CanvasTexture {
  return cached(`facade-${kind}-${seed}`, () => {
    const size = 256;
    const { c, ctx } = canvas(size);
    ctx.fillStyle = kind === "glass" ? "#152430" : "#100e1a";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = kind === "glass" ? "#2a3c4c" : "#1c1830";
    for (let x = 0; x < size; x += 32) ctx.fillRect(x, 0, 3, size);
    for (let y = 0; y < size; y += 28) ctx.fillRect(0, y, size, 3);
    for (let y = 6; y < size - 8; y += 28) {
      for (let x = 6; x < size - 8; x += 32) {
        const lit = hash(x, y, seed) > 0.34;
        if (kind === "glass") ctx.fillStyle = lit ? "#b7ecf6" : "#1c3040";
        else ctx.fillStyle = lit ? (hash(x, y, seed + 2) > 0.5 ? "#8a6cff" : "#7af4ff") : "#161428";
        ctx.fillRect(x, y, 22, 16);
        ctx.fillStyle = "rgba(255,255,255,0.18)";
        ctx.fillRect(x, y, 22, 2);
      }
    }
    return wrap(new THREE.CanvasTexture(c), 1);
  });
}

export function smokeSprite(): THREE.CanvasTexture {
  return cached("smoke", () => {
    const { c, ctx } = canvas(64);
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, "rgba(255,255,255,0.9)");
    g.addColorStop(0.4, "rgba(255,255,255,0.35)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  });
}

export function bannerTexture(color: number): THREE.CanvasTexture {
  return cached(`banner-${color}`, () => {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 192;
    const ctx = c.getContext("2d");
    if (ctx === null) throw new Error("2d context unavailable");
    ctx.clearRect(0, 0, 128, 192);
    const r = (color >> 16) & 255;
    const g = (color >> 8) & 255;
    const b = color & 255;
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.beginPath();
    ctx.moveTo(8, 6);
    ctx.lineTo(120, 6);
    ctx.lineTo(120, 148);
    ctx.lineTo(64, 184);
    ctx.lineTo(8, 148);
    ctx.closePath();
    ctx.fill();
    for (let x = 10; x < 118; x += 7) {
      const shade = 18 + Math.sin(x * 0.35) * 16;
      ctx.fillStyle = `rgba(255,255,255,${0.04 + (x % 14 === 0 ? 0.08 : 0)})`;
      ctx.fillRect(x, 8, 3, 150);
      ctx.fillStyle = `rgba(0,0,0,${shade / 255})`;
      ctx.fillRect(x + 3, 8, 2, 150);
    }
    ctx.strokeStyle = "rgba(240, 215, 140, 0.9)";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = "rgba(240, 215, 140, 0.92)";
    ctx.beginPath();
    ctx.moveTo(64, 42);
    ctx.lineTo(86, 78);
    ctx.lineTo(64, 114);
    ctx.lineTo(42, 78);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = `rgba(${Math.max(0, r - 40)},${Math.max(0, g - 30)},${Math.max(0, b - 20)},0.9)`;
    ctx.beginPath();
    ctx.arc(64, 78, 10, 0, Math.PI * 2);
    ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  });
}

export function sailTexture(): THREE.CanvasTexture {
  return cached("sail", () => {
    const { c, ctx } = canvas(128);
    ctx.fillStyle = "#efe4cc";
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) {
      ctx.fillStyle = y % 16 === 0 ? "rgba(180,150,100,0.18)" : "rgba(255,255,255,0.12)";
      ctx.fillRect(0, y, 128, 3);
    }
    ctx.strokeStyle = "rgba(90, 60, 30, 0.35)";
    ctx.beginPath();
    ctx.moveTo(8, 8);
    ctx.lineTo(120, 120);
    ctx.stroke();
    return wrap(new THREE.CanvasTexture(c), 1);
  });
}

export function leafTexture(seed = 5): THREE.CanvasTexture {
  return cached(`leaf-${seed}`, () => {
    const size = 128;
    const { c, ctx } = canvas(size);
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const n = fbmHash(x * 0.08, y * 0.08, seed);
        const clump = fbmHash(x * 0.16, y * 0.16, seed + 2);
        const vein = Math.abs(Math.sin(x * 0.35 + y * 0.1));
        const shade = 0.58 + n * 0.3 + clump * 0.16 - vein * 0.06;
        const i = (y * size + x) * 4;
        img.data[i] = 28 + shade * 48;
        img.data[i + 1] = 64 + shade * 86;
        img.data[i + 2] = 22 + shade * 28;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return wrap(new THREE.CanvasTexture(c), 2);
  });
}

export function slateTexture(seed = 14): THREE.CanvasTexture {
  return cached(`slate-${seed}`, () => {
    const size = 128;
    const { c, ctx } = canvas(size);
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const row = Math.floor(y / 10);
        const ox = row % 2 === 0 ? 0 : 8;
        const lx = (x + ox) % 16;
        const ly = y % 10;
        const edge = lx < 1 || ly < 1;
        const n = hash(x, y, seed);
        const i = (y * size + x) * 4;
        if (edge) {
          img.data[i] = 48;
          img.data[i + 1] = 28;
          img.data[i + 2] = 28;
        } else {
          img.data[i] = 118 + n * 28;
          img.data[i + 1] = 52 + n * 14;
          img.data[i + 2] = 48 + n * 12;
        }
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return wrap(new THREE.CanvasTexture(c), 2);
  });
}

export function shaftSprite(): THREE.CanvasTexture {
  return cached("shaft", () => {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 256;
    const ctx = c.getContext("2d");
    if (ctx === null) throw new Error("2d context unavailable");
    const g = ctx.createLinearGradient(0, 0, 64, 0);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.35, "rgba(255,255,255,0.18)");
    g.addColorStop(0.5, "rgba(255,255,255,0.55)");
    g.addColorStop(0.65, "rgba(255,255,255,0.18)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 256);
    const fade = ctx.createLinearGradient(0, 0, 0, 256);
    fade.addColorStop(0, "rgba(0,0,0,0)");
    fade.addColorStop(0.18, "rgba(0,0,0,0.85)");
    fade.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalCompositeOperation = "destination-in";
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, 64, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  });
}

export function glowSprite(color: string): THREE.CanvasTexture {
  return cached(`glow-${color}`, () => {
    const { c, ctx } = canvas(64);
    ctx.clearRect(0, 0, 64, 64);
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
    g.addColorStop(0, color);
    g.addColorStop(0.22, color);
    g.addColorStop(0.55, color.replace(/[\d.]+\)$/, "0.35)"));
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(32, 32, 31, 0, Math.PI * 2);
    ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  });
}
