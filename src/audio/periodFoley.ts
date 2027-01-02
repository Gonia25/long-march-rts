import type { SonicWindowBudget } from "./unitSonicAudio";
import type { EraProfile } from "../sim/data/presentation";
import { CONTACT } from "./contact";
import { EFFECTS } from "./recordings";
import type { HearthMix } from "./mix";
import type { AudioCue } from "./observer";
import { place, type Listener } from "./soundscape";

/** Short, original mechanical transients for the later roster. The
 * parameters are duration, audio-clock gap and mix trim, in that order.
 * Only families actually heard in a match allocate a buffer. */
const family = {
  blade: [.28, .14, .39], bow: [.19, .14, .39], siege: [.46, .31, .42],
  rifle: [.33, .115, .4], shell: [.62, .32, .49], beam: [.36, .17, .3],
  pulse: [.23, .13, .34], armor: [.23, .16, .27], wreck: [.61, .49, .38],
  hoof: [.23, .23, .28], motor: [.48, .4, .13], wake: [.55, .52, .14],
  turbine: [.54, .43, .12], servo: [.24, .23, .26],
  tread: [.59, .39, .17], prop: [.61, .4, .14], rotor: [.61, .43, .16],
  canvas: [.62, .52, .16], screw: [.63, .48, .16], hover: [.52, .36, .12],
  thrust: [.24, .15, .43], latch: [.26, .15, .39], powder: [.46, .22, .42],
  phase: [.56, .26, .35], cast: [.31, .46, .19], restore: [.38, 2.8, .2],
  breech: [.35, .13, .39], launch: [.49, .24, .38], gust: [.73, .55, .28],
  chip: [.28, .19, .32], spall: [.32, .19, .33], rubble: [.79, .64, .45],
  ping: [.19, .16, .26], barrier: [.28, .16, .29], discharge: [.60, .51, .38],
  radio: [.122, .16, .26], link: [.158, .16, .27],
} as const;
type Sound = keyof typeof family;

function sound(cue: AudioCue, era: EraProfile): Sound | undefined {
  switch(cue.group) {
    case "impact":
      if (cue.structure) {
        // Only confirmed, visible tower fire. Passive structures and
        // area damage never supply an inferred weapon or target.
        switch (cue.contact) {
          case "arrow": return "bow";
          case "rifle": return "rifle";
          case "aa": return "breech";
          case "burst": case "shell": return "shell";
          case "rocket": return "launch";
          case "energy": return "phase";
          default: return;
        }
      }
      // Only a fog-filtered field event can supply the area texture.
      switch (cue.field) {
        case "gale": case "blight": case "ashfall": return "gust";
        case "gravity": case "flare": return "phase";
      }
      switch(era.strike) {
        case "none": case "heal": case "arc": return;
        case "blade": return era.age >= 13 ? "pulse" :
          cue.model === "spear" || cue.model === "scout" || cue.model === "assassin" ? "thrust" : "blade";
        case "bow": return cue.model === "crossbow" ? "latch" : "bow";
        case "rifle":
          if (era.age < 9) return "powder";
          return cue.model === "carriage" || cue.model === "heavy" || cue.model === "truck" ? "breech" : "rifle";
        case "shell":
          switch (cue.model) {
            case "prop": return era.range > 2 ? "breech" : "shell";
            case "marksman": case "leader": case "heavy": return "breech";
            case "jet": case "rotor": case "launcher": case "sub": case "longarm": return "launch";
            default: return "shell";
          }
        case "beam": return era.age >= 16 && (era.machine || era.range > 12) ? "phase" : "beam";
        default: return era.strike;
      }
    case "cast": return "cast";
    case "care": return "restore";
    case "fall":
      if (cue.surface === "energy") return "discharge";
      if (cue.surface === "stone" || cue.surface === "concrete") return "rubble";
      return "wreck";
    case "hit":
      if (cue.surface === "energy") return "barrier";
      if (cue.surface === "stone") return "chip";
      if (cue.surface === "concrete") return "spall";
      switch (cue.contact) {
        case "rifle": case "aa": case "powder": case "arrow": case "pierce": return "ping";
        default: return "armor";
      }
    case "step":
      switch (cue.model) {
        case "drone": case "hover": case "avatar": return "hover";
        case "shooter": if (era.travel === "fly") return "hover"; break;
        case "balloon": return "canvas";
        case "prop": case "rotor": return cue.model;
        case "steamer": case "warship": case "carrier": case "sub": return "screw";
        case "armor": return "tread";
        case "truck": return "motor";
        // Some commander suits have heavy armour, but their models walk.
        case "leader": case "healer": case "walker": return "servo";
      }
      switch (era.travel) {
        case "horse": return "hoof";
        case "foot": return era.machine ? "servo" : undefined;
        case "wake": return "wake";
        case "fly": case "hover": return "turbine";
        case "wheel": case "track": return "motor";
      }
  }
}

