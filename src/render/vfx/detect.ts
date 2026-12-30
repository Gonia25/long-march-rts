/**
 * Visual-only event detection from consecutive render snapshots.
 * Reads sim state; never writes it.
 */

import { SCALE } from "../../sim/math/fixed";
import type { RenderSnapshot, SnapshotBuilding, SnapshotEntity } from "../types";

export interface HitEvent {
  x: number;
  z: number;
  ranged: boolean;
  fromX: number;
  fromZ: number;
}

export interface DeathEvent {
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
    let best: { dist: number; x: number; z: number; range: number } | undefined;
    for (const attacker of curr.entities) {
      if (attacker.owner === entity.owner) continue;
      const pose = entityTile(attacker);
      const dist = Math.hypot(pose.x - victim.x, pose.z - victim.z);
      const range = rangeByTypeIndex[attacker.typeIndex] ?? 1;
      if (dist > range + 1.4) continue;
      if (best === undefined || dist < best.dist) {
        best = { dist, x: pose.x, z: pose.z, range };
      }
    }
    hits.push({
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
    if (live.has(entity.slot)) continue;
    const pose = entityTile(entity);
    deaths.push({ x: pose.x, z: pose.z, owner: entity.owner });
  }
  return deaths;
}

export function detectWalkDust(prev: RenderSnapshot | null, curr: RenderSnapshot): DustEvent[] {
  if (prev === null) return [];
  const prevPose = new Map<number, { x: number; z: number }>();
  for (const entity of prev.entities) prevPose.set(entity.slot, entityTile(entity));
  const dust: DustEvent[] = [];
  for (const entity of curr.entities) {
    const before = prevPose.get(entity.slot);
    if (before === undefined) continue;
    const now = entityTile(entity);
    if (Math.hypot(now.x - before.x, now.z - before.z) < 0.02) continue;
    dust.push(now);
  }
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
