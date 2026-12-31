import type { Region } from "./elders";
import { AGE1_AUDIO_ROOT, BANKS, type BankId } from "./catalog";
import type { MixerLevels } from "./mixerSettings";

export type Slice = readonly [start: number, duration: number];
export type Bus = "music" | "landscape" | "sfx" | "voice" | "ui" | "signal";

export interface Playing {
  source: AudioBufferSourceNode;
  gain: GainNode;
  pan?: StereoPannerNode;
}

interface StartParams {
  slice?: Slice;
  gain: number;
  rate?: number;
  pan?: number;
  loop?: Slice;
  offset?: number;
  delay?: number;
  fade?: number;
  onEnd?: () => void;
}

/** Decode the mono atlases at their native rate. A 48 kHz hardware context
 * would otherwise expand all the voice and landscape samples to twice their size. */
export class RecordingLibrary {
  readonly buffers = new Map<BankId | "elders", AudioBuffer>();
  private requested: Region | undefined;

  /** Only decode the selected tradition. A late response from a previous
   * match must never replace a new speaker. This never delays the match. */
  async loadRegion(region:Region,ctx:AudioContext,onReady:()=>void):Promise<void> {
    if(this.requested===region)return;
    this.requested=region;
    this.buffers.delete("elders");
    try {
      const url=import.meta.env.BASE_URL+"assets/age1/audio/elders/"+region+".mp3";
      const result=await fetch(url);
      if(!result.ok)return;
      const data=await result.arrayBuffer();
      let decoded:AudioBuffer;
      try {
        decoded=await new OfflineAudioContext(1,1,24000).decodeAudioData(data.slice(0));
      } catch {
        decoded=await ctx.decodeAudioData(data);
      }
      if(this.requested!==region)return;
      this.buffers.set("elders",decoded);
      onReady();
    } catch {
      // Core effects, unit voices and music work independently of this layer.
    }
  }

  private loading: Promise<void> | undefined;
  private readonly deferred = new Map<BankId, ArrayBuffer>();
  loaded = false;

  preload(onReady: () => void, fallback: () => AudioContext | undefined): Promise<void> {
    this.loading ??= this.load(onReady, fallback);
    return this.loading;
  }

  /** A gesture can arrive after preloading has already tried to use a
   * hardware decoder. Retain the compressed bytes only for that case. */
  async resumeDecoding(ctx: AudioContext, onReady: () => void): Promise<void> {
    for (const [id, bytes] of this.deferred) {
      this.deferred.delete(id);
      try {
        this.buffers.set(id, await ctx.decodeAudioData(bytes));
        this.loaded = true;
        onReady();
      } catch {
        // Keep all successfully decoded layers and the procedural fallback.
      }
    }
  }

  private async load(onReady: () => void, fallback: () => AudioContext | undefined): Promise<void> {
    const decoders = new Map<number, BaseAudioContext>();
    const pending = [...BANKS];
    const worker = async (): Promise<void> => {
      for (let id = pending.shift(); id !== undefined; id = pending.shift()) {
        const rate = id === "voices" || id === "effects" || id === "landscape" ? 24000 : 32000;
        const url = `${import.meta.env.BASE_URL}${AGE1_AUDIO_ROOT}/${id}.mp3`;
        try {
          const result = await fetch(url);
          if (!result.ok) continue;
          const data = await result.arrayBuffer();
          let buffer: AudioBuffer;
          try {
            const decoder = decoders.get(rate) ?? new OfflineAudioContext(2, 1, rate);
            decoders.set(rate, decoder);
            buffer = await decoder.decodeAudioData(data.slice(0));
          } catch {
            // Older WebKit builds may require the hardware context's sample rate.
            const live = fallback();
            if (!live) {
              this.deferred.set(id, data);
              continue;
            }
            buffer = await live.decodeAudioData(data);
          }
          this.buffers.set(id, buffer);
        } catch {
          // A single unavailable sound bank cannot hold up the game or its other layers.
          continue;
        }
        onReady();
      }
    };
    await Promise.all([worker(), worker()]);
    this.loaded = this.buffers.size > 0;
  }
}

function bus(ctx: AudioContext, parent: AudioNode): GainNode {
  const node = ctx.createGain();
  node.connect(parent);
  return node;
}

