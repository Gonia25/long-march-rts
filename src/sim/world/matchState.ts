/**
 * Deterministic match tables folded into SimWorld.
 * Economy, combat, fog, map, queues, and researched techs live here so
 * computeSimStateHash64 and serializeSimWorld cover the full simulation.
 */

import { createEmptyTileMap, type TileMap } from "./tileMap";

const ENTITY_CAPACITY = 4096;
const PLAYER_CAPACITY = 8;
const TECH_BIT_BYTES = PLAYER_CAPACITY * 8;

/** Resource sites need more slots than units so clustered forests fit Huge maps. */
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

export interface MatchTables {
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
  carryAmount: Int32Array;
  carryResource: Int32Array;
  gatherProgressFx: Int32Array;
  lastSiteX: Int32Array;
  lastSiteY: Int32Array;
  lastResource: Int32Array;
  assignedSite: Int32Array;
  dropoffSlot: Int32Array;
  buildTarget: Int32Array;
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
  twinStrike: Uint8Array;
  keenWatch: Uint8Array;
  fog: Uint8Array;
  detectors: Uint8Array;
  gateOpen: Uint8Array;
  rallyX: Int32Array;
  rallyY: Int32Array;
  formationCell: Int32Array;
  slingImpacts: SlingImpact[];
  healFracFx: Int32Array;
  heroHitCount: Uint8Array;
  heroFirstStrike: Uint8Array;
  heroShieldHp: Int32Array;
  armorCrackTicks: Int32Array;
  hpBonusApplied: Uint8Array;
}

function fillI32(capacity: number, fill: number): Int32Array {
  const arr = new Int32Array(capacity);
  if (fill !== 0) arr.fill(fill);
  return arr;
}

export function createMatchTables(mapWidth = 1, mapHeight = 1): MatchTables {
  const tiles = Math.max(1, mapWidth * mapHeight);
  return {
    mapWidth,
    mapHeight,
    mapTypeId: "river_valley",
    mapSizeId: "tiny",
    lobbyPopCap: 0,
    winner: -1,
    tiles: new Uint8Array(tiles),
    elevation: new Uint8Array(tiles),
    occupied: new Uint8Array(tiles),
    woodRemaining: new Uint16Array(tiles),
    carryAmount: new Int32Array(ENTITY_CAPACITY),
    carryResource: fillI32(ENTITY_CAPACITY, -1),
    gatherProgressFx: new Int32Array(ENTITY_CAPACITY),
    lastSiteX: new Int32Array(ENTITY_CAPACITY),
    lastSiteY: new Int32Array(ENTITY_CAPACITY),
    lastResource: fillI32(ENTITY_CAPACITY, -1),
    assignedSite: fillI32(ENTITY_CAPACITY, -1),
    dropoffSlot: fillI32(ENTITY_CAPACITY, -1),
    buildTarget: fillI32(ENTITY_CAPACITY, -1),
    populated: new Uint8Array(ENTITY_CAPACITY),
    buildingComplete: new Uint8Array(ENTITY_CAPACITY),
    farmSilo: fillI32(ENTITY_CAPACITY, -1),
    siteKind: new Uint8Array(RESOURCE_SITE_CAPACITY),
    siteOwnerFarm: fillI32(RESOURCE_SITE_CAPACITY, -1),
    ageUpBuilding: fillI32(PLAYER_CAPACITY, -1),
    queueKind: new Uint8Array(ENTITY_CAPACITY * QUEUE_SLOT_CAP),
    queueIndex: new Uint16Array(ENTITY_CAPACITY * QUEUE_SLOT_CAP),
    queueRemainingFx: new Int32Array(ENTITY_CAPACITY * QUEUE_SLOT_CAP),
    researchedBits: new Uint8Array(TECH_BIT_BYTES),
    lastCombatTick: fillI32(ENTITY_CAPACITY, -1),
    oocTicks: new Int32Array(ENTITY_CAPACITY),
    escapeTicks: new Int32Array(ENTITY_CAPACITY),
    stunTicks: new Int32Array(ENTITY_CAPACITY),
    firstHitReady: new Uint8Array(ENTITY_CAPACITY),
    revealed: new Uint8Array(ENTITY_CAPACITY),
    engageX: new Int32Array(ENTITY_CAPACITY),
    engageY: new Int32Array(ENTITY_CAPACITY),
    corridorX: new Int32Array(ENTITY_CAPACITY),
    corridorY: new Int32Array(ENTITY_CAPACITY),
    lastTargetX: new Int32Array(ENTITY_CAPACITY),
    lastTargetY: new Int32Array(ENTITY_CAPACITY),
    targetKind: new Uint8Array(ENTITY_CAPACITY),
    persistHold: new Uint8Array(ENTITY_CAPACITY),
    movedThisTick: new Uint8Array(ENTITY_CAPACITY),
    twinStrike: new Uint8Array(PLAYER_CAPACITY),
    keenWatch: new Uint8Array(PLAYER_CAPACITY),
    fog: new Uint8Array(PLAYER_CAPACITY * tiles),
    detectors: new Uint8Array(PLAYER_CAPACITY * tiles),
    gateOpen: new Uint8Array(ENTITY_CAPACITY),
    rallyX: fillI32(ENTITY_CAPACITY, -1),
    rallyY: fillI32(ENTITY_CAPACITY, -1),
    formationCell: fillI32(ENTITY_CAPACITY, -1),
    slingImpacts: [],
    healFracFx: new Int32Array(ENTITY_CAPACITY),
    heroHitCount: new Uint8Array(ENTITY_CAPACITY),
    heroFirstStrike: new Uint8Array(ENTITY_CAPACITY),
    heroShieldHp: new Int32Array(ENTITY_CAPACITY),
    armorCrackTicks: new Int32Array(ENTITY_CAPACITY),
    hpBonusApplied: new Uint8Array(ENTITY_CAPACITY),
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
