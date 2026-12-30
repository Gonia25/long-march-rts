/**
 * Web Audio engine with iOS Safari touch-unlock compliance.
 * AudioContext stays suspended until the first user gesture.
 * Age 1 samples load from public/assets/age1/audio; synth foley is the fallback.
 */

import type { PlayerCommand } from "../sim/types";
import type { RenderSnapshot } from "../render/types";
import {
  AMBIENCE_IDS,
  AGE1_AUDIO_ROOT,
  MUSIC_IDS,
  SFX_IDS,
  VOICE_CLASSES,
  VOICE_LINE_COUNT,
  ambiencePath,
  musicPath,
  sfxPath,
  voicePath,
  type AmbienceId,
  type MusicId,
  type SfxId,
  type VoiceClass,
  type VoiceKind,
} from "./catalog";

import { foleyFromEventCode, playFoley, type FoleyId } from "./foley";
import { clampLevel, loadMixerLevels, saveMixerLevels, type MixerLevels } from "./mixerSettings";
import {
  cueFromSelection,
  cuesFromCommands,
  cuesFromSnapshots,
  streamProximity,
  type AudioCue,
  type ObserverCatalog,
} from "./observer";
import { AudioOptionsPanel } from "./optionsPanel";
import { VoiceBank } from "./voiceBank";

interface LoopVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

export class AudioEngine {
  private ctx: AudioContext | undefined;
  private master: GainNode | undefined;
  private musicBus: GainNode | undefined;
  private sfxBus: GainNode | undefined;
  private voiceBus: GainNode | undefined;
  private unlocked = false;
  private pending: FoleyId[] = [];
  private levels: MixerLevels = loadMixerLevels();
  private readonly buffers = new Map<string, AudioBuffer>();
  private loadPromise: Promise<void> | undefined;
  private loaded = false;
  private music: LoopVoice | undefined;
  private musicIndex = 0;
  private readonly ambience = new Map<AmbienceId, LoopVoice>();
  private matchStarted = false;
  private lastSnapshot: RenderSnapshot | undefined;
  private lastSelectionKey = "";
  private lastGatherMs = 0;
  private lastHammerMs = 0;
  private lastFootMs = 0;
  private lastAlertMs = 0;
  private lastCombatMs = 0;
  private catalog: ObserverCatalog = { unitIdByTypeIndex: [], resourceIdByIndex: [] };
  private readonly voices = new VoiceBank();
  private options: AudioOptionsPanel | undefined;
  lastCue = "";

  constructor() {
    this.bindUnlock();
  }

  get isUnlocked(): boolean {
    return this.unlocked;
  }

  get isLoaded(): boolean {
    return this.loaded;
  }

  getLevels(): MixerLevels {
    return { ...this.levels };
  }

  setLevels(levels: MixerLevels): void {
    this.levels = {
      master: clampLevel(levels.master),
      music: clampLevel(levels.music),
      sfx: clampLevel(levels.sfx),
      voice: clampLevel(levels.voice),
    };
    saveMixerLevels(this.levels);
    this.applyLevels();
  }

  setCatalog(catalog: ObserverCatalog): void {
    this.catalog = catalog;
  }

  play(id: FoleyId): void {
    if (!this.unlocked || this.ctx === undefined || this.sfxBus === undefined) {
      this.pending.push(id);
      return;
    }
    const sample = foleySample(id);
    if (sample !== undefined && this.playBuffer(sample, this.sfxBus, 1)) {
      this.lastCue = sample;
      return;
    }
    playFoley(this.ctx, this.sfxBus, id);
    this.lastCue = id;
  }

  playEventCodes(codes: ArrayLike<number>): void {
    const now = performance.now();
    for (let i = 0; i < codes.length; i++) {
      const id = foleyFromEventCode(codes[i] ?? 0);
      if (id === undefined) continue;
      if ((id === "clubThud" || id === "slingSnap" || id === "ramCrunch") && now - this.lastCombatMs < 70) {
        continue;
      }
      if (id === "alertPing" && now - this.lastAlertMs < 2400) continue;
      if (id === "clubThud" || id === "slingSnap" || id === "ramCrunch") this.lastCombatMs = now;
      if (id === "alertPing") this.lastAlertMs = now;
      this.play(id);
    }
  }

  playSfx(id: SfxId, gain = 1): void {
    if (!this.ready() || this.sfxBus === undefined) return;
    if (this.playBuffer(id, this.sfxBus, gain)) this.lastCue = id;
  }

  playUi(kind: "click" | "hover" | "confirm" | "cancel"): void {
    const id: SfxId = kind === "hover" ? "ui_hover" : kind === "confirm" ? "ui_confirm" : kind === "cancel" ? "ui_cancel" : "ui_click";
    this.playSfx(id, kind === "hover" ? 0.45 : 0.9);
  }

