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
  // The scout and crew each have two travel takes, a hold and a strike.
  if (role === "scout" || role === "ram") return action === "hold" ? [6] : action === "attack" ? [7] : [4, 5];
  if (action === "hold") return [6];
  // Shamans escort an attack move. Reserve the healing words for actual recovery.
  if (role === "shaman") return action === "heal" ? [7, 8, 9] : [4, 5];
  return action === "attack" ? [7, 8, 9] : [4, 5];
}

/** Auditioned neutral takes from voices.mp3, in select, move, hold and
 * attack order. Keep actor continuity without borrowing equipment names,
 * a specific commander's name, or an earlier civilization's battle cry.
 * The crew's travel response is an assent, never "heave" or "push". */
const LATER = {
  clubman: [[0, 1, 2, 3], [4, 5], [6], [7, 8, 9]],
  slinger: [[0, 1, 3], [4, 5], [6], [8, 9]],
  scout: [[0, 1, 3], [4, 5], [6], [7]],
  shaman: [[0, 1, 2], [4, 5], [6], [4, 5]],
  hero: [[0, 1, 3], [4, 5], [6], [4, 9]],
  ram: [[0, 1, 3], [1, 2], [6], [7]],
} as const;

export class VoiceBank {
  private lastGlobalMs = -Infinity;
  private readonly lastClassMs = new Map<string, number>();
  private readonly lastLine = new Map<string, number>();

  constructor(readonly globalCooldownMs = 180, readonly classCooldownMs = 520) {}

  pick(
    unitClass: VoiceClass, kind: VoiceKind, nowMs: number,
    slot = 0, action: VoiceAction = "move", civ = 0, later = false,
  ): VoicePick | undefined {
    if (nowMs - this.lastGlobalMs < this.globalCooldownMs) return undefined;
    // Keep this in sync with the two civilian meshes in Age1UnitLayer.
    const worker = unitClass === "civilian" || unitClass === "hunter";
    const actor = worker ? ((slot & 1) === 1 ? "forager" : "worker") : unitClass;
    const classKey = `${actor}:${kind}`;
    const lastClass = this.lastClassMs.get(classKey) ?? -Infinity;
    if (nowMs - lastClass < this.classCooldownMs) return undefined;

    const column = kind === "select" ? 0 : action === "hold" ? 2 : action === "attack" ? 3 : 1;
    let options: readonly number[] = later && !worker ? LATER[unitClass][column] :
      kind === "select" ? [0, 1, 2, 3] : candidates(unitClass, action);
    const previous = this.lastLine.get(classKey);
    if (previous !== undefined) {
      // A repeated berry/tree/build order gets a short grunt or assent instead of parroting the task.
      if (options.length === 1 && options[0] === previous) {
        if (later) options = unitClass === "ram" ? [2] : unitClass === "clubman" ? [4] :
          unitClass === "shaman" ? [1] : [0];
        else if (worker) options = [4, 6];
        else if (unitClass === "scout") options = [0];
        else if (unitClass === "ram") options = [2];
      }
      if (options.length > 1) options = options.filter(line => line !== previous);
    }
    const index = pick(options);
    this.lastLine.set(classKey, index);
    this.lastClassMs.set(classKey, nowMs);
    this.lastGlobalMs = nowMs;
    const rate = identity(civ).rate * (1 + (((slot * 7) % 9) - 4) * .007);
    return { unitClass, kind, line: index + 1, id: `${actor}_${index}` as VoiceId, rate };
  }
}
