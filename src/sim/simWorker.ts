/**
 * 20 Hz deterministic simulation worker.
 * Posts Transferable Float32/Uint32 snapshots for 60 FPS main-thread interpolation.
 * Simulation state stays Fixed 16.16 — snapshot floats are produced only at the
 * transfer boundary. Gameplay numbers are loaded from DataRegistry.
 *
 * Wave 1B/1C/1E systems are optional: when those modules are absent this worker
 * runs a data-driven Dawn Era stub so lockstep hashing and the render bridge
 * still function.
 */

import { DataRegistry, DATA_FILE_NAMES, type DataFileName } from "./data/index";
import {
  SCALE,
  fxAdd,
  fxDiv,
  fxDistSq,
  fxFromInt,
  fxFromJsonNumber,
  fxMul,
  fxSub,
  fxToInt,
  type Fixed,
} from "./math/index";
import type { PlayerCommand } from "./types";
import {
  EntityFlag,
  RESOURCE_CHANNEL_COUNT,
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

/** Engine tick rate from BUILD_PLAN: 20 Hz fixed-step simulation. */
export const SIM_TICK_HZ = 20;

/** Milliseconds per simulation tick (`1000 / SIM_TICK_HZ`). */
export const SIM_TICK_MS = 50;

const SNAPSHOT_MAGIC = 0x4c4d5331;
const ORDER_IDLE = 0;
const ORDER_MOVE = 1;
const ORDER_ATTACK = 2;
const ORDER_ATTACK_MOVE = 3;
const ORDER_GATHER = 4;
const ORDER_BUILD = 5;
const KIND_UNIT = 0;
const RESOURCE_KEYS = ["food", "water", "wood", "stone", "gold", "copper"] as const;

export const AudioEventCode = {
  ClubThud: 1,
  SlingSnap: 2,
  RamCrunch: 3,
  AgeUpChime: 4,
  AlertPing: 5,
} as const;

export interface SnapshotPacket {
  tick: number;
  hashLo: number;
  hashHi: number;
  header: Uint32Array;
  floats: Float32Array;
  uints: Uint32Array;
  events: Uint8Array;
}

export interface DawnRuntime {
  world: SimWorld;
  registry: DataRegistry;
  mapWidth: number;
  mapHeight: number;
  unitIds: string[];
  buildingIds: string[];
  trainRemain: Int32Array;
  trainUnitType: Int32Array;
  ageUpRemain: Int32Array;
  gatherCarryFx: Int32Array;
  aggroFx: Fixed;
  pendingEvents: number[];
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

/**
 * Wave 0 `DeterministicRng.nextInt` livelocks when `maxExclusive` divides 2^32
 * because `(0x100000000 - 0) >>> 0 === 0`. Use a local bounded draw instead.
 */
function nextBounded(rng: { nextU32: () => number }, maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) {
    throw new RangeError(`nextBounded expects a positive integer bound, got ${maxExclusive}`);
  }
  return rng.nextU32() % maxExclusive;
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

function readAggroFx(registry: DataRegistry): Fixed {
  const aggro = asRecord(registry.controls["attack_move"]);
  const tiles = aggro?.["aggro_radius_tiles"];
  if (typeof tiles !== "number") {
    throw new Error("controls.attack_move.aggro_radius_tiles is missing");
  }
  return fxFromJsonNumber(tiles);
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

function costAmount(cost: { food: number; water: number; wood: number; stone: number; gold: number; copper: number }, key: (typeof RESOURCE_KEYS)[number]): number {
  return cost[key];
}

function canAfford(world: SimWorld, playerId: number, cost: { food: number; water: number; wood: number; stone: number; gold: number; copper: number }): boolean {
  for (let i = 0; i < RESOURCE_KEYS.length; i++) {
    const key = RESOURCE_KEYS[i];
    if (key === undefined) continue;
    if (getPlayerStock(world, playerId, i) < costAmount(cost, key)) return false;
  }
  return true;
}

function deductCost(world: SimWorld, playerId: number, cost: { food: number; water: number; wood: number; stone: number; gold: number; copper: number }): void {
  for (let i = 0; i < RESOURCE_KEYS.length; i++) {
    const key = RESOURCE_KEYS[i];
    if (key === undefined) continue;
    setPlayerStock(world, playerId, i, getPlayerStock(world, playerId, i) - costAmount(cost, key));
  }
}

function secondsToTicks(seconds: number): number {
  return seconds * SIM_TICK_HZ;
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
  spawnBuilding(world, {
    owner: playerId,
    typeIndex: buildingTypeIndex(registry, "home_base"),
    tileX,
    tileY,
    hp: home.hp,
  });
  world.players.pop[playerId] = 0;
  for (let i = 0; i < civilians; i++) {
    const ox = (i % 3) - 1;
    const oy = (i / 3) | 0;
    spawnEntity(world, {
      owner: playerId,
      typeIndex: unitTypeIndex(registry, "civilian"),
      kind: KIND_UNIT,
      x: fxFromInt(tileX + 2 + ox),
      y: fxFromInt(tileY + 5 + oy),
      facing: 0,
      hp: civilian.hp,
    });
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
  const runtime: DawnRuntime = {
    world,
    registry,
    mapWidth: map.width,
    mapHeight: map.height,
    unitIds: registry.units.map((unit) => unit.id),
    buildingIds: registry.buildings.map((building) => building.id),
    trainRemain: new Int32Array(world.buildings.capacity),
    trainUnitType: new Int32Array(world.buildings.capacity),
    ageUpRemain: new Int32Array(world.players.capacity),
    gatherCarryFx: new Int32Array(world.entities.capacity),
    aggroFx: readAggroFx(registry),
    pendingEvents: [],
  };
  const civilians = readStartingCivilianCount(registry);
  for (let p = 0; p < playerCount; p++) spawnPlayerStart(runtime, p, civilians);
  return runtime;
}

function findHomeBaseSlot(runtime: DawnRuntime, playerId: number): number {
  const homeIndex = buildingTypeIndex(runtime.registry, "home_base");
  const b = runtime.world.buildings;
  for (let i = 0; i < b.count; i++) {
    if (b.alive[i] === 1 && b.owner[i] === playerId && b.typeIndex[i] === homeIndex) return i;
  }
  return -1;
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
  const { world, registry } = runtime;
  const ageCap = dawnAgeCap(registry);
  for (let playerId = firstAiPlayer; playerId < world.players.count; playerId++) {
    if ((world.players.defeated[playerId] ?? 0) !== 0) continue;
    const roll = nextBounded(world.rng, 8);
    const civilians: number[] = [];
    const military: number[] = [];
    const civilianType = unitTypeIndex(registry, "civilian");
    for (let i = 0; i < world.entities.count; i++) {
      if (world.entities.alive[i] !== 1 || world.entities.owner[i] !== playerId) continue;
      if (world.entities.typeIndex[i] === civilianType) civilians.push(i);
      else military.push(i);
    }

    if (roll === 0 && civilians.length > 0 && world.resourceSites.count > 0) {
      const siteId = nextBounded(world.rng, world.resourceSites.count);
      if ((world.resourceSites.alive[siteId] ?? 0) === 1) {
        enqueueCommand(world, {
          type: "gather",
          tick: world.tick,
          playerId,
          entityIds: civilians.slice(0, 3),
          siteId,
        });
      }
    } else if (roll === 1 && civilians.length > 0) {
      const dwelling = registry.buildingsById.get("dwelling");
      if (dwelling !== undefined && canAfford(world, playerId, dwelling.cost)) {
        const home = findHomeBaseSlot(runtime, playerId);
        const hx = home >= 0 ? (world.buildings.tileX[home] ?? 0) : 8;
        const hy = home >= 0 ? (world.buildings.tileY[home] ?? 0) : 8;
        enqueueCommand(world, {
          type: "build",
          tick: world.tick,
          playerId,
          entityIds: civilians.slice(0, 2),
          buildingId: "dwelling",
          x: fxFromInt(hx + 6),
          y: fxFromInt(hy + 6 + (world.tick % 5)),
        });
      }
    } else if (roll === 2) {
      const campSlot = findBuildingSlot(runtime, playerId, "war_camp");
      const clubman = registry.unitsById.get("clubman");
      if (campSlot >= 0 && clubman !== undefined && canAfford(world, playerId, clubman.cost)) {
        enqueueCommand(world, {
          type: "train",
          tick: world.tick,
          playerId,
          buildingSlot: campSlot,
          unitId: "clubman",
        });
      } else if (civilians.length > 0) {
        const camp = registry.buildingsById.get("war_camp");
        if (camp !== undefined && canAfford(world, playerId, camp.cost)) {
          const home = findHomeBaseSlot(runtime, playerId);
          enqueueCommand(world, {
            type: "build",
            tick: world.tick,
            playerId,
            entityIds: civilians.slice(0, 2),
            buildingId: "war_camp",
            x: fxFromInt((world.buildings.tileX[home] ?? 10) - 5),
            y: fxFromInt((world.buildings.tileY[home] ?? 10) + 6),
          });
        }
      }
    } else if (roll === 3 && military.length > 0) {
      const enemy = playerId === 0 ? 1 : 0;
      const home = findHomeBaseSlot(runtime, enemy);
      enqueueCommand(world, {
        type: "attackMove",
        tick: world.tick,
        playerId,
        entityIds: military,
        x: fxFromInt(world.buildings.tileX[home] ?? runtime.mapWidth >> 1),
        y: fxFromInt(world.buildings.tileY[home] ?? runtime.mapHeight >> 1),
      });
    } else if (roll === 4) {
      const age = world.players.age[playerId] ?? 1;
      if (age < ageCap && (runtime.ageUpRemain[playerId] ?? 0) === 0) {
        const next = registry.agesById.get(age + 1);
        const home = findHomeBaseSlot(runtime, playerId);
        if (next !== undefined && home >= 0 && countAgeBuildings(runtime, playerId, age) >= next.req_buildings && canAfford(world, playerId, next.cost)) {
          enqueueCommand(world, {
            type: "ageUp",
            tick: world.tick,
            playerId,
            buildingSlot: home,
          });
        }
      }
    } else if (roll === 5) {
      const grounds = findBuildingSlot(runtime, playerId, "sling_grounds");
      const slinger = registry.unitsById.get("rock_slinger");
      if (grounds >= 0 && slinger !== undefined && canAfford(world, playerId, slinger.cost)) {
        enqueueCommand(world, {
          type: "train",
          tick: world.tick,
          playerId,
          buildingSlot: grounds,
          unitId: "rock_slinger",
        });
      } else if (civilians.length > 0) {
        const def = registry.buildingsById.get("sling_grounds");
        if (def !== undefined && canAfford(world, playerId, def.cost)) {
          const home = findHomeBaseSlot(runtime, playerId);
          enqueueCommand(world, {
            type: "build",
            tick: world.tick,
            playerId,
            entityIds: civilians.slice(0, 2),
            buildingId: "sling_grounds",
            x: fxFromInt((world.buildings.tileX[home] ?? 10) + 6),
            y: fxFromInt((world.buildings.tileY[home] ?? 10) - 5),
          });
        }
      }
    } else if (roll === 6) {
      const pit = findBuildingSlot(runtime, playerId, "cartwright_pit");
      const ram = registry.unitsById.get("spiked_ram_cart");
      if (pit >= 0 && ram !== undefined && canAfford(world, playerId, ram.cost)) {
        enqueueCommand(world, {
          type: "train",
          tick: world.tick,
          playerId,
          buildingSlot: pit,
          unitId: "spiked_ram_cart",
        });
      } else if (civilians.length > 0) {
        const def = registry.buildingsById.get("cartwright_pit");
        if (def !== undefined && canAfford(world, playerId, def.cost)) {
          const home = findHomeBaseSlot(runtime, playerId);
          enqueueCommand(world, {
            type: "build",
            tick: world.tick,
            playerId,
            entityIds: civilians.slice(0, 2),
            buildingId: "cartwright_pit",
            x: fxFromInt((world.buildings.tileX[home] ?? 10) - 5),
            y: fxFromInt((world.buildings.tileY[home] ?? 10) - 5),
          });
        }
      }
    } else if (civilians.length > 0) {
      enqueueCommand(world, {
        type: "move",
        tick: world.tick,
        playerId,
        entityIds: [civilians[nextBounded(world.rng, civilians.length)] ?? civilians[0]!],
        x: fxFromInt(nextBounded(world.rng, runtime.mapWidth)),
        y: fxFromInt(nextBounded(world.rng, runtime.mapHeight)),
      });
    }
  }
}

function findBuildingSlot(runtime: DawnRuntime, playerId: number, buildingId: string): number {
  const typeIndex = buildingTypeIndex(runtime.registry, buildingId);
  const b = runtime.world.buildings;
  for (let i = 0; i < b.count; i++) {
    if (b.alive[i] === 1 && b.owner[i] === playerId && b.typeIndex[i] === typeIndex) return i;
  }
  return -1;
}

function applyCommands(runtime: DawnRuntime): void {
  const { world, registry } = runtime;
  const queued = world.commandQueue.commands;
  for (const command of queued) {
    switch (command.type) {
      case "move":
      case "attackMove": {
        const order = command.type === "move" ? ORDER_MOVE : ORDER_ATTACK_MOVE;
        for (const id of command.entityIds) {
          if ((world.entities.alive[id] ?? 0) !== 1) continue;
          if ((world.entities.owner[id] ?? 0) !== command.playerId) continue;
          world.entities.orderType[id] = order;
          world.entities.orderX[id] = command.x;
          world.entities.orderY[id] = command.y;
          world.entities.stateFlags[id] = EntityFlag.Alive;
        }
        break;
      }
      case "attack": {
        for (const id of command.entityIds) {
          if ((world.entities.alive[id] ?? 0) !== 1) continue;
          world.entities.orderType[id] = ORDER_ATTACK;
          world.entities.orderTarget[id] = command.targetId;
          world.entities.stateFlags[id] = EntityFlag.Alive;
        }
        break;
      }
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
        const slot = spawnBuilding(world, {
          owner: command.playerId,
          typeIndex: buildingTypeIndex(registry, def.id),
          tileX: fxToInt(command.x),
          tileY: fxToInt(command.y),
          hp: def.hp,
        });
        if (slot >= 0) {
          world.buildings.buildProgress[slot] = 0;
          world.players.popCap[command.playerId] =
            (world.players.popCap[command.playerId] ?? 0) + def.pop_provide;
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
      case "ageUp": {
        const age = world.players.age[command.playerId] ?? 1;
        const next = registry.agesById.get(age + 1);
        if (next === undefined) break;
        if (countAgeBuildings(runtime, command.playerId, age) < next.req_buildings) break;
        if (!canAfford(world, command.playerId, next.cost)) break;
        deductCost(world, command.playerId, next.cost);
        runtime.ageUpRemain[command.playerId] = secondsToTicks(next.research_time_s);
        break;
      }
      case "stop":
      case "holdPosition": {
        for (const id of command.entityIds) {
          if ((world.entities.alive[id] ?? 0) !== 1) continue;
          world.entities.orderType[id] = ORDER_IDLE;
          world.entities.stateFlags[id] = EntityFlag.Alive | EntityFlag.Idle;
        }
        break;
      }
      default:
        break;
    }
  }
  world.commandQueue.commands = [];
  world.commandQueue.count = 0;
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

function audioForDamageClass(damageClass: string): number {
  if (damageClass === "ranged_arrow") return AudioEventCode.SlingSnap;
  if (damageClass === "siege") return AudioEventCode.RamCrunch;
  return AudioEventCode.ClubThud;
}

function applyDamage(runtime: DawnRuntime, attacker: number, target: number, targetIsBuilding: boolean): void {
  const { world, registry } = runtime;
  const unit = registry.units[world.entities.typeIndex[attacker] ?? 0];
  if (unit === undefined) return;
  if ((world.entities.cooldown[attacker] ?? 0) > 0) return;
  const armor = targetIsBuilding
    ? registry.buildings[world.buildings.typeIndex[target] ?? 0]?.armor_class
    : registry.units[world.entities.typeIndex[target] ?? 0]?.armor_class;
  if (armor === undefined) return;
  const multiplier = registry.damageMultiplierFx(unit.damage_class, armor);
  const attackFx = fxFromInt(unit.attack);
  const damage = fxToInt(fxMul(attackFx, multiplier));
  if (targetIsBuilding) {
    world.buildings.hp[target] = (world.buildings.hp[target] ?? 0) - damage;
    if ((world.buildings.hp[target] ?? 0) <= 0) {
      world.buildings.alive[target] = 0;
      world.buildings.stateFlags[target] = 0;
    }
  } else {
    world.entities.hp[target] = (world.entities.hp[target] ?? 0) - damage;
    if ((world.entities.hp[target] ?? 0) <= 0) {
      const owner = world.entities.owner[target] ?? 0;
      const victim = registry.units[world.entities.typeIndex[target] ?? 0];
      world.entities.alive[target] = 0;
      world.entities.stateFlags[target] = 0;
      if (victim !== undefined) {
        world.players.pop[owner] = Math.max(0, (world.players.pop[owner] ?? 0) - victim.pop);
      }
    }
  }
  world.entities.cooldown[attacker] = secondsToTicks(unit.attack_cooldown_s);
  runtime.pendingEvents.push(audioForDamageClass(unit.damage_class));
  runtime.pendingEvents.push(AudioEventCode.AlertPing);
}

function inRange(world: SimWorld, slot: number, tx: Fixed, ty: Fixed, rangeFx: Fixed): boolean {
  const dist = fxDistSq(world.entities.posX[slot] ?? 0, world.entities.posY[slot] ?? 0, tx, ty);
  const rangeSq = BigInt(rangeFx) * BigInt(rangeFx);
  return dist <= rangeSq;
}

function stepEntities(runtime: DawnRuntime): void {
  const { world, registry } = runtime;
  const aggroFx = runtime.aggroFx;

  for (let i = 0; i < world.entities.count; i++) {
    if (world.entities.alive[i] !== 1) continue;
    if ((world.entities.cooldown[i] ?? 0) > 0) {
      world.entities.cooldown[i] = (world.entities.cooldown[i] ?? 0) - 1;
    }
    const unit = registry.units[world.entities.typeIndex[i] ?? 0];
    if (unit === undefined) continue;
    const order = world.entities.orderType[i] ?? ORDER_IDLE;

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

    if (order === ORDER_ATTACK || order === ORDER_ATTACK_MOVE) {
      let target = world.entities.orderTarget[i] ?? -1;
      if (order === ORDER_ATTACK_MOVE) {
        target = -1;
        let best = aggroFx;
        for (let j = 0; j < world.entities.count; j++) {
          if (world.entities.alive[j] !== 1) continue;
          if ((world.entities.owner[j] ?? 0) === (world.entities.owner[i] ?? 0)) continue;
          if (inRange(world, i, world.entities.posX[j] ?? 0, world.entities.posY[j] ?? 0, best)) {
            target = j;
            best = unit.rangeTilesFx;
          }
        }
        if (target < 0) {
          stepToward(world, i, unit.speedTilesFx);
          continue;
        }
        world.entities.orderTarget[i] = target;
        world.entities.orderX[i] = world.entities.posX[target] ?? 0;
        world.entities.orderY[i] = world.entities.posY[target] ?? 0;
      }
      if (target >= 0 && (world.entities.alive[target] ?? 0) === 1) {
        world.entities.orderX[i] = world.entities.posX[target] ?? 0;
        world.entities.orderY[i] = world.entities.posY[target] ?? 0;
        if (inRange(world, i, world.entities.orderX[i] ?? 0, world.entities.orderY[i] ?? 0, unit.rangeTilesFx)) {
          applyDamage(runtime, i, target, false);
        } else {
          stepToward(world, i, unit.speedTilesFx);
        }
      }
      continue;
    }

    if (order === ORDER_MOVE || order === ORDER_BUILD) {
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
    }
    const remain = runtime.trainRemain[i] ?? 0;
    if (remain > 0) {
      runtime.trainRemain[i] = remain - 1;
      if (remain - 1 === 0) {
        const typeIndex = runtime.trainUnitType[i] ?? 0;
        const unit = registry.units[typeIndex];
        if (unit !== undefined) {
          spawnEntity(world, {
            owner: world.buildings.owner[i] ?? 0,
            typeIndex,
            kind: KIND_UNIT,
            x: fxFromInt((world.buildings.tileX[i] ?? 0) + 1),
            y: fxFromInt((world.buildings.tileY[i] ?? 0) + 3),
            facing: 0,
            hp: unit.hp,
          });
          const owner = world.buildings.owner[i] ?? 0;
          world.players.pop[owner] = (world.players.pop[owner] ?? 0) + unit.pop;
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

export function stepDawnRuntime(runtime: DawnRuntime, aiMode: "none" | "opponent" | "all"): void {
  runtime.pendingEvents = [];
  if (aiMode === "all") issueAiCommands(runtime, 0);
  else if (aiMode === "opponent") issueAiCommands(runtime, 1);
  applyCommands(runtime);
  stepEntities(runtime);
  stepBuildings(runtime);
  stepAgeUp(runtime);
  checkConquest(runtime);
  runtime.world.tick += 1;
}

function fxToFloat(value: number): number {
  return (value | 0) / SCALE;
}

export function serializeSnapshot(runtime: DawnRuntime): SnapshotPacket {
  const { world } = runtime;
  const hash = computeSimStateHash64(world);
  const hashLo = Number(hash & 0xffffffffn);
  const hashHi = Number((hash >> 32n) & 0xffffffffn);
  const eCount = world.entities.count;
  const bCount = world.buildings.count;
  const sCount = world.resourceSites.count;
  const pCount = world.players.count;

  const header = new Uint32Array(8);
  header[0] = SNAPSHOT_MAGIC;
  header[1] = world.tick;
  header[2] = eCount;
  header[3] = bCount;
  header[4] = sCount;
  header[5] = pCount;
  header[6] = hashLo >>> 0;
  header[7] = hashHi >>> 0;

  const floats = new Float32Array(eCount * 4 + bCount * 3 + sCount * 3 + pCount * (2 + RESOURCE_CHANNEL_COUNT));
  let f = 0;
  for (let i = 0; i < eCount; i++) {
    floats[f++] = fxToFloat(world.entities.posX[i] ?? 0);
    floats[f++] = fxToFloat(world.entities.posY[i] ?? 0);
    floats[f++] = fxToFloat(world.entities.facing[i] ?? 0);
    floats[f++] = world.entities.hp[i] ?? 0;
  }
  for (let i = 0; i < bCount; i++) {
    floats[f++] = world.buildings.tileX[i] ?? 0;
    floats[f++] = world.buildings.tileY[i] ?? 0;
    floats[f++] = world.buildings.hp[i] ?? 0;
  }
  for (let i = 0; i < sCount; i++) {
    floats[f++] = world.resourceSites.tileX[i] ?? 0;
    floats[f++] = world.resourceSites.tileY[i] ?? 0;
    floats[f++] = world.resourceSites.remaining[i] ?? 0;
  }
  for (let p = 0; p < pCount; p++) {
    floats[f++] = world.players.age[p] ?? 0;
    floats[f++] = world.players.pop[p] ?? 0;
    for (let r = 0; r < RESOURCE_CHANNEL_COUNT; r++) {
      floats[f++] = getPlayerStock(world, p, r);
    }
  }

  const uints = new Uint32Array(eCount * 4 + bCount * 4 + sCount * 2);
  let u = 0;
  for (let i = 0; i < eCount; i++) {
    uints[u++] = world.entities.alive[i] ?? 0;
    uints[u++] = world.entities.owner[i] ?? 0;
    uints[u++] = world.entities.typeIndex[i] ?? 0;
    uints[u++] = world.entities.stateFlags[i] ?? 0;
  }
  for (let i = 0; i < bCount; i++) {
    uints[u++] = world.buildings.alive[i] ?? 0;
    uints[u++] = world.buildings.owner[i] ?? 0;
    uints[u++] = world.buildings.typeIndex[i] ?? 0;
    uints[u++] = world.buildings.stateFlags[i] ?? 0;
  }
  for (let i = 0; i < sCount; i++) {
    uints[u++] = world.resourceSites.alive[i] ?? 0;
    uints[u++] = world.resourceSites.resourceIndex[i] ?? 0;
  }

  const events = Uint8Array.from(runtime.pendingEvents);
  return { tick: world.tick, hashLo, hashHi, header, floats, uints, events };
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
    scope.postMessage(
      {
        type: "snapshot",
        tick: packet.tick,
        hashLo: packet.hashLo,
        hashHi: packet.hashHi,
        header: packet.header.buffer,
        floats: packet.floats.buffer,
        uints: packet.uints.buffer,
        events: packet.events.buffer,
      },
      [packet.header.buffer, packet.floats.buffer, packet.uints.buffer, packet.events.buffer],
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
