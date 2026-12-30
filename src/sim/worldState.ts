/**
 * Structure-of-Arrays simulation world.
 * Capacity 4096 is the Wave 0 engine contract so later systems can index
 * entities, buildings, and resource sites with dense integer slots.
 */

import type { DataRegistry } from "./data/registry";
import {
  createFnv1a64,
  hashInt32Array,
  hashUint16Array,
  hashUint32Array,
  hashUint8Array,
  type SimStateHash64,
} from "./math/hash";
import { DeterministicRng } from "./math/rng";
import type { Fixed } from "./math/fixed";
import type { CommandEnqueueResult, PlayerCommand } from "./types";

/** Maximum live slots for units, buildings, and resource sites. */
export const SIM_WORLD_CAPACITY = 4096;

/** Maximum queued player commands. */
export const COMMAND_QUEUE_CAPACITY = 4096;

/** Maximum player slots. Actual match size comes from map data at lobby time. */
export const MAX_PLAYERS = 8;

/** Resource channel count matching the six entries in resources.json. */
export const RESOURCE_CHANNEL_COUNT = 6;

export const enum EntityFlag {
  Alive = 1 << 0,
  Stealthed = 1 << 1,
  Garrisoned = 1 << 2,
  Idle = 1 << 3,
}

export interface EntitySoA {
  readonly capacity: number;
  count: number;
  alive: Uint8Array;
  owner: Uint8Array;
  typeIndex: Uint16Array;
  kind: Uint8Array;
  posX: Int32Array;
  posY: Int32Array;
  facing: Int32Array;
  hp: Int32Array;
  hpMax: Int32Array;
  stateFlags: Uint32Array;
  stance: Uint8Array;
  cooldown: Int32Array;
  orderType: Uint8Array;
  orderTarget: Int32Array;
  orderX: Int32Array;
  orderY: Int32Array;
}

export interface BuildingSoA {
  readonly capacity: number;
  count: number;
  alive: Uint8Array;
  owner: Uint8Array;
  typeIndex: Uint16Array;
  tileX: Int32Array;
  tileY: Int32Array;
  hp: Int32Array;
  hpMax: Int32Array;
  buildProgress: Int32Array;
  stateFlags: Uint32Array;
  queueCount: Uint8Array;
}

export interface ResourceSiteSoA {
  readonly capacity: number;
  count: number;
  alive: Uint8Array;
  resourceIndex: Uint8Array;
  tileX: Int32Array;
  tileY: Int32Array;
  remaining: Int32Array;
  gatherers: Uint8Array;
}

export interface PlayerSoA {
  readonly capacity: number;
  count: number;
  civIndex: Uint8Array;
  age: Uint8Array;
  pop: Uint16Array;
  popCap: Uint16Array;
  /** Row-major `[player * RESOURCE_CHANNEL_COUNT + resource]`. */
  stock: Int32Array;
  defeated: Uint8Array;
}

export interface CommandQueue {
  readonly capacity: number;
  count: number;
  commands: PlayerCommand[];
}

export interface SimWorld {
  tick: number;
  seed: number;
  rng: DeterministicRng;
  entities: EntitySoA;
  buildings: BuildingSoA;
  resourceSites: ResourceSiteSoA;
  players: PlayerSoA;
  commandQueue: CommandQueue;
}

function createEntitySoA(capacity: number): EntitySoA {
  return {
    capacity,
    count: 0,
    alive: new Uint8Array(capacity),
    owner: new Uint8Array(capacity),
    typeIndex: new Uint16Array(capacity),
    kind: new Uint8Array(capacity),
    posX: new Int32Array(capacity),
    posY: new Int32Array(capacity),
    facing: new Int32Array(capacity),
    hp: new Int32Array(capacity),
    hpMax: new Int32Array(capacity),
    stateFlags: new Uint32Array(capacity),
    stance: new Uint8Array(capacity),
    cooldown: new Int32Array(capacity),
    orderType: new Uint8Array(capacity),
    orderTarget: new Int32Array(capacity),
    orderX: new Int32Array(capacity),
    orderY: new Int32Array(capacity),
  };
}

