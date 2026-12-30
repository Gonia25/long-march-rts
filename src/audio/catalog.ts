/**
 * Age 1 sample catalog. Paths are relative to `public/assets/age1/audio/`.
 * Presentation only — no gameplay numbers.
 */

export const AGE1_AUDIO_ROOT = "assets/age1/audio";

export const SFX_IDS = [
  "ui_click",
  "ui_hover",
  "ui_confirm",
  "ui_cancel",
  "axe_chop_1",
  "axe_chop_2",
  "axe_chop_3",
  "berry_rustle_1",
  "berry_rustle_2",
  "stone_pick_1",
  "stone_pick_2",
  "water_scoop",
  "hammer_1",
  "hammer_2",
  "hammer_3",
  "footsteps_group",
  "club_thud_1",
  "club_thud_2",
  "spear_whoosh",
  "spear_impact",
  "sling_whoosh",
  "sling_snap",
  "death_1",
  "death_2",
  "building_complete",
  "age_up_fanfare",
  "under_attack_horn",
] as const;

export type SfxId = (typeof SFX_IDS)[number];

export const AMBIENCE_IDS = ["birds", "wind", "stream"] as const;
export type AmbienceId = (typeof AMBIENCE_IDS)[number];

export const MUSIC_IDS = ["hearth_drums", "hearth_flute", "hearth_chant"] as const;
export type MusicId = (typeof MUSIC_IDS)[number];

export const VOICE_CLASSES = [
  "civilian",
  "clubman",
  "slinger",
  "hunter",
  "scout",
  "shaman",
  "ram",
  "hero",
] as const;

export type VoiceClass = (typeof VOICE_CLASSES)[number];
export type VoiceKind = "select" | "command";

export const VOICE_LINE_COUNT = 4;

export function sfxPath(id: SfxId): string {
  return `sfx/${id}.ogg`;
}

export function ambiencePath(id: AmbienceId, ext: "ogg" | "m4a"): string {
  return `ambience/${id}.${ext}`;
}

export function musicPath(id: MusicId, ext: "ogg" | "m4a"): string {
  return `music/${id}.${ext}`;
}

export function voicePath(unitClass: VoiceClass, kind: VoiceKind, line: number): string {
  return `voice/${unitClass}_${kind}_${line}.ogg`;
}

export function voiceClassForUnit(typeId: string): VoiceClass {
  if (typeId === "civilian") return "civilian";
  if (typeId.includes("hunter") || typeId.includes("bow")) return "hunter";
  if (typeId.includes("slinger") || typeId.includes("throw")) return "slinger";
  if (typeId.includes("scout")) return "scout";
  if (typeId.includes("shaman") || typeId.includes("oracle") || typeId.includes("chaplain")) return "shaman";
  if (typeId.includes("ram") || typeId.includes("cart") || typeId.includes("siege")) return "ram";
  if (typeId.startsWith("hero_")) return "hero";
  return "clubman";
}

export function gatherSfxForResource(resourceId: string): SfxId {
  if (resourceId === "wood") return pick(["axe_chop_1", "axe_chop_2", "axe_chop_3"]);
  if (resourceId === "food") return pick(["berry_rustle_1", "berry_rustle_2"]);
  if (resourceId === "water") return "water_scoop";
  return pick(["stone_pick_1", "stone_pick_2"]);
}

export function pick<T>(items: readonly T[]): T {
  const index = Math.floor(Math.random() * items.length);
  return items[index] ?? items[0]!;
}
