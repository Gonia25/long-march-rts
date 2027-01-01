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

const RETRY_DELAYS = [700, 1800] as const;
const REQUEST_TIMEOUT = 15_000;
const FAILURE_COOLDOWN = 15_000;
const wait = (ms:number) => new Promise<void>(resolve=>setTimeout(resolve,ms));

async function recordingBytes(url:string):Promise<ArrayBuffer> {
  const abort=new AbortController();
  const timer=setTimeout(()=>abort.abort(),REQUEST_TIMEOUT);
  try{
    const response=await fetch(url,{signal:abort.signal});
    if(!response.ok)throw Error("Audio bank unavailable");
    return await response.arrayBuffer();
  }finally{clearTimeout(timer);}
}

/** Decode the mono atlases at their native rate. */
export class RecordingLibrary {
  readonly buffers = new Map<BankId | "elders", AudioBuffer>();
  private requested: Region | undefined;
  private regionGeneration=0;
  private regionLoading:Promise<void>|undefined;
  private regionRetryAt=0;
  private readonly retryAt=new Map<BankId,number>();

  offset(bank: BankId | "elders", duration: number): number {
    const id = bank === "elders" ? this.requested : bank;
    return id ? priming(id, duration) : 0;
  }
  allowRetry():void {
    this.retryAt.clear();
    this.regionRetryAt=0;
  }
  loadRegion(region:Region,ctx:AudioContext,onReady:()=>void):Promise<void> {
    if(this.requested!==region){
      this.requested=region;
      this.regionGeneration++;
      this.regionLoading=undefined;
      this.regionRetryAt=0;
      this.buffers.delete("elders");
    }
    if(this.buffers.has("elders"))return Promise.resolve();
    if(this.regionLoading)return this.regionLoading;
    if(Date.now()<this.regionRetryAt)return Promise.resolve();
    const generation=this.regionGeneration;
    const task=this.loadRegionAttempts(region,generation,ctx,onReady);
    this.regionLoading=task;
    void task.then(()=>{if(this.regionLoading===task)this.regionLoading=undefined;});
    return task;
  }
  private async loadRegionAttempts(region:Region,generation:number,ctx:AudioContext,onReady:()=>void):Promise<void>{
    const url=import.meta.env.BASE_URL+"assets/age1/audio/elders/"+region+".mp3";
    for(let attempt=0;attempt<=RETRY_DELAYS.length;attempt++){
      if(generation!==this.regionGeneration)return;
      try {
        const data=await recordingBytes(url);
        if(generation!==this.regionGeneration)return;
        let decoded:AudioBuffer;
        try {decoded=await new OfflineAudioContext(1,1,24000).decodeAudioData(data.slice(0));}
        catch {decoded=await ctx.decodeAudioData(data);}
        if(generation!==this.regionGeneration)return;
        this.buffers.set("elders",decoded);
        try{onReady();}catch{/* Other layers and future playback remain available. */}
        return;
      }catch{
        if(generation!==this.regionGeneration)return;
        const delay=RETRY_DELAYS[attempt];
        if(delay!==undefined)await wait(delay);
      }
    }
    if(generation===this.regionGeneration)this.regionRetryAt=Date.now()+FAILURE_COOLDOWN;
  }
  private loading: Promise<void> | undefined;
  private readonly deferred = new Map<BankId, ArrayBuffer>();
  private readonly decoding = new Set<BankId>();
  loaded = false;
  preload(onReady: () => void, fallback: () => AudioContext | undefined): Promise<void> {
    if(this.loading)return this.loading;
    const missing=BANKS.filter(id=>!this.buffers.has(id)&&!this.deferred.has(id)&&!this.decoding.has(id)&&Date.now()>=(this.retryAt.get(id)??0));
    if(!missing.length)return Promise.resolve();
    const task=this.load(missing,onReady,fallback);
    this.loading=task;
    void task.then(()=>{if(this.loading===task)this.loading=undefined;});
    return task;
  }
  async resumeDecoding(ctx: AudioContext, onReady: () => void): Promise<void> {
    let failed=false;
    for (const [id, bytes] of this.deferred) {
      this.decoding.add(id);
      this.deferred.delete(id);
      try {
        this.buffers.set(id, await ctx.decodeAudioData(bytes));
        this.loaded = true;
        try{onReady();}catch{/* A bank remains decoded even if notification fails. */}
      } catch {
        failed=true;
        this.retryAt.delete(id);
      } finally { this.decoding.delete(id); }
    }
    if(failed){await this.loading;await this.preload(onReady,()=>ctx);}
  }
  private async load(initial:readonly BankId[], onReady: () => void, fallback: () => AudioContext | undefined): Promise<void> {
    const decoders = new Map<number, BaseAudioContext>();
    let pending=[...initial];
    for(let attempt=0;attempt<=RETRY_DELAYS.length&&pending.length;attempt++){
      const failed:BankId[]=[];
      const worker=async():Promise<void>=>{
        for(let id=pending.shift();id!==undefined;id=pending.shift()){
          if(this.buffers.has(id)||this.deferred.has(id)||this.decoding.has(id))continue;
          const rate=nativeRate(id),url=import.meta.env.BASE_URL+audioCachePath(`${AGE1_AUDIO_ROOT}/${id}.mp3`);
          try{
            const data=await recordingBytes(url);
            let buffer:AudioBuffer;
            try{
              const decoder=decoders.get(rate)??new OfflineAudioContext(2,1,rate);
              decoders.set(rate,decoder);
              buffer=await decoder.decodeAudioData(data.slice(0));
            }catch{
              const live=fallback();
              if(!live){this.deferred.set(id,data);continue;}
              buffer=await live.decodeAudioData(data);
            }
            this.buffers.set(id,buffer);
            this.loaded=true;
            this.retryAt.delete(id);
            try{onReady();}catch{/* Keep independently decoded banks available. */}
          }catch{failed.push(id);}
        }
      };
      await Promise.all([worker(),worker()]);
      pending=failed;
      const delay=RETRY_DELAYS[attempt];
      if(pending.length&&delay!==undefined)await wait(delay);
    }
    for(const id of pending)this.retryAt.set(id,Date.now()+FAILURE_COOLDOWN);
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