function createBuildingSoA(capacity: number): BuildingSoA {
  return {
    capacity,
    count: 0,
    alive: new Uint8Array(capacity),
    owner: new Uint8Array(capacity),
    typeIndex: new Uint16Array(capacity),
    tileX: new Int32Array(capacity),
    tileY: new Int32Array(capacity),
    hp: new Int32Array(capacity),
    hpMax: new Int32Array(capacity),
    buildProgress: new Int32Array(capacity),
    stateFlags: new Uint32Array(capacity),
    queueCount: new Uint8Array(capacity),
  };
}

function createResourceSiteSoA(capacity: number): ResourceSiteSoA {
  return {
    capacity,
    count: 0,
    alive: new Uint8Array(capacity),
    resourceIndex: new Uint8Array(capacity),
    tileX: new Int32Array(capacity),
    tileY: new Int32Array(capacity),
    remaining: new Int32Array(capacity),
    gatherers: new Uint8Array(capacity),
  };
}

function createPlayerSoA(capacity: number): PlayerSoA {
  return {
    capacity,
    count: 0,
    civIndex: new Uint8Array(capacity),
    age: new Uint8Array(capacity),
    pop: new Uint16Array(capacity),
    popCap: new Uint16Array(capacity),
    stock: new Int32Array(capacity * RESOURCE_CHANNEL_COUNT),
    defeated: new Uint8Array(capacity),
  };
}

export interface CreateSimWorldOptions {
  seed: number;
  playerCount: number;
  registry?: DataRegistry;
}

/**
 * Allocate a zeroed SoA world. Starting stocks, ages, and pop caps are applied
 * by later match-setup code from DataRegistry — this constructor does not
 * invent gameplay numbers.
 */
export function createSimWorld(options: CreateSimWorldOptions): SimWorld {
  const playerCount = options.playerCount;
  if (!Number.isInteger(playerCount) || playerCount < 1 || playerCount > MAX_PLAYERS) {
    throw new RangeError(`playerCount must be an integer in 1..${MAX_PLAYERS}`);
  }
  const world: SimWorld = {
    tick: 0,
    seed: options.seed >>> 0,
    rng: new DeterministicRng(options.seed),
    entities: createEntitySoA(SIM_WORLD_CAPACITY),
    buildings: createBuildingSoA(SIM_WORLD_CAPACITY),
    resourceSites: createResourceSiteSoA(SIM_WORLD_CAPACITY),
    players: createPlayerSoA(MAX_PLAYERS),
    commandQueue: {
      capacity: COMMAND_QUEUE_CAPACITY,
      count: 0,
      commands: [],
    },
  };
  world.players.count = playerCount;
  if (options.registry !== undefined) {
    const startAge = options.registry.ages[0];
    if (startAge !== undefined) {
      for (let p = 0; p < playerCount; p++) {
        world.players.age[p] = startAge.id;
      }
    }
  }
  return world;
}

function findFreeSlot(alive: Uint8Array, count: number, capacity: number): number {
  for (let i = 0; i < capacity; i++) {
    if (alive[i] === 0) return i;
  }
  if (count >= capacity) return -1;
  return -1;
}

export interface SpawnEntityParams {
  owner: number;
  typeIndex: number;
  kind: number;
  x: Fixed;
  y: Fixed;
  facing: Fixed;
  hp: number;
}

/** Allocate an entity slot. Returns the slot index or -1 if the world is full. */
export function spawnEntity(world: SimWorld, params: SpawnEntityParams): number {
  const slot = findFreeSlot(world.entities.alive, world.entities.count, world.entities.capacity);
  if (slot < 0) return -1;
  const e = world.entities;
  e.alive[slot] = 1;
  e.owner[slot] = params.owner;
  e.typeIndex[slot] = params.typeIndex;
  e.kind[slot] = params.kind;
  e.posX[slot] = params.x | 0;
  e.posY[slot] = params.y | 0;
  e.facing[slot] = params.facing | 0;
  e.hp[slot] = params.hp | 0;
  e.hpMax[slot] = params.hp | 0;
  e.stateFlags[slot] = EntityFlag.Alive | EntityFlag.Idle;
  e.stance[slot] = 0;
  e.cooldown[slot] = 0;
  e.orderType[slot] = 0;
  e.orderTarget[slot] = -1;
  e.orderX[slot] = 0;
  e.orderY[slot] = 0;
  if (slot + 1 > e.count) e.count = slot + 1;
  return slot;
}

