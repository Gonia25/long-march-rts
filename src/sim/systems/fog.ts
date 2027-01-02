/**
 * Per-player fog of war (Unexplored / Shroud / Visible) and detector auras.
 */

import { fxFloorToInt, fxFromInt, fxAdd, FX_HALF, FX_ONE, type Fixed } from "../math/fixed";
import type { SimWorld } from "../worldState";
import {
  FOG_SHROUD,
  FOG_VISIBLE,
  getCombatPathing,
  type CombatPathingSession,
} from "../pathing/session";
import { radarDetectRadiusFx } from "./powerGrid";
import { keenWatchActive } from "./mercenaries";

/** A spotter can see one elevation step uphill. The targeting pass also
 * uses this before a new soldier's first visibility stamp. */
export function maxVisibleElevation(session: CombatPathingSession, x: Fixed, y: Fixed): number {
  return session.grid.elevationAt(x >> 16, y >> 16) + 1;
}

/** In dense battles many thousands of overlapping circles touch the
 * same cells. Merge row spans 32 tiles at a time, then write the union
 * once. The terrain masks can be reused only after exact comparison of
 * every elevation byte: scenario and saved-map edits may bypass navigation
 * generations. Invalid heights always retain the scalar visibility path. */
interface Coverage {
  visibleTerrain: Uint32Array[];
  fog: Uint32Array[];
  detection: Uint32Array[];
  previousElevation: Int8Array;
  terrainValid: boolean;
}
const packed = new WeakMap<CombatPathingSession, Coverage>();
// Expand each nibble into four bytes in this host's own byte order.
const lanes = new Uint32Array(16);
const laneBytes = new Uint8Array(lanes.buffer);
const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
for (let mask = 0; mask < 16; mask++) {
  for (let j = 0; j < 4; j++) laneBytes[4 * mask + j] = (mask >> j) & 1;
}

function beginCoverage(session: CombatPathingSession): Coverage | undefined {
  const { players, entities } = session.world;
  const { elevation } = session.grid;
  const length = elevation.length;
  // For sparse matches, stamping the few affected tiles directly is
  // cheaper than materializing complete planes. Both paths use precisely
  // the same clipped circle bounds and elevation rule.
  if (length % 32 || entities.count * 128 < length * players.count) return;
  let scratch = packed.get(session);
  if (!scratch || scratch.fog.length !== players.count || scratch.previousElevation.length !== length) {
    const masks = (count: number) => Array.from({ length: count }, () => new Uint32Array(length / 32));
    scratch = { visibleTerrain: masks(3), fog: masks(players.count), detection: masks(players.count),
      previousElevation: new Int8Array(length), terrainValid: false };
    scratch.visibleTerrain[2]!.fill(0xffffffff);
    packed.set(session, scratch);
  }
  // Native maps typically never alter heights. Check exact bytes rather
  // than rebuilding 32-tile elevation masks for an unchanged landscape.
  let same = scratch.terrainValid;
  if (same) {
    if ((elevation.byteOffset | length) & 3) {
      for (let i=0;i<length;i++) if(elevation[i]!==scratch.previousElevation[i]) {same=false;break;}
    } else {
      const a=new Uint32Array(elevation.buffer,elevation.byteOffset,length>>>2);
      const b=new Uint32Array(scratch.previousElevation.buffer);
      for(let i=0;i<a.length;i++) if(a[i]!==b[i]) {same=false;break;}
    }
  }
  if (!same) {
    scratch.terrainValid=false;
    const [low, middle] = scratch.visibleTerrain;
    if(littleEndian && elevation.byteOffset%4===0){
      // Elevations are byte lanes 0..3. The second bit encodes >=2;
      // both low bits encode exactly 3. Gather the four lane bits into a
      // nibble in the same tile order as the scalar mask writer.
      const words=new Uint32Array(elevation.buffer,elevation.byteOffset,length/4);
      for(let i=0;i<words.length;i+=8){
        let aboveOne=0,aboveTwo=0;
        for(let j=0;j<8;j++){
          const w=words[i+j]!;
          if(!w)continue;
          if(w&0xfcfcfcfc)return;
          const second=(w>>>1)&0x01010101;
          const third=second&w;
          aboveOne |= (Math.imul(second,0x01020408)>>>24)<<(j*4);
          aboveTwo |= (Math.imul(third,0x01020408)>>>24)<<(j*4);
        }
        low![i>>>3]=~aboveOne;
        middle![i>>>3]=~aboveTwo;
      }
    }else for (let i = 0; i < length; i += 32) {
      let aboveOne = 0, aboveTwo = 0;
      for (let j = 0; j < 32; j++) {
        const h = elevation[i + j]!;
        if (h < 0 || h > 3) return;
        if (h >= 2) aboveOne |= 1 << j;
        if (h === 3) aboveTwo |= 1 << j;
      }
      low![i >> 5] = ~aboveOne;
      middle![i >> 5] = ~aboveTwo;
    }
    scratch.previousElevation.set(elevation);
    scratch.terrainValid=true;
  }
  for (const mask of scratch.fog) mask.fill(0);
  for (const mask of scratch.detection) mask.fill(0);
  return scratch;
}

