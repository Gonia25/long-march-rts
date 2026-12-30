/**
 * 20 Hz deterministic simulation worker.
 * Posts Transferable LMR1 snapshot buffers for 60 FPS main-thread interpolation.
 * Simulation state stays Fixed 16.16 — floats appear only at the transfer boundary.
 * Gameplay numbers are loaded from DataRegistry.
 *
 * Wave 1B combat/pathing and Wave 1E AI are wired here. Wave 1C economy/map
 * generation is not merged yet, so gather/build/train/age-up stay in a local
 * DataRegistry-driven stub until that slice lands.
 */

import { DataRegistry, DATA_FILE_NAMES, type DataFileName } from "./data/index";
import {
  fxAdd,
  fxDiv,
  fxDistSq,
  fxFromInt,
  fxSub,
  fxToInt,
  type Fixed,
} from "./math/index";
import type { PlayerCommand } from "./types";
import {
  EntityFlag,
  computeSimStateHash64,
  createSimWorld,
  enqueueCommand,
  getPlayerStock,
  setPlayerStock,
  spawnBuilding,
  spawnEntity,
  spawnResourceSite,
  type SimWorld,
} from "./worldState";
import {
  attachCombatPathing,
  type CombatPathingSession,
} from "./pathing/session";
import { stepPathing } from "./pathing/index";
import { stepAttackMove } from "./systems/attackMove";
import { stepCombat } from "./systems/combat";
import { stepStealthAndFog } from "./systems/stealth";
import { bindAIRuntime, createEmptyRuntime } from "./ai/runtime";
import { stepAIOpponent } from "./ai/stepAIOpponent";
import type { AIRuntime } from "./ai/types";

/** Engine tick rate from BUILD_PLAN: 20 Hz fixed-step simulation. */
export const SIM_TICK_HZ = 20;

/** Milliseconds per simulation tick (`1000 / SIM_TICK_HZ`). */
export const SIM_TICK_MS = 50;

/** LMR1 snapshot magic shared with `src/render/snapshot.ts`. */
export const SNAPSHOT_MAGIC = 0x4c4d5231;
export const SNAPSHOT_VERSION = 1;

const HEADER_BYTES = 24;
const ENTITY_BYTES = 32;
const BUILDING_BYTES = 32;
const RESOURCE_BYTES = 20;

const ORDER_GATHER = 6;
const ORDER_BUILD = 7;
const KIND_UNIT = 0;
const RESOURCE_KEYS = ["food", "water", "wood", "stone", "gold", "copper"] as const;

/**
 * GDD / BUILD_PLAN excerpts required by `loadCombatPathingRules`.
 * Copied verbatim from the committed docs so the worker can attach 1B
 * without fetching markdown at runtime.
 */
const COMBAT_PATHING_DOCS = {
  gameDesignDocument:
    "Advancing an Age requires 2 buildings of the current Age and grants **+10% damage per Age lead** (cap +40%) and **-8% damage taken** (cap -32%).\n" +
    "- **High-Ground**: Uphill ranged fire takes **-20% damage**; uphill units gain **+1.0 range** & unobstructed downhill vision.",
  buildPlan: "The entire RTS simulation runs in a dedicated **Web Worker** (`simWorker.ts`) at a fixed **20 Hz** (`50 ms` per tick).",
} as const;

export const AudioEventCode = {
  ClubThud: 1,
  SlingSnap: 2,
  RamCrunch: 3,
  AgeUpChime: 4,
  AlertPing: 5,
} as const;

export interface HudPayload {
  tick: number;
  age: number;
  pop: number;
  popCap: number;
  stocks: Record<string, number>;
  incomePerMin: Record<string, number>;
  playerCount: number;
}

export interface SnapshotPacket {
  tick: number;
  hashLo: number;
  hashHi: number;
  snapshot: ArrayBuffer;
  events: Uint8Array;
  hud: HudPayload;
}

export interface DawnRuntime {
  world: SimWorld;
  registry: DataRegistry;
  session: CombatPathingSession;
  ai: AIRuntime;
  mapWidth: number;
  mapHeight: number;
  unitIds: string[];
  buildingIds: string[];
  homeTileX: number;
  homeTileY: number;
  trainRemain: Int32Array;
  trainUnitType: Int32Array;
  ageUpRemain: Int32Array;
  gatherCarryFx: Int32Array;
  pendingEvents: number[];
  lastHp: Int32Array;
  lastAge: Int32Array;
}

export interface HeadlessMatchResult {
  hash: bigint;
  ticks: number;
  seed: number;
}

interface WorkerInbound {
  type: string;
  seed?: number;
  playerCount?: number;
  baseUrl?: string;
  commands?: PlayerCommand[];
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  return value as Record<string, unknown>;
}

