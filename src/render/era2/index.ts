/** Public Era II art surface for the Milestone 2 integrator. */

export { registerEra2Archetypes, createEra2ArchetypeRegistry, Era2ArchetypeRegistry } from "./registry";
export type { Era2ArchetypeSink, Era2UnitArchetype, Era2BuildingArchetype } from "./registry";
export { loadEra2VisualData, detectionRadiusTiles, heroAuraRadiusTiles, ERA2_INDEX } from "./visualData";
export type { Era2VisualData } from "./visualData";
export { buildEra2UnitMesh, ERA2_UNIT_MESH_IDS } from "./unitMeshes";
export { buildEra2BuildingMesh, ERA2_BUILDING_MESH_IDS } from "./buildingMeshes";
export {
  Era2OverlayLayer,
  createEra2StealthMaterial,
  moralePipOffsets,
  MORALE_PIP_COLOR,
} from "./overlays";
export { Era2ArmyBatcher } from "./batcher";
export type { SceneUnit, SceneBuilding, SceneResource, DrawCallReport } from "./batcher";
export { triangleCount, teamMaskCoverage } from "./geometry";
