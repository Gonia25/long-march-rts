/** Read only fog-filtered snapshots. A disappearing unit is not necessarily a death. */

import { SCALE } from "../sim/math/fixed";
import { OrderKind, SiteKind } from "../sim/world/session";
import { isHerdSite } from "../sim/world/siteDisplay";
import type { PlayerCommand } from "../sim/types";
import type { RenderSnapshot, SnapshotEntity, SnapshotResource } from "../render/types";
import { gatherSfxForResource, pick, voiceClassForUnit, type SfxId, type VoiceAction, type VoiceClass, type VoiceKind } from "./catalog";

export type CueGroup = "step" | "work" | "build" | "impact" | "hit" | "fall" | "deposit" | "heal" | "trained" | "complete" | "wildlife" | "tree" | "cart";

export interface Point { x: number; y: number }
export interface AudioCue {
  sfx?: SfxId;
  voiceClass?: VoiceClass;
  voiceKind?: VoiceKind;
  slot?: number;
  action?: VoiceAction;
  at?: Point;
  /** Indicates an unambiguous exchange involving the local player. */
  combat?: boolean;
  alert?: boolean;
  village?: "fire" | "help";
  group?: CueGroup;
}

export interface ObserverCatalog {
  unitIdByTypeIndex: readonly string[];
  resourceIdByIndex: readonly string[];
  buildingIdByTypeIndex?: readonly string[];
  hearthCivilizations?: readonly string[];
  healingRanges?: readonly number[];
}

function position(unit: SnapshotEntity): Point {
  return { x: unit.posX / SCALE, y: unit.posY / SCALE };
}

function gatherAction(site: SnapshotResource | undefined, catalog?: ObserverCatalog): VoiceAction {
  if (!site || !catalog) return "move";
  if (isHerdSite(site.siteKind)) return "hunt";
  const resource = catalog.resourceIdByIndex[site.resourceIndex];
  switch (resource) {
    case "wood":
    case "stone":
    case "water":
      return resource;
    case "food": return site.siteKind === SiteKind.Farm ? "move" : "food"; // Fields grow crops, not berries.
    case "gold":
    case "copper": return "ore";
    default: return "move";
  }
}

/** Speak once on behalf of the largest group, matching the portrait for mixed selections. */
export function cueFromSelection(typeIds: readonly string[], slots: readonly number[] = []): AudioCue | undefined {
  if (!typeIds.length) return undefined;
  const byType = new Map<VoiceClass, { count: number; slot: number }>();
  for (let i = 0; i < typeIds.length; i++) {
    const role = voiceClassForUnit(typeIds[i] ?? "");
    const found = byType.get(role);
    if (found) found.count++;
    else byType.set(role, { count: 1, slot: slots[i] ?? 0 });
  }
  let best: VoiceClass = "civilian";
  let bestCount = 0;
  let slot = 0;
  for (const [role, group] of byType) {
    if (group.count <= bestCount) continue;
    best = role;
    bestCount = group.count;
    slot = group.slot;
  }
  return { voiceClass: best, voiceKind: "select", slot, sfx: "ui_click" };
}

export function cuesFromCommands(
  commands: readonly PlayerCommand[],
  unitTypeBySlot: ReadonlyMap<number, string>,
  snapshot?: RenderSnapshot,
  catalog?: ObserverCatalog,
): AudioCue[] {
  const cues: AudioCue[] = [];
  for (const command of commands) {
    if (!("entityIds" in command)) {
      cues.push({ sfx: "ui_confirm" });
      continue;
    }
    const ids = command.entityIds.filter(id => unitTypeBySlot.has(id));
    const cue = cueFromSelection(ids.map(id => unitTypeBySlot.get(id)!), ids);
    if (!cue) continue;
    cue.voiceKind = "command";
    cue.sfx = "ui_confirm";
    switch (command.type) {
      case "attack":
      case "attackMove":
        cue.action = "attack";
        break;
      case "gather": {
        const site = snapshot?.resources.find(item => item.slot === command.siteId);
        cue.action = gatherAction(site, catalog);
        if (cue.voiceClass === "civilian" && (cue.action === "hunt" || !catalog)) cue.voiceClass = "hunter";
        break;
      }
      case "build":
      case "repair":
        cue.action = "build";
        break;
      case "stop":
      case "holdPosition":
      case "stance":
        cue.action = "hold";
        break;
      default:
        cue.action = "move";
    }
    cues.push(cue);
  }
  return cues;
}