  playVoice(unitClass: VoiceClass, kind: VoiceKind): void {
    if (!this.ready() || this.voiceBus === undefined) return;
    const pick = this.voices.pick(unitClass, kind, performance.now());
    if (pick === undefined) return;
    const key = `voice:${pick.unitClass}_${pick.kind}_${pick.line}`;
    if (this.playBuffer(key, this.voiceBus, 1)) this.lastCue = key;
  }

  observeSelection(typeIds: readonly string[]): void {
    const key = typeIds.join(",");
    if (key === this.lastSelectionKey) return;
    this.lastSelectionKey = key;
    const cue = cueFromSelection(typeIds);
    if (cue !== undefined) this.applyCue(cue);
  }

  observeCommands(commands: readonly PlayerCommand[], unitTypeBySlot: ReadonlyMap<number, string>): void {
    for (const cue of cuesFromCommands(commands, unitTypeBySlot)) this.applyCue(cue);
  }

  observeSnapshot(snapshot: RenderSnapshot, localPlayer = 0): void {
    const now = performance.now();
    const cues = cuesFromSnapshots(this.lastSnapshot, snapshot, this.catalog, localPlayer);
    this.lastSnapshot = snapshot;
    for (const cue of cues) {
      if (cue.sfx === "footsteps_group") {
        if (now - this.lastFootMs < 380) continue;
        this.lastFootMs = now;
      }
      if (cue.sfx?.startsWith("hammer_")) {
        if (now - this.lastHammerMs < 280) continue;
        this.lastHammerMs = now;
      }
      if (
        cue.sfx === "axe_chop_1" ||
        cue.sfx === "axe_chop_2" ||
        cue.sfx === "axe_chop_3" ||
        cue.sfx === "berry_rustle_1" ||
        cue.sfx === "berry_rustle_2" ||
        cue.sfx === "stone_pick_1" ||
        cue.sfx === "stone_pick_2" ||
        cue.sfx === "water_scoop"
      ) {
        if (now - this.lastGatherMs < 220) continue;
        this.lastGatherMs = now;
      }
      if (cue.alert === true && now - this.lastAlertMs < 2400) continue;
      if (cue.alert === true) this.lastAlertMs = now;
      this.applyCue(cue);
    }
  }

  updateAmbience(lookX: number, lookY: number, zoomTiles: number, snapshot: RenderSnapshot | undefined): void {
    if (!this.ready()) return;
    const waterIndex = this.catalog.resourceIdByIndex.indexOf("water");
    const stream = snapshot === undefined ? 0.2 : streamProximity(lookX, lookY, snapshot.resources, waterIndex);
    const zoom = Math.max(18, Math.min(78, zoomTiles));
    const birds = 0.55 + (78 - zoom) / 120;
    this.setLoopGain("wind", 0.34);
    this.setLoopGain("birds", birds * 0.42);
    this.setLoopGain("stream", stream * 0.7);
  }

  startMatchAudio(): void {
    if (!this.ready() || this.matchStarted) return;
    this.matchStarted = true;
    this.startAmbience();
    this.startMusic();
  }

  mountOptions(host: HTMLElement): void {
    if (this.options === undefined) {
      this.options = new AudioOptionsPanel({
        getLevels: () => this.getLevels(),
        setLevels: (levels) => this.setLevels(levels),
        onUi: (kind) => this.playUi(kind),
      });
    }
    this.options.toggle(host);
  }

