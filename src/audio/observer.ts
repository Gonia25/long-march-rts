import type { EraProfile } from "../sim/data/presentation";
/** Read only fog-filtered snapshots. A disappearing unit is not necessarily a death. */

import { SCALE } from "../sim/math/fixed";
import { ORDER_ATTACK, ORDER_ATTACK_MOVE } from "../sim/pathing/session";
import { OrderKind, SiteKind } from "../sim/world/session";
import { ANIM_BIT_HUNT, isHerdSite } from "../sim/world/siteDisplay";
import type { VillageFoley } from "./village";
import type { PlayerCommand } from "../sim/types";
import type { RenderSnapshot, SlingRelease, SnapshotBuilding, SnapshotEntity, SnapshotResource } from "../render/types";
import { gatherSfxForResource, pick, voiceClassForUnit, type SfxId, type VoiceAction, type VoiceClass, type VoiceKind } from "./catalog";

export type CueGroup = "step" | "work" | "build" | "impact" | "hit" | "fall" | "deposit" | "heal" | "trained" | "complete" | "wildlife" | "tree" | "cart" | "charge" | "windup";

export interface Point { x: number; y: number }
export interface AudioCue {
  era?:EraProfile;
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
  resource?: string;
  hunting?: boolean;
  huntOpening?: boolean;
  scout?: boolean;
  buildProgress?: number;
  flightTo?: Point;
  flight?: SlingRelease;
  civ?: number;
  owner?: number;
  material?: "timber" | "hide" | "body";
  structure?: boolean;
  group?: CueGroup;
}

export interface ObserverCatalog {
  eraProfiles?: ReadonlyMap<string,EraProfile>;
  unitIdByTypeIndex: readonly string[];
  resourceIdByIndex: readonly string[];
  buildingIdByTypeIndex?: readonly string[];
  buildings?: readonly { footprintW: number; footprintH: number }[];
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
export function cueFromSelection(typeIds: readonly string[], slots: readonly number[] = [], catalog?: ObserverCatalog): AudioCue | undefined {
  if (!typeIds.length) return undefined;
  let later=0;
  const byType = new Map<VoiceClass, { count: number; slot: number }>();
  for (let i = 0; i < typeIds.length; i++) {
    if (catalog?.eraProfiles?.has(typeIds[i]??"")) { later++; continue; }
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
  if(later>=bestCount)return {sfx:"ui_click"};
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
    const cue = cueFromSelection(ids.map(id => unitTypeBySlot.get(id)!), ids,catalog);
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
        cue.action = "hold";
        break;
      case "stance":
        // A stance changes behaviour in place. Avoid ordering an aggressive unit to hold.
        if (command.stance === "aggressive" || command.stance === "defensive") cue.voiceKind = "select";
        else cue.action = "hold";
        break;
      default:
        cue.action = "move";
    }
    cues.push(cue);
  }
  return cues;
}

