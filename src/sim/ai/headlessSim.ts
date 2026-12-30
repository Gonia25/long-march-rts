/**
 * Headless match harness for AI tests, backed by the real deterministic sim.
 */

import type { DataRegistry } from "../data/registry";
import { fxFromInt } from "../math/fixed";
import type { PlayerCommand } from "../types";
import { EntityFlag, spawnBuilding, spawnEntity, type SimWorld } from "../worldState";
import { buildingTypeIndex, parseFootprint, unitTypeIndex } from "../world/dataAccess";
import { markOccupiedRect } from "../world/tileMap";
import {
  createDawnRuntime,
  stepDawnRuntime,
  SIM_TICK_HZ,
  type DawnRuntime,
} from "../simWorker";
import { bindAIRuntime, getAIRuntime } from "./runtime";
import { fogPlane } from "../world/matchState";
import { stepAIOpponent } from "./stepAIOpponent";
import type { AIDifficulty, AIRuntime } from "./types";
import { stepStealthAndFog } from "../systems/stealth";

export const HEADLESS_TICKS_PER_SECOND = SIM_TICK_HZ;

export interface HeadlessMatch {
  world: SimWorld;
  registry: DataRegistry;
  runtime: AIRuntime;
  dawn: DawnRuntime;
  lastCommands: PlayerCommand[];
}

function secondsToTicks(seconds: number): number {
  return seconds * HEADLESS_TICKS_PER_SECOND;
}

export function createHeadlessMatch(registry: DataRegistry, seed = 0xa11e): HeadlessMatch {
  const dawn = createDawnRuntime(registry, seed, 2, { seed, mapSize: "tiny", mapType: "river_valley" });
  bindAIRuntime(dawn.world, dawn.ai);
  stepStealthAndFog(dawn.world);
  const matchFog: HeadlessMatch = {
    world: dawn.world,
    registry,
    runtime: dawn.ai,
    dawn,
    lastCommands: [],
  };
  syncAiFog(matchFog);
  return {
    world: dawn.world,
    registry,
    runtime: dawn.ai,
    dawn,
    lastCommands: [],
  };
}

export function stepHeadlessMatch(match: HeadlessMatch, difficulty: AIDifficulty = "normal"): PlayerCommand[] {
  const commands = stepAIOpponent(match.world, 0, difficulty);
  match.lastCommands = commands;
  for (const command of commands) {
    match.world.commandQueue.commands.push(command);
  }
  match.world.commandQueue.count = match.world.commandQueue.commands.length;
  stepDawnRuntime(match.dawn, "none", difficulty);
  return commands;
}

export function runHeadlessSeconds(
  match: HeadlessMatch,
  seconds: number,
  difficulty: AIDifficulty = "normal",
): void {
  const ticks = secondsToTicks(seconds);
  for (let i = 0; i < ticks; i++) stepHeadlessMatch(match, difficulty);
}

function spawnOwnedUnit(
  match: HeadlessMatch,
  playerId: number,
  unitId: string,
  tileX: number,
  tileY: number,
): number {
  const unit = match.registry.unitsById.get(unitId);
  const merc = unit === undefined ? match.registry.mercenariesById.get(unitId) : undefined;
  const hp = unit?.hp ?? merc?.hp;
  if (hp === undefined) throw new Error(`missing unit ${unitId}`);
  const typeIndex =
    unit !== undefined
      ? unitTypeIndex(match.registry, unitId)
      : match.registry.units.length + match.registry.mercenaries.findIndex((m) => m.id === unitId);
  return spawnEntity(match.world, {
    owner: playerId,
    typeIndex,
    kind: merc !== undefined ? 1 : 0,
    x: fxFromInt(tileX),
    y: fxFromInt(tileY),
    facing: 0,
    hp,
  });
}

export function spawnFriendlyUnit(
  match: HeadlessMatch,
  unitId: string,
  tileX: number,
  tileY: number,
): number {
  const slot = spawnOwnedUnit(match, 0, unitId, tileX, tileY);
  updateHeadlessFog(match);
  return slot;
}

export function spawnEnemyUnit(
  match: HeadlessMatch,
  unitId: string,
  tileX: number,
  tileY: number,
  cloaked = false,
): number {
  const slot = spawnOwnedUnit(match, 1, unitId, tileX, tileY);
  if (cloaked) {
    match.world.entities.stateFlags[slot] =
      (match.world.entities.stateFlags[slot] ?? 0) | EntityFlag.Stealthed;
  }
  updateHeadlessFog(match);
  return slot;
}

export function completeBuildingNearHome(
  match: HeadlessMatch,
  buildingId: string,
  tileX: number,
  tileY: number,
): number {
  const def = match.registry.buildingsById.get(buildingId);
  if (def === undefined) throw new Error(`missing building ${buildingId}`);
  const slot = spawnBuilding(match.world, {
    owner: 0,
    typeIndex: buildingTypeIndex(match.registry, buildingId),
    tileX,
    tileY,
    hp: def.hp,
  });
  match.dawn.economy.buildingComplete[slot] = 1;
  match.world.buildings.buildProgress[slot] = fxFromInt(1);
  match.runtime.completedBuildings[slot] = 1;
  const fp = parseFootprint(def.footprint);
  markOccupiedRect(match.dawn.economy.map, tileX, tileY, fp.w, fp.h, 1);
  const lobbyCap = match.world.match.lobbyPopCap;
  const nextCap = (match.world.players.popCap[0] ?? 0) + def.pop_provide;
  match.world.players.popCap[0] = lobbyCap > 0 ? Math.min(nextCap, lobbyCap) : nextCap;
  updateHeadlessFog(match);
  return slot;
}

function syncAiFog(match: HeadlessMatch): void {
  for (let p = 0; p < match.world.players.count; p++) {
    const dst = match.runtime.fogByPlayer[p];
    if (dst === undefined) continue;
    dst.cells.set(fogPlane(match.world.match, p));
  }
}

export function updateHeadlessFog(match: HeadlessMatch): void {
  stepStealthAndFog(match.world);
  syncAiFog(match);
}

export { getAIRuntime };
