import {DisplayContactAudioTiming,SlingSourceContactTiming,type DisplayContactAudioNotice} from "./displayContactTiming";
import {buttonFeedback,uiFeedback} from "./uiFeedback";
import { CityAmbience } from "./cityActivity";
import { SpectacleFoley } from "./spectacleSonic";
import { UnitSfx, SonicWindowBudget, ownsConfirmedDeath, ownsConfirmedContact, ownsConfirmedStatus } from "./unitSonicAudio";
import { PeriodFoley } from "./periodFoley";
/**
 * Gesture-unlocked game audio. Only the local, fog-filtered view drives the
 * world mix. Neither loading nor audio scheduling can delay a simulation tick.
 */
import type { PlayerCommand } from "../sim/types";
import { SIM_TICK_HZ } from "../sim/world/clock";
import type { RenderSnapshot } from "../render/types";
import type { SfxId, VoiceAction, VoiceClass, VoiceKind } from "./catalog";
import { playFoley, uiTapBuffer, type FoleyId, type UiTapKind } from "./foley";
import { loadMixerLevels, sanitizeLevels, saveMixerLevels, type MixerLevels } from "./mixerSettings";
import { cueFromSelection, cuesFromCommands, cuesFromSnapshots, LocalArrivals, type AudioCue, type ObserverCatalog } from "./observer";
import { AudioOptionsPanel } from "./optionsPanel";
import { VoiceBank } from "./voiceBank";
import { EFFECTS, VOICES } from "./recordings";
import { HearthMix, RecordingLibrary, type Playing } from "./mix";
import { ElderCalls, regionOf, type VillageReport } from "./elders";
import { HearthScore } from "./score";
import { VillageFoley, naturalRoleCue } from "./village";
import { CombatFoley } from "./combat";
import { place, type Listener } from "./soundscape";

const TIMING = {
  heal: { gap: 16, gain: .57 },
  trained: { gap: 5, gain: .32 },
};

export class AudioEngine {
  private mix: HearthMix | undefined;
  private readonly recordings = new RecordingLibrary();
  private levels = loadMixerLevels();
  private interacted = false;
  private started = false;
  private paused = false;
  private score = new HearthScore();
  private village = new VillageFoley();
  private combat = new CombatFoley();
  private period = new PeriodFoley();
  private unitSfx = new UnitSfx(cue=>{this.lastCue=cue;});
  private displayContacts = new DisplayContactAudioTiming();
  private slingSourceContacts = new SlingSourceContactTiming();
  private spectacle = new SpectacleFoley();
  private cityAmbience = new CityAmbience();
  private sonicBudget = new SonicWindowBudget();
  private time = 0;
  private civ = 0;
  private camera: Listener | undefined;
  private lastSnapshot: RenderSnapshot | undefined;
  private lastSelectionKey = "";
  private readonly strides = new Map<number, number>();
  private readonly visibleTypes = new Set<number>();
  private readonly visibleAudioIds:string[]=[];
  private arrivals = new LocalArrivals();
  private readonly uiTaps = new Map<UiTapKind, AudioBuffer>();
  private readonly last = new Map<keyof typeof TIMING, number>();
  private lastUiTime = -Infinity;
  private lastUiKind:UiTapKind|undefined;
  private lastSelectionAt = -Infinity;
  private lastVoiceEnd = -Infinity;
  private speech: Playing | undefined;
  private pending: { cue: AudioCue; expires: number } | undefined;
  private voices = new VoiceBank();
  private elder: ElderCalls | undefined;
  private elderPlayingUntil=-Infinity;
  private regionLoaded=false;
  private greet=false;
  private catalog: ObserverCatalog = { unitIdByTypeIndex: [], resourceIdByIndex: [] };
  private options: AudioOptionsPanel | undefined;
  lastCue = "";

  constructor() {
    this.bindUnlock();
  }

  get isUnlocked(): boolean {
    return this.interacted && this.mix?.ctx.state === "running";
  }

