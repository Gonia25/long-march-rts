import { concealedFrom } from "../world/visibility";
import { embarked } from "../world/navalOrders";
import type { SimWorld } from "../worldState";
import { fieldActionFlags } from "../world/fieldEvents";
import { ANIM_BIT_CAST, ANIM_BIT_DELAY, countSiteWorkers, packEntityAnimWord } from "../world/siteDisplay";

/** LMR1 snapshot magic shared with `src/render/snapshot.ts`. */
export const SNAPSHOT_MAGIC = 0x4c4d5231;
export const SNAPSHOT_VERSION = 1;

export const HEADER_BYTES = 24;
export const ENTITY_BYTES = 32;
export const BUILDING_BYTES = 32;
export const RESOURCE_BYTES = 20;

// Count first, then stream each live slot in index order. No per-unit
// objects or growable arrays cross the 20 Hz worker boundary.
function liveCount(pool: { alive: Uint8Array; count: number }): number {
  let result = 0;
  for (let i = 0; i < pool.count; i++) if (pool.alive[i] === 1) result++;
  return result;
}

// Going aboard or cloaking can happen entirely between two frames. Do
// not play death effects for these missing actors. A reserved LMR1 marker
// gives no owner, position, health, unit type or reason for disappearing.
export const NO_OWNER = 255;
export function writeConcealedMarker(view: DataView, offset: number, slot: number): void {
  view.setUint16(offset, slot, true);
  view.setUint8(offset + 2, NO_OWNER);
}

const LITTLE_ENDIAN = new Uint8Array(new Uint32Array([1]).buffer)[0]===1;

/** Write the exact little-endian LMR1 stride in native aligned words. The
 * packed slot/owner/cooldown and type/flags still occupy their original
 * bytes. A new ArrayBuffer supplies the zero-filled concealed padding. */
function encodeWords(world:SimWorld, observer:number|undefined, entities:number, buildings:number, resources:number,
  bytes:number, actions:Uint8Array|undefined):ArrayBuffer {
  const buffer=new ArrayBuffer(bytes),word=new Uint32Array(buffer,0,bytes>>>2),tail=new Uint8Array(buffer);
  word[0]=SNAPSHOT_MAGIC;word[1]=SNAPSHOT_VERSION;word[2]=world.tick;word[3]=entities;word[4]=buildings;word[5]=resources;
  let o=HEADER_BYTES>>>2;
  const e=world.entities,b=world.buildings,r=world.resourceSites,m=world.match,players=world.players;
  let concealed:number[]|undefined;
  for(let i=0;i<e.count;i++){
    if(e.alive[i]!==1){if(embarked(e,i))(concealed??=[]).push(i);continue;}
    if(observer!==undefined&&concealedFrom(world,observer,i)){(concealed??=[]).push(i);continue;}
    word[o++]=(i&0xffff)|((e.owner[i]??0)<<16)|(Math.min(255,Math.max(0,e.cooldown[i]??0))<<24);
    word[o++]=((e.typeIndex[i]??0)&0xffff)|((e.stateFlags[i]??0)<<16);
    word[o++]=e.posX[i]??0;word[o++]=e.posY[i]??0;word[o++]=e.facing[i]??0;word[o++]=e.hp[i]??0;word[o++]=e.hpMax[i]??0;
    word[o++]=packEntityAnimWord(world,i)|((actions?(actions[i]!&(ANIM_BIT_CAST|ANIM_BIT_DELAY)):0)<<24);
  }
  if(concealed)for(const slot of concealed){word[o]=(slot&0xffff)|(NO_OWNER<<16);o+=ENTITY_BYTES>>>2;}
  for(let i=0;i<b.count;i++){
    if(b.alive[i]!==1)continue;
    const owner=b.owner[i]??0, age=players.age[owner]??1;
    word[o++]=(i&0xffff)|(owner<<16)|((age>1?age:0)<<24);
    word[o++]=((b.typeIndex[i]??0)&0xffff)|((b.stateFlags[i]??0)<<16);
    word[o++]=b.tileX[i]??0;word[o++]=b.tileY[i]??0;word[o++]=b.hp[i]??0;word[o++]=b.hpMax[i]??0;word[o++]=b.buildProgress[i]??0;
    o++; // reserved zero padding
  }
  const gatherers=countSiteWorkers(world);
  for(let i=0;i<r.count;i++){
    if(r.alive[i]!==1)continue;
    word[o++]=(i&0xffff)|((r.resourceIndex[i]??0)<<16)|((m.siteKind[i]??0)<<24);
    word[o++]=r.tileX[i]??0;word[o++]=r.tileY[i]??0;word[o++]=r.remaining[i]??0;word[o++]=gatherers[i]??0;
  }
  let offset=o*4;
  for(let p=0;p<players.count;p++)tail[offset++]=players.civIndex[p]??0;
  return buffer;
}

