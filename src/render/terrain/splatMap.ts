/**
 * Builds splat / height maps from the sim tile layout plus building wear.
 * Visual only: reads tiles, never mutates sim tables.
 */

import { clamp01, fbm, lerp } from "./noise";
import { TerrainId, type BuildingStamp, type SplatMaps, type TerrainMapView } from "./types";

const SPLAT_SCALE = 4;

function tileAt(map: TerrainMapView, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return TerrainId.Water;
  return map.tiles[y * map.width + x] ?? TerrainId.Water;
}

function elevAt(map: TerrainMapView, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return 0;
  return map.elevation[y * map.width + x] ?? 0;
}

function occupiedAt(map: TerrainMapView, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= map.width || y >= map.height) return 0;
  return map.occupied[y * map.width + x] ?? 0;
}

function neighborHas(map: TerrainMapView, x: number, y: number, terrain: number): boolean {
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      if (tileAt(map, x + dx, y + dy) === terrain) return true;
    }
  }
  return false;
}

function waterMask(terrain: number): number {
  if (terrain === TerrainId.Water) return 1;
  if (terrain === TerrainId.Ford) return 0.42;
  return 0;
}

function sampleWaterField(map: TerrainMapView, fx: number, fy: number): number {
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const a = waterMask(tileAt(map, x0, y0));
  const b = waterMask(tileAt(map, x0 + 1, y0));
  const c = waterMask(tileAt(map, x0, y0 + 1));
  const d = waterMask(tileAt(map, x0 + 1, y0 + 1));
  return lerp(lerp(a, b, tx), lerp(c, d, tx), ty);
}

function organicWater(map: TerrainMapView, splatX: number, splatY: number): number {
  const fx = (splatX + 0.5) / SPLAT_SCALE;
  const fy = (splatY + 0.5) / SPLAT_SCALE;
  const warpX = (fbm(fx * 0.42, fy * 0.42, 71, 4) - 0.5) * 2.35;
  const warpY = (fbm(fx * 0.42 + 18, fy * 0.42, 93, 4) - 0.5) * 2.35;
  const field = sampleWaterField(map, fx + warpX - 0.5, fy + warpY - 0.5);
  const n = fbm(fx * 1.4, fy * 1.4, 11, 3);
  return clamp01(field * 1.08 + (n - 0.5) * 0.16);
}

function stampWear(
  path: Float32Array,
  dirt: Float32Array,
  width: number,
  height: number,
  stamps: readonly BuildingStamp[],
): void {
  for (const stamp of stamps) {
    const cx = (stamp.tileX + stamp.footprintW * 0.5) * SPLAT_SCALE;
    const cz = (stamp.tileY + stamp.footprintH * 0.5) * SPLAT_SCALE;
    const radius = Math.max(stamp.footprintW, stamp.footprintH) * SPLAT_SCALE * 0.72 + 3.2;
    const inner = Math.max(stamp.footprintW, stamp.footprintH) * SPLAT_SCALE * 0.42;
    const minX = Math.max(0, Math.floor(cx - radius - 1));
    const maxX = Math.min(width - 1, Math.ceil(cx + radius + 1));
    const minY = Math.max(0, Math.floor(cz - radius - 1));
    const maxY = Math.min(height - 1, Math.ceil(cz + radius + 1));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cz;
        const dist = Math.hypot(dx, dy);
        if (dist > radius) continue;
        const idx = y * width + x;
        const wear = dist <= inner ? 1 : 1 - (dist - inner) / Math.max(0.001, radius - inner);
        const n = fbm(x * 0.18, y * 0.18, 41, 3);
        path[idx] = Math.max(path[idx] ?? 0, wear * (0.62 + n * 0.1));
        dirt[idx] = Math.max(dirt[idx] ?? 0, wear * 0.28);
      }
    }
  }

  for (let i = 0; i < stamps.length; i++) {
    const a = stamps[i];
    if (a === undefined) continue;
    let best: BuildingStamp | undefined;
    let bestDist = 18;
    const ax = a.tileX + a.footprintW * 0.5;
    const ay = a.tileY + a.footprintH * 0.5;
    for (let j = 0; j < stamps.length; j++) {
      if (i === j) continue;
      const b = stamps[j];
      if (b === undefined) continue;
      const bx = b.tileX + b.footprintW * 0.5;
      const by = b.tileY + b.footprintH * 0.5;
      const dist = Math.hypot(ax - bx, ay - by);
      // Each small hut has a meandering footpath towards the central hearth.
      const distanceWeight = a.footprintW <= 2 && b.footprintW >= 4 ? .33 : 1;
      if (dist * distanceWeight < bestDist && dist < 14) {
        bestDist = dist * distanceWeight;
        best = b;
      }
    }
    if (best === undefined) continue;
    const x0 = ax * SPLAT_SCALE;
    const y0 = ay * SPLAT_SCALE;
    const x1 = (best.tileX + best.footprintW * 0.5) * SPLAT_SCALE;
    const y1 = (best.tileY + best.footprintH * 0.5) * SPLAT_SCALE;
    const steps = Math.max(2, Math.ceil(Math.hypot(x1-x0,y1-y0)*1.5));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = lerp(x0, x1, t);
      const py = lerp(y0, y1, t);
      const wobble = (fbm(px * 0.2, py * 0.2, 7, 2) - 0.5) * 3.8;
      const cx = px + wobble;
      const cy = py - wobble * 0.6;
      for (let oy = -3; oy <= 3; oy++) {
        for (let ox = -3; ox <= 3; ox++) {
          const x = Math.round(cx + ox);
          const y = Math.round(cy + oy);
          if (x < 0 || y < 0 || x >= width || y >= height) continue;
          const falloff = 1 - Math.hypot(ox, oy) / 3.4;
          if (falloff <= 0) continue;
          const idx = y * width + x;
          path[idx] = Math.max(path[idx] ?? 0, falloff * 0.78);
          dirt[idx] = Math.max(dirt[idx] ?? 0, falloff * 0.22);
        }
      }
    }
  }
}

