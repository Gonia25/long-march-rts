import { SCALE } from "../../../sim/math/fixed";
import { SIM_TICK_HZ } from "../../../sim/world/clock";
import type { SnapshotEntity } from "../../types";
import { isPoseDiscontinuity } from "../../poseContinuity";
import { ANIM_BIT_MOVING } from "./animState";
import { Age1Clip } from "./clips";
import { SLING_RELEASE } from "./poseBlend";
import { ORDER_ATTACK, ORDER_ATTACK_MOVE, ORDER_PATROL, ORDER_HOLD } from "./selectAnim";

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

export function fallDuration(slot: number, cart: boolean): number {
  const fall = (Math.imul(slot + 1, 0x85ebca6b) >>> 0) / 4294967296;
  return cart ? 1.5 : 1.19 + .27 * ((fall * 5) % 1);
}

// Cycle starts on confirmed contact. Timing varies by fighter and exchange,
// never by render frame. Keep the exact authored contact and release frames.
function strikePhase(unit: string, t: number, contact: number, accent: number): number {
  const sling = unit === "rock_slinger", ram = unit === "spiked_ram_cart";
  const thrust = unit === "trail_scout";
  const recovery = (ram ? .46 : thrust ? .33 : sling ? .36 : .405) + .055 * accent;
  const follow = (ram ? .077 : thrust ? .105 : .092) + .017 * accent;
  const through = ram ? .629 : thrust ? .605 : sling ? .730 : .642;
  // A brief compression at the stop, then follow-through and a measured
  // return to guard. The ram's chassis springs back while the beam settles.
  if (t < follow) {
    const f = t / follow;
    return contact + (through - contact) * f * (.38 + .62 * f);
  }
  if (t < recovery) return through + (1 - through) * (t - follow) / (recovery - follow);
  // The throw uses a longer uninterrupted cast. Club and spear store their
  // energy at the top of the arc and travel fastest just before the hit.
  const drive = (sling ? .74 : ram ? .87 : thrust ? .895 : .848) + .036 * accent;
  const loaded = sling ? .307 : ram ? .369 : .291;
  if (t < drive) {
    const u = (t - recovery) / (drive - recovery);
    return loaded * u * (1.62 - .62 * u);
  }
  const u = (t - drive) / (1 - drive);
  return loaded + (contact - loaded) * u * (sling ? 1 : .57 + .43 * u);
}

