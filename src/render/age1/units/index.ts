/** Age 1 unit kits, VAT animation, and instanced layer. */

export { Age1Clip, AGE1_CLIPS, AGE1_CLIP_COUNT, AGE1_FRAMES_PER_CLIP } from "./clips";
export { packEntityAnimWord, unpackEntityAnimWord, ANIM_BIT_MOVING, ANIM_BIT_ATTACKING, ANIM_BIT_HIT } from "./animState";
export { selectAge1Clip } from "./selectAnim";
export { buildAge1UnitKit, isAge1RenderedUnit, AGE1_UNIT_IDS, teamMaskCoverageAge1 } from "./meshes";
export { bakeVat, sampleVatPosition } from "./bake";
export { Age1UnitLayer } from "./layer";
