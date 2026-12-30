import type { RenderSnapshot, SnapshotResource } from "../render/types";
import { SCALE } from "../sim/math/fixed";
import { isHerdSite } from "../sim/world/siteDisplay";

export interface MapPoint { x: number; y: number }
export interface AlertPoint extends MapPoint { tick: number; target: 'unit' | 'building' }

/** Player-local observations only. No entity is learned from the unfiltered simulation. */
export class Exploration {
  readonly deposits = new Map<number, SnapshotResource>();
  fog: Uint8Array | undefined;
  alert: AlertPoint | null = null;
  private tick = -1;
  revision = 0;

  constructor(
    readonly width: number, readonly height: number,
    readonly terrain: Uint8Array, readonly elevation?: Uint8Array,
  ) {}

  reset(): void {
    this.deposits.clear();
    this.alert = null;
    this.tick = -1;
    this.revision++;
  }

  update(current: RenderSnapshot, previous: RenderSnapshot | undefined, fog: Uint8Array | undefined, player = 0): void {
    if (current.tick < this.tick) {
      this.reset();
      previous = undefined;
    }
    const before = this.fog;
    this.fog = fog;
    // The painter independently throttles fog updates. Save only observations which remain
    // valid in shroud. A mobile herd is never displayed from stale data.
    const seen = new Set<number>();
    for (const site of current.resources) {
      seen.add(site.slot);
      this.deposits.set(site.slot, site);
    }
    for (const [slot, site] of this.deposits) {
      if (seen.has(slot)) continue;
      const i = site.tileY * this.width + site.tileX;
      if (isHerdSite(site.siteKind) || !fog || fog[i] !== 1) this.deposits.delete(slot);
    }
    if (!before || this.tick < 0 || Math.floor(this.tick / 4) !== Math.floor(current.tick / 4)) this.revision++;
    this.tick = current.tick;
    if (!previous || current.tick <= previous.tick) return;
    if (this.alert && current.tick - this.alert.tick < 30) return;
    const buildings = new Map(previous.buildings.map(b => [b.slot, b]));
    const hit = current.buildings.find(b => b.owner === player && b.hp < (buildings.get(b.slot)?.hp ?? 0));
    if (hit) {
      this.alert = { x: hit.tileX + 1, y: hit.tileY + 1, target:'building', tick: current.tick };
      return;
    }
    const units = new Map(previous.entities.map(u => [u.slot, u]));
    const injured = current.entities.find(u => u.owner === player && u.hp < (units.get(u.slot)?.hp ?? 0));
    const lost = injured ?? previous.entities.find(u => u.owner === player && current.confirmedDeaths?.has(u.slot)
      && current.entities.some(enemy => enemy.owner !== player &&
        Math.hypot(u.posX - enemy.posX, u.posY - enemy.posY) < 14 * SCALE));
    if (lost) this.alert = { x: lost.posX / SCALE, y: lost.posY / SCALE, target:'unit', tick: current.tick };
  }
}