const hz=22050;
const tau=Math.PI*2;
// A damped resonator plus a filtered, irregular noise burst. No oscillator
// graph, media downloads or running voices between simulation events.
function transient(ctx: AudioContext, key: Sound): AudioBuffer {
  const buffer=ctx.createBuffer(1,Math.floor(hz*family[key][0]),hz);
  const out=buffer.getChannelData(0);
  let seed=173521,low=0,mid=0;
  let t = 0;
  const tone=(f:number)=>Math.sin(t*tau*f);
  // Integrate an exponential frequency fall. Pitch stays positive
  // through the tail of each hit, even with playback-rate variation.
  const drop=(end:number,sweep:number,decay:number)=>
    Math.sin(tau*(end*t+sweep*(1-Math.exp(-t*decay))/decay));
  const echo=(at:number,rate:number)=>t>at?Math.exp((at-t)*rate):0;
  for(let i=0;i<out.length;i++){
    t=i/hz;
    seed=(Math.imul(seed,1664525)+1013904223)|0;
    const white=seed/2147483648;
    low+=.054*(white-low);
    mid+=.37*(white-mid);
    const high=white-mid;
    const snap=Math.exp(-55*t);
    let v=0;
    switch(key){
      case "radio": case "link": {
        // Press and release of the talk switch. A quick carrier sweep
        // accompanies the contact in post-radio equipment.
        const tap = snap + .73 * echo(.058, 92);
        v = key === "radio" ? (.45 * high + .62 * mid) * tap + low * Math.exp(-19 * t) :
          (.31 * drop(1120, -670, 42) + .17 * mid) * tap;
        break;
      }
      case "cast": case "restore": {
        const swell = Math.sin(Math.PI * i / out.length);
        v = (.73 * mid + .44 * low + (key === "restore" ? .19 * drop(730, -430, 8) :
          .17 * drop(123, 540, 11))) * swell * swell;
        break;
      }
      case "gust": {
        const wind = Math.sin(Math.PI * i / out.length);
        v = (1.67 * low + .63 * mid + .17 * high) * wind * (.69 + .18 * tone(4) + .21 * tone(9));
        break;
      }
      case "breech":
        // One report and a smaller metallic return, never extra shots.
        v = (.73 * high + .84 * mid) * snap + .51 * drop(86, 257, 62) * Math.exp(-27 * t) +
          1.21 * low * Math.exp(-10 * t) + (.16 * tone(1173) + .37 * mid) * echo(.067, 36);
        break;
      case "launch":
        v = (.49 * high + .66 * mid) * snap + .44 * drop(78, 162, 34) * Math.exp(-17 * t) +
          (1.44 * low + .64 * mid + .07 * drop(173, 522, 6)) * Math.min(1, t * 9) * Math.exp(-5.3 * t);
        break;
      case "thrust":
        v=(.78*mid+.32*high)*snap+.38*drop(119,241,50)*Math.exp(-33*t)+.64*low*echo(.041,36);
        break;
      case "latch":
        v=(.52*mid+.47*high)*(snap+.55*echo(.035,75))+
          (.23*tone(708)+.32*drop(136,252,31))*Math.exp(-27*t);
        break;
      case "powder":
        v=.69*high*snap+.46*drop(77,244,48)*Math.exp(-25*t)+
          (1.45*low+.44*mid)*(Math.exp(-9*t)+.36*echo(.094,10));
        break;
      case "phase":
        v=(.22*drop(138,1380,14)+.26*drop(84,487,16)+.54*mid)*Math.exp(-8*t)+
          (.20*drop(590,-443,5)+.78*low)*echo(.068,8);
        break;
      case "blade":
        v=(.68*high+.42*mid)*snap+(.18*tone(1556)+.14*tone(2359)+.09*tone(3149))*Math.exp(-18*t)+
          (.24*drop(158,109,30)+.49*low)*Math.exp(-26*t);
        break;
      case "bow":
        v=.42*high*Math.exp(-70*t)+(.26*drop(210,390,33)+.46*mid)*Math.exp(-25*t);
        break;
      case "rifle":
        v=.97*high*Math.exp(-100*t)+(.48*drop(96,470,65)+.92*mid)*Math.exp(-41*t)+
          low*(1.3*Math.exp(-11*t)+.45*echo(.063,24)+.34*echo(.104,26));
        break;
      case "siege": case "shell": case "wreck":{
        const heavy=key!=="siege";
        v=(heavy?.85:.32)*high*snap+.62*drop(heavy?52:84,heavy?220:107,34)*Math.exp(-15*t)+
          low*(2.25*Math.exp(-6.6*t)+.84*echo(.101,13))+
          mid*(.9*Math.exp(-27*t)+(key==="wreck"?.65:.24)*echo(.18,17));
        break;
      }
      case "beam": case "pulse":{
        const long=key==="beam";
        v=(.13*high+.34*drop(long?275:96,long?1770:620,long?19:37)+
          .12*drop(145,781,24)+.29*mid)*Math.exp(-(long?10:19)*t);
        break;
      }
      case "ping":
        // Short, bright glancing contact with an inharmonic plate ring.
        v=.69*high*snap+(.18*drop(763,517,68)+.14*tone(1831)+.26*mid)*Math.exp(-24*t);
        break;
      case "chip": case "spall": {
        // A stone chip skips twice. Concrete sheds a lower powdery tail.
        const hard=key==="chip";
        v=(.71*high+.37*drop(hard?257:142,252,54))*snap+
          (.68*mid+1.23*low)*Math.exp(-(hard?28:17)*t)+
          (hard?.61*high+.28*mid:.17*high+.91*mid)*(.67*echo(.041,70)+.51*echo(.093,65)+.26*echo(.141,57));
        break;
      }
      case "rubble":
        v=(.61*mid+.32*drop(73,98,22))*Math.exp(-12*t)+
          low*(1.9*Math.exp(-5*t)+1.4*echo(.114,13)+.67*echo(.273,11))+
          (.33*high+.53*mid)*(snap+echo(.063,33)+.88*echo(.146,24)+.57*echo(.247,16)+.34*echo(.4,18)+.21*echo(.528,27));
        break;
      case "barrier":
        v=.39*high*snap+(.23*drop(218,720,26)+.17*drop(319,1060,23)+.34*mid)*Math.exp(-16*t);
        break;
      case "discharge":
        v=(.23*drop(73,608,8)+.22*drop(109,930,9)+.52*mid)*Math.exp(-7*t)+
          1.15*low*echo(.15,8)+.31*high*(snap+.41*echo(.098,31));
        break;
      case "armor":
        v=.71*mid*snap+(.23*tone(439)+.18*tone(1245)+.51*low)*Math.exp(-25*t);
        break;
      case "hoof":
        v=(.39*tone(143)+.89*mid+.35*high)*(Math.exp(-42*t)+.75*echo(.099,43));
        break;
      case "servo":
        v=(.5*drop(92,118,36)+.7*low+.25*mid)*Math.exp(-25*t)+
          .16*drop(920,620,26)*Math.exp(-43*t);
        break;
      case "prop": case "rotor": case "tread": case "screw": case "hover": case "canvas": {
        // Short overlapping beds, clocked by distance. They decay by
        // themselves if the actor stops or disappears in fog.
        const blade = key === "rotor" ? 11 : key === "prop" ? 28 : 18;
        const beat = (.5 + .5 * tone(blade)) ** 4;
        const env = Math.min(1, t * 17, (family[key][0] - t) * 5.2);
        if (key === "prop" || key === "rotor") {
          const rpm = key === "prop" ? 93 : 54;
          v = (.87 * low + .36 * mid + .19 * tone(rpm)) * (.56 + .75 * beat) + .09 * tone(rpm * 2.06);
        } else if (key === "tread") {
          v = .17 * tone(61) + .14 * tone(115) + .9 * low + (.52 * mid + .17 * high) * beat;
        } else if (key === "screw") {
          v = (1.2 * low + .51 * mid) * (.8 + .29 * tone(5)) + .15 * tone(76) * (.8 + beat);
        } else if (key === "canvas") {
          v = (1.35 * low + .63 * mid) * (.44 + .21 * tone(7) + .17 * tone(17)) + .31 * high * echo(.19, 38);
        } else v = .16 * drop(188, 69, 7) + .12 * drop(378, 137, 7) + .75 * low + .35 * mid;
        v *= env;
        break;
      }
      case "wake": case "motor": case "turbine":{
        const bed=key==="wake"?1.12*mid+.5*low:key==="motor"?
          .22*tone(63)+.16*tone(122)+1.05*low+.16*mid*(1+tone(15)):
          .12*drop(285,85,3)+.7*mid+low;
        v=bed*Math.sin(Math.PI*i/out.length);
        break;
      }
    }
    out[i]=Math.max(-.92,Math.min(.92,v))*Math.min(1,i/7,(out.length-1-i)/300);
  }
  return buffer;
}

