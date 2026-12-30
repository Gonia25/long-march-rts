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
import {
  RESOURCE_SITE_CAPACITY,
  copyTileMapIntoMatch,
  createMatchTables,
  type MatchTables,
} from "./world/matchState";
import type { TileMap } from "./world/tileMap";

export { RESOURCE_SITE_CAPACITY } from "./world/matchState";
export type { MatchTables } from "./world/matchState";

/** Maximum live slots for units and buildings. */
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
  match: MatchTables;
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

export function worldTileMap(world: SimWorld): TileMap {
  return {
    width: world.match.mapWidth,
    height: world.match.mapHeight,
    tiles: world.match.tiles,
    elevation: world.match.elevation,
    occupied: world.match.occupied,
  };
}

export function attachWorldMap(world: SimWorld, map: TileMap, woodRemaining?: Uint16Array): void {
  copyTileMapIntoMatch(world.match, map, woodRemaining);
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
    resourceSites: createResourceSiteSoA(RESOURCE_SITE_CAPACITY),
    players: createPlayerSoA(MAX_PLAYERS),
    commandQueue: {
      capacity: COMMAND_QUEUE_CAPACITY,
      count: 0,
      commands: [],
    },
    match: createMatchTables(1, 1),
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
  if (slot < e.count) {
    // Slots are reused after deaths. A recruit must not inherit a former
    // worker's cargo, military orders, cooldown modifiers or stun.
    const m = world.match;
    m.carryResource[slot] = m.lastResource[slot] = m.assignedSite[slot] = -1;
    m.formationCell[slot] = m.dropoffSlot[slot] = m.buildTarget[slot] = m.lastCombatTick[slot] = -1;
    for (const a of [m.carryAmount, m.gatherProgressFx, m.lastSiteX, m.lastSiteY, m.oocTicks,
      m.escapeTicks, m.stunTicks, m.firstHitReady, m.revealed, m.engageX, m.engageY,
      m.corridorX, m.corridorY, m.lastTargetX, m.lastTargetY, m.targetKind, m.persistHold,
      m.movedThisTick, ...supportTables(m)]) a[slot] = 0;
    for (const shot of m.slingImpacts) if (!shot.building && shot.target === slot) shot.target = -1;
  }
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
  world.match.rallyX[slot] = -1;
  world.match.rallyY[slot] = -1;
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
  if(world.players.defeated[command.playerId]===1) return {ok:false,reason:"defeated"};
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
    case "deliver":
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
    case "cancelLast":
      hasher.hashI32(command.buildingSlot);
      hasher.hashI32(command.expectedLength);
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

  hashMatchTables(hasher, world.match);

  return hasher.digest();
}