export function despawnEntity(world: SimWorld, slot: number): void {
  if (slot < 0 || slot >= world.entities.capacity) return;
  world.entities.alive[slot] = 0;
  world.entities.stateFlags[slot] = 0;
}

export interface SpawnBuildingParams {
  owner: number;
  typeIndex: number;
  tileX: number;
  tileY: number;
  hp: number;
}

export function spawnBuilding(world: SimWorld, params: SpawnBuildingParams): number {
  const slot = findFreeSlot(world.buildings.alive, world.buildings.count, world.buildings.capacity);
  if (slot < 0) return -1;
  const b = world.buildings;
  b.alive[slot] = 1;
  b.owner[slot] = params.owner;
  b.typeIndex[slot] = params.typeIndex;
  b.tileX[slot] = params.tileX | 0;
  b.tileY[slot] = params.tileY | 0;
  b.hp[slot] = params.hp | 0;
  b.hpMax[slot] = params.hp | 0;
  b.buildProgress[slot] = 0;
  b.stateFlags[slot] = EntityFlag.Alive;
  b.queueCount[slot] = 0;
  if (slot + 1 > b.count) b.count = slot + 1;
  return slot;
}

export interface SpawnResourceSiteParams {
  resourceIndex: number;
  tileX: number;
  tileY: number;
  remaining: number;
}

export function spawnResourceSite(world: SimWorld, params: SpawnResourceSiteParams): number {
  const slot = findFreeSlot(
    world.resourceSites.alive,
    world.resourceSites.count,
    world.resourceSites.capacity,
  );
  if (slot < 0) return -1;
  const s = world.resourceSites;
  s.alive[slot] = 1;
  s.resourceIndex[slot] = params.resourceIndex;
  s.tileX[slot] = params.tileX | 0;
  s.tileY[slot] = params.tileY | 0;
  s.remaining[slot] = params.remaining | 0;
  s.gatherers[slot] = 0;
  if (slot + 1 > s.count) s.count = slot + 1;
  return slot;
}

export function setPlayerStock(
  world: SimWorld,
  playerId: number,
  resourceIndex: number,
  amount: number,
): void {
  if (playerId < 0 || playerId >= world.players.capacity) return;
  if (resourceIndex < 0 || resourceIndex >= RESOURCE_CHANNEL_COUNT) return;
  world.players.stock[playerId * RESOURCE_CHANNEL_COUNT + resourceIndex] = amount | 0;
}

export function getPlayerStock(world: SimWorld, playerId: number, resourceIndex: number): number {
  return world.players.stock[playerId * RESOURCE_CHANNEL_COUNT + resourceIndex] ?? 0;
}

/** Enqueue a player command for later lockstep execution. */
export function enqueueCommand(world: SimWorld, command: PlayerCommand): CommandEnqueueResult {
  if (world.commandQueue.count >= world.commandQueue.capacity) {
    return { ok: false, reason: "command queue full" };
  }
  world.commandQueue.commands.push(command);
  world.commandQueue.count = world.commandQueue.commands.length;
  return { ok: true };
}

