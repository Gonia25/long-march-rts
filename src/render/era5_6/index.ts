/**
 * Public Era V–VI render surface. The integrator calls
 * `registerEra56Archetypes(createArchetypeRegistry(), dataRegistry)` and then
 * builds InstancedMesh batches from the registered kits, using Wave 1
 * GraphicRimOutline materials for rim-light and team-color panels.
 */

export {
  createArchetypeRegistry,
  registerEra56Archetypes,
  era56UnitIds,
  era56MercenaryIds,
  era56BuildingIds,
  futureEraIndexes,
} from "./registry";
export { buildEra56UnitKit, buildEra56MercenaryKit } from "./units";
export { buildEra56BuildingKit } from "./buildings";
export { geometryTriangleCount, teamMaskCoverage, hasInstancingAttributes } from "./geometry";
export { CYBER_PALETTE } from "./palette";
export type {
  ArchetypeKit,
  ArchetypeRegistry,
  Era56DataSource,
  RegisteredArchetype,
  Era56UnitVisual,
  Era56BuildingVisual,
} from "./types";
