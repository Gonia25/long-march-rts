/**
 * Visual-only event detection from consecutive render snapshots.
 * Reads sim state; never writes it.
 */

import { ANIM_BIT_DELAY } from "../../sim/world/siteDisplay";
import { SCALE } from "../../sim/math/fixed";
import { OrderKind } from "../../sim/world/session";
import type { RenderSnapshot, SnapshotBuilding, SnapshotEntity } from "../types";
import {isPoseDiscontinuity} from "../poseContinuity";

export interface HitEvent {
  target: SnapshotEntity;
  sourceType: number;
  swing?: Swing | undefined;
  x: number;
  z: number;
  ranged: boolean;
  fromX: number;
  fromZ: number;
}

export interface DeathEvent {
  entity: SnapshotEntity;
  typeIndex: number;
  x: number;
  z: number;
  owner: number;
}

export interface DustEvent {
  x: number;
  z: number;
  entity: SnapshotEntity;
  dx: number;
  dz: number;
  tilesPerTick: number;
}

function fxToTiles(fixed: number): number {
  return fixed / SCALE;
}

export function entityTile(entity: SnapshotEntity): { x: number; z: number } {
  return { x: fxToTiles(entity.posX), z: fxToTiles(entity.posY) };
}

export function buildingCenter(
  building: SnapshotBuilding,
  footprintW: number,
  footprintH: number,
): { x: number; z: number } {
  return { x: building.tileX + footprintW * 0.5, z: building.tileY + footprintH * 0.5 };
}

export function isConstructing(building: SnapshotBuilding): boolean {
  return building.buildProgress < SCALE;
}

export interface Swing {
  source: SnapshotEntity;
  x: number;
  z: number;
  dx: number;
  dz: number;
  reach: number;
}

/** A neighbouring warrior is not evidence of a strike. Only a fresh recovery
 * timer on the same visible unit can supply a direction. Sling shots have
 * their own target and impact tick and must never stand in for melee. */
export function swings(prev: RenderSnapshot | null, curr: RenderSnapshot, ranges: readonly number[], slinger = -1,
  prior?:ReadonlyMap<number,SnapshotEntity>): Swing[] {
  if (!prev) return [];
  const before = prior ?? new Map(prev.entities.map(e => [e.slot, e]));
  const out: Swing[] = [];
  for (const source of curr.entities) {
    if (source.typeIndex === slinger || !source.cooldownTicks || ((source.animBits ?? 0) & ANIM_BIT_DELAY)) continue;
    const old = before.get(source.slot);
    if (!old || old.typeIndex !== source.typeIndex || old.owner !== source.owner ||
        source.cooldownTicks <= (old.cooldownTicks ?? 0)) continue;
    const angle = source.facing / SCALE;
    out.push({ source, ...entityTile(source), dx: Math.cos(angle), dz: Math.sin(angle),
      reach: ranges[source.typeIndex] ?? 1 });
  }
  return out;
}

/** Use the same nearest face as the attacker's simulation heading. */
export function wallPoint(x: number, z: number, b: SnapshotBuilding, w: number, h: number): { x: number; z: number } {
  return {
    x: Math.max(b.tileX, Math.min(x, b.tileX + w)),
    z: Math.max(b.tileY, Math.min(z, b.tileY + h)),
  };
}

export function swingAt(swings: readonly Swing[], owner: number, x: number, z: number, w = 0, h = 0): Swing | undefined {
  let best: Swing | undefined;
  let score = Infinity;
  for (const swing of swings) {
    if (swing.source.owner === owner) continue;
    const dx = (w ? Math.max(x, Math.min(x + w, swing.x)) : x) - swing.x;
    const dz = (h ? Math.max(z, Math.min(z + h, swing.z)) : z) - swing.z;
    const along = dx * swing.dx + dz * swing.dz;
    const across = Math.abs(dx * swing.dz - dz * swing.dx);
    if (along < -.04 || along > swing.reach + .4 || across > .44) continue;
    const cost = across + along * .12;
    if (cost < score) { best = swing; score = cost; }
  }
  return best;
}

/** A synchronized volley can have thousands of releases. Bin the swept
 * segments, preserving original order within each bucket for ties. The
 * margin contains swingAt's .44 sideways and .04 rear tolerances. The
 * exact heading and reach checks are still applied to every candidate. */
const sector=(x:number)=>Math.floor(x/6);
const bucket=(x:number,z:number)=>z*65536+x;
function shotIndex(strikes:readonly Swing[]):Map<number,Swing[]> {
  const lookup=new Map<number,Swing[]>();
  for(const s of strikes){
    const x=s.x+s.dx*(s.reach+.4),z=s.z+s.dz*(s.reach+.4);
    const minX=sector(Math.min(s.x,x)-.5),maxX=sector(Math.max(s.x,x)+.5);
    const minZ=sector(Math.min(s.z,z)-.5),maxZ=sector(Math.max(s.z,z)+.5);
    for(let i=minX;i<=maxX;i++)for(let j=minZ;j<=maxZ;j++){
      const id=bucket(i,j);
      const list=lookup.get(id);
      if(list)list.push(s);
      else lookup.set(id,[s]);
    }
  }
  return lookup;
}

