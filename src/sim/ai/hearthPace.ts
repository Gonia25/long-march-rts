import type { AIDifficulty } from "./types";

/**
 * Let a player learn the opening with a couple of soldiers. Delaying one
 * all-out charge only stockpiles a bigger army. Easy and Normal instead send
 * small patrols before committing siege engines and leaders. Deriving each
 * wave from match time keeps the schedule identical across a load or replay.
 */
export const firstRaid = { easy: 315, normal: 225, hard: 135, brutal: 105 };

export function prioritizesMilitary(difficulty: AIDifficulty): boolean {
  return difficulty === "hard" || difficulty === "brutal";
}

export function hearthPace(difficulty: AIDifficulty, playerId: number, seconds: number) {
  const easy = difficulty === "easy";
  if (!easy && difficulty !== "normal") return undefined;
  const interval = easy ? 95 : 65;
  const elapsed = seconds - firstRaid[difficulty] - playerId * 7;
  const wave = Math.max(0, Math.floor(elapsed / interval));
  if (wave >= (easy ? 7 : 5)) return undefined;
  const strength = easy ? 2 + wave : 3 + wave * 2;
  return {
    wave,
    strength: elapsed >= 0 && elapsed % interval === 0 ? strength : 0,
    armyLimit: strength + (easy ? 3 : 4),
    siege: wave >= (easy ? 3 : 1),
    leader: wave >= (easy ? 4 : 2),
  };
}
