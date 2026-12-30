/**
 * Derive presentation audio cues from snapshots and player commands.
 * Reads sim output only; never writes simulation state.
 */

import { SCALE } from "../sim/math/fixed";
import type { PlayerCommand } from "../sim/types";
import type { RenderSnapshot, SnapshotEntity, SnapshotResource } from "../render/types";
import { gatherSfxForResource, voiceClassForUnit, type SfxId, type VoiceClass } from "./catalog";

export interface AudioCue {
  sfx?: SfxId;
  voiceClass?: VoiceClass;
  voiceKind?: "select" | "command";
  alert?: boolean;
}

export interface ObserverCatalog {
  unitIdByTypeIndex: readonly string[];
  resourceIdByIndex: readonly string[];
}

const COMPLETE = SCALE;
const GATHER_RADIUS = 2.4;
const MOVE_EPSILON = SCALE * 0.04;

function fxToTiles(fixed: number): number {
  return fixed / SCALE;
}

function distTiles(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

export function cuesFromCommands(
  commands: readonly PlayerCommand[],
  unitTypeBySlot: ReadonlyMap<number, string>,
): AudioCue[] {
  const cues: AudioCue[] = [];
  for (const command of commands) {
    if (command.type === "move" || command.type === "attackMove" || command.type === "attack") {
      const typeId = firstType(command.entityIds, unitTypeBySlot);
      cues.push({ voiceClass: voiceClassForUnit(typeId), voiceKind: "command", sfx: "ui_confirm" });
    } else if (command.type === "gather") {
      const typeId = firstType(command.entityIds, unitTypeBySlot);
      const hunter = typeId === "civilian" ? "hunter" : voiceClassForUnit(typeId);
      cues.push({ voiceClass: hunter, voiceKind: "command", sfx: "ui_confirm" });
    } else if (command.type === "build" || command.type === "repair") {
      cues.push({ voiceClass: "civilian", voiceKind: "command", sfx: "ui_confirm" });
    } else if (command.type === "stop" || command.type === "holdPosition") {
      const typeId = firstType(command.entityIds, unitTypeBySlot);
      cues.push({ voiceClass: voiceClassForUnit(typeId), voiceKind: "command" });
    } else if (command.type === "train" || command.type === "ageUp" || command.type === "research") {
      cues.push({ sfx: "ui_confirm" });
    }
  }
  return cues;
}

export function cueFromSelection(typeIds: readonly string[]): AudioCue | undefined {
  if (typeIds.length === 0) return undefined;
  const counts = new Map<VoiceClass, number>();
  for (const typeId of typeIds) {
    const voice = voiceClassForUnit(typeId);
    counts.set(voice, (counts.get(voice) ?? 0) + 1);
  }
  let best: VoiceClass = "civilian";
  let bestCount = -1;
  for (const [voice, count] of counts) {
    if (count > bestCount) {
      best = voice;
      bestCount = count;
    }
  }
  return { voiceClass: best, voiceKind: "select", sfx: "ui_click" };
}

export function cuesFromSnapshots(
  prev: RenderSnapshot | undefined,
  curr: RenderSnapshot,
  catalog: ObserverCatalog,
  localPlayer: number,
): AudioCue[] {
  if (prev === undefined) return [];
  const cues: AudioCue[] = [];
  const prevEntities = indexBySlot(prev.entities);
  const currEntities = indexBySlot(curr.entities);

  for (const entity of prev.entities) {
    if (!currEntities.has(entity.slot) && (!curr.confirmedDeaths || curr.confirmedDeaths.has(entity.slot))) {
      cues.push({ sfx: Math.random() < 0.5 ? "death_1" : "death_2" });
    }
  }

  let localDamaged = false;
  for (const entity of curr.entities) {
    const before = prevEntities.get(entity.slot);
    if (before !== undefined && entity.hp < before.hp && entity.owner === localPlayer) {
      localDamaged = true;
    }
  }
  if (localDamaged) cues.push({ alert: true, sfx: "under_attack_horn" });

  const prevBuildings = indexBySlot(prev.buildings);
  for (const building of curr.buildings) {
    const before = prevBuildings.get(building.slot);
    if (before === undefined) continue;
    if (building.owner !== localPlayer) continue;
    if (building.buildProgress > before.buildProgress && building.buildProgress < COMPLETE) {
      cues.push({ sfx: hammerId(curr.tick) });
    }
    if (before.buildProgress < COMPLETE && building.buildProgress >= COMPLETE) {
      cues.push({ sfx: "building_complete" });
    }
  }

  const prevResources = indexBySlot(prev.resources);
  for (const site of curr.resources) {
    const before = prevResources.get(site.slot);
    if (before === undefined || site.remaining >= before.remaining) continue;
    if (!civilianNear(curr.entities, site, catalog, localPlayer)) continue;
    const resourceId = catalog.resourceIdByIndex[site.resourceIndex] ?? "food";
    cues.push({ sfx: gatherSfxForResource(resourceId) });
  }

  if (groupMoved(prev.entities, curr.entities, localPlayer)) {
    cues.push({ sfx: "footsteps_group" });
  }

  return cues;
}

export function streamProximity(lookX: number, lookY: number, resources: readonly SnapshotResource[], waterIndex: number): number {
  let best = Infinity;
  for (const site of resources) {
    if (site.resourceIndex !== waterIndex) continue;
    const dist = distTiles(lookX, lookY, site.tileX + 0.5, site.tileY + 0.5);
    if (dist < best) best = dist;
  }
  if (!Number.isFinite(best)) return 0.18;
  return Math.max(0.12, Math.min(1, 1.15 - best / 28));
}

function firstType(ids: readonly number[], unitTypeBySlot: ReadonlyMap<number, string>): string {
  for (const id of ids) {
    const typeId = unitTypeBySlot.get(id);
    if (typeId !== undefined) return typeId;
  }
  return "civilian";
}

function indexBySlot<T extends { slot: number }>(items: readonly T[]): Map<number, T> {
  const map = new Map<number, T>();
  for (const item of items) map.set(item.slot, item);
  return map;
}

function hammerId(tick: number): SfxId {
  const ids: SfxId[] = ["hammer_1", "hammer_2", "hammer_3"];
  return ids[tick % ids.length] ?? "hammer_1";
}

function civilianNear(
  entities: readonly SnapshotEntity[],
  site: SnapshotResource,
  catalog: ObserverCatalog,
  localPlayer: number,
): boolean {
  for (const entity of entities) {
    if (entity.owner !== localPlayer) continue;
    const typeId = catalog.unitIdByTypeIndex[entity.typeIndex] ?? "";
    if (typeId !== "civilian") continue;
    const dist = distTiles(fxToTiles(entity.posX), fxToTiles(entity.posY), site.tileX + 0.5, site.tileY + 0.5);
    if (dist <= GATHER_RADIUS) return true;
  }
  return false;
}

function groupMoved(prev: readonly SnapshotEntity[], curr: readonly SnapshotEntity[], localPlayer: number): boolean {
  const before = indexBySlot(prev);
  let movers = 0;
  for (const entity of curr) {
    if (entity.owner !== localPlayer) continue;
    const old = before.get(entity.slot);
    if (old === undefined) continue;
    const dx = entity.posX - old.posX;
    const dy = entity.posY - old.posY;
    if (dx * dx + dy * dy >= MOVE_EPSILON * MOVE_EPSILON) movers += 1;
    if (movers >= 2) return true;
  }
  return false;
}
