import { SAVE_MAGIC, LARGE_SAVE_MAGIC, SAVE_HEADER_BYTES } from "./serialization/saveHeader";
import { fortCapacity, footSoldier } from "./data/forts";
import { ACTIONS } from "./data/actions";
/**
 * Structure-of-Arrays simulation world.
 * Separate unit, building and resource tables use stable integer slots.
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
  QUEUE_SLOT_CAP,
  QueueKindCode,
  copyTileMapIntoMatch,
  createMatchTables,
  createUnitTables,
  resizeMatchMap,
  type MatchTables,
} from "./world/matchState";
import { fortTarget, loadingPlan, NavalOrder, seatCost } from "./world/navalOrders";
import { OrderKind } from "./world/economyOrders";
import {homeBasePopulateCap} from "./world/dataAccess";
import { resetEraSlot } from "./world/eraColumns";
import {invalidatePresentationIdentity} from "./world/presentationIdentity";
import type { TileMap } from "./world/tileMap";
import { MAX_PLAYERS, SIM_WORLD_CAPACITY, unitCapacity } from "./world/capacity";

export { RESOURCE_SITE_CAPACITY } from "./world/matchState";
export type { MatchTables } from "./world/matchState";

export { MAX_PLAYERS, MAX_UNIT_SLOTS, SIM_WORLD_CAPACITY, unitCapacity } from "./world/capacity";

/** Maximum queued player commands. */
export const COMMAND_QUEUE_CAPACITY = 4096;

/** Resource channel count matching the six entries in resources.json. */
export const RESOURCE_CHANNEL_COUNT = 6;

export const enum EntityFlag {
  Alive = 1 << 0,
  Stealthed = 1 << 1,
  Garrisoned = 1 << 2,
  Idle = 1 << 3,
  /** Identity-preserved hidden civilian in a marked Home Base. */
  HomeResident = 1 << 4,
}

