import type { AudioCue } from "./observer";
import type { HearthMix,Playing } from "./mix";
import { audibleRadius,place,type Listener } from "./soundscape";
import {unitSonicProfile} from "./unitSonicProfiles";
import {recipeForCue,unitSonicOwns,renderSonicClip,SONIC_SAMPLE_RATE,type SonicStage,type SonicRecipe} from "./unitSonicSynth";
import {SonicBank,SonicRecipeQueue,type SonicSlice} from "./unitSonicBanks";
import {SONIC_BANK_ENCODE_GAIN} from "./unitSonicBankIndex";
export {recipeForCue,unitSonicOwns,renderSonicClip,SONIC_SAMPLE_RATE,sonicStage,recipeDuration,type SonicStage,type SonicRecipe} from "./unitSonicSynth";
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v));
const SR=SONIC_SAMPLE_RATE;
export const UNIT_SONIC_CACHE_BYTES=3*1024*1024;
export class SonicWindowBudget {
  private end=0; private used=0;
  available(now:number):number {if(now>=this.end){this.end=now+.09;this.used=0;}return Math.max(0,3-this.used);}
  take(now:number):boolean {if(!this.available(now))return false;this.used++;return true;}
}
const stageGain:Record<SonicStage,number>={release:.45,travel:.21,prep:.24,contact:.38,fall:.45,death:.43,role:.27,recovery:.25,response:.25,flight:.25};
const stageGap:Record<SonicStage,number>={release:.14,travel:.20,prep:.31,contact:.16,fall:.48,death:.42,role:.55,recovery:.60,response:.21,flight:.32};
function priority(s:SonicStage):number {return s==="fall"||s==="death"?4:s==="contact"?3:s==="release"?2:s==="role"||s==="recovery"?1:0;}
function lane(r:SonicRecipe):string {
  return r.stage+":"+(r.stage==="death"?r.id:r.stage==="contact"||r.stage==="fall"?r.surface??"body":r.stage==="travel"?r.profile[1]:r.stage==="role"?r.profile[6]:r.profile[0]);
}
interface Choice { cue:AudioCue; recipe:SonicRecipe; gain:number; pan:number; score:number; priority:number; key:string }
export class UnitSfx {
  private readonly cache=new Map<string,AudioBuffer>();private bytes=0;
  private readonly next=new Map<string,number>();private serial=0;private responseAt=-Infinity;
  private flightAt=-Infinity;
  get cacheBytes():number{return this.bytes;}
  get cacheClips():number{return this.cache.size;}
  private readonly bank=new SonicBank();
  private queue:SonicRecipeQueue|undefined;
  private readonly browser=typeof window!=="undefined"&&typeof document!=="undefined";
  private key(r:SonicRecipe):string {
    return `${r.id}|${r.stage}|${r.sourceId??""}|${r.contact??""}|${r.surface??""}|${r.resource??""}|${r.workAge??0}|${r.variant}|${r.deathOnly?1:0}`;
  }
  private store(mix:HearthMix,k:string,data:Float32Array):AudioBuffer {
    const bytes=data.byteLength;
    while(this.bytes+bytes>UNIT_SONIC_CACHE_BYTES&&this.cache.size){const entry=this.cache.entries().next().value!;this.cache.delete(entry[0]);this.bytes-=entry[1].getChannelData(0).byteLength;}
    const b=mix.ctx.createBuffer(1,data.length,SR);b.getChannelData(0).set(data);this.cache.set(k,b);this.bytes+=bytes;return b;
  }
  private clip(mix:HearthMix,r:SonicRecipe):AudioBuffer|undefined {
    const k=this.key(r),existing=this.cache.get(k);
    if(existing){this.cache.delete(k);this.cache.set(k,existing);return existing;}
    // Browser main thread never synthesizes a cold clip. Play pre-baked
    // authored exact identity today; synthesize the contextual variation in
    // a dedicated worker and cache for a subsequent genuine event.
    if(!this.browser)return this.store(mix,k,renderSonicClip(r));
    this.queue??=new SonicRecipeQueue((key,data)=>{if(!this.cache.has(key))this.store(mix,key,data);});
    this.queue.request(k,r);
    return;
  }
  prepare(mix:HearthMix,ids:readonly string[]):void {
    if(this.browser)this.bank.prepare(mix.ctx,ids);
  }
  canSound(cue:AudioCue):boolean {
    if(!unitSonicOwns(cue))return false;
    if(!this.browser)return true;
    const r=recipeForCue(cue,0)!;
    return this.cache.has(this.key(r))||this.bank.has(r);
  }
  private playback(mix:HearthMix,r:SonicRecipe,params:Parameters<HearthMix["playBuffer"]>[2]):Playing|undefined {
    const b=this.clip(mix,r);
    if(b)return mix.playBuffer(b,"sfx",params);
    const existing=this.cache.get(this.key({...r,variant:0}));
    if(existing)return mix.playBuffer(existing,"sfx",{...params,rate:(params.rate??1)*(r.variant===1?.975:r.variant===2?1.026:1)});
    const part:SonicSlice|undefined=this.bank.slice(mix.ctx,r);
    if(part)return mix.playBuffer(part.buffer,"sfx",{...params,gain:params.gain/SONIC_BANK_ENCODE_GAIN,slice:part.slice,rate:(params.rate??1)*(r.variant===1?.975:r.variant===2?1.026:1)},part.padding);
    return;
  }
  reset():void {
    this.queue?.dispose();this.queue=undefined;
    this.cache.clear();this.bytes=0;this.next.clear();this.serial=0;this.responseAt=-Infinity;this.flightAt=-Infinity;
  }
  acknowledge(mix:HearthMix,cue:AudioCue):string|undefined {
    const id=cue.unitId,profile=unitSonicProfile(id);if(!id||!profile||mix.ctx.currentTime<this.responseAt)return;
    // Local confirmation only. Quiet character/equipment tactile sound; no
    // world effect, synthetic speech, hidden-actor reveal or new game action.
    const r:SonicRecipe={id,profile,stage:"response",variant:this.serial++%3};
    const result=this.playback(mix,r,{gain:.19,rate:cue.voiceKind==="select"?1:cue.action==="hold"?.89:1.04,delay:.045});
    if(this.browser&&!result)return;
    this.responseAt=mix.ctx.currentTime+.22;return `unit:${id}:response`;
  }
  play(mix:HearthMix,cues:readonly AudioCue[],camera:Listener|undefined,budget:SonicWindowBudget,legacyContact=false,excluded:(cue:AudioCue)=>boolean=()=>false):string|undefined {
    const now=mix.ctx.currentTime;let capacity=budget.available(now);if(!capacity)return;
    const best=new Map<string,Choice>();
    const reachSq=camera?audibleRadius(camera)**2:Infinity;
    for(const cue of cues){
      const separateDeath=excluded(cue)&&cue.group==="fall"&&!!cue.confirmedLoss&&!!cue.unitId&&!cue.structure;
      if(!cue.at||(excluded(cue)&&!separateDeath)||!unitSonicOwns(cue))continue;
      if(camera&&(cue.at.x-camera.x)**2+(cue.at.y-camera.y)**2>=reachSq)continue;
      if(this.browser){const probe=recipeForCue(cue,0)!;this.bank.prepareRecipe(mix.ctx,probe);if(!this.canSound(cue))continue;}
      const base=recipeForCue(cue,0)!;
      const r=separateDeath?{id:base.id,profile:base.profile,stage:"death" as const,variant:0,deathOnly:true}:base;
      const k=lane(r);if(now<(this.next.get(k)??0))continue;
      const pos=camera?place(camera,cue.at):{gain:1,pan:0};if(pos.gain<.075)continue;
      const score=pos.gain*stageGain[r.stage];const prev=best.get(k);
      if(!prev||score>prev.score)best.set(k,{cue,recipe:r,...pos,score,priority:priority(r.stage),key:k});
    }
    if(!best.size)return;
    // Preserve a slot for a visible structure/field event. All new and old
    // period effects share the same 3-per-window audio-clock budget.
    const ordered=[...best.values()].sort((a,b)=>b.priority-a.priority||b.score-a.score);
    if(legacyContact)capacity=Math.max(0,capacity-1);
    if(ordered[0]!.priority===0)capacity=Math.min(capacity,1);
    let heard:string|undefined;
    for(const c of ordered){
      if(!capacity||!budget.take(now))break;capacity--;
      const r={...c.recipe,variant:this.serial++%3};
      const rate=.975+((this.serial%5)-2)*.012;
      const weight=c.cue.damageFraction!==undefined?.86+Math.min(.25,c.cue.damageFraction*1.3):1;
      const gain=c.gain*stageGain[r.stage]*weight*(r.stage==="death"?(.82+.24*r.profile[3])*(r.deathOnly?.48:1):1);
      this.playback(mix,r,{gain,rate,pan:c.pan,proximity:c.gain,...(r.deathOnly?{delay:.12}:{})});
      this.next.set(c.key,now+stageGap[r.stage]);heard??=`unit:${r.id}:${r.stage}`;
      // The only explicit projectile flight stream is native and visible
      // at both ends. Preserve its one continuous audible pass, not an
      // invented receiver hit; contact still needs a native observed loss.
      if(r.stage==="release"&&c.cue.flight&&c.cue.flightTo&&now>=this.flightAt&&capacity>0&&budget.take(now)){
        capacity--;const f={...r,stage:"flight" as const};const dur=(c.cue.flight.due-c.cue.flight.tick)/20;
        const played=this.playback(mix,f,{gain:c.gain*.21,rate:clamp(.31/Math.max(.09,dur),.58,2),pan:c.pan,proximity:c.gain,delay:.012});
        if(played?.pan&&camera){const end=place(camera,c.cue.flightTo);played.pan.pan.setValueAtTime(c.pan,now);played.pan.pan.linearRampToValueAtTime(end.pan,now+Math.max(.06,dur));}
        this.flightAt=now+.32;
      }
    }
    return heard;
  }
}
