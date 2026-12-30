export { stepAIOpponent, aiDifficultyIncomeMultiplierFx, DIRECTOR_STAGGER_TICKS } from "./stepAIOpponent";
export { bindAIRuntime, getAIRuntime, createEmptyRuntime, defaultMapSize, createFogGrid } from "./runtime";
export { perceiveWorld } from "./perception";
export { collectDetectorAuras, isEnemyUnitVisibleToAI } from "./fog";
export { chooseCounterUnit, scoreUnitAgainstScouted } from "./counterCompDirector";
export { parseDifficultyTable, difficultyFromUnknown } from "./parseData";
export {
  unitTypeIndex,
  buildingTypeIndex,
  mercenaryTypeIndex,
} from "./content";
export {
  createHeadlessMatch,
  stepHeadlessMatch,
  runHeadlessSeconds,
  spawnEnemyUnit,
  spawnFriendlyUnit,
  completeBuildingNearHome,
  HEADLESS_TICKS_PER_SECOND,
} from "./headlessSim";
export type { HeadlessMatch } from "./headlessSim";
export type { AIDifficulty, AIRuntime, FogGrid, AIPerception, ScoutedEnemy } from "./types";
export { FOG_UNEXPLORED, FOG_SHROUD, FOG_VISIBLE } from "./types";