export const enum BuildingFlag {
  /** Optional per-home toggle, stored in the existing building state flags. */
  AutoGather = 1 << 4,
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

function createEntityColumns(capacity: number) {
  return {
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

function createEntitySoA(capacity: number): EntitySoA {
  return { capacity, count: 0, ...createEntityColumns(capacity) };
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
  populationCap?: number;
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
  const units = unitCapacity(playerCount, options.populationCap);
  const world: SimWorld = {
    tick: 0,
    seed: options.seed >>> 0,
    rng: new DeterministicRng(options.seed),
    entities: createEntitySoA(units),
    buildings: createBuildingSoA(SIM_WORLD_CAPACITY),
    resourceSites: createResourceSiteSoA(RESOURCE_SITE_CAPACITY),
    players: createPlayerSoA(MAX_PLAYERS),
    commandQueue: {
      capacity: COMMAND_QUEUE_CAPACITY,
      count: 0,
      commands: [],
    },
    match: createMatchTables(1, 1, units),
  };
  world.players.count = playerCount;
  world.match.lobbyPopCap = options.populationCap ?? 0;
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

function findFreeSlot(alive: Uint8Array, _count: number, capacity: number, orders?: Uint8Array): number {
  // Native typed-array search skips occupied prefixes without maintaining
  // an allocator cache that could miss direct simulation/save writes.
  // Embarked passengers still reserve their original slot, and callers'
  // command/resource reservations continue to decide the final candidate.
  let slot=alive.indexOf(0);
  while(slot>=0&&slot<capacity){
    if(orders?.[slot]!==NavalOrder.Embarked)return slot;
    // Large embarked blocks would otherwise make one native search per
    // reserved passenger. Scan a short exact run, then skip the next
    // occupied prefix natively.
    const end=Math.min(capacity,slot+64);
    for(let i=slot+1;i<end;i++){
      if(alive[i]===0&&orders?.[i]!==NavalOrder.Embarked)return i;
    }
    slot=alive.indexOf(0,end);
  }
  return -1;
}

/** Commands already queued for a later tick name stable slot IDs. Until
 * consumed, a destroyed subject/target cannot be recycled into an
 * unrelated actor or building that would accept that old command. */
function freeCommandSafeSlot(world:SimWorld,kind:"unit"|"building"):number {
  const table=kind==="unit"?world.entities:world.buildings;
  const orders=kind==="unit"?world.entities.orderType:undefined;
  const first=findFreeSlot(table.alive,table.count,table.capacity,orders);
  if(first<0 || !world.commandQueue.count)return first;
  const held=new Set<number>();
  const reserve=(id:number)=>{
    if(id>=first && id<table.capacity && !table.alive[id])held.add(id);
  };
  for(const command of world.commandQueue.commands){
    if(kind==="unit"){
      if("entityIds" in command)for(const id of command.entityIds)reserve(id);
      if(command.type==="embark" || command.type==="land")reserve(command.transport);
      if(command.type==="ability" && command.action!=="launch")reserve(command.source);
    }else{
      if("buildingSlot" in command)reserve(command.buildingSlot);
      if(command.type==="ability" && command.action==="launch")reserve(command.source);
    }
    if(command.type==="attack" && command.targetKind===kind)reserve(command.targetId);
  }
  for(let id=first;id<table.capacity;id++){
    if(!table.alive[id] && orders?.[id]!==NavalOrder.Embarked && !held.has(id))return id;
  }
  return -1;
}

export function freeBuildingSlot(world:SimWorld):number {
  return freeCommandSafeSlot(world,"building");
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
  const slot = freeCommandSafeSlot(world,"unit");
  if (slot < 0) return -1;
  const e = world.entities;
  if (slot < e.count) {
    invalidatePresentationIdentity(world,slot);
    resetEraSlot(world, slot, false);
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
  const slot = freeBuildingSlot(world);
  if (slot < 0) return -1;
  const b = world.buildings;
  if (slot < b.count) {invalidatePresentationIdentity(world,~slot);resetEraSlot(world, slot, true);}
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

/** A dead resource remains an identity while workers return its cargo,
 * reach the last known location, or a queued command still references it.
 * The old coordinates/kind must survive until those real orders finish.
 * This is derived from existing save columns, not persistent allocator state. */
export function freeResourceSiteSlot(world:SimWorld):number {
  const {resourceSites:s,entities:e,match:m,commandQueue:q}=world;
  const first=findFreeSlot(s.alive,s.count,s.capacity);
  if(first<0)return -1;
  if(first>=s.count && !q.count)return first;
  const held=new Set<number>();
  const reserve=(site:number)=>{
    if(site>=0 && site<s.capacity && !s.alive[site])held.add(site);
  };
  for(let i=0;i<e.count;i++){
    if(!e.alive[i])continue;
    const order=e.orderType[i]!;
    if(order===OrderKind.Gather || order===OrderKind.Dropoff || order===OrderKind.SeekLast){
      reserve(m.assignedSite[i]!);
      reserve(e.orderTarget[i]!);
    }
  }
  for(const command of q.commands){
    if(command.type==="gather")reserve(command.siteId);
    else if(command.type==="attack" && command.targetKind==="resourceSite")reserve(command.targetId);
  }
  for(let i=first;i<s.capacity;i++)if(!s.alive[i] && !held.has(i))return i;
  return -1;
}

export function spawnResourceSite(world: SimWorld, params: SpawnResourceSiteParams): number {
  const slot = freeResourceSiteSlot(world);
  if (slot < 0) return -1;
  const s = world.resourceSites;
  s.alive[slot] = 1;
  s.resourceIndex[slot] = params.resourceIndex;
  s.tileX[slot] = params.tileX | 0;
  s.tileY[slot] = params.tileY | 0;
  s.remaining[slot] = params.remaining | 0;
  s.gatherers[slot] = 0;
  world.match.siteKind[slot]=0; // Generic; actual producer sets its kind.
  world.match.siteOwnerFarm[slot]=-1;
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
    case "patrol":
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
    case "embark":
      hasher.hashI32(command.transport);
      hasher.hashI32(command.entityIds.length);
      for (const id of command.entityIds)hasher.hashI32(id);
      break;
    case "land":
      hasher.hashI32(command.transport);
      hasher.hashI32(command.x);
      hasher.hashI32(command.y);
      break;
    case "ability":
      hasher.hashI32(ACTIONS.indexOf(command.action));
      hasher.hashI32(command.source);
      hasher.hashI32(command.x);
      hasher.hashI32(command.y);
      break;
    case "rally":
      hasher.hashI32(command.buildingSlot);
      hasher.hashI32(command.x);
      hasher.hashI32(command.y);
      break;
    case "autoGather":
      hasher.hashI32(command.buildingSlot);
      hasher.hashI32(command.enabled?1:0);
      break;
    case "clearRally":
    case "releaseResidents":
      hasher.hashI32(command.buildingSlot);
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

// LMS1 and existing replay fingerprints include the entire first 4096
// slots, even when empty. Additional units use the high-water mark, never
// an implementation-dependent reserve size. Keep dead slots in this prefix
// so a reused slot has the same deterministic prior state after a load.
const entityKeys = Object.keys(createEntityColumns(0)) as (keyof ReturnType<typeof createEntityColumns>)[];
const unitKeys = Object.keys(createUnitTables(0)) as (keyof ReturnType<typeof createUnitTables>)[];
type Column = Int32Array | Uint32Array | Uint16Array | Uint8Array;

function prefix<T extends Record<K, Column>, K extends keyof T>(table: T, keys: K[], end: number): T {
  const view = { ...table };
  for (const key of keys) view[key] = table[key].subarray(0, end) as T[K];
  return view;
}

function wireWorld(world: SimWorld, count = world.entities.count): SimWorld {
  const end = Math.max(SIM_WORLD_CAPACITY, count);
  if (end === world.entities.capacity) return world;
  return {
    ...world,
    entities: prefix(world.entities, entityKeys, end),
    match: prefix(world.match, unitKeys, end),
  };
}

/**
 * 64-bit FNV-1a hash of the full simulation state.
 * Later waves compare this digest every 20 ticks for lockstep desync detection.
 */
export function computeSimStateHash64(source: SimWorld): SimStateHash64 {
  const world = wireWorld(source);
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


function typedBytes(arrays: ArrayBufferView[]): number {
  return arrays.reduce((sum, arr) => sum + arr.byteLength, 0);
}

/** LMS1 column order is part of the save format. Use this same list for
 * sizing, writing, validating and reading, including resized maps. */
function saveColumns(world: SimWorld, match: MatchTables): ArrayBufferView[] {
  return [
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
  ];
}

/** Binary snapshot of the full SoA world, including match tables. */
export function serializeSimWorld(source: SimWorld): ArrayBuffer {
  const world = wireWorld(source);
  const match = world.match;
  const commandJson = JSON.stringify(world.commandQueue.commands);
  const commandBytes = new TextEncoder().encode(commandJson);
  const typeBytes = new TextEncoder().encode(`${match.mapTypeId}\0${match.mapSizeId}`);
  const columns = saveColumns(world, match);
  const bytes =
    SAVE_HEADER_BYTES +
    typeBytes.byteLength +
    typedBytes(columns) +
    4 +
    commandBytes.byteLength +
    typedBytes([match.rallyX, match.rallyY, match.formationCell, ...supportTables(match)]) +
    4 + 20 * match.slingImpacts.length;
  const buffer = new ArrayBuffer(bytes);
  const view = new DataView(buffer);
  let o = 0;
  view.setUint32(o, world.entities.count > SIM_WORLD_CAPACITY ? LARGE_SAVE_MAGIC : SAVE_MAGIC, true);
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
  for (const column of columns) o = writeTyped(view, o, column);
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

/** Queue entries are read as plain JSON. Reject malformed records here,
 * before a later step can dereference a missing selection or content ID. */
function validSavedCommand(value: unknown, players: number, unitSlots: number,allowHomeOrders=false): boolean {
  if (!value || typeof value !== "object") return false;
  const c = value as Record<string, unknown>;
  const slot = (v: unknown, upper: number) => typeof v === "number" && Number.isInteger(v) && v >= 0 && v < upper;
  if (!slot(c.playerId, players) || !slot(c.tick, 0x80000000)) return false;
  const ids = () => Array.isArray(c.entityIds) && c.entityIds.every(id => slot(id, unitSlots));
  const fixed = (v: unknown) => typeof v === "number" && (v | 0) === v;
  const point = () => fixed(c.x) && fixed(c.y);
  const building = () => slot(c.buildingSlot, SIM_WORLD_CAPACITY);
  switch (c.type) {
    case "attackMove":
    case "patrol":
    case "move": return ids() && point();
    case "attack": return ids() && slot(c.targetId, c.targetKind === "resourceSite" ? RESOURCE_SITE_CAPACITY :
      c.targetKind === "unit" ? unitSlots : SIM_WORLD_CAPACITY) &&
      (c.targetKind === "unit" || c.targetKind === "building" || c.targetKind === "resourceSite");
    case "gather": return ids() && slot(c.siteId, RESOURCE_SITE_CAPACITY);
    case "build": return ids() && point() && typeof c.buildingId === "string";
    case "repair":
    case "populate":
    case "deliver": return ids() && building();
    case "holdPosition":
    case "stop": return ids();
    case "stance": return ids() &&
      (c.stance === "aggressive" || c.stance === "defensive" || c.stance === "standGround" || c.stance === "hold");
    case "train": return building() && typeof c.unitId === "string";
    case "research": return building() && typeof c.techId === "string";
    case "ageUp": return building();
    case "embark": return slot(c.transport,unitSlots) && ids();
    case "land": return slot(c.transport,unitSlots) && point();
    case "ability": return ACTIONS.some(action=>action===c.action) &&
      slot(c.source, c.action==="launch" ? SIM_WORLD_CAPACITY : unitSlots) && point();
    case "rally": return building() && point();
    case "autoGather": return allowHomeOrders && building() && typeof c.enabled==="boolean";
    case "clearRally":
    case "releaseResidents": return allowHomeOrders && building();
    case "cancelLast": return building() && Number.isInteger(c.expectedLength);
    case "tribute": return slot(c.targetPlayer, players) && slot(c.resourceIndex, RESOURCE_CHANNEL_COUNT) && Number.isInteger(c.amount);
    default: return false;
  }
}

/** Validate the active production rows before a save can mutate the world.
 * An unknown queue code used to be interpreted as an age advance; corrupted
 * packed IDs could silently disappear or set a player to an impossible age.
 * The layout and the optional legacy trailer remain unchanged. */
function validateProductionRows(
  view:DataView,start:number,columns:ArrayBufferView[],packet:SimWorld,
  buildings:number,players:number,registry?:DataRegistry,
):void {
  const b=packet.buildings,m=packet.match;
  const offset=(column:ArrayBufferView)=>start+typedBytes(columns.slice(0,columns.indexOf(column)));
  const alive=offset(b.alive),owners=offset(b.owner),ages=offset(packet.players.age);
  const kinds=offset(m.queueKind),indices=offset(m.queueIndex),timers=offset(m.queueRemainingFx);
  for(let slot=0;slot<buildings;slot++){
    if(view.getUint8(alive+slot)!==1)continue;
    let hasAge=false;
    for(let n=0;n<QUEUE_SLOT_CAP;n++){
      const row=slot*QUEUE_SLOT_CAP+n,kind=view.getUint8(kinds+row);
      if(kind===QueueKindCode.Empty)break;
      const packed=view.getUint16(indices+2*row,true),remaining=view.getInt32(timers+4*row,true);
      const owner=view.getUint8(owners+slot);
      const unit=kind===QueueKindCode.Unit,tech=kind===QueueKindCode.Tech,age=kind===QueueKindCode.Age;
      if(owner>=players||remaining<0||(!unit&&!tech&&!age)||
        (registry&&unit&&(packed&2047)>=registry.units.length+registry.mercenaries.length)||
        (registry&&tech&&packed>=registry.technologies.length)||
        (age&&(hasAge||packed!==view.getUint8(ages+owner)+1||
          (registry&&!registry.agesById.has(packed)))))
        throw new Error("Invalid production queue in save");
      if(age)hasAge=true;
    }
  }
}

/** A broken passenger link would reserve a slot permanently. Check the
 * incoming columns in place, before assigning even the tick to the world.
 * DataView handles the variable-length map name before the typed payload. */
function validatePassengers(
  view: DataView, start: number, columns: ArrayBufferView[], packet: SimWorld, count: number, buildings: number, players: number,
  registry?: DataRegistry, allowHomeResidents=false,
): void {
  const { entities: e, buildings: b, match: m } = packet;
  const offset = (column: ArrayBufferView) => start + typedBytes(columns.slice(0, columns.indexOf(column)));
  const orders = new Uint8Array(view.buffer, offset(e.orderType), count);
  const alive = offset(e.alive), owner = offset(e.owner), target = offset(e.orderTarget);
  const flags = offset(e.stateFlags), type = offset(e.typeIndex), hp = offset(e.hp);
  // A malformed flag on an active/nonreserved actor must not bypass the
  // passenger scan or silently become an anonymous saved resident.
  for(let i=0;i<count;i++)if(view.getUint32(flags+4*i,true)&EntityFlag.HomeResident){
    if(!allowHomeResidents||orders[i]!==NavalOrder.Embarked||view.getUint8(alive+i)!==0||
      (view.getUint32(flags+4*i,true)&EntityFlag.Alive)!==0)
      throw new Error("Invalid home resident in save");
  }
  const standing = offset(b.alive), complete = offset(m.buildingComplete);
  const fortOwner = offset(b.owner), fortType = offset(b.typeIndex), populated=offset(m.populated),buildingFlags=offset(b.stateFlags);
  for(let i=0;i<buildings;i++)if(view.getUint32(buildingFlags+4*i,true)&BuildingFlag.AutoGather){
    if(!allowHomeResidents||!registry||view.getUint8(standing+i)!==1||!view.getUint8(complete+i)||
      registry.buildings[view.getUint16(fortType+2*i,true)]?.id!=="home_base")
      throw new Error("Invalid home auto-gather flag in save");
  }
  let slot = orders.indexOf(NavalOrder.Embarked);
  if (slot < 0) return;
  const loads = new Map<number, number>();
  for (; slot >= 0; slot = orders.indexOf(NavalOrder.Embarked, slot + 1)) {
    const carrier = view.getInt32(target + 4 * slot, true);
    const player = view.getUint8(owner + slot);
    const id = view.getUint16(type + 2 * slot, true);
    const homeResident=!!(view.getUint32(flags+4*slot,true)&EntityFlag.HomeResident);
    if (carrier === -1 || view.getUint8(alive + slot) || player >= players ||
        !(view.getUint32(flags + 4 * slot, true) & EntityFlag.Garrisoned) || view.getInt32(hp + 4 * slot, true) <= 0) {
      throw new Error("Invalid passenger in save");
    }
    if (carrier < 0) {
      const fort = fortTarget(carrier);
      if (fort >= buildings || view.getUint8(standing + fort) !== 1 || !view.getUint8(complete + fort) ||
          view.getUint8(fortOwner + fort) !== player) throw new Error("Invalid garrison in save");
      if(homeResident){
        if(!allowHomeResidents||!registry||registry.buildings[view.getUint16(fortType+2*fort,true)]?.id!=="home_base"||
          registry.units[id]?.id!=="civilian")throw new Error("Invalid home resident in save");
        const load=(loads.get(carrier)??0)+1,total=view.getUint8(populated+fort);
        if(load>total||total>homeBasePopulateCap(registry))throw new Error("Invalid home resident count in save");
        loads.set(carrier,load);continue;
      }
      if (!registry) continue;
      const def = registry.buildings[view.getUint16(fortType + 2 * fort, true)];
      const load = (loads.get(carrier) ?? 0) + 1;
      if (!def || !footSoldier(registry.units[id]) || load > fortCapacity(registry, def.id)) {
        throw new Error("Invalid garrison troops in save");
      }
      loads.set(carrier, load);
      continue;
    }
    if (homeResident || carrier >= count || view.getUint8(alive + carrier) !== 1 || view.getUint8(owner + carrier) !== player) {
      throw new Error("Invalid passenger vessel in save");
    }
    if (!registry) continue;
    const plan = loadingPlan(registry.units[view.getUint16(type + 2 * carrier, true)]);
    if (!plan) throw new Error("Invalid passenger vessel in save");
    const weight = seatCost(plan, registry.units[id] ?? registry.mercenaries[id - registry.units.length]);
    const load = (loads.get(carrier) ?? 0) + weight;
    if (load > plan.credits) throw new Error("Invalid passenger load in save");
    loads.set(carrier, load);
  }
}

/** Check all variable-sized sections before touching the live world. A
 * failed load must leave its arrays, active orders and RNG usable. */
export function deserializeSimWorld(buffer: ArrayBuffer, world: SimWorld, registry?: DataRegistry,allowHomeResidents=false): void {
  const view = new DataView(buffer);
  if (view.byteLength < SAVE_HEADER_BYTES) throw new Error("Truncated SimWorld header");
  const magic = view.getUint32(0, true);
  if (magic !== SAVE_MAGIC && magic !== LARGE_SAVE_MAGIC) throw new Error("Invalid SimWorld save magic");
  const tick = view.getInt32(4, true);
  const entities = view.getInt32(16, true), buildings = view.getInt32(20, true);
  const sites = view.getInt32(24, true), players = view.getInt32(28, true);
  const width = view.getInt32(32, true), height = view.getInt32(36, true);
  const winner = view.getInt32(44, true);
  const popCap = view.getInt32(40, true);
  const capacity = unitCapacity(players, popCap);
  const unitSlots = Math.max(SIM_WORLD_CAPACITY, entities);
  if (tick < 0 || entities < 0 || entities > capacity ||
      (entities > SIM_WORLD_CAPACITY) !== (magic === LARGE_SAVE_MAGIC) ||
      buildings < 0 || buildings > world.buildings.capacity ||
      sites < 0 || sites > world.resourceSites.capacity ||
      players < 1 || players > world.players.capacity || winner < -1 || winner >= players) {
    throw new Error("Invalid SimWorld slot counts or match state");
  }
  // Three terrain bytes, a wood count, and two visibility planes per
  // player must all fit in the payload even before allocating a new map.
  if (width <= 0 || height <= 0 || width * height * (5 + 2 * world.players.capacity) > view.byteLength) {
    throw new Error("Invalid SimWorld map dimensions");
  }
  const typeLen = view.getUint32(48, true);
  const dataStart = SAVE_HEADER_BYTES + typeLen;
  if (dataStart > view.byteLength) throw new Error("Truncated SimWorld map type");
  const decode = new TextDecoder("utf-8", { fatal: true });
  const typeText = decode.decode(new Uint8Array(buffer, SAVE_HEADER_BYTES, typeLen));
  const [mapTypeId, mapSizeId] = typeText.split("\0");

  const match = world.match;
  // Raw restore can load a larger lobby into a fresh smaller world. Live
  // runtimes verify their lobby before loading so their bound arrays stay put.
  const grow = capacity > world.entities.capacity;
  const pool = grow ? createEntitySoA(capacity) : world.entities;
  const tables = grow ? { ...match, ...createUnitTables(capacity) } : { ...match };
  if (match.mapWidth !== width || match.mapHeight !== height) resizeMatchMap(tables, width, height);
  const packet = wireWorld({ ...world, entities: pool, match: tables }, entities);
  const columns = saveColumns(packet, packet.match);
  let o = dataStart + typedBytes(columns);
  if (o + 4 > view.byteLength) throw new Error("Truncated SimWorld tables");
  validatePassengers(view, dataStart, columns, packet, entities, buildings, players, registry,allowHomeResidents);
  validateProductionRows(view,dataStart,columns,packet,buildings,players,registry);
  const commandLen = view.getUint32(o, true);
  o += 4;
  if (commandLen > view.byteLength - o) throw new Error("Truncated SimWorld command queue");
  const commands: unknown = JSON.parse(decode.decode(new Uint8Array(buffer, o, commandLen)));
  if (!Array.isArray(commands) || commands.length > world.commandQueue.capacity ||
      !commands.every(c => validSavedCommand(c, players, unitSlots,allowHomeResidents))) throw new Error("Invalid SimWorld command queue");
  o += commandLen;

  const formation = [match.rallyX, match.rallyY, packet.match.formationCell];
  const support = supportTables(packet.match);
  const hasTrailer = o < view.byteLength;
  const trailerStart = o;
  const impacts: MatchTables["slingImpacts"] = [];
  if (hasTrailer) {
    o += typedBytes(formation);
    if (o + 4 > view.byteLength) throw new Error("Truncated SimWorld formation");
    const count = view.getUint32(o, true);
    o += 4;
    if (count * 20 > view.byteLength - o) throw new Error("Truncated SimWorld projectiles");
    for (let i = 0; i < count; i++, o += 20) {
      const due = view.getInt32(o, true), owner = view.getInt32(o + 4, true);
      const target = view.getInt32(o + 8, true), kind = view.getInt32(o + 12, true);
      const damage = view.getInt32(o + 16, true);
      // -1 marks a stone whose target died before it arrived.
      if (due < 0 || owner < 0 || owner >= players || target < -1 || target >= (kind ? buildings : entities) ||
          (kind !== 0 && kind !== 1) || damage < 0) throw new Error("Invalid SimWorld projectile");
      impacts.push({ due, owner, target, building: kind === 1, damage });
    }
  }
  // Earlier LMS1 files end at the queue or after the last projectile.
  const hasSupport = o < view.byteLength;
  if ((hasSupport || magic === LARGE_SAVE_MAGIC) && view.byteLength - o !== typedBytes(support)) {
    throw new Error("Invalid SimWorld support tables");
  }

  // Commit only after the whole packet is readable. Retain all existing
  // references on a same-size map, including the fog planes used by AI.
  world.tick = tick;
  world.seed = view.getUint32(8, true);
  world.rng.setState(view.getUint32(12, true));
  if (grow) world.entities = pool;
  else if (pool.count > unitSlots) {
    // A smaller save may replace a battle that had used extra slots.
    // Clear stale units, including sentinel-valued targets and combat state.
    const defaults = createUnitTables(1);
    for (const key of entityKeys) pool[key].fill(0, unitSlots);
    for (const key of unitKeys) tables[key].fill(defaults[key][0]!, unitSlots);
  }
  world.entities.count = entities;
  world.buildings.count = buildings;
  world.resourceSites.count = sites;
  world.players.count = players;
  world.commandQueue.commands = commands;
  world.commandQueue.count = commands.length;
  Object.assign(match, tables);
  match.lobbyPopCap = popCap;
  match.winner = winner;
  match.mapTypeId = mapTypeId ?? "river_valley";
  match.mapSizeId = mapSizeId ?? "tiny";
  let offset = dataStart;
  for (const column of columns) offset = readTyped(view, offset, column);
  offset = trailerStart;
  for (const column of formation) {
    if (hasTrailer) offset = readTyped(view, offset, column);
    else column.fill(-1);
  }
  match.slingImpacts.length = 0;
  for (const shot of impacts) match.slingImpacts.push(shot);
  for (const column of support) {
    if (hasSupport) o = readTyped(view, o, column);
    else column.fill(0);
  }
}
