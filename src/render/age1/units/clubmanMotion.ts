import { SCALE } from "../../../sim/math/fixed";
import { SIM_TICK_HZ } from "../../../sim/world/clock";
import type { SnapshotEntity } from "../../types";
import { ANIM_BIT_MOVING } from "./animState";
import { Age1Clip } from "./clips";
import { SLING_RELEASE } from "./poseBlend";
import { ORDER_ATTACK, ORDER_ATTACK_MOVE } from "./selectAnim";

// The Clubman's planted foot sweeps about 0.75 tiles per step at game scale.
// A ram wheel also rolls about 1.55 tiles for one revolution.
const WALK_TILES = 1.55;
const RUN_TILES = 2.1;
const IDLE_SEC = 2;
const CONTACT = 0.5;
const TICK_SEC = 1 / SIM_TICK_HZ;

const STRIKERS = new Set(["clubman", "rock_slinger", "hero_a1", "trail_scout", "spiked_ram_cart"]);
export function travelClip(unit: string): Age1Clip {
  return unit === "trail_scout" || unit === "hero_a1" ? Age1Clip.Run : Age1Clip.Walk;
}

export function usesStrikeTiming(unit: string): boolean {
  return STRIKERS.has(unit);
}

interface Motion {
  owner: number;
  typeIndex: number;
  tick: number;
  tickAt: number;
  cooldown: number;
  peak: number;
  decay: number;
  contactPending: boolean;
  contactAt: number;
  sampledAt: number;
  x: number;
  z: number;
  offsetX: number;
  offsetZ: number;
  lastStepAt: number;
  gait: number;
  hp: number;
  flinchAt: number;
  severity: number;
}

interface Offset {
  dx: number;
  dz: number;
}

/** Presentation state only. The worker decides when each hit lands. */
export class ClubmanMotion {
  private readonly slots = new Map<number, Motion>();

  clear(): void { this.slots.clear(); }

  forget(slot: number): void {
    this.slots.delete(slot);
  }

  private track(
    entity: SnapshotEntity, tick: number, now: number, clip: Age1Clip, observedCooldown: number | undefined, offset?: Offset, cycleTiles?: number,
  ): Motion {
    const cooldown = observedCooldown ?? 0;
    const x = entity.posX / SCALE, z = entity.posY / SCALE;
    const offsetX = offset?.dx ?? 0, offsetZ = offset?.dz ?? 0;
    let state = this.slots.get(entity.slot);
    if (
      !state || tick < state.tick || tick - state.tick > SIM_TICK_HZ || now < state.sampledAt ||
      entity.owner !== state.owner || entity.typeIndex !== state.typeIndex
    ) {
      // Entering view mid-cooldown is not an observed hit. Alternate leading
      // feet so adjacent units don't all march in lockstep.
      state = {
        owner: entity.owner, typeIndex: entity.typeIndex, tick, tickAt: now,
        cooldown, peak: 0, decay: 0, contactPending: false, contactAt: -Infinity,
        sampledAt: now, x, z, offsetX, offsetZ, lastStepAt: -Infinity,
        gait: (entity.slot & 1) === 0 ? 0.5 : 0,
        hp: entity.hp, flinchAt: -Infinity, severity: 0,
      };
      this.slots.set(entity.slot, state);
      return state;
    }

    if (tick > state.tick) {
      // The hit flag can also be present on an already-wounded attacker.
      // Only a new loss of HP should make a character recoil.
      if (entity.hp > 0 && entity.hp < state.hp) {
        state.flinchAt = now;
        state.severity = Math.min(1, .52 + 3 * (state.hp - entity.hp) / Math.max(1, entity.hpMax));
      }
      state.hp = entity.hp;
      if (cooldown > state.cooldown) {
        // The simulation applies damage and resets this counter on the same tick.
        state.peak = cooldown;
        state.decay = 0;
        state.contactPending = true;
        state.lastStepAt = -Infinity;
      } else {
        state.decay = (state.cooldown - cooldown) / (tick - state.tick);
        if (!cooldown) {
          state.peak = 0;
          state.contactPending = false;
        }
      }
      state.cooldown = cooldown;
      state.tick = tick;
      state.tickAt = now;
    }

    // The raw worker snapshot and its interpolated replacement can both be
    // submitted before drawing. Only count the pose on the new display frame.
    if (now > state.sampledAt) {
      // Slow frames can receive more than one worker tick before the draw.
      if (state.contactPending) {
        state.contactAt = now;
        state.contactPending = false;
      }
      // Include the changing presentation offset during travel, but don't
      // start walking solely because a neighbour just made room.
      const distance = Math.hypot(x - state.x + offsetX - state.offsetX, z - state.z + offsetZ - state.offsetZ);
      // Interpolation can finish the last fraction of an approach after
      // damage. Keep the attacker's feet planted through that final shift.
      const stationary = entity.animBits !== undefined && (entity.animBits & ANIM_BIT_MOVING) === 0;
      const planted = state.peak > 0 && (state.contactAt === now || state.cooldown === state.peak || stationary);
      if (distance > 1.5) {
        state.lastStepAt = -Infinity; // discontinuity, e.g. a teleport
      } else if (distance > 0.0001 && !planted && (observedCooldown === undefined || x !== state.x || z !== state.z)) {
        state.gait = (state.gait + distance / (cycleTiles ?? (clip === Age1Clip.Run ? RUN_TILES : WALK_TILES))) % 1;
        state.lastStepAt = now;
      }
      state.sampledAt = now;
      state.x = x;
      state.z = z;
      state.offsetX = offsetX;
      state.offsetZ = offsetZ;
    }
    return state;
  }