export function detectHits(
  prev: RenderSnapshot | null,
  curr: RenderSnapshot,
  rangeByTypeIndex: readonly number[],
  strikes = swings(prev, curr, rangeByTypeIndex),
  prior?:ReadonlyMap<number,SnapshotEntity>,
  visible?:(type:number,x:number,z:number)=>boolean,
  confirmed?:ReadonlyMap<number,Swing>,
  handled?:ReadonlySet<number>,
): HitEvent[] {
  if (prev === null) return [];
  const before = prior ?? new Map(prev.entities.map(e => [e.slot, e]));
  const hits: HitEvent[] = [];
  let index:Map<number,Swing[]>|undefined;
  for (const entity of curr.entities) {
    const old = before.get(entity.slot);
    if (!old || old.owner !== entity.owner || old.typeIndex !== entity.typeIndex ||
        entity.hpMax !== old.hpMax || entity.hp >= old.hp || handled?.has(entity.slot) ||
        // HP-only deltas need a continuous visible receiver. An identical
        // recycled slot at a distant location is not a confirmed contact.
        (!confirmed?.has(entity.slot)&&isPoseDiscontinuity(entity.posX-old.posX,entity.posY-old.posY,curr.tick-prev.tick))) continue;
    // Strike before knockback, at the position the rendered body recoils from.
    const pushed = (old.posX - entity.posX) ** 2 + (old.posY - entity.posY) ** 2 > (.5 * SCALE) ** 2;
    const victim = entityTile(pushed ? old : entity);
    if(visible && !visible(entity.typeIndex,victim.x,victim.z))continue;
    // Skip indexing entirely for small fights and mostly offscreen salvos.
    if(strikes.length>128 && hits.length===24)index=shotIndex(strikes);
    const local=index ? index.get(bucket(sector(victim.x),sector(victim.z))) : strikes;
    const best=confirmed?.get(entity.slot) ?? (local && swingAt(local,entity.owner,victim.x,victim.z));
    hits.push({
      target: entity, sourceType: best?.source.typeIndex ?? -1, swing:best,
      ...victim, ranged: (best?.reach ?? 1) > 1.4,
      fromX: best?.x ?? victim.x, fromZ: best?.z ?? victim.z,
    });
  }
  return hits;
}

type VisibleSlots = Pick<ReadonlySet<number>,"has">;

export function detectDeaths(prev: RenderSnapshot | null, curr: RenderSnapshot,
  living?: VisibleSlots): DeathEvent[] {
  if (prev === null) return [];
  const live = living ?? new Set(curr.entities.map((entity) => entity.slot));
  const deaths: DeathEvent[] = [];
  for (const entity of prev.entities) {
    if (entity.orderType === OrderKind.Populate || live.has(entity.slot) || (curr.confirmedDeaths && !curr.confirmedDeaths.has(entity.slot))) continue;
    const pose = entityTile(entity);
    deaths.push({ entity, x: pose.x, z: pose.z, owner: entity.owner, typeIndex: entity.typeIndex });
  }
  return deaths;
}

/** One faint puff per planted foot, independent of display and simulation rates. */
export function detectWalkDust(
  prev: RenderSnapshot | null,
  curr: RenderSnapshot,
  strides = new Map<number, number>(),
  stepTiles = 0.775,
  prior?:ReadonlyMap<number,SnapshotEntity>,living?:VisibleSlots,
): DustEvent[] {
  if (prev === null || curr.tick < prev.tick) {
    strides.clear();
    return [];
  }
  const last = prior ?? new Map(prev.entities.map(entity => [entity.slot, entity]));
  const present = living ?? new Set(curr.entities.map(e=>e.slot));
  const dust: DustEvent[] = [];
  for (const entity of curr.entities) {
    const before = last.get(entity.slot);
    if (!before) continue;
    const dx = (entity.posX - before.posX) / SCALE;
    const dz = (entity.posY - before.posY) / SCALE;
    if (!dx && !dz && before.owner===entity.owner && before.typeIndex===entity.typeIndex)continue;
    const distance = Math.hypot(dx, dz);
    if (distance > 1.5 || before.owner !== entity.owner || before.typeIndex !== entity.typeIndex) {
      strides.delete(entity.slot);
      continue;
    }
    if (distance < 0.002) continue;
    const progress = (strides.get(entity.slot) ?? 0) + distance;
    strides.set(entity.slot, progress % stepTiles);
    if (progress < stepTiles) continue;
    const back = (progress % stepTiles) / distance;
    dust.push({
      x:entity.posX/SCALE-dx*back, z:entity.posY/SCALE-dz*back,
      entity, dx:dx/distance, dz:dz/distance,
      tilesPerTick:distance/Math.max(1,curr.tick-prev.tick),
    });
  }
  for (const slot of strides.keys()) if(!present.has(slot))strides.delete(slot);
  return dust;
}

