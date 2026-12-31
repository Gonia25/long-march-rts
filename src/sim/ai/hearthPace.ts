import { getLobbyMatch } from "../serialization/matchRules";
import { SIM_TICK_HZ } from "../world/clock";
import type { AIDifficulty, DirectorContext } from "./types";

/**
 * Compute the opening from public setup information. The AI never advances
 * the map/combat RNG and has no separate mutable clock to save or replay.
 */
const firstRaid = { easy: 315, normal: 225, hard: 135, brutal: 105 };
const openings = ["raiders", "settlers", "vanguard"] as const;
export type Opening = typeof openings[number];

export function prioritizesMilitary(difficulty: AIDifficulty): boolean {
  return difficulty === "hard" || difficulty === "brutal";
}

export function openingFor(seed: number, playerId: number, civIndex: number): Opening {
  const roll = Math.imul(seed ^ playerId, 0x9e3779b1) >>> 0;
  return openings[(roll + civIndex) % openings.length]!;
}

export function openingPlan({ world, playerId, difficulty }: DirectorContext) {
  // Staggering the first patrol gives both banks time to put up a defence.
  // Later waves use separate draws so the second interval is not a tell.
  const roll = Math.imul(world.seed ^ playerId, 0x9e3779b1) >>> 0;
  const opening = openingFor(world.seed, playerId, world.players.civIndex[playerId] ?? 0);
  const easy = difficulty === "easy", paced = easy || difficulty === "normal";
  // Commit to siege before the granary only when the game ends in this
  // age. A longer campaign needs its opening resources for advancement.
  const earlySiege = difficulty === "brutal" && world.players.age[playerId] === 1 &&
    getLobbyMatch(world)?.config.endAge === 1;
  const variation = ((roll >>> 16) % 7 - (roll >>> 24) % 7) * (paced ? 4 : 2);
  const start = firstRaid[difficulty] + variation + (paced ? playerId * 7 : 0);
  const seconds = Math.floor(world.tick / SIM_TICK_HZ);
  let launch = start, wave = 0;
  const count = paced ? easy ? 7 : 5 : 0;
  while (wave < count) {
    const draw = Math.imul(roll + wave + 1, 0x85ebca6b) >>> 0;
    const interval = (easy ? 95 : 65) + ((draw >>> 10) % 33 - 16) + (opening === "settlers" ? 6 : 0);
    if (seconds < launch + interval) break;
    launch += interval;
    wave++;
  }
  // Start with a small patrol. Keep a lid on troop production during the
  // grace period too, so protection doesn't expire in one enormous siege.
  const strength = easy ? 2 + wave : 3 + wave * 2;
  const pace = wave >= count ? undefined : {
    strength: seconds === launch ? strength : 0,
    armyLimit: strength + (easy ? 3 : 4),
    siege: wave >= (easy ? 3 : 1),
    leader: wave >= (easy ? 4 : 2),
  };
  return { opening, start, wave, pace, earlySiege };
}

/** Aiming for a proportion, not a pure counter, leaves a screen in front
 * of slingers and keeps an escort against a second, unseen composition. */
export function preferredHearthUnit(ctx: DirectorContext, opening: Opening, clubs: number, slings: number) {
  let melee = 0, backLine = 0;
  for (const enemy of ctx.perception.scoutedEnemies) {
    if (enemy.typeId === "rock_slinger" || enemy.typeId === "spiked_ram_cart") backLine++;
    else if (enemy.typeId === "clubman" || enemy.typeId === "hero_a1") melee++;
  }
  // Clubmen counter both slingers and rams. Kite a melee-heavy force
  // behind a smaller club screen. Workers and lone scouts don't skew it.
  const share = backLine > melee ? 72 : melee > backLine ? 35 :
    opening === "vanguard" ? 60 : opening === "raiders" ? 45 : 50;
  if (!clubs && !slings) return melee > backLine || (melee === backLine && opening === "raiders") ? "rock_slinger" : "clubman";
  return clubs * 100 < share * (clubs + slings) ? "clubman" : "rock_slinger";
}
