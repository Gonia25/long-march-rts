/**
 * Luminous-Cyber presentation palette for Era V–VI.
 * Colors are art direction, not gameplay values. Matches Wave 1
 * `Luminous-Cyber` architecture swatches in `src/render/meshes.ts`.
 */

export const CYBER_PALETTE = {
  hull: 0xd8e4ea,
  hullDark: 0x8aa0aa,
  armor: 0x3a4a54,
  armorDeep: 0x1c2830,
  roof: 0x3a6d88,
  trim: 0x7ad0e0,
  accent: 0x4ad0c8,
  energy: 0x6ef0ff,
  plasma: 0xb48cff,
  singularity: 0x7a5cff,
  warning: 0xe8a040,
  ground: 0x6a7c84,
  glass: 0x9ad8e8,
  carbon: 0x2a343c,
  ceramic: 0xc8d4dc,
} as const;

export type CyberPalette = typeof CYBER_PALETTE;
