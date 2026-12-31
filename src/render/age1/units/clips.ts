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
  Water = 12,
  Hunt = 13,
  Heal = 14,
  CarryIdle = 15,
}

export const AGE1_CLIP_COUNT = Age1Clip.CarryIdle + 1;
// Fallback geometry and quadrupeds never need the extra humanoid takes.
// Keep their fixed-size textures and row stride unchanged.
export const BASE_CLIP_COUNT = Age1Clip.Death + 1;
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
  { id: Age1Clip.Gather, name: "gather", durationSec: 1.56, loop: true },
  { id: Age1Clip.Carry, name: "carry", durationSec: 0.9, loop: true },
  { id: Age1Clip.Mine, name: "mine", durationSec: 1.11, loop: true },
  { id: Age1Clip.Build, name: "build", durationSec: 0.8, loop: true },
  { id: Age1Clip.AttackMelee, name: "attack_melee", durationSec: 0.7, loop: true },
  { id: Age1Clip.AttackThrow, name: "attack_throw", durationSec: 0.85, loop: true },
  { id: Age1Clip.Hit, name: "hit", durationSec: 0.35, loop: false },
  { id: Age1Clip.Death, name: "death", durationSec: 0.9, loop: false },
  { id: Age1Clip.Water, name: "water", durationSec: 2.08, loop: true },
  { id: Age1Clip.Hunt, name: "hunt", durationSec: 1.26, loop: true },
  { id: Age1Clip.Heal, name: "heal", durationSec: 1.9, loop: true },
  { id: Age1Clip.CarryIdle, name: "carry_idle", durationSec: 2.73, loop: true },
];

export function clipInfo(clip: Age1Clip): Age1ClipInfo {
  return AGE1_CLIPS[clip] ?? AGE1_CLIPS[0]!;
}

export function clipRowStart(clip: Age1Clip): number {
  if (clip === Age1Clip.Water) clip = Age1Clip.Gather;
  if (clip === Age1Clip.Hunt) clip = Age1Clip.Chop;
  if (clip === Age1Clip.Heal) clip = Age1Clip.Idle;
  if (clip === Age1Clip.CarryIdle) clip = Age1Clip.Carry;
  return clip * AGE1_FRAMES_PER_CLIP;
}

export const AGE1_VAT_ROWS = BASE_CLIP_COUNT * AGE1_FRAMES_PER_CLIP;
