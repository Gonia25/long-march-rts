import type {ScenarioDecoration} from "../../scenarioDecorations";
import type {ScenarioPaving} from "../../scenarioPaving";

/** Visual-only terrain view copied from the sim tile map. Never written back. */

export const TerrainId = {
  Grass: 0,
  Water: 1,
  Ford: 2,
  Forest: 3,
  Riverbank: 4,
} as const;

export interface TerrainMapView {
  readonly width: number;
  readonly height: number;
  readonly tiles: Uint8Array;
  readonly elevation: Uint8Array;
  readonly occupied: Uint8Array;
  /** Optional scenario-authored decoration, not an authoritative tile plane. */
  readonly authoredPaving?: ScenarioPaving;
  readonly authoredAge?: number;
  readonly authoredDecorations?:readonly ScenarioDecoration[];
}

export interface BuildingStamp {
  /** Visual doorway orientation in world space. */
  readonly yaw?: number;
  readonly centralHearth?: boolean;
  readonly tileX: number;
  readonly tileY: number;
  readonly footprintW: number;
  readonly footprintH: number;
}

export interface ScatterInstance {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly scale: number;
  readonly kind: number;
}

export interface DepletedWoodSite {
  readonly tileX: number;
  readonly tileY: number;
}

export interface Age1EnvironmentLayout {
  readonly leafyTrees: ScatterInstance[];
  readonly oakTrees: ScatterInstance[];
  readonly pineTrees: ScatterInstance[];
  readonly rocks: ScatterInstance[];
  readonly ferns: ScatterInstance[];
  readonly grassClumps: ScatterInstance[];
  readonly reeds: ScatterInstance[];
  readonly stumps: ScatterInstance[];
}

export interface SplatMaps {
  readonly width: number;
  readonly height: number;
  /** RGBA: grass, lush grass, dirt, worn path */
  readonly splat0: Uint8Array;
  /** RGBA: rock, mud/riverbank, water, baked AO */
  readonly splat1: Uint8Array;
  /** Height in 0–255, water slightly below land */
  readonly heightMap: Uint8Array;
}