function attackEffect(type: string): SfxId {
  if (type === "trail_scout" || type.includes("spear")) return "spear_impact";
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

/** Remember local slots across visibility omissions (garrisoning, embarking).
 * Returning existing units are not new production. Seed from the opening
 * snapshot and retire only confirmed deaths, never a hidden model. */
export class LocalArrivals {
  private known = new Set<number>();
  private initialized = false;

  observe(snapshot: RenderSnapshot, localPlayer: number): ReadonlySet<number> {
    for (const slot of snapshot.confirmedDeaths ?? []) this.known.delete(slot);
    const arrivals = new Set<number>();
    for (const unit of snapshot.entities) {
      if (unit.owner !== localPlayer) {
        // A visible conversion removes the slot from our roster.
        this.known.delete(unit.slot);
        continue;
      }
      if (this.initialized && !this.known.has(unit.slot)) arrivals.add(unit.slot);
      this.known.add(unit.slot);
    }
    this.initialized = true;
    return arrivals;
  }
}

export function cuesFromSnapshots(
  prev: RenderSnapshot | undefined, curr: RenderSnapshot, catalog: ObserverCatalog,
  localPlayer: number, strides = new Map<number, number>(), foley?: VillageFoley, arrivals?: ReadonlySet<number>,
): AudioCue[] {
  if (!prev || curr.tick <= prev.tick) return [];
  const cues: AudioCue[] = [];
  const before = indexBySlot(prev.entities);
  for(const hit of curr.impacts??[]){
    if(hit.tick<=prev.tick || hit.tick>curr.tick)continue;
    const strike=hit.kind==="warhead" || hit.kind==="seismic"?"shell":
      hit.kind==="ashfall" || hit.kind==="tremor"?"siege":hit.kind==="gravity"?"beam":"pulse";
    cues.push({at:{x:hit.x,y:hit.y},group:"impact",combat:hit.kind==="warhead",
      era:{age:0,range:hit.radius,travel:"building",machine:false,strike}});
  }
  const local = (unit: SnapshotEntity) => unit.owner === localPlayer;
  const typeName = (unit: SnapshotEntity) => catalog.unitIdByTypeIndex[unit.typeIndex] ?? "";
  const center = (b: SnapshotBuilding): Point => {
    const size = catalog.buildings?.[b.typeIndex];
    const fallback = catalog.buildingIdByTypeIndex?.[b.typeIndex] === "home_base" ? 4 : 2;
    return { x: b.tileX + (size?.footprintW ?? fallback) / 2, y: b.tileY + (size?.footprintH ?? fallback) / 2 };
  };
  let alarm = false;
  let village: "fire"|"help"|undefined;
  let healed: SnapshotEntity | undefined;
  let legacyGather = false;
  // Target positions must come from this same visible frame. A cooldown
  // alone can play a release, but cannot tell us where the stone went.
  const releases = curr.slingReleases?.length
    ? new Map(curr.slingReleases.filter(r => r.tick > prev.tick && r.tick <= curr.tick).map(r => [r.from, r]))
    : undefined;
  const targets = releases ? indexBySlot(curr.entities) : undefined;
  const walls = releases ? indexBySlot(curr.buildings) : undefined;

  for (const unit of curr.entities) {
    const old = before.get(unit.slot);
    before.delete(unit.slot);
    if (!old || old.owner !== unit.owner || old.typeIndex !== unit.typeIndex) {
      strides.delete(unit.slot);
      if (local(unit) && !old && (!arrivals || arrivals.has(unit.slot))) cues.push({ group: "trained", at: position(unit) });
      continue;
    }
    const type = typeName(unit);
    const era=catalog.eraProfiles?.get(type);
    if (unit.hp < old.hp && unit.hpMax === old.hpMax) {
      if (local(unit)) {
        alarm = true;
        if(type==="civilian")village="help";
      }
      const material = type === "spiked_ram_cart" ? "timber" : type === "clubman" || type === "hero_a1" ? "hide" : "body";
      if(era?.machine)cues.push({at:position(unit),slot:unit.slot,group:"hit",combat:local(unit),era});
      else cues.push({ at: position(unit), slot: unit.slot, group: "hit", material, combat: local(unit),
        sfx: material === "timber" ? "hammer_3" : "spear_impact", voiceClass: voiceClassForUnit(type) });
    } else if (unit.hp > old.hp && old.hpMax === unit.hpMax && local(unit)) {
      healed = unit;
    }
    const flight = type === "rock_slinger" ? releases?.get(unit.slot) : undefined;
    const cooldown = unit.cooldownTicks ?? 0;
    const prior = old.cooldownTicks ?? 0;
    const ordered = unit.orderType === ORDER_ATTACK || unit.orderType === ORDER_ATTACK_MOVE;
    const stride = stepped(old, unit, type, strides);
    if(era){
      if(cooldown>prior && era.strike!=="none" && era.strike!=="heal"){
        cues.push({at:position(unit),slot:unit.slot,group:"impact",era,owner:unit.owner,combat:local(unit)});
      }
      if(stride){
        if(era.travel==="foot" && !era.machine)cues.push({at:position(unit),group:"step",sfx:"step_1"});
        else cues.push({at:position(unit),group:"step",era});
      }
      continue;
    }
    if (flight || cooldown > prior) {
      const cue: AudioCue = {
        at: position(unit), slot: unit.slot, group: "impact", sfx: attackEffect(type),
        voiceClass: voiceClassForUnit(type), combat: local(unit), owner: unit.owner, civ: curr.playerCivIndex[unit.owner] ?? 0,
      };
      if (flight && flight.due > curr.tick) {
        const target = flight.building ? walls?.get(flight.target) : targets?.get(flight.target);
        if (target && target.owner !== unit.owner) {
          cue.flight = flight;
          cue.flightTo = "tileX" in target ? center(target) : position(target);
        }
      }
      cues.push(cue);
    } else if (ordered && cooldown > 0 && cooldown <= 3 && prior > 3 && old.posX === unit.posX && old.posY === unit.posY) {
      // Only a gesture as the attack animation winds up. A change of orders
      // or a fleeing target can still cancel the blow before contact.
      cues.push({ at: position(unit), group: "windup", voiceClass: voiceClassForUnit(type) });
    } else if (stride && unit.orderType === ORDER_ATTACK && !cooldown &&
        (type === "clubman" || type === "hero_a1" || type === "trail_scout" || type === "spiked_ram_cart")) {
      cues.push({ at: position(unit), group: "charge", slot: unit.slot, voiceClass: voiceClassForUnit(type),
        owner: unit.owner, civ: curr.playerCivIndex[unit.owner] ?? 0 });
    }
    if (stride) {
      if (type === "spiked_ram_cart") {
        cues.push({ at: position(unit), group: "cart", sfx: pick(["cart_1", "cart_2", "cart_3"]) });
      } else {
        const sfx = pick<SfxId>(["step_1", "step_2", "step_3", "step_4", "step_5", "step_6"]);
        const resource = type === "civilian" && unit.carryAmount ? catalog.resourceIdByIndex[unit.carryResource ?? -1] : undefined;
        cues.push({ at: position(unit), group: "step", sfx, scout: type === "trail_scout", ...(resource ? { resource } : {}) });
      }
    }
    if (!local(unit) || type !== "civilian") continue;
    // Carried amounts also work for deposits that don't deplete, and the final cut on a tree.
    if (unit.carryAmount === undefined) legacyGather = true;
    const first = foley?.firstStroke(old, unit, curr, catalog);
    if (first || (unit.carryAmount ?? 0) > (old.carryAmount ?? 0)) {
      const resource = catalog.resourceIdByIndex[unit.carryResource ?? -1];
      const hunting = ((unit.animBits ?? 0) & ANIM_BIT_HUNT) !== 0;
      if (resource) cues.push({ sfx: hunting ? "spear_impact" : gatherSfxForResource(resource), at: position(unit),
        group: "work", resource, hunting, huntOpening: hunting && !!first });
    } else if (old.orderType === OrderKind.Dropoff && (old.carryAmount ?? 0) > 0 && unit.carryAmount === 0) {
      const resource = catalog.resourceIdByIndex[old.carryResource ?? -1];
      cues.push({ sfx: "deposit", group: "deposit", at: position(unit), slot: unit.slot, ...(resource ? { resource } : {}) });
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
    const era=catalog.eraProfiles?.get(typeName(old));
    if(era?.machine)cues.push({era,at:position(old),slot:old.slot,group:"fall",combat:local(old)});
    else cues.push({ sfx: typeName(old) === "spiked_ram_cart" ? "timber_break" : pick(["death_1", "death_2"]), group: "fall", at: position(old), slot: old.slot, voiceClass: voiceClassForUnit(typeName(old)), combat: local(old) });
  }

  const structures = indexBySlot(prev.buildings);
  for (const b of curr.buildings) {
    const old = structures.get(b.slot);
    structures.delete(b.slot);
    if (!old || old.owner !== b.owner || old.typeIndex !== b.typeIndex) continue;
    const at = center(b);
    const friendly = b.owner === localPlayer;
    if (b.hp < old.hp && b.hpMax === old.hpMax) {
      if (friendly) {
        alarm = true;
        if (b.buildProgress >= SCALE && b.hpMax > 0 && b.hp * 2 < b.hpMax && old.hp * 2 >= old.hpMax) village = "fire";
      }
      const era=catalog.eraProfiles?.get(catalog.buildingIdByTypeIndex?.[b.typeIndex]??"");
      if(era?.machine)cues.push({era,at,slot:b.slot,structure:true,group:"hit",combat:friendly});
      else cues.push({ at, group: "hit", slot: b.slot, structure: true, material: "timber", sfx: "hammer_2", combat: friendly });
    }
    if (!friendly) continue;
    if (old.buildProgress < SCALE && b.buildProgress >= SCALE) {
      cues.push({ sfx: "building_complete", at, group: "complete" });
    } else if (b.buildProgress > old.buildProgress || (b.buildProgress >= SCALE && b.hp > old.hp)) {
      cues.push({ sfx: pick(["hammer_1", "hammer_2", "hammer_3", "hammer_4"]), at, group: "build", buildProgress: b.buildProgress / SCALE });
    }
  }
  for (const b of structures.values()) {
    const friendly = b.owner === localPlayer;
    if (b.buildProgress < SCALE || (!friendly && !curr.destroyedBuildings?.has(b.slot))) continue;
    if (friendly) alarm = true;
    const era=catalog.eraProfiles?.get(catalog.buildingIdByTypeIndex?.[b.typeIndex]??"");
    if(era?.machine)cues.push({era,at:center(b),slot:b.slot,structure:true,group:"fall",combat:friendly});
    else cues.push({ at: center(b), group: "fall", slot: b.slot, structure: true, sfx: "timber_break", combat: friendly });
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
        cues.push({ at, group: "wildlife", sfx: "deer_flight", flightTo: { x: site.tileX + .5, y: site.tileY + .5 } });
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
    const resource = catalog.resourceIdByIndex[site.resourceIndex] ?? "food";
    const hunting = isHerdSite(site.siteKind);
    cues.push({ at, sfx: hunting ? "spear_impact" : gatherSfxForResource(resource), group: "work", resource, hunting });
  }
  return cues;
}

function indexBySlot<T extends { slot: number }>(items: readonly T[]): Map<number, T> {
  const map = new Map<number, T>();
  for (const item of items) map.set(item.slot, item);
  return map;
}
