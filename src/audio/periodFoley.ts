import type { EraProfile } from "../sim/data/presentation";
import type { HearthMix } from "./mix";
import type { AudioCue } from "./observer";
import { place, type Listener } from "./soundscape";

/** Short, original mechanical transients for the later roster. The
 * parameters are duration, audio-clock gap and mix trim, in that order.
 * Only families actually heard in a match allocate a buffer. */
const family = {
  blade: [.28, .14, .29], bow: [.19, .14, .25], siege: [.46, .31, .42],
  rifle: [.33, .115, .4], shell: [.62, .32, .49], beam: [.36, .17, .3],
  pulse: [.23, .13, .34], armor: [.23, .16, .27], wreck: [.61, .49, .38],
  hoof: [.23, .25, .22], motor: [.48, .4, .13], wake: [.55, .52, .14],
  turbine: [.54, .43, .12], servo: [.24, .24, .22],
} as const;
type Sound = keyof typeof family;

function sound(cue: AudioCue, era: EraProfile): Sound | undefined {
  switch(cue.group) {
    case "impact":
      switch(era.strike) {
        case "none": case "heal": return;
        case "arc": return "pulse";
        default: return era.strike;
      }
    case "fall": return "wreck";
    case "hit": return "armor";
    case "step":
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
  for(let i=0;i<out.length;i++){
    const t=i/hz;
    seed=(Math.imul(seed,1664525)+1013904223)|0;
    const white=seed/2147483648;
    low+=.054*(white-low);
    mid+=.37*(white-mid);
    const high=white-mid;
    const snap=Math.exp(-55*t);
    const tone=(f:number)=>Math.sin(t*tau*f);
    // Integrate an exponential frequency fall. Pitch stays positive
    // through the tail of each hit, even with playback-rate variation.
    const drop=(end:number,sweep:number,decay:number)=>
      Math.sin(tau*(end*t+sweep*(1-Math.exp(-t*decay))/decay));
    const echo=(at:number,rate:number)=>t>at?Math.exp((at-t)*rate):0;
    let v=0;
    switch(key){
      case "blade":
        v=(.68*high+.42*mid)*snap+(.18*tone(1556)+.14*tone(2359)+.09*tone(3149))*Math.exp(-18*t);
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
  private next=0;

  play(mix:HearthMix,cues:readonly AudioCue[],camera:Listener|undefined):string|undefined{
    const now=mix.ctx.currentTime;
    if(now<this.next)return;
    // Nearest audible source per family. A thousand on-screen riflemen
    // still use a single voice. Never spend the volley budget on engines.
    let best: Map<Sound,{gain:number;pan:number;rank:number;priority:number}>|undefined;
    for(const cue of cues){
      if(!cue.era || !cue.at)continue;
      const key=sound(cue,cue.era);
      if(!key || now<(this.ready.get(key)??0))continue;
      const {gain,pan}=camera?place(camera,cue.at):{gain:1,pan:0};
      if(gain<.085 || gain<=(best?.get(key)?.gain??0))continue;
      (best??=new Map()).set(key,{gain,pan,rank:gain*family[key][2],priority:cue.group==="step"?0:1});
    }
    if(!best)return;
    this.next=now+.052;
    let last:string|undefined;
    for(const [key,{gain,pan}] of [...best].sort((a,b)=>b[1].priority-a[1].priority || b[1].rank-a[1].rank).slice(0,3)){
      let clip=this.clips.get(key);
      if(!clip)this.clips.set(key,clip=transient(mix.ctx,key));
      const rate=.935+((this.serial++*43)%17)*.008;
      mix.playBuffer(clip,"sfx",{gain:gain*family[key][2],pan,rate,proximity:gain});
      this.ready.set(key,now+family[key][1]);
      last="period:"+key;
    }
    return last;
  }
}
