/**
 * Scenario / map editor JSON import-export.
 * Terrain, resources, starts, and visual triggers live in shareable files.
 */

import {readScenarioDecorations,type ScenarioDecoration} from "../../scenarioDecorations";
import {readScenarioActors,type ScenarioActor} from "../../scenarioActors";
import {isTerrainThemeChoice,type TerrainThemeChoice} from "../../terrainThemes";
import {readScenarioPaving,type ScenarioPaving} from "../../scenarioPaving";
import type { DataRegistry } from "../data/registry";
import { generateMap, type GeneratedMap } from "../world/maps/index";
import { Terrain, createEmptyTileMap, setTerrain, tileIndex } from "../world/tileMap";

export const SCENARIO_FORMAT = "long-march-scenario";
export const SCENARIO_VERSION = 1;
// The largest built-in map is 256×256. Imported editor maps must fit the
// same simulation envelope, not allocate arbitrary dimensions from JSON.
const MAX_SCENARIO_SIDE = 256;
function validTerrainDimensions(width:number|undefined,height:number|undefined): width is number {
  return Number.isInteger(width) && width! >= 4 && width! <= MAX_SCENARIO_SIDE &&
    Number.isInteger(height) && height! >= 4 && height! <= MAX_SCENARIO_SIDE;
}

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
  /** Optional visual authoring layer; deliberately absent from the native tile map. */
  paving?: ScenarioPaving;
  /** Optional explicit initial age. Absent scenarios retain v1 defaults. */
  startAge?:number;
  /** Optional per-map landscape art; never changes terrain simulation. */
  terrainTheme?:TerrainThemeChoice;
  /** Optional native starting actors placed in the Scenario Editor. */
  actors?:ScenarioActor[];
  decorations?:ScenarioDecoration[];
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
  if (raw.format !== SCENARIO_FORMAT) throw new Error("Not an 18,000 scenario");
  if (raw.version !== SCENARIO_VERSION) throw new Error(`Unsupported scenario version ${String(raw.version)}`);
  if (!validTerrainDimensions(raw.width,raw.height)) throw new Error("Invalid scenario dimensions");
  const area=raw.width * raw.height!;
  if (!Array.isArray(raw.tiles) || raw.tiles.length !== area ||
      raw.tiles.some(t=>!Number.isInteger(t)||t<Terrain.Grass||t>Terrain.Riverbank) ||
      !Array.isArray(raw.elevation) || raw.elevation.length !== area ||
      raw.elevation.some(e=>!Number.isInteger(e)||e<0||e>255)) throw new Error("Invalid scenario terrain");
  if ((raw.starts!==undefined && !Array.isArray(raw.starts)) ||
      (raw.sites!==undefined && !Array.isArray(raw.sites)) ||
      (raw.triggers!==undefined && !Array.isArray(raw.triggers))) throw new Error("Invalid scenario contents");
  const paving=readScenarioPaving(raw.paving,raw.width!,raw.height!);
  const actors=readScenarioActors(raw.actors,raw.width!,raw.height!);
  const decorations=readScenarioDecorations(raw.decorations,raw.width!,raw.height!);
  if(raw.terrainTheme!==undefined&&!isTerrainThemeChoice(raw.terrainTheme))throw new Error("Unknown scenario landscape style");
  if(raw.startAge!==undefined&&(!Number.isInteger(raw.startAge)||raw.startAge<1||raw.startAge>18))
    throw new Error("Scenario starting age must be a whole number from 1 to 18");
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
    ...(paving===undefined?{}:{paving}),
    ...(raw.startAge===undefined?{}:{startAge:raw.startAge}),
    ...(raw.terrainTheme===undefined?{}:{terrainTheme:raw.terrainTheme}),
    ...(actors===undefined?{}:{actors}),
    ...(decorations===undefined?{}:{decorations}),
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
  if (!validTerrainDimensions(scenario.width,scenario.height) ||
      scenario.tiles.length !== scenario.width * scenario.height ||
      scenario.elevation.length !== scenario.width * scenario.height) throw new Error("Invalid scenario terrain");
  const map = createEmptyTileMap(scenario.width, scenario.height);
  const fordTiles: GeneratedMap["fordTiles"] = [];
  for (let y = 0; y < scenario.height; y++) {
    for (let x = 0; x < scenario.width; x++) {
      const i = tileIndex(map, x, y);
      setTerrain(map, x, y, scenario.tiles[i] ?? Terrain.Grass);
      map.elevation[i] = scenario.elevation[i] ?? 1;
      if (map.tiles[i] === Terrain.Ford) fordTiles.push({tileX:x,tileY:y});
    }
  }
  const wood = registry.resources.types.find((t) => t.id === "wood");
  const woodRemaining = new Uint16Array(scenario.width * scenario.height);
  if (wood !== undefined) {
    for (let i = 0; i < scenario.tiles.length; i++) {
      if ((scenario.tiles[i] ?? 0) === Terrain.Forest) {
        woodRemaining[i] = wood.site_capacity;
        map.occupied[i] = 1;
      }
    }
  }
  // Scenario JSON intentionally omits the derived occupancy plane. Rebuild
  // it from timber and deposits just as a map script does. Aquifers are
  // underground and remain unoccupied so a well can be constructed there.
  const sites = scenario.sites.map((site) => {
    const resourceIndex = registry.resources.types.findIndex(t=>t.id===site.resourceId);
    if (!Number.isInteger(site.tileX)||!Number.isInteger(site.tileY)||
        site.tileX<0||site.tileX>=map.width||site.tileY<0||site.tileY>=map.height||
        resourceIndex<0||!Number.isInteger(site.remaining)||site.remaining<0||site.remaining>0x7fffffff)
      throw new Error("Invalid scenario resource site");
    const i=tileIndex(map,site.tileX,site.tileY);
    // The scenario editor also supports individually placing a wood node
    // on a dry tile. A new node must begin as actual timber, not a resource
    // marker in an invisible cell that disappears after the first log.
    if (site.kind==="wood" && wood && map.tiles[i]!==Terrain.Forest) {
      if (map.tiles[i]===Terrain.Water || map.tiles[i]===Terrain.Ford) throw new Error("Wood requires dry terrain");
      map.tiles[i]=Terrain.Forest;
      woodRemaining[i]=Math.min(wood.site_capacity,site.remaining);
    }
    if (site.kind!=="aquifer") map.occupied[i]=1;
    return {
      resourceId:site.resourceId, resourceIndex, tileX:site.tileX,tileY:site.tileY,
      remaining:site.remaining,
      kind:(site.kind as GeneratedMap["sites"][number]["kind"]) ?? "forage",
    };
  });
  return {
    seed: scenario.seed,
    sizeId: scenario.sizeId,
    typeId: scenario.typeId,
    width: scenario.width,
    height: scenario.height,
    map,
    woodRemaining,
    sites,
    aquiferNodes: scenario.sites
      .filter((site) => site.kind === "aquifer")
      .map((site) => ({ tileX: site.tileX, tileY: site.tileY })),
    starts: scenario.starts.map((s) => ({ ...s })),
    fordTiles,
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
