import { SCALE } from "../../../sim/math/fixed";
import type { RenderCatalog, SnapshotEntity } from "../../types";
import { usesStrikeTiming } from "./clubmanMotion";

// Smaller than a tile. The worker's positions remain authoritative for all
// range, combat and pathing calculations. Only displayed feet move apart.
export const MAX_CROWD_SHIFT = 0.56;

interface Body {
  slot: number;
  owner: number;
  unit: string;
  x: number;
  z: number;
  dx: number;
  dz: number;
  goalX: number;
  goalZ: number;
  extra: number;
  forwardX: number;
  forwardZ: number;
  next: Body | undefined;
}

function clampShift(b: Body): void {
  const d2 = b.goalX * b.goalX + b.goalZ * b.goalZ;
  if (d2 <= MAX_CROWD_SHIFT ** 2) return;
  const f = MAX_CROWD_SHIFT / Math.sqrt(d2);
  b.goalX *= f;
  b.goalZ *= f;
}

function separate(a: Body, b: Body): boolean {
  let x = a.x - b.x + (a.goalX - b.goalX);
  let z = a.z - b.z + (a.goalZ - b.goalZ);
  let gap = (a.owner === b.owner ? .96 : .84) + a.extra + b.extra;
  const squared = x * x + z * z;
  const crew = !!(a.extra || b.extra);
  const reach = crew ? gap + .59 : gap;
  if (squared >= reach * reach) return false;
  const d = Math.sqrt(squared);
  if (crew && d > .0001) {
    // The two pushers extend behind the rear axle. Keep room for them
    // without opening a gap between the ram's point and its target.
    const rear = Math.max(0, a.forwardX*x + a.forwardZ*z, -b.forwardX*x - b.forwardZ*z) / d;
    gap += .59 * rear * rear;
    if (d >= gap) return false;
  }
  if (d < .0001) {
    // Exact overlap has no usable normal. Stable slot IDs break the tie.
    const angle = (a.slot + b.slot * 17) * 2.39996323;
    x = Math.cos(angle);
    z = Math.sin(angle);
  } else {
    x /= d;
    z /= d;
  }
  const shift = (gap - d) * .47;
  a.goalX += x * shift;
  a.goalZ += z * shift;
  b.goalX -= x * shift;
  b.goalZ -= z * shift;
  clampShift(a);
  clampShift(b);
  return true;
}

export class CrowdSpacing {
  private bodies = new Map<number, Body>();
  private scratch = new Map<number, Body>();
  private readonly cells = new Map<number, Body>();
  private updatedAt = -Infinity;

  clear(): void {
    this.bodies.clear();
    this.scratch.clear();
    this.cells.clear();
    this.updatedAt = -Infinity;
  }

  offset(unit: string, slot: number): { dx: number; dz: number } | undefined {
    const body = this.bodies.get(slot);
    return body?.unit === unit ? body : undefined;
  }

  update(entities: readonly SnapshotEntity[], catalog: RenderCatalog, now: number): void {
    // The raw worker tick and the displayed interpolation can both arrive
    // in the same frame. Solve only once so selection and drawing agree.
    if (now === this.updatedAt) return;
    if (now < this.updatedAt) this.clear();
    const dt = now - this.updatedAt;
    // Close gaps promptly, then drift to the actual position more slowly.
    // Compensate for the final blend so isolated units decay as exp(-6.4t)
    // at every display refresh rate.
    const blend = -Math.expm1(-dt * 19);
    const retain = 1 + Math.expm1(-dt * 6.4) / blend;
    this.updatedAt = now;
    this.scratch.clear();
    let cellSize = 1;
    for (const e of entities) {
      const unit = catalog.unitIdByTypeIndex[e.typeIndex] ?? catalog.units[e.typeIndex]?.id;
      if (!unit || (!usesStrikeTiming(unit) && unit !== "hearth_shaman") || e.hp <= 0) continue;
      const old = this.bodies.get(e.slot);
      const x = e.posX / SCALE, z = e.posY / SCALE;
      const b = old && old.owner === e.owner && old.unit === unit && (x - old.x) ** 2 + (z - old.z) ** 2 < 4
        ? old
        : { slot: e.slot, owner: e.owner, unit, x, z, dx: 0, dz: 0, goalX: 0, goalZ: 0,
          extra: unit === "spiked_ram_cart" ? .3 : 0, forwardX: 0, forwardZ: 0, next: undefined };
      if (b.extra) {
        cellSize = 2.16;
        b.forwardX = Math.cos(e.facing / SCALE);
        b.forwardZ = Math.sin(e.facing / SCALE);
      }
      b.x = x;
      b.z = z;
      // Preserve the sides two fighters chose in the last frame. Ease back
      // towards the underlying simulation when their neighbours disperse.
      b.goalX = b.dx * retain;
      b.goalZ = b.dz * retain;
      this.scratch.set(e.slot, b);
    }
    const last = this.bodies;
    this.bodies = this.scratch;
    this.scratch = last;
    for (let pass = 0; pass < 3 && this.bodies.size > 1; pass++) {
      this.cells.clear();
      let changed = false;
      for (const b of this.bodies.values()) {
        const cell = Math.floor((b.x + b.goalX) / cellSize) * 65536 + Math.floor((b.z + b.goalZ) / cellSize);
        for (let ix = -1; ix <= 1; ix++) {
          for (let iz = -1; iz <= 1; iz++) {
            // Reuse the bodies as cell links to avoid hundreds of short-lived
            // arrays per frame. Bound stacks such as a mass spawn on one tile.
            let neighbour = this.cells.get(cell + 65536 * ix + iz);
            for (let n = 0; neighbour && n < 12; n++) {
              if (separate(b, neighbour)) changed = true;
              neighbour = neighbour.next;
            }
          }
        }
        b.next = this.cells.get(cell);
        this.cells.set(cell, b);
      }
      if (!changed) break;
    }
    for (const b of this.bodies.values()) {
      b.next = undefined;
      b.dx += (b.goalX - b.dx) * blend;
      b.dz += (b.goalZ - b.dz) * blend;
      if (b.dx * b.dx + b.dz * b.dz < .000001) b.dx = b.dz = 0;
    }
  }
}