  get isLoaded(): boolean {
    return this.recordings.loaded;
  }

  getLevels(): MixerLevels {
    return { ...this.levels };
  }

  setLevels(levels: MixerLevels): void {
    this.levels = sanitizeLevels(levels);
    saveMixerLevels(this.levels);
    this.mix?.applyLevels(this.levels);
    if (!this.levels.voice || !this.levels.master) this.pending = undefined;
    if(!this.levels.sfx||!this.levels.master){this.spectacle.clearPending();this.displayContacts.clear();this.slingSourceContacts.clear();this.unitSfx.cancelColdDeaths();}
  }

  setCatalog(catalog: ObserverCatalog): void {
    this.catalog = catalog;
  }

  setPaused(paused: boolean): void {
    if (paused === this.paused || this.score.ended) return;
    this.paused = paused;
    if(paused){this.spectacle.clearPending();this.displayContacts.clear();this.slingSourceContacts.clear();this.unitSfx.cancelColdDeaths();}
    this.mix?.setPaused(paused);
    if (!paused) this.sync();
  }

  endMatch(won: boolean | "draw"): void {
    this.pending = undefined;
    this.spectacle.clearPending();
    this.displayContacts.clear();this.slingSourceContacts.clear();
    this.unitSfx.cancelColdDeaths();
    this.score.finish(won, this.mix);
  }

  resetMatch(): void {
    this.mix?.clear();
    this.mix?.setPaused(false);
    this.paused = false;
    this.started = false;
    this.lastSnapshot = undefined;
    this.lastSelectionKey = "";
    this.lastSelectionAt = -Infinity;
    this.lastUiTime = -Infinity;
    this.lastUiKind=undefined;
    this.lastCue = "";
    this.lastVoiceEnd = -Infinity;
    this.speech = undefined;
    this.pending = undefined;
    this.time = 0;
    this.civ = 0;
    this.camera = undefined;
    this.strides.clear();
    this.arrivals = new LocalArrivals();
    this.last.clear();
    this.voices = new VoiceBank();
    this.elder=undefined;
    this.greet=false;
    this.elderPlayingUntil=-Infinity;
    this.regionLoaded=false;
    this.score = new HearthScore();
    this.village = new VillageFoley();
    this.combat = new CombatFoley();
    this.period = new PeriodFoley();
    this.unitSfx.reset();
    this.spectacle.reset();
    this.displayContacts.clear();this.slingSourceContacts.clear();
    this.cityAmbience.reset();
    this.sonicBudget = new SonicWindowBudget();
  }

  play(id: FoleyId): void {
    const mix = this.ready();
    if (!mix || this.levels.sfx === 0 || !this.levels.master) return;
    const sample: Record<FoleyId, SfxId> = {
      ageUpChime: "age_up_fanfare", alertPing: "under_attack_horn", ramCrunch: "ram_1",
      clubThud: "club_thud_1", slingSnap: "sling_snap_1",
    };
    const effect = sample[id];
    if (mix.start("effects", "sfx", { slice: EFFECTS[effect], gain: id === "alertPing" ? .58 : .7 })) {
      this.lastCue = effect;
    } else {
      playFoley(mix.ctx, mix.buses.sfx, id);
      this.lastCue = id;
    }
    if (id === "alertPing") mix.duckFor(.42);
    if (id === "ageUpChime") mix.duckFor(1.75);
  }

  playEventCodes(codes: ArrayLike<number>): void {
    // Codes 1–3 and 5 are global and have no owner/position. Replaying those
    // would leak hidden combat and double every visible hit and alarm.
    for (let i = 0; i < codes.length; i++) {
      if (codes[i] !== 4) continue;
      this.play("ageUpChime");
      break;
    }
  }

  playSfx(id: SfxId, gain = 1): void {
    const mix = this.ready();
    if (this.levels.master && this.levels.sfx && mix?.start("effects", "sfx", { slice: EFFECTS[id], gain })) this.lastCue = id;
  }

