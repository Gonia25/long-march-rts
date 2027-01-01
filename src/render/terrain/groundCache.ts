import type { Age1PropLayout, PropInstance, PropResource } from "../age1/props/layout";
import { buildAge1EnvironmentLayout, dressVillage, MAX_STUMPS, stumpAt } from "./envLayout";
import { bakeGroundContact } from "./groundContact";
import { lightGround } from "./lightGround";
import { buildSplatMaps, sampleSplatChannel, SPLAT_SCALE, VillageWear } from "./splatMap";
import { TerrainId, type Age1EnvironmentLayout, type BuildingStamp, type DepletedWoodSite,
  type ScatterInstance, type SplatMaps, type TerrainMapView } from "./types";

type Grove = Pick<Age1EnvironmentLayout, "leafyTrees" | "oakTrees" | "pineTrees">;
const noTrees: Grove = { leafyTrees: [], oakTrees: [], pineTrees: [] };

/** Grade the bank and the foot of an outcrop from rock into loose scree.
 * Only the red channel of the high resolution mask is used. Red in the
 * lightweight preset is reserved for grass variation and water depth. */
function scree({width, height, splat1}: SplatMaps, x: number, z: number, radius: number): void {
  const u = x * SPLAT_SCALE, v = z * SPLAT_SCALE, r = radius * SPLAT_SCALE;
  const left = Math.max(0, Math.floor(u-r)), right = Math.min(width, Math.ceil(u+r));
  const top = Math.max(0, Math.floor(v-r)), bottom = Math.min(height, Math.ceil(v+r));
  for (let j = top; j < bottom; j++) {
    const y2 = (j+.5-v)**2;
    for (let i = left; i < right; i++) {
      const across = i+.5-u + (j+.5-v)*.38;
      const falloff = 1 - ((i+.5-u)**2*.37 + across**2*.63 + y2*1.37) / (r*r);
      const k = 4*(j*width+i);
      if (falloff > 0) splat1[k] = Math.max(splat1[k]!, Math.round(138*falloff*falloff));
    }
  }
}

/**
 * River noise, height, natural scatter and the filtered biome masks only
 * need to be generated once. A new foundation repaints the affected trails
 * and contact layer without rebaking a million texels on a large map.
 */
export class GroundCache {
  readonly maps: SplatMaps;
  private readonly scatter: Age1EnvironmentLayout;
  private readonly base: Uint8Array;
  private readonly woodland: Uint8Array;
  private readonly ambient: Uint8Array;
  private readonly wear: VillageWear;
  private readonly excluded: Uint8Array;
  private readonly footprints: Uint8Array;
  private trees: Grove;
  private cuts = 0;
  private lastStamps: readonly BuildingStamp[] = [];
  lanesChanged = false;

  constructor(private readonly view: TerrainMapView, private readonly light = false) {
    // Low quality uses just one texture, sharing the contact/clearance
    // pipeline without allocating the extra height and blend maps.
    this.maps = light ? {
      width: view.width * SPLAT_SCALE,
      height: view.height * SPLAT_SCALE,
      splat0: new Uint8Array(0),
      splat1: lightGround(view),
      heightMap: new Uint8Array(0),
    } : buildSplatMaps(view);
    this.base = this.maps.splat0.slice();
    this.woodland = this.maps.splat1.slice();
    this.ambient = new Uint8Array(this.maps.width * this.maps.height);
    for (let i = 0; i < this.ambient.length; i++) this.ambient[i] = this.woodland[i * 4 + 3]!;
    this.wear = new VillageWear(view);
    this.excluded = new Uint8Array(view.width * view.height);
    this.footprints = new Uint8Array(4 * view.width * view.height);
    this.scatter = buildAge1EnvironmentLayout(view);
    if (light) {
      // Keep the banks and the settlement accents even on the low preset.
      for (const list of [this.scatter.ferns, this.scatter.grassClumps]) {
        const sample = list.filter((_,i) => i % 4 === 0);
        list.length = 0;
        list.push(...sample);
      }
    }
    const { leafyTrees, oakTrees, pineTrees } = this.scatter;
    this.trees = { leafyTrees, oakTrees, pineTrees };
    this.paintGrove(this.trees);
  }

  private paintGrove(trees: Grove): void {
    bakeGroundContact({width: this.maps.width, height: this.maps.height, splat1: this.woodland}, [], {
      ...trees, stumps: [], rocks: [], ferns: [], grassClumps: [], reeds: [],
    }, undefined, [], !this.light);
  }

  /** Restore just the ground below the fallen trees. Nearby crowns can overlap. */
  private cut(sites: readonly DepletedWoodSite[]): void {
    const {width, height} = this.maps;
    const live = (p: ScatterInstance) =>
      this.view.tiles[Math.floor(p.z) * this.view.width + Math.floor(p.x)] === TerrainId.Forest;
    this.trees = {
      leafyTrees: this.trees.leafyTrees.filter(live),
      oakTrees: this.trees.oakTrees.filter(live),
      pineTrees: this.trees.pineTrees.filter(live),
    };
    const recent = sites.slice(this.cuts);
    this.cuts = sites.length;
    // Reuse the footprint scratch. A simultaneous stand of cuts should
    // require one walk through the woodland, independent of crew size.
    const near = this.excluded, stride = this.view.width;
    near.fill(0);
    for (const {tileX, tileY} of recent) {
      // Includes jitter, full crown diameter, penumbra and its cast shadow.
      const left = Math.max(0, tileX - 1) * SPLAT_SCALE;
      const right = Math.min(width, (tileX + 5) * SPLAT_SCALE);
      const bottom = Math.min(height, (tileY + 3) * SPLAT_SCALE);
      for (let y = Math.max(0, tileY - 2) * SPLAT_SCALE; y < bottom; y++) {
        for (let x = left; x < right; x++) {
          const i = y * width + x;
          this.woodland[4 * i + 3] = this.ambient[i]!;
        }
      }
      for (let y = Math.max(0,tileY-4); y < Math.min(this.view.height,tileY+5); y++) {
        near.fill(1, y*stride+Math.max(0,tileX-5), y*stride+Math.min(stride,tileX+6));
      }
    }
    const nearby = (p: ScatterInstance) => near[Math.floor(p.z)*stride + Math.floor(p.x)] === 1;
    this.paintGrove({
      leafyTrees: this.trees.leafyTrees.filter(nearby),
      oakTrees: this.trees.oakTrees.filter(nearby),
      pineTrees: this.trees.pineTrees.filter(nearby),
    });
  }

