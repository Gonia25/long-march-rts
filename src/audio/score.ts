import type { Region } from "./elders";
import { identity, type AmbienceId } from "./catalog";
import { VillageTakes } from "./village";
import { EFFECTS, LANDSCAPE, SIGNALS } from "./recordings";
import type { HearthMix, Playing } from "./mix";
import { BattleState, landscape, place, type Listener } from "./soundscape";
import type { RenderSnapshot } from "../render/types";
import type { ObserverCatalog } from "./observer";

const calm = ["river", "journey", "woods"] as const;
// Phrases within LANDSCAPE.birds. The middle flock peaks ~12 dB above the others.
const birdsong = [[0, 4.35, 1.18], [4.35, 5.10, .58], [9.45, 6.89, 1.03]] as const;
type Calm = (typeof calm)[number];
type Theme = Calm | "war";
type Outcome = keyof typeof SIGNALS | "draw";

/** State can advance before media finishes decoding or a mobile user taps.
 * sync() reconciles each late bank independently without restarting other layers. */
export class HearthScore {
  readonly battle = new BattleState();
  private theme: Calm = "river";
  private track: Playing | undefined;
  private nowPlaying: Theme | undefined;
  private trackVolume = 0;
  private answer: Playing | undefined;
  private answerGain = 0;
  private answerAt = 0;
  private nextAnswer: "journey" | "river" = "journey";
  private crossfadeAt = Infinity;
  private cutoff = 0;
  private age=1;
  private ageKnown=false;
  private ageLiftAt=-Infinity;
  private ageToneDirty=false;
  private ending: Outcome | undefined;
  private stingPlayed = false;
  private readonly beds = new Map<AmbienceId, Playing>();
  private readonly takes = new VillageTakes();
  private birdAt = 0;
  private birdEnd = 0;
  private birdPhrase = -1;
  private bleatAt = 4;
  private reply: { at: number; slot: number } | undefined;
  private hearthAt = 7;
  private landscapeAt = -Infinity;
  private lastSignalAt = -Infinity;

  setRegion(region: Region): void {
    if(this.track || this.ended)return;
    this.theme = region==="timber" || region==="tide" ? "river" :
      region==="plains" || region==="sky" ? "journey" : "woods";
  }

  /** A real local advancement only changes the color of the original
   * score. Loading a later-age save is not an age-up fanfare, and no
   * new note, song, tempo or restarted theme is introduced. */
  observeAge(age:number|undefined,time:number):void {
    if(age===undefined||!Number.isInteger(age)||age<1||age>18)return;
    if(!this.ageKnown){this.age=age;this.ageKnown=true;return;}
    if(age>this.age){this.age=age;this.ageLiftAt=time;this.ageToneDirty=true;}
  }

  private scoreColor(time:number,combat:boolean,pressure:number):number {
    const age=this.age;
    const peaceful=age<=3?12600:age<=8?14300:age<=12?12100:age<=15?14700:15400;
    const lift=Math.max(0,1-(time-this.ageLiftAt)/3.8)*520;
    if(!combat)return Math.min(15700,peaceful+lift);
    // Keep the original dark opening / sustained intensity shape. Only
    // a modest age-specific timbral tint colors that same track.
    const tint=age<=3?.94:age<=8?1.00:age<=12?.90:age<=15?1.04:1.07;
    return Math.min(15600,(1750+12300*pressure)*tint+lift*.28);
  }

  get ended(): boolean {
    return this.ending !== undefined;
  }

  finish(won: boolean | "draw", mix: HearthMix | undefined): void {
    if (this.ending) return;
    this.ending = won==="draw" ? "draw" : won ? "victory" : "defeat";
    mix?.clear();
    this.track = this.answer = undefined;
    this.beds.clear();
    if (mix) this.playEnding(mix);
  }

  playEnding(mix: HearthMix): void {
    if (!this.ending || this.ending==="draw" || this.stingPlayed) return;
    this.stingPlayed = !!mix.start("signals", "signal", { slice: SIGNALS[this.ending], gain: 1.2, delay: .12 });
  }

