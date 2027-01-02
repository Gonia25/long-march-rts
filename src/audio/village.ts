import { Age1Clip, clipInfo } from "../render/age1/units/clips";
import { WorkSites } from "../render/age1/units/poseBlend";
import type { RenderSnapshot, SnapshotEntity } from "../render/types";
import { SCALE } from "../sim/math/fixed";
import { SIM_TICK_HZ } from "../sim/world/clock";
import { DEER_FOOD, SHEEP_FOOD } from "../sim/world/herds";
import { OrderKind, SiteKind } from "../sim/world/session";
import { ANIM_BIT_HUNT, ANIM_BIT_MOVING, isHerdSite } from "../sim/world/siteDisplay";
import type { SfxId } from "./catalog";
import { CONTACT } from "./contact";
import type { HearthMix } from "./mix";
import type { SonicWindowBudget } from "./unitSonicAudio";
import type { AudioCue, CueGroup, ObserverCatalog } from "./observer";
import { EFFECTS, VOICES } from "./recordings";
import { place, type Listener, type Placement } from "./soundscape";

const TIMING = {
  step:     { gap: .18, gain: .19 },
  work:     { gap: .35, gain: .525 },
  build:    { gap: .36, gain: .49 },
  deposit:  { gap: .65, gain: .44 },
  complete: { gap: 1.4, gain: .41 },
  wildlife: { gap: .85, gain: .44 },
  tree:     { gap: 1.1, gain: .50 },
};

/** Existing original recordings are the natural primary for actual
 * civilian footsteps/cargo/work and fishing jobs. The individual
 * synthesizer remains available when this recording bank is unavailable.
 * No extra emitter duplicates the same native role event. */
export function naturalRoleCue(cue:AudioCue):boolean {
  return (cue.unitId==="civilian"&&(cue.group==="step"||cue.group==="work"||cue.group==="deposit"))||
    (cue.resource==="fish"&&(cue.group==="work"||cue.group==="deposit"));
}
export type VillageGroup = keyof typeof TIMING;
export function isVillageCue(group: CueGroup | undefined): group is VillageGroup {
  return group !== undefined && group in TIMING;
}

const TAKES = {
  foot: ["step_1", "step_3", "step_4", "step_5", "step_6"],
  wood: ["axe_chop_1", "axe_chop_2", "axe_chop_3"],
  stone: ["stone_pick_1", "stone_pick_2", "stone_pick_3", "stone_pick_4"],
  foliage: ["berry_rustle_1", "berry_rustle_2", "berry_rustle_3", "berry_rustle_4"],
  water: ["water_scoop", "water_scoop_2", "water_scoop_3", "water_scoop_4"],
  hammer: ["hammer_1", "hammer_2", "hammer_3", "hammer_4"],
  flock: ["bleat_1", "bleat_2", "bleat_3", "bleat_4"],
} as const satisfies Record<string, readonly SfxId[]>;

type Family = keyof typeof TAKES;

/** Remember the last *audible* take, not the last worker encountered in a snapshot. */
export class VillageTakes {
  private readonly last = new Map<Family, number>();
  pick(family: Family, preferred?: SfxId): SfxId {
    const pool: readonly SfxId[] = TAKES[family];
    const previous = this.last.get(family);
    let next = preferred ? pool.indexOf(preferred) : -1;
    if (next < 0 || next === previous) {
      next = Math.floor(Math.random() * (pool.length - (previous === undefined ? 0 : 1)));
      if (previous !== undefined && next >= previous) ++next;
    }
    this.last.set(family, next);
    return pool[next]!;
  }
}

interface Source extends Placement {
  cue: AudioCue;
  group: VillageGroup;
}

/** All additional parts come from the same world sound bank. Only visible jobs
 * produce sound and a screen full of workers costs the same as a handful. */
export class VillageFoley {
  private readonly takes = new VillageTakes();
  private readonly next = new Map<string, number>();
  private readonly first = new WeakMap<SnapshotEntity, number>();
  private readonly sites = new WorkSites();
  private indexedTick = -1;
  private effortAt = -Infinity;
  private loadAt = -Infinity;
  private lastCut = -1;

