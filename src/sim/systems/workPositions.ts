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
      if (m.tiles[j] === Terrain.Water || (m.occupied[j] && session.grid.gateOwner[j] !== owner)) continue;
      if (j === best.index) return best;
      seen[j] = generation;
      queue[end++] = j;
    }
  }
  return choices.find(c => seen[c.index] === generation);
}

export function workPoint(
  world: SimWorld, slot: number, box: Footprint, reuse = true,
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
    if (onRim(tx, ty) && openTile(world, tx, ty) &&
        ((px === x && py === y) || ((world.tick + slot) & 63) !== 0)) return { x, y };
  }
  const options: Candidate[] = [];
  for (let ty = box.y - 1; ty <= endY; ty++) {
    for (let tx = box.x - 1; tx <= endX; tx++) {
      if (!onRim(tx, ty) || !openTile(world, tx, ty)) continue;
      const x = fxFromInt(tx) + FX_HALF, y = fxFromInt(ty) + FX_HALF;
      let cost = (x - px) ** 2 + (y - py) ** 2;
      if ((tx < box.x || tx === endX) && (ty < box.y || ty === endY)) cost += fxFromInt(1) ** 2;
      // Give a group independent working positions. Sharing remains
      // possible at the edge of water or a narrow pass.
      for (let other = 0; other < e.count; other++) {
        if (other === slot || !e.alive[other] || e.orderType[other]! < 10) continue;
        if (fxFloorToInt(e.orderX[other]!) === tx && fxFloorToInt(e.orderY[other]!) === ty) {
          cost += fxFromInt(12) ** 2;
        }
      }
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