  signal(mix: HearthMix, civ: number, time: number, gain = .36): void {
    if (time - this.lastSignalAt < 5 || this.ended) return;
    const id = identity(civ).signal;
    const quiet = id === "civ_11" || id === "civ_3" ? .70 : 1;
    const source = mix.start("effects", "sfx", { slice: EFFECTS[id], gain: gain * quiet });
    if (source) this.lastSignalAt = time;
  }

  /** The original D/A drum bed and two of the village melodies share a
   * tonal centre. Bring back a familiar phrase an octave lower, leaving the
   * lowest band clear for the drum. No new download or duplicate drum loop. */
  private orchestration(mix: HearthMix, time: number): void {
    const pressure = this.battle.pressure(time);
    const gain = .92 * pressure;
    const now = mix.ctx.currentTime;
    if (this.answer) {
      if (pressure <= .01) {
        mix.stop(this.answer, .58);
        this.answer = undefined;
      } else if (Math.abs(gain - this.answerGain) > .05) {
        mix.set(this.answer, gain, .56);
        this.answerGain = gain;
      }
    } else if (pressure >= .52 && now >= this.answerAt) {
      const phrase = this.nextAnswer;
      const next = mix.start(phrase, "music", {
        slice: phrase === "journey" ? [23.80, 12.30] : [25.45, 10.15],
        highpass: 96, rate: .5, gain, fade: .54,
        onEnd: () => { if (this.answer === next) this.answer = undefined; },
      });
      if (next) {
        this.answer = next;
        this.answerGain = gain;
        this.answerAt = now + (phrase === "journey" ? 29 : 26);
        this.nextAnswer = phrase === "journey" ? "river" : "journey";
      }
    }
  }

  sync(mix: HearthMix, time: number, civ: number): void {
    if (this.ended) return this.playEnding(mix);
    if (this.lastSignalAt === -Infinity) this.signal(mix, civ, time, .45);
    const combat = this.battle.inCombat(time);
    if (!combat && this.track && this.nowPlaying === this.theme && mix.ctx.currentTime >= this.crossfadeAt) {
      this.theme = calm[(calm.indexOf(this.theme) + 1) % calm.length]!;
    }
    const theme = combat ? "war" : this.theme;
    const pressure = this.battle.pressure(time);
    const target = combat ? this.battle.volume(time) * 1.27 : .95;
    const cutoff=this.scoreColor(time,combat,pressure);
    if (combat || this.answer) this.orchestration(mix, time);
    if (this.track && theme === this.nowPlaying) {
      if (this.ageToneDirty||Math.abs(cutoff - this.cutoff) > 400) {
        mix.tone(this.track, cutoff, combat?(cutoff > this.cutoff ? .34 : .82):1.20);
        this.cutoff = cutoff;
        this.ageToneDirty=false;
      }
      if (Math.abs(target - this.trackVolume) > .035) {
        this.trackVolume = target;
        mix.set(this.track, target, .37);
      }
      return;
    }
    const start = (id: Theme): Playing | undefined => mix.start(id, "music", {
      gain: target,
      ...(id === "war"
        ? { loop: [6, 32] as const, offset: this.battle.offset(time), cutoff, fade: .09 }
        : { fade: .96, cutoff, offset: id === "journey" ? 1.78 : 0 }),
      onEnd: () => {
        if (this.track !== next) return;
        this.track = undefined;
        if (id !== "war") this.theme = calm[(calm.indexOf(id) + 1) % calm.length]!;
      },
    });
    let next = start(theme);
    let id: Theme = theme;
    if (!next && !this.track && !combat) {
      for (const alternate of calm) {
        if (alternate === theme) continue;
        next = start(alternate);
        if (!next) continue;
        // Don't replace a peaceful track midway through if its alternate arrives late.
        this.theme = id = alternate;
        break;
      }
    }
    if (!next) return;
    if (this.track) mix.stop(this.track, combat ? .55 : 1.30);
    this.cutoff = cutoff;
    this.ageToneDirty=false;
    this.crossfadeAt = id === "war" ? Infinity : mix.ctx.currentTime + (next.source.buffer?.duration ?? Infinity)
      - (id === "journey" ? 4.65 : 2);
    if (!combat) this.answerAt = 0;
    if (combat && this.nowPlaying && this.nowPlaying !== "war") {
      this.theme = calm[(calm.indexOf(this.nowPlaying) + 1) % calm.length]!;
    }
    this.track = next;
    this.nowPlaying = id;
    this.trackVolume = target;
  }