  bindHud(host: HTMLElement): void {
    host.addEventListener("pointerover", (event) => {
      const target = event.target;
      if (target instanceof HTMLButtonElement) this.playUi("hover");
    });
    host.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.closest("button") !== null) this.playUi("click");
    });
  }

  async preload(): Promise<void> {
    if (this.loadPromise !== undefined) return this.loadPromise;
    this.loadPromise = this.loadAll();
    return this.loadPromise;
  }

  async unlock(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
    this.unlocked = ctx.state === "running";
    const queued = this.pending;
    this.pending = [];
    for (const id of queued) this.play(id);
    void this.preload().then(() => {
      if (this.unlocked) this.startMatchAudio();
    });
  }

  private applyCue(cue: AudioCue): void {
    if (cue.sfx !== undefined) this.playSfx(cue.sfx);
    if (cue.voiceClass !== undefined && cue.voiceKind !== undefined) {
      this.playVoice(cue.voiceClass, cue.voiceKind);
    }
  }

  private ready(): boolean {
    return this.unlocked && this.ctx !== undefined && this.sfxBus !== undefined;
  }

  private playBuffer(key: string, dest: AudioNode, gainValue: number): boolean {
    const ctx = this.ctx;
    const buffer = this.buffers.get(key);
    if (ctx === undefined || buffer === undefined) return false;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = gainValue;
    source.connect(gain);
    gain.connect(dest);
    source.start();
    return true;
  }

  private applyLevels(): void {
    if (this.master !== undefined) this.master.gain.value = this.levels.master;
    if (this.musicBus !== undefined) this.musicBus.gain.value = this.levels.music;
    if (this.sfxBus !== undefined) this.sfxBus.gain.value = this.levels.sfx;
    if (this.voiceBus !== undefined) this.voiceBus.gain.value = this.levels.voice;
  }

  private setLoopGain(id: AmbienceId, value: number): void {
    const loop = this.ambience.get(id);
    if (loop !== undefined) loop.gain.gain.value = value;
  }

  private startAmbience(): void {
    const ctx = this.ctx;
    const sfx = this.sfxBus;
    if (ctx === undefined || sfx === undefined) return;
    for (const id of AMBIENCE_IDS) {
      if (this.ambience.has(id)) continue;
      const buffer = this.buffers.get(`ambience:${id}`);
      if (buffer === undefined) continue;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0.3;
      source.connect(gain);
      gain.connect(sfx);
      source.start();
      this.ambience.set(id, { source, gain });
    }
  }

  private startMusic(): void {
    this.playMusicTrack(MUSIC_IDS[this.musicIndex] ?? "hearth_drums");
  }

  private playMusicTrack(id: MusicId): void {
    const ctx = this.ctx;
    const music = this.musicBus;
    if (ctx === undefined || music === undefined) return;
    const buffer = this.buffers.get(`music:${id}`);
    if (buffer === undefined) return;
    if (this.music !== undefined) {
      this.music.source.onended = null;
      try {
        this.music.source.stop();
      } catch {
        // Already stopped.
      }
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = 1;
    source.connect(gain);
    gain.connect(music);
    source.onended = () => {
      if (this.music?.source !== source) return;
      this.musicIndex = (this.musicIndex + 1) % MUSIC_IDS.length;
      this.playMusicTrack(MUSIC_IDS[this.musicIndex] ?? "hearth_flute");
    };
    source.start();
    this.music = { source, gain };
    this.lastCue = `music:${id}`;
  }

  private async loadAll(): Promise<void> {
    const ctx = this.ensureContext();
    const jobs: Array<Promise<void>> = [];
    for (const id of SFX_IDS) {
      jobs.push(this.loadInto(ctx, id, [sfxPath(id), sfxPath(id).replace(/\.ogg$/, ".m4a")]));
    }
    for (const id of AMBIENCE_IDS) {
      jobs.push(this.loadInto(ctx, `ambience:${id}`, [ambiencePath(id, "ogg"), ambiencePath(id, "m4a")]));
    }
    for (const id of MUSIC_IDS) {
      jobs.push(this.loadInto(ctx, `music:${id}`, [musicPath(id, "ogg"), musicPath(id, "m4a")]));
    }
    for (const unitClass of VOICE_CLASSES) {
      for (const kind of ["select", "command"] as const) {
        for (let line = 1; line <= VOICE_LINE_COUNT; line++) {
          const key = `voice:${unitClass}_${kind}_${line}`;
          jobs.push(this.loadInto(ctx, key, [
            voicePath(unitClass, kind, line),
            voicePath(unitClass, kind, line).replace(/\.ogg$/, ".m4a"),
          ]));
        }
      }
    }
    await Promise.all(jobs);
    this.loaded = this.buffers.size > 0;
  }

  private async loadInto(ctx: AudioContext, key: string, relatives: readonly string[]): Promise<void> {
    for (const relative of relatives) {
      try {
        const url = `${import.meta.env.BASE_URL}${AGE1_AUDIO_ROOT}/${relative}`;
        const response = await fetch(url);
        if (!response.ok) continue;
        const data = await response.arrayBuffer();
        const buffer = await ctx.decodeAudioData(data.slice(0));
        this.buffers.set(key, buffer);
        return;
      } catch {
        // Try the next container (OGG then AAC) or fall back to synthesis.
      }
    }
  }

  private ensureContext(): AudioContext {
    if (this.ctx === undefined) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctor === undefined) {
        throw new Error("Web Audio API is unavailable");
      }
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain();
      this.sfxBus = this.ctx.createGain();
      this.voiceBus = this.ctx.createGain();
      this.musicBus.connect(this.master);
      this.sfxBus.connect(this.master);
      this.voiceBus.connect(this.master);
      this.applyLevels();
    }
    return this.ctx;
  }

  private bindUnlock(): void {
    const unlock = (): void => {
      void this.unlock();
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("touchend", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
    window.addEventListener("click", unlock);
  }
}

function foleySample(id: FoleyId): SfxId | undefined {
  if (id === "clubThud") return Math.random() < 0.5 ? "club_thud_1" : "club_thud_2";
  if (id === "slingSnap") return "sling_snap";
  if (id === "ramCrunch") return "spear_impact";
  if (id === "ageUpChime") return "age_up_fanfare";
  if (id === "alertPing") return "under_attack_horn";
  return undefined;
}