interface Motion {
  owner: number;
  typeIndex: number;
  tick: number;
  tickAt: number;
  firstTick: number;
  observedX: number;
  observedY: number;
  cooldown: number;
  peak: number;
  accent: number;
  alternate: boolean;
  ready: number;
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

// Only clear stale visual history. A pristine first observation has no
// inherited motion; retaining its baseline allows a genuine next native
// observation to be displayed even if initial placement moved the body.
function hasHistory(state:Motion):boolean {
  return state.tick!==state.firstTick || state.lastStepAt!==-Infinity || state.ready!==0;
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

  forgetDiscontinuity(slot:number):void {
    const state=this.slots.get(slot);
    if(state && hasHistory(state))this.slots.delete(slot);
  }

  private track(
    entity: SnapshotEntity, tick: number, now: number, clip: Age1Clip, observedCooldown: number | undefined, offset?: Offset, cycleTiles?: number, native:SnapshotEntity=entity,
  ): Motion {
    const cooldown = observedCooldown ?? 0;
    const x = entity.posX / SCALE, z = entity.posY / SCALE;
    const offsetX = offset?.dx ?? 0, offsetZ = offset?.dz ?? 0;
    let state = this.slots.get(entity.slot);
    if (
      !state || tick < state.tick || tick - state.tick > SIM_TICK_HZ || now < state.sampledAt ||
      entity.owner !== state.owner || entity.typeIndex !== state.typeIndex ||
      (tick>state.tick && hasHistory(state) && isPoseDiscontinuity(native.posX-state.observedX,native.posY-state.observedY,tick-state.tick))
    ) {
      // Entering view mid-cooldown is not an observed hit. Alternate leading
      // feet so adjacent units don't all march in lockstep.
      state = {
        owner: entity.owner, typeIndex: entity.typeIndex, tick, tickAt: now, firstTick:tick, observedX:native.posX,observedY:native.posY,
        cooldown, peak: 0, accent: 0, alternate: !!(entity.slot & 1), ready: 0, decay: 0, contactPending: false, contactAt: -Infinity,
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
        state.alternate = !state.alternate;
        state.accent = (Math.imul(entity.slot + 1, 0x9e3779b9) + Math.imul(tick, 0x85ebca6b) >>> 0) / 2147483648 - 1;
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
      state.observedX=native.posX;state.observedY=native.posY;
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
      if (observedCooldown !== undefined) {
        const ready = entity.orderType === ORDER_ATTACK ? .67 :
          (entity.orderType === ORDER_ATTACK_MOVE || entity.orderType === ORDER_PATROL) ? .34 : entity.orderType === ORDER_HOLD ? .27 : 0;
        state.ready += (ready - state.ready) * -Math.expm1((state.sampledAt - now) * 12);
      }
      state.sampledAt = now;
      state.x = x;
      state.z = z;
      state.offsetX = offsetX;
      state.offsetZ = offsetZ;
    }
    return state;
  }

  // Change take when the arms return to guard, never halfway through
  // the lift. The next confirmed attack will toggle the stored choice.
  alternateStrike(slot: number, clip: Age1Clip, phase: number): boolean {
    const state = this.slots.get(slot);
    const contact = clip === Age1Clip.AttackThrow ? SLING_RELEASE : CONTACT;
    return !!state && state.alternate !== (phase < contact);
  }

  readiness(slot: number): number {
    return this.slots.get(slot)?.ready ?? 0;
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
  locomotion(entity: SnapshotEntity, tick: number, now: number, clip: Age1Clip, offset?: Offset, cycleTiles?: number, native?: SnapshotEntity): number | undefined {
    const state = this.track(entity, tick, now, clip, undefined, offset, cycleTiles, native);
    return clip === Age1Clip.Walk || clip === Age1Clip.Run || clip === Age1Clip.Carry ? state.gait : undefined;
  }

  sample(entity: SnapshotEntity, tick: number, now: number, unitId = "clubman", offset?: Offset, cycleTiles?: number, native?: SnapshotEntity): { clip: Age1Clip; phase: number } {
    const stride = travelClip(unitId);
    const attack = unitId === "rock_slinger" ? Age1Clip.AttackThrow : Age1Clip.AttackMelee;
    const contact = attack === Age1Clip.AttackThrow ? SLING_RELEASE : CONTACT;
    const state = this.track(entity, tick, now, stride, entity.cooldownTicks ?? 0, offset, cycleTiles, native);
    if (entity.hp <= 0) return { clip: Age1Clip.Death, phase: 0 };
    if (now - state.lastStepAt <= TICK_SEC * 1.5) return { clip: stride, phase: state.gait };

    if (state.peak > 0) {
      if (state.contactAt === now) return { clip: attack, phase: contact };
      // Melee contact and sling release both reset cooldown. Recover, then wind up
      // only while still engaged. Smooth between worker updates, stopping
      // before contact until a fresh timer reset confirms the next strike.
      const subTick = Math.min(1, (now - state.tickAt) / TICK_SEC);
      const remaining = state.cooldown > state.decay ? state.cooldown - subTick * state.decay : state.cooldown;
      // Sub-tick estimates never run all the way to the next strike. Keep
      // the last slice of the downswing for a fresh worker confirmation.
      const elapsed = (state.peak - remaining) / state.peak;
      const phase = unitId === "civilian" ? contact + elapsed :
        strikePhase(unitId, elapsed, contact, state.accent);
      const engaged = entity.orderType === ORDER_ATTACK || entity.orderType === ORDER_ATTACK_MOVE || entity.orderType===ORDER_PATROL ||
        (unitId !== "civilian" && entity.orderType === ORDER_HOLD);
      if (engaged || (unitId === "civilian" ? phase < 1 : elapsed < .32)) {
        return { clip: attack, phase: phase % 1 };
      }
    }
    return { clip: Age1Clip.Idle, phase: ((now + entity.slot * 0.17) / IDLE_SEC) % 1 };
  }
}