function readStartingCivilianCount(registry: DataRegistry): number {
  const lobby = asRecord(registry.modes.lobby_settings);
  const starting = lobby?.["starting_units"];
  if (!Array.isArray(starting)) {
    throw new Error("modes.lobby_settings.starting_units is missing");
  }
  const standard = starting.find((entry) => typeof entry === "string" && entry.startsWith("Standard"));
  if (typeof standard !== "string") {
    throw new Error("Standard starting-units entry is missing from modes.json");
  }
  const match = /(\d+)\s+Civilians/.exec(standard);
  if (match === null || match[1] === undefined) {
    throw new Error(`Could not parse civilian count from '${standard}'`);
  }
  return Number.parseInt(match[1], 10);
}

function dawnAgeCap(registry: DataRegistry): number {
  let cap = 1;
  for (const age of registry.ages) {
    if (age.era_index === 1 && age.id > cap) cap = age.id;
  }
  return cap;
}

function pickTwoPlayerMapSize(registry: DataRegistry): { width: number; height: number } {
  const sizes = registry.maps.sizes;
  let chosen = sizes[0];
  if (chosen === undefined) throw new Error("maps.sizes is empty");
  for (const size of sizes) {
    if (size.max_players >= 2 && size.width_tiles < chosen.width_tiles) {
      chosen = size;
    }
  }
  return { width: chosen.width_tiles, height: chosen.height_tiles };
}

function resourceIndex(registry: DataRegistry, id: string): number {
  const index = registry.resources.types.findIndex((entry) => entry.id === id);
  if (index < 0) throw new Error(`Unknown resource '${id}'`);
  return index;
}

function unitTypeIndex(registry: DataRegistry, id: string): number {
  const index = registry.units.findIndex((entry) => entry.id === id);
  if (index < 0) throw new Error(`Unknown unit '${id}'`);
  return index;
}

function buildingTypeIndex(registry: DataRegistry, id: string): number {
  const index = registry.buildings.findIndex((entry) => entry.id === id);
  if (index < 0) throw new Error(`Unknown building '${id}'`);
  return index;
}

function parseFootprint(footprint: string): { w: number; h: number } {
  const match = /^(\d+)x(\d+)$/.exec(footprint);
  if (match === null || match[1] === undefined || match[2] === undefined) {
    throw new Error(`Invalid building footprint: ${footprint}`);
  }
  return { w: Number(match[1]), h: Number(match[2]) };
}

function costAmount(
  cost: { food: number; water: number; wood: number; stone: number; gold: number; copper: number },
  key: (typeof RESOURCE_KEYS)[number],
): number {
  return cost[key];
}

function canAfford(
  world: SimWorld,
  playerId: number,
  cost: { food: number; water: number; wood: number; stone: number; gold: number; copper: number },
): boolean {
  for (let i = 0; i < RESOURCE_KEYS.length; i++) {
    const key = RESOURCE_KEYS[i];
    if (key === undefined) continue;
    if (getPlayerStock(world, playerId, i) < costAmount(cost, key)) return false;
  }
  return true;
}

function deductCost(
  world: SimWorld,
  playerId: number,
  cost: { food: number; water: number; wood: number; stone: number; gold: number; copper: number },
): void {
  for (let i = 0; i < RESOURCE_KEYS.length; i++) {
    const key = RESOURCE_KEYS[i];
    if (key === undefined) continue;
    setPlayerStock(world, playerId, i, getPlayerStock(world, playerId, i) - costAmount(cost, key));
  }
}

function secondsToTicks(seconds: number): number {
  return Math.round(seconds * SIM_TICK_HZ);
}

function applyStartingStocks(world: SimWorld, registry: DataRegistry): void {
  const mode = registry.modes.game_modes.find((entry) => entry.id === "standard");
  if (mode === undefined) throw new Error("standard game mode missing");
  for (let p = 0; p < world.players.count; p++) {
    for (let r = 0; r < RESOURCE_KEYS.length; r++) {
      const key = RESOURCE_KEYS[r];
      if (key === undefined) continue;
      setPlayerStock(world, p, r, mode.starting_resources[key]);
    }
    world.players.popCap[p] = registry.modes.population_per_player_default;
    const startAge = registry.ages[0];
    if (startAge !== undefined) world.players.age[p] = startAge.id;
    const civ = registry.civilizations[p];
    world.players.civIndex[p] = civ === undefined ? 0 : p;
  }
}

function registerUnit(runtime: DawnRuntime, slot: number, contentId: string): void {
  if (slot < 0) return;
  runtime.session.entityContentId[slot] = contentId;
  const stats = runtime.session.statsForSlot(slot);
  if (stats?.ramCharge === true) runtime.session.firstHitReady[slot] = 1;
}

