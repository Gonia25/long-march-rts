/**
 * Fog-of-war queries for the AI. Cloaked enemies stay hidden unless a
 * friendly detector aura covers them, even when the tile is Visible.
 */

import {
  fxAdd,
  fxDistSq,
  fxDistSqLessOrEqual,
  fxFromInt,
  type Fixed,
} from "../math/fixed";
import { tryGetCombatPathing } from "../pathing/session";
import { concealedFrom } from "../world/visibility";
import { EntityFlag, type SimWorld } from "../worldState";
import { buildingByTypeIndex, unitByTypeIndex } from "./content";
import {
  buildingDetectorRadiusFx,
  keenWatchBonusTilesFx,
  unitDetectorRadiusFx,
} from "./parseData";
import { fogCell, getAIRuntime } from "./runtime";
import { FOG_VISIBLE, type DetectorAura } from "./types";

export function tileOfFixed(value: Fixed): number {
  return value >> 16;
}

export function isTileVisibleToPlayer(world: SimWorld, playerId: number, x: Fixed, y: Fixed): boolean {
  const runtime = getAIRuntime(world);
  const grid = runtime.fogByPlayer[playerId];
  if (grid === undefined) return false;
  return fogCell(grid, tileOfFixed(x), tileOfFixed(y)) === FOG_VISIBLE;
}

export function collectDetectorAuras(world: SimWorld, playerId: number): DetectorAura[] {
  const runtime = getAIRuntime(world);
  const registry = runtime.registry;
  const researched = runtime.researchedTechs[playerId];
  const keen = researched?.has("tech_crucible_keen_watch") === true;
  const bonus = keen
    ? keenWatchBonusTilesFx(registry.technologiesById.get("tech_crucible_keen_watch"))
    : 0;
  const auras: DetectorAura[] = [];

  const entities = world.entities;
  for (let slot = 0; slot < entities.count; slot++) {
    if (entities.alive[slot] !== 1) continue;
    if (entities.owner[slot] !== playerId) continue;
    const unit = unitByTypeIndex(registry, entities.typeIndex[slot] ?? 0);
    if (unit === undefined) continue;
    const detectorRadius = unitDetectorRadiusFx(unit);
    if (detectorRadius === undefined) continue;
    auras.push({
      x: entities.posX[slot] ?? 0,
      y: entities.posY[slot] ?? 0,
      radiusTilesFx: bonus !== 0 ? fxAdd(detectorRadius, bonus) : detectorRadius,
    });
  }

  const buildings = world.buildings;
  for (let slot = 0; slot < buildings.count; slot++) {
    if (buildings.alive[slot] !== 1) continue;
    if (buildings.owner[slot] !== playerId) continue;
    if ((runtime.completedBuildings[slot] ?? 0) !== 1) continue;
    const def = buildingByTypeIndex(registry, buildings.typeIndex[slot] ?? 0);
    if (def === undefined) continue;
    const detectorRadius = buildingDetectorRadiusFx(def);
    if (detectorRadius === undefined) continue;
    auras.push({
      x: fxFromInt(buildings.tileX[slot] ?? 0),
      y: fxFromInt(buildings.tileY[slot] ?? 0),
      radiusTilesFx: bonus !== 0 ? fxAdd(detectorRadius, bonus) : detectorRadius,
    });
  }

  const bound = runtime.detectorsByPlayer[playerId];
  if (bound !== undefined) {
    for (const aura of bound) auras.push(aura);
  }
  return auras;
}

export function isInsideDetectorAura(x: Fixed, y: Fixed, auras: readonly DetectorAura[]): boolean {
  for (const aura of auras) {
    if (fxDistSqLessOrEqual(fxDistSq(x, y, aura.x, aura.y), aura.radiusTilesFx)) return true;
  }
  return false;
}

export function isEnemyUnitVisibleToAI(
  world: SimWorld,
  playerId: number,
  slot: number,
  auras: readonly DetectorAura[],
): boolean {
  const entities = world.entities;
  if (entities.alive[slot] !== 1) return false;
  if (entities.owner[slot] === playerId) return false;
  const x = entities.posX[slot] ?? 0;
  const y = entities.posY[slot] ?? 0;
  if (!isTileVisibleToPlayer(world, playerId, x, y)) return false;
  const cloaked = ((entities.stateFlags[slot] ?? 0) & EntityFlag.Stealthed) !== 0;
  // Standalone AI scenarios provide explicit auras. A live match uses
  // stamped detector coverage so a dark radar cannot reveal a unit.
  if (cloaked && tryGetCombatPathing(world)) return !concealedFrom(world, playerId, slot);
  if (cloaked && !isInsideDetectorAura(x, y, auras)) return false;
  return true;
}

export function isEnemyBuildingVisibleToAI(world: SimWorld, playerId: number, slot: number): boolean {
  const buildings = world.buildings;
  if (buildings.alive[slot] !== 1) return false;
  if (buildings.owner[slot] === playerId) return false;
  return isTileVisibleToPlayer(
    world,
    playerId,
    fxFromInt(buildings.tileX[slot] ?? 0),
    fxFromInt(buildings.tileY[slot] ?? 0),
  );
}
