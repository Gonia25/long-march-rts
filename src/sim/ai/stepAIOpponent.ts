/**
 * Fair-resource Hierarchical Utility AI entry point.
 * Emits deterministic PlayerCommand[] using only the AI player's Fog of War.
 *
 * Staggered director ticks: one director per 4 sim ticks (GDD §12).
 */

import { OrderKind } from "../world/session";
import { getLobbyMatch } from "../serialization/matchRules";
import { SIM_TICK_HZ } from "../world/clock";
import { leadHearth } from "./hearthTactics";
import { staffHearth, buildHearth, trainHearth } from "./hearthEconomy";
import type { PlayerCommand } from "../types";
import type { SimWorld } from "../worldState";
import { runAntiquityTactics } from "./antiquityTactics";
import { runModernTacticsDirector } from "./modernTactics";
import { runCounterCompDirector } from "./counterCompDirector";
import { difficultyFromUnknown, parseDifficultyTable } from "./parseData";
import { perceiveWorld } from "./perception";
import { getAIRuntime } from "./runtime";
import { runEconomyDirector } from "./economyDirector";
import { runTacticalSquadDirector } from "./tacticalSquadDirector";
import { runTechAgeDirector } from "./techAgeDirector";
import type { AIDifficulty, DirectorContext } from "./types";

/** GDD §12: 1 director per 4 sim ticks. */
export const DIRECTOR_STAGGER_TICKS = 4;

const DIRECTORS = [
  runEconomyDirector,
  runTechAgeDirector,
  runCounterCompDirector,
  runTacticalSquadDirector,
] as const;

export function aiDifficultyIncomeMultiplierFx(world: SimWorld, difficulty: AIDifficulty | string | number) {
  const runtime = getAIRuntime(world);
  const labels = runtime.registry.modes.lobby_settings.ai_difficulties;
  if (!Array.isArray(labels) || labels.some((v) => typeof v !== "string")) {
    throw new Error("modes.json lobby_settings.ai_difficulties missing");
  }
  const table = parseDifficultyTable(labels as string[]);
  return table[difficultyFromUnknown(difficulty)];
}

export function stepAIOpponent(
  world: SimWorld,
  playerId: number,
  difficulty: AIDifficulty | string | number,
): PlayerCommand[] {
  const runtime = getAIRuntime(world);
  if (playerId < 0 || playerId >= world.players.count) return [];
  if ((world.players.defeated[playerId] ?? 0) !== 0) return [];

  const opening = (world.players.age[playerId] ?? 1) <= 3;
  if (opening && world.tick % SIM_TICK_HZ >= DIRECTOR_STAGGER_TICKS) return [];
  const resolved = difficultyFromUnknown(difficulty);
  const perception = perceiveWorld(world, playerId);
  const commands: PlayerCommand[] = [];
  const ctx: DirectorContext = {
    world,
    runtime,
    playerId,
    difficulty: resolved,
    perception,
    commands,
  };

  const slot = world.tick % DIRECTOR_STAGGER_TICKS;
  if (opening) {
    const openingDirector = [staffHearth, buildHearth, trainHearth, leadHearth][world.tick % SIM_TICK_HZ];
    openingDirector?.(ctx);
    return resolved === "easy" ? commands.slice(0, 1) : commands;
  }
  const director = DIRECTORS[slot];
  if (director !== undefined) director(ctx);

  // Integration hook: Era II tactics extend EconomyDirector and CounterCompDirector.
  runAntiquityTactics(ctx);

  // Integration hook: Era III-IV combined arms, live Power Grid budgeting, Radar/AA.
  // Runs every AI tick so Low Power recovery is not delayed by director stagger.
  runModernTacticsDirector(ctx);

  // Later directors could issue conflicting construction every tick,
  // pulling the same worker off incomplete foundations indefinitely.
  // In a skirmish, accept just one real task per free construction crew.
  if(getLobbyMatch(world)){
    let busy=perception.civilians.some(i=>world.entities.orderType[i]===OrderKind.Build);
    let kept=0;
    for(const order of commands){
      if(order.type==="build"){
        if(busy || slot!==0)continue;
        busy=true;
      }
      commands[kept++]=order;
    }
    commands.length=kept;
  }
  // Easy plays a thinner command stream; Hard/Brutal keep full director output.
  // Income multipliers are exposed separately so Normal stays zero-cheat.
  if (resolved === "easy" && commands.length > 1) {
    return commands.slice(0, 1);
  }
  return commands;
}