function registerBuilding(runtime: DawnRuntime, slot: number, contentId: string): void {
  if (slot < 0) return;
  runtime.session.buildingContentId[slot] = contentId;
  const def = runtime.registry.buildingsById.get(contentId);
  const footprint = parseFootprint(def?.footprint ?? "1x1");
  const tileX = runtime.world.buildings.tileX[slot] ?? 0;
  const tileY = runtime.world.buildings.tileY[slot] ?? 0;
  if (contentId === "wall_gate") {
    runtime.session.grid.addGate(slot, runtime.world.buildings.owner[slot] ?? 0, tileX, tileY, def?.footprint ?? "3x1");
  } else {
    runtime.session.grid.blockRect(tileX, tileY, footprint.w, footprint.h);
  }
}

function spawnOwnedUnit(runtime: DawnRuntime, owner: number, contentId: string, x: Fixed, y: Fixed): number {
  const unit = runtime.registry.unitsById.get(contentId);
  if (unit === undefined) throw new Error(`missing unit ${contentId}`);
  const slot = spawnEntity(runtime.world, {
    owner,
    typeIndex: unitTypeIndex(runtime.registry, contentId),
    kind: KIND_UNIT,
    x,
    y,
    facing: 0,
    hp: unit.hp,
  });
  registerUnit(runtime, slot, contentId);
  return slot;
}

function spawnOwnedBuilding(
  runtime: DawnRuntime,
  owner: number,
  contentId: string,
  tileX: number,
  tileY: number,
): number {
  const def = runtime.registry.buildingsById.get(contentId);
  if (def === undefined) throw new Error(`missing building ${contentId}`);
  const slot = spawnBuilding(runtime.world, {
    owner,
    typeIndex: buildingTypeIndex(runtime.registry, contentId),
    tileX,
    tileY,
    hp: def.hp,
  });
  registerBuilding(runtime, slot, contentId);
  return slot;
}

function spawnPlayerStart(runtime: DawnRuntime, playerId: number, civilians: number): void {
  const { world, registry, mapWidth, mapHeight } = runtime;
  const home = registry.buildingsById.get("home_base");
  const civilian = registry.unitsById.get("civilian");
  if (home === undefined || civilian === undefined) {
    throw new Error("home_base or civilian missing from DataRegistry");
  }
  const inset = Math.max(4, Math.floor(mapWidth / 12));
  const tileX = playerId === 0 ? inset : mapWidth - inset - 4;
  const tileY = playerId === 0 ? inset : mapHeight - inset - 4;
  const homeSlot = spawnOwnedBuilding(runtime, playerId, "home_base", tileX, tileY);
  if (homeSlot >= 0) {
    runtime.ai.completedBuildings[homeSlot] = 1;
    world.buildings.buildProgress[homeSlot] = secondsToTicks(home.build_time_s);
  }
  if (playerId === 0) {
    runtime.homeTileX = tileX;
    runtime.homeTileY = tileY;
  }
  world.players.pop[playerId] = 0;
  for (let i = 0; i < civilians; i++) {
    const ox = (i % 3) - 1;
    const oy = (i / 3) | 0;
    spawnOwnedUnit(runtime, playerId, "civilian", fxFromInt(tileX + 2 + ox), fxFromInt(tileY + 5 + oy));
    world.players.pop[playerId] = (world.players.pop[playerId] ?? 0) + civilian.pop;
  }

  const food = registry.resources.types.find((entry) => entry.id === "food");
  const wood = registry.resources.types.find((entry) => entry.id === "wood");
  const water = registry.resources.types.find((entry) => entry.id === "water");
  const stone = registry.resources.types.find((entry) => entry.id === "stone");
  const gold = registry.resources.types.find((entry) => entry.id === "gold");
  const copper = registry.resources.types.find((entry) => entry.id === "copper");
  const sites: Array<{ def: typeof food; dx: number; dy: number }> = [
    { def: food, dx: 6, dy: 0 },
    { def: wood, dx: 0, dy: 6 },
    { def: water, dx: -6, dy: 2 },
    { def: stone, dx: 4, dy: -5 },
    { def: gold, dx: -4, dy: -5 },
    { def: copper, dx: 7, dy: 4 },
  ];
  for (const site of sites) {
    if (site.def === undefined) continue;
    spawnResourceSite(world, {
      resourceIndex: resourceIndex(registry, site.def.id),
      tileX: tileX + site.dx,
      tileY: tileY + site.dy,
      remaining: site.def.site_capacity,
    });
  }
}

