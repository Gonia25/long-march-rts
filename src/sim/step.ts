/**
 * Deterministic 20 Hz simulation step.
 *
 * Order (documented in docs/ARCHITECTURE.md):
 * 1. AI directors enqueue commands
 * 2. Gather / drop-off / populate commands and civilian economy
 * 3. Build / train / construction / auto-continue
 * 4. Technology research
 * 5. Age-up
 * 6. Power grid, silos, powered turrets
 * 7. Combat orders, attack-move leash, persistent military orders
 * 8. Flow-field pathing + local avoidance (units and civilians)
 * 9. Air and naval units
 * 10. Combat resolution
 * 11. Fog of war + assassin stealth
 * 12. Power-grid detection
 * 13. Future-era sidearm fallback, Shield Anchors, Singularity Core
 * 14. Wonder countdowns
 * 15. Conquest victory
 * 16. Advance tick
 */

import { stepAISeat } from "./ai/stepAIOpponent";
import type { AIDifficulty, ScoutedEnemy } from "./ai/types";
import { enqueueCommand, type SimWorld } from "./worldState";
import { stepPathing } from "./pathing/index";
import { stepAttackMove } from "./systems/attackMove";
import { discardDestroyedQueues } from "./systems/casualties";
import { stepCombat } from "./systems/combat";
import { stepStealthAndFog } from "./systems/stealth";
import { stepGather } from "./systems/gather";
import { freezeEliminatedOrders } from "./systems/defeat";
import { stepProduction } from "./systems/production";
import { stepAgeUp } from "./systems/ageUp";
import { stepTech } from "./systems/tech";
import { stepVictory } from "./systems/victory";
import { finishFirstWatchTick, orderFirstWatch } from "./systems/firstWatch";
import { applyPowerGridDetection, bindModernSim, stepPowerGrid } from "./systems/powerGrid";
import { stepFerries, finishFerries } from "./systems/ferries";
import { stepAirUnits, stepNavalUnits } from "./systems/airNaval";
import { stepWonders } from "./systems/wonders";
import { getLobbyMatch, processTributeCommands, stepLobbyMatchRules, usesCorrectedGameplayRules } from "./serialization/matchRules";
import { stepFutureEra } from "./systems/futureTech";
import { syncSessionQueuesToMatch, type EconomySession } from "./world/session";
import { attachAntiquity, markEconomyAttached, stepMorale } from "./systems/morale";
import { stepEraActions } from "./systems/eraActions";
import { stepHeroes } from "./systems/heroes";
import { stepMercenaries } from "./systems/mercenaries";
import { tryGetCombatPathing } from "./pathing/session";
import { sequenceMixedUnitOrders, finishMixedUnitOrders } from "./systems/unitOrderSequence";

export const SIM_STEP_ORDER = [
  "ai",
  "gather",
  "production",
  "tech",
  "ageUp",
  "powerGrid",
  "attackMove",
  "pathing",
  "airUnits",
  "navalUnits",
  "combat",
  "stealthFog",
  "powerGridDetection",
  "futureEra",
  "wonders",
  "victory",
  "lobbyRules",
  "tick",
] as const;

export interface StepMatchOptions {
  beforeOrders?: (world:SimWorld)=>void;
  aiMode: "none" | "opponent" | "all";
  difficulty?: AIDifficulty | string;
}

export function issueAiCommands(
  world: SimWorld,
  aiMode: StepMatchOptions["aiMode"],
  difficulty: AIDifficulty | string = "normal",
): void {
  if (aiMode === "none") return;
  const first = aiMode === "all" ? 0 : 1;
  // Local skirmishes can mix difficulty levels. The headless "all" mode
  // intentionally supplies its own difficulty for every seat.
  const seats = aiMode === "opponent" && world.players.count > 2 ? getLobbyMatch(world)?.config.slots : undefined;
  // Directors only enqueue orders until this loop ends. Unit records are
  // read-only within the batch and never survive it, even at the same tick.
  const contacts = world.players.count - first > 1 ? new Array<ScoutedEnemy>(world.entities.count) : undefined;
  for (let playerId = first; playerId < world.players.count; playerId++) {
    const seat = seats?.[playerId];
    const commands = stepAISeat(world, playerId, seat?.kind === "ai" ? seat.aiDifficulty : difficulty, contacts);
    for (const command of commands) enqueueCommand(world, command);
  }
}

export function stepMatch(session: EconomySession, options: StepMatchOptions): void {
  if (tryGetCombatPathing(session.world) !== undefined) {
    attachAntiquity(session.world, session.registry);
    markEconomyAttached(session.world, session.researched);
  }
  if (session.prologue) orderFirstWatch(session);
  else issueAiCommands(session.world, options.aiMode, options.difficulty ?? "normal");
  options.beforeOrders?.(session.world);
  freezeEliminatedOrders(session);
  processTributeCommands(session);
  const deferred=usesCorrectedGameplayRules(session.world)?sequenceMixedUnitOrders(session):undefined;
  stepFerries(session,deferred?.commands);
  stepGather(session,deferred?.commands,deferred?.actors);
  if(deferred)finishMixedUnitOrders(session,deferred);
  // Standalone systems persist their own queues. In a combined step we
  // serialize once after all production, research and casualty updates.
  stepProduction(session, false);
  if (tryGetCombatPathing(session.world) !== undefined) stepMercenaries(session.world);
  stepTech(session, false);
  stepAgeUp(session, false);
  bindModernSim(session);
  stepPowerGrid(session);
  stepEraActions(session);
  if (tryGetCombatPathing(session.world) !== undefined) {
    stepMorale(session.world);
  }
  stepAttackMove(session.world);
  // Target selection has already refreshed the grid after construction.
  stepPathing(session.world, true);
  stepAirUnits(session);
  stepNavalUnits(session);
  finishFerries(session);
  stepCombat(session.world);
  stepStealthAndFog(session.world);
  applyPowerGridDetection(session);
  stepFutureEra(session);
  stepWonders(session);
  if (tryGetCombatPathing(session.world) !== undefined) {
    stepHeroes(session.world);
    stepMercenaries(session.world);
  }
  discardDestroyedQueues(session);
  if (session.prologue) finishFirstWatchTick(session);
  else stepVictory(session);
  stepLobbyMatchRules(session);
  syncSessionQueuesToMatch(session);
  session.world.tick += 1;
}
