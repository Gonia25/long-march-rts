/**
 * Unit voice picker with anti-spam cooldowns.
 * Variety comes from 4 select + 4 command lines per class.
 */

import { VOICE_LINE_COUNT, type VoiceClass, type VoiceKind } from "./catalog";

export interface VoicePick {
  unitClass: VoiceClass;
  kind: VoiceKind;
  line: number;
}

export class VoiceBank {
  private lastGlobalMs = 0;
  private readonly lastClassMs = new Map<string, number>();
  private readonly lastLine = new Map<string, number>();
  readonly globalCooldownMs: number;
  readonly classCooldownMs: number;

  constructor(globalCooldownMs = 280, classCooldownMs = 720) {
    this.globalCooldownMs = globalCooldownMs;
    this.classCooldownMs = classCooldownMs;
  }

  pick(unitClass: VoiceClass, kind: VoiceKind, nowMs: number): VoicePick | undefined {
    if (nowMs - this.lastGlobalMs < this.globalCooldownMs) return undefined;
    const classKey = `${unitClass}:${kind}`;
    const lastClass = this.lastClassMs.get(classKey) ?? -Infinity;
    if (nowMs - lastClass < this.classCooldownMs) return undefined;

    const previous = this.lastLine.get(classKey) ?? 0;
    let line = 1 + Math.floor(Math.random() * VOICE_LINE_COUNT);
    if (VOICE_LINE_COUNT > 1 && line === previous) {
      line = (line % VOICE_LINE_COUNT) + 1;
    }
    this.lastLine.set(classKey, line);
    this.lastClassMs.set(classKey, nowMs);
    this.lastGlobalMs = nowMs;
    return { unitClass, kind, line };
  }
}
