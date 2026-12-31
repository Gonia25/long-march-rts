/**
 * Deterministic match tables folded into SimWorld.
 * Economy, combat, fog, map, queues, and researched techs live here so
 * computeSimStateHash64 and serializeSimWorld cover the full simulation.
 */

import { createEmptyTileMap, type TileMap } from "./tileMap";
import { MAX_PLAYERS as PLAYER_CAPACITY, SIM_WORLD_CAPACITY } from "./capacity";

const TECH_BIT_BYTES = PLAYER_CAPACITY * 8;

/** Resource sites have their own pool so clustered forests fit Huge maps. */
export const RESOURCE_SITE_CAPACITY = 8192;

export const QUEUE_SLOT_CAP = 8;

export const enum QueueKindCode {
  Empty = 0,
  Unit = 1,
  Tech = 2,
  Age = 3,
}

/** A stone already in flight hits its original target even if the slinger dies. */
export interface SlingImpact {
  due: number;
  owner: number;
  target: number;
  building: boolean;
  damage: number;
}

interface UnitTables {
  carryAmount: Int32Array;
  carryResource: Int32Array;
  gatherProgressFx: Int32Array;
  lastSiteX: Int32Array;
  lastSiteY: Int32Array;
  lastResource: Int32Array;
  assignedSite: Int32Array;
  dropoffSlot: Int32Array;
  buildTarget: Int32Array;
  lastCombatTick: Int32Array;
  oocTicks: Int32Array;
  escapeTicks: Int32Array;
  stunTicks: Int32Array;
  firstHitReady: Uint8Array;
  revealed: Uint8Array;
  engageX: Int32Array;
  engageY: Int32Array;
  corridorX: Int32Array;
  corridorY: Int32Array;
  lastTargetX: Int32Array;
  lastTargetY: Int32Array;
  targetKind: Uint8Array;
  persistHold: Uint8Array;
  movedThisTick: Uint8Array;
  formationCell: Int32Array;
  healFracFx: Int32Array;
  heroHitCount: Uint8Array;
  heroFirstStrike: Uint8Array;
  heroShieldHp: Int32Array;
  armorCrackTicks: Int32Array;
  hpBonusApplied: Uint8Array;
}

export interface MatchTables extends UnitTables {
  mapWidth: number;
  mapHeight: number;
  mapTypeId: string;
  mapSizeId: string;
  lobbyPopCap: number;
  winner: number;
  tiles: Uint8Array;
  elevation: Uint8Array;
  occupied: Uint8Array;
  woodRemaining: Uint16Array;
  populated: Uint8Array;
  buildingComplete: Uint8Array;
  farmSilo: Int32Array;
  siteKind: Uint8Array;
  siteOwnerFarm: Int32Array;
  ageUpBuilding: Int32Array;
  queueKind: Uint8Array;
  queueIndex: Uint16Array;
  queueRemainingFx: Int32Array;
  researchedBits: Uint8Array;
  twinStrike: Uint8Array;
  keenWatch: Uint8Array;
  fog: Uint8Array;
  detectors: Uint8Array;
  gateOpen: Uint8Array;
  rallyX: Int32Array;
  rallyY: Int32Array;
  slingImpacts: SlingImpact[];
}

function fillI32(capacity: number, fill: number): Int32Array {
  const arr = new Int32Array(capacity);
  if (fill !== 0) arr.fill(fill);
  return arr;
}

/** Keep per-unit fields separate from the independent building, player and
 * terrain pools. The save codec also uses this schema to map LMS1 columns. */
export function createUnitTables(capacity: number): UnitTables {
  return {
    carryAmount: new Int32Array(capacity),
    carryResource: fillI32(capacity, -1),
    gatherProgressFx: new Int32Array(capacity),
    lastSiteX: new Int32Array(capacity),
    lastSiteY: new Int32Array(capacity),
    lastResource: fillI32(capacity, -1),
    assignedSite: fillI32(capacity, -1),
    dropoffSlot: fillI32(capacity, -1),
    buildTarget: fillI32(capacity, -1),
    lastCombatTick: fillI32(capacity, -1),
    oocTicks: new Int32Array(capacity),
    escapeTicks: new Int32Array(capacity),
    stunTicks: new Int32Array(capacity),
    firstHitReady: new Uint8Array(capacity),
    revealed: new Uint8Array(capacity),
    engageX: new Int32Array(capacity),
    engageY: new Int32Array(capacity),
    corridorX: new Int32Array(capacity),
    corridorY: new Int32Array(capacity),
    lastTargetX: new Int32Array(capacity),
    lastTargetY: new Int32Array(capacity),
    targetKind: new Uint8Array(capacity),
    persistHold: new Uint8Array(capacity),
    movedThisTick: new Uint8Array(capacity),
    formationCell: fillI32(capacity, -1),
    healFracFx: new Int32Array(capacity),
    heroHitCount: new Uint8Array(capacity),
    heroFirstStrike: new Uint8Array(capacity),
    heroShieldHp: new Int32Array(capacity),
    armorCrackTicks: new Int32Array(capacity),
    hpBonusApplied: new Uint8Array(capacity),
  };
}