  /** The first log takes longer to collect than the first axe stroke. Match
   * PoseBlend's per-worker speed and the model's 9/16 tool contact. Subsequent
   * sounds require actual increases in the load. Movement or changing jobs
   * breaks the chain of stationary snapshots, cancelling the pending sound. */
  firstStroke(old: SnapshotEntity, unit: SnapshotEntity, view: RenderSnapshot, catalog: ObserverCatalog): boolean {
    if (unit.orderType !== OrderKind.Gather || unit.carryAmount !== 0 ||
        unit.animBits === undefined || unit.animBits & ANIM_BIT_MOVING) return false;
    const hunting = (unit.animBits & ANIM_BIT_HUNT) !== 0;
    let due = old.carryResource === unit.carryResource && !(((old.animBits ?? 0) ^ unit.animBits) & ANIM_BIT_HUNT)
      ? this.first.get(old) : undefined;
    if (due === undefined) {
      const material = catalog.resourceIdByIndex[unit.carryResource ?? -1];
      if (!material) return false;
      const clip = hunting ? Age1Clip.Hunt : material === "water" ? Age1Clip.Water :
        material === "food" ? Age1Clip.Gather : material === "wood" ? Age1Clip.Chop : Age1Clip.Mine;
      const cycle = clipInfo(clip).durationSec / (1 + .055 * Math.sin(unit.slot * 2.4));
      due = view.tick + Math.round(cycle * (9 / 16) * SIM_TICK_HZ);
    }
    this.first.set(unit, view.tick < due ? due : Infinity);
    if (view.tick < due) return false;
    if (view.tick !== this.indexedTick) {
      this.indexedTick = view.tick;
      this.sites.begin();
    }
    const x = unit.posX / SCALE, y = unit.posY / SCALE;
    const sites = view.resources;
    const nearby = this.sites.near(sites, x, y);
    const count = nearby?.length ?? sites.length;
    for (let i = 0; i < count; ++i) {
      const site = sites[nearby ? nearby[i]! : i]!;
      if (site.resourceIndex !== unit.carryResource || site.remaining <= 0 || isHerdSite(site.siteKind) !== hunting) continue;
      if (hunting && site.remaining < (site.siteKind === SiteKind.Sheep ? SHEEP_FOOD : DEER_FOOD)) continue;
      if ((site.tileX + .5 - x) ** 2 + (site.tileY + .5 - y) ** 2 <= 2.25 ** 2) return true;
    }
    return false;
  }