function hashMatchTables(
  hasher: ReturnType<typeof createFnv1a64>,
  match: MatchTables,
): void {
  hasher.hashI32(match.mapWidth);
  hasher.hashI32(match.mapHeight);
  hasher.hashI32(match.lobbyPopCap);
  hasher.hashI32(match.winner);
  hasher.hashBytes(Array.from(match.mapTypeId).map((c) => c.charCodeAt(0)));
  hasher.hashBytes(Array.from(match.mapSizeId).map((c) => c.charCodeAt(0)));
  hashUint8Array(hasher, match.tiles);
  hashUint8Array(hasher, match.elevation);
  hashUint8Array(hasher, match.occupied);
  hashUint16Array(hasher, match.woodRemaining);
  hashInt32Array(hasher, match.carryAmount);
  hashInt32Array(hasher, match.carryResource);
  hashInt32Array(hasher, match.gatherProgressFx);
  hashInt32Array(hasher, match.lastSiteX);
  hashInt32Array(hasher, match.lastSiteY);
  hashInt32Array(hasher, match.lastResource);
  hashInt32Array(hasher, match.assignedSite);
  hashInt32Array(hasher, match.dropoffSlot);
  hashInt32Array(hasher, match.buildTarget);
  hashUint8Array(hasher, match.populated);
  hashUint8Array(hasher, match.buildingComplete);
  hashInt32Array(hasher, match.farmSilo);
  hashUint8Array(hasher, match.siteKind);
  hashInt32Array(hasher, match.siteOwnerFarm);
  hashInt32Array(hasher, match.ageUpBuilding);
  hashUint8Array(hasher, match.queueKind);
  hashUint16Array(hasher, match.queueIndex);
  hashInt32Array(hasher, match.queueRemainingFx);
  hashUint8Array(hasher, match.researchedBits);
  hashInt32Array(hasher, match.lastCombatTick);
  hashInt32Array(hasher, match.oocTicks);
  hashInt32Array(hasher, match.escapeTicks);
  hashInt32Array(hasher, match.stunTicks);
  hashUint8Array(hasher, match.firstHitReady);
  hashUint8Array(hasher, match.revealed);
  hashInt32Array(hasher, match.engageX);
  hashInt32Array(hasher, match.engageY);
  hashInt32Array(hasher, match.corridorX);
  hashInt32Array(hasher, match.corridorY);
  hashInt32Array(hasher, match.lastTargetX);
  hashInt32Array(hasher, match.lastTargetY);
  hashUint8Array(hasher, match.targetKind);
  hashUint8Array(hasher, match.persistHold);
  hashUint8Array(hasher, match.movedThisTick);
  hashUint8Array(hasher, match.twinStrike);
  hashUint8Array(hasher, match.keenWatch);
  hashUint8Array(hasher, match.fog);
  hashUint8Array(hasher, match.detectors);
  hashUint8Array(hasher, match.gateOpen);
  hashInt32Array(hasher, match.rallyX);
  hashInt32Array(hasher, match.rallyY);
  hashInt32Array(hasher, match.formationCell);
  hasher.hashI32(match.slingImpacts.length);
  for (const shot of match.slingImpacts) {
    hasher.hashI32(shot.due);
    hasher.hashI32(shot.owner);
    hasher.hashI32(shot.target);
    hasher.hashI32(shot.building ? 1 : 0);
    hasher.hashI32(shot.damage);
  }
  for (const array of supportTables(match)) {
    if (array instanceof Uint8Array) hashUint8Array(hasher, array);
    else hashInt32Array(hasher, array);
  }
}

/** Combat modifiers have to survive save/load even halfway through a combo. */
function supportTables(m: MatchTables): Array<Uint8Array | Int32Array> {
  return [m.healFracFx, m.heroHitCount, m.heroFirstStrike, m.heroShieldHp, m.armorCrackTicks, m.hpBonusApplied];
}

const SAVE_MAGIC = 0x4c4d5331; // 'LMS1'

function writeTyped(view: DataView, offset: number, bytes: ArrayBufferView): number {
  const src = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  new Uint8Array(view.buffer, view.byteOffset + offset, src.byteLength).set(src);
  return offset + src.length;
}

function readTyped(view: DataView, offset: number, dest: ArrayBufferView): number {
  const out = new Uint8Array(dest.buffer, dest.byteOffset, dest.byteLength);
  out.set(new Uint8Array(view.buffer, view.byteOffset + offset, out.byteLength));
  return offset + out.length;
}

