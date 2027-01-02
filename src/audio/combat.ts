import { SIM_TICK_HZ } from "../sim/world/clock";
import { identity, pick, type SfxId } from "./catalog";
import { CONTACT } from "./contact";
import { EFFECTS, VOICES } from "./recordings";
import type { HearthMix } from "./mix";
import type { AudioCue } from "./observer";
import { place, type Listener, type Placement } from "./soundscape";
import { playFoley } from "./foley";

/** Independent limits: a volley should never steal the sound of a ram strike.
 * All limits are on the audio clock, even during accelerated replay. */
const GAP = {
  ram: .42, cart: .68, club: .105, spear: .16, sling: .135, windup: .32,
  effort: .37, wall: .19, wound: .17, fall: .34, collapse: .75, charge: 5.2,
};
type Lane = keyof typeof GAP;
type Contact = keyof typeof CONTACT;
const variations = {
  siege: ["siege_1", "siege_2"], hide: ["hide_1", "hide_2"], roll: ["roll_1", "roll_2"],
  swing: ["swing_1", "swing_2"], pass: ["pass_1", "pass_2"], cry: ["cry_1", "cry_2"],
  group: ["group_1", "group_2"], effort: ["effort_1", "effort_2", "effort_3"], hurt: ["hurt_1", "hurt_2", "hurt_3"],
} as const satisfies Record<string, readonly Contact[]>;
type Variation = keyof typeof variations;
interface Source extends Placement { cue: AudioCue; lane: Lane }

function laneFor(cue: AudioCue): Lane | undefined {
  if (cue.era) {
    // Share the existing crowd and voice clocks. Only human attackers
    // exert themselves and the equipment mix owns the actual weapon.
    if (cue.group === "impact" && !cue.era.machine &&
        (cue.era.strike === "blade" || cue.era.strike === "bow")) return "effort";
    return;
  }
  switch (cue.group) {
    case "cart": case "charge": case "windup": return cue.group;
    case "impact":
      if (cue.voiceClass === "ram") return "ram";
      if (cue.sfx?.startsWith("sling_snap")) return "sling";
      return cue.sfx === "spear_impact" ? "spear" : "club";
    case "hit": return cue.material === "timber" ? "wall" : "wound";
    case "fall": return cue.sfx === "timber_break" ? "collapse" : "fall";
  }
}

/** Short resonant modes of a struck log, baked once. The longer low modes
 * carry weight, the higher ones keep the attack audible on small speakers. */
function logBody(ctx: AudioContext): AudioBuffer {
  const hz = 24000;
  const buffer = ctx.createBuffer(1, hz * .65, hz);
  const channel = buffer.getChannelData(0);
  for (const [frequency, amplitude, decay] of [
    [62, .46, 9], [114, .31, 15], [203, .20, 23], [367, .17, 34], [690, .11, 51],
  ] as const) {
    for (let i = 0; i < channel.length; i++) {
      const t = i / hz;
      const phase = frequency * (t + .005 * (1 - Math.exp(-t * 54)));
      channel[i] = channel[i]! + Math.min(1, 420 * t) * amplitude * Math.sin(2 * Math.PI * phase) * Math.exp(-t * decay);
    }
  }
  return buffer;
}

const varying = () => .925 + Math.random() * .15;
const keyOf = (slot: number, building = false) => building ? -1 - slot : slot;

export class CombatFoley {
  private readonly next = new Map<Lane, number>();
  private readonly last = new Map<Lane, SfxId>();
  private readonly incoming = new Map<number, Set<number>>();
  private readonly previous = new Map<Variation, Contact>();
  private resonance?: AudioBuffer;
  private cryAt = -Infinity;
  private replyAt = -Infinity;
  private crowdAt = -Infinity;
  private busyUntil = -Infinity;

  private variant(name: Variation): Contact {
    const pool: readonly Contact[] = variations[name];
    const id = pick(pool.filter(take => take !== this.previous.get(name)));
    this.previous.set(name, id);
    return id;
  }

