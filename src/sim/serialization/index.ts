/** Wave 4 save/load, replays, campaign catalog, scenario editor, and statistics. */

export {
  SAVE_JSON_FORMAT,
  SAVE_JSON_VERSION,
  saveWorldBinary,
  loadWorldBinary,
  saveWorldJson,
  parseJsonSave,
  loadWorldJson,
  restoreWorldFromBinary,
  restoreWorldFromJson,
  type JsonSaveGame,
} from "./saveLoad";
export {
  REPLAY_MAGIC,
  REPLAY_VERSION,
  REPLAY_SPEEDS,
  REPLAY_BUDGET_BYTES_PER_HOUR,
  encodeReplay,
  decodeReplay,
  ReplayRecorder,
  ReplayPlayer,
  recordHeadlessMatch,
  playReplay,
  replayByteBudgetForSeconds,
  type ReplayHeader,
  type RecordedReplay,
  type ReplaySpeed,
  type RecordedMatchResult,
} from "./replay";
export {
  parseLobbySettings,
  clampAgeBracket,
  defaultSkirmishLobbyConfig,
  occupiedPlayerCount,
  type ParsedLobbySettings,
  type SkirmishLobbyConfig,
  type SkirmishSlotConfig,
} from "./lobbySettings";
export { loadCampaignCatalog, diplomacyCatalog, type CampaignCatalog } from "./campaign";
export {
  SCENARIO_FORMAT,
  scenarioFromGenerated,
  exportScenarioJson,
  importScenarioJson,
  paintScenarioTerrain,
  generatedFromScenario,
  createScenarioFromMap,
  type ScenarioFile,
  type ScenarioTrigger,
} from "./scenario";
export {
  collectMatchStatistics,
  sampleTimelinePoint,
  statsScreenPayload,
  type MatchStatistics,
  type MatchStatRow,
} from "./stats";
export {
  applyLobbyMatchSetup,
  applyTribute,
  calamitiesEnabled,
  wondersAllowed,
  setPlayerStance,
  bindScenarioTriggers,
  arePlayersHostile,
  arePlayersAllied,
  bindLobbyMatch,
  endAgeReached,
  getLobbyMatch,
  lobbyConfigFromSetup,
  lobbyTickIntervalMs,
  playerCountFromLobby,
  processTributeCommands,
  stanceBetween,
  stepLobbyMatchRules,
  type LobbyMatchState,
} from "./matchRules";
