import { SCALE } from "../../../sim/math/fixed";
import type { RenderCatalog, RenderSnapshot, SnapshotEntity } from "../../types";
import { Age1Clip, clipInfo } from "./clips";
import type { HearthFrames } from "./hearth";

export const SLING_RELEASE = 9 / 16; // First visibly empty pouch in the 17-sample throw.
const TRANSITION = .115;

interface Pose {
  at: number;
  start: number;
  facing: number;
  clip: Age1Clip;
  phase: number;
  row: number;
  from: number;
  weight: number;
}

export function isWork(clip: Age1Clip): boolean {
  return clip === Age1Clip.Chop || clip === Age1Clip.Mine || clip === Age1Clip.Build || clip === Age1Clip.Gather;
}

export function settleWeight(elapsed: number): number {
  const t = Math.min(1, Math.max(0, elapsed / TRANSITION));
  return 1 - t * t * (3 - 2 * t);
}

/** Ease around the short side of the -π / +π seam. */
export function turnTowards(current: number, target: number, dt: number): number {
  const difference = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  const step = Math.min(21 * dt, Math.abs(difference) * (1 - Math.exp(-dt * 22)));
  return current + Math.sign(difference) * step;
}

/**
 * Store one prior sampled row, not another animation texture. During the
 * transition the shader blends that pose into the moving destination clip.
 * A confirmed strike bypasses the blend so its contact is never softened.
 */
export class PoseBlend {
  private readonly slots = new Map<number, Pose>();

  get(slot: number): Pose | undefined {
    return this.slots.get(slot);
  }

  forget(slot: number): void {
    this.slots.delete(slot);
  }

  sample(slot: number, now: number, clip: Age1Clip, phase: number | undefined, facing: number, frames: Pick<HearthFrames, "clips">): Pose {
    const old = this.slots.get(slot);
    if (old && old.at === now) return old;
    const valid = old && old.at < now && now - old.at < .35;
    const changed = !valid || old.clip !== clip;
    const start = changed ? now : old.start;
    const impact = (clip === Age1Clip.AttackMelee && phase === .5) ||
      (clip === Age1Clip.AttackThrow && phase === SLING_RELEASE);
    const info = clipInfo(clip);
    if (phase === undefined) {
      // Always start a job at its first pose. Small, deterministic differences
      // in cycle duration keep a group of workers from chopping in unison.
      const speed = 1 + .055 * Math.sin(slot * 2.4);
      const age = clip === Age1Clip.Idle ? now + slot * .17 : (now - start) * speed;
      phase = info.loop ? (age / info.durationSec) % 1 : Math.min(1, age / info.durationSec);
    }
    const range = frames.clips[clip]!;
    const row = range.start + Math.round(phase * (range.frames - 1));
    const from = !valid || impact ? -1 : changed ? old.row : old.from;
    const pose: Pose = {
      at: now, start, clip, phase, row, from,
      facing: !valid || impact ? facing : turnTowards(old.facing, facing, now - old.at),
      weight: from < 0 ? 0 : settleWeight(now - start),
    };
    this.slots.set(slot, pose);
    return pose;
  }
}

/** Align working hands with a nearby visible matching resource or foundation.
 * Order targets do not travel over the render wire. Fall back to the last
 * simulation heading if there is no plausible visible site. */
export function workDirection(snapshot: RenderSnapshot, catalog: RenderCatalog, e: SnapshotEntity, clip: Age1Clip): number | undefined {
  const x = e.posX / SCALE, z = e.posY / SCALE;
  let best = 2.25 ** 2, heading: number | undefined;
  if (clip === Age1Clip.Build) {
    for (const b of snapshot.buildings) {
      if (b.owner !== e.owner || b.buildProgress >= SCALE) continue;
      const def = catalog.buildings[b.typeIndex];
      const width = def?.footprintW ?? 1, height = def?.footprintH ?? 1;
      const dx = Math.max(b.tileX - x, 0, x - b.tileX - width);
      const dz = Math.max(b.tileY - z, 0, z - b.tileY - height);
      const sq = dx * dx + dz * dz;
      if (sq < best) {
        best = sq;
        heading = Math.atan2(b.tileY + height * .5 - z, b.tileX + width * .5 - x);
      }
    }
  } else {
    for (const site of snapshot.resources) {
      if (site.resourceIndex !== e.carryResource || site.remaining <= 0) continue;
      const dx = site.tileX + .5 - x, dz = site.tileY + .5 - z;
      const sq = dx * dx + dz * dz;
      if (sq < best && sq > .01) {
        best = sq;
        heading = Math.atan2(dz, dx);
      }
    }
  }
  return heading;
}

/** Shaman healing is passive. Gesture toward a nearby wounded ally only
 * while standing still. A contextual pose does not award or predict HP. */
export function healingDirection(snapshot: RenderSnapshot, catalog: RenderCatalog, e: SnapshotEntity): number | undefined {
  let best = 6 ** 2, heading: number | undefined;
  for (const ally of snapshot.entities) {
    if (ally.slot === e.slot || ally.owner !== e.owner || ally.hp >= ally.hpMax || ally.hp <= 0) continue;
    const id = catalog.unitIdByTypeIndex[ally.typeIndex];
    if (!id || !["clubman", "civilian", "rock_slinger", "hero_a1", "trail_scout", "hearth_shaman"].includes(id)) continue;
    const dx = (ally.posX - e.posX) / SCALE, dz = (ally.posY - e.posY) / SCALE;
    const sq = dx * dx + dz * dz;
    if (sq <= best) {
      best = sq;
      heading = Math.atan2(dz, dx);
    }
  }
  return heading;
}
