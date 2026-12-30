/** Public Wave 1 rendering + camera surface. */

export { IsometricRenderer } from "./IsometricRenderer";
export { IsometricCameraController } from "./IsometricCameraController";
export { catalogFromRegistry, cameraConfigFromControls, lodConfigFromCamera } from "./renderConfig";
export { lodTierForZoom, usesBillboardImpostors } from "./lod";
export {
  unitsInScreenRect,
  unitsInLasso,
  pointInRect,
  pointInPolygon,
  ndcToScreen,
  screenToNdc,
} from "./projection";
export {
  IPAD_PERF_BUDGET,
  DESKTOP_PERF_BUDGET,
  clampDpr,
  nextDynamicDpr,
  evaluatePerfBudget,
  assertPerfBudget,
} from "./perfBudget";
export {
  encodeRenderSnapshot,
  encodeDecodedSnapshot,
  decodeRenderSnapshot,
  SNAPSHOT_MAGIC,
  SNAPSHOT_VERSION,
} from "./snapshot";
export { createGraphicRimOutlineMaterial, createStealthTranslucentMaterial } from "./shaders";
export { TEAM_COLORS_HEX, STEALTH_ALPHA, TEAM_COLOR_COUNT } from "./teamColors";
export { buildUnitMesh, buildBuildingMesh, buildResourceMesh, teamMaskCoverage } from "./meshes";
export {
  buildAge1BuildingKit,
  createAge1BuildingMaterial,
  AGE1_BUILDING_IDS,
} from "./age1/index";
export { registerEra2Archetypes } from "./era2/index";
export { registerEra34Archetypes } from "./era3_4/index";
export { registerEra56Archetypes, createArchetypeRegistry } from "./era5_6/index";
export { VfxLayer } from "./vfx/index";
export { Age1UnitLayer, buildAge1UnitKit, isAge1RenderedUnit, selectAge1Clip } from "./age1/units/index";
export { Age1PropsLayer, buildAge1PropLayout, HearthFireLayer } from "./age1/props/index";
export { Age1Environment, buildSplatMaps, buildAge1EnvironmentLayout } from "./terrain/index";
export { LightingRig, ColorGrade } from "./lighting/index";
export type { TerrainMapView } from "./terrain/index";
export type {
  IsometricRendererOptions,
  CameraConfig,
  LodConfig,
  LodTier,
  PerfStats,
  RenderCatalog,
  RenderSnapshot,
  NdcPoint,
  ScreenPoint,
  ScreenRect,
  WorldTile,
  GraphicsQualityPreset,
  ArchitectureSetId,
} from "./types";