function normalize4(a: number, b: number, c: number, d: number): [number, number, number, number] {
  const sum = a + b + c + d;
  if (sum <= 1e-5) return [1, 0, 0, 0];
  return [a / sum, b / sum, c / sum, d / sum];
}

export function buildSplatMaps(map: TerrainMapView, buildings: readonly BuildingStamp[] = []): SplatMaps {
  const width = Math.max(1, map.width * SPLAT_SCALE);
  const height = Math.max(1, map.height * SPLAT_SCALE);
  const splat0 = new Uint8Array(width * height * 4);
  const splat1 = new Uint8Array(width * height * 4);
  const heightMap = new Uint8Array(width * height);
  const pathWear = new Float32Array(width * height);
  const dirtWear = new Float32Array(width * height);
  stampWear(pathWear, dirtWear, width, height, buildings);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tx = Math.min(map.width - 1, Math.floor(x / SPLAT_SCALE));
      const ty = Math.min(map.height - 1, Math.floor(y / SPLAT_SCALE));
      const terrain = tileAt(map, tx, ty);
      const elev = elevAt(map, tx, ty);
      const occupied = occupiedAt(map, tx, ty);
      const n = fbm(x * 0.07, y * 0.07, 11, 4);
      const n2 = fbm(x * 0.13 + 20, y * 0.13, 29, 3);
      const idx = y * width + x;
      const wearPath = pathWear[idx] ?? 0;
      const wearDirt = dirtWear[idx] ?? 0;
      const waterField = organicWater(map, x, y);

      let grass = 0;
      let lush = 0;
      let dirt = 0;
      let path = 0;
      let rock = 0;
      let mud = 0;
      let water = 0;
      let ao = 0.92;

      if (waterField > 0.18 || terrain === TerrainId.Water || terrain === TerrainId.Ford) {
        water = terrain === TerrainId.Water ? Math.max(waterField, 0.58) : waterField;
        mud = clamp01(0.55 - waterField * 0.4 + n * 0.12);
        if (terrain === TerrainId.Ford) {
          path = 0.42;
          dirt = 0.22;
          water *= 0.55;
        }
        ao = 0.7 + water * 0.08;
      } else if (terrain === TerrainId.Riverbank || waterField > 0.04) {
        mud = 0.58 + n * 0.22 + waterField * 0.3;
        dirt = 0.16;
        lush = 0.14;
        grass = 0.1;
        ao = 0.78;
      } else if (terrain === TerrainId.Forest) {
        lush = 0.62 + n * 0.22;
        grass = 0.14;
        dirt = 0.18 + n2 * 0.12;
        ao = 0.86 + n * 0.08;
      } else {
        grass = 0.62 + n * 0.22;
        lush = 0.28 + n2 * 0.18;
        dirt = 0.04 + (n > 0.72 ? 0.08 : 0);
        if (neighborHas(map, tx, ty, TerrainId.Forest)) lush += 0.2;
        if (neighborHas(map, tx, ty, TerrainId.Riverbank) || neighborHas(map, tx, ty, TerrainId.Water)) {
          mud += 0.28;
          lush += 0.08;
        }
      }

      if (elev >= 3 && terrain !== TerrainId.Water) {
        rock = 0.45 + n * 0.25;
        grass *= 0.45;
        lush *= 0.4;
      } else if (elev >= 2 && terrain === TerrainId.Grass && n2 > 0.7) {
        rock = 0.12;
      }

      if (occupied !== 0 || wearPath > 0.05) {
        path = Math.max(path, wearPath * 1.05);
        dirt = Math.max(dirt, wearDirt * 0.85 + (occupied !== 0 ? 0.2 : 0));
        grass *= 1 - Math.max(wearPath * 0.7, occupied !== 0 ? 0.28 : 0);
        lush *= 1 - Math.max(wearPath * 0.7, occupied !== 0 ? 0.32 : 0);
        ao = Math.min(ao, 0.84 - wearPath * 0.08);
      }

      if (water < 0.92) {
        const [g, l, d, p] = normalize4(grass, lush, dirt, path);
        grass = g;
        lush = l;
        dirt = d;
        path = p;
        const cover = clamp01(rock + mud + water);
        const remain = 1 - cover;
        grass *= remain;
        lush *= remain;
        dirt *= remain;
        path *= remain;
      }

      const o = idx * 4;
      splat0[o] = Math.round(clamp01(grass) * 255);
      splat0[o + 1] = Math.round(clamp01(lush) * 255);
      splat0[o + 2] = Math.round(clamp01(dirt) * 255);
      splat0[o + 3] = Math.round(clamp01(path) * 255);
      splat1[o] = Math.round(clamp01(rock) * 255);
      splat1[o + 1] = Math.round(clamp01(mud) * 255);
      splat1[o + 2] = Math.round(clamp01(water) * 255);
      splat1[o + 3] = Math.round(clamp01(ao) * 255);

      let h = 0.42 + elev * 0.08 + (n - 0.5) * 0.05;
      if (water > 0.55) h = 0.16 + (1 - water) * 0.08;
      else if (terrain === TerrainId.Ford) h = 0.28;
      else if (terrain === TerrainId.Riverbank || water > 0.12) h = 0.32 + n * 0.03;
      heightMap[idx] = Math.round(clamp01(h) * 255);
    }
  }

  blurSplat(splat0, width, height);
  blurSplat(splat1, width, height);
  blurSplat(splat0, width, height);
  blurSplat(splat1, width, height);
  blurSplat(splat0, width, height);
  blurSplat(splat1, width, height);
  blurSplat(splat0, width, height);
  blurSplat(splat0, width, height);
  return { width, height, splat0, splat1, heightMap };
}

function blurSplat(data: Uint8Array, width: number, height: number): void {
  const copy = data.slice();
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      for (let c = 0; c < 4; c++) {
        let sum = 0;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            sum += copy[((y + oy) * width + (x + ox)) * 4 + c] ?? 0;
          }
        }
        data[(y * width + x) * 4 + c] = Math.round(sum / 9);
      }
    }
  }
}

export function splatIndex(maps: SplatMaps, x: number, y: number): number {
  return (y * maps.width + x) * 4;
}

export function sampleSplatChannel(maps: SplatMaps, tileX: number, tileY: number, channel: 0 | 1 | 2 | 3, layer: 0 | 1): number {
  const x = Math.max(0, Math.min(maps.width - 1, Math.floor(tileX * SPLAT_SCALE)));
  const y = Math.max(0, Math.min(maps.height - 1, Math.floor(tileY * SPLAT_SCALE)));
  const data = layer === 0 ? maps.splat0 : maps.splat1;
  return (data[splatIndex(maps, x, y) + channel] ?? 0) / 255;
}

export { SPLAT_SCALE };