  playUi(kind: UiTapKind): void {
    if (!this.isUnlocked || !this.mix || this.levels.sfx === 0 || !this.levels.master) return;
    const now = this.mix.ctx.currentTime;
    const feedback=uiFeedback(kind,this.lastUiKind,now-this.lastUiTime);
    if(!feedback)return;
    const {gain,delay}=feedback;
    const id = `ui_${kind}` as const;
    if (!this.mix.start("effects", "ui", { slice: EFFECTS[id], gain,delay })) {
      // Preserve feedback even on a slow first load or if the effects bank
      // could not be decoded. Cache just four short original tap textures.
      let buffer = this.uiTaps.get(kind);
      if (!buffer) this.uiTaps.set(kind, buffer = uiTapBuffer(this.mix.ctx, kind));
      this.mix.playBuffer(buffer, "ui", { gain:gain*.84,delay });
    }
    this.lastCue = id;
    this.lastUiTime = now;
    this.lastUiKind=kind;
  }

  playVoice(unitClass: VoiceClass, kind: VoiceKind, slot = 0, action: VoiceAction = "move", gain = 1, pan = 0, era?: AudioCue["era"]): void {
    const mix = this.ready();
    if (!mix || !this.levels.master || !this.levels.voice || !this.recordings.buffers.has("voices")) return;
    const now = mix.ctx.currentTime;
    // The short village call takes precedence over a unit acknowledgement.
    // Always retain the immediate click, command, and order marker.
    if(now<this.elderPlayingUntil)return;
    const line = this.voices.pick(unitClass, kind, now * 1000, slot, action, this.civ, !!era);
    if (!line) return;
    if (this.speech && this.lastVoiceEnd > now) mix.stop(this.speech, .016);
    const slice = VOICES[line.id];
    const level = era ? unitClass === "clubman" ? .69 : .8 :
      line.id === "shaman_2" || line.id === "clubman_3" ? .78 : .92;
    if (kind === "select") this.lastSelectionAt = now;
    const current = mix.start("voices", "voice", {
      slice, gain: level * gain, rate: line.rate, pan,
      ...(era && era.age >= 10 ? { highpass: era.age >= 13 ? 235 : 310 } : {}),
      onEnd: () => { if (this.speech === current) this.speech = undefined; },
    });
    this.speech = current;
    if (!current) return;
    this.lastCue = `voice:${line.id}`;
    const duration = slice[1] / line.rate;
    this.lastVoiceEnd = now + duration;
    mix.duckFor(duration * .95);
  }

  observeSelection(typeIds: readonly string[], slots: readonly number[] = []): void {
    this.selectionCue(slots.length ? slots.join(",") : typeIds.join(","),slots,()=>typeIds);
  }

  /** The frame loop already has exact native slots. Resolve the visible
   * actor types only for a changed selection, not every interpolated frame. */
  observeSlotSelection(slots:readonly number[],types:()=>readonly string[]):void {
    this.selectionCue(slots.join(","),slots,types);
  }

  private selectionCue(key:string,slots:readonly number[],types:()=>readonly string[]):void {
    if (key === this.lastSelectionKey) return;
    this.lastSelectionKey = key;
    // A unit dying or entering a lodge should not cause the other selected units to answer.
    if (slots.length && this.lastSnapshot) {
      const visible = new Set(this.lastSnapshot.entities.map(u => u.slot));
      if (slots.some(slot => !visible.has(slot))) return;
    }
    const cue = cueFromSelection(types(), slots,this.catalog);
    if (cue) this.feedback(cue);
    else this.pending = undefined;
  }

  observeCommands(commands: readonly PlayerCommand[], unitTypeBySlot: ReadonlyMap<number, string>): void {
    const cues = cuesFromCommands(commands, unitTypeBySlot, this.lastSnapshot, this.catalog);
    // A formation or build drag may enqueue dozens of commands in one frame.
    const cue = cues[cues.length - 1];
    if (cue) this.feedback(cue);
  }