/** Raw replay frames have no observer. Player frames exclude undetected enemies. */
export function encodeLmr1Snapshot(world: SimWorld, observer?: number): ArrayBuffer {
  let entities = 0;
  let concealed: number[] | undefined;
  for (let i = 0; i < world.entities.count; i++) {
    if (world.entities.alive[i] === 1 || embarked(world.entities, i)) entities++;
  }
  const buildings = liveCount(world.buildings);
  const resources = liveCount(world.resourceSites);
  const playerCount = world.players.count;
  const bytes =
    HEADER_BYTES +
    entities * ENTITY_BYTES +
    buildings * BUILDING_BYTES +
    resources * RESOURCE_BYTES +
    playerCount;
  const actions = fieldActionFlags(world);
  if(LITTLE_ENDIAN && entities+buildings+resources>=2048)return encodeWords(world,observer,entities,buildings,resources,bytes,actions);
  const buffer = new ArrayBuffer(bytes);
  const view = new DataView(buffer);
  let o = 0;
  view.setUint32(o, SNAPSHOT_MAGIC, true);
  o += 4;
  view.setUint32(o, SNAPSHOT_VERSION, true);
  o += 4;
  view.setUint32(o, world.tick, true);
  o += 4;
  view.setUint32(o, entities, true);
  o += 4;
  view.setUint32(o, buildings, true);
  o += 4;
  view.setUint32(o, resources, true);
  o += 4;

  for (let i = 0; i < world.entities.count; i++) {
    if (world.entities.alive[i] !== 1) {
      if (embarked(world.entities, i)) (concealed ??= []).push(i);
      continue;
    }
    if (observer !== undefined && concealedFrom(world, observer, i)) {
      (concealed ??= []).push(i);
      continue;
    }
    view.setUint16(o, i, true);
    o += 2;
    view.setUint8(o, world.entities.owner[i] ?? 0);
    o += 1;
    // LMR1 entity byte +3 was padding. Keep the 32-byte stride and trailer intact.
    view.setUint8(o, Math.min(255, Math.max(0, world.entities.cooldown[i] ?? 0)));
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
    const action = actions ? actions[i]! & (ANIM_BIT_CAST | ANIM_BIT_DELAY) : 0;
    view.setInt32(o, packEntityAnimWord(world, i) | (action << 24), true);
    o += 4;
  }
  if (concealed) for (const slot of concealed) {
    writeConcealedMarker(view, o, slot);
    o += ENTITY_BYTES;
  }
  for (let i = 0; i < world.buildings.count; i++) {
    if (world.buildings.alive[i] !== 1) continue;
    view.setUint16(o, i, true);
    o += 2;
    view.setUint8(o, world.buildings.owner[i] ?? 0);
    o += 1;
    // LMR1 building padding byte: presentation-only age, zero for legacy/Hearth.
    const age = world.players.age[world.buildings.owner[i] ?? 0] ?? 1;
    view.setUint8(o, age > 1 ? age : 0);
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
  const gatherers = countSiteWorkers(world);
  for (let i = 0; i < world.resourceSites.count; i++) {
    if (world.resourceSites.alive[i] !== 1) continue;
    view.setUint16(o, i, true);
    o += 2;
    view.setUint8(o, world.resourceSites.resourceIndex[i] ?? 0);
    o += 1;
    view.setUint8(o, world.match.siteKind[i] ?? 0);
    o += 1;
    view.setInt32(o, world.resourceSites.tileX[i] ?? 0, true);
    o += 4;
    view.setInt32(o, world.resourceSites.tileY[i] ?? 0, true);
    o += 4;
    view.setInt32(o, world.resourceSites.remaining[i] ?? 0, true);
    o += 4;
    view.setInt32(o, gatherers[i] ?? 0, true);
    o += 4;
  }
  for (let p = 0; p < playerCount; p++) {
    view.setUint8(o, world.players.civIndex[p] ?? 0);
    o += 1;
  }
  return buffer;
}