export class PeriodFoley {
  private readonly clips=new Map<Sound,AudioBuffer>();
  private readonly ready=new Map<Sound,number>();
  private serial=0;
  private windowEnd = 0;
  private used = 0;
  private responseAt = 0;
  private detailAt = 0;

  private clip(mix: HearthMix, key: Sound): AudioBuffer {
    let clip = this.clips.get(key);
    if (!clip) this.clips.set(key, clip = transient(mix.ctx, key));
    return clip;
  }

  /** A local command response never creates a world event or schedules a
   * shot. A unit with no crew can still acknowledge a change of orders. */
  acknowledge(mix: HearthMix, cue: AudioCue): string | undefined {
    const now = mix.ctx.currentTime;
    if (!cue.era || cue.era.age < 10 || now < this.responseAt) return;
    const key = cue.era.age >= 13 ? "link" : "radio";
    const rate = cue.voiceKind === "select" ? 1 : cue.action === "attack" ? 1.32 : cue.action === "hold" ? .74 : 1.14;
    mix.playBuffer(this.clip(mix, key), "sfx", { gain: family[key][2], rate, delay: .063 });
    this.responseAt = now + family[key][1];
    return "period:" + key;
  }

  private speed(key: Sound, cue: AudioCue): number {
    if (key === "armor" || key === "ping" || key === "wreck") {
      if (cue.surface === "sub") return .68;
      if (cue.era?.travel === "wake" || cue.structure) return .75;
      if (cue.era?.travel === "fly") return 1.16;
    }
    if (key === "rubble" && cue.surface === "concrete") return .78;
    if (key === "chip" || key === "spall" || key === "barrier") {
      if (cue.contact === "shell" || cue.contact === "ram" || cue.contact === "stone") return .81;
      if (cue.contact === "arrow" || cue.contact === "rifle") return 1.22;
    }
    if (key === "gust") return cue.field === "blight" ? .67 : cue.field === "ashfall" ? 1.45 : 1;
    if (cue.model === "sub") return .73;
    if (cue.model === "walker" && key === "servo") return .72;
    if (cue.model === "axe" && key === "blade") return .75;
    if (cue.model === "prop" && key === "breech") return 1.22;
    return 1;
  }