export function createDawnRuntime(registry: DataRegistry, seed: number, playerCount = 2): DawnRuntime {
  const world = createSimWorld({ seed, playerCount, registry });
  applyStartingStocks(world, registry);
  const map = pickTwoPlayerMapSize(registry);
  const session = attachCombatPathing(world, registry, {
    width: map.width,
    height: map.height,
    docs: COMBAT_PATHING_DOCS,
  });
  const ai = createEmptyRuntime(registry, playerCount, map.width, map.height);
  bindAIRuntime(world, ai);
  const runtime: DawnRuntime = {
    world,
    registry,
    session,
    ai,
    mapWidth: map.width,
    mapHeight: map.height,
    unitIds: registry.units.map((unit) => unit.id),
    buildingIds: registry.buildings.map((building) => building.id),
    homeTileX: 8,
    homeTileY: 8,
    trainRemain: new Int32Array(world.buildings.capacity),
    trainUnitType: new Int32Array(world.buildings.capacity),
    ageUpRemain: new Int32Array(world.players.capacity),
    gatherCarryFx: new Int32Array(world.entities.capacity),
    pendingEvents: [],
    lastHp: new Int32Array(world.entities.capacity),
    lastAge: new Int32Array(world.players.capacity),
  };
  const civilians = readStartingCivilianCount(registry);
  for (let p = 0; p < playerCount; p++) spawnPlayerStart(runtime, p, civilians);
  for (let i = 0; i < world.entities.count; i++) {
    runtime.lastHp[i] = world.entities.hp[i] ?? 0;
  }
  for (let p = 0; p < world.players.count; p++) {
    runtime.lastAge[p] = world.players.age[p] ?? 1;
  }
  return runtime;
}

function countAgeBuildings(runtime: DawnRuntime, playerId: number, age: number): number {
  const b = runtime.world.buildings;
  let count = 0;
  for (let i = 0; i < b.count; i++) {
    if (b.alive[i] !== 1 || b.owner[i] !== playerId) continue;
    const def = runtime.registry.buildings[b.typeIndex[i] ?? 0];
    if (def !== undefined && def.age === age) count += 1;
  }
  return count;
}

function issueAiCommands(runtime: DawnRuntime, firstAiPlayer: number): void {
  const { world } = runtime;
  for (let playerId = firstAiPlayer; playerId < world.players.count; playerId++) {
    const commands = stepAIOpponent(world, playerId, "normal");
    for (const command of commands) enqueueCommand(world, command);
  }
}

function isEconomyCommand(command: PlayerCommand): boolean {
  return (
    command.type === "gather" ||
    command.type === "build" ||
    command.type === "train" ||
    command.type === "research" ||
    command.type === "ageUp" ||
    command.type === "populate" ||
    command.type === "repair" ||
    command.type === "rally"
  );
}

function applyEconomyCommands(runtime: DawnRuntime): void {
  const { world, registry } = runtime;
  const remaining: PlayerCommand[] = [];
  for (const command of world.commandQueue.commands) {
    if (!isEconomyCommand(command)) {
      remaining.push(command);
      continue;
    }
    switch (command.type) {
      case "gather": {
        for (const id of command.entityIds) {
          if ((world.entities.alive[id] ?? 0) !== 1) continue;
          world.entities.orderType[id] = ORDER_GATHER;
          world.entities.orderTarget[id] = command.siteId;
          const siteX = world.resourceSites.tileX[command.siteId] ?? 0;
          const siteY = world.resourceSites.tileY[command.siteId] ?? 0;
          world.entities.orderX[id] = fxFromInt(siteX);
          world.entities.orderY[id] = fxFromInt(siteY);
          world.entities.stateFlags[id] = EntityFlag.Alive;
        }
        break;
      }
      case "build": {
        const def = registry.buildingsById.get(command.buildingId);
        if (def === undefined) break;
        if (!canAfford(world, command.playerId, def.cost)) break;
        deductCost(world, command.playerId, def.cost);
        const slot = spawnOwnedBuilding(
          runtime,
          command.playerId,
          def.id,
          fxToInt(command.x),
          fxToInt(command.y),
        );
        if (slot >= 0) {
          world.buildings.buildProgress[slot] = 0;
          runtime.ai.completedBuildings[slot] = 0;
        }
        for (const id of command.entityIds) {
          if ((world.entities.alive[id] ?? 0) !== 1) continue;
          world.entities.orderType[id] = ORDER_BUILD;
          world.entities.orderX[id] = command.x;
          world.entities.orderY[id] = command.y;
        }
        break;
      }
      case "train": {
        const unit = registry.unitsById.get(command.unitId);
        if (unit === undefined) break;
        if ((world.buildings.alive[command.buildingSlot] ?? 0) !== 1) break;
        if ((world.buildings.owner[command.buildingSlot] ?? 0) !== command.playerId) break;
        if ((runtime.ai.completedBuildings[command.buildingSlot] ?? 0) !== 1) break;
        if (!canAfford(world, command.playerId, unit.cost)) break;
        const pop = world.players.pop[command.playerId] ?? 0;
        const cap = world.players.popCap[command.playerId] ?? 0;
        if (pop + unit.pop > cap) break;
        deductCost(world, command.playerId, unit.cost);
        runtime.trainRemain[command.buildingSlot] = secondsToTicks(unit.train_time_s);
        runtime.trainUnitType[command.buildingSlot] = unitTypeIndex(registry, unit.id);
        world.buildings.queueCount[command.buildingSlot] = 1;
        break;
      }
      case "research": {
        const tech = registry.technologiesById.get(command.techId);
        if (tech === undefined) break;
        if ((world.buildings.alive[command.buildingSlot] ?? 0) !== 1) break;
        if (!canAfford(world, command.playerId, tech.cost)) break;
        deductCost(world, command.playerId, tech.cost);
        runtime.trainRemain[command.buildingSlot] = secondsToTicks(tech.research_time_s);
        runtime.trainUnitType[command.buildingSlot] = -1;
        world.buildings.queueCount[command.buildingSlot] = 1;
        runtime.ai.researchedTechs[command.playerId]?.add(tech.id);
        break;
      }
      case "ageUp": {
        const age = world.players.age[command.playerId] ?? 1;
        const next = registry.agesById.get(age + 1);
        if (next === undefined) break;
        if (age >= dawnAgeCap(registry)) break;
        if (countAgeBuildings(runtime, command.playerId, age) < next.req_buildings) break;
        if (!canAfford(world, command.playerId, next.cost)) break;
        deductCost(world, command.playerId, next.cost);
        runtime.ageUpRemain[command.playerId] = secondsToTicks(next.research_time_s);
        runtime.ai.ageUpInProgress[command.playerId] = 1;
        break;
      }
      case "populate": {
        runtime.ai.populatedCivilians[command.buildingSlot] =
          (runtime.ai.populatedCivilians[command.buildingSlot] ?? 0) + command.entityIds.length;
        break;
      }
      default:
        break;
    }
  }
  world.commandQueue.commands = remaining;
  world.commandQueue.count = remaining.length;
}

