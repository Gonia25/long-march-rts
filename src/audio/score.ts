import type { Region } from "./elders";
import { identity, pick, type AmbienceId } from "./catalog";
import { EFFECTS, LANDSCAPE, SIGNALS } from "./recordings";
import type { HearthMix, Playing } from "./mix";
import { BattleState, landscape, place, type Listener } from "./soundscape";
import type { RenderSnapshot } from "../render/types";
import type { ObserverCatalog } from "./observer";

const calm = ["river", "journey", "woods"] as const;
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
  private ending: Outcome | undefined;
  private stingPlayed = false;
  private readonly beds = new Map<AmbienceId, Playing>();
  private bleatAt = 4;
  private landscapeAt = -Infinity;
  private lastSignalAt = -Infinity;

  setRegion(region: Region): void {
    if(this.track || this.ended)return;
    this.theme = region==="timber" || region==="tide" ? "river" :
      region==="plains" || region==="sky" ? "journey" : "woods";
  }

  get ended(): boolean {
    return this.ending !== undefined;
  }

  finish(won: boolean | "draw", mix: HearthMix | undefined): void {
    if (this.ending) return;
    this.ending = won==="draw" ? "draw" : won ? "victory" : "defeat";
    mix?.clear();
    this.track = undefined;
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

  sync(mix: HearthMix, time: number, civ: number): void {
    if (this.ended) return this.playEnding(mix);
    if (this.lastSignalAt === -Infinity) this.signal(mix, civ, time, .45);
    const combat = this.battle.inCombat(time);
    const theme = combat ? "war" : this.theme;
    const target = combat ? this.battle.volume(time) * 1.28 : 1.05;
    if (this.track && theme === this.nowPlaying) {
      if (Math.abs(target - this.trackVolume) > .035) {
        this.trackVolume = target;
        mix.set(this.track, target, .37);
      }
      return;
    }
    const start = (id: Theme): Playing | undefined => mix.start(id, "music", {
      gain: target,
      ...(id === "war"
        ? { loop: [6, 32] as const, offset: this.battle.offset(time), fade: .085 }
        : { fade: .78 }),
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
    if (this.track) mix.stop(this.track, combat ? .30 : .72);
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
    this.landscapeAt = mix.ctx.currentTime + .19;
    const scene = landscape(camera, snapshot, catalog);
    const fighting = this.battle.inCombat(time);
    for (const id of ["wind", "stream", "birds", "fire"] as const) {
      const current = this.beds.get(id);
      const { gain, pan } = scene[id];
      const volume = gain * (fighting ? .46 : 1);
      if (current) mix.set(current, volume, .29, pan);
      else {
        const [offset, duration] = LANDSCAPE[id];
        const bed = mix.start("landscape", "landscape", {
          offset, loop: [offset, duration], gain: volume, pan, fade: .58,
        });
        if (bed) this.beds.set(id, bed);
      }
    }
    if (scene.flock && !fighting && time >= this.bleatAt) {
      const { gain, pan } = place(camera, scene.flock);
      mix.start("effects", "landscape", {
        slice: pick([EFFECTS.bleat_1, EFFECTS.bleat_2, EFFECTS.bleat_3, EFFECTS.bleat_4]),
        gain: .46 * gain, pan, rate: .94 + Math.random() * .12,
      });
      this.bleatAt = time + 19 + Math.random() * 22;
    }
  }
}