  play(mix: HearthMix, cues: readonly AudioCue[], camera: Listener | undefined, owned:(cue:AudioCue)=>boolean=()=>false, budget?:SonicWindowBudget): string | undefined {
    const now = mix.ctx.currentTime;
    // The sim sends a tick every 50 ms. The old 52 ms global cooldown
    // could swallow an attack one tick after a step. Keep one slot free
    // for combat during travel, even when several packets arrive at once.
    if (now >= this.windowEnd) {
      this.windowEnd = now + .09;
      this.used = 0;
    }
    if (this.used >= 3) return;
    let best: Map<Sound, { cue: AudioCue; distanceSq: number; gain: number; pan: number; rank: number; priority: number }> | undefined;
    for (const cue of cues) {
      if (owned(cue)||!cue.era || !cue.at || (cue.group === "step" && this.used >= 2)) continue;
      const key = sound(cue, cue.era);
      if (!key || now < (this.ready.get(key) ?? 0)) continue;
      // Distance alone ranks sources within a family. Only contenders
      // need a pan calculation, gain curve or an allocated placement.
      const distanceSq = camera ? (cue.at.x - camera.x) ** 2 + (cue.at.y - camera.y) ** 2 : 0;
      if (distanceSq >= (best?.get(key)?.distanceSq ?? Infinity)) continue;
      const {gain, pan} = camera ? place(camera, cue.at) : {gain: 1, pan: 0};
      if (gain < .085) continue;
      const priority = cue.group === "step" ? 0 : cue.group === "impact" || cue.group === "fall" ? 2 : 1;
      (best ??= new Map()).set(key, {cue, distanceSq, gain, pan, rank: gain * family[key][2], priority});
    }
    if (!best) return;
    let heard: string | undefined;
    const ordered = [...best].sort((a,b) => b[1].priority - a[1].priority || b[1].rank - a[1].rank);
    const cap = ordered[0]![1].priority === 2 ? 3 : 2;
    for (const [key, {cue, gain, pan}] of ordered) {
      if (this.used >= cap || (budget && !budget.take(now))) break;
      const rate = .935 + ((this.serial++ * 43) % 17) * .008;
      const spatial = { pan, proximity: gain };
      if (key === "restore" && (cue.workAge ?? cue.era!.age) < 13) {
        // Cloth and a leather bag for an early medic, instead of a scanner.
        const take = this.serial % 2 ? EFFECTS.berry_rustle_1 : EFFECTS.berry_rustle_2;
        if (mix.start("effects", "sfx", {slice: take, gain: gain * .36, rate: rate * 1.25, ...spatial})) {
          this.ready.set(key, now + family[key][1]);
          this.used++;
          heard ??= "period:care";
          continue;
        }
      }
      const speed = this.speed(key, cue);
      const weight = cue.group === "hit" && cue.damageFraction !== undefined ?
        .84 + Math.min(.25, cue.damageFraction * 1.7) : 1;
      mix.playBuffer(this.clip(mix, key), "sfx", {gain: gain * family[key][2] * weight, rate: rate * speed, ...spatial});
      // One close detail for the entire clash. No extra emitters for a
      // volley, distant actors or unconfirmed destinations.
      if (gain > .30 && now >= this.detailAt && (cue.group === "hit" || cue.group === "fall") &&
          (cue.surface === "metalHull" || cue.surface === "sub")) {
        const sunk = cue.group === "fall";
        mix.start("effects", "sfx", {slice: sunk ? EFFECTS.water_scoop_2 : EFFECTS.water_scoop,
          gain: gain * (sunk ? .47 : .28), rate: rate * (sunk ? .77 : 1.42), delay: sunk ? .16 : .047, ...spatial});
        this.detailAt = now + .55;
      } else if (gain > .30 && now >= this.detailAt && cue.group === "impact") {
        if (key === "blade" || key === "thrust") {
          mix.start("contact", "sfx", {slice: this.serial % 2 ? CONTACT.swing_1 : CONTACT.swing_2,
            gain: gain * .39, rate: rate * 1.25, ...spatial});
          this.detailAt = now + .26;
        } else if (key === "siege" && cue.model === "cart") {
          mix.start("contact", "sfx", {slice: this.serial % 2 ? CONTACT.siege_1 : CONTACT.siege_2,
            gain: gain * .56, rate, ...spatial});
          this.detailAt = now + .48;
        } else if (key === "bow" || key === "latch") {
          mix.start("contact", "sfx", {slice: this.serial % 2 ? CONTACT.pass_1 : CONTACT.pass_2,
            gain: gain * .33, rate: rate * 1.44, delay: .025, ...spatial});
          this.detailAt = now + .32;
        }
      }
      this.ready.set(key, now + family[key][1]);
      this.used++;
      heard ??= "period:" + key;
    }
    return heard;
  }
}
