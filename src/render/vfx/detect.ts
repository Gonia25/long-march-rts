/**
 * Visual-only event detection from consecutive render snapshots.
 * Reads sim state; never writes it.
 */

import { SCALE } from "../../sim/math/fixed";
import type { RenderSnapshot, SnapshotBuilding, SnapshotEntity } from "../types";

export interface HitEvent {
  target: SnapshotEntity;
  sourceType: number;
  x: number;
  z: number;
  ranged: boolean;
  fromX: number;
  fromZ: number;
}

export interface DeathEvent {
  typeIndex: number;
  x: number;
  z: number;
  owner: number;
}

export interface DustEvent {
  x: number;
  z: number;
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

export function detectHits(
  prev: RenderSnapshot | null,
  curr: RenderSnapshot,
  rangeByTypeIndex: readonly number[],
): HitEvent[] {
  if (prev === null) return [];
  const prevHp = new Map<number, number>();
  for (const entity of prev.entities) prevHp.set(entity.slot, entity.hp);
  const hits: HitEvent[] = [];
  for (const entity of curr.entities) {
    const before = prevHp.get(entity.slot);
    if (before === undefined || entity.hp >= before) continue;
    const victim = entityTile(entity);
    let best: { typeIndex: number; dist: number; x: number; z: number; range: number } | undefined;
    for (const attacker of curr.entities) {
      if (attacker.owner === entity.owner) continue;
      const pose = entityTile(attacker);
      const dist = Math.hypot(pose.x - victim.x, pose.z - victim.z);
      const range = rangeByTypeIndex[attacker.typeIndex] ?? 1;
      if (dist > range + 1.4) continue;
      if (best === undefined || dist < best.dist) {
        best = { typeIndex: attacker.typeIndex, dist, x: pose.x, z: pose.z, range };
      }
    }
    hits.push({
      target: entity, sourceType: best?.typeIndex ?? -1,
      x: victim.x,
      z: victim.z,
      ranged: (best?.range ?? 1) > 1.4,
      fromX: best?.x ?? victim.x,
      fromZ: best?.z ?? victim.z,
    });
  }
  return hits;
}

export function detectDeaths(prev: RenderSnapshot | null, curr: RenderSnapshot): DeathEvent[] {
  if (prev === null) return [];
  const live = new Set(curr.entities.map((entity) => entity.slot));
  const deaths: DeathEvent[] = [];
  for (const entity of prev.entities) {
    if (live.has(entity.slot) || (curr.confirmedDeaths && !curr.confirmedDeaths.has(entity.slot))) continue;
    const pose = entityTile(entity);
    deaths.push({ x: pose.x, z: pose.z, owner: entity.owner, typeIndex: entity.typeIndex });
  }
  return deaths;
}

/** One faint puff per planted foot, independent of display and simulation rates. */
export function detectWalkDust(
  prev: RenderSnapshot | null,
  curr: RenderSnapshot,
  strides = new Map<number, number>(),
  stepTiles = 0.775,
): DustEvent[] {
  if (prev === null || curr.tick < prev.tick) {
    strides.clear();
    return [];
  }
  const last = new Map(prev.entities.map(entity => [entity.slot, entity]));
  const dust: DustEvent[] = [];
  for (const entity of curr.entities) {
    const before = last.get(entity.slot);
    if (!before) continue;
    last.delete(entity.slot);
    const dx = (entity.posX - before.posX) / SCALE;
    const dz = (entity.posY - before.posY) / SCALE;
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
    dust.push({ x: entity.posX / SCALE - dx * back, z: entity.posY / SCALE - dz * back });
  }
  for (const slot of last.keys()) strides.delete(slot);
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
): SlingShot[] {
  if (curr.slingReleases) {
    const result:SlingShot[]=[];
    for (const flight of curr.slingReleases) {
      if(flight.tick!==curr.tick || flight.due<=flight.tick) continue;
      const from=curr.entities.find(e=>e.slot===flight.from && e.typeIndex===slingerIndex);
      if(!from) continue;
      if(flight.building) {
        const b=curr.buildings.find(b=>b.slot===flight.target && b.owner!==from.owner);
        if(b){
          const def=definitions?.[b.typeIndex];
          result.push({flight,from,victim:undefined,x:b.tileX+(def?.footprintW??1)/2,z:b.tileY+(def?.footprintH??1)/2});
        }
      } else {
        const victim=curr.entities.find(e=>e.slot===flight.target && e.owner!==from.owner);
        if(victim) result.push({flight,from,victim,...entityTile(victim)});
      }
    }
    return result;
  }
  if (!prev || curr.tick <= prev.tick || slingerIndex < 0 ||
      !curr.entities.some(e => e.typeIndex === slingerIndex && (e.cooldownTicks ?? 0) > 0)) return [];
  const previous = new Map(prev.entities.map(e => [e.slot, e]));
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
