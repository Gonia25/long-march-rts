/**
 * Hearth materials and their fallback layout. Only the fallback uses
 * a uniform four-by-four grid. The primary cuts follow the table below.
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
  Wattle = 16,
  Furrow = 17,
  Wheat = 18,
  Planks = 19,
  Target = 20,
}

export interface AtlasRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

const INSET = 0.012;
const fallbackTiles = [Age1AtlasTile.Hide, Age1AtlasTile.Dirt,
  Age1AtlasTile.Grain, Age1AtlasTile.Timber, Age1AtlasTile.Logs] as const;

export function atlasRect(tile: Age1AtlasTile): AtlasRect {
  // Match the new materials to the closest paint on the fallback.
  if (tile >= 16) tile = fallbackTiles[tile - 16]!;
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
  [0, 0, 768, 216], [512, 768, 256, 256], [0, 512, 256, 512], [256, 512, 256, 256],
  [256, 512, 256, 256], [768, 512, 256, 256], [896, 896, 128, 128], [768, 768, 128, 128],
  [896, 896, 128, 128], [512, 512, 256, 256], [768, 256, 128, 256], [768, 512, 256, 256],
  [896, 768, 128, 128], [512, 768, 256, 256], [768, 532, 256, 188], [256, 768, 256, 256],
  [480, 216, 144, 144], [880, 0, 144, 256], [768, 0, 112, 256], [256, 216, 224, 296],
  [768, 896, 128, 128],
];

// These relief cuts are specific to buildings. Resource props retain their
// own oak, bindings and sawn faces on the lower half of the same sheet.
const joinery: Partial<Record<Age1AtlasTile, readonly [number, number, number, number]>> = {
  [Age1AtlasTile.Timber]: [0,216,256,296],
  [Age1AtlasTile.Logs]: [624,216,144,144],
  [Age1AtlasTile.Rope]: [480,360,288,152],
  [Age1AtlasTile.StretchedHide]: [896,256,128,256],
};

export function craftRect(tile: Age1AtlasTile, building = false): AtlasRect {
  const [x,y,w,h] = (building && joinery[tile]) || craftTiles[tile]!;
  const gutter = 4 / AGE1_ATLAS_SIZE;
  return {
    u0: x / AGE1_ATLAS_SIZE + gutter,
    v0: 1 - (y + h) / AGE1_ATLAS_SIZE + gutter,
    u1: (x+w) / AGE1_ATLAS_SIZE - gutter,
    v1: 1 - y / AGE1_ATLAS_SIZE - gutter,
  };
}
