import { TerrainId, type TerrainMapView } from "./types";

/**
 * The valley generator lays its river along Z. Follow its meanders without
 * distorting the ripple texture at each one-tile step in the collision map.
 * Only the river and its crossings are read, never the contents of a bank.
 *
 * One linearly filtered RGBA8 texel per row, including on iPad. R + G
 * store the high and low parts of the centre X, B the span, A the ford.
 * The shader interpolates the two parts independently before summing them.
 * All zeros selects slower, wind-driven water for lagoons or open coasts.
 */
export function riverProfile(width: number, height: number, map?: TerrainMapView): Uint8Array {
  const pixels = new Uint8Array(4 * height);
  if (!map) return pixels;
  const centre = new Float32Array(height);
  for (let z = 0; z < height; z++) {
    let start = 0, span = 0, ford = false;
    for (let x = 0; x < width; x++) {
      const t = map.tiles[z * width + x];
      if (t !== TerrainId.Water && t !== TerrainId.Ford) continue;
      // A chain of lakes or a split around an island has no single
      // valley axis. Avoid stretching ridges from one pool into the next.
      if (!span) start = x;
      if (x !== start + span) return pixels.fill(0);
      if (t === TerrainId.Ford) ford = true;
      span++;
    }
    if (!span || span === width) return pixels.fill(0);
    centre[z] = start + .5 * span;
    if (z && Math.abs(centre[z]! - centre[z-1]!) > 3) return pixels.fill(0);
    pixels[4 * z + 2] = span;
    pixels[4 * z + 3] = ford ? 255 : 0;
  }
  for (let z = 0; z < height; z++) {
    let sum = 0;
    for (let i = -4; i <= 4; i++) {
      sum += centre[Math.min(height - 1, Math.max(0, z + i))]! * (5 - Math.abs(i));
    }
    const x = sum / 25;
    pixels[4 * z] = Math.floor(x);
    pixels[4 * z + 1] = Math.round((x - Math.floor(x)) * 255);
  }
  return pixels;
}
