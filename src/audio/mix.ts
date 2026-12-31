import type { Region } from "./elders";
import { AGE1_AUDIO_ROOT, audioCachePath, BANKS, type BankId } from "./catalog";
import type { MixerLevels } from "./mixerSettings";

export type Slice = readonly [start: number, duration: number];
export type Bus = "music" | "landscape" | "sfx" | "voice" | "call" | "ui" | "signal";

export interface Playing {
  source: AudioBufferSourceNode;
  gain: GainNode;
  pan?: StereoPannerNode;
  filter?: BiquadFilterNode;
}

interface StartParams {
  slice?: Slice;
  gain: number;
  rate?: number;
  pan?: number;
  /** Spatial gain before level trim. Far sounds lose their sharpest transients. */
  proximity?: number;
  /** Cutoff for dynamic score orchestration. */
  cutoff?: number;
  highpass?: number;
  loop?: Slice;
  offset?: number;
  delay?: number;
  fade?: number;
  onEnd?: () => void;
}

// Gapless decoders trim encoder priming. Others return every MP3 frame.
// Match the measured full-frame lengths rather than sniffing the browser.
// The delay is in native file samples, even if the device resamples to 48k.
const PADDED_SECONDS: Record<BankId | Region, number> = {
  effects: 68.736, voices: 81.456, landscape: 71.712, contact: 12.936,
  war: 38.160, river: 59.040, journey: 40.068, woods: 39.060, signals: 17.640,
  flint: 17.208, plains: 15.360, sky: 15, sun: 19.104, tide: 18.744, timber: 15.288,
};

function nativeRate(id: BankId | Region): number {
  return id === "war" || id === "journey" || id === "river" || id === "woods" || id === "signals" ? 32000 : 24000;
}

export function priming(id: BankId | Region, duration: number): number {
  return Math.abs(duration - PADDED_SECONDS[id]) < .001 ? 1105 / nativeRate(id) : 0;
}

/** Decode the mono atlases at their native rate. A 48 kHz hardware context
 * would otherwise expand all the voice and landscape samples to twice their size. */
export class RecordingLibrary {
  readonly buffers = new Map<BankId | "elders", AudioBuffer>();
  private requested: Region | undefined;

  offset(bank: BankId | "elders", duration: number): number {
    const id = bank === "elders" ? this.requested : bank;
    return id ? priming(id, duration) : 0;
  }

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
        const rate = nativeRate(id);
        const url = import.meta.env.BASE_URL + audioCachePath(`${AGE1_AUDIO_ROOT}/${id}.mp3`);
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
  private readonly detail: GainNode;
  private readonly reflections = new Map<Bus, AudioNode>();
  private readonly active = new Set<Playing>();
  private duckUntil = 0;