function hashCommand(hasher: ReturnType<typeof createFnv1a64>, command: PlayerCommand): void {
  hasher.hashBytes(Array.from(command.type).map((c) => c.charCodeAt(0)));
  hasher.hashI32(command.tick);
  hasher.hashI32(command.playerId);
  switch (command.type) {
    case "move":
    case "attackMove":
      hasher.hashI32(command.x);
      hasher.hashI32(command.y);
      hasher.hashI32(command.entityIds.length);
      for (const id of command.entityIds) hasher.hashI32(id);
      break;
    case "attack":
      hasher.hashI32(command.targetId);
      hasher.hashBytes([command.targetKind.charCodeAt(0) ?? 0]);
      hasher.hashI32(command.entityIds.length);
      for (const id of command.entityIds) hasher.hashI32(id);
      break;
    case "gather":
      hasher.hashI32(command.siteId);
      hasher.hashI32(command.entityIds.length);
      for (const id of command.entityIds) hasher.hashI32(id);
      break;
    case "build":
      hasher.hashI32(command.x);
      hasher.hashI32(command.y);
      hasher.hashBytes(Array.from(command.buildingId).map((c) => c.charCodeAt(0)));
      hasher.hashI32(command.entityIds.length);
      for (const id of command.entityIds) hasher.hashI32(id);
      break;
    case "repair":
    case "populate":
      hasher.hashI32(command.buildingSlot);
      hasher.hashI32(command.entityIds.length);
      for (const id of command.entityIds) hasher.hashI32(id);
      break;
    case "stop":
    case "holdPosition":
      hasher.hashI32(command.entityIds.length);
      for (const id of command.entityIds) hasher.hashI32(id);
      break;
    case "train":
      hasher.hashI32(command.buildingSlot);
      hasher.hashBytes(Array.from(command.unitId).map((c) => c.charCodeAt(0)));
      break;
    case "research":
      hasher.hashI32(command.buildingSlot);
      hasher.hashBytes(Array.from(command.techId).map((c) => c.charCodeAt(0)));
      break;
    case "ageUp":
      hasher.hashI32(command.buildingSlot);
      break;
    case "rally":
      hasher.hashI32(command.buildingSlot);
      hasher.hashI32(command.x);
      hasher.hashI32(command.y);
      break;
    case "stance":
      hasher.hashBytes(Array.from(command.stance).map((c) => c.charCodeAt(0)));
      hasher.hashI32(command.entityIds.length);
      for (const id of command.entityIds) hasher.hashI32(id);
      break;
    default: {
      const _exhaustive: never = command;
      return _exhaustive;
    }
  }
}

/**
 * 64-bit FNV-1a hash of the full simulation state.
 * Later waves compare this digest every 20 ticks for lockstep desync detection.
 */
export function computeSimStateHash64(world: SimWorld): SimStateHash64 {
  const hasher = createFnv1a64();
  hasher.hashI32(world.tick);
  hasher.hashU32(world.seed);
  hasher.hashU32(world.rng.getState());

  const e = world.entities;
  hasher.hashI32(e.count);
  hashUint8Array(hasher, e.alive);
  hashUint8Array(hasher, e.owner);
  hashUint16Array(hasher, e.typeIndex);
  hashUint8Array(hasher, e.kind);
  hashInt32Array(hasher, e.posX);
  hashInt32Array(hasher, e.posY);
  hashInt32Array(hasher, e.facing);
  hashInt32Array(hasher, e.hp);
  hashInt32Array(hasher, e.hpMax);
  hashUint32Array(hasher, e.stateFlags);
  hashUint8Array(hasher, e.stance);
  hashInt32Array(hasher, e.cooldown);
  hashUint8Array(hasher, e.orderType);
  hashInt32Array(hasher, e.orderTarget);
  hashInt32Array(hasher, e.orderX);
  hashInt32Array(hasher, e.orderY);

  const b = world.buildings;
  hasher.hashI32(b.count);
  hashUint8Array(hasher, b.alive);
  hashUint8Array(hasher, b.owner);
  hashUint16Array(hasher, b.typeIndex);
  hashInt32Array(hasher, b.tileX);
  hashInt32Array(hasher, b.tileY);
  hashInt32Array(hasher, b.hp);
  hashInt32Array(hasher, b.hpMax);
  hashInt32Array(hasher, b.buildProgress);
  hashUint32Array(hasher, b.stateFlags);
  hashUint8Array(hasher, b.queueCount);

  const s = world.resourceSites;
  hasher.hashI32(s.count);
  hashUint8Array(hasher, s.alive);
  hashUint8Array(hasher, s.resourceIndex);
  hashInt32Array(hasher, s.tileX);
  hashInt32Array(hasher, s.tileY);
  hashInt32Array(hasher, s.remaining);
  hashUint8Array(hasher, s.gatherers);

  const p = world.players;
  hasher.hashI32(p.count);
  hashUint8Array(hasher, p.civIndex);
  hashUint8Array(hasher, p.age);
  hashUint16Array(hasher, p.pop);
  hashUint16Array(hasher, p.popCap);
  hashInt32Array(hasher, p.stock);
  hashUint8Array(hasher, p.defeated);

  hasher.hashI32(world.commandQueue.count);
  for (const command of world.commandQueue.commands) {
    hashCommand(hasher, command);
  }

  return hasher.digest();
}
