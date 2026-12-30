/**
 * Scenario / map editor JSON import-export.
 * Terrain, resources, starts, and visual triggers live in shareable files.
 */

import type { DataRegistry } from "../data/registry";
import { generateMap, type GeneratedMap } from "../world/maps/index";
import { Terrain, createEmptyTileMap, setTerrain, tileIndex } from "../world/tileMap";

export const SCENARIO_FORMAT = "long-march-scenario";
export const SCENARIO_VERSION = 1;

export type ScenarioTriggerWhen = "timer" | "unitEntersArea" | "buildingDestroyed" | "ageReached";
export type ScenarioTriggerThen = "spawn" | "reveal" | "victory" | "defeat" | "dialogue";

export interface ScenarioTrigger {
  id: string;
  when: ScenarioTriggerWhen;
  then: ScenarioTriggerThen;
  tick?: number;
  tileX?: number;
  tileY?: number;
  radius?: number;
  playerId?: number;
  age?: number;
  text?: string;
}

export interface ScenarioFile {
  format: typeof SCENARIO_FORMAT;
  version: number;
  name: string;
  seed: number;
  sizeId: string;
  typeId: string;
  width: number;
  height: number;
  tiles: number[];
  elevation: number[];
  starts: Array<{ playerId: number; tileX: number; tileY: number }>;
  sites: Array<{ resourceId: string; tileX: number; tileY: number; remaining: number; kind: string }>;
  triggers: ScenarioTrigger[];
}

export function scenarioFromGenerated(name: string, generated: GeneratedMap, triggers: ScenarioTrigger[] = []): ScenarioFile {
  return {
    format: SCENARIO_FORMAT,
    version: SCENARIO_VERSION,
    name,
    seed: generated.seed,
    sizeId: generated.sizeId,
    typeId: generated.typeId,
    width: generated.width,
    height: generated.height,
    tiles: Array.from(generated.map.tiles),
    elevation: Array.from(generated.map.elevation),
    starts: generated.starts.map((s) => ({ ...s })),
    sites: generated.sites.map((s) => ({
      resourceId: s.resourceId,
      tileX: s.tileX,
      tileY: s.tileY,
      remaining: s.remaining,
      kind: s.kind,
    })),
    triggers,
  };
}

export function exportScenarioJson(scenario: ScenarioFile): string {
  return JSON.stringify(scenario);
}

export function importScenarioJson(text: string): ScenarioFile {
  const raw = JSON.parse(text) as Partial<ScenarioFile>;
  if (raw.format !== SCENARIO_FORMAT) throw new Error("Not a Long March scenario");
  if (raw.version !== SCENARIO_VERSION) throw new Error(`Unsupported scenario version ${String(raw.version)}`);
  if (!Array.isArray(raw.tiles) || !Array.isArray(raw.elevation)) throw new Error("Scenario is missing terrain");
  return {
    format: SCENARIO_FORMAT,
    version: SCENARIO_VERSION,
    name: raw.name ?? "Untitled",
    seed: raw.seed ?? 0,
    sizeId: raw.sizeId ?? "",
    typeId: raw.typeId ?? "",
    width: raw.width ?? 0,
    height: raw.height ?? 0,
    tiles: raw.tiles,
    elevation: raw.elevation,
    starts: raw.starts ?? [],
    sites: raw.sites ?? [],
    triggers: raw.triggers ?? [],
  };
}

export function paintScenarioTerrain(
  scenario: ScenarioFile,
  tileX: number,
  tileY: number,
  terrain: number,
): void {
  if (tileX < 0 || tileY < 0 || tileX >= scenario.width || tileY >= scenario.height) return;
  scenario.tiles[tileY * scenario.width + tileX] = terrain;
}

export function generatedFromScenario(scenario: ScenarioFile, registry: DataRegistry): GeneratedMap {
  const map = createEmptyTileMap(scenario.width, scenario.height);
  for (let y = 0; y < scenario.height; y++) {
    for (let x = 0; x < scenario.width; x++) {
      const i = tileIndex(map, x, y);
      setTerrain(map, x, y, scenario.tiles[i] ?? Terrain.Grass);
      map.elevation[i] = scenario.elevation[i] ?? 1;
    }
  }
  const wood = registry.resources.types.find((t) => t.id === "wood");
  const woodRemaining = new Uint16Array(scenario.width * scenario.height);
  if (wood !== undefined) {
    for (let i = 0; i < scenario.tiles.length; i++) {
      if ((scenario.tiles[i] ?? 0) === Terrain.Forest) woodRemaining[i] = wood.site_capacity;
    }
  }
  return {
    seed: scenario.seed,
    sizeId: scenario.sizeId,
    typeId: scenario.typeId,
    width: scenario.width,
    height: scenario.height,
    map,
    woodRemaining,
    sites: scenario.sites.map((site) => ({
      resourceId: site.resourceId,
      resourceIndex: Math.max(0, registry.resources.types.findIndex((t) => t.id === site.resourceId)),
      tileX: site.tileX,
      tileY: site.tileY,
      remaining: site.remaining,
      kind: (site.kind as GeneratedMap["sites"][number]["kind"]) ?? "forage",
    })),
    aquiferNodes: scenario.sites
      .filter((site) => site.kind === "aquifer")
      .map((site) => ({ tileX: site.tileX, tileY: site.tileY })),
    starts: scenario.starts.map((s) => ({ ...s })),
    fordTiles: [],
  };
}

export function createScenarioFromMap(
  registry: DataRegistry,
  seed: number,
  sizeId: string,
  typeId: string,
  playerCount: number,
  name = "Custom Scenario",
): ScenarioFile {
  const generated = generateMap(seed, registry, { sizeId, typeId, playerCount });
  return scenarioFromGenerated(name, generated);
}
