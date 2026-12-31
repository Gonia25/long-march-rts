/**
 * Age 1 building atlas layout. Tiles are 4x4 on a 1024 atlas.
 * UV origin matches Three.js (v grows upward); the PNG is top-row first,
 * so tile row 0 is the top of the image and v = 0.75..1.0.
 */

export const AGE1_ATLAS_URL = "assets/age1/buildings/atlas.png";
export const AGE1_ATLAS_SIZE = 1024;
export const AGE1_ATLAS_TILES = 4;

export const enum Age1AtlasTile {
  Thatch = 0,
  Hide = 1,
  Timber = 2,
  Stone = 3,
  Dirt = 4,
  Cloth = 5,
  Fire = 6,
  Rope = 7,
  Char = 8,
  Daub = 9,
  Grain = 10,
  Berry = 11,
  Logs = 12,
  StretchedHide = 13,
  Banner = 14,
  PlasterBand = 15,
}

export interface AtlasRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

const INSET = 0.012;

export function atlasRect(tile: Age1AtlasTile): AtlasRect {
  const col = tile % AGE1_ATLAS_TILES;
  const row = Math.floor(tile / AGE1_ATLAS_TILES);
  const u0 = col / AGE1_ATLAS_TILES + INSET;
  const u1 = (col + 1) / AGE1_ATLAS_TILES - INSET;
  const v1 = 1 - row / AGE1_ATLAS_TILES - INSET;
  const v0 = 1 - (row + 1) / AGE1_ATLAS_TILES + INSET;
  return { u0, v0, u1, v1 };
}

/** Pixel bounds in the existing natural materials sheet. Resolve them once
 * when a kit is built. The original UV set remains usable if it fails to load. */
const craftTiles: readonly (readonly [number, number, number, number])[] = [
  [0, 0, 1024, 512], [512, 768, 256, 256], [0, 512, 256, 512], [256, 512, 256, 256],
  [256, 512, 256, 256], [768, 512, 256, 256], [896, 896, 128, 128], [768, 768, 128, 128],
  [896, 896, 128, 128], [512, 512, 256, 256], [276, 4, 144, 420], [768, 512, 256, 256],
  [896, 768, 128, 128], [512, 768, 256, 256], [768, 896, 128, 128], [256, 768, 256, 256],
];

export function craftRect(tile: Age1AtlasTile): AtlasRect {
  const [x,y,w,h] = craftTiles[tile]!;
  const gutter = 4 / AGE1_ATLAS_SIZE;
  return {
    u0: x / AGE1_ATLAS_SIZE + gutter,
    v0: 1 - (y + h) / AGE1_ATLAS_SIZE + gutter,
    u1: (x+w) / AGE1_ATLAS_SIZE - gutter,
    v1: 1 - y / AGE1_ATLAS_SIZE - gutter,
  };
}