  private feedback(cue: AudioCue): void {
    if (this.score.ended || this.paused) return;
    this.playUi(cue.sfx === "ui_click" ? "click" : "confirm");
    if (cue.era && this.isUnlocked && this.mix && this.levels.master && this.levels.sfx) {
      this.lastCue = (cue.unitId && cue.era.age >=10 ? (this.unitSfx.acknowledge(this.mix, cue)??this.period.acknowledge(this.mix,cue)) : this.period.acknowledge(this.mix, cue)) ?? this.lastCue;
    }
    if (!cue.voiceClass || !cue.voiceKind || !this.levels.master || !this.levels.voice) {
      this.pending=undefined;
      return;
    }
    if (!this.isUnlocked || !this.recordings.buffers.has("voices")) {
      this.pending = { cue, expires: performance.now() + 700 };
      return;
    }
    const now = this.mix?.ctx.currentTime ?? 0;
    if (cue.voiceKind === "command" && now < this.responseAt(cue)) {
      // Retain only the most recent order during a short selection or elder line.
      this.pending = { cue, expires: performance.now() + 840 };
      return;
    }
    this.pending = undefined;
    if (cue.era && now < this.lastVoiceEnd) return;
    this.playVoice(cue.voiceClass, cue.voiceKind, cue.slot, cue.action, 1, 0, cue.era);
  }

  private responseAt(cue: AudioCue): number {
    // The local switch and order marker are immediate. For later crews,
    // finish a spoken word before answering the newest command.
    if (cue.era) return Math.max(this.elderPlayingUntil, this.lastVoiceEnd + .06);
    return Math.max(this.elderPlayingUntil, this.lastSelectionAt + .25,
      Math.min(this.lastVoiceEnd + .035, this.lastSelectionAt + .6));
  }

  observeHearth(selected:boolean):void {
    const mix=this.ready();
    if(mix && this.elder)this.elder.visit(selected,mix.ctx.currentTime);
  }

  /** Optional render-only observer, guarded so older renderers keep their
   * original immediate native contact audio. */
  connectDisplayContactRenderer(renderer:object):void {
    if("setDisplayContactObserver" in renderer&&typeof renderer.setDisplayContactObserver==="function")
      renderer.setDisplayContactObserver((notice:DisplayContactAudioNotice)=>this.observeDisplayContact(notice));
  }

  observeDisplayContact(notice:DisplayContactAudioNotice):void {
    const mix=this.ready();
    const enabled=!!mix&&this.levels.master>0&&this.levels.sfx>0;
    if(notice.phase==="sling-source"){if(enabled)this.slingSourceContacts.notice(notice);return;}
    const cue=this.displayContacts.notice(notice,enabled);
    if(cue&&mix)this.playWorldCues(mix,[cue],this.lastSnapshot?.tick??notice.tick);
  }