/** Binary snapshot of the full SoA world, including match tables. */
export function serializeSimWorld(world: SimWorld): ArrayBuffer {
  const match = world.match;
  const commandJson = JSON.stringify(world.commandQueue.commands);
  const commandBytes = new TextEncoder().encode(commandJson);
  const typeBytes = new TextEncoder().encode(`${match.mapTypeId}\0${match.mapSizeId}`);
  const typedBytes = (arrays: ArrayBufferView[]): number =>
    arrays.reduce((sum, arr) => sum + arr.byteLength, 0);
  const headerBytes = 13 * 4; // Through the map type string length.
  const bytes =
    headerBytes +
    typeBytes.byteLength +
    typedBytes([
      world.entities.alive,
      world.entities.owner,
      world.entities.typeIndex,
      world.entities.kind,
      world.entities.posX,
      world.entities.posY,
      world.entities.facing,
      world.entities.hp,
      world.entities.hpMax,
      world.entities.stateFlags,
      world.entities.stance,
      world.entities.cooldown,
      world.entities.orderType,
      world.entities.orderTarget,
      world.entities.orderX,
      world.entities.orderY,
      world.buildings.alive,
      world.buildings.owner,
      world.buildings.typeIndex,
      world.buildings.tileX,
      world.buildings.tileY,
      world.buildings.hp,
      world.buildings.hpMax,
      world.buildings.buildProgress,
      world.buildings.stateFlags,
      world.buildings.queueCount,
      world.resourceSites.alive,
      world.resourceSites.resourceIndex,
      world.resourceSites.tileX,
      world.resourceSites.tileY,
      world.resourceSites.remaining,
      world.resourceSites.gatherers,
      world.players.civIndex,
      world.players.age,
      world.players.pop,
      world.players.popCap,
      world.players.stock,
      world.players.defeated,
      match.tiles,
      match.elevation,
      match.occupied,
      match.woodRemaining,
      match.carryAmount,
      match.carryResource,
      match.gatherProgressFx,
      match.lastSiteX,
      match.lastSiteY,
      match.lastResource,
      match.assignedSite,
      match.dropoffSlot,
      match.buildTarget,
      match.populated,
      match.buildingComplete,
      match.farmSilo,
      match.siteKind,
      match.siteOwnerFarm,
      match.ageUpBuilding,
      match.queueKind,
      match.queueIndex,
      match.queueRemainingFx,
      match.researchedBits,
      match.lastCombatTick,
      match.oocTicks,
      match.escapeTicks,
      match.stunTicks,
      match.firstHitReady,
      match.revealed,
      match.engageX,
      match.engageY,
      match.corridorX,
      match.corridorY,
      match.lastTargetX,
      match.lastTargetY,
      match.targetKind,
      match.persistHold,
      match.movedThisTick,
      match.twinStrike,
      match.keenWatch,
      match.fog,
      match.detectors,
      match.gateOpen,
    ]) +
    4 +
    commandBytes.byteLength +
    typedBytes([match.rallyX, match.rallyY, match.formationCell, ...supportTables(match)]) +
    4 + 20 * match.slingImpacts.length;
  const buffer = new ArrayBuffer(bytes);
  const view = new DataView(buffer);
  let o = 0;
  view.setUint32(o, SAVE_MAGIC, true);
  o += 4;
  view.setInt32(o, world.tick, true);
  o += 4;
  view.setUint32(o, world.seed, true);
  o += 4;
  view.setUint32(o, world.rng.getState(), true);
  o += 4;
  view.setInt32(o, world.entities.count, true);
  o += 4;
  view.setInt32(o, world.buildings.count, true);
  o += 4;
  view.setInt32(o, world.resourceSites.count, true);
  o += 4;
  view.setInt32(o, world.players.count, true);
  o += 4;
  view.setInt32(o, match.mapWidth, true);
  o += 4;
  view.setInt32(o, match.mapHeight, true);
  o += 4;
  view.setInt32(o, match.lobbyPopCap, true);
  o += 4;
  view.setInt32(o, match.winner, true);
  o += 4;
  view.setUint32(o, typeBytes.byteLength, true);
  o += 4;
  o = writeTyped(view, o, typeBytes);
  const entityArrays: ArrayBufferView[] = [
    world.entities.alive,
    world.entities.owner,
    world.entities.typeIndex,
    world.entities.kind,
    world.entities.posX,
    world.entities.posY,
    world.entities.facing,
    world.entities.hp,
    world.entities.hpMax,
    world.entities.stateFlags,
    world.entities.stance,
    world.entities.cooldown,
    world.entities.orderType,
    world.entities.orderTarget,
    world.entities.orderX,
    world.entities.orderY,
  ];
  for (const arr of entityArrays) o = writeTyped(view, o, arr);
  const buildingArrays: ArrayBufferView[] = [
    world.buildings.alive,
    world.buildings.owner,
    world.buildings.typeIndex,
    world.buildings.tileX,
    world.buildings.tileY,
    world.buildings.hp,
    world.buildings.hpMax,
    world.buildings.buildProgress,
    world.buildings.stateFlags,
    world.buildings.queueCount,
  ];
  for (const arr of buildingArrays) o = writeTyped(view, o, arr);
  const siteArrays: ArrayBufferView[] = [
    world.resourceSites.alive,
    world.resourceSites.resourceIndex,
    world.resourceSites.tileX,
    world.resourceSites.tileY,
    world.resourceSites.remaining,
    world.resourceSites.gatherers,
  ];
  for (const arr of siteArrays) o = writeTyped(view, o, arr);
  const playerArrays: ArrayBufferView[] = [
    world.players.civIndex,
    world.players.age,
    world.players.pop,
    world.players.popCap,
    world.players.stock,
    world.players.defeated,
  ];
  for (const arr of playerArrays) o = writeTyped(view, o, arr);
  const matchArrays: ArrayBufferView[] = [
    match.tiles,
    match.elevation,
    match.occupied,
    match.woodRemaining,
    match.carryAmount,
    match.carryResource,
    match.gatherProgressFx,
    match.lastSiteX,
    match.lastSiteY,
    match.lastResource,
    match.assignedSite,
    match.dropoffSlot,
    match.buildTarget,
    match.populated,
    match.buildingComplete,
    match.farmSilo,
    match.siteKind,
    match.siteOwnerFarm,
    match.ageUpBuilding,
    match.queueKind,
    match.queueIndex,
    match.queueRemainingFx,
    match.researchedBits,
    match.lastCombatTick,
    match.oocTicks,
    match.escapeTicks,
    match.stunTicks,
    match.firstHitReady,
    match.revealed,
    match.engageX,
    match.engageY,
    match.corridorX,
    match.corridorY,
    match.lastTargetX,
    match.lastTargetY,
    match.targetKind,
    match.persistHold,
    match.movedThisTick,
    match.twinStrike,
    match.keenWatch,
    match.fog,
    match.detectors,
    match.gateOpen,
  ];
  for (const arr of matchArrays) o = writeTyped(view, o, arr);
  view.setUint32(o, commandBytes.byteLength, true);
  o += 4;
  o = writeTyped(view, o, commandBytes);
  // Extend the LMS1 payload after its length-prefixed command queue so older saves load unchanged.
  o = writeTyped(view, o, match.rallyX);
  o = writeTyped(view, o, match.rallyY);
  o = writeTyped(view, o, match.formationCell);
  view.setUint32(o, match.slingImpacts.length, true);
  o += 4;
  for (const shot of match.slingImpacts) {
    for (const value of [shot.due, shot.owner, shot.target, shot.building ? 1 : 0, shot.damage]) {
      view.setInt32(o, value, true);
      o += 4;
    }
  }
  for (const a of supportTables(match)) o = writeTyped(view, o, a);
  if (o !== buffer.byteLength) throw new Error("Invalid SimWorld save length");
  return buffer;
}