  play(mix: HearthMix, cues: readonly AudioCue[], camera: Listener | undefined, tick: number,
    sfx: boolean, voice: boolean, owned:(cue:AudioCue)=>boolean=()=>false): string | undefined {
    if (!cues.length && !this.incoming.size) return;
    const now = mix.ctx.currentTime;
    const front = new Map<Lane, Source>();
    let flank: Source | undefined;
    const warriors = new Map<number, number>();
    for (const cue of cues) {
      const lane = laneFor(cue);
      if (!lane || !cue.at) continue;
      if (lane === "effort" && (!voice || now < this.busyUntil || (now < this.cryAt && now < this.crowdAt))) continue;
      if (cue.flight) {
        const { target, building, due } = cue.flight;
        let shots = this.incoming.get(due);
        if (!shots) this.incoming.set(due, shots = new Set());
        shots.add(keyOf(target, building));
      }
      const pos = camera ? place(camera, cue.at) : { gain: 1, pan: 0 };
      if (pos.gain < .04) continue;
      if ((lane === "charge" || cue.group === "impact") && cue.owner !== undefined &&
          cue.voiceClass !== "civilian" && pos.gain >= .13) {
        warriors.set(cue.owner, (warriors.get(cue.owner) ?? 0) + 1);
      }
      if ((this.next.get(lane) ?? -Infinity) > now) continue;
      const prior = front.get(lane);
      const source = { cue, lane, ...pos };
      if (!prior || source.gain > prior.gain) front.set(lane, source);
      if (prior && (lane === "club" || lane === "sling" || lane === "spear")) {
        const other = source.gain > prior.gain ? prior : source;
        if (!flank || other.gain > flank.gain) flank = other;
      }
    }

    let heard: string | undefined;
    for (const src of front.values()) {
      const { cue, lane, gain, pan } = src;
      this.next.set(lane, now + GAP[lane]);
      // Resolve only against a fresh loss in the visible frame. A miss or
      // fogged target never produces an impact from the flight record alone.
      const key = cue.slot === undefined ? undefined : keyOf(cue.slot, cue.structure);
      const stone = key !== undefined && [tick, tick - 1, tick - 2].some(t => this.incoming.get(t)?.has(key));
      if (sfx && !owned(cue) && lane !== "charge" && lane !== "effort") {
        const id = this.strike(mix, src, camera, stone || cue.contact === "stone");
        if (id) heard = id;
      }
      if (!voice || gain < .13) continue;
      const attack = lane === "charge" || cue.group === "impact";
      const crowd = (warriors.get(cue.owner ?? -1) ?? 0) >= 3 && now >= this.crowdAt;
      if (attack && now >= this.busyUntil && (now >= this.cryAt || crowd) && cue.voiceClass !== "civilian") {
        const solo = lane !== "effort" && (lane === "charge" || lane === "ram" || now > this.cryAt + 2);
        const id = this.variant(crowd ? "group" : solo ? "cry" : "effort");
        const rate = identity(cue.civ ?? 0).rate * varying() * (cue.voiceClass === "hero" ? .88 : 1);
        const params = { gain: gain * (crowd ? .85 : .98), pan, rate, proximity: gain, delay: crowd ? .10 : .025 };
        if (!mix.start("contact", "call", { ...params, slice: CONTACT[id] }) && lane !== "effort") {
          mix.start("voices", "call", { ...params, slice: lane === "sling" ? VOICES.slinger_9 : VOICES.clubman_8 });
        }
        if (crowd) this.crowdAt = now + 7;
        this.busyUntil = now + CONTACT[id][1] / rate;
        this.cryAt = now + (crowd ? 3.3 : solo ? 2.4 : 1.45) + Math.random() * 1.1;
        this.replyAt = Math.max(this.replyAt, this.busyUntil + .12);
      } else if ((lane === "fall" || lane === "wound") && now >= this.replyAt && !(lane==="fall"&&cue.confirmedLoss&&owned(cue))) {
        const id = this.variant("hurt");
        mix.start("contact", "call", {
          slice: CONTACT[id], gain: gain * (lane === "fall" ? .77 : .49), pan,
          rate: varying() * (cue.voiceClass === "hero" ? .86 : 1), delay: .062, proximity: gain,
        });
        this.replyAt = now + 2.10 + Math.random() * 1.95;
      }
    }
    // A single, slightly late second player gives the group depth without an
    // unbounded chorus or a stack of identical transients on the same frame.
    if (sfx && flank?.cue.sfx && !owned(flank.cue) && flank.gain > .12) {
      const sample = this.take(flank.lane, flank.cue.sfx);
      mix.start("effects", "sfx", { slice: EFFECTS[sample], gain: .39 * flank.gain,
        pan: flank.pan, proximity: flank.gain, rate: .82 + Math.random() * .15, delay: .033 + Math.random() * .049 });
    }
    for (const due of this.incoming.keys()) if (tick >= due) this.incoming.delete(due);
    return heard;
  }

  private take(lane: Lane, id: SfxId): SfxId {
    // Variation is decided after distance culling, never for a hidden actor.
    if (this.last.get(lane) === id) {
      const choices: readonly SfxId[] = lane === "club" ? ["club_thud_1", "club_thud_2", "club_thud_3", "club_thud_4"] :
        lane === "ram" ? ["ram_1", "ram_2", "ram_3"] : lane === "sling" ? ["sling_snap_1", "sling_snap_2", "sling_snap_3"] :
        lane === "cart" ? ["cart_1", "cart_2", "cart_3"] : lane === "fall" ? ["death_1", "death_2"] : [];
      if (choices.length) id = pick(choices.filter(x => x !== id));
    }
    this.last.set(lane, id);
    return id;
  }