  observeSnapshot(snapshot: RenderSnapshot, localPlayer = 0, report?:VillageReport): void {
    if (this.score.ended) return;
    if (this.lastSnapshot && snapshot.tick < this.lastSnapshot.tick) this.resetMatch();
    const previous = this.lastSnapshot;
    const arrivals = this.arrivals.observe(snapshot, localPlayer);
    this.lastSnapshot = snapshot;
    this.unitSfx.pruneColdContacts(c=>{
      const source=snapshot.entities.find(e=>e.slot===c.soundSourceSlot&&e.owner===c.soundSourceOwner&&this.catalog.unitIdByTypeIndex[e.typeIndex]===c.sourceUnitId);
      if(!source)return false;
      return c.structure?snapshot.buildings.some(b=>b.slot===c.slot&&b.owner===c.displayRecipientOwner&&b.typeIndex===c.soundRecipientType)
        :snapshot.entities.some(e=>e.slot===c.slot&&e.owner===c.displayRecipientOwner&&e.typeIndex===c.soundRecipientType);
    });
    this.time = snapshot.tick / SIM_TICK_HZ;
    this.civ = snapshot.playerCivIndex[localPlayer] ?? 0;
    this.score.observeAge(report?.age??snapshot.buildings.find(b=>b.owner===localPlayer&&b.ownerAge!==undefined)?.ownerAge,this.time);
    const id=this.catalog.hearthCivilizations?.[this.civ];
    if(id!==this.elder?.civId) {
      const region=id?regionOf(id):undefined;
      this.elder=id&&region?new ElderCalls(id,region):undefined;
      this.regionLoaded=false;
      if(region)this.score.setRegion(region);
    }
    const mix = this.ready();
    if(mix && this.elder) {
      const t=mix.ctx.currentTime;
      if(report)this.elder.observe(report,t);
    }
    if(mix&&this.levels.sfx&&this.levels.master){
      this.prepareVisibleUnitAudio(mix,snapshot);
      if(!previous)this.spectacle.prepare(mix);
    }
    if (!mix || !previous || previous.tick === snapshot.tick) return;
    const cues = this.slingSourceContacts.color(cuesFromSnapshots(previous, snapshot, this.catalog, localPlayer, this.strides, this.village, arrivals, this.camera),snapshot.tick);
    if(this.levels.sfx&&this.levels.master)this.cityAmbience.observe(cues,snapshot,this.time,this.camera);
    let contacts = 0;
    let threat = false;
    const nearest = new Map<keyof typeof TIMING, { cue: AudioCue; gain: number; pan: number }>();
    for (const cue of cues) {
      if (cue.combat) contacts++;
      if (cue.alert) threat = true;
      if (cue.group !== "heal" && cue.group !== "trained") continue;
      const group = cue.group;
      if (mix.ctx.currentTime - (this.last.get(group) ?? -Infinity) < TIMING[group].gap) continue;
      const pos = cue.at && this.camera ? place(this.camera, cue.at) : { gain: 1, pan: 0 };
      if (group === "trained") pos.gain = Math.max(.62, pos.gain);
      if (pos.gain < .04 || (nearest.get(group)?.gain ?? 0) >= pos.gain) continue;
      nearest.set(group, { cue, ...pos });
    }
    const horn=this.score.battle.observe(this.time, contacts, threat);
    if (horn) this.play("alertPing");
    if (this.elder && threat) {
      const call=cues.find(c=>c.village)?.village;
      if(call)this.elder.offer(call,mix.ctx.currentTime);
      else if(horn)this.elder.offer("warning",mix.ctx.currentTime);
    }
    const playback=this.displayContacts.defer(cues,snapshot.tick,c=>this.unitSfx.prewarmContact(mix,c));
    this.playWorldCues(mix,playback,snapshot.tick);
    const voice = this.levels.master > 0 && this.levels.voice > 0;
    const sfx = this.levels.master > 0 && this.levels.sfx > 0;
    for (const [group, { cue, gain, pan }] of nearest) {
      const volume = TIMING[group].gain * gain;
      if (group === "trained") {
        if (!sfx) continue;
        this.score.signal(mix, this.civ, this.time, volume);
      } else {
        if (!voice || mix.ctx.currentTime < this.lastVoiceEnd + 2 || gain < .3) continue;
        this.playVoice("shaman", "command", cue.slot, "heal", volume, pan);
      }
      this.last.set(group, mix.ctx.currentTime);
    }
    this.sync();
  }

  private prepareVisibleUnitAudio(mix:HearthMix,snapshot:RenderSnapshot):void {
    // One small ID list, reused per visible native snapshot; no per-actor
    // strings or audio allocations for thousands of copies of one type.
    this.visibleTypes.clear();this.visibleAudioIds.length=0;
    for(const entity of snapshot.entities){
      if(this.visibleTypes.has(entity.typeIndex))continue;
      this.visibleTypes.add(entity.typeIndex);
      const id=this.catalog.unitIdByTypeIndex[entity.typeIndex];if(id)this.visibleAudioIds.push(id);
    }
    this.unitSfx.prepare(mix,this.visibleAudioIds);
  }

