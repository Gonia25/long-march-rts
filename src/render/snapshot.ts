/** LMR1 positions stay Fixed 16.16 on the wire and convert to tile floats here. */
import { SCALE } from "../sim/math/fixed";
import { RESOURCE_SITE_CAPACITY } from "../sim/world/matchState";
import { MAX_UNIT_SLOTS, SIM_WORLD_CAPACITY, MAX_PLAYERS } from "../sim/world/capacity";
import {
  NO_OWNER, writeConcealedMarker, SNAPSHOT_MAGIC, SNAPSHOT_VERSION, HEADER_BYTES, ENTITY_BYTES, BUILDING_BYTES, RESOURCE_BYTES,
} from "../sim/serialization/renderSnapshot";
import type { RenderSnapshot, SnapshotBuilding, SnapshotEntity, SnapshotResource } from "./types";

export {
  SNAPSHOT_MAGIC, SNAPSHOT_VERSION, encodeLmr1Snapshot as encodeRenderSnapshot,
} from "../sim/serialization/renderSnapshot";

function fxToTiles(fixed: number): number {
  return fixed / SCALE;
}

/** Internal worker metadata consumed and discarded at the fog boundary. */
export interface DecodedSnapshot extends RenderSnapshot {
  concealedSlots?: ReadonlySet<number>;
}