function attackEffect(type: string): SfxId {
  if (type === "spiked_ram_cart") return pick(["ram_1", "ram_2", "ram_3"]);
  if (type === "rock_slinger") return pick(["sling_snap_1", "sling_snap_2", "sling_snap_3"]);
  return pick(["club_thud_1", "club_thud_2", "club_thud_3", "club_thud_4"]);
}

/** Footfalls are indexed by distance traveled, just like the render gait. */
function stepped(old: SnapshotEntity, unit: SnapshotEntity, type: string, strides: Map<number, number>): boolean {
  const dx = (old.posX - unit.posX) / SCALE;
  const dy = (old.posY - unit.posY) / SCALE;
  const distance = Math.sqrt(dx * dx + dy * dy);
  if (distance < .002) return false;
  if (distance > 1.5) {
    strides.delete(unit.slot);
    return false;
  }
  const stride = type === "trail_scout" || type === "hero_a1" ? 1.05 : .775;
  const progress = (strides.get(unit.slot) ?? 0) + distance;
  strides.set(unit.slot, progress % stride);
  return progress >= stride;
}

export function cuesFromSnapshots(
  prev: RenderSnapshot | undefined, curr: RenderSnapshot, catalog: ObserverCatalog,
  localPlayer: number, strides = new Map<number, number>(),
): AudioCue[] {
  if (!prev || curr.tick <= prev.tick) return [];
  const cues: AudioCue[] = [];
  const before = indexBySlot(prev.entities);
  const local = (unit: SnapshotEntity) => unit.owner === localPlayer;
  const typeName = (unit: SnapshotEntity) => catalog.unitIdByTypeIndex[unit.typeIndex] ?? "";
  let alarm = false;
  let village: "fire"|"help"|undefined;
  let healed: SnapshotEntity | undefined;
  let legacyGather = false;
  const releases = curr.slingReleases?.length
    ? new Set(curr.slingReleases.filter(r => r.tick > prev.tick && r.tick <= curr.tick).map(r => r.from))
    : undefined;

  for (const unit of curr.entities) {
    const old = before.get(unit.slot);
    before.delete(unit.slot);
    if (!old || old.owner !== unit.owner || old.typeIndex !== unit.typeIndex) {
      strides.delete(unit.slot);
      if (local(unit) && !old) cues.push({ group: "trained", at: position(unit) });
      continue;
    }
    const type = typeName(unit);
    if (unit.hp < old.hp && unit.hpMax === old.hpMax) {
      if (local(unit)) {
        alarm = true;
        if(type==="civilian")village="help";
      }
      cues.push({ at: position(unit), group: "hit", sfx: pick(["spear_impact", "death_3"]), combat: local(unit) });
    } else if (unit.hp > old.hp && old.hpMax === unit.hpMax && local(unit)) {
      healed = unit;
    }
    const fired = type === "rock_slinger" && releases?.has(unit.slot);
    if (fired || (unit.cooldownTicks ?? 0) > (old.cooldownTicks ?? 0)) {
      cues.push({ at: position(unit), group: "impact", sfx: attackEffect(type), combat: local(unit) });
    }
    if (stepped(old, unit, type, strides)) {
      if (type === "spiked_ram_cart") {
        cues.push({ at: position(unit), group: "cart", sfx: pick(["cart_1", "cart_2", "cart_3"]) });
      } else {
        const sfx = pick<SfxId>(["step_1", "step_2", "step_3", "step_4", "step_5", "step_6"]);
        cues.push({ at: position(unit), group: "step", sfx });
      }
    }
    if (!local(unit) || type !== "civilian") continue;
    // Carried amounts also work for deposits that don't deplete, and the final cut on a tree.
    if (unit.carryAmount === undefined) legacyGather = true;
    if ((unit.carryAmount ?? 0) > (old.carryAmount ?? 0)) {
      const resource = catalog.resourceIdByIndex[unit.carryResource ?? -1];
      if (resource) cues.push({ sfx: gatherSfxForResource(resource), at: position(unit), group: "work" });
    } else if (old.orderType === OrderKind.Dropoff && (old.carryAmount ?? 0) > 0 && unit.carryAmount === 0) {
      cues.push({ sfx: "deposit", group: "deposit", at: position(unit) });
    }
  }
  if (healed) {
    const target = healed;
    const priest = curr.entities.find(u => local(u) && u !== target && typeName(u) === "hearth_shaman" &&
      Math.hypot(u.posX - target.posX, u.posY - target.posY) <= (catalog.healingRanges?.[curr.playerCivIndex[localPlayer]??-1]??6) * SCALE);
    if (priest) cues.push({ group: "heal", at: position(priest), slot: priest.slot, voiceClass: "shaman", voiceKind: "command", action: "heal" });
  }
  for (const old of before.values()) {
    strides.delete(old.slot);
    if (curr.confirmedDeaths && !curr.confirmedDeaths.has(old.slot)) continue;
    if (old.orderType === OrderKind.Populate) continue; // Populating a structure removes the civilian from the active table.
    if (local(old)) alarm = true;
    cues.push({ sfx: typeName(old) === "spiked_ram_cart" ? "timber_break" : pick(["death_1", "death_2"]), group: "fall", at: position(old), combat: local(old) });
  }

  const structures = indexBySlot(prev.buildings);
  for (const b of curr.buildings) {
    const old = structures.get(b.slot);
    structures.delete(b.slot);
    if (!old || old.owner !== b.owner || old.typeIndex !== b.typeIndex || b.owner !== localPlayer) continue;
    const at = { x: b.tileX + 1, y: b.tileY + 1 };
    if (b.hp < old.hp) {
      alarm = true;
      if (b.buildProgress>=SCALE && b.hpMax>0 && b.hp*2<b.hpMax && old.hp*2>=old.hpMax) village="fire";
      cues.push({ at, group: "hit", sfx: "hammer_2", combat: true });
    }
    if (old.buildProgress < SCALE && b.buildProgress >= SCALE) {
      cues.push({ sfx: "building_complete", at, group: "complete" });
    } else if (b.buildProgress > old.buildProgress || (b.buildProgress >= SCALE && b.hp > old.hp)) {
      cues.push({ sfx: pick(["hammer_1", "hammer_2", "hammer_3", "hammer_4"]), at, group: "build" });
    }
  }
  for (const b of structures.values()) {
    if (b.owner !== localPlayer || b.buildProgress < SCALE) continue;
    alarm = true;
    cues.push({ at: { x: b.tileX + 1, y: b.tileY + 1 }, group: "fall", sfx: "timber_break", combat: true });
  }
  if (alarm) cues.push({ alert: true, sfx: "under_attack_horn", ...(village?{village}:{}) });

  // Only react to sites present in BOTH views. Losing visibility must not
  // sound like felling a tree or spooking a deer in the fog.
  const previousSites = indexBySlot(prev.resources);
  for (const site of curr.resources) {
    const old = previousSites.get(site.slot);
    if (!old || old.resourceIndex !== site.resourceIndex) continue;
    if (old.tileX !== site.tileX || old.tileY !== site.tileY) {
      const at = { x: old.tileX + .5, y: old.tileY + .5 };
      if (old.siteKind === SiteKind.Deer && site.siteKind === SiteKind.FlushedDeer) {
        cues.push({ at, group: "wildlife", sfx: "deer_flight" });
      }
      if (old.siteKind === SiteKind.Wood && site.remaining < old.remaining) {
        cues.push({ at, group: "tree", sfx: "split_wood" });
      }
    }
    // Older previews have no per-worker carry trailer.
    if (!legacyGather || old.remaining <= site.remaining) continue;
    const at = { x: site.tileX + .5, y: site.tileY + .5 };
    if (!curr.entities.some(u => local(u) && typeName(u) === "civilian" &&
      Math.hypot(u.posX / SCALE - at.x, u.posY / SCALE - at.y) <= 2.4)) continue;
    cues.push({ at, sfx: gatherSfxForResource(catalog.resourceIdByIndex[site.resourceIndex] ?? "food"), group: "work" });
  }
  return cues;
}

function indexBySlot<T extends { slot: number }>(items: readonly T[]): Map<number, T> {
  const map = new Map<number, T>();
  for (const item of items) map.set(item.slot, item);
  return map;
}