  constructor(readonly ctx: AudioContext, private readonly library: RecordingLibrary, levels: MixerLevels) {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = .002;
    limiter.release.value = .15;
    // Allow headroom for the compressor's automatic makeup gain at full sliders.
    const trim = bus(ctx, ctx.destination);
    trim.gain.value = .89;
    limiter.connect(trim);
    this.master = bus(ctx, limiter);
    this.world = bus(ctx, this.master);
    this.duck = bus(ctx, this.world);
    this.speech = bus(ctx, this.world);
    this.music = bus(ctx, this.duck);
    this.detail = bus(ctx, this.world);
    this.effects = bus(ctx, this.detail);
    this.buses = {
      music: this.music, landscape: bus(ctx, this.duck), voice: this.speech, sfx: this.effects,
      call: bus(ctx, this.speech), ui: bus(ctx, this.master), signal: bus(ctx, this.master),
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

  /** Two quiet, diffuse outdoor reflections per bus, shared by every emitter.
   * No feedback loop or convolution. Both returns follow pause and the sliders. */
  private reflection(channel: Bus): AudioNode {
    const known = this.reflections.get(channel);
    if (known) return known;
    const input = this.ctx.createBiquadFilter();
    input.type = "lowpass";
    input.frequency.value = 2350;
    input.Q.value = -.5;
    for (const [seconds, level, pan] of [[.057, .108, -.54], [.103, .071, .57]] as const) {
      const delay = this.ctx.createDelay(.15);
      delay.delayTime.value = seconds;
      const tap = this.ctx.createGain();
      tap.gain.value = level;
      input.connect(delay);
      delay.connect(tap);
      if (this.ctx.createStereoPanner) {
        const side = this.ctx.createStereoPanner();
        side.pan.value = pan;
        tap.connect(side);
        side.connect(this.buses[channel]);
      } else tap.connect(this.buses[channel]);
    }
    this.reflections.set(channel, input);
    return input;
  }

  duckFor(duration: number): void {
    const time = this.ctx.currentTime;
    this.duckUntil = Math.max(this.duckUntil, time + duration);
    // Keep commands intelligible under impacts without making the score pump.
    for (const [node, level] of [[this.duck, .60], [this.detail, .76], [this.buses.call, .37]] as const) {
      ramp(node.gain, level, time, .023);
      node.gain.setTargetAtTime(1, this.duckUntil, .24);
    }
  }

  start(bank: BankId | "elders", channel: Bus, params: StartParams): Playing | undefined {
    const buffer = this.library.buffers.get(bank);
    return buffer ? this.playBuffer(buffer, channel, params, this.library.offset(bank, buffer.duration)) : undefined;
  }

  playBuffer(buffer: AudioBuffer, channel: Bus, params: StartParams, padding = 0): Playing {
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = params.rate ?? 1;
    const gain = this.ctx.createGain();
    const start = this.ctx.currentTime + (params.delay ?? 0);
    gain.gain.value = params.fade ? 0 : params.gain;
    if (params.fade) gain.gain.setTargetAtTime(params.gain, start, params.fade);
    // Guard slice boundaries, especially short, pitch-shifted one-shots.
    if (params.slice && !params.fade) {
      const end = start + params.slice[1] / source.playbackRate.value;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(params.gain, start + .002);
      gain.gain.setValueAtTime(params.gain, end - .009);
      gain.gain.linearRampToValueAtTime(0, end);
    }
    const playing: Playing = { source, gain };
    const near = params.proximity;
    const cutoff = params.highpass ?? params.cutoff ?? (near !== undefined && near < .82 ? 1500 + near * near * 15400 : undefined);
    if (cutoff !== undefined) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = params.highpass === undefined ? "lowpass" : "highpass";
      filter.frequency.value = cutoff;
      filter.Q.value = -.5;
      source.connect(filter);
      filter.connect(gain);
      playing.filter = filter;
    } else source.connect(gain);
    if (params.pan !== undefined && this.ctx.createStereoPanner) {
      playing.pan = this.ctx.createStereoPanner();
      playing.pan.pan.value = params.pan;
      gain.connect(playing.pan);
      playing.pan.connect(this.buses[channel]);
    } else {
      gain.connect(this.buses[channel]);
    }
    if (near !== undefined && (channel === "call" || channel === "sfx")) {
      (playing.pan ?? gain).connect(this.reflection(channel));
    }
    if (params.loop) {
      source.loop = true;
      source.loopStart = padding + params.loop[0];
      source.loopEnd = source.loopStart + params.loop[1];
    }
    source.onended = () => {
      this.active.delete(playing);
      source.disconnect();
      gain.disconnect();
      playing.pan?.disconnect();
      playing.filter?.disconnect();
      params.onEnd?.();
    };
    if (params.slice) source.start(start, padding + params.slice[0], params.slice[1]);
    else source.start(start, padding + (params.offset ?? 0));
    this.active.add(playing);
    return playing;
  }

  set(playing: Playing, gain: number, fade: number, pan?: number): void {
    const now = this.ctx.currentTime;
    ramp(playing.gain.gain, gain, now, fade);
    if (pan !== undefined && playing.pan) ramp(playing.pan.pan, pan, now, .20);
  }

  tone(playing: Playing, cutoff: number, fade: number): void {
    if (playing.filter) ramp(playing.filter.frequency, cutoff, this.ctx.currentTime, fade);
  }

  stop(playing: Playing, fade = .05): void {
    const now = this.ctx.currentTime;
    ramp(playing.gain.gain, 0, now, fade);
    playing.source.stop(now + fade * 5);
  }

  clear(): void {
    for (const playing of this.active) this.stop(playing);
    this.duckUntil = 0;
    for (const node of [this.duck, this.detail, this.buses.call]) {
      ramp(node.gain, 1, this.ctx.currentTime, .15);
    }
  }
}