  private playWorldCues(mix:HearthMix,cues:readonly AudioCue[],tick:number):void {
    const voice = this.levels.master > 0 && this.levels.voice > 0;
    const sfx = this.levels.master > 0 && this.levels.sfx > 0;
    const spectacular=(c:AudioCue)=>this.spectacle.owns(c);
    const natural=(c:AudioCue)=>this.recordings.buffers.has("effects")&&naturalRoleCue(c);
    const owned=(c:AudioCue)=>spectacular(c)||ownsConfirmedDeath(c)||ownsConfirmedContact(c)||ownsConfirmedStatus(c)||(!natural(c)&&this.unitSfx.canSound(c));
    const legacyContact = cues.some(c=>!owned(c)&&c.era&&(c.group==="impact"||c.group==="hit"||c.group==="fall"));
    const spectacle = sfx && this.spectacle.play(mix,cues,this.camera,this.sonicBudget);
    const fighting=this.score.battle.inCombat(this.time);
    let village:string|false|undefined;
    if(sfx&&!fighting){
      const hasIndividual=cues.some(c=>!spectacular(c)&&!natural(c)&&this.unitSfx.canSound(c)&&c.at);
      village=this.village.play(mix,cues,this.camera,false,voice,owned,this.sonicBudget,hasIndividual?1:0);
    }
    const unique=sfx&&this.unitSfx.play(mix,cues,this.camera,this.sonicBudget,legacyContact,c=>spectacular(c)||natural(c));
    if(sfx&&fighting)village=this.village.play(mix,cues,this.camera,true,voice,owned,this.sonicBudget);
    const combat = (sfx || voice) && this.combat.play(mix, cues, this.camera, tick, sfx, voice,owned);
    const later=sfx && this.catalog.eraProfiles && this.period.play(mix,cues,this.camera,owned,this.sonicBudget);
    this.lastCue = spectacle || unique || combat || later || village || this.lastCue;
  }

  updateAmbience(lookX: number, lookY: number, zoomTiles: number, snapshot: RenderSnapshot | undefined, yaw = 45): void {
    this.camera = { x: lookX, y: lookY, zoom: Math.min(78, Math.max(18, zoomTiles)), yaw };
    this.unitSfx.setListener(this.camera);
    const mix = this.ready();
    if (mix && snapshot && this.started) {
      this.score.updateLandscape(mix, this.camera, snapshot, this.catalog, this.time);
      this.cityAmbience.update(mix,this.camera,snapshot,this.catalog,this.time,this.score.battle.inCombat(this.time),!!(this.levels.sfx&&this.levels.master));
    }
  }

  /** Start the line after the first frame. Shader compilation and asset
   * decoding can keep a slower browser on its loading screen for seconds. */
  villageReady(): void {
    this.greet=true;
    this.sync();
  }

  startMatchAudio(): void {
    if (this.started || this.score.ended) return;
    this.started = true;
    void this.preload();
    this.sync();
  }

  mountOptions(host: HTMLElement): void {
    this.options ??= new AudioOptionsPanel({
      getLevels: () => this.getLevels(), setLevels: (levels) => this.setLevels(levels), onUi: kind => this.playUi(kind),
    });
    this.options.toggle(host);
  }

  bindHud(host: HTMLElement): void {
    host.addEventListener("pointerover", event => {
      if(event.pointerType!=="mouse"||!(event.target instanceof Element))return;
      const button=event.target.closest<HTMLButtonElement>("button");
      if(!button||button.disabled||button.getAttribute("aria-disabled")==="true"||
        (event.relatedTarget instanceof Node&&button.contains(event.relatedTarget)))return;
      this.playUi("hover");
    });
    host.addEventListener("click", event => {
      if(!(event.target instanceof Element))return;
      const button=event.target.closest<HTMLButtonElement>("button");
      if(!button)return;
      const kind=buttonFeedback(button.dataset.testid,button.disabled,button.getAttribute("aria-disabled"));
      if(kind)this.playUi(kind);
    });
  }

