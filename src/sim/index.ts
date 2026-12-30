/** Public Wave 0 simulation surface for later agents. */

export {
  SCALE,
  FX_SHIFT,
  FX_ZERO,
  FX_ONE,
  FX_HALF,
  FX_PI,
  FX_HALF_PI,
  FX_TWO_PI,
  fxFromInt,
  fxFromJsonNumber,
  fxToInt,
  fxFloorToInt,
  fxAdd,
  fxSub,
  fxMul,
  fxDiv,
  fxAbs,
  fxMin,
  fxMax,
  fxDistSq,
  fxSqrtInt,
  fxAtan2,
  fxDistSqLessOrEqual,
  DeterministicRng,
  createFnv1a64,
  fnv1a64,
  formatSimStateHash64,
} from "./math/index";
export type { Fixed, SimStateHash64 } from "./math/index";

export { DataRegistry, DataValidationError, DATA_FILE_NAMES } from "./data/index";
export type { DataRegistryCounts, JsonReader } from "./data/index";

export type {
  PlayerCommand,
  PlayerCommandType,
  MoveCommand,
  AttackCommand,
  AttackMoveCommand,
  GatherCommand,
  BuildCommand,
  RepairCommand,
  PopulateCommand,
  StopCommand,
  HoldPositionCommand,
  TrainCommand,
  ResearchCommand,
  AgeUpCommand,
  RallyCommand,
  StanceCommand,
  EntityKind,
  UnitStance,
} from "./types";

export {
  SIM_WORLD_CAPACITY,
  COMMAND_QUEUE_CAPACITY,
  MAX_PLAYERS,
  RESOURCE_CHANNEL_COUNT,
  EntityFlag,
  createSimWorld,
  spawnEntity,
  despawnEntity,
  spawnBuilding,
  spawnResourceSite,
  setPlayerStock,
  getPlayerStock,
  enqueueCommand,
  computeSimStateHash64,
} from "./worldState";
export type {
  SimWorld,
  EntitySoA,
  BuildingSoA,
  ResourceSiteSoA,
  PlayerSoA,
  CommandQueue,
  CreateSimWorldOptions,
} from "./worldState";