function stepToward(world: SimWorld, slot: number, speedFx: Fixed): void {
  const step = fxDiv(speedFx, fxFromInt(SIM_TICK_HZ));
  const x = world.entities.posX[slot] ?? 0;
  const y = world.entities.posY[slot] ?? 0;
  const tx = world.entities.orderX[slot] ?? 0;
  const ty = world.entities.orderY[slot] ?? 0;
  let nx = x;
  let ny = y;
  const dx = fxSub(tx, x);
  const dy = fxSub(ty, y);
  if (dx > step) nx = fxAdd(x, step);
  else if (dx < -step) nx = fxSub(x, step);
  else nx = tx;
  if (dy > step) ny = fxAdd(y, step);
  else if (dy < -step) ny = fxSub(y, step);
  else ny = ty;
  world.entities.posX[slot] = nx;
  world.entities.posY[slot] = ny;
}

function inRange(world: SimWorld, slot: number, tx: Fixed, ty: Fixed, rangeFx: Fixed): boolean {
  const dist = fxDistSq(world.entities.posX[slot] ?? 0, world.entities.posY[slot] ?? 0, tx, ty);
  const rangeSq = BigInt(rangeFx) * BigInt(rangeFx);
  return dist <= rangeSq;
}

function stepEconomyUnits(runtime: DawnRuntime): void {
  const { world, registry } = runtime;
  for (let i = 0; i < world.entities.count; i++) {
    if (world.entities.alive[i] !== 1) continue;
    const unit = registry.units[world.entities.typeIndex[i] ?? 0];
    if (unit === undefined) continue;
    const order = world.entities.orderType[i] ?? 0;
    if (order === ORDER_GATHER) {
      stepToward(world, i, unit.speedTilesFx);
      const siteId = world.entities.orderTarget[i] ?? -1;
      if (siteId >= 0 && (world.resourceSites.alive[siteId] ?? 0) === 1) {
        const sx = fxFromInt(world.resourceSites.tileX[siteId] ?? 0);
        const sy = fxFromInt(world.resourceSites.tileY[siteId] ?? 0);
        if (inRange(world, i, sx, sy, unit.rangeTilesFx) || inRange(world, i, sx, sy, fxFromInt(1))) {
          const res = world.resourceSites.resourceIndex[siteId] ?? 0;
          const def = registry.resources.types[res];
          if (def !== undefined && (world.resourceSites.remaining[siteId] ?? 0) > 0) {
            const perTick = fxDiv(def.baseGatherRatePerSecFx, fxFromInt(SIM_TICK_HZ));
            runtime.gatherCarryFx[i] = fxAdd(runtime.gatherCarryFx[i] ?? 0, perTick);
            let take = 0;
            const remaining = world.resourceSites.remaining[siteId] ?? 0;
            while ((runtime.gatherCarryFx[i] ?? 0) >= fxFromInt(1) && take < remaining && take < 8) {
              runtime.gatherCarryFx[i] = fxSub(runtime.gatherCarryFx[i] ?? 0, fxFromInt(1));
              take += 1;
            }
            if (take > 0) {
              world.resourceSites.remaining[siteId] = (world.resourceSites.remaining[siteId] ?? 0) - take;
              const owner = world.entities.owner[i] ?? 0;
              setPlayerStock(world, owner, res, getPlayerStock(world, owner, res) + take);
              if ((world.resourceSites.remaining[siteId] ?? 0) <= 0) {
                world.resourceSites.alive[siteId] = 0;
              }
            }
          }
        }
      }
      continue;
    }
    if (order === ORDER_BUILD) {
      stepToward(world, i, unit.speedTilesFx);
    }
  }
}

