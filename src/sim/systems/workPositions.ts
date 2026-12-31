/** A worker stands alongside a target. Never navigate onto the resource
 * or into a building, even if a different side would be closer. */
import { FX_HALF, fxFloorToInt, fxFromInt, type Fixed } from "../math/fixed";
import { type Footprint, openTile } from "../pathing/perimeter";
import { tryGetCombatPathing } from "../pathing/session";
import { Terrain } from "../world/tileMap";
import type { SimWorld } from "../worldState";

interface Candidate { index: number; x: Fixed; y: Fixed; cost: number }
interface Scratch { queue: Int32Array; seen: Uint32Array; generation: number }
const scratch = new WeakMap<SimWorld, Scratch>();

/** Dense economies ask the same connectivity question many times per tick.
 * A component is independent of the requested candidate's score/range.
 * Use exact byte comparisons, not navigation cost versions: occupancy can
 * change before the combat grid has received its next sync. */
interface Connectivity {
  terrain:Uint8Array;
  occupancy:Uint8Array;
  owners:Int16Array;
  gateAccessVersion:number;
  width:number;
  labels:Map<number,Int32Array>;
  queue:Int32Array;
}
const connectivity=new WeakMap<SimWorld,Connectivity>();

function sameBytes(a:ArrayBufferView,b:ArrayBufferView):boolean {
  if(a.byteLength!==b.byteLength)return false;
  if(!((a.byteOffset|b.byteOffset|a.byteLength)&3)){
    const x=new Uint32Array(a.buffer,a.byteOffset,a.byteLength>>>2),y=new Uint32Array(b.buffer,b.byteOffset,b.byteLength>>>2);
    for(let i=0;i<x.length;i++)if(x[i]!==y[i])return false;
  }else{
    const x=new Uint8Array(a.buffer,a.byteOffset,a.byteLength),y=new Uint8Array(b.buffer,b.byteOffset,b.byteLength);
    for(let i=0;i<x.length;i++)if(x[i]!==y[i])return false;
  }
  return true;
}

function denseReachable(world:SimWorld,slot:number,source:number,choices:Candidate[]):Candidate|undefined {
  const session=tryGetCombatPathing(world)!;
  const {match:m,entities:e}=world;
  const width=m.mapWidth, length=m.tiles.length, owner=e.owner[slot]!;
  let cache=connectivity.get(world);
  if(!cache || cache.width!==width || cache.terrain.length!==length ||
     cache.gateAccessVersion!==session.grid.gateAccessVersion ||
     !sameBytes(cache.terrain,m.tiles) || !sameBytes(cache.occupancy,m.occupied) || !sameBytes(cache.owners,session.grid.gateOwner)){
    cache={terrain:m.tiles.slice(),occupancy:m.occupied.slice(),owners:session.grid.gateOwner.slice(),gateAccessVersion:session.grid.gateAccessVersion,
      width,labels:new Map(),queue:new Int32Array(length)};
    connectivity.set(world,cache);
  }
  let labels=cache.labels.get(owner);
  const pass=(idx:number)=>m.tiles[idx]!==Terrain.Water && (!m.occupied[idx] || session.grid.canPassGate(owner,session.grid.gateOwner[idx]!));
  const offsets=[1,-1,width,-width];
  if(!labels){
    labels=new Int32Array(length);
    const queue=cache.queue;
    let group=0;
    for(let start=0;start<length;start++){
      if(labels[start] || !pass(start))continue;
      group++;labels[start]=group;queue[0]=start;let end=1;
      for(let cursor=0;cursor<end;cursor++){
        const i=queue[cursor]!;
        for(const offset of offsets){
          const j=i+offset;
          if(j<0||j>=length||labels[j]||Math.abs(j%width-i%width)>1||!pass(j))continue;
          labels[j]=group;queue[end++]=j;
        }
      }
    }
    cache.labels.set(owner,labels);
  }
  const component=labels[source]!;
  // The original search seeds even a blocked source and can step into an
  // adjacent connected component. Preserve that special case exactly.
  if(component)return choices.find(c=>c.index===source||labels![c.index]===component);
  const touching:number[]=[];
  for(const off of offsets){
    const j=source+off;
    if(j>=0&&j<length&&Math.abs(j%width-source%width)<=1&&labels[j])touching.push(labels[j]!);
  }
  return choices.find(c=>c.index===source||touching.includes(labels![c.index]!));
}

/** A pocket on the wrong side of a river or a dense forest can look
 * tempting. Search only when picking a new destination, reusing storage.
 * The queue can usually stop on the very first preferred point. */
