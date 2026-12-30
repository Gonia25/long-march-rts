/**
 * Local headless match stub for Wave 1 AI tests.
 * Wave 1B/1C systems are not merged yet, so this applies AI commands with
 * DataRegistry numbers only: gather, build, train, research, age-up, fog.
 */

import type { DataRegistry } from "../data/registry";
import { fxFromInt, fxToInt, type Fixed } from "../math/fixed";
import type { PlayerCommand } from "../types";
import {
  createSimWorld,
  EntityFlag,
  getPlayerStock,
  setPlayerStock,
  spawnBuilding,
  spawnEntity,
  spawnResourceSite,
  type SimWorld,
} from "../worldState";
import {
  buildingTypeIndex,
  resourceIndex,
  spendCost,
  unitTypeIndex,
} from "./content";
import {
  bindAIRuntime,
  createEmptyRuntime,
  defaultMapSize,
  setFogCell,
} from "./runtime";
import { stepAIOpponent } from "./stepAIOpponent";
import { FOG_SHROUD, FOG_VISIBLE, type AIDifficulty, type AIRuntime } from "./types";

/** BUILD_PLAN fixed sim rate. */
export const HEADLESS_TICKS_PER_SECOND = 20;

interface TimedJob {
  slot: number;
  remaining: number;
  kind: "train" | "research" | "ageUp" | "build";
  unitId?: string;
  techId?: string;
}

export interface HeadlessMatch {
  world: SimWorld;
  registry: DataRegistry;
  runtime: AIRuntime;
  jobs: TimedJob[];
  gatherCarry: Int32Array;
  lastCommands: PlayerCommand[];
}

function secondsToTicks(seconds: number): number {
  return seconds * HEADLESS_TICKS_PER_SECOND;
}

function standardStart(registry: DataRegistry) {
  const mode = registry.modes.game_modes.find((m) => m.id === "standard");
  if (mode === undefined) throw new Error("standard mode missing");
  return mode.starting_resources;
}

function applyStartingStock(world: SimWorld, registry: DataRegistry, playerId: number): void {
  const start = standardStart(registry);
  for (const id of ["food", "water", "wood", "stone", "gold", "copper"] as const) {
    setPlayerStock(world, playerId, resourceIndex(registry, id), start[id]);
  }
}

function revealCircle(match: HeadlessMatch, playerId: number, tileX: number, tileY: number, radius: number): void {
  const grid = match.runtime.fogByPlayer[playerId];
  if (grid === undefined) return;
  const r2 = radius * radius;
  for (let y = tileY - radius; y <= tileY + radius; y++) {
    for (let x = tileX - radius; x <= tileX + radius; x++) {
      const dx = x - tileX;
      const dy = y - tileY;
      if (dx * dx + dy * dy <= r2) setFogCell(grid, x, y, FOG_VISIBLE);
    }
  }
}

export function updateHeadlessFog(match: HeadlessMatch): void {
  const { world, runtime, registry } = match;
  for (let p = 0; p < world.players.count; p++) {
    const grid = runtime.fogByPlayer[p];
    if (grid === undefined) continue;
    for (let i = 0; i < grid.cells.length; i++) {
      if (grid.cells[i] === FOG_VISIBLE) grid.cells[i] = FOG_SHROUD;
    }
  }
  const civilian = registry.unitsById.get("civilian");
  const buildingVision = civilian?.vision_tiles ?? 0;
  for (let slot = 0; slot < world.entities.count; slot++) {
    if (world.entities.alive[slot] !== 1) continue;
    const owner = world.entities.owner[slot] ?? 0;
    const unit = registry.units[world.entities.typeIndex[slot] ?? 0];
    const mercIndex = (world.entities.typeIndex[slot] ?? 0) - registry.units.length;
    const vision =
      unit?.vision_tiles ??
      (mercIndex >= 0 ? registry.mercenaries[mercIndex]?.vision_tiles : undefined) ??
      0;
    revealCircle(
      match,
      owner,
      (world.entities.posX[slot] ?? 0) >> 16,
      (world.entities.posY[slot] ?? 0) >> 16,
      vision,
    );
  }
  for (let slot = 0; slot < world.buildings.count; slot++) {
    if (world.buildings.alive[slot] !== 1) continue;
    revealCircle(
      match,
      world.buildings.owner[slot] ?? 0,
      world.buildings.tileX[slot] ?? 0,
      world.buildings.tileY[slot] ?? 0,
      buildingVision,
    );
  }
}