function stepBuildings(runtime: DawnRuntime): void {
  const { world, registry } = runtime;
  for (let i = 0; i < world.buildings.count; i++) {
    if (world.buildings.alive[i] !== 1) continue;
    const def = registry.buildings[world.buildings.typeIndex[i] ?? 0];
    if (def === undefined) continue;
    const total = secondsToTicks(def.build_time_s);
    if ((world.buildings.buildProgress[i] ?? 0) < total) {
      world.buildings.buildProgress[i] = (world.buildings.buildProgress[i] ?? 0) + 1;
      if ((world.buildings.buildProgress[i] ?? 0) >= total) {
        runtime.ai.completedBuildings[i] = 1;
        const owner = world.buildings.owner[i] ?? 0;
        world.players.popCap[owner] = (world.players.popCap[owner] ?? 0) + def.pop_provide;
      }
    }
    const remain = runtime.trainRemain[i] ?? 0;
    if (remain > 0) {
      runtime.trainRemain[i] = remain - 1;
      if (remain - 1 === 0) {
        const typeIndex = runtime.trainUnitType[i] ?? 0;
        if (typeIndex >= 0) {
          const unit = registry.units[typeIndex];
          if (unit !== undefined) {
            const slot = spawnOwnedUnit(
              runtime,
              world.buildings.owner[i] ?? 0,
              unit.id,
              fxFromInt((world.buildings.tileX[i] ?? 0) + 1),
              fxFromInt((world.buildings.tileY[i] ?? 0) + 3),
            );
            if (slot >= 0) {
              const owner = world.buildings.owner[i] ?? 0;
              world.players.pop[owner] = (world.players.pop[owner] ?? 0) + unit.pop;
            }
          }
        }
        world.buildings.queueCount[i] = 0;
      }
    }
  }
}

function stepAgeUp(runtime: DawnRuntime): void {
  const { world } = runtime;
  for (let p = 0; p < world.players.count; p++) {
    const remain = runtime.ageUpRemain[p] ?? 0;
    if (remain <= 0) continue;
    runtime.ageUpRemain[p] = remain - 1;
    if (remain - 1 === 0) {
      world.players.age[p] = (world.players.age[p] ?? 1) + 1;
      runtime.ai.ageUpInProgress[p] = 0;
      runtime.pendingEvents.push(AudioEventCode.AgeUpChime);
    }
  }
}

function checkConquest(runtime: DawnRuntime): void {
  const { world } = runtime;
  const homeIndex = buildingTypeIndex(runtime.registry, "home_base");
  for (let p = 0; p < world.players.count; p++) {
    let hasHome = false;
    for (let i = 0; i < world.buildings.count; i++) {
      if (world.buildings.alive[i] === 1 && world.buildings.owner[i] === p && world.buildings.typeIndex[i] === homeIndex) {
        hasHome = true;
        break;
      }
    }
    if (!hasHome) world.players.defeated[p] = 1;
  }
}

function audioForDamageClass(damageClass: string): number {
  if (damageClass === "ranged_arrow") return AudioEventCode.SlingSnap;
  if (damageClass === "siege") return AudioEventCode.RamCrunch;
  return AudioEventCode.ClubThud;
}

function collectCombatAudio(runtime: DawnRuntime): void {
  const { world, registry } = runtime;
  let damaged = false;
  for (let i = 0; i < world.entities.count; i++) {
    const hp = world.entities.alive[i] === 1 ? (world.entities.hp[i] ?? 0) : 0;
    const prev = runtime.lastHp[i] ?? 0;
    if (hp < prev) {
      damaged = true;
      const unit = registry.units[world.entities.typeIndex[i] ?? 0];
      runtime.pendingEvents.push(audioForDamageClass(unit?.damage_class ?? "melee_blunt"));
    }
    runtime.lastHp[i] = hp;
  }
  if (damaged) runtime.pendingEvents.push(AudioEventCode.AlertPing);
}

