/**
 * Compact render snapshot codec.
 *
 * Wave 1B/1F own the sim worker serializer; until that lands, the renderer
 * accepts this documented ArrayBuffer layout and a local encoder for tests.
 * Positions stay Fixed 16.16 on the wire and convert to tile floats here.
 */

import { countSiteWorkers } from "../sim/world/siteDisplay";
import { SCALE } from "../sim/math/fixed";
import { RESOURCE_SITE_CAPACITY, SIM_WORLD_CAPACITY, type SimWorld } from "../sim/worldState";
import { packEntityAnimWord, unpackEntityAnimWord } from "./age1/units/animState";
import type { RenderSnapshot, SnapshotBuilding, SnapshotEntity, SnapshotResource } from "./types";

export const SNAPSHOT_MAGIC = 0x4c4d5231; // 'LMR1'
export const SNAPSHOT_VERSION = 1;

function packDecodedAnim(entity: SnapshotEntity): number {
  const carryResource = entity.carryResource ?? -1;
  return (
    ((entity.orderType ?? 0) & 0xff) |
    (((carryResource < 0 ? 255 : carryResource) & 0xff) << 8) |
    (((entity.carryAmount ?? 0) & 0xff) << 16) |
    (((entity.animBits ?? 0) & 0xff) << 24)
  );
}

const HEADER_BYTES = 24;
const ENTITY_BYTES = 32;
const BUILDING_BYTES = 32;
const RESOURCE_BYTES = 20;

function fxToTiles(fixed: number): number {
  return fixed / SCALE;
}

export function encodeDecodedSnapshot(snapshot: RenderSnapshot): ArrayBuffer {
  const playerCount = snapshot.playerCivIndex.length;
  const bytes =
    HEADER_BYTES +
    snapshot.entities.length * ENTITY_BYTES +
    snapshot.buildings.length * BUILDING_BYTES +
    snapshot.resources.length * RESOURCE_BYTES +
    playerCount;
  const buffer = new ArrayBuffer(bytes);
  const view = new DataView(buffer);
  let o = 0;
  view.setUint32(o, SNAPSHOT_MAGIC, true);
  o += 4;
  view.setUint32(o, SNAPSHOT_VERSION, true);
  o += 4;
  view.setUint32(o, snapshot.tick, true);
  o += 4;
  view.setUint32(o, snapshot.entities.length, true);
  o += 4;
  view.setUint32(o, snapshot.buildings.length, true);
  o += 4;
  view.setUint32(o, snapshot.resources.length, true);
  o += 4;
  for (const e of snapshot.entities) {
    view.setUint16(o, e.slot, true);
    o += 2;
    view.setUint8(o, e.owner);
    o += 1;
    view.setUint8(o, Math.min(255, Math.max(0, e.cooldownTicks ?? 0)));
    o += 1;
    view.setUint16(o, e.typeIndex, true);
    o += 2;
    view.setUint16(o, e.flags & 0xffff, true);
    o += 2;
    view.setInt32(o, e.posX, true);
    o += 4;
    view.setInt32(o, e.posY, true);
    o += 4;
    view.setInt32(o, e.facing, true);
    o += 4;
    view.setInt32(o, e.hp, true);
    o += 4;
    view.setInt32(o, e.hpMax, true);
    o += 4;
    const packed =
      ((e.orderType ?? 0) & 0xff) |
      ((((e.carryResource ?? -1) < 0 ? 255 : (e.carryResource ?? 0)) & 0xff) << 8) |
      (((e.carryAmount ?? 0) & 0xff) << 16) |
      (((e.animBits ?? 0) & 0xff) << 24);
    view.setInt32(o, packed, true);
    o += 4;
  }
  for (const b of snapshot.buildings) {
    view.setUint16(o, b.slot, true);
    o += 2;
    view.setUint8(o, b.owner);
    o += 1;
    view.setUint8(o, 0);
    o += 1;
    view.setUint16(o, b.typeIndex, true);
    o += 2;
    view.setUint16(o, b.flags & 0xffff, true);
    o += 2;
    view.setInt32(o, b.tileX, true);
    o += 4;
    view.setInt32(o, b.tileY, true);
    o += 4;
    view.setInt32(o, b.hp, true);
    o += 4;
    view.setInt32(o, b.hpMax, true);
    o += 4;
    view.setInt32(o, b.buildProgress, true);
    o += 4;
    view.setInt32(o, 0, true);
    o += 4;
  }
  for (const r of snapshot.resources) {
    view.setUint16(o, r.slot, true);
    o += 2;
    view.setUint8(o, r.resourceIndex);
    o += 1;
    view.setUint8(o, r.siteKind ?? 0);
    o += 1;
    view.setInt32(o, r.tileX, true);
    o += 4;
    view.setInt32(o, r.tileY, true);
    o += 4;
    view.setInt32(o, r.remaining, true);
    o += 4;
    view.setInt32(o, r.workers ?? 0, true);
    o += 4;
  }
  for (const civ of snapshot.playerCivIndex) {
    view.setUint8(o, civ);
    o += 1;
  }
  return buffer;
}