export function createMatchTables(mapWidth = 1, mapHeight = 1, units = SIM_WORLD_CAPACITY): MatchTables {
  const tiles = Math.max(1, mapWidth * mapHeight);
  return {
    mapWidth,
    mapHeight,
    ...createUnitTables(units),
    mapTypeId: "river_valley",
    mapSizeId: "tiny",
    lobbyPopCap: 0,
    winner: -1,
    tiles: new Uint8Array(tiles),
    elevation: new Uint8Array(tiles),
    occupied: new Uint8Array(tiles),
    woodRemaining: new Uint16Array(tiles),
    populated: new Uint8Array(SIM_WORLD_CAPACITY),
    buildingComplete: new Uint8Array(SIM_WORLD_CAPACITY),
    farmSilo: fillI32(SIM_WORLD_CAPACITY, -1),
    siteKind: new Uint8Array(RESOURCE_SITE_CAPACITY),
    siteOwnerFarm: fillI32(RESOURCE_SITE_CAPACITY, -1),
    ageUpBuilding: fillI32(PLAYER_CAPACITY, -1),
    queueKind: new Uint8Array(SIM_WORLD_CAPACITY * QUEUE_SLOT_CAP),
    queueIndex: new Uint16Array(SIM_WORLD_CAPACITY * QUEUE_SLOT_CAP),
    queueRemainingFx: new Int32Array(SIM_WORLD_CAPACITY * QUEUE_SLOT_CAP),
    researchedBits: new Uint8Array(TECH_BIT_BYTES),
    twinStrike: new Uint8Array(PLAYER_CAPACITY),
    keenWatch: new Uint8Array(PLAYER_CAPACITY),
    fog: new Uint8Array(PLAYER_CAPACITY * tiles),
    detectors: new Uint8Array(PLAYER_CAPACITY * tiles),
    gateOpen: new Uint8Array(SIM_WORLD_CAPACITY),
    rallyX: fillI32(SIM_WORLD_CAPACITY, -1),
    rallyY: fillI32(SIM_WORLD_CAPACITY, -1),
    slingImpacts: [],
  };
}

export function tileMapFromMatch(match: MatchTables): TileMap {
  return {
    width: match.mapWidth,
    height: match.mapHeight,
    tiles: match.tiles,
    elevation: match.elevation,
    occupied: match.occupied,
  };
}

export function resizeMatchMap(match: MatchTables, width: number, height: number): void {
  const tiles = width * height;
  match.mapWidth = width;
  match.mapHeight = height;
  match.tiles = new Uint8Array(tiles);
  match.elevation = new Uint8Array(tiles);
  match.occupied = new Uint8Array(tiles);
  match.woodRemaining = new Uint16Array(tiles);
  match.fog = new Uint8Array(PLAYER_CAPACITY * tiles);
  match.detectors = new Uint8Array(PLAYER_CAPACITY * tiles);
}

export function copyTileMapIntoMatch(match: MatchTables, map: TileMap, woodRemaining?: Uint16Array): void {
  if (match.mapWidth !== map.width || match.mapHeight !== map.height) {
    resizeMatchMap(match, map.width, map.height);
  }
  match.tiles.set(map.tiles);
  match.elevation.set(map.elevation);
  match.occupied.set(map.occupied);
  if (woodRemaining !== undefined) {
    match.woodRemaining.set(woodRemaining.subarray(0, match.woodRemaining.length));
  }
}

export function fogPlane(match: MatchTables, playerId: number): Uint8Array {
  const tiles = match.mapWidth * match.mapHeight;
  return match.fog.subarray(playerId * tiles, playerId * tiles + tiles);
}

export function detectorPlane(match: MatchTables, playerId: number): Uint8Array {
  const tiles = match.mapWidth * match.mapHeight;
  return match.detectors.subarray(playerId * tiles, playerId * tiles + tiles);
}

export function queueOffset(buildingSlot: number, index: number): number {
  return buildingSlot * QUEUE_SLOT_CAP + index;
}

export function researchedByteIndex(playerId: number, techIndex: number): { byte: number; bit: number } {
  const bitIndex = playerId * 64 + techIndex;
  return { byte: bitIndex >> 3, bit: bitIndex & 7 };
}

export function emptyTileMap(): TileMap {
  return createEmptyTileMap(1, 1);
}