function syncAiFog(runtime: DawnRuntime): void {
  for (let p = 0; p < runtime.world.players.count; p++) {
    const src = runtime.session.fog[p];
    const dst = runtime.ai.fogByPlayer[p];
    if (src === undefined || dst === undefined) continue;
    dst.cells.set(src);
  }
}

export function stepDawnRuntime(runtime: DawnRuntime, aiMode: "none" | "opponent" | "all"): void {
  runtime.pendingEvents = [];
  if (aiMode === "all") issueAiCommands(runtime, 0);
  else if (aiMode === "opponent") issueAiCommands(runtime, 1);
  applyEconomyCommands(runtime);
  stepAttackMove(runtime.world);
  stepPathing(runtime.world);
  stepCombat(runtime.world);
  stepStealthAndFog(runtime.world);
  syncAiFog(runtime);
  stepEconomyUnits(runtime);
  stepBuildings(runtime);
  stepAgeUp(runtime);
  checkConquest(runtime);
  collectCombatAudio(runtime);
  runtime.world.tick += 1;
}

function hudPayload(runtime: DawnRuntime): HudPayload {
  const { world } = runtime;
  const stocks: Record<string, number> = {};
  const incomePerMin: Record<string, number> = {};
  for (let r = 0; r < RESOURCE_KEYS.length; r++) {
    const key = RESOURCE_KEYS[r];
    if (key === undefined) continue;
    stocks[key] = getPlayerStock(world, 0, r);
    incomePerMin[key] = 0;
  }
  return {
    tick: world.tick,
    age: world.players.age[0] ?? 1,
    pop: world.players.pop[0] ?? 0,
    popCap: world.players.popCap[0] ?? 0,
    stocks,
    incomePerMin,
    playerCount: world.players.count,
  };
}

export function encodeLmr1Snapshot(world: SimWorld): ArrayBuffer {
  const entities: number[] = [];
  const buildings: number[] = [];
  const resources: number[] = [];
  for (let i = 0; i < world.entities.count; i++) {
    if (world.entities.alive[i] === 1) entities.push(i);
  }
  for (let i = 0; i < world.buildings.count; i++) {
    if (world.buildings.alive[i] === 1) buildings.push(i);
  }
  for (let i = 0; i < world.resourceSites.count; i++) {
    if (world.resourceSites.alive[i] === 1) resources.push(i);
  }
  const playerCount = world.players.count;
  const bytes =
    HEADER_BYTES +
    entities.length * ENTITY_BYTES +
    buildings.length * BUILDING_BYTES +
    resources.length * RESOURCE_BYTES +
    playerCount;
  const buffer = new ArrayBuffer(bytes);
  const view = new DataView(buffer);
  let o = 0;
  view.setUint32(o, SNAPSHOT_MAGIC, true);
  o += 4;
  view.setUint32(o, SNAPSHOT_VERSION, true);
  o += 4;
  view.setUint32(o, world.tick, true);
  o += 4;
  view.setUint32(o, entities.length, true);
  o += 4;
  view.setUint32(o, buildings.length, true);
  o += 4;
  view.setUint32(o, resources.length, true);
  o += 4;

  for (const i of entities) {
    view.setUint16(o, i, true);
    o += 2;
    view.setUint8(o, world.entities.owner[i] ?? 0);
    o += 1;
    view.setUint8(o, 0);
    o += 1;
    view.setUint16(o, world.entities.typeIndex[i] ?? 0, true);
    o += 2;
    view.setUint16(o, (world.entities.stateFlags[i] ?? 0) & 0xffff, true);
    o += 2;
    view.setInt32(o, world.entities.posX[i] ?? 0, true);
    o += 4;
    view.setInt32(o, world.entities.posY[i] ?? 0, true);
    o += 4;
    view.setInt32(o, world.entities.facing[i] ?? 0, true);
    o += 4;
    view.setInt32(o, world.entities.hp[i] ?? 0, true);
    o += 4;
    view.setInt32(o, world.entities.hpMax[i] ?? 0, true);
    o += 4;
    view.setInt32(o, 0, true);
    o += 4;
  }
  for (const i of buildings) {
    view.setUint16(o, i, true);
    o += 2;
    view.setUint8(o, world.buildings.owner[i] ?? 0);
    o += 1;
    view.setUint8(o, 0);
    o += 1;
    view.setUint16(o, world.buildings.typeIndex[i] ?? 0, true);
    o += 2;
    view.setUint16(o, (world.buildings.stateFlags[i] ?? 0) & 0xffff, true);
    o += 2;
    view.setInt32(o, world.buildings.tileX[i] ?? 0, true);
    o += 4;
    view.setInt32(o, world.buildings.tileY[i] ?? 0, true);
    o += 4;
    view.setInt32(o, world.buildings.hp[i] ?? 0, true);
    o += 4;
    view.setInt32(o, world.buildings.hpMax[i] ?? 0, true);
    o += 4;
    view.setInt32(o, world.buildings.buildProgress[i] ?? 0, true);
    o += 4;
    view.setInt32(o, 0, true);
    o += 4;
  }
  for (const i of resources) {
    view.setUint16(o, i, true);
    o += 2;
    view.setUint8(o, world.resourceSites.resourceIndex[i] ?? 0);
    o += 1;
    view.setUint8(o, 0);
    o += 1;
    view.setInt32(o, world.resourceSites.tileX[i] ?? 0, true);
    o += 4;
    view.setInt32(o, world.resourceSites.tileY[i] ?? 0, true);
    o += 4;
    view.setInt32(o, world.resourceSites.remaining[i] ?? 0, true);
    o += 4;
    view.setInt32(o, 0, true);
    o += 4;
  }
  for (let p = 0; p < playerCount; p++) {
    view.setUint8(o, world.players.civIndex[p] ?? 0);
    o += 1;
  }
  return buffer;
}

