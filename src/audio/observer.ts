import {confirmedStatusReceipt} from "../render/signatures/confirmedStatusReceipt";
/** Read only fog-filtered snapshots. A disappearing unit is not necessarily a death. */

import { buildingProfile, buildingSurface, confirmedProfile, unitArt, type ContactProfile, type Surface } from "../render/combatArt";
import type { EraProfile } from "../sim/data/presentation";
import type { ImpactEvent } from "../sim/world/fieldEvents";
import { SCALE } from "../sim/math/fixed";
import { ORDER_ATTACK, ORDER_ATTACK_MOVE, ORDER_HOLD, ORDER_PATROL } from "../sim/pathing/session";
import { OrderKind, SiteKind } from "../sim/world/session";
import { NavalOrder } from "../sim/world/navalOrders";
import { ANIM_BIT_ATTACKING, ANIM_BIT_CAST, ANIM_BIT_DELAY, ANIM_BIT_HUNT, ANIM_BIT_MOVING, isHerdSite } from "../sim/world/siteDisplay";
import { canGiveSupport } from "../render/visibleSnapshot";
import { marchRig, marchPhase, MARCH_KIND } from "../render/marchRig";
import { hasEraUnit, lookFor, type Model } from "../render/eraUnits/wardrobe";
import { audibleRadius, type Listener } from "./soundscape";
import type { VillageFoley } from "./village";
import type { PlayerCommand } from "../sim/types";
import type { RenderSnapshot, SlingRelease, SnapshotBuilding, SnapshotEntity, SnapshotResource } from "../render/types";
import { gatherSfxForResource, pick, voiceClassForUnit, type SfxId, type VoiceAction, type VoiceClass, type VoiceKind } from "./catalog";

export type CueGroup = "step" | "work" | "build" | "impact" | "hit" | "fall" | "deposit" | "heal" | "trained" | "complete" | "wildlife" | "tree" | "cart" | "charge" | "windup" | "care" | "cast" | "status";

