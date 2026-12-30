/** Pick a speaker and a contextually correct take. Audio variation never consumes simulation RNG. */
import { identity, pick, type VoiceAction, type VoiceClass, type VoiceId, type VoiceKind } from "./catalog";

export interface VoicePick {
  unitClass: VoiceClass;
  kind: VoiceKind;
  line: number;
  id: VoiceId;
  rate: number;
}

const WORK: Partial<Record<VoiceAction, number>> = {
  wood: 7, food: 8, hunt: 9, stone: 10, water: 11, ore: 12, build: 13, attack: 14,
};

/** The two workers have identical cue layouts, with different performances. */
function candidates(role: VoiceClass, action: VoiceAction): number[] {
  if (role === "civilian" || role === "hunter") {
    const task = WORK[action];
    if (task !== undefined) return [task];
    return action === "hold" ? [4, 6] : [4, 5, 6];
  }
  // Existing trail scout and ram recordings each have four orders.
  if (role === "scout") return action === "hold" ? [0, 3] : [4, 5, 6, 7];
  if (role === "ram") return action === "attack" ? [6, 7] : action === "hold" ? [2] : [4, 5, 7];
  if (action === "hold") return [6];
  if (role === "shaman") return action === "heal" || action === "attack" ? [7, 8, 9] : [4, 5];
  return action === "attack" ? [7, 8, 9] : [4, 5];
}

export class VoiceBank {
  private lastGlobalMs = -Infinity;
  private readonly lastClassMs = new Map<string, number>();
  private readonly lastLine = new Map<string, number>();

  constructor(readonly globalCooldownMs = 180, readonly classCooldownMs = 520) {}

  pick(
    unitClass: VoiceClass, kind: VoiceKind, nowMs: number,
    slot = 0, action: VoiceAction = "move", civ = 0,
  ): VoicePick | undefined {
    if (nowMs - this.lastGlobalMs < this.globalCooldownMs) return undefined;
    // Keep this in sync with the two civilian meshes in Age1UnitLayer.
    const worker = unitClass === "civilian" || unitClass === "hunter";
    const actor = worker ? ((slot & 1) === 1 ? "forager" : "worker") : unitClass;
    const classKey = `${actor}:${kind}`;
    const lastClass = this.lastClassMs.get(classKey) ?? -Infinity;
    if (nowMs - lastClass < this.classCooldownMs) return undefined;

    let options = kind === "select" ? [0, 1, 2, 3] : candidates(unitClass, action);
    const previous = this.lastLine.get(classKey);
    if (previous !== undefined) {
      // A repeated berry/tree/build order gets a short grunt or assent instead of parroting the task.
      if (worker && options.length === 1 && options[0] === previous) options = [4, 6];
      if (options.length > 1) options = options.filter(line => line !== previous);
    }
    const index = pick(options);
    this.lastLine.set(classKey, index);
    this.lastClassMs.set(classKey, nowMs);
    this.lastGlobalMs = nowMs;
    const brisk = unitClass === "scout" || unitClass === "ram" ? 1.065 : 1;
    const rate = brisk * identity(civ).rate * (1 + (((slot * 7) % 9) - 4) * .007);
    return { unitClass, kind, line: index + 1, id: `${actor}_${index}` as VoiceId, rate };
  }
}