export function serializeSnapshot(runtime: DawnRuntime): SnapshotPacket {
  const hash = computeSimStateHash64(runtime.world);
  const hashLo = Number(hash & 0xffffffffn);
  const hashHi = Number((hash >> 32n) & 0xffffffffn);
  return {
    tick: runtime.world.tick,
    hashLo,
    hashHi,
    snapshot: encodeLmr1Snapshot(runtime.world),
    events: Uint8Array.from(runtime.pendingEvents),
    hud: hudPayload(runtime),
  };
}

export function runHeadlessDawnMatch(
  registry: DataRegistry,
  seed: number,
  durationSeconds: number,
): HeadlessMatchResult {
  const runtime = createDawnRuntime(registry, seed, 2);
  const ticks = durationSeconds * SIM_TICK_HZ;
  for (let i = 0; i < ticks; i++) {
    stepDawnRuntime(runtime, "all");
  }
  return { hash: computeSimStateHash64(runtime.world), ticks, seed };
}

async function loadRegistryFromNetwork(baseUrl: string): Promise<DataRegistry> {
  return DataRegistry.load(async (fileName: DataFileName) => {
    const url = `${baseUrl}data/${fileName}`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Worker failed to load ${url}: ${response.status}`);
    }
    return response.json() as Promise<unknown>;
  });
}

function runningAsSimWorker(): boolean {
  const nodeVersion = (globalThis as { process?: { versions?: { node?: string } } }).process?.versions?.node;
  return typeof window === "undefined" && nodeVersion === undefined;
}

function startWorkerLoop(): void {
  let runtime: DawnRuntime | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  const scope = globalThis as unknown as {
    onmessage: ((event: MessageEvent<WorkerInbound>) => void) | null;
    postMessage: (message: unknown, transfer?: Transferable[]) => void;
  };

  const postSnapshot = (): void => {
    if (runtime === undefined) return;
    stepDawnRuntime(runtime, "opponent");
    const packet = serializeSnapshot(runtime);
    const events = packet.events.buffer.slice(packet.events.byteOffset, packet.events.byteOffset + packet.events.byteLength);
    scope.postMessage(
      {
        type: "snapshot",
        tick: packet.tick,
        hashLo: packet.hashLo,
        hashHi: packet.hashHi,
        snapshot: packet.snapshot,
        events,
        hud: packet.hud,
      },
      [packet.snapshot, events],
    );
  };

  scope.onmessage = (event: MessageEvent<WorkerInbound>) => {
    const message = event.data;
    if (message.type === "init") {
      const baseUrl = message.baseUrl ?? "/";
      const seed = message.seed ?? 1;
      void loadRegistryFromNetwork(baseUrl)
        .then((registry) => {
          runtime = createDawnRuntime(registry, seed, message.playerCount ?? 2);
          scope.postMessage({
            type: "ready",
            mapWidth: runtime.mapWidth,
            mapHeight: runtime.mapHeight,
            homeTileX: runtime.homeTileX,
            homeTileY: runtime.homeTileY,
            unitIds: runtime.unitIds,
            buildingIds: runtime.buildingIds,
            tickHz: SIM_TICK_HZ,
          });
          if (timer !== undefined) clearInterval(timer);
          timer = setInterval(postSnapshot, SIM_TICK_MS);
        })
        .catch((error: unknown) => {
          scope.postMessage({
            type: "error",
            message: error instanceof Error ? error.message : String(error),
          });
        });
      return;
    }
    if (message.type === "commands" && runtime !== undefined && message.commands !== undefined) {
      for (const command of message.commands) enqueueCommand(runtime.world, command);
    }
  };
}

if (runningAsSimWorker()) {
  startWorkerLoop();
}

export { DATA_FILE_NAMES };