export interface Point { x: number; y: number }
export interface AudioCue {
  era?: EraProfile;
  /** Visible native unit identity; never inferred from an unobserved event. */
  unitId?: string;
  sourceUnitId?: string | undefined;
  /** Exact single visible native source, signed recipient preserved separately.
   * Used solely to match an already-admitted display contact; never an aim. */
  /** Selected genuinely attested visible source; unlike display timing,
   * this remains known for one chosen source in an aggregated receiver cue. */
  soundSourceSlot?: number | undefined;
  soundSourceOwner?: number | undefined;
  soundRecipientType?: number | undefined;
  displaySourceSlot?: number | undefined;
  displaySourceOwner?: number | undefined;
  displayRecipientOwner?: number | undefined;
  /** Visible native worker/building identity for the quiet activity bed.
   * Separate from the effort/voice slot so an opening gesture does not
   * become a heavy-load vocal event. */
  activitySlot?:number;
  /** True only when the current fog-filtered native packet explicitly
   * confirms this actor loss. Old/source-less disappearances do not
   * activate the new individually authored death sound. */
  confirmedLoss?:boolean;
  /** One actual owner-only native fictional status application, not HP. */
  confirmedStatus?:boolean;
  model?: Model | undefined;
  field?: ImpactEvent["kind"];
  workAge?: number;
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
  surface?: Surface;
  /** A direct source only when visible at both ends of a confirmed native contact. */
  contact?: ContactProfile | undefined;
  damageFraction?: number;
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

/** The unmeshed costume table distinguishes, for example, a balloon
 * from a fighter. A survivor keeps the equipment it was trained with. */
function modelFor(id: string): Model | undefined {
  return hasEraUnit(id) ? lookFor(id).model : undefined;
}

function speaker(id: string, era: EraProfile, model: Model | undefined): VoiceClass | undefined {
  if (id.startsWith("hero_")) return "hero";
  if (era.machine) {
    // Manned pre-digital crews answer orders. Drones, autonomous ships
    // and late machinery acknowledge through the equipment link instead.
    if (era.age >= 13) return;
    return model === "balloon" || model === "prop" || model === "jet" || model === "rotor" ? "scout" : "ram";
  }
  if (model === "oracle" || model === "healer") return "shaman";
  if (model === "scout" || model === "marksman" || model === "assassin" || model === "shooter") return "scout";
  if (era.strike === "blade" || model === "heavy" || model === "launcher") return "clubman";
  return "slinger";
}

/** One speaker for the largest cohort. Don't combine unrelated later units
 * into a single bloc that can drown out a larger group of workers. */
export function cueFromSelection(typeIds: readonly string[], slots: readonly number[] = [], catalog?: ObserverCatalog): AudioCue | undefined {
  const groups = new Map<string, { count: number; slot: number }>();
  for (let i = 0; i < typeIds.length; i++) {
    const id = typeIds[i] ?? "";
    const found = groups.get(id);
    if (found) found.count++;
    else groups.set(id, { count: 1, slot: slots[i] ?? 0 });
  }
  let best = "", size = 0, slot = 0;
  for (const [id, group] of groups) {
    if (group.count <= size) continue;
    best = id;
    size = group.count;
    slot = group.slot;
  }
  if (!size) return;
  const era = catalog?.eraProfiles?.get(best);
  if (!era) return { unitId: best, voiceClass: voiceClassForUnit(best), voiceKind: "select", slot, sfx: "ui_click" };
  const voiceClass = speaker(best, era, modelFor(best));
  return { unitId: best, era, ...(voiceClass ? { voiceClass } : {}), voiceKind: "select", slot, sfx: "ui_click" };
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
      // Building slots and entity slots can overlap. A silo launch must
      // never speak for a unit with the same numeric slot.
      const source = command.type === "land" ? command.transport :
        command.type === "ability" && command.action !== "launch" ? command.source : undefined;
      const type = source === undefined ? undefined : unitTypeBySlot.get(source);
      const cue = source !== undefined && type ? cueFromSelection([type], [source], catalog) : undefined;
      cues.push(cue ? { ...cue, sfx: "ui_confirm", voiceKind: "command", action: command.type === "ability" ? "attack" : "move" }
        : { sfx: "ui_confirm" });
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

// Cache immutable gait data by catalogue index. Large armies often use
// just a few types. Never cache live entities or a player's current age.
interface Gait {
  era: EraProfile;
  model: Model | undefined;
  stride: number;
  plants: boolean;
}
const gaits = new WeakMap<ObserverCatalog, readonly (Gait | undefined)[]>();
function gaitsFor(catalog: ObserverCatalog) {
  if (!catalog.eraProfiles) return;
  let table = gaits.get(catalog);
  if (!table) {
    table = catalog.unitIdByTypeIndex.map(id => {
      const era = catalog.eraProfiles?.get(id);
      if (!era) return;
      const rig = marchRig(id);
      const plants = rig.kind <= MARCH_KIND.walker;
      return { era, model: modelFor(id), plants, stride: plants ? rig.cycle / 2 : .775 };
    });
    gaits.set(catalog, table);
  }
  return table;
}

function stepped(old: SnapshotEntity, unit: SnapshotEntity, type: string, strides: Map<number, number>,
  gait: Gait | undefined, span: number): boolean {
  if (gait && span > 4) {
    strides.delete(unit.slot);
    return false;
  }
  if (gait && unit.animBits !== undefined && !(unit.animBits & ANIM_BIT_MOVING)) return false;
  const dx = (old.posX - unit.posX) / SCALE;
  const dy = (old.posY - unit.posY) / SCALE;
  const distance = Math.sqrt(dx * dx + dy * dy);
  if (distance < .002) return false;
  if (distance > 1.5 * (gait ? span : 1)) {
    if (!gait) strides.delete(unit.slot);
    return false;
  }
  const stride = gait?.stride ?? (type === "trail_scout" || type === "hero_a1" ? 1.05 : .775);
  let previous = strides.get(unit.slot);
  if (gait && previous === undefined) {
    // Match the visible foot plant. Start a motor or wake as soon as the
    // chassis moves appreciably. Preserve phase on stops and camera pans.
    previous = gait.plants ? (marchPhase(unit.slot) * 2 * stride) % stride : stride - .12;
  }
  const progress = (previous ?? 0) + distance;
  if (progress < stride) {
    strides.set(unit.slot, progress);
    return false;
  }
  strides.set(unit.slot, progress % stride);
  return true;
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

// A volley can contain many sources on a single target, but the aggregate
// HP change gives us only one material response. Prefer the larger contact.
// A sling has its own delayed lifecycle. Never pair it by proximity.
const weight: Record<ContactProfile,number> = {
  utility:0, support:0, rifle:1, powder:1, arrow:1, blade:1, pierce:1, blunt:1,
  energy:2, aa:2, air:2, naval:2, burst:2, rocket:3, shell:3, ram:3, stone:3,
};
function indexContacts(pairs: Int32Array, units: readonly (SnapshotEntity | undefined)[],
  buildings: ReadonlyMap<number,SnapshotBuilding>, catalog: ObserverCatalog, current: ReadonlyMap<number,SnapshotEntity>) {
  const targets = new Map<number,ContactProfile>();
  const sourceUnitIds = new Map<number,string>();
  const sourceSlots = new Map<number,number>();
  const sourceOwners = new Map<number,number>();
  const counts = new Map<number,number>();
  let towers: Set<number> | undefined;
  for (let i=0; i+1<pairs.length; i+=2) {
    const source = pairs[i]!, target = pairs[i+1]!;
    if (source === target) continue;
    counts.set(target,(counts.get(target)??0)+1);
    let profile: ContactProfile;
    let sourceId: string | undefined;
    if (source < 0) {
      const b = buildings.get(~source);
      if (!b || b.buildProgress < SCALE) continue;
      profile = buildingProfile(catalog.buildingIdByTypeIndex?.[b.typeIndex] ?? "");
      if (weight[profile]) (towers ??= new Set()).add(b.slot);
    } else {
      const actor = units[source];
      if (!actor) continue;
      const present = current.get(source);
      sourceId = present && present.owner === actor.owner && present.typeIndex === actor.typeIndex
        ? catalog.unitIdByTypeIndex[actor.typeIndex] : undefined;
      profile = confirmedProfile(catalog.unitIdByTypeIndex[actor.typeIndex] ?? "");
    }
    const previous = targets.get(target);
    // Utility presentation roles (worker/scout) sometimes have an actual
    // native direct attack pair. Keep that confirmed source at a low rank;
    // utility visuals and unconfirmed work/role events remain non-attacks.
    const rank=weight[profile]||(sourceId&&profile==="utility"?.5:0);
    const priorRank=previous?(weight[previous]||(previous==="utility"&&sourceUnitIds.has(target)?.5:0)):0;
    if (rank > priorRank) {
      targets.set(target,profile);
      if(sourceId){sourceUnitIds.set(target,sourceId);sourceSlots.set(target,source);sourceOwners.set(target,units[source]!.owner);}
      else {sourceUnitIds.delete(target);sourceSlots.delete(target);sourceOwners.delete(target);}
    }
  }
  return {targets,towers,sourceUnitIds,sourceSlots,sourceOwners,counts};
}

// Primal structures have no training-age entry. A later owner can still
// upgrade their architecture to masonry, concrete or plated equipment.
const legacySite: EraProfile = {age:1, machine:false, travel:"building", strike:"none", range:0};

export function cuesFromSnapshots(
  prev: RenderSnapshot | undefined, curr: RenderSnapshot, catalog: ObserverCatalog,
  localPlayer: number, strides = new Map<number, number>(), foley?: VillageFoley, arrivals?: ReadonlySet<number>,
  listener?: Listener,
): AudioCue[] {
  if (!prev || curr.tick <= prev.tick) return [];
  const cues: AudioCue[] = [];
  // Snapshot slots are uint16. A temporary direct index avoids building
  // and erasing a Map entry for every unit on every tick. Visit deaths
  // in the original order, including for sparse, fog-filtered snapshots.
  const before = new Array<SnapshotEntity | undefined>(prev.entities.length);
  for (const unit of prev.entities) before[unit.slot] = unit;
  const structures = indexBySlot(prev.buildings);
  const contacts = curr.contacts?.length && curr.tick===prev.tick+1 ?
    indexContacts(curr.contacts, before, structures, catalog, indexBySlot(curr.entities)) : undefined;
  const equipment = gaitsFor(catalog);
  const reachSq = listener ? audibleRadius(listener) ** 2 : Infinity;
  for(const hit of curr.impacts??[]){
    if(hit.tick<=prev.tick || hit.tick>curr.tick)continue;
    const strike=hit.kind==="warhead" || hit.kind==="seismic"?"shell":
      hit.kind==="ashfall" || hit.kind==="tremor"?"siege":hit.kind==="gravity"?"beam":"pulse";
    cues.push({at:{x:hit.x,y:hit.y},field:hit.kind,group:"impact",combat:hit.kind==="warhead",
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
  let assisted: SnapshotEntity | undefined;
  let converted: SnapshotEntity | undefined;
  // Read only the player's visible buildings, as with the workwear layer.
  const workAge = catalog.eraProfiles ? curr.buildings.find(b => b.owner === localPlayer && b.ownerAge)?.ownerAge ?? 1 : 1;
  let legacyGather = false;
  // Target positions must come from this same visible frame. A cooldown
  // alone can play a release, but cannot tell us where the stone went.
  const releases = curr.slingReleases?.length
    ? new Map(curr.slingReleases.filter(r => r.tick > prev.tick && r.tick <= curr.tick).map(r => [r.from, r]))
    : undefined;
  const targets = releases ? indexBySlot(curr.entities) : undefined;
  const walls = releases ? indexBySlot(curr.buildings) : undefined;

  for (const unit of curr.entities) {
    const old = before[unit.slot];
    if (old) before[unit.slot] = undefined;
    if (!old || old.owner !== unit.owner || old.typeIndex !== unit.typeIndex) {
      strides.delete(unit.slot);
      if (old && local(unit) && old.owner !== unit.owner && old.typeIndex === unit.typeIndex &&
          old.hp === unit.hp && old.hpMax === unit.hpMax &&
          (old.posX - unit.posX) ** 2 + (old.posY - unit.posY) ** 2 <= (.45 * SCALE) ** 2) converted = unit;
      if (local(unit) && !old && (!arrivals || arrivals.has(unit.slot))) cues.push({ group: "trained", at: position(unit) });
      continue;
    }
    const type = typeName(unit);
    const gait = equipment?.[unit.typeIndex];
    const era = gait?.era;
    if (unit.hp < old.hp && unit.hpMax > 0 && unit.hpMax === old.hpMax) {
      if (local(unit)) {
        alarm = true;
        if(type==="civilian")village="help";
      }
      const surface = unitArt(type).surface;
      const timber = era?.machine && era.age < 9 && surface !== "armor";
      const material = type === "spiked_ram_cart" || timber ? "timber" : type === "clubman" || type === "hero_a1" ? "hide" : "body";
      const contact = contacts?.targets.get(unit.slot);
      if (era?.machine && !timber) cues.push({at:position(unit),slot:unit.slot,group:"hit",unitId:type,sourceUnitId:contacts?.sourceUnitIds.get(unit.slot),soundSourceSlot:contacts?.sourceSlots.get(unit.slot),soundSourceOwner:contacts?.sourceOwners.get(unit.slot),soundRecipientType:unit.typeIndex,displaySourceSlot:contacts?.counts.get(unit.slot)===1?contacts.sourceSlots.get(unit.slot):undefined,displaySourceOwner:contacts?.counts.get(unit.slot)===1?contacts.sourceOwners.get(unit.slot):undefined,displayRecipientOwner:unit.owner,combat:local(unit),era,
        surface,contact,damageFraction:(old.hp-unit.hp)/Math.max(1,unit.hpMax)});
      else cues.push({ at: position(unit), slot: unit.slot, group: "hit", unitId:type,sourceUnitId:contacts?.sourceUnitIds.get(unit.slot),soundSourceSlot:contacts?.sourceSlots.get(unit.slot),soundSourceOwner:contacts?.sourceOwners.get(unit.slot),soundRecipientType:unit.typeIndex,displaySourceSlot:contacts?.counts.get(unit.slot)===1?contacts.sourceSlots.get(unit.slot):undefined,displaySourceOwner:contacts?.counts.get(unit.slot)===1?contacts.sourceOwners.get(unit.slot):undefined,displayRecipientOwner:unit.owner, material, surface, contact, combat: local(unit),
        sfx: material === "timber" ? "hammer_3" : "spear_impact", voiceClass: voiceClassForUnit(type) });
    } else if (unit.hp > old.hp && old.hpMax === unit.hpMax) {
      if (local(unit)) healed = unit;
      else if (catalog.eraProfiles && canGiveSupport(curr, localPlayer, unit.owner)) assisted = unit;
    }
    const flight = type === "rock_slinger" ? releases?.get(unit.slot) : undefined;
    const cooldown = unit.cooldownTicks ?? 0;
    const prior = old.cooldownTicks ?? 0;
    const ordered = unit.orderType === ORDER_ATTACK || unit.orderType === ORDER_ATTACK_MOVE || unit.orderType === ORDER_PATROL;
    const stride = stepped(old, unit, type, strides, gait, curr.tick - prev.tick);
    if (gait && era) {
      const bits = unit.animBits ?? 0;
      const moving = !!(bits & ANIM_BIT_MOVING) || old.posX !== unit.posX || old.posY !== unit.posY;
      if (era.strike === "arc") {
        // The source is audible only if visible. The field event alone
        // owns the impact at the destination, which may be out of view.
        if (bits & ANIM_BIT_CAST) cues.push({ at: position(unit), slot: unit.slot, unitId:type, group: "cast", era });
      } else if (era.strike !== "none" && era.strike !== "heal") {
        if (curr.tick - prev.tick <= 4 && cooldown > prior && !(bits & ANIM_BIT_DELAY) && (unit.animBits === undefined || bits & ANIM_BIT_ATTACKING)) {
          cues.push({ at: position(unit), slot: unit.slot, unitId:type, group: "impact", era, model: gait.model,
            owner: unit.owner, civ: curr.playerCivIndex[unit.owner] ?? 0, combat: local(unit) });
        } else if (era.strike === "blade" && (ordered || unit.orderType === ORDER_HOLD) && !moving && cooldown > 0 && cooldown <= 3 && prior > 3) {
          // A preparatory swish, never a speculative strike or hit.
          cues.push({ at: position(unit), unitId:type, group: "windup", voiceClass: voiceClassForUnit(type) });
        }
      }
      // Movement alone has no strategic or alert semantics. Reject it
      // before allocating a point and cue, after updating the gait.
      if (stride && (!listener || (unit.posX / SCALE - listener.x) ** 2 +
          (unit.posY / SCALE - listener.y) ** 2 < reachSq)) {
        const model = gait.model;
        if (model === "cart" || model === "engine" || model === "carriage") {
          cues.push({ at: position(unit), unitId:type, group: "cart", sfx: pick(["cart_1", "cart_2", "cart_3"]) });
        } else if ((era.travel === "foot" && !era.machine) || (model === "leader" && era.age < 13)) {
          cues.push({ at: position(unit), unitId:type, group: "step", workAge: era.age });
        } else cues.push({ at: position(unit), unitId:type, group: "step", era, model });
      }
      if (local(unit) && era.travel === "wake") {
        const load = unit.carryAmount ?? 0, before = old.carryAmount ?? 0;
        if (!moving && load > before && (unit.orderType === NavalOrder.Fishing ||
            old.orderType === NavalOrder.Fishing && unit.orderType === NavalOrder.FishDropoff)) {
          cues.push({ at: position(unit), unitId:type, activitySlot:unit.slot,owner:unit.owner, group: "work", resource: "fish", workAge: era.age });
        } else if (old.orderType === NavalOrder.FishDropoff && before > 0 && unit.carryAmount === 0 &&
            unit.orderType === NavalOrder.Fishing) {
          cues.push({ at: position(unit), unitId:type, activitySlot:unit.slot,owner:unit.owner, group: "deposit", resource: "fish", workAge: era.age });
        }
      }
      continue;
    }
    if (flight || (cooldown > prior && !((unit.animBits ?? 0) & ANIM_BIT_DELAY))) {
      const cue: AudioCue = {
        at: position(unit), slot: unit.slot, unitId:type, group: "impact", sfx: attackEffect(type),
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
      cues.push({ at: position(unit), unitId:type, group: "windup", voiceClass: voiceClassForUnit(type) });
    } else if (stride && unit.orderType === ORDER_ATTACK && !cooldown &&
        (type === "clubman" || type === "hero_a1" || type === "trail_scout" || type === "spiked_ram_cart")) {
      cues.push({ at: position(unit), unitId:type, group: "charge", slot: unit.slot, voiceClass: voiceClassForUnit(type),
        owner: unit.owner, civ: curr.playerCivIndex[unit.owner] ?? 0 });
    }
    if (stride) {
      if (type === "spiked_ram_cart") {
        cues.push({ at: position(unit), unitId:type, group: "cart", sfx: pick(["cart_1", "cart_2", "cart_3"]) });
      } else {
        const sfx = pick<SfxId>(["step_1", "step_2", "step_3", "step_4", "step_5", "step_6"]);
        const resource = type === "civilian" && unit.carryAmount ? catalog.resourceIdByIndex[unit.carryResource ?? -1] : undefined;
        cues.push({ at: position(unit), unitId:type, activitySlot:unit.slot,owner:unit.owner, group: "step", sfx, scout: type === "trail_scout", workAge: type === "civilian" ? workAge : 1, ...(resource ? { resource } : {}) });
      }
    }
    if (!local(unit) || type !== "civilian") continue;
    // Carried amounts also work for deposits that don't deplete, and the final cut on a tree.
    if (unit.carryAmount === undefined) legacyGather = true;
    const first = foley?.firstStroke(old, unit, curr, catalog);
    const gained = (unit.carryAmount ?? 0) > (old.carryAmount ?? 0);
    if (first || gained) {
      const resource = catalog.resourceIdByIndex[unit.carryResource ?? -1];
      const hunting = ((unit.animBits ?? 0) & ANIM_BIT_HUNT) !== 0;
      if (resource) cues.push({ sfx: hunting ? "spear_impact" : gatherSfxForResource(resource), at: position(unit),
        unitId:type, activitySlot:unit.slot,owner:unit.owner, group: "work", workAge, resource, hunting, huntOpening: hunting && !!first, ...(gained && workAge > 1 ? {slot: unit.slot} : {}) });
    } else if (old.orderType === OrderKind.Dropoff && (old.carryAmount ?? 0) > 0 && unit.carryAmount === 0) {
      const resource = catalog.resourceIdByIndex[old.carryResource ?? -1];
      cues.push({ sfx: "deposit", unitId:type, activitySlot:unit.slot,owner:unit.owner, group: "deposit", workAge, at: position(unit), slot: unit.slot, ...(resource ? { resource } : {}) });
    }
  }
  // Actual owner-only status applications use the same verified native
  // visibility/identity predicate as renderer art. No HP change or later
  // aggregate status tick can manufacture this receipt.
  if(curr.statusPairs?.length&&curr.tick===prev.tick+1){
    const oldUnits=indexBySlot(prev.entities),currentUnits=indexBySlot(curr.entities),observed=new Set<string>();
    for(let i=0;i+1<curr.statusPairs.length;i+=2){
      const from=curr.statusPairs[i]!,to=curr.statusPairs[i+1]!;
      if(from<0||to<0)continue;
      const source=currentUnits.get(from),recipient=currentUnits.get(to);
      if(!confirmedStatusReceipt(oldUnits.get(from),source,oldUnits.get(to),recipient,prev.tick,curr.tick,localPlayer)||!source||!recipient)continue;
      const id=typeName(source);
      if(id!=="merc_apothecary_hitman"&&id!=="merc_venom_hitman")continue;
      const key=`${from}/${to}`;if(observed.has(key))continue;observed.add(key);
      cues.push({group:"status",confirmedStatus:true,unitId:id,sourceUnitId:id,slot:to,soundSourceSlot:from,soundSourceOwner:source.owner,
        displayRecipientOwner:recipient.owner,soundRecipientType:recipient.typeIndex,at:position(recipient)});
    }
  }
  // New native packets may carry explicit successful treatment pairs.
  // Never infer an exact provider from a fresh packet with no treatment.
  // Older recordings intentionally retain the legacy nearby-provider path.
  const treatment=(curr as RenderSnapshot & {treatmentPairs?:Int32Array}).treatmentPairs;
  if(treatment!==undefined&&(treatment.length||healed||assisted)){
    const treated=new Set<number>(),played=new Set<number>();
    if(treatment.length&&curr.tick===prev.tick+1){
      const oldUnits=indexBySlot(prev.entities),currentUnits=indexBySlot(curr.entities);
      for(let i=0;i+1<treatment.length;i+=2){
        const sourceSlot=treatment[i]!,targetSlot=treatment[i+1]!;
        if(sourceSlot<0||targetSlot<0||sourceSlot===targetSlot)continue;
        const source=currentUnits.get(sourceSlot),target=currentUnits.get(targetSlot);
        const priorSource=oldUnits.get(sourceSlot),priorTarget=oldUnits.get(targetSlot);
        if(!source||!target||!priorSource||!priorTarget||source.owner!==priorSource.owner||
          source.typeIndex!==priorSource.typeIndex||target.owner!==priorTarget.owner||target.typeIndex!==priorTarget.typeIndex||
          (!local(source)&&!local(target))||!canGiveSupport(curr,source.owner,target.owner))continue;
        const id=typeName(source),era=catalog.eraProfiles?.get(id);
        if(id!=="hearth_shaman"&&era?.strike!=="heal")continue;
        treated.add(targetSlot);
        if(played.has(sourceSlot))continue;
        played.add(sourceSlot);
        if(id==="hearth_shaman")cues.push({unitId:id,group:"heal",at:position(source),slot:sourceSlot,voiceClass:"shaman",voiceKind:"command",action:"heal"});
        else if(era)cues.push({unitId:id,group:"care",at:position(source),slot:sourceSlot,era});
      }
    }
    // A real HP gain without an explicit unit pair (clinic, regeneration
    // or an older snapshot gap) may sound quietly at the visible receiver,
    // but must not claim any specific caregiver or an extra treatment.
    for(const target of [healed,assisted])if(target&&!treated.has(target.slot)){
      const patient=catalog.eraProfiles?.get(typeName(target));
      cues.push({at:position(target),group:"care",era:{...(patient??legacySite),strike:"heal"}});
    }
  }else if(treatment===undefined){
    if (healed) {
    const target = healed;
    const priests = curr.entities.filter(u => local(u) && u !== target && typeName(u) === "hearth_shaman" &&
      Math.hypot(u.posX - target.posX, u.posY - target.posY) <= (catalog.healingRanges?.[curr.playerCivIndex[localPlayer]??-1]??6) * SCALE);
    const priest=priests.length===1?priests[0]:undefined;
    if (priest) cues.push({ unitId:"hearth_shaman",group: "heal", at: position(priest), slot: priest.slot, voiceClass: "shaman", voiceKind: "command", action: "heal" });
    else if (catalog.eraProfiles) careCue(target, false);
    } else if (assisted) careCue(assisted, false);
  }
  if (converted && catalog.eraProfiles) careCue(converted, true, treatment===undefined);

  // Require a visible recovery or conversion involving the player. Like the
  // renderer, use proximity to associate an eligible visible caregiver.
  // Limit to one scan per kind even for mass area healing.
  function careCue(target: SnapshotEntity, conversion: boolean, exactIdentity=true): void {
    const patient = catalog.eraProfiles?.get(typeName(target));
    const machine = patient?.machine || typeName(target) === "spiked_ram_cart";
    let caregiver: {source:SnapshotEntity;id:string;era:EraProfile}|undefined;
    let ambiguous=false;
    for (const source of curr.entities) {
      if (source === target || (!local(source) && !local(target))) continue;
      if (conversion ? !local(source) : !canGiveSupport(curr, source.owner, target.owner)) continue;
      const id = typeName(source), era = catalog.eraProfiles?.get(id);
      if (era?.strike !== "heal") continue;
      if (conversion) {
        if (!["temple_oracle", "field_chaplain", "psi_splicer", "singularity_harmonizer"].includes(id)) continue;
      } else {
        if (id === "field_chaplain" || patient?.travel === "wake" || patient?.travel === "fly") continue;
        if (machine && !["nano_medic", "bio_restorer", "psi_splicer", "singularity_harmonizer"].includes(id)) continue;
      }
      if ((source.posX - target.posX) ** 2 + (source.posY - target.posY) ** 2 > (era.range * SCALE) ** 2) continue;
      if(caregiver){ambiguous=true;break;}
      caregiver={source,id,era};
    }
    if(caregiver){
      if(ambiguous||!exactIdentity)cues.push({at:position(target),group:"care",era:caregiver.era});
      else cues.push({at:position(caregiver.source),slot:caregiver.source.slot,unitId:caregiver.id,group:"care",era:caregiver.era});
      return;
    }
    if (conversion) return;
    const clinic = catalog.eraProfiles?.get("field_clinic");
    if (!clinic?.range) return;
    for (const b of curr.buildings) {
      if (b.buildProgress < SCALE || catalog.buildingIdByTypeIndex?.[b.typeIndex] !== "field_clinic" ||
          (b.owner !== localPlayer && !local(target)) || !canGiveSupport(curr, b.owner, target.owner)) continue;
      const at = center(b);
      if ((target.posX / SCALE - at.x) ** 2 + (target.posY / SCALE - at.y) ** 2 > clinic.range ** 2) continue;
      cues.push({ at, structure: true, group: "care", era: clinic, workAge: b.ownerAge || workAge });
      return;
    }
  }
  for (const old of prev.entities) {
    if (!before[old.slot]) continue;
    strides.delete(old.slot);
    if (curr.confirmedDeaths && !curr.confirmedDeaths.has(old.slot)) continue;
    if (old.orderType === OrderKind.Populate) continue; // Populating a structure removes the civilian from the active table.
    if (local(old)) alarm = true;
    const era=catalog.eraProfiles?.get(typeName(old));
    const surface=unitArt(typeName(old)).surface;
    if (era?.machine && (era.age >= 9 || surface==="armor")) cues.push({era,surface,at:position(old),slot:old.slot,group:"fall",unitId:typeName(old),...(curr.confirmedDeaths?.has(old.slot)?{confirmedLoss:true}:{}),sourceUnitId:contacts?.sourceUnitIds.get(old.slot),combat:local(old)});
    else cues.push({ surface, sfx: era?.machine || typeName(old) === "spiked_ram_cart" ? "timber_break" : pick(["death_1", "death_2"]), group: "fall",unitId:typeName(old),...(curr.confirmedDeaths?.has(old.slot)?{confirmedLoss:true}:{}),sourceUnitId:contacts?.sourceUnitIds.get(old.slot), at: position(old), slot: old.slot, voiceClass: voiceClassForUnit(typeName(old)), combat: local(old) });
  }

  function structureSound(b: SnapshotBuilding, group: "hit" | "fall", damageFraction: number): void {
    const id = catalog.buildingIdByTypeIndex?.[b.typeIndex] ?? "";
    const surface = buildingSurface(id, b.ownerAge);
    const era = catalog.eraProfiles?.get(id);
    const cue: AudioCue = { at: center(b), group, surface, damageFraction, slot: b.slot, structure: true,
      combat: b.owner===localPlayer, sourceUnitId:contacts?.sourceUnitIds.get(~b.slot),soundSourceSlot:contacts?.sourceSlots.get(~b.slot),soundSourceOwner:contacts?.sourceOwners.get(~b.slot),soundRecipientType:b.typeIndex,displaySourceSlot:contacts?.counts.get(~b.slot)===1?contacts.sourceSlots.get(~b.slot):undefined,displaySourceOwner:contacts?.counts.get(~b.slot)===1?contacts.sourceOwners.get(~b.slot):undefined,displayRecipientOwner:b.owner,contact: contacts?.targets.get(~b.slot) };
    if (catalog.eraProfiles && surface!=="wood" && surface!=="earth") cue.era = era ?? legacySite;
    else {
      cue.material = "timber";
      cue.sfx = group==="hit" ? "hammer_2" : "timber_break";
    }
    cues.push(cue);
  }

  for (const b of curr.buildings) {
    const old = structures.get(b.slot);
    structures.delete(b.slot);
    if (!old || old.owner !== b.owner || old.typeIndex !== b.typeIndex ||
        b.tileX!==old.tileX || b.tileY!==old.tileY) continue;
    const friendly = b.owner === localPlayer;
    const completed = b.buildProgress >= SCALE && old.buildProgress >= SCALE;
    if (completed && contacts?.towers?.has(b.slot)) {
      const id = catalog.buildingIdByTypeIndex?.[b.typeIndex] ?? "";
      const era = catalog.eraProfiles?.get(id);
      // A tower has no unit cooldown. Its confirmed contact is the only
      // authority for its own report, once even if several targets fell.
      if (era) cues.push({ at:center(b), era, structure:true, group:"impact", contact:buildingProfile(id) });
    }
    if (b.hp < old.hp && b.hpMax > 0 && b.hpMax === old.hpMax) {
      if (friendly) {
        alarm = true;
        if (completed && b.hpMax > 0 && b.hp * 2 < b.hpMax && old.hp * 2 >= old.hpMax &&
            buildingSurface(catalog.buildingIdByTypeIndex?.[b.typeIndex] ?? "", b.ownerAge) === "wood") village = "fire";
      }
      if (completed) structureSound(b,"hit",(old.hp-b.hp)/Math.max(1,b.hpMax));
    }
    if (!friendly) continue;
    if (old.buildProgress < SCALE && b.buildProgress >= SCALE) {
      cues.push({ sfx: "building_complete", at:center(b), group:"complete" });
    } else if (b.buildProgress > old.buildProgress || (completed && b.hp > old.hp && b.hpMax > 0 && b.hpMax === old.hpMax)) {
      cues.push({ sfx: pick(["hammer_1", "hammer_2", "hammer_3", "hammer_4"]), at:center(b), group:"build",activitySlot:b.slot,owner:b.owner,structure:true,
        workAge:b.ownerAge || workAge, buildProgress:b.buildProgress / SCALE });
    }
  }
  for (const b of structures.values()) {
    const friendly = b.owner===localPlayer;
    if (b.buildProgress < SCALE || !(curr.destroyedBuildings?.has(b.slot) ?? friendly)) continue;
    if (friendly) alarm = true;
    structureSound(b,"fall",1);
  }
  if (alarm) cues.push({ alert: true, sfx: "under_attack_horn", ...(village?{village}:{}) });

  // Only react to sites present in BOTH views. Losing visibility must not
  // sound like felling a tree or spooking a deer in the fog.
  // Native resource rows are emitted by ascending slot and fog filtering
  // preserves that order. Merge the two visible streams without a per-tick
  // Map; old or hand-authored duplicate/unsorted rows keep last-wins lookup.
  const orderedSites=resourceSlotsAscending(prev.resources)&&resourceSlotsAscending(curr.resources);
  const previousSites=orderedSites?undefined:indexBySlot(prev.resources);
  let previousSiteCursor=0;
  for (const site of curr.resources) {
    let old:SnapshotResource|undefined;
    if(previousSites)old=previousSites.get(site.slot);
    else{
      while(previousSiteCursor<prev.resources.length&&prev.resources[previousSiteCursor]!.slot<site.slot)previousSiteCursor++;
      const candidate=prev.resources[previousSiteCursor];
      if(candidate?.slot===site.slot)old=candidate;
    }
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

function resourceSlotsAscending(rows:readonly SnapshotResource[]):boolean {
  let previous=-Infinity;
  for(const row of rows){if(!(row.slot>previous))return false;previous=row.slot;}
  return true;
}

function indexBySlot<T extends { slot: number }>(items: readonly T[]): Map<number, T> {
  const map = new Map<number, T>();
  for (const item of items) map.set(item.slot, item);
  return map;
}
