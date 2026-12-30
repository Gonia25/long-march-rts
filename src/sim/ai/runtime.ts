/**
 * Per-world AI runtime binding.
 * Wave 1B/1C fog and economy systems are not on SimWorld yet, so the AI
 * reads fog, detectors, and research state through this additive adapter.
 */

import type { DataRegistry } from "../data/registry";
import type { SimWorld } from "../worldState";
import { SIM_WORLD_CAPACITY } from "../worldState";
import type { AIRuntime, DetectorAura, FogGrid } from "./types";
import { FOG_UNEXPLORED } from "./types";

const runtimeByWorld = new WeakMap<SimWorld, AIRuntime>();

type WorldWithAI = SimWorld & { aiRuntime?: AIRuntime };

export function createFogGrid(width: number, height: number): FogGrid {
  return {
    width,
    height,
    cells: new Uint8Array(width * height),
  };
}

export function createEmptyRuntime(
  registry: DataRegistry,
  playerCount: number,
  mapWidth: number,
  mapHeight: number,
): AIRuntime {
  const fogByPlayer: FogGrid[] = [];
  const detectorsByPlayer: DetectorAura[][] = [];
  const researchedTechs: Set<string>[] = [];
  for (let p = 0; p < playerCount; p++) {
    fogByPlayer.push(createFogGrid(mapWidth, mapHeight));
    detectorsByPlayer.push([]);
    researchedTechs.push(new Set());
  }
  return {
    registry,
    mapWidth,
    mapHeight,
    fogByPlayer,
    detectorsByPlayer,
    researchedTechs,
    completedBuildings: new Uint8Array(SIM_WORLD_CAPACITY),
    populatedCivilians: new Uint8Array(SIM_WORLD_CAPACITY),
    ageUpInProgress: new Uint8Array(playerCount),
  };
}

export function bindAIRuntime(world: SimWorld, runtime: AIRuntime): void {
  runtimeByWorld.set(world, runtime);
  (world as WorldWithAI).aiRuntime = runtime;
}

export function getAIRuntime(world: SimWorld): AIRuntime {
  const runtime = (world as WorldWithAI).aiRuntime ?? runtimeByWorld.get(world);
  if (runtime === undefined) {
    throw new Error("AI runtime is not bound; call bindAIRuntime(world, runtime) first");
  }
  return runtime;
}

export function tryGetAIRuntime(world: SimWorld): AIRuntime | undefined {
  return (world as WorldWithAI).aiRuntime ?? runtimeByWorld.get(world);
}

export function fogCell(grid: FogGrid, tileX: number, tileY: number): number {
  if (tileX < 0 || tileY < 0 || tileX >= grid.width || tileY >= grid.height) {
    return FOG_UNEXPLORED;
  }
  return grid.cells[tileY * grid.width + tileX] ?? FOG_UNEXPLORED;
}

export function setFogCell(grid: FogGrid, tileX: number, tileY: number, value: number): void {
  if (tileX < 0 || tileY < 0 || tileX >= grid.width || tileY >= grid.height) return;
  grid.cells[tileY * grid.width + tileX] = value;
}

export function defaultMapSize(registry: DataRegistry): { width: number; height: number } {
  const tiny = registry.maps.sizes.find((s) => s.id === "tiny") ?? registry.maps.sizes[0];
  if (tiny === undefined) {
    throw new Error("maps.json has no sizes");
  }
  return { width: tiny.width_tiles, height: tiny.height_tiles };
}