function ramp(param: AudioParam, value: number, at: number, fade: number): void {
  param.cancelScheduledValues(at);
  param.setTargetAtTime(value, at, fade);
}

/** All game sounds pass through the same gain controls, including transitions.
 * The UI and end-of-game stings are still available while the world is paused. */
export class HearthMix {
  readonly buses: Record<Bus, GainNode>;
  private readonly master: GainNode;
  private readonly world: GainNode;
  private readonly duck: GainNode;
  private readonly speech: GainNode;
  private readonly music: GainNode;
  private readonly effects: GainNode;
  private readonly active = new Set<Playing>();
  private duckUntil = 0;

  constructor(readonly ctx: AudioContext, private readonly library: RecordingLibrary, levels: MixerLevels) {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = .002;
    limiter.release.value = .15;
    limiter.connect(ctx.destination);
    this.master = bus(ctx, limiter);
    this.world = bus(ctx, this.master);
    this.duck = bus(ctx, this.world);
    this.speech = bus(ctx, this.world);
    this.music = bus(ctx, this.duck);
    this.effects = bus(ctx, this.world);
    this.buses = {
      music: this.music, landscape: bus(ctx, this.duck), voice: this.speech, sfx: this.effects,
      ui: bus(ctx, this.master), signal: bus(ctx, this.master),
    };
    this.applyLevels(levels, true);
  }

  applyLevels(levels: MixerLevels, immediate = false): void {
    const set = (node: GainNode, value: number): void => {
      if (immediate) node.gain.value = value;
      else ramp(node.gain, value, this.ctx.currentTime, .02);
    };
    set(this.master, levels.master);
    set(this.music, levels.music);
    set(this.buses.signal, levels.music);
    set(this.effects, levels.sfx);
    set(this.buses.ui, levels.sfx);
    set(this.buses.landscape, levels.sfx);
    set(this.speech, levels.voice);
  }

  setPaused(paused: boolean): void {
    ramp(this.world.gain, paused ? .12 : 1, this.ctx.currentTime, .06);
  }

  duckFor(duration: number): void {
    const time = this.ctx.currentTime;
    this.duckUntil = Math.max(this.duckUntil, time + duration);
    ramp(this.duck.gain, .54, time, .026);
    this.duck.gain.setTargetAtTime(1, this.duckUntil, .28);
  }

  start(bank: BankId | "elders", channel: Bus, params: StartParams): Playing | undefined {
    const buffer = this.library.buffers.get(bank);
    if (!buffer) return undefined;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = params.rate ?? 1;
    const gain = this.ctx.createGain();
    const start = this.ctx.currentTime + (params.delay ?? 0);
    gain.gain.value = params.fade ? 0 : params.gain;
    if (params.fade) gain.gain.setTargetAtTime(params.gain, start, params.fade);
    source.connect(gain);
    const playing: Playing = { source, gain };
    if (params.pan !== undefined && this.ctx.createStereoPanner) {
      playing.pan = this.ctx.createStereoPanner();
      playing.pan.pan.value = params.pan;
      gain.connect(playing.pan);
      playing.pan.connect(this.buses[channel]);
    } else {
      gain.connect(this.buses[channel]);
    }
    if (params.loop) {
      source.loop = true;
      source.loopStart = params.loop[0];
      source.loopEnd = params.loop[0] + params.loop[1];
    }
    source.onended = () => {
      this.active.delete(playing);
      source.disconnect();
      gain.disconnect();
      playing.pan?.disconnect();
      params.onEnd?.();
    };
    if (params.slice) source.start(start, params.slice[0], params.slice[1]);
    else source.start(start, params.offset ?? 0);
    this.active.add(playing);
    return playing;
  }

  set(playing: Playing, gain: number, fade: number, pan?: number): void {
    const now = this.ctx.currentTime;
    ramp(playing.gain.gain, gain, now, fade);
    if (pan !== undefined && playing.pan) ramp(playing.pan.pan, pan, now, .20);
  }

  stop(playing: Playing, fade = .05): void {
    const now = this.ctx.currentTime;
    ramp(playing.gain.gain, 0, now, fade);
    playing.source.stop(now + fade * 5);
  }

  clear(): void {
    for (const playing of this.active) this.stop(playing);
    this.duckUntil = 0;
    ramp(this.duck.gain, 1, this.ctx.currentTime, .15);
  }
}
