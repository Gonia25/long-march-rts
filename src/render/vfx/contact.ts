import { SCALE } from "../../sim/math/fixed";
import { fallDuration } from "../age1/units/clubmanMotion";
import type { SnapshotEntity } from "../types";
import type { ParticlePool } from "./particles";
import type { BuildingDebris } from "./debris";

export function contactRadius(cart: boolean): number {
  return cart ? .73 : .24;
}

interface Landing {
  x: number;
  z: number;
  delay: number;
  cart: boolean;
  seed: number;
}

/** All bursts here are responses to HP loss or confirmed removal. A cooldown
 * can orient the burst but never causes damage effects on its own. */
export class ContactEffects {
  private readonly landings: Landing[] = [];

  constructor(private readonly particles: ParticlePool, private readonly debris: BuildingDebris, private readonly low: boolean) {}

  clear(): void {
    this.landings.length = 0;
  }

  strike(x: number, z: number, dx: number, dz: number, seed: number, cart: boolean, stone: boolean, heavy: boolean): void {
    const length = Math.hypot(dx, dz) || 1;
    dx /= length;
    dz /= length;
    // Expose the burst on the struck side rather than emitting from
    // inside an opaque model.
    const radius = contactRadius(cart);
    const px = x - dx * radius, pz = z - dz * radius;
    if (cart) {
      this.timber(px, pz, -dx, -dz, seed, heavy, stone);
      return;
    }
    const power = heavy ? 1.42 : stone ? 1.06 : 1.16;
    const y = stone ? .88 : .8 + .037 * (seed & 7);
    this.particles.scatter("powder", px, y, pz, -dx, -dz, this.low ? 1 : 2, seed, power);
    this.particles.scatter("fibre", px, y, pz, dx, dz, this.low ? 1 : 3, seed, power);
    this.particles.scatter("fleck", px, y, pz, dx, dz, this.low ? 1 : 2, seed, power);
    if (!stone) this.particles.scatter("grit", x, .055, z, dx, dz, heavy ? 3 : 1, seed, power);
  }

  /** Local surface normal points away from the wall. A heavy hit ejects
   * physical strips that tumble and settle in the existing debris batch. */
  timber(x: number, z: number, nx: number, nz: number, seed: number, heavy: boolean, stone: boolean): void {
    const length = Math.hypot(nx, nz) || 1;
    nx /= length;
    nz /= length;
    if (!heavy) {
      const y = stone ? .88 : .96;
      this.particles.scatter("wood", x, y, z, nx, nz, this.low ? 2 : 4, seed, stone ? 1.08 : 1.28);
      this.particles.scatter("powder", x, y, z, nx, nz, 1, seed, 1.25);
      return;
    }
    // The central beam masks a straight rebound. Split the plume around
    // its stone collar, ejecting splinters sideways and back off the wall.
    const y = .655;
    for (const side of [-1, 1]) {
      const tx = side * nz, tz = -side * nx;
      const px = x + .23 * tx, pz = z + .23 * tz;
      const dx = .52 * nx + .86 * tx, dz = .52 * nz + .86 * tz;
      this.particles.scatter("wood", px, y, pz, dx, dz, this.low ? 4 : 7, seed + side * 29, 1.95);
      this.particles.scatter("powder", px, y, pz, dx, dz, this.low ? 2 : 4, seed + side * 47, 2.1);
      this.particles.scatter("grit", px, .055, pz, dx, dz, this.low ? 2 : 4, seed + side, 1.8);
    }
    this.debris.chips(x, y, z, nx, nz, this.low ? 4 : 8, seed);
  }

  fall(entity: SnapshotEntity, x: number, z: number, cart: boolean, seed: number): void {
    if (this.landings.length >= 48) return;
    const yaw = entity.facing / SCALE;
    const distance = cart ? 0 : .57;
    this.landings.push({
      x: x - Math.cos(yaw) * distance, z: z - Math.sin(yaw) * distance,
      delay: .64 * fallDuration(entity.slot, cart), cart, seed,
    });
  }

  step(dt: number): void {
    let n = 0;
    for (const landing of this.landings) {
      landing.delay -= dt;
      if (landing.delay > 0) {
        this.landings[n++] = landing;
        continue;
      }
      if (landing.delay < -.24) continue;
      const { x, z, cart, seed } = landing;
      this.particles.scatter("grit", x, .065, z, 0, 0, this.low ? 3 : 6, seed, cart ? 1.55 : 1.05);
      if (cart) this.debris.chips(x, .32, z, 0, 0, this.low ? 4 : 8, seed);
    }
    this.landings.length = n;
  }
}
