/**
 * Paint grounding and cast shadows into the existing AO channel when static
 * scenery changes. Positive world X points down and right from the opening
 * camera. Keeping that direction in map space preserves it when rotating.
 */
import type { Age1PropLayout, PropInstance, PropResource } from "../age1/props/layout";
import { clamp01, fade } from "./noise";
import { SPLAT_SCALE } from "./splatMap";
import type { Age1EnvironmentLayout, BuildingStamp, ScatterInstance, SplatMaps } from "./types";

export function bakeGroundContact(
  maps: Pick<SplatMaps,"splat1"|"width"|"height">, buildings: readonly BuildingStamp[], layout: Age1EnvironmentLayout,
  props?: Age1PropLayout, sites: readonly PropResource[] = [],
): void {
  // Overlapping canopy shadows should not multiply to pitch black. Take the
  // deepest occlusion, with a tighter silhouette at the contact than at the tip.
  function shade(x: number, z: number, rx: number, rz: number, intensity: number, core: number): void {
    const ix = x * SPLAT_SCALE, iy = z * SPLAT_SCALE;
    const w = rx * SPLAT_SCALE, h = rz * SPLAT_SCALE;
    const left = Math.max(0, Math.floor(ix - w)), right = Math.min(maps.width - 1, Math.ceil(ix + w));
    const top = Math.max(0, Math.floor(iy - h)), bottom = Math.min(maps.height - 1, Math.ceil(iy + h));
    for (let j = top; j <= bottom; j++) {
      const dz2 = ((j + .5 - iy) / h) ** 2;
      for (let i = left; i <= right; i++) {
        const d2 = ((i + .5 - ix) / w) ** 2 + dz2;
        if (d2 >= 1) continue;
        const k = 4 * (j * maps.width + i) + 3;
        const penumbra = fade(clamp01((1 - d2) / (1 - core * core)));
        const occlusion = .92 - intensity * penumbra;
        maps.splat1[k] = Math.min(maps.splat1[k]!, Math.round(255 * occlusion));
      }
    }
  }

  for (const b of buildings) {
    const x = b.tileX + b.footprintW * .5, z = b.tileY + b.footprintH * .5;
    const r = Math.max(b.footprintW, b.footprintH) * .5 + .19;
    shade(x + r * .77, z - r * .12, r * 1.54 + .23, r * 1.13 + .16, .51, .80);
    shade(x, z, r + .71, r + .71, .58, .54);
    shade(x, z, r + .32, r + .32, .78, .81);
  }
  function grove(trees: readonly ScatterInstance[]): void {
    for (const {x, z, scale: s} of trees) {
      shade(x + s * 1.49, z - .43 * s, s * 1.59, s * 1.09, .43, .49);
      shade(x + .57 * s, z - .18 * s, s * 1.04, s * .72, .51, .33);
      shade(x, z, s * .66, s * .61, .78, .35);
    }
  }
  grove(layout.pineTrees);
  grove(layout.leafyTrees);
  grove(layout.oakTrees);
  for (const {x, z, scale: s} of layout.rocks) {
    shade(x + .22 * s, z, .91 * s, .61 * s, .47, .42);
    shade(x, z, .72 * s, .64 * s, .76, .35);
  }
  function lowCover(items: readonly PropInstance[], r: number): void {
    for (const {x, z, scale: s} of items) {
      shade(x + .075 * s, z, r * s, r * s * .87, .58, .25);
    }
  }
  lowCover(layout.stumps, .63);
  lowCover(layout.grassClumps, .46);
  lowCover(layout.ferns, .57);
  lowCover(layout.reeds, .38);

  // Only stamped by the renderer for deposits the player knows about.
  // Their material doesn't receive the engine's directional shadow map.
  for (const site of sites) {
    const x = site.tileX + .5, z = site.tileY + .5;
    if (site.resourceIndex === 1) {
      shade(x + .06, z, .81, .73, .63, .49);
    } else if (site.resourceIndex >= 3) {
      shade(x + .41, z - .14, .91, .69, .5, .59);
      shade(x, z, .86, .86, .74, .53);
    }
  }
  if (!props) return;
  for (const {x, z, scale: s} of props.berryBushes) {
    shade(x + .18 * s, z - .07 * s, .68 * s, .55 * s, .52, .45);
    shade(x, z, .47 * s, .46 * s, .67, .42);
  }
  for (const {x, z, scale: s} of props.stonePiles) {
    shade(x + .25 * s, z, .92 * s, .72 * s, .58, .48);
    shade(x, z, .65 * s, .65 * s, .74, .55);
  }
  // Place overlapping dabs down the long axis of each beam. The
  // silhouettes rotate with the firewood, palisade or tanning rack.
  function timber(items: readonly PropInstance[], length: number, width: number, height: number): void {
    for (const {x, z, yaw, scale: s} of items) {
      const dx = Math.cos(yaw) * s, dz = -Math.sin(yaw) * s;
      const half = length * .5;
      for (let t = -half; t <= half; t += .22) {
        const a = x + dx * t, b = z + dz * t;
        shade(a + height * .38, b, height * .71 + width * .8, width + .12, .48, .53);
        shade(a, b, width, width, .72, .48);
      }
    }
  }
  timber(props.logPiles, 1.08, .63, .73);
  timber(props.palisades, 1.98, .34, 1.24);
  timber(props.hideRacks, 1.52, .31, 1.38);
}