  preload(): Promise<void> {
    return this.recordings.preload(() => this.sync(), () => this.mix?.ctx);
  }

  private ready(): HearthMix | undefined {
    return this.isUnlocked && !this.paused && !this.score.ended ? this.mix : undefined;
  }

  private sync(): void {
    if (!this.mix || !this.isUnlocked) return;
    if (this.score.ended) return this.score.playEnding(this.mix);
    if (this.paused || !this.started) return;
    this.score.sync(this.mix, this.time, this.civ);
    if (this.pending && this.pending.expires <= performance.now()) this.pending = undefined;
    const elder=this.elder;
    if(elder && this.levels.master>0 && this.levels.voice>0) {
      const now=this.mix.ctx.currentTime;
      if(this.greet) {
        this.greet=false;
        if(this.time<8)elder.offer("opening",now);
      }
      if(!this.regionLoaded) {
        this.regionLoaded=true;
        void this.recordings.loadRegion(elder.region,this.mix.ctx,()=>this.sync());
      }
      if(!this.pending && this.recordings.buffers.has("elders")) {
        const cue=elder.take(now,this.lastVoiceEnd);
        if(cue && this.mix.start("elders","voice",{slice:cue.slice,gain:.81})) {
          this.lastCue="elder:"+elder.civId+":"+cue.kind;
          this.elderPlayingUntil=this.lastVoiceEnd=now+cue.slice[1];
          this.mix.duckFor(cue.slice[1]*.83);
        }
      }
    }
    if (this.pending && this.recordings.buffers.has("voices") && this.mix.ctx.currentTime >= this.responseAt(this.pending.cue)) {
      const { cue, expires } = this.pending;
      this.pending = undefined;
      if (expires > performance.now() && cue.voiceClass && cue.voiceKind) {
        this.playVoice(cue.voiceClass, cue.voiceKind, cue.slot, cue.action, 1, 0, cue.era);
      }
    }
  }

  async unlock(): Promise<void> {
    if (this.isUnlocked) return;
    try {
      if (!this.mix) {
        const Ctor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.mix = new HearthMix(new Ctor(), this.recordings, this.levels);
        this.mix.ctx.onstatechange = () => this.sync();
        if (this.paused) this.mix.setPaused(true);
      }
      this.interacted = true;
      if(this.levels.sfx&&this.levels.master){if(this.lastSnapshot)this.prepareVisibleUnitAudio(this.mix,this.lastSnapshot);this.spectacle.prepare(this.mix);}
      const ctx = this.mix.ctx;
      // Safari requires resume AND a synchronous start inside the trusted
      // pointer/key callback. Awaiting resume before start loses that gesture.
      const resuming = ctx.state === "running" ? undefined : ctx.resume();
      const source = ctx.createBufferSource();
      source.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      source.connect(ctx.destination);
      source.start(0);
      void this.preload();
      void this.recordings.resumeDecoding(ctx, () => this.sync());
      await resuming;
      this.sync();
    } catch {
      // The next actual gesture can retry a blocked or interrupted context.
    }
  }

  private bindUnlock(): void {
    const resume = (): void => {
      if (!this.isUnlocked && !document.hidden) void this.unlock();
    };
    for (const event of ["pointerdown", "touchend", "keydown", "click"]) {
      window.addEventListener(event, resume, { passive: true, capture: true });
    }
    const recover=():void=>{
      if(!this.interacted||document.hidden)return;
      this.recordings.allowRetry();
      void this.preload();
      if(!this.recordings.buffers.has("elders"))this.regionLoaded=false;
      this.sync();
    };
    document.addEventListener("visibilitychange", () => {
      if (!this.interacted) return;
      if (document.hidden) void this.mix?.ctx.suspend().catch(() => undefined);
      else {resume();recover();}
    });
    window.addEventListener("pageshow", () => { if (this.interacted) {resume();recover();} });
    window.addEventListener("online",recover);
  }
}
