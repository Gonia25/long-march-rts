/** Original Age 1 recordings, relative to the Vite public base. */
import type { EFFECTS, LANDSCAPE, VOICES } from "./recordings";

export const AGE1_AUDIO_ROOT = "assets/age1/audio/hearth";
/** Match the new voice markers even on the page load still served by the old worker. */
export function audioCachePath(path: string): string {
  return path === `${AGE1_AUDIO_ROOT}/voices.mp3` ? path + "?v=2" : path;
}
export const BANKS = ["effects", "voices", "river", "landscape", "war", "contact", "signals", "woods", "journey"] as const;
export type BankId = (typeof BANKS)[number];
export type SfxId = keyof typeof EFFECTS;
export type AmbienceId = keyof typeof LANDSCAPE;
export type VoiceId = keyof typeof VOICES;
export type VoiceClass = "civilian" | "clubman" | "slinger" | "hunter" | "scout" | "shaman" | "ram" | "hero";
export type VoiceKind = "select" | "command";
export type VoiceAction = "move" | "attack" | "hold" | "build" | "wood" | "food" | "water" | "stone" | "ore" | "hunt" | "heal";

export function voiceClassForUnit(typeId: string): VoiceClass {
  if (typeId === "civilian") return "civilian";
  if (typeId.startsWith("hero_")) return "hero";
  if (typeId.includes("hunter") || typeId.includes("bow")) return "hunter";
  if (typeId.includes("slinger") || typeId.includes("throw")) return "slinger";
  if (typeId.includes("scout")) return "scout";
  if (typeId.includes("shaman") || typeId.includes("oracle") || typeId.includes("chaplain")) return "shaman";
  if (typeId.includes("ram") || typeId.includes("cart") || typeId.includes("siege")) return "ram";
  return "clubman";
}

export function gatherSfxForResource(resourceId: string): SfxId {
  if (resourceId === "wood") return pick(["axe_chop_1", "axe_chop_2", "axe_chop_3"]);
  if (resourceId === "food") return pick(["berry_rustle_1", "berry_rustle_2", "berry_rustle_3", "berry_rustle_4"]);
  if (resourceId === "water") return "water_scoop";
  return pick(["stone_pick_1", "stone_pick_2", "stone_pick_3", "stone_pick_4"]);
}

export function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)] ?? items[0]!;
}

/** One recorded village signal per civilization, ordered as data/civilizations.json.
 * Small playback shifts keep related voices recognizable across a faction. */
export function identity(index: number): { signal: SfxId; rate: number } {
  const signals: readonly SfxId[] = [
    "civ_0", "civ_1", "civ_2", "civ_3", "civ_4", "civ_5", "civ_6", "civ_7",
    "civ_8", "civ_9", "civ_10", "civ_11", "civ_12", "civ_13", "civ_14",
  ];
  const rates = [1, .946, 1.045, .976, .962, 1.022, .94, .968, .953, 1.052, .989, 1.034, .96, 1.015, 1.042];
  return { signal: signals[index] ?? "civ_0", rate: rates[index] ?? 1 };
}