function recountPop(match: HeadlessMatch, playerId: number): void {
  const { world, registry } = match;
  let pop = 0;
  for (let slot = 0; slot < world.entities.count; slot++) {
    if (world.entities.alive[slot] !== 1) continue;
    if ((world.entities.owner[slot] ?? 0) !== playerId) continue;
    const typeIndex = world.entities.typeIndex[slot] ?? 0;
    const unit = registry.units[typeIndex];
    const merc = unit === undefined ? registry.mercenaries[typeIndex - registry.units.length] : undefined;
    pop += unit?.pop ?? merc?.pop ?? 0;
  }
  world.players.pop[playerId] = pop;
}

function recountPopCap(match: HeadlessMatch, playerId: number): void {
  const { world, registry, runtime } = match;
  let cap = 0;
  for (let slot = 0; slot < world.buildings.count; slot++) {
    if (world.buildings.alive[slot] !== 1) continue;
    if ((world.buildings.owner[slot] ?? 0) !== playerId) continue;
    if ((runtime.completedBuildings[slot] ?? 0) !== 1) continue;
    const def = registry.buildings[world.buildings.typeIndex[slot] ?? 0];
    cap += def?.pop_provide ?? 0;
  }
  world.players.popCap[playerId] = cap;
}

function spawnOwnedUnit(
  match: HeadlessMatch,
  playerId: number,
  unitId: string,
  tileX: number,
  tileY: number,
): number {
  const unit = match.registry.unitsById.get(unitId);
  if (unit === undefined) throw new Error(`missing unit ${unitId}`);
  return spawnEntity(match.world, {
    owner: playerId,
    typeIndex: unitTypeIndex(match.registry, unitId),
    kind: 0,
    x: fxFromInt(tileX),
    y: fxFromInt(tileY),
    facing: 0,
    hp: unit.hp,
  });
}

export function createHeadlessMatch(registry: DataRegistry, seed = 0xa11e): HeadlessMatch {
  const map = defaultMapSize(registry);
  const world = createSimWorld({ seed, playerCount: 2, registry });
  const runtime = createEmptyRuntime(registry, 2, map.width, map.height);
  const match: HeadlessMatch = {
    world,
    registry,
    runtime,
    jobs: [],
    gatherCarry: new Int32Array(world.entities.capacity),
    lastCommands: [],
  };

  applyStartingStock(world, registry, 0);
  applyStartingStock(world, registry, 1);

  const home = registry.buildingsById.get("home_base");
  if (home === undefined) throw new Error("home_base missing");
  const homeSlot = spawnBuilding(world, {
    owner: 0,
    typeIndex: buildingTypeIndex(registry, "home_base"),
    tileX: 10,
    tileY: 10,
    hp: home.hp,
  });
  runtime.completedBuildings[homeSlot] = 1;
  world.buildings.buildProgress[homeSlot] = fxFromInt(home.build_time_s);

  const enemyHome = spawnBuilding(world, {
    owner: 1,
    typeIndex: buildingTypeIndex(registry, "home_base"),
    tileX: 80,
    tileY: 80,
    hp: home.hp,
  });
  runtime.completedBuildings[enemyHome] = 1;

  const startLabel = registry.modes.lobby_settings.starting_units;
  const startText = Array.isArray(startLabel) ? String(startLabel[0] ?? "") : "";
  const startMatch = /(\d+)\s+Civilians/.exec(startText);
  if (startMatch === null || startMatch[1] === undefined) {
    throw new Error("modes.json starting_units is missing the Standard Civilian count");
  }
  const startCivilians = Number.parseInt(startMatch[1], 10);
  for (let i = 0; i < startCivilians; i++) {
    spawnOwnedUnit(match, 0, "civilian", 12 + (i % 3), 15 + Math.trunc(i / 3));
  }

  const sites: Array<[string, number, number]> = [
    ["food", 16, 12],
    ["water", 16, 16],
    ["wood", 8, 16],
    ["stone", 8, 8],
    ["gold", 18, 8],
    ["copper", 18, 18],
  ];
  for (const [id, x, y] of sites) {
    const def = registry.resources.types[resourceIndex(registry, id)];
    spawnResourceSite(world, {
      resourceIndex: resourceIndex(registry, id),
      tileX: x,
      tileY: y,
      remaining: def?.site_capacity ?? 0,
    });
  }

  recountPop(match, 0);
  recountPopCap(match, 0);
  recountPop(match, 1);
  recountPopCap(match, 1);
  bindAIRuntime(world, runtime);
  updateHeadlessFog(match);
  return match;
}

