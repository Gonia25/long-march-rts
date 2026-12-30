/**
 * Loads camera, LOD, architecture, and catalog data from `/data/*.json`.
 * Render-engine budgets that are not gameplay values come from BUILD_PLAN.md.
 */

import type { DataRegistry } from "../sim/data/registry";
import type {
  ArchitectureSetId,
  CameraConfig,
  GraphicsQualityPreset,
  LodConfig,
  PerfBudgetConfig,
  RenderCatalog,
  RenderCatalogBuilding,
  RenderCatalogResource,
  RenderCatalogUnit,
} from "./types";

const ARCHITECTURE_SETS: readonly ArchitectureSetId[] = [
  "Hearth-Timber",
  "Ashlar-Imperial",
  "Steppe-Nomad",
  "Maritime-Brass",
  "Obsidian-Industrial",
  "Luminous-Cyber",
];

/**
 * BUILD_PLAN §2 LOD bands. Zoom min/default/max themselves are read from
 * `controls.json`; these interior split points are the documented render tiers.
 */
const LOD_CLOSE_MAX_TILES = 30;
const LOD_COMBAT_MAX_TILES = 55;
const LOD_IMPOSTOR_START_TILES = 55;

/** BUILD_PLAN §2 iPad 60 FPS budgets (engine limits, not gameplay stats). */
export const IPAD_PERF_BUDGET: PerfBudgetConfig = {
  maxDrawCalls: 120,
  maxVisibleTriangles: 180_000,
  maxTextureVramMb: 128,
  shadowMapSize: 1024,
  dprCap: 1.5,
  dprFloor: 1.0,
  frameTimeThrottleMs: 18,
};

export const DESKTOP_PERF_BUDGET: PerfBudgetConfig = {
  maxDrawCalls: 220,
  maxVisibleTriangles: 450_000,
  maxTextureVramMb: 256,
  shadowMapSize: 2048,
  dprCap: 2.0,
  dprFloor: 1.0,
  frameTimeThrottleMs: 18,
};

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`Expected object at ${label}`);
  }
  return value as Record<string, unknown>;
}

function asNumber(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`Expected number at ${label}`);
  }
  return value;
}

export function cameraConfigFromControls(controls: Record<string, unknown>): CameraConfig {
  const camera = asRecord(controls.camera, "controls.camera");
  return {
    pitchDeg: asNumber(camera.pitch_deg, "controls.camera.pitch_deg"),
    zoomMinTiles: asNumber(camera.zoom_min_tiles, "controls.camera.zoom_min_tiles"),
    zoomDefaultTiles: asNumber(camera.zoom_default_tiles, "controls.camera.zoom_default_tiles"),
    zoomMaxTiles: asNumber(camera.zoom_max_tiles, "controls.camera.zoom_max_tiles"),
  };
}

export function lodConfigFromCamera(camera: CameraConfig): LodConfig {
  return {
    closeMinTiles: camera.zoomMinTiles,
    closeMaxTiles: LOD_CLOSE_MAX_TILES,
    combatMaxTiles: LOD_COMBAT_MAX_TILES,
    strategicMaxTiles: camera.zoomMaxTiles,
    impostorStartTiles: LOD_IMPOSTOR_START_TILES,
  };
}

export function parseFootprint(footprint: string): { w: number; h: number } {
  const match = /^(\d+)x(\d+)$/.exec(footprint);
  if (match === null || match[1] === undefined || match[2] === undefined) {
    throw new Error(`Invalid building footprint: ${footprint}`);
  }
  return { w: Number(match[1]), h: Number(match[2]) };
}

export function isArchitectureSetId(value: string): value is ArchitectureSetId {
  return (ARCHITECTURE_SETS as readonly string[]).includes(value);
}

export function catalogFromRegistry(registry: DataRegistry): RenderCatalog {
  const camera = cameraConfigFromControls(registry.controls);
  const units: RenderCatalogUnit[] = registry.units.map((unit) => ({
    id: unit.id,
    age: unit.age,
    pop: unit.pop,
    role: unit.role,
  }));
  const buildings: RenderCatalogBuilding[] = registry.buildings.map((building) => {
    const footprint = parseFootprint(building.footprint);
    return {
      id: building.id,
      age: building.age,
      footprintW: footprint.w,
      footprintH: footprint.h,
      category: building.category,
    };
  });
  const resources: RenderCatalogResource[] = registry.resources.types.map((resource) => ({
    id: resource.id,
    colorHex: resource.color_hex,
    siteCapacity: resource.site_capacity,
  }));
  const architectureSets = [
    ...new Set(
      registry.civilizations.map((civ) => {
        if (!isArchitectureSetId(civ.architecture_set)) {
          throw new Error(`Unknown architecture set: ${civ.architecture_set}`);
        }
        return civ.architecture_set;
      }),
    ),
  ];
  return {
    camera,
    lod: lodConfigFromCamera(camera),
    units,
    buildings,
    resources,
    architectureSets,
    unitIdByTypeIndex: [...registry.units.map((unit) => unit.id), ...registry.mercenaries.map((merc) => merc.id)],
    buildingIdByTypeIndex: registry.buildings.map((building) => building.id),
  };
}

export function budgetForQuality(quality: GraphicsQualityPreset): PerfBudgetConfig {
  if (quality === "high") return DESKTOP_PERF_BUDGET;
  if (quality === "low") {
    return { ...IPAD_PERF_BUDGET, dprCap: 1.0, shadowMapSize: 0 };
  }
  if (quality === "medium") return IPAD_PERF_BUDGET;
  return IPAD_PERF_BUDGET;
}

export function detectDefaultQuality(): GraphicsQualityPreset {
  if (typeof navigator === "undefined") return "medium";
  const ua = navigator.userAgent;
  const iPad = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return iPad ? "auto_ipad" : "high";
}

export { ARCHITECTURE_SETS };