  updateLandscape(
    mix: HearthMix, camera: Listener, snapshot: RenderSnapshot,
    catalog: ObserverCatalog, time: number,
  ): void {
    if (this.ended || mix.ctx.currentTime < this.landscapeAt) return;
    const now = mix.ctx.currentTime;
    this.landscapeAt = now + .19;
    const scene = landscape(camera, snapshot, catalog);
    const fighting = this.battle.inCombat(time);
    for (const id of ["wind", "stream", "fire"] as const) {
      const current = this.beds.get(id);
      const { gain, pan } = scene[id];
      const volume = gain * (fighting && !(id === "fire" && scene.burning) ? .49 : 1);
      if (current) mix.set(current, volume, .29, pan);
      else if (volume > .001) {
        const [offset, duration] = LANDSCAPE[id];
        const bed = mix.start("landscape", "landscape", {
          offset: offset + duration * Math.random(), loop: [offset, duration],
          gain: volume, pan, rate: .94 + Math.random() * .11, fade: .58,
        });
        if (bed) this.beds.set(id, bed);
      }
    }
    // Break the audible 16-second birdsong repeat. Each phrase follows camera
    // movement and fades out before its cut, leaving space for wind and water.
    const current = this.beds.get("birds");
    if (current && now < this.birdEnd) {
      const away = fighting || now > this.birdEnd - .53;
      const level = scene.birds.gain * birdsong[this.birdPhrase]![2];
      mix.set(current, away ? 0 : level, away ? .06 : .26, scene.birds.pan);
    } else if (!fighting && now >= this.birdAt) {
      const next = this.birdPhrase < 0 ? 0 : (this.birdPhrase + 1 + Math.floor(Math.random() * 2)) % birdsong.length;
      const [begin, seconds, level] = birdsong[next]!;
      const rate = .90 + Math.random() * .21;
      const bird = mix.start("landscape", "landscape", {
        slice: [LANDSCAPE.birds[0] + begin, seconds], rate, gain: scene.birds.gain * level, pan: scene.birds.pan, fade: .12,
      });
      if (bird) {
        this.beds.set("birds", bird);
        this.birdPhrase = next;
        this.birdEnd = now + seconds / rate;
        this.birdAt = this.birdEnd + .65 + Math.random() * 4.6;
      }
    }

    if (fighting) {
      this.reply = undefined;
      return;
    }
    if (scene.flock && time >= this.bleatAt) {
      const { gain, pan } = place(camera, scene.flock, 18);
      mix.start("effects", "landscape", {
        slice: EFFECTS[this.takes.pick("flock")], gain: .43 * gain, pan, rate: .92 + Math.random() * .13, proximity: gain,
      });
      if (scene.reply && Math.random() < .58) this.reply = { slot: scene.reply.slot, at: time + .92 + Math.random() * .91 };
      this.bleatAt = time + 18 + Math.random() * 22;
    } else if (this.reply && time >= this.reply.at) {
      // Recheck the answering animal after the pause. It may now be gone or hidden.
      const other = scene.flock?.slot === this.reply.slot ? scene.flock : scene.reply;
      if (other?.slot === this.reply.slot) {
        const { gain, pan } = place(camera, other, 18);
        mix.start("effects", "landscape", {
          slice: EFFECTS[this.takes.pick("flock")], gain: .31 * gain, pan, rate: 1.09 + Math.random() * .08, proximity: gain,
        });
      }
      this.reply = undefined;
    }
    if (scene.hearth && time >= this.hearthAt) {
      // A low vessel knock followed by pouring water or unpacking a basket.
      const { gain, pan } = scene.hearth;
      const pour = Math.random() > .5;
      mix.start("effects", "landscape", {
        slice: EFFECTS[this.takes.pick("hammer")], gain: .14 * gain, pan, rate: .74, cutoff: 2900,
      });
      mix.start("effects", "landscape", {
        slice: EFFECTS[this.takes.pick(pour ? "water" : "foliage")], gain: .18 * gain, pan,
        rate: .77 + Math.random() * .14, delay: .17 + Math.random() * .2, cutoff: 3900,
      });
      this.hearthAt = time + 10 + Math.random() * 12;
    }
  }
}