function markIdle(world: SimWorld, slot: number, idle: boolean): void {
  const flags = world.entities.stateFlags[slot] ?? 0;
  world.entities.stateFlags[slot] = idle ? flags | EntityFlag.Idle : flags & ~EntityFlag.Idle;
}

function applyCommand(match: HeadlessMatch, command: PlayerCommand): void {
  const { world, registry, runtime } = match;
  switch (command.type) {
    case "gather": {
      for (const id of command.entityIds) {
        if (world.entities.alive[id] !== 1) continue;
        world.entities.orderType[id] = 1;
        world.entities.orderTarget[id] = command.siteId;
        markIdle(world, id, false);
        const site = command.siteId;
        if (world.resourceSites.alive[site] === 1) {
          world.resourceSites.gatherers[site] = (world.resourceSites.gatherers[site] ?? 0) + 1;
        }
      }
      break;
    }
    case "build": {
      const def = registry.buildingsById.get(command.buildingId);
      if (def === undefined) break;
      if (!spendCost(world, registry, command.playerId, def.cost)) break;
      const slot = spawnBuilding(world, {
        owner: command.playerId,
        typeIndex: buildingTypeIndex(registry, command.buildingId),
        tileX: command.x >> 16,
        tileY: command.y >> 16,
        hp: def.hp,
      });
      if (slot < 0) break;
      runtime.completedBuildings[slot] = 0;
      match.jobs.push({
        slot,
        remaining: secondsToTicks(def.build_time_s),
        kind: "build",
      });
      for (const id of command.entityIds) markIdle(world, id, false);
      break;
    }
    case "train": {
      const unit = registry.unitsById.get(command.unitId);
      if (unit === undefined) break;
      if ((runtime.completedBuildings[command.buildingSlot] ?? 0) !== 1) break;
      if ((world.buildings.queueCount[command.buildingSlot] ?? 0) > 0) break;
      if (!spendCost(world, registry, command.playerId, unit.cost)) break;
      world.buildings.queueCount[command.buildingSlot] = 1;
      match.jobs.push({
        slot: command.buildingSlot,
        remaining: secondsToTicks(unit.train_time_s),
        kind: "train",
        unitId: unit.id,
      });
      break;
    }
    case "research": {
      const tech = registry.technologiesById.get(command.techId);
      if (tech === undefined) break;
      if ((world.buildings.queueCount[command.buildingSlot] ?? 0) > 0) break;
      if (!spendCost(world, registry, command.playerId, tech.cost)) break;
      world.buildings.queueCount[command.buildingSlot] = 1;
      match.jobs.push({
        slot: command.buildingSlot,
        remaining: secondsToTicks(tech.research_time_s),
        kind: "research",
        techId: tech.id,
      });
      break;
    }
    case "ageUp": {
      const next = registry.agesById.get((world.players.age[command.playerId] ?? 1) + 1);
      if (next === undefined) break;
      if ((runtime.ageUpInProgress[command.playerId] ?? 0) !== 0) break;
      if (!spendCost(world, registry, command.playerId, next.cost)) break;
      runtime.ageUpInProgress[command.playerId] = 1;
      world.buildings.queueCount[command.buildingSlot] = 1;
      match.jobs.push({
        slot: command.buildingSlot,
        remaining: secondsToTicks(next.research_time_s),
        kind: "ageUp",
      });
      break;
    }
    case "populate": {
      const slot = command.buildingSlot;
      runtime.populatedCivilians[slot] = (runtime.populatedCivilians[slot] ?? 0) + command.entityIds.length;
      for (const id of command.entityIds) markIdle(world, id, false);
      break;
    }
    case "move":
    case "attack":
    case "attackMove":
    case "stop":
    case "holdPosition":
    case "stance":
    case "repair":
    case "rally":
      break;
    default: {
      const _exhaustive: never = command;
      return _exhaustive;
    }
  }
}

