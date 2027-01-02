import type { AudioCue } from "./observer";
import type {Surface} from "../render/combatArt";
import type { HearthMix,Playing } from "./mix";
import { audibleRadius,place,type Listener } from "./soundscape";
import {unitSonicProfile} from "./unitSonicProfiles";
import {recipeForCue,unitSonicOwns,renderSonicClip,isStatusSoundActor,SONIC_SAMPLE_RATE,type SonicStage,type SonicRecipe} from "./unitSonicSynth";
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
const stageGain:Record<SonicStage,number>={release:.45,travel:.21,prep:.24,contact:.38,fall:.45,death:.43,role:.27,recovery:.25,response:.25,flight:.25,status:.26};
const stageGap:Record<SonicStage,number>={release:.14,travel:.20,prep:.31,contact:.16,fall:.48,death:.42,role:.55,recovery:.60,response:.21,flight:.32,status:.35};
function priority(s:SonicStage):number {return s==="fall"||s==="death"?4:s==="contact"?3:s==="release"||s==="status"?2:s==="role"||s==="recovery"?1:0;}
function lane(r:SonicRecipe):string {
  return r.stage+":"+(r.stage==="death"||r.stage==="status"?r.id:r.stage==="contact"?r.sourceId??r.surface??"body":r.stage==="fall"?r.surface??"body":r.stage==="travel"?r.profile[1]:r.stage==="role"?r.profile[6]:r.profile[0]);
}
type PlaybackParams=Parameters<HearthMix["playBuffer"]>[2];
type ColdEvent={id:string;stage:"death"|"contact"|"status";expires:number;params:PlaybackParams;budget:SonicWindowBudget;at:{x:number;y:number};cue?:AudioCue};
const COLD_DEATH_GRACE=.15;
export function ownsConfirmedDeath(cue:AudioCue):boolean{return cue.group==="fall"&&!!cue.confirmedLoss&&!cue.structure&&!!unitSonicProfile(cue.unitId);}
export function ownsConfirmedContact(cue:AudioCue):boolean{return cue.group==="hit"&&!!unitSonicProfile(cue.sourceUnitId);}
export function ownsConfirmedStatus(cue:AudioCue):boolean{return cue.group==="status"&&!!cue.confirmedStatus&&cue.unitId===cue.sourceUnitId&&isStatusSoundActor(cue.unitId);}
/** Modest receiver-specific EQ/texture weight for a loaded canonical source
 * clip while its exact contextual material waveform is being prepared. No
 * second node, simulated weapon mechanics, or fabricated source. */
