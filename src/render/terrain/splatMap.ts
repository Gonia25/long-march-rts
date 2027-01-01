/**
 * Builds splat / height maps from the sim tile layout plus building wear.
 * Visual only: reads tiles, never mutates sim tables.
 */

import { stampWear } from "./trails";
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

const FOREST_EDGE = 1;
const WET_EDGE = 2;
const NEAR_WATER = 4;

/** The warped water field reaches at most two tiles from the sample.
 * Compute the neighbourhood once per tile for all sixteen subsamples. */
function tileContext(map: TerrainMapView): Uint8Array {
  const result = new Uint8Array(map.width * map.height);
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      let flags = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const t = tileAt(map, x + dx, y + dy);
          if (t === TerrainId.Water || t === TerrainId.Ford) flags |= NEAR_WATER;
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== 1) continue;
          if (t === TerrainId.Forest) flags |= FOREST_EDGE;
          if (t === TerrainId.Water || t === TerrainId.Riverbank) flags |= WET_EDGE;
        }
      }
      result[y * map.width + x] = flags;
    }
  }
  return result;
}

function waterMask(terrain: number): number {
  if (terrain === TerrainId.Water) return 1;
  if (terrain === TerrainId.Ford) return 0.42;
  return 0;
}

export function sampleWaterField(map: TerrainMapView, fx: number, fy: number): number {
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

function organicWater(map: TerrainMapView, splatX: number, splatY: number, flags: number): number {
  const fx = (splatX + 0.5) / SPLAT_SCALE;
  const fy = (splatY + 0.5) / SPLAT_SCALE;
  const n = fbm(fx * 1.4, fy * 1.4, 11, 3);
  if (!(flags & NEAR_WATER)) return clamp01((n - .5) * .16);
  const warpX = (fbm(fx * 0.42, fy * 0.42, 71, 4) - 0.5) * 2.35;
  const warpY = (fbm(fx * 0.42 + 18, fy * 0.42, 93, 4) - 0.5) * 2.35;
  const field = sampleWaterField(map, fx + warpX - 0.5, fy + warpY - 0.5);
  return clamp01(field * 1.08 + (n - 0.5) * 0.16);
}

function normalize4(a: number, b: number, c: number, d: number): [number, number, number, number] {
  const sum = a + b + c + d;
  if (sum <= 1e-5) return [1, 0, 0, 0];
  return [a / sum, b / sum, c / sum, d / sum];
}

export function buildSplatMaps(map: TerrainMapView, buildings: readonly BuildingStamp[] = []): SplatMaps {
  const width = Math.max(1, map.width * SPLAT_SCALE);
  const height = Math.max(1, map.height * SPLAT_SCALE);
  const context = tileContext(map);
  const splat0 = new Uint8Array(width * height * 4);
  const splat1 = new Uint8Array(width * height * 4);
  const heightMap = new Uint8Array(width * height);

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
      const flags = context[ty * map.width + tx] ?? 0;
      const waterField = organicWater(map, x, y, flags);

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
        if (flags & FOREST_EDGE) lush += 0.2;
        if (flags & WET_EDGE) {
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

      if (occupied !== 0) {
        dirt = Math.max(dirt, .20);
        grass *= .72;
        lush *= .68;
        ao = Math.min(ao, .84);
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
  blurSplat(splat1, width, height);
  const masks = { width, height, splat0, splat1, heightMap };
  if (buildings.length) new VillageWear(map).stamp(masks, buildings);
  return masks;
}

/**
 * The river, soil and elevation are independent of new buildings. Stamp the
 * footpaths on top of that immutable base, touching only crossed texels. The
 * brush scratch survives between placements and is cleared as it is read.
 */
export class VillageWear {
  private readonly path: Float32Array;
  private readonly soil: Float32Array;
  private readonly touched: number[] = [];
  private cachedIndices:Uint32Array|undefined;
  private readonly stampedInputs:number[]=[];
  private waterMask=new Uint8Array(0);
  constructor(private readonly view: TerrainMapView) {
    this.path = new Float32Array(view.width * view.height * SPLAT_SCALE ** 2);
    this.soil = new Float32Array(this.path.length);
  }

  /** Wear geometry only uses building locations/footprints/door orientation
   * and the water boundary. Preserve copied inputs and a bounded compact
   * index list, so repainting unrelated deposits or non-water terrain can
   * reuse the exact Float32 brush output on the fresh texture. */
  private hasSameInputs(buildings: readonly BuildingStamp[]):boolean{
    if(this.stampedInputs.length!==buildings.length*6)return false;
    let i=0;
    for(const b of buildings){
      if(this.stampedInputs[i]!==b.tileX||this.stampedInputs[i+1]!==b.tileY||
        this.stampedInputs[i+2]!==b.footprintW||this.stampedInputs[i+3]!==b.footprintH||
        this.stampedInputs[i+4]!==(b.yaw??0)||this.stampedInputs[i+5]!==Number(!!b.centralHearth))return false;
      i+=6;
    }
    return true;
  }

  private sameWater():boolean{
    if(this.waterMask.length!==this.view.tiles.length)return false;
    for(let j=0;j<this.waterMask.length;j++)if(this.waterMask[j]!==Number(this.view.tiles[j]===TerrainId.Water))return false;
    return true;
  }
  private captureInputs(buildings:readonly BuildingStamp[]):void{
    this.stampedInputs.length=0;
    for(const b of buildings)this.stampedInputs.push(b.tileX,b.tileY,b.footprintW,b.footprintH,b.yaw??0,Number(!!b.centralHearth));
  }
  private captureWater():void{
    if(this.waterMask.length!==this.view.tiles.length)this.waterMask=new Uint8Array(this.view.tiles.length);
    for(let j=0;j<this.waterMask.length;j++)this.waterMask[j]=Number(this.view.tiles[j]===TerrainId.Water);
  }

  stamp(maps:SplatMaps, buildings: readonly BuildingStamp[], light = false): void {
    const sameLayout=buildings.length>=256&&this.hasSameInputs(buildings);
    const cached=this.cachedIndices;
    if(cached&&sameLayout&&this.sameWater()){
      this.paintCached(maps,cached,light);
      return;
    }
    if(cached)for(const i of cached)this.path[i]=this.soil[i]=0;
    this.cachedIndices=undefined;
    // Only retain brush planes after the same geometry has actually repeated.
    // The usual changing-layout and small-village path stays the original
    // monomorphic scratch-and-clear routine.
    if(sameLayout&&buildings.every(b=>Number.isFinite(b.tileX)&&Number.isFinite(b.tileY)&&
      Number.isFinite(b.footprintW)&&b.footprintW>0&&Number.isFinite(b.footprintH)&&b.footprintH>0&&Number.isFinite(b.yaw??0))){
      stampWear(this.path,this.soil,this.view,SPLAT_SCALE,buildings,this.touched);
      // The path/soil planes already exist; cap additional indices at 4 MiB.
      if(this.touched.length<=1048576){
        const retained=this.cachedIndices=Uint32Array.from(this.touched);
        this.captureWater();
        this.paintCached(maps,retained,light);
        this.touched.length=0;
      }else this.paintAndClear(maps,light);
      return;
    }
    if(buildings.length>=256)this.captureInputs(buildings);
    else {
      this.stampedInputs.length=0;
      if(this.waterMask.length)this.waterMask=new Uint8Array(0);
    }
    this.stampFresh(maps,buildings,light);
  }

  private paintCached({splat0,splat1}:SplatMaps,cached:Uint32Array,light:boolean):void{
    for(let k=0;k<cached.length;k++){
      const i=cached[k]!,o=4*i;
      if(light){
        splat1[o+1]=Math.min(255,Math.max(splat1[o+1]!,this.path[i]!*255,this.soil[i]!*331));
      }else{
        const dry=clamp01(1-(splat1[o+2]!+splat1[o+1]!*.37)/255);
        const wear=dry*this.path[i]!,clear=1-.77*wear;
        splat0[o]=Math.round(splat0[o]!*clear);
        splat0[o+1]=Math.round(splat0[o+1]!*clear);
        splat0[o+2]=Math.max(splat0[o+2]!,Math.round(this.soil[i]!*dry*143));
        splat0[o+3]=Math.max(splat0[o+3]!,Math.round(wear*154));
      }
    }
  }

  private stampFresh(maps:SplatMaps,buildings:readonly BuildingStamp[],light:boolean):void{
    stampWear(this.path,this.soil,this.view,SPLAT_SCALE,buildings,this.touched);
    this.paintAndClear(maps,light);
  }

  private paintAndClear({splat0,splat1}:SplatMaps,light:boolean):void{
    for (const i of this.touched) {
      const o = 4 * i;
      if (light) {
        // The low preset folds the lane into the green channel of its
        // single RGBA texture. Preserve the bank colour underneath.
        splat1[o+1] = Math.min(255, Math.max(splat1[o+1]!, this.path[i]! * 255, this.soil[i]! * 331));
        this.path[i] = this.soil[i] = 0;
        continue;
      }
      const dry = clamp01(1 - (splat1[o + 2]! + splat1[o + 1]! * .37) / 255);
      const wear = dry * this.path[i]!;
      const clear = 1 - .77 * wear;
      splat0[o] = Math.round(splat0[o]! * clear);
      splat0[o + 1] = Math.round(splat0[o + 1]! * clear);
      splat0[o + 2] = Math.max(splat0[o + 2]!, Math.round(this.soil[i]! * dry * 143));
      splat0[o + 3] = Math.max(splat0[o + 3]!, Math.round(wear * 154));
      this.path[i] = this.soil[i] = 0;
    }
    this.touched.length = 0;
  }

}

function blurSplat(data: Uint8Array, width: number, height: number): void {
  // Three rolling rows of unrounded horizontal sums. One rounding step
  // preserves the original 3x3 box filter without a whole-map copy.
  const stride = width * 4;
  const rows = new Uint16Array(stride * 3);
  for (let y = 0; y < height; y++) {
    const src = y * stride, slot = (y % 3) * stride;
    for (let i = 4; i < stride - 4; i++) {
      rows[slot + i] = data[src + i - 4]! + data[src + i]! + data[src + i + 4]!;
    }
    if (y < 2) continue;
    for (let i = 4; i < stride - 4; i++) {
      data[src - stride + i] = Math.round((rows[i]! + rows[stride + i]! + rows[stride * 2 + i]!) / 9);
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