export function encodeDecodedSnapshot(snapshot: DecodedSnapshot): ArrayBuffer {
  const count = snapshot.entities.length + (snapshot.concealedSlots?.size ?? 0);
  const playerCount = snapshot.playerCivIndex.length;
  const bytes =
    HEADER_BYTES +
    count * ENTITY_BYTES +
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
  view.setUint32(o, count, true);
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
  if (snapshot.concealedSlots) for (const slot of snapshot.concealedSlots) {
    writeConcealedMarker(view, o, slot);
    o += ENTITY_BYTES;
  }
  for (const b of snapshot.buildings) {
    view.setUint16(o, b.slot, true);
    o += 2;
    view.setUint8(o, b.owner);
    o += 1;
    view.setUint8(o, b.ownerAge ?? 0);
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

const LITTLE_ENDIAN = new Uint8Array(new Uint32Array([1]).buffer)[0]===1;

/** All LMR1 body rows are word-aligned, regardless of the civic byte tail.
 * Native signed values come directly from the word view; packed unsigned
 * fields still use the same bit masks. Validation remains the scalar
 * DataView header gate before this path is entered. */
function decodeWordRows(buf:ArrayBuffer, tick:number, entityCount:number, buildingCount:number,
    resourceCount:number,bodyBytes:number):DecodedSnapshot {
  const words=new Int32Array(buf,0,bodyBytes>>>2);
  let o=HEADER_BYTES>>>2;
  const entities=new Array<SnapshotEntity>(entityCount);
  let concealedSlots:Set<number>|undefined;
  let live=0;
  for(let i=0;i<entityCount;i++,o+=ENTITY_BYTES>>>2){
    const header=words[o]!,slot=header&0xffff,owner=(header>>>16)&0xff;
    if(owner===NO_OWNER){(concealedSlots??=new Set()).add(slot);continue;}
    const typeFlags=words[o+1]!,packed=words[o+7]!,carry=(packed>>>8)&0xff;
    entities[live++]={slot,owner,cooldownTicks:header>>>24,typeIndex:typeFlags&0xffff,flags:typeFlags>>>16,
      posX:words[o+2]!,posY:words[o+3]!,facing:words[o+4]!,hp:words[o+5]!,hpMax:words[o+6]!,
      orderType:packed&0xff,carryResource:carry===255?-1:carry,carryAmount:(packed>>>16)&0xff,animBits:packed>>>24};
  }
  if(concealedSlots)entities.length=live;
  const buildings=new Array<SnapshotBuilding>(buildingCount);
  for(let i=0;i<buildingCount;i++,o+=BUILDING_BYTES>>>2){
    const header=words[o]!,slot=header&0xffff,owner=(header>>>16)&0xff,ownerAge=header>>>24;
    const typeFlags=words[o+1]!,typeIndex=typeFlags&0xffff,flags=typeFlags>>>16;
    const tileX=words[o+2]!,tileY=words[o+3]!,hp=words[o+4]!,hpMax=words[o+5]!,buildProgress=words[o+6]!;
    // Keep both original property orders and legacy absence of ownerAge.
    buildings[i]=ownerAge>1?{slot,owner,ownerAge,typeIndex,flags,tileX,tileY,hp,hpMax,buildProgress}:
      {slot,owner,typeIndex,flags,tileX,tileY,hp,hpMax,buildProgress};
  }
  const resources=new Array<SnapshotResource>(resourceCount);
  for(let i=0;i<resourceCount;i++,o+=RESOURCE_BYTES>>>2){
    const header=words[o]!;
    resources[i]={slot:header&0xffff,resourceIndex:(header>>>16)&0xff,siteKind:header>>>24,
      workers:words[o+4]!,tileX:words[o+1]!,tileY:words[o+2]!,remaining:words[o+3]!};
  }
  const tail=new Uint8Array(buf,bodyBytes),playerCivIndex:number[]=[];
  for(let i=0;i<tail.length;i++)playerCivIndex.push(tail[i]!);
  const frame:DecodedSnapshot={tick,entities,buildings,resources,playerCivIndex};
  if(concealedSlots)frame.concealedSlots=concealedSlots;
  return frame;
}

export function decodeRenderSnapshot(buf: ArrayBuffer): DecodedSnapshot {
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
  if (entityCount > MAX_UNIT_SLOTS || buildingCount > SIM_WORLD_CAPACITY || resourceCount > RESOURCE_SITE_CAPACITY) {
    throw new Error("Snapshot count exceeds SimWorld capacity");
  }

  const bodyBytes = HEADER_BYTES + entityCount * ENTITY_BYTES + buildingCount * BUILDING_BYTES +
    resourceCount * RESOURCE_BYTES;
  if (bodyBytes > buf.byteLength || buf.byteLength - bodyBytes > MAX_PLAYERS) {
    throw new Error("Invalid render snapshot length");
  }
  if(LITTLE_ENDIAN && entityCount+buildingCount+resourceCount>=1024)
    return decodeWordRows(buf,tick,entityCount,buildingCount,resourceCount,bodyBytes);
  let o = HEADER_BYTES;
  // Keep the hot path monomorphic. Object spread on the four packed
  // fields created extra shapes and allocations at the full lobby cap.
  const entities = new Array<SnapshotEntity>(entityCount);
  let concealedSlots: Set<number> | undefined;
  let live = 0;
  for (let i = 0; i < entityCount; i++) {
    const header = view.getUint32(o, true);
    const slot = header & 0xffff;
    const owner = (header >>> 16) & 0xff;
    if (owner === NO_OWNER) {
      (concealedSlots ??= new Set()).add(slot);
      o += ENTITY_BYTES;
      continue;
    }
    const typeFlags = view.getUint32(o + 4, true);
    const packed = view.getUint32(o + 28, true);
    const carry = (packed >>> 8) & 0xff;
    entities[live++] = {
      slot,
      owner,
      cooldownTicks: header >>> 24,
      typeIndex: typeFlags & 0xffff,
      flags: typeFlags >>> 16,
      posX: view.getInt32(o + 8, true),
      posY: view.getInt32(o + 12, true),
      facing: view.getInt32(o + 16, true),
      hp: view.getInt32(o + 20, true),
      hpMax: view.getInt32(o + 24, true),
      orderType: packed & 0xff,
      carryResource: carry === 255 ? -1 : carry,
      carryAmount: (packed >>> 16) & 0xff,
      animBits: packed >>> 24,
    };
    o += ENTITY_BYTES;
  }
  if (concealedSlots) entities.length = live;
  const buildings: SnapshotBuilding[] = [];
  for (let i = 0; i < buildingCount; i++) {
    const ownerAge = view.getUint8(o + 3);
    buildings.push({
      slot: view.getUint16(o, true),
      owner: view.getUint8(o + 2),
      ...(ownerAge > 1 ? { ownerAge } : {}),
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
  const frame: DecodedSnapshot = { tick, entities, buildings, resources, playerCivIndex };
  if (concealedSlots) frame.concealedSlots = concealedSlots;
  return frame;
}

export function entityWorldPosition(entity: SnapshotEntity): { x: number; z: number; facingRad: number } {
  return {
    x: fxToTiles(entity.posX),
    z: fxToTiles(entity.posY),
    facingRad: fxToTiles(entity.facing),
  };
}

export { fxToTiles };