function resolveCoverage(bytes: Uint8Array, mask: Uint32Array, fog: boolean): void {
  const words = new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
  for (let i = 0; i < mask.length; i++) {
    let bits = mask[i]!;
    if(bits===0xffffffff){
      const value=fog?0x02020202:0x01010101;
      const start=i*8;
      words[start]=words[start+1]=words[start+2]=words[start+3]=
        words[start+4]=words[start+5]=words[start+6]=words[start+7]=value;
      continue;
    }
    for (let j = 8 * i; bits; j++, bits >>>= 4) {
      const lane = lanes[bits & 15]!;
      // Overwrite only the visible bytes. Other cells keep their shroud.
      words[j] = fog ? (words[j]! & ~(lane * 255)) | (lane << 1) : lane;
    }
  }
}

// Exact tile/half-tile geometry templates indexed by fixed-point radius and
// centre phase; moving fractional positions bypass this bounded table.
const centered: Array<Int16Array|undefined> = [];
function centeredSpans(radius:Fixed, cx:Fixed, cy:Fixed):Int16Array{
  const k=((radius>>>15)<<2)|((cx>>>15)&1)|(((cy>>>15)&1)<<1);
  const old=centered[k];if(old)return old;
  const x=cx&0xffff,y=cy&0xffff;
  const left=(-radius+x+FX_HALF-1)>>16,right=(radius+x-FX_HALF)>>16;
  const top=(-radius+y+FX_HALF-1)>>16,bottom=(radius+y-FX_HALF)>>16;
  const rows:number[]=[];const sq=radius*radius;
  for(let dy=top;dy<=bottom;dy++){
    const d=(dy<<16)+FX_HALF-y,rowSq=sq-d*d;
    let x0=left,x1=right;
    while(x0<=x1&&((x0<<16)+FX_HALF-x)**2>rowSq)x0++;
    while(x1>=x0&&((x1<<16)+FX_HALF-x)**2>rowSq)x1--;
    if(x0<=x1)rows.push(dy,x0,x1);
  }
  const spans=Int16Array.from(rows);centered[k]=spans;return spans;
}