export function projectileArc(t: number, fromX: number, fromZ: number, toX: number, toZ: number, peak: number): {
  x: number;
  y: number;
  z: number;
} {
  const u = Math.min(1, Math.max(0, t));
  return {
    x: fromX + (toX - fromX) * u,
    y: 0.6 + Math.sin(u * Math.PI) * peak,
    z: fromZ + (toZ - fromZ) * u,
  };
}

export interface SlingShot {
  flight?: import('../types').SlingRelease;
  from: SnapshotEntity;
  victim: SnapshotEntity | undefined;
  x: number;
  z: number;
}

/**
 * Live worker packets explicitly identify releases, including structure hits.
 * Older, unannotated recordings used instant damage. Match facing to a visible
 * HP loss in those recordings only. An empty annotation forbids inference.
 */
export function detectSlingShots(
  prev: RenderSnapshot | null, curr: RenderSnapshot, slingerIndex: number,
  definitions?:readonly {footprintW:number;footprintH:number}[],
  current?:ReadonlyMap<number,SnapshotEntity>, prior?:ReadonlyMap<number,SnapshotEntity>,
): SlingShot[] {
  if (curr.slingReleases) {
    const result:SlingShot[]=[];
    for (const flight of curr.slingReleases) {
      if (flight.tick > curr.tick || flight.tick <= (prev?.tick ?? curr.tick - 1) || flight.due <= curr.tick) continue;
      const from=current ? current.get(flight.from) : curr.entities.find(e=>e.slot===flight.from);
      if(!from || from.typeIndex!==slingerIndex)continue;
      if(flight.building) {
        const b=curr.buildings.find(b=>b.slot===flight.target && b.owner!==from.owner);
        if(b){
          const def=definitions?.[b.typeIndex];
          const wall = wallPoint(from.posX / SCALE, from.posY / SCALE, b, def?.footprintW ?? 1, def?.footprintH ?? 1);
          result.push({flight,from,victim:undefined,...wall});
        }
      } else {
        const victim=current ? current.get(flight.target) : curr.entities.find(e=>e.slot===flight.target);
        if(victim && victim.owner!==from.owner) result.push({flight,from,victim,...entityTile(victim)});
      }
    }
    return result;
  }
  if (!prev || curr.tick <= prev.tick || slingerIndex < 0 ||
      !curr.entities.some(e => e.typeIndex === slingerIndex && (e.cooldownTicks ?? 0) > 0)) return [];
  const previous = prior ?? new Map(prev.entities.map(e => [e.slot, e]));
  const victims = curr.entities.filter(e => (previous.get(e.slot)?.hp ?? 0) > e.hp);
  for (const id of curr.confirmedDeaths ?? []) {
    const dead = previous.get(id);
    if (dead) victims.push(dead);
  }
  const shots: SlingShot[] = [];
  for (const from of curr.entities) {
    if (from.typeIndex !== slingerIndex) continue;
    const before = previous.get(from.slot);
    if (!before || before.owner !== from.owner || before.typeIndex !== from.typeIndex ||
        (from.cooldownTicks ?? 0) <= (before.cooldownTicks ?? 0)) continue;
    const a = from.facing / SCALE, hx = Math.cos(a), hz = Math.sin(a);
    const origin = entityTile(from);
    let victim: SnapshotEntity | undefined, best = Infinity;
    for (const e of victims) {
      if (e.owner === from.owner) continue;
      const dx = e.posX / SCALE - origin.x, dz = e.posY / SCALE - origin.z;
      const along = dx * hx + dz * hz;
      const across = Math.abs(dx * hz - dz * hx);
      if (along < -.01 || along > 7 || across > .55) continue;
      const score = across + along * .005;
      if (score < best) {
        victim = e;
        best = score;
      }
    }
    if (victim) {
      shots.push({ from, victim, ...entityTile(victim) });
      continue;
    }
    // Building attacks reset the same timer but do not change simulation yaw.
    const building = curr.buildings.find(b => b.owner !== from.owner &&
      Math.hypot(b.tileX - origin.x, b.tileY - origin.z) <= 5.5 &&
      prev.buildings.some(old => old.slot === b.slot && old.hp > b.hp));
    if (building) shots.push({ from, victim: undefined, x: building.tileX + .5, z: building.tileY + .5 });
  }
  return shots;
}

/** World position of the loaded pouch at sample 9 of the 16-step throw.
 * Local (−.43, 1.53, .75) was measured at the model's gameplay scale. */
export function slingOrigin(x: number, z: number, heading: number): { x: number; z: number } {
  const c = Math.cos(heading), s = Math.sin(heading);
  return { x: x + .75 * c - .43 * s, z: z + .75 * s + .43 * c };
}

/** Parabolic drop between the pouch and the struck surface. Short casts
 * stay flatter than across a ford. Release and arrival are exact anchors. */
export function slingPose(t: number, fromX: number, fromZ: number, toX: number, toZ: number, height: number) {
  const u = Math.max(0, Math.min(1, t));
  const dx = toX - fromX, dz = toZ - fromZ;
  const rise = Math.min(.50, .085 + .079 * Math.hypot(dx, dz));
  return {
    x: fromX + dx * u, z: fromZ + dz * u,
    y: 1.53 + (height - 1.53) * u + 4 * rise * u * (1 - u),
  };
}
