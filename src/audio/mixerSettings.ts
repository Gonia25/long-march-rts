/** Persistent mixer levels for music, SFX, and unit voices. */

export interface MixerLevels {
  master: number;
  music: number;
  sfx: number;
  voice: number;
}

export const DEFAULT_MIXER: MixerLevels = {
  master: 0.9,
  music: 0.42,
  sfx: 0.78,
  voice: 0.86,
};

const STORAGE_KEY = "long-march-mixer-v1";

export function clampLevel(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function loadMixerLevels(storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): MixerLevels {
  if (storage === undefined) return { ...DEFAULT_MIXER };
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw === null) return { ...DEFAULT_MIXER };
    const parsed = JSON.parse(raw) as Partial<MixerLevels>;
    return {
      master: clampLevel(parsed.master ?? DEFAULT_MIXER.master),
      music: clampLevel(parsed.music ?? DEFAULT_MIXER.music),
      sfx: clampLevel(parsed.sfx ?? DEFAULT_MIXER.sfx),
      voice: clampLevel(parsed.voice ?? DEFAULT_MIXER.voice),
    };
  } catch {
    return { ...DEFAULT_MIXER };
  }
}

export function saveMixerLevels(
  levels: MixerLevels,
  storage: Pick<Storage, "setItem"> | undefined = globalThis.localStorage,
): void {
  if (storage === undefined) return;
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      master: clampLevel(levels.master),
      music: clampLevel(levels.music),
      sfx: clampLevel(levels.sfx),
      voice: clampLevel(levels.voice),
    }),
  );
}