function stampCircle(
  session: CombatPathingSession,
  grid: Uint8Array,
  cx: Fixed,
  cy: Fixed,
  radiusFx: Fixed,
  value: number,
  owner: number,
  scratch: Coverage|undefined,
  knownElevation?:number,
): void {
  if (radiusFx <= 0) return;
  const { width, height, elevation } = session.grid;
  const left = Math.max(0, (cx - radiusFx + FX_HALF - 1) >> 16);
  const right = Math.min(width - 1, (cx + radiusFx - FX_HALF) >> 16);
  const top = Math.max(0, (cy - radiusFx + FX_HALF - 1) >> 16);
  const bottom = Math.min(height - 1, (cy + radiusFx - FX_HALF) >> 16);
  if (left > right || top > bottom) return;

  // Starting at the nearest row of tile centres, each half of the disc
  // only narrows. Clip the two ends instead of testing every cell in
  // the bounding square. All squared offsets stay in exact integer range.
  const mid = Math.min(bottom, Math.max(top, cy >> 16));
  const maxElev = knownElevation===undefined?maxVisibleElevation(session,cx,cy):knownElevation+1;
  const rSq = radiusFx * radiusFx;
  const allowed = scratch?.visibleTerrain[Math.min(2, maxElev - 1)];
  const coverage = value === FOG_VISIBLE ? scratch?.fog[owner] : scratch?.detection[owner];
  if(coverage&&allowed&&radiusFx>=8*FX_ONE&&radiusFx<=128*FX_ONE&&((radiusFx|cx|cy)&0x7fff)===0){
    const spans=centeredSpans(radiusFx,cx,cy), bx=cx>>16, by=cy>>16;
    for(let i=0;i<spans.length;i+=3){
      const y=by+spans[i]!;if(y<0||y>=height)continue;
      const x0=Math.max(0,bx+spans[i+1]!),x1=Math.min(width-1,bx+spans[i+2]!);if(x0>x1)continue;
      const row=y*width,start=row+x0,end=row+x1;
      let first=start>>5,leftMask=-1<<(start&31);
      const last=end>>5,rightMask=-1>>>(31-(end&31));
      while(first<last){coverage[first]=coverage[first]!|(allowed[first]!&leftMask);first++;leftMask=-1;}
      coverage[last]=coverage[last]!|(allowed[last]!&leftMask&rightMask);
    }
    return;
  }
  for (let dir = -1; dir <= 1; dir += 2) {
    let x0 = left, x1 = right;
    let dx0 = (x0 << 16) + FX_HALF - cx, dx1 = (x1 << 16) + FX_HALF - cx;
    const stop = dir < 0 ? top - 1 : bottom + 1;
    for (let y = dir < 0 ? mid : mid + 1; y !== stop; y += dir) {
      const dy = (y << 16) + FX_HALF - cy;
      const rowSq = rSq - dy * dy;
      while (x0 <= x1 && dx0 * dx0 > rowSq) { x0++; dx0 += FX_ONE; }
      while (x1 >= x0 && dx1 * dx1 > rowSq) { x1--; dx1 -= FX_ONE; }
      if (x0 > x1) break;
      // Each destination plane receives just one value during this pass.
      const row = y * width, end = row + x1;
      const start = row + x0;
      if (!coverage || !allowed) {
        for (let i = start; i <= end; i++) if (elevation[i]! <= maxElev) grid[i] = value;
        continue;
      }
      let first = start >> 5;
      const last = end >> 5, rightMask = -1 >>> (31 - (end & 31));
      let leftMask = -1 << (start & 31);
      while (first < last) {
        coverage[first] = coverage[first]! | (allowed[first]! & leftMask);
        first++;
        leftMask = -1;
      }
      coverage[last] = coverage[last]! | (allowed[last]! & leftMask & rightMask);
    }
  }
}

function shroud(fog: Uint8Array): void {
  // Common planes are word aligned. Fold a visible byte (2) into
  // explored (1), leaving explored and undiscovered (0) unchanged.
  if ((fog.byteOffset | fog.length) & 3) {
    for (let i = 0; i < fog.length; i++) if (fog[i] === FOG_VISIBLE) fog[i] = FOG_SHROUD;
    return;
  }
  const words = new Uint32Array(fog.buffer, fog.byteOffset, fog.length >>> 2);
  for (let i = 0; i < words.length; i++) {
    const value = words[i]!;
    // Exact per-byte equality to 2. Adding 127 to each low seven bits
    // cannot carry across lanes. Subtract one only in matching lanes.
    const diff = value ^ 0x02020202;
    const same = ~(((diff & 0x7f7f7f7f) + 0x7f7f7f7f) | diff) & 0x80808080;
    words[i] = value - (same >>> 7);
  }
}