export function deserializeSimWorld(buffer: ArrayBuffer, world: SimWorld): void {
  const view = new DataView(buffer);
  let o = 0;
  const magic = view.getUint32(o, true);
  o += 4;
  if (magic !== SAVE_MAGIC) throw new Error("Invalid SimWorld save magic");
  world.tick = view.getInt32(o, true);
  o += 4;
  world.seed = view.getUint32(o, true);
  o += 4;
  world.rng.setState(view.getUint32(o, true));
  o += 4;
  world.entities.count = view.getInt32(o, true);
  o += 4;
  world.buildings.count = view.getInt32(o, true);
  o += 4;
  world.resourceSites.count = view.getInt32(o, true);
  o += 4;
  world.players.count = view.getInt32(o, true);
  o += 4;
  const mapWidth = view.getInt32(o, true);
  o += 4;
  const mapHeight = view.getInt32(o, true);
  o += 4;
  world.match.lobbyPopCap = view.getInt32(o, true);
  o += 4;
  world.match.winner = view.getInt32(o, true);
  o += 4;
  const typeLen = view.getUint32(o, true);
  o += 4;
  if (typeLen > view.byteLength - o) throw new Error("Truncated SimWorld map type");
  const typeBytes = new Uint8Array(typeLen);
  o = readTyped(view, o, typeBytes);
  const typeText = new TextDecoder().decode(typeBytes);
  const [mapTypeId, mapSizeId] = typeText.split("\0");
  world.match.mapTypeId = mapTypeId ?? "river_valley";
  world.match.mapSizeId = mapSizeId ?? "tiny";
  if (world.match.mapWidth !== mapWidth || world.match.mapHeight !== mapHeight) {
    copyTileMapIntoMatch(world.match, {
      width: mapWidth,
      height: mapHeight,
      tiles: new Uint8Array(mapWidth * mapHeight),
      elevation: new Uint8Array(mapWidth * mapHeight),
      occupied: new Uint8Array(mapWidth * mapHeight),
    });
  }
  const entityArrays: ArrayBufferView[] = [
    world.entities.alive,
    world.entities.owner,
    world.entities.typeIndex,
    world.entities.kind,
    world.entities.posX,
    world.entities.posY,
    world.entities.facing,
    world.entities.hp,
    world.entities.hpMax,
    world.entities.stateFlags,
    world.entities.stance,
    world.entities.cooldown,
    world.entities.orderType,
    world.entities.orderTarget,
    world.entities.orderX,
    world.entities.orderY,
  ];
  for (const arr of entityArrays) o = readTyped(view, o, arr);
  const buildingArrays: ArrayBufferView[] = [
    world.buildings.alive,
    world.buildings.owner,
    world.buildings.typeIndex,
    world.buildings.tileX,
    world.buildings.tileY,
    world.buildings.hp,
    world.buildings.hpMax,
    world.buildings.buildProgress,
    world.buildings.stateFlags,
    world.buildings.queueCount,
  ];
  for (const arr of buildingArrays) o = readTyped(view, o, arr);
  const siteArrays: ArrayBufferView[] = [
    world.resourceSites.alive,
    world.resourceSites.resourceIndex,
    world.resourceSites.tileX,
    world.resourceSites.tileY,
    world.resourceSites.remaining,
    world.resourceSites.gatherers,
  ];
  for (const arr of siteArrays) o = readTyped(view, o, arr);
  const playerArrays: ArrayBufferView[] = [
    world.players.civIndex,
    world.players.age,
    world.players.pop,
    world.players.popCap,
    world.players.stock,
    world.players.defeated,
  ];
  for (const arr of playerArrays) o = readTyped(view, o, arr);
  const match = world.match;
  const matchArrays: ArrayBufferView[] = [
    match.tiles,
    match.elevation,
    match.occupied,
    match.woodRemaining,
    match.carryAmount,
    match.carryResource,
    match.gatherProgressFx,
    match.lastSiteX,
    match.lastSiteY,
    match.lastResource,
    match.assignedSite,
    match.dropoffSlot,
    match.buildTarget,
    match.populated,
    match.buildingComplete,
    match.farmSilo,
    match.siteKind,
    match.siteOwnerFarm,
    match.ageUpBuilding,
    match.queueKind,
    match.queueIndex,
    match.queueRemainingFx,
    match.researchedBits,
    match.lastCombatTick,
    match.oocTicks,
    match.escapeTicks,
    match.stunTicks,
    match.firstHitReady,
    match.revealed,
    match.engageX,
    match.engageY,
    match.corridorX,
    match.corridorY,
    match.lastTargetX,
    match.lastTargetY,
    match.targetKind,
    match.persistHold,
    match.movedThisTick,
    match.twinStrike,
    match.keenWatch,
    match.fog,
    match.detectors,
    match.gateOpen,
  ];
  for (const arr of matchArrays) o = readTyped(view, o, arr);
  const commandLen = view.getUint32(o, true);
  o += 4;
  if (commandLen > view.byteLength - o) throw new Error("Truncated SimWorld command queue");
  const commandBytes = new Uint8Array(commandLen);
  o = readTyped(view, o, commandBytes);
  world.commandQueue.commands = JSON.parse(new TextDecoder().decode(commandBytes)) as PlayerCommand[];
  world.commandQueue.count = world.commandQueue.commands.length;
  match.rallyX.fill(-1);
  match.rallyY.fill(-1);
  match.formationCell.fill(-1);
  match.slingImpacts.length = 0;
  if (o < view.byteLength) {
    o = readTyped(view, o, match.rallyX);
    o = readTyped(view, o, match.rallyY);
    o = readTyped(view, o, match.formationCell);
    const count = view.getUint32(o, true);
    o += 4;
    if (count * 20 > view.byteLength - o) throw new Error("Truncated SimWorld projectiles");
    for (let i = 0; i < count; i++, o += 20) {
      match.slingImpacts.push({
        due: view.getInt32(o, true), owner: view.getInt32(o + 4, true),
        target: view.getInt32(o + 8, true), building: view.getInt32(o + 12, true) !== 0,
        damage: view.getInt32(o + 16, true),
      });
    }
  }
  for (const a of supportTables(match)) {
    if (o < view.byteLength) o = readTyped(view, o, a);
    else a.fill(0);
  }
}