  private strike(mix: HearthMix, src: Source, camera: Listener | undefined, stone: boolean): string | undefined {
    const { lane, cue, gain, pan } = src;
    const rate = varying();
    const spatial = { pan, proximity: gain };
    const effect = (id: SfxId, level: number, speed = rate, delay = 0) =>
      mix.start("effects", "sfx", { slice: EFFECTS[id], gain: level * gain, rate: speed, ...spatial, delay });
    const close = (id: Contact, level: number, speed = rate, delay = 0) =>
      mix.start("contact", "sfx", { slice: CONTACT[id], gain: level * gain, rate: speed, ...spatial, delay });
    const body = (level: number, speed: number) => mix.playBuffer(this.resonance ??= logBody(mix.ctx), "sfx",
      { gain: level * gain, rate: rate * speed, ...spatial });
    if (lane === "windup") {
      if (cue.voiceClass === "ram") effect("cart_2", .33, .85 * rate);
      else close(this.variant("swing"), .26, rate * (cue.voiceClass === "scout" ? 1.22 : .91));
      return;
    }
    if (!cue.sfx) return;
    // Fields and fabric have no beams to splinter. These keep the same
    // wall/collapse clocks, including in an opening-age-only game.
    if ((lane === "wall" || lane === "collapse") && (cue.surface === "earth" || cue.surface === "air")) {
      const collapse = lane === "collapse";
      const field = cue.surface === "earth";
      const id = this.take(lane, collapse ? "berry_rustle_3" : "berry_rustle_1");
      effect(id, collapse ? .65 : .41, rate * (collapse ? .82 : 1.45));
      if (field) effect("step_3", collapse ? .5 : .31, rate * .76, .019);
      else if (collapse) effect("berry_rustle_2", .46, rate * .67, .17);
      return id;
    }
    const sample = this.take(lane, cue.sfx);
    switch (lane) {
      case "cart":
        effect(sample, .38, rate * .88);
        close(this.variant("roll"), .47, rate, .019);
        break;
      case "ram":
        body(.66, .90);
        close(this.variant("siege"), .81, rate * .94);
        effect(sample, .73, rate * .79);
        if (gain > .21) effect("split_wood", .42, varying(), .12 + Math.random() * .12);
        break;
      case "sling": {
        if (!effect(sample, sample === "sling_snap_3" ? .53 : .65, rate * 1.13)) {
          playFoley(mix.ctx, mix.buses.sfx, "slingSnap");
        }
        if (!cue.flightTo || !cue.flight) break;
        const duration = (cue.flight.due - cue.flight.tick) / SIM_TICK_HZ;
        const pass = this.variant("pass");
        const whoosh = close(pass, .54, Math.min(2, CONTACT[pass][1] / duration), .012);
        if (whoosh?.pan && camera) {
          const end = place(camera, cue.flightTo);
          whoosh.pan.pan.setValueAtTime(pan, mix.ctx.currentTime);
          whoosh.pan.pan.linearRampToValueAtTime(end.pan, mix.ctx.currentTime + duration);
        }
        break;
      }
      case "spear":
        close(this.variant("swing"), .39, 1.42 * rate);
        effect(sample, .58, 1.07 * rate);
        effect("hammer_4", .24, 1.28 * rate, .047);
        break;
      case "club":
        if (!effect(sample, .77, rate * (cue.voiceClass === "hero" ? .82 : 1))) {
          playFoley(mix.ctx, mix.buses.sfx, "clubThud");
        }
        if (gain > .23) body(cue.voiceClass === "hero" ? .37 : .22, 1.68);
        break;
      case "wall": {
        const light = cue.contact === "arrow" || cue.contact === "rifle" || cue.contact === "powder";
        effect(pick(["hammer_2", "hammer_3", "hammer_4"]), light ? .36 : .43, (light ? 1.18 : .73) * rate);
        if (stone) effect("stone_pick_2", .41, 1.05 * rate, .017);
        else if (gain > .26 && cue.surface === "woodHull") effect("water_scoop", .33, rate * 1.35, .065);
        else if (gain > .26 && !light) effect("axe_chop_2", .30, rate * .78, .09);
        break;
      }
      case "wound": {
        const shield = cue.material === "hide" || cue.surface === "guard";
        if (!close(this.variant("hide"), shield ? .40 : .30, rate * (shield ? 1 : .79))) effect(sample, .34);
        if (stone) effect(pick(["stone_pick_2", "stone_pick_4"]), .31, rate * 1.18, .018);
        else if (cue.surface === "guard" && cue.contact && gain > .25) effect("hammer_4", .24, rate * 1.21, .018);
        else if (shield && gain > .25 && Math.random() < .63) effect(pick(["hammer_3", "hammer_4"]), .23, rate * .86, .025);
        break;
      }
      case "collapse":
        effect("timber_break", .72, rate * .85);
        body(.38, .77);
        if (cue.surface === "woodHull") effect("water_scoop_2", .58, rate * .74, .204);
        else effect("falling_tree", .53, rate * .87, .27);
        break;
      case "fall":
        effect(sample, .56, .87 * rate, .12);
        if (gain > .23) effect("step_3", .43, .72 * rate, .24);
        break;
    }
    return sample;
  }
}