  repaint(stamps: readonly BuildingStamp[], props: Age1PropLayout,
    sites: readonly PropResource[], depleted: readonly DepletedWoodSite[], paved?:ReadonlySet<number>): Age1EnvironmentLayout {
    if (depleted.length > this.cuts) this.cut(depleted);
    this.maps.splat1.set(this.woodland);
    // Foundations and huts retain their immutable stamps. A new visible
    // resource or felled tree only changes the contact and scatter pass.
    // On low the same texture stores both contact and lanes.
    this.lanesChanged = this.light || stamps.length !== this.lastStamps.length ||
      stamps.some((stamp, i) => stamp !== this.lastStamps[i]);
    if (this.lanesChanged) {
      this.maps.splat0.set(this.base);
      this.wear.stamp(this.maps, stamps, this.light);
      this.lastStamps = stamps.slice();
    }
    const {width, height, occupied} = this.view;
    const held = this.excluded;
    held.set(occupied);
    for (const b of stamps) {
      const left = Math.max(0, Math.floor(b.tileX));
      const right = Math.min(width, Math.ceil(b.tileX + b.footprintW));
      const bottom = Math.min(height, Math.ceil(b.tileY + b.footprintH));
      for (let y = Math.max(0, Math.floor(b.tileY)); y < bottom; y++) {
        held.fill(1, y * width + left, y * width + right);
      }
    }
    // A half-tile mask keeps reeds off the tops of stones and flowers out
    // of log piles. Paint once, then test each candidate in constant time.
    const cover = this.footprints;
    cover.fill(0);
    function reserve(x: number, z: number, radius: number) {
      const left = Math.max(0, Math.round(2*(x-radius)));
      const right = Math.min(2*width, Math.round(2*(x+radius)));
      const bottom = Math.min(2*height, Math.round(2*(z+radius)));
      for (let y=Math.max(0, Math.round(2*(z-radius))); y<bottom; y++) {
        cover.fill(1, y*2*width+left, y*2*width+right);
      }
    }
    for (const site of sites) {
      if (site.resourceIndex === 1 || site.resourceIndex >= 3) reserve(site.tileX+.5, site.tileY+.5, .99);
    }
    for (const p of props.berryBushes) reserve(p.x,p.z,.41*p.scale);
    for (const p of [...props.logPiles, ...props.stonePiles]) reserve(p.x,p.z,.69*p.scale);
    for (const p of [...props.palisades, ...props.hideRacks]) {
      const dx = Math.cos(p.yaw)*p.scale, dz = -Math.sin(p.yaw)*p.scale;
      for (let j=-1; j<=1; j+=.5) reserve(p.x+dx*j,p.z+dz*j,.32);
    }
    const awayFromLane = (p: PropInstance): boolean => {
      const k = Math.floor(p.z) * width + Math.floor(p.x);
      if (paved?.has(k)) return false;
      if (held[k] && this.view.tiles[k] !== TerrainId.Forest) return false;
      if (cover[Math.floor(2*p.z)*2*width+Math.floor(2*p.x)]) return false;
      if (this.light) return sampleSplatChannel(this.maps, p.x, p.z, 1, 1) <= .76;
      return sampleSplatChannel(this.maps, p.x, p.z, 3, 0) <= .12;
    };
    const stumps: ScatterInstance[] = [];
    for (const {tileX, tileY} of depleted.slice(-MAX_STUMPS)) {
      if (!held[tileY * width + tileX] && !paved?.has(tileY*width+tileX)) stumps.push(stumpAt(tileX, tileY));
    }
    for (const p of stumps) reserve(p.x,p.z,.49*p.scale);
    const rocks = this.scatter.rocks.filter(p => awayFromLane(p) ||
      this.view.tiles[Math.floor(p.z) * width + Math.floor(p.x)] === TerrainId.Ford);
    for (const p of rocks) reserve(p.x,p.z,.51*p.scale);
    const meadow = {
      rocks,
      grassClumps: this.scatter.grassClumps.filter(awayFromLane),
      ferns: this.scatter.ferns.filter(awayFromLane),
      reeds: this.scatter.reeds.filter(awayFromLane),
      stumps,
    };
    dressVillage(meadow, props, awayFromLane);
    if (!this.light) {
      for (const p of rocks) scree(this.maps, p.x, p.z, .23 + 1.14*p.scale);
      for (const p of props.stonePiles) scree(this.maps, p.x, p.z, p.scale*.91);
      for (const site of sites) if (site.resourceIndex >= 3) {
        scree(this.maps, site.tileX+.5, site.tileY+.5, 1.62);
      }
    }
    bakeGroundContact(this.maps, stamps, {...meadow, ...noTrees}, props, sites, !this.light);
    return {...meadow, ...this.trees};
  }
}
