import { EntityFlag } from "../../sim/worldState";
import { fxToTiles } from "../snapshot";
import type { SnapshotEntity } from "../types";
import { TerrainId, type TerrainMapView } from "./types";

interface Walker {
  x: number;
  z: number;
  owner: number;
  typeIndex: number;
  tick: number;
}

// The marks are strictly local to the viewed simulation. This is roughly
// 80 KB on Tiny and 576 KB on Gigantic, irrespective of how long a match runs.
const density = 3;
export class Footpaths {
  readonly pixels: Uint8Array;
  readonly width: number;
  readonly height: number;
  private lastTick = -1;
  private uploadTick = -1;
  private dirty = false;
  // Simulation slots are bounded and reused. Missing walkers expire by
  // tick, avoiding a second pass over every slot or per-frame allocations.
  private readonly walkers: (Walker | undefined)[] = [];

  constructor(private readonly view: TerrainMapView) {
    this.width = view.width * density;
    this.height = view.height * density;
    this.pixels = new Uint8Array(this.width * this.height);
  }

  /** Stamp distance travelled, never idle time or the number of frames.
   * Keep work bounded during a large clash. Ignore vanished units and jumps
   * across gaps in visibility so unseen movement never reveals a route. */
  update(tick: number, entities: readonly SnapshotEntity[], wade?: (x: number, z: number) => void): boolean {
    if (tick <= this.lastTick) return false;
    const previousTick = this.lastTick;
    this.lastTick = tick;
    for (const actor of entities) {
      if (actor.hp <= 0 || (actor.flags & (EntityFlag.Garrisoned | EntityFlag.Stealthed)) !== 0) continue;
      const x = fxToTiles(actor.posX), z = fxToTiles(actor.posY);
      const old = this.walkers[actor.slot];
      if (!old) {
        this.walkers[actor.slot] = {x, z, owner: actor.owner, typeIndex: actor.typeIndex, tick};
        continue;
      }
      if (old.tick !== previousTick || old.owner !== actor.owner || old.typeIndex !== actor.typeIndex) {
        old.x = x;
        old.z = z;
        old.tick = tick;
        old.owner = actor.owner;
        old.typeIndex = actor.typeIndex;
        continue;
      }
      old.tick = tick;
      const dx = x - old.x, dz = z - old.z, d2 = dx * dx + dz * dz;
      if (d2 < .056) continue;
      if (d2 < 2.56 && tick - previousTick <= 14) {
        const steps = Math.max(1, Math.round(Math.sqrt(d2) * density));
        for (let i = 1; i <= steps; i++) this.print(old.x + dx * i / steps, old.z + dz * i / steps, wade);
      }
      old.x = x;
      old.z = z;
    }
    if (!this.dirty || tick - this.uploadTick < 10) return false;
    this.dirty = false;
    this.uploadTick = tick;
    return true;
  }

  private print(x: number, z: number, wade?: (x: number, z: number) => void): void {
    if (x < 0 || z < 0 || x >= this.view.width || z >= this.view.height) return;
    const tile = this.view.tiles[Math.floor(z) * this.view.width + Math.floor(x)];
    if (tile === TerrainId.Water) return;
    if (tile === TerrainId.Ford) {
      wade?.(x, z);
      return;
    }
    const u = x * density - .5, v = z * density - .5;
    const cx = Math.round(u), cy = Math.round(v);
    for (let j = Math.max(0, cy - 1); j <= Math.min(cy + 1, this.height - 1); j++) {
      for (let i = Math.max(0, cx - 1); i <= Math.min(cx + 1, this.width - 1); i++) {
        const amount = Math.round(14 - 7 * ((i - u) ** 2 + (j - v) ** 2));
        const p = i + j * this.width;
        if (amount <= 0 || this.pixels[p] === 255) continue;
        this.pixels[p] = Math.min(255, this.pixels[p]! + amount);
        this.dirty = true;
      }
    }
  }
}
