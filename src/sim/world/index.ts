/** Wave 1C public surface: map generation, placement, and economy session. */

export { SIM_TICK_HZ } from "./clock";
export {
  generateRiverValleyMap,
  type GeneratedRiverValleyMap,
  type GeneratedSite,
  type RiverValleyOptions,
} from "./riverValley";
export {
  Terrain,
  createEmptyTileMap,
  terrainAt,
  type TileMap,
} from "./tileMap";
export {
  createEconomySession,
  applyGeneratedMap,
  applyStandardStart,
  type EconomySession,
  type CreateEconomySessionOptions,
  OrderKind,
  SiteKind,
} from "./session";
export {
  validateBuildingPlacement,
  traceWallSegment,
  placeBuildingFoundation,
  placeWallLine,
  beginMultiBuild,
  queueMultiBuildSpot,
  confirmMultiBuild,
  cancelMultiBuild,
  type PlacementResult,
  type TilePoint,
} from "./placement";
export { stepGather, assignGather, computeDeliveredLoad, setBuildingPopulated } from "../systems/gather";
export { stepProduction, assignBuild, enqueueTrain } from "../systems/production";
export { stepAgeUp, beginAgeUp, canAgeUp, countBuildingsOfAge } from "../systems/ageUp";
export { stepTech, beginResearch, canResearch, age1to3CopperFoodEcoTechs } from "../systems/tech";
export { stepVictory } from "../systems/victory";
