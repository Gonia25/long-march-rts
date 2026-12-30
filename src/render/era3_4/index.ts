/** Public Era III–IV render surface for the integrator. */

export { registerEra34Archetypes, buildEra34Catalog, Era34ArchetypeRegistry, resolveEra34Id } from "./registry";
export { Era34RenderLayer } from "./layer";
export { buildCombinedEra34Battle } from "./battle";
export {
  ERA34_PROMPT_ALIASES,
  powerGridFromRegistry,
  siloFromRegistry,
  era34AgeBounds,
  isEra34Age,
} from "./data";
export { airAltitudeForUnit, airShadowScale } from "./airLayer";
export { wakeLengthForSpeed } from "./navalWakes";
export { buildEra34UnitKit, buildEra34BuildingKit, buildEra34MercKit } from "./meshes";
export type {
  Era34Catalog,
  Era34ArchetypeSink,
  Era34UnitArchetype,
  Era34BuildingArchetype,
  Era34MercenaryArchetype,
  Era34BattleFrame,
  Era34DrawStats,
  Era34PowerGridDef,
  Era34SiloDef,
} from "./types";
