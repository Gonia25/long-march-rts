/** Persistent mixer levels for music, SFX and unit voices. */
export interface MixerLevels {
  master: number;
  music: number;
  sfx: number;
  voice: number;
}

export const DEFAULT_MIXER: MixerLevels = {
  master: .9, music: .42, sfx: .78, voice: .86,
};

const STORAGE_KEY = "long-march-mixer-v1";

export function clampLevel(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function sanitizeLevels(levels: MixerLevels): MixerLevels {
  return {
    master: clampLevel(levels.master),
    music: clampLevel(levels.music),
    sfx: clampLevel(levels.sfx),
    voice: clampLevel(levels.voice),
  };
}

export function loadMixerLevels(storage?: Pick<Storage, "getItem">): MixerLevels {
  try {
    const raw = (storage ?? globalThis.localStorage)?.getItem(STORAGE_KEY);
    if (raw) return sanitizeLevels({ ...DEFAULT_MIXER, ...(JSON.parse(raw) as Partial<MixerLevels>) });
  } catch {
    // Safari can deny access even while reading the storage object itself.
  }
  return { ...DEFAULT_MIXER };
}

export function saveMixerLevels(levels: MixerLevels, storage?: Pick<Storage, "setItem">): void {
  try {
    (storage ?? globalThis.localStorage)?.setItem(STORAGE_KEY, JSON.stringify(sanitizeLevels(levels)));
  } catch {
    // Private storage or a full quota should never prevent an in-memory mix change.
  }
}