  play(mix: HearthMix, cues: readonly AudioCue[], camera: Listener | undefined, fighting: boolean, voiceEnabled = false, owned:(cue:AudioCue)=>boolean=()=>false,budget?:SonicWindowBudget,reserve=0): string | undefined {
    if (!cues.length) return;
    const now = mix.ctx.currentTime;
    const nearest = new Map<string, Source>();
    let secondFoot: Source | undefined;
    for (const cue of cues) {
      if(cue.era||owned(cue))continue;
      const group = cue.group;
      if (!isVillageCue(group)) continue;
      const key = group === "work" ? cue.hunting ? "hunt" : cue.resource ?? "work" : group;
      if (now < (this.next.get(key) ?? -Infinity)) continue;
      const pos = camera && cue.at ? place(camera, cue.at) : { gain: 1, pan: 0 };
      if (group === "complete") pos.gain = Math.max(.62, pos.gain);
      if (pos.gain < .055) continue;
      const current = nearest.get(key);
      if (!current || current.gain < pos.gain) {
        if (group === "step") secondFoot = current;
        nearest.set(key, { cue, group, ...pos });
      } else if (group === "step" && pos.gain > (secondFoot?.gain ?? 0)) {
        secondFoot = { cue, group, ...pos };
      }
    }

    // Simultaneous cuts no longer bury the spring or quarry. Cap tool voices
    // and stagger their attacks, keeping completions and animal cues separate.
    if (!nearest.size) return;
    const rank=(s:Source)=>s.group==="step"?0:s.group==="complete"||s.group==="tree"?2:1;
    const ordered = [...nearest].sort((a,b)=>budget?(rank(b[1])-rank(a[1])||b[1].gain-a[1].gain):b[1].gain-a[1].gain);
    let tools = 0;
    let heard: string | undefined;
    for (const [key, source] of ordered) {
      const { group, cue, gain, pan } = source;
      if(budget&&budget.available(now)<=reserve)break;
      const timing = TIMING[group];
      if (group === "work" && tools >= 2) continue;
      const delay = group === "work" && tools++ > 0 ? .09 : 0;
      const level = timing.gain * gain * (fighting && group !== "complete" ? .55 : 1);
      const pitch = .92 + Math.random() * .16;
      const industrial = (cue.workAge ?? 1) >= 9;
      const powered = (cue.workAge ?? 1) >= 13;
      const play = (id: SfxId, scale = 1, rate = pitch, after = 0) => {
        if(budget&&(budget.available(now)<=reserve||(after>0&&ordered.length>1&&budget.available(now)<=reserve+1)||!budget.take(now)))return;
        const part = mix.start("effects", "sfx", {
          slice: EFFECTS[id], gain: level * scale, pan, rate, delay: delay + after, proximity: gain,
        });
        if (part && !after) heard = id;
        return part;
      };
      const gap = cue.hunting ? .74 : group === "step" && fighting ? .26 : timing.gap;
      this.next.set(key, now + gap * (1 + Math.random() * .33));
      const close = gain > .26 && !fighting;
      switch (group) {
        case "step": {
          const foot = this.takes.pick("foot", cue.sfx);
          play(foot, foot === "step_1" ? .78 : 1, pitch * (cue.scout ? 1.17 : cue.resource ? .89 : industrial ? .91 : 1));
          if (!fighting && secondFoot && secondFoot.gain > .20 && Math.abs(secondFoot.pan - pan) > .09 && (!budget||(budget.available(now)>reserve&&budget.take(now)))) {
            mix.start("effects", "sfx", {
              slice: EFFECTS[this.takes.pick("foot")], gain: level * .64 * secondFoot.gain / gain,
              rate: .94 + Math.random() * .21, delay: .045 + Math.random() * .073,
              pan: secondFoot.pan, proximity: secondFoot.gain,
            });
          } else if (close && cue.resource && now >= this.loadAt) {
            // A pail sloshes or the contents of a heavy basket shift in transit.
            const load = cue.resource === "water" ? this.takes.pick("water") :
              cue.resource === "food" ? this.takes.pick("foliage") : "deposit";
            play(load, .55, pitch * .86, .069);
            this.loadAt = now + 1.4 + Math.random() * 1.3;
          }
          break;
        }
        case "work":
          if (cue.hunting) {
            // A live animal gets one initial strike. Gathering the remaining
            // portions is quieter hide work, not repeated weapon impacts.
            if (cue.huntOpening) play("spear_impact", .74, pitch * .92);
            else {
              this.lastCut = (this.lastCut + 1 + Math.floor(Math.random() * 2)) % 3;
              const cut = this.lastCut === 0 ? "hide_1" : "swing_1";
              if (this.lastCut !== 2 && (!budget||(budget.available(now)>reserve&&budget.take(now))) && mix.start("contact", "sfx", {
                slice: CONTACT[cut], pan, gain: level * .57, proximity: gain, rate: .78 + Math.random() * .34, delay,
              })) heard = cut;
              else play(this.takes.pick("foliage"), .44, pitch * .71);
            }
          } else if (cue.resource === "fish") {
            play(this.takes.pick("water"), .95, pitch * .86);
            if (close) play(industrial ? this.takes.pick("stone") : this.takes.pick("hammer"),
              .47, pitch * (powered ? 1.36 : .82), .137);
          } else if (cue.resource === "wood") {
            const chop = this.takes.pick("wood", cue.sfx);
            play(chop, chop === "axe_chop_2" ? 1 : .83);
            if (close && Math.random() < .32) play(this.takes.pick("foliage"), .24, pitch * .88, .18);
          } else if (cue.resource === "water") {
            play(this.takes.pick("water"), .92);
            if (close && Math.random() < .45) play("hammer_3", .26, pitch * 1.19, .42);
          } else if (cue.resource === "food") {
            play(this.takes.pick("foliage", cue.sfx), .83);
          } else {
            const chip = this.takes.pick("stone", cue.sfx);
            play(chip, chip === "stone_pick_1" ? 1.22 : 1, pitch * (cue.resource === "stone" ? .90 : 1.08));
            if (close) play("deposit", .33, pitch * 1.13, .08 + Math.random() * .10);
          }
          break;
        case "build": {
          const phase = cue.buildProgress ?? 1;
          if (industrial) {
            // Rivets or short powered fasteners over a duller frame.
            play(this.takes.pick("stone"), .92, pitch * (powered ? 1.28 : .95));
            if (close) play(this.takes.pick("hammer"), .68, pitch * (.71 + .21 * phase), powered ? .043 : .115);
            break;
          }
          // Bedding in the foundation, setting frame timbers, then quick finishing taps.
          play(this.takes.pick("hammer", cue.sfx), 1, pitch * (.85 + .21 * phase));
          if (close && Math.random() < .48) {
            const detail = phase < .24 ? this.takes.pick("stone") : phase < .72 ? "step_2" : this.takes.pick("hammer");
            play(detail, .44, pitch * 1.10, phase < .72 ? .025 : .15 + Math.random() * .05);
          }
          break;
        }
        case "deposit": {
          play("deposit", .85, pitch * .88);
          const water = cue.resource === "water" || cue.resource === "fish", food = cue.resource === "food";
          const cargo = water ? this.takes.pick("water") : food ? this.takes.pick("foliage") :
            cue.resource === "wood" ? this.takes.pick("hammer") : this.takes.pick("stone");
          if (cue.resource) play(cargo, .76, pitch * .79, .095);
          break;
        }
        case "tree":
          play("split_wood");
          play("falling_tree", .77, pitch * .91, .32 + Math.random() * .23);
          break;
        case "wildlife": {
          const flight = play("deer_flight");
          if (camera && cue.flightTo && flight?.pan) {
            const end = place(camera, cue.flightTo);
            flight.pan.pan.setValueAtTime(pan, now);
            flight.pan.pan.linearRampToValueAtTime(end.pan, now + 1.15);
          }
          break;
        }
        case "complete":
          play("building_complete", 1, 1);
          break;
      }
      // A real heavy load (not an opening gesture) can draw one breath
      // from the crew. Gathering and unloading share a long cooldown.
      const effort = group === "deposit" || (group === "work" && !cue.hunting && (cue.workAge ?? 1) > 1);
      const heavy = cue.resource && cue.resource !== "fish" && cue.resource !== "water" && cue.resource !== "food";
      if (voiceEnabled && close && effort && heavy && cue.slot !== undefined && now >= this.effortAt) {
        const slice = cue.slot % 2 ? VOICES.forager_6 : VOICES.worker_6;
        mix.start("voices", "call", { slice, gain: (group === "work" ? .22 : .27) * gain, rate: pitch, pan, proximity: gain });
        this.effortAt = now + 13 + Math.random() * 12;
      }
    }
    return heard;
  }
}