const canonicalMaterial:Record<Surface,readonly[number,number,number]>={
  cloth:[2700,.985,.94],guard:[4200,1,1],mounted:[3400,.97,.99],wood:[5200,.96,1.02],woodHull:[4400,.94,1.02],
  stone:[7600,1.025,1.03],concrete:[6400,1,1.02],earth:[2400,.94,.96],water:[1650,.93,.97],sub:[950,.92,.98],
  air:[10000,1.02,.98],energy:[11000,1.03,1],armor:[9500,1.035,1],machine:[7200,.97,1.02],metalHull:[7800,.95,1.02],
};
export function sourceCanonicalColor(surface:Surface|undefined,proximity:number|undefined):{cutoff?:number;rate:number;gain:number}{
  if(!surface)return {rate:1,gain:1};const [hz,rate,gain]=canonicalMaterial[surface];
  const distance=proximity!==undefined&&proximity<.82?1500+proximity*proximity*15400:Infinity;
  return {cutoff:Math.min(hz,distance),rate,gain};
}
interface Choice { cue:AudioCue; recipe:SonicRecipe; gain:number; pan:number; score:number; priority:number; key:string }
export class UnitSfx {
  private readonly cache=new Map<string,AudioBuffer>();private bytes=0;
  private readonly next=new Map<string,number>();private serial=0;private responseAt=-Infinity;
  private flightAt=-Infinity;
  private readonly visiblePrepared=new Set<string>();
  private readonly warmDeaths:string[]=[];
  private readonly coldEvents=new Map<string,ColdEvent>();
  private listener:Listener|undefined;
  constructor(private readonly onColdCue?:(cue:string)=>void){}
  setListener(listener:Listener|undefined):void{this.listener=listener;}
  cancelColdDeaths():void{this.coldEvents.clear();}
  pruneColdContacts(stillVisible:(cue:AudioCue)=>boolean):void {
    for(const [k,p] of this.coldEvents)if(p.stage!=="death"&&p.cue&&!stillVisible(p.cue))this.coldEvents.delete(k);
  }
  private neutralDeath(id:string):SonicRecipe|undefined {
    const profile=unitSonicProfile(id);return profile?{id,profile,stage:"death",variant:0,deathOnly:true}:undefined;
  }
  private worker(mix:HearthMix):SonicRecipeQueue {
    return this.queue??=new SonicRecipeQueue((key,data)=>{
      const buffer=this.cache.get(key)??this.store(mix,key,data);
      const pending=this.coldEvents.get(key);this.coldEvents.delete(key);
      if(!pending||mix.ctx.state!=="running"||mix.ctx.currentTime>pending.expires)return;
      const pos=this.listener?place(this.listener,pending.at):{gain:1,pan:0};
      if(pos.gain<.075||!pending.budget.take(mix.ctx.currentTime))return;
      // Same already-confirmed event, one original ID-specific PCM clip,
      // short decode grace only, never queued after scene/mute/expiry.
      mix.playBuffer(buffer,"sfx",{...pending.params,pan:pos.pan,proximity:pos.gain,gain:pending.params.gain*Math.min(1,pos.gain/Math.max(.075,pending.params.proximity??1))});
      this.onColdCue?.(`unit:${pending.id}:${pending.stage}`);
    });
  }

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
    this.worker(mix).request(k,r);
    return;
  }
  prepare(mix:HearthMix,ids:readonly string[]):void {
    if(!this.browser)return;
    const novel:string[]=[];
    for(const id of ids){if(!unitSonicProfile(id)||this.visiblePrepared.has(id))continue;this.visiblePrepared.add(id);novel.push(id);this.warmDeaths.push(id);
      if(isStatusSoundActor(id)){const profile=unitSonicProfile(id)!;const r:SonicRecipe={id,sourceId:id,source:profile,profile,stage:"status",variant:0};this.worker(mix).request(this.key(r),r);}}
    if(novel.length)this.bank.prepare(mix.ctx,novel);
    // Silent warming only for actual visible unit identities, paced so a
    // broad army cannot starve genuine contact variation or grow the queue.
    for(let i=0;i<4&&this.warmDeaths.length;i++){
      const r=this.neutralDeath(this.warmDeaths.shift()!)!;const k=this.key(r);
      if(!this.bank.has(r)&&!this.cache.has(k))this.worker(mix).request(k,r);
    }
  }
  /** Prepare exact contextual sound silently while a renderer-admitted
   * visual contact is travelling. Never play or schedule a new event here. */
  prewarmContact(mix:HearthMix,cue:AudioCue):void {
    if(!this.browser)return;
    const r=recipeForCue(cue,0);
    if(!r||r.stage!=="contact")return;
    this.bank.prepareRecipe(mix.ctx,r);
    this.clip(mix,r);
  }
  canSound(cue:AudioCue):boolean {
    if(!unitSonicOwns(cue))return false;
    if(!this.browser)return true;
    const r=recipeForCue(cue,0)!;
    const neutral=r.stage==="death"?this.neutralDeath(r.id):undefined;
    return this.cache.has(this.key(r))||!!(neutral&&this.cache.has(this.key(neutral)))||this.bank.has(r);
  }
  private playback(mix:HearthMix,r:SonicRecipe,params:Parameters<HearthMix["playBuffer"]>[2]):Playing|undefined {
    const b=this.clip(mix,r);
    if(b)return mix.playBuffer(b,"sfx",params);
    const existing=this.cache.get(this.key({...r,variant:0}));
    if(existing)return mix.playBuffer(existing,"sfx",{...params,rate:(params.rate??1)*(r.variant===1?.975:r.variant===2?1.026:1)});
    const part:SonicSlice|undefined=this.bank.slice(mix.ctx,r);
    if(part){
      const color=part.sourceCanonicalContact?sourceCanonicalColor(r.surface,params.proximity):{rate:1,gain:1};
      return mix.playBuffer(part.buffer,"sfx",{...params,...("cutoff" in color&&color.cutoff!==undefined?{cutoff:color.cutoff}:{}),gain:params.gain*color.gain/SONIC_BANK_ENCODE_GAIN,slice:part.slice,rate:(params.rate??1)*color.rate*(r.variant===1?.975:r.variant===2?1.026:1)},part.padding);
    }
    const neutral=r.stage==="death"?this.neutralDeath(r.id):undefined;
    const warm=neutral?this.cache.get(this.key(neutral)):undefined;
    if(warm)return mix.playBuffer(warm,"sfx",params);
    return;
  }
  reset():void {
    this.queue?.dispose();this.queue=undefined;
    this.cancelColdDeaths();this.visiblePrepared.clear();this.warmDeaths.length=0;this.listener=undefined;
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
    const now=mix.ctx.currentTime;this.listener=camera;
    for(const [k,p] of this.coldEvents)if(p.expires<now)this.coldEvents.delete(k);
    let capacity=budget.available(now);if(!capacity)return;
    const best=new Map<string,Choice>();
    const reachSq=camera?audibleRadius(camera)**2:Infinity;
    for(const cue of cues){
      const separateDeath=excluded(cue)&&cue.group==="fall"&&!!cue.confirmedLoss&&!!cue.unitId&&!cue.structure;
      if(!cue.at||(excluded(cue)&&!separateDeath)||!unitSonicOwns(cue))continue;
      if(camera&&(cue.at.x-camera.x)**2+(cue.at.y-camera.y)**2>=reachSq)continue;
      if(this.browser){const probe=recipeForCue(cue,0)!;this.bank.prepareRecipe(mix.ctx,probe);if(!this.canSound(cue)&&!ownsConfirmedDeath(cue)&&!ownsConfirmedContact(cue)&&!ownsConfirmedStatus(cue))continue;}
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
      const params:PlaybackParams={gain,rate,pan:c.pan,proximity:c.gain,...(r.deathOnly?{delay:.12}:{})};
      const cold=this.browser&&(r.stage==="death"||ownsConfirmedContact(c.cue)||ownsConfirmedStatus(c.cue))&&!this.canSound(c.cue);
      // A selected real contact always prepares the neutral contextual
      // variant, even if its first immediate bank take uses variant 1/2.
      // Next real contact can therefore use exact receiving material instead
      // of waiting for a particular variation to recur. No extra playback.
      if(this.browser&&!cold&&r.stage==="contact"&&ownsConfirmedContact(c.cue)&&r.variant!==0)this.clip(mix,{...r,variant:0});
      const played=cold?undefined:this.playback(mix,r,params);
      if(this.browser&&!played&&(r.stage==="death"||ownsConfirmedContact(c.cue)||ownsConfirmedStatus(c.cue))){
        const stage=r.stage==="death"?"death":r.stage==="status"?"status":"contact";
        const ready=stage==="death"?this.neutralDeath(r.id)!:{...r,variant:0};
        const k=this.key(ready);
        // For a surviving contact, retain exact visible identity metadata so
        // a worker completion after fog/reuse/removal is dropped, not replayed.
        const continuous=stage==="death"||(c.cue.soundSourceSlot!==undefined&&c.cue.soundSourceOwner!==undefined&&c.cue.soundRecipientType!==undefined&&c.cue.displayRecipientOwner!==undefined);
        if(continuous&&this.coldEvents.size<3&&!this.coldEvents.has(k)){
          this.coldEvents.set(k,{id:r.id,stage,expires:now+COLD_DEATH_GRACE,params,budget,at:c.cue.at!,...(stage!=="death"?{cue:c.cue}:{})});
          this.worker(mix).request(k,ready,true);
        }
      }else if(!this.browser||played)heard??=`unit:${r.id}:${r.stage}`;
      this.next.set(c.key,now+stageGap[r.stage]);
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