function reachable(world: SimWorld, slot: number, choices: Candidate[]): Candidate | undefined {
  const best = choices[0];
  const session = tryGetCombatPathing(world);
  if (!best || !session) return best;
  const { entities: e, match: m } = world;
  const width = m.mapWidth;
  const source = fxFloorToInt(e.posY[slot]!) * width + fxFloorToInt(e.posX[slot]!);
  if (source === best.index) return best;
  if(e.count>=256 && width>=3 && source>=0 && source<m.tiles.length)
    return denseReachable(world,slot,source,choices);
  let buf = scratch.get(world);
  if (!buf || buf.queue.length !== m.tiles.length) {
    buf = { queue: new Int32Array(m.tiles.length), seen: new Uint32Array(m.tiles.length), generation: 0 };
    scratch.set(world, buf);
  }
  if (++buf.generation >= 0xffffffff) { buf.seen.fill(0); buf.generation = 1; }
  const { seen, queue, generation } = buf;
  const owner = e.owner[slot]!;
  const offsets = [1, -1, width, -width];
  queue[0] = source;
  seen[source] = generation;
  let end = 1;
  for (let cursor = 0; cursor < end; cursor++) {
    const i = queue[cursor]!;
    for (const offset of offsets) {
      const j = i + offset;
      if (j < 0 || j >= seen.length || seen[j] === generation || Math.abs(j % width - i % width) > 1) continue;
      if (m.tiles[j] === Terrain.Water || (m.occupied[j] && !session.grid.canPassGate(owner,session.grid.gateOwner[j]!))) continue;
      if (j === best.index) return best;
      seen[j] = generation;
      queue[end++] = j;
    }
  }
  return choices.find(c => seen[c.index] === generation);
}

export function workPoint(
  world: SimWorld, slot: number, box: Footprint, reuse = true,
  additionalRim?: (x:number,y:number)=>boolean,
): { x: Fixed; y: Fixed } | undefined {
  const e = world.entities;
  const px = e.posX[slot]!, py = e.posY[slot]!;
  const endX = box.x + box.w, endY = box.y + box.h;
  // A standalone economy can be created without any terrain attached.
  if (world.match.tiles.length === 1 && !tryGetCombatPathing(world)) {
    const tx = fxFloorToInt(px) < box.x ? box.x - 1 : endX;
    return { x: fxFromInt(tx) + FX_HALF, y: fxFromInt(box.y) + FX_HALF };
  }
  const onRim = (x: number, y: number) =>
    x >= box.x - 1 && x <= endX && y >= box.y - 1 && y <= endY &&
    (x === box.x - 1 || x === endX || y === box.y - 1 || y === endY);
  if (reuse) {
    const x = e.orderX[slot]!, y = e.orderY[slot]!;
    const tx = fxFloorToInt(x), ty = fxFloorToInt(y);
    // Keep an assigned spot until it is blocked. Occasionally recheck
    // routes for walking workers if a new foundation has cut them off.
    if (onRim(tx, ty) && (openTile(world,tx,ty) || additionalRim?.(tx,ty)) &&
        ((px === x && py === y) || ((world.tick + slot) & 63) !== 0)) return { x, y };
  }
  const options: Candidate[] = [];
  const reserved=new Map<number,number>(),width=world.match.mapWidth,height=world.match.mapHeight;
  for(let other=0;other<e.count;other++){
    if(other===slot||!e.alive[other]||e.orderType[other]!<10)continue;
    const tx=fxFloorToInt(e.orderX[other]!),ty=fxFloorToInt(e.orderY[other]!);
    if(tx<0||ty<0||tx>=width||ty>=height||!onRim(tx,ty))continue;
    const key=ty*width+tx;
    reserved.set(key,(reserved.get(key)??0)+1);
  }
  for (let ty = box.y - 1; ty <= endY; ty++) {
    for (let tx = box.x - 1; tx <= endX; tx++) {
      if (!onRim(tx, ty) || (!openTile(world,tx,ty) && !additionalRim?.(tx,ty))) continue;
      const x = fxFromInt(tx) + FX_HALF, y = fxFromInt(ty) + FX_HALF;
      let cost = (x - px) ** 2 + (y - py) ** 2;
      if ((tx < box.x || tx === endX) && (ty < box.y || ty === endY)) cost += fxFromInt(1) ** 2;
      // Give a group independent working positions. Sharing remains
      // possible at the edge of water or a narrow pass.
      cost+=(reserved.get(ty*width+tx)??0)*fxFromInt(12)**2;
      options.push({ index: ty * world.match.mapWidth + tx, x, y, cost });
    }
  }
  return reachable(world, slot, options.sort((a, b) => a.cost - b.cost));
}

/** After depletion a civilian finishes travelling to the former location,
 * using the rim if a foundation now covers it. Recheck a long route
 * periodically in case construction has cut it off. */
export function lastKnownSpot(world: SimWorld, slot: number, x: number, y: number) {
  if (!openTile(world, x, y)) return workPoint(world, slot, { x, y, w: 1, h: 1 });
  const point = { index: y * world.match.mapWidth + x, x: fxFromInt(x) + FX_HALF, y: fxFromInt(y) + FX_HALF, cost: 0 };
  const e = world.entities;
  if (e.orderX[slot] === point.x && e.orderY[slot] === point.y && (world.tick + slot) % 64 !== 0) return point;
  return reachable(world, slot, [point]);
}
