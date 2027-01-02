import type {AudioCue} from "./observer";
import type {HearthMix,Playing} from "./mix";
import {place,type Listener} from "./soundscape";
import type {SonicWindowBudget} from "./unitSonicAudio";
import {SPECTACLE_RATE,type SpectacleArt} from "./spectacleSonicSynth";
import {SPECTACLE_BANK_SECONDS,SPECTACLE_HEADROOM,SPECTACLE_PADDED_SECONDS,SPECTACLE_SLICES} from "./spectacleSonicIndex";

/** Recognize only the existing visible native presentation authority.
 * Source release is a cosmetic accent; a contact never comes from
 * cooldown, trajectory guesses or target visibility guesses. */
export function spectacleArt(c:AudioCue):SpectacleArt|undefined {
 if(c.group==="impact"&&c.field==="warhead")return "silo";
 if(c.group==="impact"&&c.field==="flare")return "solar";
 if(c.group==="impact"&&!c.field&&!c.structure){
  if(c.unitId==="stealth_bomber")return "stealth-release";
  if(c.unitId==="orbital_bomber")return "orbital-release";
 }
 if(c.group==="cast"&&c.unitId==="singularity_harbinger")return "harbinger-cast";
 if(c.group==="hit"||c.group==="fall"){
  if(c.sourceUnitId==="stealth_bomber")return "stealth-contact";
  if(c.sourceUnitId==="orbital_bomber")return "orbital-contact";
 }
}
const priority:Readonly<Record<SpectacleArt,number>>={silo:4,solar:3,"orbital-contact":2,"stealth-contact":2,"stealth-release":1,"orbital-release":1,"harbinger-cast":1};
const level:Readonly<Record<SpectacleArt,number>>={silo:.40,solar:.37,"orbital-contact":.39,"stealth-contact":.36,"stealth-release":.24,"orbital-release":.25,"harbinger-cast":.24};
const gap:Readonly<Record<SpectacleArt,number>>={silo:2.9,solar:2.2,"orbital-contact":1.4,"stealth-contact":1.15,"stealth-release":.32,"orbital-release":.40,"harbinger-cast":.42};
type Choice={key:SpectacleArt;gain:number;pan:number;rank:number};
/** One long continuous source and at most one short accent per shared
 * native audio-window. The original score/mixer levels are never reset or
 * overridden, and a tail can never emit a new impact. */
export class SpectacleFoley {
 private buffer:AudioBuffer|undefined;
 private padding=0;
 private loading=false;
 private retryAt=0;
 private active:Playing|undefined;
 private activeUntil=0;
 private activePriority=0;
 private pending:(Choice&{expires:number})|undefined;
 private serial=0;
 private readonly next=new Map<SpectacleArt,number>();
 constructor(buffer?:AudioBuffer){if(buffer)this.attach(buffer);}
 private attach(buffer:AudioBuffer):void {
  this.buffer=buffer;
  this.padding=Math.abs(buffer.duration-SPECTACLE_PADDED_SECONDS)<.003?1105/SPECTACLE_RATE:0;
 }
 get online():boolean{return !!this.buffer;}
 prepare(mix:HearthMix):void {
  if(this.buffer||this.loading||this.retryAt>Date.now()||typeof window==="undefined")return;
  this.loading=true;void this.load(mix.ctx).finally(()=>{this.loading=false;});
 }
 private async load(ctx:AudioContext):Promise<void> {
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
   const r=await fetch(import.meta.env.BASE_URL+"assets/age1/audio/hearth/spectacle-sonic-v1.mp3",{signal:controller.signal});
   if(!r.ok)throw Error("cinematic sound bank unavailable");
   const encoded=await r.arrayBuffer();
   let data:AudioBuffer;
   try{data=await new OfflineAudioContext(1,1,SPECTACLE_RATE).decodeAudioData(encoded.slice(0));}
   catch{data=await ctx.decodeAudioData(encoded);}
   if(Math.abs(data.duration-SPECTACLE_BANK_SECONDS)>.12)throw Error("unexpected original sound bank length");
   this.attach(data);
  }catch{this.retryAt=Date.now()+15000;}
  finally{clearTimeout(timer);}
 }
 owns(cue:AudioCue):boolean{return !!this.buffer&&!!spectacleArt(cue);}
 play(mix:HearthMix,cues:readonly AudioCue[],camera:Listener|undefined,budget:SonicWindowBudget):string|undefined {
  const buffer=this.buffer;
  if(!buffer){if(cues.some(c=>!!spectacleArt(c)))this.prepare(mix);return;}
  const now=mix.ctx.currentTime;
  const capacity=budget.available(now);
  if(this.pending&&now>this.pending.expires)this.pending=undefined;
  if(now>=this.activeUntil){this.active=undefined;this.activePriority=0;}
  let long:Choice|undefined=this.pending,short:Choice|undefined;
  if(long&&this.active&&priority[long.key]<=this.activePriority){this.pending=undefined;long=undefined;}
  for(const cue of cues){
   const key=spectacleArt(cue);if(!key||!cue.at||now<(this.next.get(key)??0))continue;
   const p=camera?place(camera,cue.at):{gain:1,pan:0};
   if(p.gain<.075)continue;
   const rank=p.gain*level[key],q={key,...p,rank};
   if(priority[key]>1){
    if(this.active&&now<this.activeUntil&&priority[key]<=this.activePriority)continue;
    if(!long||priority[key]>priority[long.key]||(priority[key]===priority[long.key]&&rank>long.rank))long=q;
   }else if(!short||rank>short.rank)short=q;
  }
  let heard:string|undefined;
  // An actual rare event must not disappear merely because ordinary calls
  // filled the previous 90ms window. Keep at most one already observed
  // long cue for at most 105ms, preserving shared capacity and not creating
  // any new native event. Never replay a stale or paused-match cue.
  if(!capacity){if(long&&long!==this.pending)this.pending={...long,expires:now+.105};return;}
  if(long&&budget.take(now)){
   this.pending=undefined;
   const key=long.key,slice=SPECTACLE_SLICES[key+"|"+(this.serial++%3)]!;
   if(this.active)mix.stop(this.active,.18);
   this.active=mix.playBuffer(buffer,"sfx",{slice,gain:long.gain*level[key]/SPECTACLE_HEADROOM,pan:long.pan,proximity:long.gain},this.padding);
   this.activeUntil=now+slice[1];this.activePriority=priority[key];
   this.next.set(key,now+gap[key]);heard="spectacle:"+key;
  }
  if(short&&budget.take(now)){
   const key=short.key,slice=SPECTACLE_SLICES[key+"|"+(this.serial++%3)]!;
   // A local ornament at the source, lower than an actual confirmed
   // visual contact if the two native cues arrive in the same packet.
   mix.playBuffer(buffer,"sfx",{slice,gain:short.gain*level[key]*(long ? .72 : 1)/SPECTACLE_HEADROOM,pan:short.pan,proximity:short.gain},this.padding);
   this.next.set(key,now+gap[key]);heard??="spectacle:"+key;
  }
  return heard;
 }
 clearPending():void {this.pending=undefined;}
 reset():void {this.active=undefined;this.activeUntil=0;this.activePriority=0;this.pending=undefined;this.serial=0;this.next.clear();}
}