export function encodeRenderSnapshot(world: SimWorld): ArrayBuffer {
  const gatherers = countSiteWorkers(world);
  const entities: SnapshotEntity[] = [];
  const buildings: SnapshotBuilding[] = [];
  const resources: SnapshotResource[] = [];

  for (let i = 0; i < world.entities.count; i++) {
    if (world.entities.alive[i] !== 1) continue;
    entities.push({
      slot: i,
      owner: world.entities.owner[i] ?? 0,
      cooldownTicks: world.entities.cooldown[i] ?? 0,
      typeIndex: world.entities.typeIndex[i] ?? 0,
      flags: world.entities.stateFlags[i] ?? 0,
      posX: world.entities.posX[i] ?? 0,
      posY: world.entities.posY[i] ?? 0,
      facing: world.entities.facing[i] ?? 0,
      hp: world.entities.hp[i] ?? 0,
      hpMax: world.entities.hpMax[i] ?? 0,
      ...unpackEntityAnimWord(packEntityAnimWord(world, i)),
    });
  }
  for (let i = 0; i < world.buildings.count; i++) {
    if (world.buildings.alive[i] !== 1) continue;
    buildings.push({
      slot: i,
      owner: world.buildings.owner[i] ?? 0,
      typeIndex: world.buildings.typeIndex[i] ?? 0,
      flags: world.buildings.stateFlags[i] ?? 0,
      tileX: world.buildings.tileX[i] ?? 0,
      tileY: world.buildings.tileY[i] ?? 0,
      hp: world.buildings.hp[i] ?? 0,
      hpMax: world.buildings.hpMax[i] ?? 0,
      buildProgress: world.buildings.buildProgress[i] ?? 0,
    });
  }
  for (let i = 0; i < world.resourceSites.count; i++) {
    if (world.resourceSites.alive[i] !== 1) continue;
    resources.push({
      slot: i,
      resourceIndex: world.resourceSites.resourceIndex[i] ?? 0,
      siteKind: world.match.siteKind[i] ?? 0,
      workers: gatherers[i] ?? 0,
      tileX: world.resourceSites.tileX[i] ?? 0,
      tileY: world.resourceSites.tileY[i] ?? 0,
      remaining: world.resourceSites.remaining[i] ?? 0,
    });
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

  for (const e of entities) {
    view.setUint16(o, e.slot, true);
    o += 2;
    view.setUint8(o, e.owner);
    o += 1;
    view.setUint8(o, Math.min(255, Math.max(0, e.cooldownTicks ?? 0)));
    o += 1;
    view.setUint16(o, e.typeIndex, true);
    o += 2;
    view.setUint16(o, e.flags & 0xffff, true);
    o += 2;
    view.setInt32(o, e.posX, true);
    o += 4;
    view.setInt32(o, e.posY, true);
    o += 4;
    view.setInt32(o, e.facing, true);
    o += 4;
    view.setInt32(o, e.hp, true);
    o += 4;
    view.setInt32(o, e.hpMax, true);
    o += 4;
    view.setInt32(o, packDecodedAnim(e), true);
    o += 4;
  }
  for (const b of buildings) {
    view.setUint16(o, b.slot, true);
    o += 2;
    view.setUint8(o, b.owner);
    o += 1;
    view.setUint8(o, 0);
    o += 1;
    view.setUint16(o, b.typeIndex, true);
    o += 2;
    view.setUint16(o, b.flags & 0xffff, true);
    o += 2;
    view.setInt32(o, b.tileX, true);
    o += 4;
    view.setInt32(o, b.tileY, true);
    o += 4;
    view.setInt32(o, b.hp, true);
    o += 4;
    view.setInt32(o, b.hpMax, true);
    o += 4;
    view.setInt32(o, b.buildProgress, true);
    o += 4;
    view.setInt32(o, 0, true);
    o += 4;
  }
  for (const r of resources) {
    view.setUint16(o, r.slot, true);
    o += 2;
    view.setUint8(o, r.resourceIndex);
    o += 1;
    view.setUint8(o, r.siteKind ?? 0);
    o += 1;
    view.setInt32(o, r.tileX, true);
    o += 4;
    view.setInt32(o, r.tileY, true);
    o += 4;
    view.setInt32(o, r.remaining, true);
    o += 4;
    view.setInt32(o, r.workers ?? 0, true);
    o += 4;
  }
  for (let p = 0; p < playerCount; p++) {
    view.setUint8(o, world.players.civIndex[p] ?? 0);
    o += 1;
  }
  return buffer;
}

export function decodeRenderSnapshot(buf: ArrayBuffer): RenderSnapshot {
  if (buf.byteLength < HEADER_BYTES) {
    throw new Error("Render snapshot is truncated");
  }
  const view = new DataView(buf);
  const magic = view.getUint32(0, true);
  if (magic !== SNAPSHOT_MAGIC) {
    throw new Error(`Unexpected snapshot magic 0x${magic.toString(16)}`);
  }
  const version = view.getUint32(4, true);
  if (version !== SNAPSHOT_VERSION) {
    throw new Error(`Unsupported snapshot version ${version}`);
  }
  const tick = view.getUint32(8, true);
  const entityCount = view.getUint32(12, true);
  const buildingCount = view.getUint32(16, true);
  const resourceCount = view.getUint32(20, true);
  if (entityCount > SIM_WORLD_CAPACITY || buildingCount > SIM_WORLD_CAPACITY || resourceCount > RESOURCE_SITE_CAPACITY) {
    throw new Error("Snapshot count exceeds SimWorld capacity");
  }

  let o = HEADER_BYTES;
  const entities: SnapshotEntity[] = [];
  for (let i = 0; i < entityCount; i++) {
    entities.push({
      slot: view.getUint16(o, true),
      owner: view.getUint8(o + 2),
      cooldownTicks: view.getUint8(o + 3),
      typeIndex: view.getUint16(o + 4, true),
      flags: view.getUint16(o + 6, true),
      posX: view.getInt32(o + 8, true),
      posY: view.getInt32(o + 12, true),
      facing: view.getInt32(o + 16, true),
      hp: view.getInt32(o + 20, true),
      hpMax: view.getInt32(o + 24, true),
      ...unpackEntityAnimWord(view.getInt32(o + 28, true)),
    });
    o += ENTITY_BYTES;
  }
  const buildings: SnapshotBuilding[] = [];
  for (let i = 0; i < buildingCount; i++) {
    buildings.push({
      slot: view.getUint16(o, true),
      owner: view.getUint8(o + 2),
      typeIndex: view.getUint16(o + 4, true),
      flags: view.getUint16(o + 6, true),
      tileX: view.getInt32(o + 8, true),
      tileY: view.getInt32(o + 12, true),
      hp: view.getInt32(o + 16, true),
      hpMax: view.getInt32(o + 20, true),
      buildProgress: view.getInt32(o + 24, true),
    });
    o += BUILDING_BYTES;
  }
  const resources: SnapshotResource[] = [];
  for (let i = 0; i < resourceCount; i++) {
    resources.push({
      slot: view.getUint16(o, true),
      resourceIndex: view.getUint8(o + 2),
      siteKind: view.getUint8(o + 3),
      workers: view.getInt32(o + 16, true),
      tileX: view.getInt32(o + 4, true),
      tileY: view.getInt32(o + 8, true),
      remaining: view.getInt32(o + 12, true),
    });
    o += RESOURCE_BYTES;
  }
  const playerCivIndex: number[] = [];
  while (o < buf.byteLength) {
    playerCivIndex.push(view.getUint8(o));
    o += 1;
  }
  return { tick, entities, buildings, resources, playerCivIndex };
}

export function entityWorldPosition(entity: SnapshotEntity): { x: number; z: number; facingRad: number } {
  return {
    x: fxToTiles(entity.posX),
    z: fxToTiles(entity.posY),
    facingRad: fxToTiles(entity.facing),
  };
}

export { fxToTiles };
