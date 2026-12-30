/**
 * Age 1 vertex-animation clip ids, durations, and playback rates.
 * Visual-only; the sim never reads these values.
 */

export const enum Age1Clip {
  Idle = 0,
  Walk = 1,
  Run = 2,
  Chop = 3,
  Gather = 4,
  Carry = 5,
  Mine = 6,
  Build = 7,
  AttackMelee = 8,
  AttackThrow = 9,
  Hit = 10,
  Death = 11,
}

export const AGE1_CLIP_COUNT = 12;
export const AGE1_FRAMES_PER_CLIP = 8;

export interface Age1ClipInfo {
  readonly id: Age1Clip;
  readonly name: string;
  readonly durationSec: number;
  readonly loop: boolean;
}

export const AGE1_CLIPS: readonly Age1ClipInfo[] = [
  { id: Age1Clip.Idle, name: "idle", durationSec: 1.6, loop: true },
  { id: Age1Clip.Walk, name: "walk", durationSec: 0.85, loop: true },
  { id: Age1Clip.Run, name: "run", durationSec: 0.55, loop: true },
  { id: Age1Clip.Chop, name: "chop", durationSec: 0.9, loop: true },
  { id: Age1Clip.Gather, name: "gather", durationSec: 1.1, loop: true },
  { id: Age1Clip.Carry, name: "carry", durationSec: 0.9, loop: true },
  { id: Age1Clip.Mine, name: "mine", durationSec: 0.95, loop: true },
  { id: Age1Clip.Build, name: "build", durationSec: 0.8, loop: true },
  { id: Age1Clip.AttackMelee, name: "attack_melee", durationSec: 0.7, loop: true },
  { id: Age1Clip.AttackThrow, name: "attack_throw", durationSec: 0.85, loop: true },
  { id: Age1Clip.Hit, name: "hit", durationSec: 0.35, loop: false },
  { id: Age1Clip.Death, name: "death", durationSec: 0.9, loop: false },
];

export function clipInfo(clip: Age1Clip): Age1ClipInfo {
  return AGE1_CLIPS[clip] ?? AGE1_CLIPS[0]!;
}

export function clipRowStart(clip: Age1Clip): number {
  return clip * AGE1_FRAMES_PER_CLIP;
}

export const AGE1_VAT_ROWS = AGE1_CLIP_COUNT * AGE1_FRAMES_PER_CLIP;