function stepGather(match: HeadlessMatch): void {
  const { world, registry } = match;
  const carry = registry.resources.carry_load_base;
  for (let slot = 0; slot < world.entities.count; slot++) {
    if (world.entities.alive[slot] !== 1) continue;
    if ((world.entities.orderType[slot] ?? 0) !== 1) continue;
    const site = world.entities.orderTarget[slot] ?? -1;
    if (site < 0 || world.resourceSites.alive[site] !== 1) continue;
    const rIndex = world.resourceSites.resourceIndex[site] ?? 0;
    const rate = registry.resources.types[rIndex]?.baseGatherRatePerSecFx ?? 0;
    const perTick = Math.trunc(rate / HEADLESS_TICKS_PER_SECOND);
    match.gatherCarry[slot] = (match.gatherCarry[slot] ?? 0) + perTick;
    const carried = fxToInt(match.gatherCarry[slot] ?? 0);
    if (carried < carry) continue;
    match.gatherCarry[slot] = (match.gatherCarry[slot] ?? 0) - fxFromInt(carry);
    const owner = world.entities.owner[slot] ?? 0;
    const next = getPlayerStock(world, owner, rIndex) + carry;
    setPlayerStock(world, owner, rIndex, next);
    const remaining = world.resourceSites.remaining[site] ?? 0;
    world.resourceSites.remaining[site] = remaining > carry ? remaining - carry : 0;
  }
}

function finishJobs(match: HeadlessMatch): void {
  const { world, runtime } = match;
  const remaining: TimedJob[] = [];
  for (const job of match.jobs) {
    job.remaining -= 1;
    if (job.remaining > 0) {
      remaining.push(job);
      continue;
    }
    if (job.kind === "build") {
      runtime.completedBuildings[job.slot] = 1;
      const owner = world.buildings.owner[job.slot] ?? 0;
      recountPopCap(match, owner);
    } else if (job.kind === "train" && job.unitId !== undefined) {
      world.buildings.queueCount[job.slot] = 0;
      const owner = world.buildings.owner[job.slot] ?? 0;
      spawnOwnedUnit(
        match,
        owner,
        job.unitId,
        (world.buildings.tileX[job.slot] ?? 0) + 1,
        (world.buildings.tileY[job.slot] ?? 0) + 1,
      );
      recountPop(match, owner);
    } else if (job.kind === "research" && job.techId !== undefined) {
      world.buildings.queueCount[job.slot] = 0;
      const owner = world.buildings.owner[job.slot] ?? 0;
      runtime.researchedTechs[owner]?.add(job.techId);
    } else if (job.kind === "ageUp") {
      world.buildings.queueCount[job.slot] = 0;
      const owner = world.buildings.owner[job.slot] ?? 0;
      world.players.age[owner] = (world.players.age[owner] ?? 1) + 1;
      runtime.ageUpInProgress[owner] = 0;
    }
  }
  match.jobs = remaining;
}

export function stepHeadlessMatch(match: HeadlessMatch, difficulty: AIDifficulty = "normal"): PlayerCommand[] {
  updateHeadlessFog(match);
  const commands = stepAIOpponent(match.world, 0, difficulty);
  match.lastCommands = commands;
  for (const command of commands) applyCommand(match, command);
  stepGather(match);
  finishJobs(match);
  match.world.tick += 1;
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

export function spawnFriendlyUnit(
  match: HeadlessMatch,
  unitId: string,
  tileX: number,
  tileY: number,
): number {
  const slot = spawnOwnedUnit(match, 0, unitId, tileX, tileY);
  recountPop(match, 0);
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
  const unit = match.registry.unitsById.get(unitId);
  const merc = unit === undefined ? match.registry.mercenariesById.get(unitId) : undefined;
  const hp = unit?.hp ?? merc?.hp;
  if (hp === undefined) throw new Error(`missing enemy ${unitId}`);
  const typeIndex =
    unit !== undefined
      ? unitTypeIndex(match.registry, unitId)
      : match.registry.units.length + match.registry.mercenaries.findIndex((m) => m.id === unitId);
  const slot = spawnEntity(match.world, {
    owner: 1,
    typeIndex,
    kind: 0,
    x: fxFromInt(tileX),
    y: fxFromInt(tileY),
    facing: 0,
    hp,
  });
  if (cloaked) {
    match.world.entities.stateFlags[slot] =
      (match.world.entities.stateFlags[slot] ?? 0) | EntityFlag.Stealthed;
  }
  updateHeadlessFog(match);
  return slot;
}

export function completeBuildingNearHome(match: HeadlessMatch, buildingId: string, tileX: number, tileY: number): number {
  const def = match.registry.buildingsById.get(buildingId);
  if (def === undefined) throw new Error(`missing building ${buildingId}`);
  const slot = spawnBuilding(match.world, {
    owner: 0,
    typeIndex: buildingTypeIndex(match.registry, buildingId),
    tileX,
    tileY,
    hp: def.hp,
  });
  match.runtime.completedBuildings[slot] = 1;
  recountPopCap(match, 0);
  updateHeadlessFog(match);
  return slot;
}

export type { Fixed };