function buildingCenter(session: CombatPathingSession, slot: number): { x: Fixed; y: Fixed } {
  const b = session.world.buildings;
  const stats = session.buildingStats(slot);
  const w = stats?.footprintW ?? 1;
  const h = stats?.footprintH ?? 1;
  return {
    x: fxAdd(fxFromInt(b.tileX[slot] ?? 0), fxFromInt(w) >> 1),
    y: fxAdd(fxFromInt(b.tileY[slot] ?? 0), fxFromInt(h) >> 1),
  };
}

/** Rebuild visibility and detector coverage for every player. */
export function stepFog(world: SimWorld): void {
  const session = getCombatPathing(world);

  for (let p = 0; p < world.players.count; p++) {
    const fog = session.fog[p];
    const det = session.detectors[p];
    if (fog === undefined || det === undefined) continue;
    shroud(fog);
    det.fill(0);
  }

  const scratch = beginCoverage(session);
  const e = world.entities;
  for (let slot = 0; slot < e.count; slot++) {
    if (e.alive[slot] !== 1) continue;
    const owner = e.owner[slot] ?? 0;
    const stats = session.statsForSlot(slot);
    if (stats === undefined) continue;
    const fog = session.fog[owner];
    const det = session.detectors[owner];
    if (fog === undefined || det === undefined) continue;
    let vision = stats.visionFx;
    const elev = session.grid.elevationAt(fxFloorToInt(e.posX[slot] ?? 0), fxFloorToInt(e.posY[slot] ?? 0));
    if (elev > 0) {
      vision = vision + session.rules.highGround.downhillRangeBonusFx;
    }
    stampCircle(session, fog, e.posX[slot] ?? 0, e.posY[slot] ?? 0, vision, FOG_VISIBLE, owner, scratch,elev);
    let detect = stats.detectionFx;
    if (detect > 0 && keenWatchActive(world, owner)) {
      detect = detect + session.rules.keenWatchBonusFx;
    }
    if (detect > 0) {
      stampCircle(session, det, e.posX[slot] ?? 0, e.posY[slot] ?? 0, detect, 1, owner, scratch,elev);
    }
  }

  const b = world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if (b.alive[slot] !== 1) continue;
    const owner = b.owner[slot] ?? 0;
    const stats = session.buildingStats(slot);
    if (stats === undefined) continue;
    const fog = session.fog[owner];
    const det = session.detectors[owner];
    if (fog === undefined || det === undefined) continue;
    const center = buildingCenter(session, slot);
    // The Hearth surveys its own starting resources. This raises daylight
    // visibility only and leaves the separate stealth detector aura alone.
    const vision = stats.id === "home_base" ? fxFromInt(15)
      : stats.visionFx > 0 ? stats.visionFx : stats.detectionFx;
    if (vision > 0) stampCircle(session, fog, center.x, center.y, vision, FOG_VISIBLE, owner, scratch);
    let detect = stats.detectionFx;
    const radarRadius = radarDetectRadiusFx(world, owner, stats.id, slot);
    if (radarRadius !== undefined) detect = radarRadius;
    if (detect > 0 && keenWatchActive(world, owner)) {
      detect = detect + session.rules.keenWatchBonusFx;
    }
    if (detect > 0) stampCircle(session, det, center.x, center.y, detect, 1, owner, scratch);
  }
  if (scratch) for (let p = 0; p < world.players.count; p++) {
    resolveCoverage(session.fog[p]!, scratch.fog[p]!, true);
    resolveCoverage(session.detectors[p]!, scratch.detection[p]!, false);
  }
}

export function isTileVisible(world: SimWorld, playerId: number, tx: number, ty: number): boolean {
  const session = getCombatPathing(world);
  if (!session.grid.inBounds(tx, ty)) return false;
  return (session.fog[playerId]?.[session.grid.index(tx, ty)] ?? 0) === FOG_VISIBLE;
}
