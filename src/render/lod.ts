/**
 * Zoom-driven 3-tier LOD. Thresholds come from camera zoom bounds in
 * `/data/controls.json` plus BUILD_PLAN Close/Combat/Strategic bands.
 */

import type { LodConfig, LodTier } from "./types";

export function lodTierForZoom(zoomTiles: number, lod: LodConfig): LodTier {
  if (zoomTiles < lod.closeMaxTiles) return "close";
  if (zoomTiles < lod.combatMaxTiles) return "combat";
  return "strategic";
}

export function usesBillboardImpostors(zoomTiles: number, lod: LodConfig): boolean {
  return zoomTiles >= lod.impostorStartTiles;
}

export function lodTriangleScale(tier: LodTier): number {
  if (tier === "close") return 1;
  if (tier === "combat") return 0.45;
  return 0.08;
}