  /** Fast compression, then a slower return to the original pose. */
  flinch(slot: number, now: number): number {
    const state = this.slots.get(slot);
    if (!state) return 0;
    const age = now - state.flinchAt;
    if (age < 0 || age > .26) return 0;
    const u = age < .06 ? .36 + age * (.64 / .06) : (.26 - age) / .2;
    return state.severity * u * u * (3 - 2 * u);
  }

  /** Existing worker clip selection stays in charge of their actions. */
  locomotion(entity: SnapshotEntity, tick: number, now: number, clip: Age1Clip, offset?: Offset, cycleTiles?: number): number | undefined {
    const state = this.track(entity, tick, now, clip, undefined, offset, cycleTiles);
    return clip === Age1Clip.Walk || clip === Age1Clip.Run || clip === Age1Clip.Carry ? state.gait : undefined;
  }

  sample(entity: SnapshotEntity, tick: number, now: number, unitId = "clubman", offset?: Offset, cycleTiles?: number): { clip: Age1Clip; phase: number } {
    const stride = travelClip(unitId);
    const attack = unitId === "rock_slinger" ? Age1Clip.AttackThrow : Age1Clip.AttackMelee;
    const contact = attack === Age1Clip.AttackThrow ? SLING_RELEASE : CONTACT;
    const state = this.track(entity, tick, now, stride, entity.cooldownTicks ?? 0, offset, cycleTiles);
    if (entity.hp <= 0) return { clip: Age1Clip.Death, phase: 0 };
    if (now - state.lastStepAt <= TICK_SEC * 1.5) return { clip: stride, phase: state.gait };

    if (state.peak > 0) {
      if (state.contactAt === now) return { clip: attack, phase: contact };
      // Melee contact and sling release both reset cooldown. Recover, then wind up
      // only while still engaged. Smooth between worker updates, stopping
      // before contact until a fresh timer reset confirms the next strike.
      const subTick = Math.min(1, (now - state.tickAt) / TICK_SEC);
      const remaining = state.cooldown > state.decay ? state.cooldown - subTick * state.decay : state.cooldown;
      const phase = contact + (state.peak - remaining) / state.peak;
      if (phase < 1 || entity.orderType === ORDER_ATTACK || entity.orderType === ORDER_ATTACK_MOVE) {
        return { clip: attack, phase: phase % 1 };
      }
    }
    return { clip: Age1Clip.Idle, phase: ((now + entity.slot * 0.17) / IDLE_SEC) % 1 };
  }
}
