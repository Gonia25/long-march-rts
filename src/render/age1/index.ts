/** Age 1 Hearth building archetypes, atlas material, and construction kits. */

export {
  AGE1_BUILDING_IDS,
  AGE1_HEARTH_SKIN_IDS,
  HOME_BASE_SMOKE_ANCHOR,
  age1ConstructionKey,
  age1DamagedKey,
  buildAge1BuildingKit,
  isAge1BuildingId,
  usesAge1BuildingVisual,
  usesAge1HearthSkin,
} from "./buildings";
export type { Age1BuildingId, Age1HearthSkinId, Age1VisualState } from "./buildings";
export { AGE1_ATLAS_URL, Age1AtlasTile, atlasRect } from "./atlas";
export { createAge1BuildingMaterial, loadAge1BuildingAtlas } from "./material";
export { teamMaskCoverage, triangleCount } from "./geometry";
