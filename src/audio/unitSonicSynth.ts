import {SOURCE_POLISH7_ART,sourcePolish7Enabled} from "./sourcePolish7Art";
import {SOURCE_POLISH6_ART,sourcePolish6Enabled} from "./sourcePolish6Art";
import {SOURCE_POLISH5_ART,sourcePolish5Enabled} from "./sourcePolish5Art";
import {SOURCE_POLISH4_ART,sourcePolish4Enabled} from "./sourcePolish4Art";
import {SOURCE_POLISH3_ART,sourcePolish3Enabled} from "./sourcePolish3Art";
import {SOURCE_POLISH2_ART,sourcePolish2Enabled} from "./sourcePolish2Art";
import type { AudioCue } from "./observer";
import {SOURCE_POLISH_ART,sourcePolishEnabled} from "./sourcePolishArt";
import {unitDeathArt,type DeathArt} from "./unitDeathProfiles";
import type { ContactProfile, Surface } from "../render/combatArt";
import { unitSonicProfile, type SonicTuple, type ReleaseArt, type MotionArt, type AccentArt } from "./unitSonicProfiles";

/** Individual original fictional sound art, emitted only for an already
 * observed native event. No gameplay, firing, damage, timing, path, targeting
 * or visibility mechanics. A waveform's extra texture is never an extra hit. */
export type SonicStage = "release"|"travel"|"prep"|"contact"|"fall"|"death"|"role"|"recovery"|"response"|"flight"|"status";
export interface SonicRecipe {
  id:string; stage:SonicStage; profile:SonicTuple; sourceId?:string;
  source?:SonicTuple; surface?:Surface; contact?:ContactProfile; resource?:string;
  workAge?:number; variant:number; action?:string; structure?:boolean; deathOnly?:boolean;
  /** Historical bank generation only; runtime uses current authored loss. */
  deathVersion?:"v2";
  /** Original bank generation or explicit canonical polished source pack only. */
  sourceVersion?:"v2"|"polish1"|"polish2"|"polish3"|"polish4"|"polish5"|"polish6"|"polish7";
}
const SR=22050;
const TAU=Math.PI*2;
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=(x:number)=>{x=clamp(x);return x*x*(3-2*x);};
function hash(s:string):number {let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0;}
export function isStatusSoundActor(id:string|undefined):boolean{return id==="merc_apothecary_hitman"||id==="merc_venom_hitman";}
export function sonicStage(cue:AudioCue):SonicStage|undefined {
  if(!unitSonicProfile(cue.unitId))return;
  switch(cue.group){
    case "impact": return "release";
    case "cast": case "care": case "heal": case "work": return "role";
    case "status":return cue.confirmedStatus&&cue.sourceUnitId===cue.unitId&&isStatusSoundActor(cue.unitId)?"status":undefined;
    case "deposit": return "recovery";
    case "step": case "cart": return "travel";
    case "windup": return "prep";
    case "hit": return "contact";
    case "fall": return cue.confirmedLoss?"death":undefined;
  }
}
/** An explicit native receiver can be known even when its attacker is not.
 * For structures, own a confirmed contact tied to an exact visible unit;
 * otherwise leave the un-attributed structure cue's existing material path. */
export function unitSonicOwns(cue:AudioCue):boolean {
  if(cue.structure)return (cue.group==="hit"||cue.group==="fall")&&!!unitSonicProfile(cue.sourceUnitId);
  const stage=sonicStage(cue);if(!stage)return false;
  const p=unitSonicProfile(cue.unitId)!;
  if(stage==="release"&&(p[0]==="none"||p[0]==="care"||p[0]==="arc"))return false;
  return true;
}
export function recipeForCue(cue:AudioCue,variant:number):SonicRecipe|undefined {
  if(!unitSonicOwns(cue))return;
  const stage=cue.structure?(cue.group==="fall"?"fall":"contact"):sonicStage(cue)!;
  // An attested source owns the audible contact identity; the receiver
  // contributes its actual visible surface. Unknown sources retain the old
  // receiver-only material cue. Confirmed unit loss remains victim-owned.
  const source=cue.sourceUnitId&&unitSonicProfile(cue.sourceUnitId)?cue.sourceUnitId:undefined;
  const id=stage==="contact"&&source?source:cue.unitId??cue.sourceUnitId!,profile=unitSonicProfile(id)!;
  return {id,stage,profile,variant:variant%3,...(cue.structure?{structure:true}:{}), ...(cue.sourceUnitId&&unitSonicProfile(cue.sourceUnitId)?{sourceId:cue.sourceUnitId,source:unitSonicProfile(cue.sourceUnitId)!}:{}),
    ...(cue.surface?{surface:cue.surface}:{}), ...(cue.contact?{contact:cue.contact}:{}), ...(cue.resource?{resource:cue.resource}:{}), ...(cue.workAge?{workAge:cue.workAge}:{}), ...(cue.action?{action:cue.action}:{})};
}
const durations:Record<ReleaseArt,number>={none:.22,blunt:.26,slice:.31,pierce:.25,sling:.29,bow:.27,latch:.34,stone:.63,timber:.49,powder:.45,report:.30,burst:.39,heavy:.63,rush:.68,pulse:.38,beam:.62,arc:.57,care:.65};
const travelDurations:Record<MotionArt,number>={bare:.18,soft:.17,boot:.23,plate:.27,hoof:.31,cart:.46,wheel:.44,track:.53,walker:.37,float:.42,oar:.45,steam:.51,hull:.54,sub:.54,canvas:.53,prop:.49,rotor:.49,jet:.45,hover:.43,orbit:.50};
export function recipeDuration(r:SonicRecipe):number {
  const [release,motion,,body,,,role]=r.profile;
  switch(r.stage){
    case "release":return durations[release]*(.90+.21*body);
    case "travel":return travelDurations[motion]*(.92+.19*body);
    case "prep":return .16+.14*body;
    case "role":return role==="care"?.61+.14*body:role==="cast"?.49+.20*body:role==="fish"?.34:.27+.22*body;
    case "recovery":return .30+.12*body;
    case "contact":return .20+.34*(r.source?.[3]??body)+(r.surface==="stone"||r.surface==="concrete"?.05:0);
    case "fall":return .46+.34*body;
    case "death":return unitDeathArt(r.id,r.deathVersion)?.[5]??.46+.34*body;
    case "response":return .15+.09*body;
    case "status":return r.id==="merc_apothecary_hitman"?.34:.38;
    case "flight":return .31;
  }
}
interface SampleState { t:number;u:number;low:number;mid:number;high:number;white:number;body:number;air:number;gesture:number;pitch:number;duration:number; variant:number }
function osc(s:SampleState,hz:number,phase=0):number{return Math.sin(TAU*(hz*s.pitch*s.t)+phase);}
function sweep(s:SampleState,base:number,delta:number,bend:number):number {
  return Math.sin(TAU*s.pitch*(base*s.t+delta*(1-Math.exp(-bend*s.t))/bend));
}
function decay(s:SampleState,rate:number):number{return Math.exp(-rate*s.t);}
function tap(s:SampleState,at:number,rate:number):number{return s.t>=at?Math.exp(-(s.t-at)*rate)*smooth((s.t-at)*260):0;}
function broad(s:SampleState):number{return Math.sin(Math.PI*clamp(s.u))**1.3;}
function shape(s:SampleState):number {
  // One event, different internal envelope contours, never additional
  // source/contact events. Textural echoes are not simulated hits.
  switch(s.gesture){
    case 0:return .92+.08*Math.sin(Math.PI*s.u);
    case 1:return .69+.31*smooth(s.u*4);
    case 2:return .78+.22*Math.cos(TAU*(s.u*1.35+.2));
    case 3:return .84+.16*Math.sin(TAU*(s.u*2.15+.15));
    default:return .64+.36*broad(s);
  }
}
function accent(a:AccentArt,s:SampleState):number {
  switch(a){
    case "cloth":return (.54*s.mid+.26*s.high)*decay(s,19);
    case "grain":return (.65*s.low+.38*s.mid)*decay(s,12);
    case "wood":return (.42*osc(s,118)+.19*osc(s,231)+.36*s.low)*decay(s,17);
    case "hide":return (.30*osc(s,88)+.62*s.low)*decay(s,20);
    case "bone":return (.34*osc(s,233)+.28*osc(s,472)+.24*s.mid)*decay(s,28);
    case "stone":return (.58*s.mid+.25*s.high)*decay(s,26)+.24*s.low*tap(s,.075,22);
    case "strap":return (.60*s.mid+.25*s.low)*(decay(s,18)+.30*tap(s,.09,21));
    case "glass":return (.24*osc(s,625)+.13*osc(s,1009)+.09*osc(s,1382))*decay(s,16);
    case "silk":return (.68*s.mid+.32*s.high)*broad(s)*.54;
    case "ring":return (.21*osc(s,376)+.13*osc(s,892)+.08*osc(s,1137))*decay(s,21);
    case "clack":return (.48*s.mid+.31*s.high+.17*osc(s,492))*(decay(s,34)+.27*tap(s,.08,41));
    case "rattle":return (.52*s.mid+.24*s.high)*(.55+.45*(.5+.5*osc(s,19))**2)*decay(s,11);
    case "hush":return (.28*s.low+.60*s.mid)*broad(s)*.53;
    case "swish":return (.57*s.mid+.30*s.high)*broad(s)*(.72+.28*osc(s,4));
    case "steam":return (.39*s.low+.50*s.mid+.17*s.high)*broad(s)*(.70+.30*osc(s,8));
    case "surf":return (.74*s.low+.42*s.mid)*broad(s)*(.79+.21*osc(s,4));
    case "hollow":return (.24*osc(s,81)+.17*osc(s,156)+.49*s.low)*decay(s,8);
    case "flutter":return (.40*s.mid+.23*s.high)*(.48+.52*(.5+.5*osc(s,17))**2)*broad(s);
    case "hum":return (.20*osc(s,117)+.15*osc(s,234)+.24*s.low)*broad(s);
    case "chime":return (.27*osc(s,390)+.16*osc(s,585)+.12*osc(s,780))*broad(s);
    case "spark":return (.16*sweep(s,256,630,14)+.13*osc(s,1040)+.29*s.high)*decay(s,14);
    case "shimmer":return (.24*sweep(s,395,237,10)+.14*osc(s,790)+.08*osc(s,1185))*broad(s);
    case "ripple":return (.25*sweep(s,182,156,9)+.21*osc(s,364)+.20*s.mid)*broad(s);
    case "swell":return (.26*osc(s,104)+.21*osc(s,208)+.12*osc(s,312)+.25*s.low)*broad(s);
    case "crystal":return (.24*osc(s,348)+.15*osc(s,522)+.13*sweep(s,696,260,8))*broad(s);
    case "void":return (.30*sweep(s,81,158,5)+.19*osc(s,162)+.21*s.low)*broad(s);
  }
}
/** Shift only the authored foley envelope; source/contact simulation
 * timing and actual native actor loss are never modified. */
function shiftedAccent(kind:AccentArt,s:SampleState,offset:number):number {
  if(s.t<offset)return 0;
  const t=s.t,u=s.u;s.t=t-offset;s.u=clamp(s.t/Math.max(.06,s.duration-offset));
  const result=accent(kind,s);s.t=t;s.u=u;
  return result*smooth((t-offset)*170);
}
function deathTexture(r:SonicRecipe,s:SampleState,art:DeathArt):number {
  const [, ,primary,secondary,contour,,fraction,breath]=art;
  const settle=s.duration*fraction,rest=s.t-settle;
  let a=.78,b=.55,weight=.65,tail=0;
  const broadEnvelope=broad(s),grain=(.62*s.low+.38*s.mid);
  const fallTone=()=>sweep(s,80+48*(1-s.body),112+64*s.air,5);
  switch(contour){
    case "soft":a=.66+.24*broadEnvelope;b=.52;weight=.43;tail=grain*.13*broadEnvelope;break;
    case "single":a=.78*decay(s,7);b=.50;weight=.84;break;
    case "slide":a=.50+.58*broadEnvelope;b=.58;weight=.70;tail=.24*s.mid*broadEnvelope;break;
    case "fold":a=.78+.22*broadEnvelope;b=.72;weight=.57;tail=.14*grain*broadEnvelope;break;
    case "split":a=.76*decay(s,4);b=.84;weight=.61;break;
    case "rattle":a=(.52+.48*(.5+.5*osc(s,16+6*s.air))**2)*.94;b=.67;weight=.74;tail=.12*s.mid*broadEnvelope;break;
    case "cut":a=.95*(1-smooth((s.u-.25)/.32));b=.64;weight=.52;tail=.10*grain*broadEnvelope;break;
    case "descending":a=.95;b=.47;weight=.61;tail=.25*fallTone()*broadEnvelope;break;
    case "collapse":a=.64;b=.60;weight=1.04;tail=.28*s.low*broadEnvelope;break;
    case "slow":a=.64+.29*broadEnvelope;b=.69;weight=.92;tail=(.31*s.low+.12*osc(s,62))*broadEnvelope;break;
    case "drift":a=.92*broadEnvelope;b=.56;weight=.29;tail=(.38*s.low+.17*s.mid)*broadEnvelope;break;
    case "glide":a=.96*broadEnvelope;b=.55;weight=.40;tail=(.23*fallTone()+.15*s.mid)*broadEnvelope;break;
    case "crest":a=.83;b=.79;weight=.79;tail=(.23*fallTone()+.11*osc(s,176)+.13*s.low)*broadEnvelope;break;
    case "quiet":a=.68;b=.39;weight=.36;tail=.09*s.mid*broadEnvelope;break;
    case "hush":a=.63;b=.40;weight=.32;tail=(.18*s.low+.22*s.mid)*broadEnvelope;break;
    case "echo":a=.84;b=.73;weight=.68;tail=.17*osc(s,124)*broadEnvelope;break;
    case "weight":a=.68;b=.62;weight=1.0;tail=.22*s.low*broadEnvelope;break;
    case "flutter":a=.82*(.53+.47*(.5+.5*osc(s,11.5+4*s.air))**2);b=.61;weight=.45;tail=.20*s.mid*broadEnvelope;break;
  }
  // One weight settlement, with distinctive equipment/cloth/water/
  // crystalline texture on either side. Multiple ornamental textures do
  // not create a second contact. Human breath is only quiet abstract air,
  // never synthetic speech or graphic injury audio.
  const body=rest>=0?(.55*Math.sin(TAU*(61+35*(1-s.body))*s.pitch*rest)+.65*s.low)*smooth(rest*220)*Math.exp(-rest*(15-6*s.body)):0;
  const breathArt=breath?(.31*s.mid+.16*s.high)*broadEnvelope*.20:0;
  let v=accent(primary,s)*a+shiftedAccent(secondary,s,settle*.63)*b+body*weight*(.57+.56*s.body)+tail+breathArt;
  // Last-source color is only available from a genuinely observed native
  // pair. Ornamental death-only accent under an existing spectacle never
  // repeats the source's contact sound.
  if(!r.deathOnly&&r.source)v+=accent(r.source[2],s)*.085;
  if(!r.deathOnly&&r.surface)v+=materialSound(r.surface,r.contact,s,true)*.13;
  return v;
}
function releaseSound(a:ReleaseArt,s:SampleState):number {
  const b=s.body, q=s.air;const thump=(.43+.32*b)*sweep(s,66+47*(1-b),103+30*q,28)*decay(s,16-5*b);
  const sharp=(.54*s.mid+.40*s.high*q)*decay(s,52-18*b);
  const weight=s.low*(.64+.65*b)*decay(s,10-3*b);
  switch(a){
    case "none":return 0;
    case "blunt":return thump+sharp*.52+weight*.65;
    case "slice":return (.74*s.mid+.45*s.high*q)*broad(s)*(.85-.45*s.u)+thump*.26+accent("strap",s)*.22;
    case "pierce":return (.64*s.mid+.30*s.high*q)*decay(s,32)+thump*.40+s.low*tap(s,.06,24)*.22;
    case "sling":return (.40*s.high+.50*s.mid)*decay(s,58)+.26*sweep(s,171,226,32)*decay(s,21)+.36*s.mid*broad(s)*s.u;
    case "bow":return (.23*s.high+.45*s.mid)*decay(s,60)+(.29*sweep(s,190,273,31)+.17*osc(s,385))*decay(s,18)+.23*s.mid*broad(s);
    case "latch":return sharp*.57+(.29*osc(s,539)+.26*sweep(s,155,190,31))*decay(s,20)+.34*s.mid*tap(s,.055,41);
    case "stone":return thump*.75+weight*.71+(.48*s.mid+.21*s.high)*broad(s)*(.63+.27*s.u)+.22*s.low*tap(s,.11,15);
    case "timber":return thump+weight*.94+(.37*s.mid+.13*s.high)*decay(s,31)+.21*osc(s,163)*decay(s,12);
    case "powder":return sharp*.94+thump*.72+weight*.67+.23*s.mid*tap(s,.083,17);
    case "report":return sharp*1.15+thump*.57+weight*.58+.17*s.mid*tap(s,.045,31);
    case "burst":return sharp*.93+thump*.70+weight*.67+.42*s.mid*broad(s)*(.5+.5*(.5+.5*osc(s,24))**2)*decay(s,6);
    case "heavy":return thump*1.22+weight*1.08+sharp*.62+.24*s.low*tap(s,.10,11)+.13*s.mid*tap(s,.17,18);
    case "rush":return sharp*.64+thump*.48+(s.low*.78+s.mid*.51+s.high*.16*q)*broad(s)*(.77+.23*osc(s,5));
    case "pulse":return (.29*sweep(s,112,452+180*q,22)+.20*sweep(s,241,810*q,22)+.39*s.mid)*decay(s,13)+thump*.32;
    case "beam":return (.27*sweep(s,136,316+260*q,8)+.20*sweep(s,270,587+180*q,11)+.38*s.mid+.27*s.low)*broad(s)+sharp*.28;
    case "arc":return (.70*s.low+.37*s.mid+.16*sweep(s,112,610,4))*broad(s)*shape(s);
    case "care":return (.26*osc(s,260)+.19*osc(s,390)+.14*osc(s,520)+.17*s.mid)*broad(s);
  }
}
function motionSound(a:MotionArt,s:SampleState):number {
  const step=(.38*sweep(s,64+53*(1-s.body),76,29)+.54*s.low+.25*s.mid)*decay(s,22-8*s.body);
  const bed=broad(s),turn=.55+.45*(.5+.5*osc(s,16+7*s.air))**2;
  switch(a){
    case "bare":return step*.68+.21*s.mid*decay(s,25);
    case "soft":return step*.57+.25*s.mid*decay(s,18);
    case "boot":return step+.20*s.high*decay(s,50);
    case "plate":return step*.86+(.22*osc(s,272)+.32*s.mid)*decay(s,24)+.20*s.mid*tap(s,.07,26);
    case "hoof":return (step+.12*osc(s,185)*decay(s,26))+.57*(.56*s.low+.37*s.mid)*tap(s,.105,25);
    case "cart":return (.51*s.low+.45*s.mid+.18*osc(s,96))*bed*turn;
    case "wheel":return (.70*s.low+.28*s.mid+.16*osc(s,82))*bed*(.78+.22*osc(s,11));
    case "track":return (.76*s.low+.39*s.mid+.15*osc(s,67))*bed*turn;
    case "walker":return step*1.1+(.22*sweep(s,222,210,25)+.38*s.mid)*decay(s,19)+.22*s.low*tap(s,.09,20);
    case "float":return (.80*s.low+.45*s.mid)*bed*(.72+.28*osc(s,4));
    case "oar":return (.69*s.low+.48*s.mid+.16*s.high)*bed*(.84+.16*osc(s,6));
    case "steam":return (.68*s.low+.34*s.mid+.13*osc(s,66))*bed*(.5+.5*(.5+.5*osc(s,7))**2);
    case "hull":return (.91*s.low+.39*s.mid+.16*osc(s,59))*bed*(.75+.25*osc(s,5));
    case "sub":return (.96*s.low+.18*s.mid+.18*osc(s,48))*bed*(.92+.08*osc(s,4));
    case "canvas":return (.60*s.mid+.62*s.low+.15*s.high)*bed*(.68+.32*osc(s,10));
    case "prop":return (.78*s.low+.32*s.mid+.16*osc(s,96))*bed*turn;
    case "rotor":return (.71*s.low+.28*s.mid+.17*osc(s,54))*bed*(.5+.5*(.5+.5*osc(s,11))**3);
    case "jet":return (.75*s.low+.58*s.mid+.18*s.high)*bed*(.90+.10*osc(s,4));
    case "hover":return (.23*sweep(s,152,59,5)+.16*osc(s,324)+.50*s.low+.24*s.mid)*bed;
    case "orbit":return (.21*sweep(s,226,88,5)+.17*osc(s,452)+.34*s.low+.22*s.mid)*bed;
  }
}
function materialSound(surface:Surface|undefined,source:ContactProfile|undefined,s:SampleState,fall=false):number {
  const force=(source==="shell"||source==="rocket"||source==="stone"||source==="ram"||source==="burst")?1.18:source==="energy"?1.04:.75;
  const impact=(.57*sweep(s,72+42*(1-s.body),90,25)+.70*s.low)*decay(s,fall?8:18);
  const brush=(.57*s.mid+.34*s.high*s.air)*decay(s,32);
  // Contact timbre is a receiver property. An unconfirmed source only
  // produces the observed material reaction, never an inferred attack.
  switch(surface){
    case "cloth":return force*(impact*.68+brush*.42+accent("cloth",s)*.23);
    case "guard":return force*(impact*.85+brush*.38+accent("hide",s)*.27);
    case "mounted":return force*(impact*.87+brush*.38+accent("strap",s)*.31);
    case "wood": case "woodHull":return force*(impact+accent("wood",s)*.58+brush*.24+.38*s.mid*tap(s,.09,14))+(surface==="woodHull"?accent("surf",s)*.31:0);
    case "stone":return force*(impact*.67+brush*.62+accent("stone",s)*.71+.30*s.mid*tap(s,.10,19));
    case "concrete":return force*(impact*.84+brush*.38+accent("grain",s)*.66+.23*s.mid*tap(s,.09,15));
    case "earth":return force*(impact*.70+accent("grain",s)*.63+brush*.19);
    case "water":return force*(.64*accent("surf",s)+.29*accent("ripple",s)+impact*.21);
    case "air":return force*(brush*.35+impact*.66+accent("hush",s)*.36);
    case "energy":return force*(accent("shimmer",s)*.85+accent("ripple",s)*.52+brush*.15+impact*.34);
    case "sub":return force*(impact*.94+accent("surf",s)*.43+accent("hollow",s)*.31);
    case "machine": case "armor": case "metalHull": {
      // Metal is not a universal chink: heavy contacts are a broad damped
      // plate thud; light visible contacts give a small, short-edged ring.
      const light=source==="arrow"||source==="rifle"||source==="powder"||source==="pierce"||source==="blade";
      if(source==="energy")return impact*.52+accent("shimmer",s)*.63+brush*.27;
      if(fall||!light)return force*(impact+accent("hollow",s)*.58+brush*.30+.24*s.mid*tap(s,.13,14))+(surface==="metalHull"?accent("surf",s)*.27:0);
      return impact*.37+brush*.54+accent("ring",s)*.38;
    }
    default:return impact*.63+brush*.29;
  }
}
/** Contrasting original, quiet fictional status art. One native application
 * has one local ornamental sound, no attack impact, medical cue, substance
 * representation, or periodic repetition. */
function statusSound(r:SonicRecipe,s:SampleState):number {
  if(r.id==="merc_apothecary_hitman")return accent("glass",s)*.72+shiftedAccent("chime",s,.075)*.20+accent("silk",s)*.42;
  if(r.id==="merc_venom_hitman")return accent("hush",s)*.84+shiftedAccent("silk",s,.070)*.46+accent("flutter",s)*.23;
  return 0;
}
function roleSound(r:SonicRecipe,s:SampleState):number {
  switch(r.profile[6]){
    case "care":return releaseSound("care",s)+accent(r.profile[2],s)*.45;
    case "cast":return releaseSound("arc",s)+accent(r.profile[2],s)*.40;
    case "fish":return accent("surf",s)*.88+accent("wood",s)*.26;
    case "worker":{const age=r.workAge??1;const tools=age>=13?accent("hum",s)*.24:age>=9?accent("clack",s)*.21:age>=3?accent("wood",s)*.12:0;switch(r.resource){
      case "wood":return releaseSound("blunt",s)*.73+accent("wood",s)*.47+tools;
      case "stone":case "gold":case "copper":return accent("stone",s)*.91+materialSound("stone",undefined,s)*.53+tools;
      case "water":return accent("surf",s)*.92+accent("ripple",s)*.23+tools;
      default:return accent("grain",s)*.73+accent("cloth",s)*.42+tools;
    }}
    default:return accent(r.profile[2],s)*.83;
  }
}
/** Ten source-only aesthetic signatures; one existing native presentation event. */
function polishedSourceColor(r:SonicRecipe,s:SampleState):number {
  const b=broad(s),m=r.stage==="release"?1:.75;
  if(!sourcePolishEnabled(r)&&!sourcePolish2Enabled(r)&&!sourcePolish3Enabled(r)&&!sourcePolish4Enabled(r)&&!sourcePolish5Enabled(r)&&!sourcePolish6Enabled(r)&&!sourcePolish7Enabled(r))return 0;
  switch(r.id){
    case "siege_breacher_wagon":return m*(.58*shiftedAccent("wood",s,.025)+.37*accent("hollow",s)*b+.28*accent("grain",s)*b);
    case "biplane_bomber":return m*(.55*accent("flutter",s)*b+.35*accent("swish",s)+.24*s.high*b);
    case "hero_a11":return m*(.62*accent("strap",s)+.44*shiftedAccent("cloth",s,.015)+.25*accent("hide",s)*b);
    case "ironclad":return m*(.64*accent("steam",s)*b+.22*accent("ring",s)*b+.32*osc(s,87)*b);
    case "main_battle_tank":return m*(.5*accent("hum",s)*b+.39*accent("clack",s)+.23*osc(s,53)*b);
    case "heavy_he_tank":return m*(.69*accent("hollow",s)*b+.40*accent("grain",s)*b+.34*osc(s,46)*b);
    case "spiked_ram_cart":return m*(.68*accent("wood",s)+.46*accent("grain",s)*b+.18*osc(s,232)*decay(s,17));
    case "mobile_flak":return m*(.62*accent("rattle",s)*b+.38*accent("spark",s)+.22*s.high*decay(s,22));
    case "combat_walker":return m*(.55*accent("hum",s)*b+.43*accent("shimmer",s)*b+.22*accent("clack",s)+(r.surface==="machine"?.58*accent("crystal",s)*b:0));
    case "singularity_colossus":return m*(.61*accent("swell",s)*b+.46*accent("void",s)*b+.2*accent("crystal",s)*b);
    case "bastion_knight":return m*(.62*accent("hide",s)*b+.28*accent("ring",s)+.44*shiftedAccent("strap",s,.034));
    case "laser_aa_walker":return m*(.67*accent("shimmer",s)*b+.22*accent("glass",s)+.23*osc(s,126)*b);
    case "fleet_carrier":return m*(.78*accent("surf",s)*b+.37*accent("hollow",s)*b+.24*shiftedAccent("clack",s,.045));
    case "medium_ap_tank":return m*(.64*accent("hollow",s)*b+.29*accent("clack",s)+.28*osc(s,73)*decay(s,17));
    case "gunboat_destroyer":return m*(.56*accent("ripple",s)*b+.48*accent("ring",s)*b+.28*accent("surf",s)*b);
    case "trebuchet":return m*(.74*accent("wood",s)+.47*accent("grain",s)*b+.32*shiftedAccent("stone",s,.04));
    case "singularity_vanguard":return m*(.68*accent("crystal",s)*b+.33*accent("void",s)*b+.20*s.high*decay(s,13));
    case "shortbowman":return m*(.62*accent("wood",s)+.35*osc(s,309)*decay(s,23)+.28*accent("silk",s));
    case "rock_slinger":return m*(.53*accent("stone",s)*b+.39*accent("flutter",s)*b+.31*accent("cloth",s));
    case "line_musketeer":return m*(.61*accent("hush",s)*b+.31*accent("hollow",s)*b+.47*accent("cloth",s));
    case "autocannon_squad":return m*(.57*accent("rattle",s)*b+.44*accent("grain",s)+.28*accent("clack",s)*b);
    case "hero_a8":return m*(.66*accent("strap",s)+.49*accent("hide",s)*b+.25*osc(s,103)*decay(s,17));
    case "heavy_quadrireme":return m*(.74*accent("wood",s)*b+.50*accent("surf",s)*b+.23*accent("grain",s));
    case "nuclear_sub":return m*(.69*accent("hollow",s)*b+.42*accent("ripple",s)*b+.24*osc(s,66)*b);
    case "mobile_sam":return m*(.64*accent("swish",s)*b+.28*accent("crystal",s)*b+.25*s.high*decay(s,15));
    case "missile_destroyer":return m*(.65*accent("hum",s)*b+.44*accent("surf",s)*b+.22*shiftedAccent("ring",s,.03));
    case "field_cannon":return m*(.71*accent("wood",s)+.40*accent("hollow",s)*b+.29*accent("grain",s));
    case "cataphract":return m*(.68*accent("hide",s)+.40*shiftedAccent("strap",s,.036)+.31*accent("clack",s)*b);
    case "rail_lance_inf":return m*(.61*accent("shimmer",s)*b+.4*accent("crystal",s)*b+.20*accent("grain",s));
    case "stellar_siege_titan":return m*(.71*accent("void",s)*b+.49*accent("swell",s)*b+.23*accent("silk",s));
    case "armored_car":return m*(.70*accent("clack",s)+.39*accent("grain",s)*b+.19*shiftedAccent("ring",s,.025));
    case "dreadnought_bb":return m*(.70*accent("surf",s)*b+.53*accent("hollow",s)*b+.22*shiftedAccent("ring",s,.047));
    case "frigate":return m*(.73*accent("wood",s)*b+.39*accent("flutter",s)*b+.30*accent("surf",s));
    case "merc_privateer_sapper":return m*(.73*accent("hide",s)+.48*accent("grain",s)*b+.26*shiftedAccent("strap",s,.023));
    case "landship_tank":return m*(.68*accent("rattle",s)*b+.46*accent("hush",s)+.28*accent("hollow",s)*b);
    case "heavy_howitzer":return m*(.72*accent("hollow",s)*b+.52*accent("grain",s)*b+.23*accent("hush",s));
    case "hero_a2":return r.stage==="release"?1.05*accent("bone",s)*b+.65*shiftedAccent("silk",s,.035)+.31*accent("grain",s):m*(.70*accent("wood",s)+.43*accent("silk",s)*b+.24*shiftedAccent("bone",s,.018));
    case "war_galleon":return m*(.75*accent("flutter",s)*b+.45*accent("surf",s)*b+.25*shiftedAccent("wood",s,.045));
    case "hero_a7":return r.stage==="release"?.82*accent("hush",s)*b+.58*accent("ring",s)*b+.30*accent("cloth",s):m*(.68*accent("hide",s)+.51*accent("strap",s)*b+.24*accent("cloth",s));
    case "railgun_cruiser":return m*(.70*accent("shimmer",s)*b+.46*accent("surf",s)*b+.22*accent("crystal",s));
    case "merc_shock_flamer":return m*(.76*accent("steam",s)*b+.44*accent("cloth",s)+.30*shiftedAccent("hush",s,.035));
    case "orbital_corvette":return m*(.76*accent("ripple",s)*b+.45*accent("silk",s)*b+.24*accent("surf",s));
    case "orbital_gunship":return m*(.77*accent("crystal",s)*b+.47*accent("glass",s)+.24*shiftedAccent("shimmer",s,.036));
    case "assault_grenadier":return r.stage==="contact"?m*(.95*accent("hide",s)*b+.66*shiftedAccent("strap",s,.033)+.38*accent("grain",s)):m*(.73*accent("cloth",s)*b+.49*accent("hide",s)+.26*shiftedAccent("strap",s,.025));
    case "copper_war_cart":return r.stage==="release"?1.07*accent("ring",s)*b+.55*accent("hollow",s)*b+.24*shiftedAccent("wood",s,.028):m*(.81*accent("ring",s)*b+.44*accent("wood",s)+.25*shiftedAccent("grain",s,.028));
    case "relativistic_cannon":return m*(.78*accent("void",s)*b+.48*accent("ripple",s)*b+.35*accent("swell",s)*b);
    case "at_rifleman":return r.stage==="release"?.92*accent("hollow",s)*b+.43*accent("wood",s)+.35*shiftedAccent("grain",s,.028):m*(.76*accent("hush",s)*b+.49*accent("hollow",s)*b+.31*shiftedAccent("cloth",s,.023));
    case "heavy_mg":return m*(.74*accent("rattle",s)*b+.51*accent("grain",s)+.26*accent("clack",s)*b);
    case "hero_a5":return m*(.70*accent("hide",s)+.48*accent("strap",s)*b+.30*accent("bone",s));
    case "hero_a6":return r.stage==="release"?1.10*accent("ring",s)*b+.51*shiftedAccent("bone",s,.037)+.45*accent("grain",s):m*(.76*accent("ring",s)*b+.49*accent("swish",s)+.31*shiftedAccent("clack",s,.033));
    case "de_aa_squad":return r.stage==="contact"?m*(.95*accent("crystal",s)*b+.62*shiftedAccent("glass",s,.037)+.37*accent("hush",s)):m*(.76*accent("glass",s)*b+.46*accent("hush",s)+.29*accent("silk",s)*b);
    case "railgun_tank":return m*(.78*accent("hum",s)*b+.49*accent("clack",s)+.27*accent("hollow",s)*b);
    case "pulse_vanguard":return m*(.77*accent("crystal",s)*b+.51*accent("ripple",s)+.24*accent("silk",s));
    case "supersonic_jet":return r.stage==="release"?1.0*accent("hush",s)*b+.58*accent("hum",s)*b+.40*shiftedAccent("swish",s,.045):m*(.78*accent("swish",s)*b+.51*accent("flutter",s)*b+.30*accent("hum",s));
    case "plasma_artillery":return m*(.76*accent("swell",s)*b+.51*accent("grain",s)+.29*accent("glass",s)*b);
    case "plasma_sea_fortress":return m*(.77*accent("void",s)*b+.49*accent("surf",s)*b+.28*accent("ripple",s));
    case "matchlock_gunner":return r.stage==="contact"?m*(.92*accent("wood",s)+.58*shiftedAccent("hush",s,.029)+.38*accent("grain",s)*b):m*(.77*accent("wood",s)*b+.46*accent("hollow",s)*b+.30*shiftedAccent("cloth",s,.025));
    case "hero_a15":return m*(.78*accent("chime",s)*b+.49*accent("shimmer",s)*b+.27*accent("hollow",s));
    case "hero_a4":return r.stage==="contact"?m*(.93*accent("clack",s)+.56*shiftedAccent("ring",s,.037)+.35*accent("hide",s)*b):m*(.75*accent("ring",s)*b+.50*accent("strap",s)+.28*accent("cloth",s));
    case "merc_rogue_exo":return r.stage==="release"?1.0*accent("clack",s)+.65*accent("spark",s)*b+.38*accent("cloth",s):m*(.77*accent("spark",s)*b+.49*accent("hush",s)+.27*shiftedAccent("cloth",s,.026));
    case "dragoon":return m*(.76*accent("hide",s)*b+.49*accent("cloth",s)+.30*shiftedAccent("strap",s,.035));
    case "aa_gun_squad":return r.stage==="release"?.85*accent("spark",s)*b+.72*accent("ring",s)*b+.30*accent("hush",s):m*(.88*accent("glass",s)*b+.64*accent("clack",s)+.34*accent("swish",s));
    case "gatling_team":return r.stage==="release"?1.03*accent("clack",s)+.55*accent("wood",s)*b+.38*accent("grain",s):m*(.78*accent("wood",s)*b+.47*accent("rattle",s)+.32*accent("cloth",s));
    case "merc_phantom_saboteur":return m*(.79*accent("ripple",s)*b+.49*accent("silk",s)+.29*shiftedAccent("hush",s,.028));
    case "plasma_suppressor":return m*(.79*accent("crystal",s)*b+.51*accent("hum",s)*b+.26*accent("glass",s));
    case "hero_a17":return m*(.77*accent("swell",s)*b+.51*accent("void",s)*b+.28*accent("hollow",s));
    case "hover_dreadnought":return m*(.76*accent("ripple",s)*b+.50*accent("hollow",s)*b+.29*accent("hum",s));
    case "void_interceptor":return m*(.83*accent("void",s)*b+.47*accent("crystal",s)*b+.31*shiftedAccent("silk",s,.03));
    case "alloy_phalanx":return r.stage==="release"?.94*accent("clack",s)+.60*shiftedAccent("ring",s,.048)+.38*accent("cloth",s)*b:m*(.76*accent("ring",s)*b+.48*accent("grain",s)+.29*shiftedAccent("wood",s,.023));
    case "merc_sellsword_pike":return r.stage==="release"?1.0*shiftedAccent("wood",s,.047)+.66*accent("bone",s)*b+.42*accent("cloth",s):m*(.81*accent("wood",s)+.49*accent("hide",s)*b+.28*accent("bone",s));
    default:return 0;
  }
}


/** Pure synthesis, deterministic variants, no files/music downloads. The
 * original sampled assets remain for real voices, ambience and legacy
 * cues. This standalone function is also used for offline audition/tests. */
export function renderSonicClip(r:SonicRecipe):Float32Array {
  const duration=recipeDuration(r),length=Math.max(2,Math.round(duration*SR));const out=new Float32Array(length);
  const [release,motion,accentKind,body,air,gesture]=r.profile;
  let seed=hash(`${r.id}:${r.stage}:${r.variant}:${r.sourceId??""}:${r.surface??""}:${r.resource??""}`)|0,low=0,mid=0,prior=0,peak=0;
  const ageColor=r.id==="civilian"?(r.workAge??1)>=13?.035:(r.workAge??1)>=9?.022:0:0;
  const pitch=.88+.16*(1-body)+.10*air+((r.variant%3)-1)*.025+ageColor;
  const s:SampleState={t:0,u:0,low:0,mid:0,high:0,white:0,body,air,gesture,pitch,duration,variant:r.variant};
  for(let i=0;i<length;i++){
    s.t=i/SR;s.u=i/(length-1);seed=(Math.imul(seed,1664525)+1013904223)|0;s.white=seed/2147483648;
    low+=(.042+.025*(1-body))*(s.white-low);mid+=(.25+.22*air)*(s.white-mid);s.low=low;s.mid=mid-low*.34;s.high=s.white-mid;
    let v=0;
    switch(r.stage){
      case "release":v=releaseSound(release,s)*shape(s)+accent(accentKind,s)*(.30+.25*air);break;
      case "travel":v=motionSound(motion,s)*shape(s)+accent(accentKind,s)*.31;
        if(r.id==="civilian"){if(r.resource)v+=accent("grain",s)*.12;if((r.workAge??1)>=9)v+=accent("cloth",s)*.17;}break;
      case "prep":v=accent(accentKind,s)*.58+(.47*s.mid+.19*s.high)*broad(s);break;
      case "death":{const art=unitDeathArt(r.id,r.deathVersion);v=art?deathTexture(r,s,art):materialSound(r.surface,r.contact,s,true);break;}
      case "contact":case "fall":{
        const source=r.source;
        v=materialSound(r.surface,r.contact,s,r.stage==="fall")*shape(s)+accent(accentKind,s)*.16;
        // A confirmed source's authored character colors the receiver's
        // response; it does not replay the release or create a new impact.
        if(source)v+=accent(source[2],s)*.18*(.55+.45*source[3]);
        if(r.stage==="fall")v+=.56*s.low*tap(s,.18,12)+.19*s.mid*tap(s,.26,19);
        break;
      }
      case "role":v=roleSound(r,s)*shape(s)+accent(accentKind,s)*.22;break;
      case "status":v=statusSound(r,s);break;
      case "recovery":v=(accent(accentKind,s)*.45+accent(r.resource==="water"||r.resource==="fish"?"surf":"grain",s)*.65)*broad(s);break;
      case "response":v=(accent(accentKind,s)*.76+.18*s.mid*decay(s,20))*shape(s);break;
      case "flight":v=(.65*s.mid+.29*s.high+.10*s.low)*broad(s)*(.66+.34*osc(s,4));break;
    }
    v+=polishedSourceColor(r,s);
    // DC rejection, smooth tails and gentle saturation (not clipping).
    prior+=.0032*(v-prior);v=Math.tanh((v-prior)*.84)*smooth(i/36)*smooth((length-1-i)/240);
    out[i]=v;peak=Math.max(peak,Math.abs(v));
  }
  const target=r.stage==="death"?.53+.25*body:r.stage==="travel"?.71:r.stage==="role"?.76:r.stage==="status"?.60:.84;
  const art=sourcePolishEnabled(r)?SOURCE_POLISH_ART[r.id]:sourcePolish2Enabled(r)?SOURCE_POLISH2_ART[r.id]:sourcePolish3Enabled(r)?SOURCE_POLISH3_ART[r.id]:sourcePolish4Enabled(r)?SOURCE_POLISH4_ART[r.id]:sourcePolish5Enabled(r)?SOURCE_POLISH5_ART[r.id]:sourcePolish6Enabled(r)?SOURCE_POLISH6_ART[r.id]:sourcePolish7Enabled(r)?SOURCE_POLISH7_ART[r.id]:undefined;
  // Source-local artistic mix still respects the material of the observed
  // receiver: the very dense Titan bloom has a smaller stone layer and
  // a slightly stronger machine layer to avoid drowning the native sound.
  const contextual=r.id==="stellar_siege_titan"&&r.stage==="contact"&&sourcePolish3Enabled(r)?r.surface==="stone"?-1.9:r.surface==="machine"?.9:0:0;
  const canonicalTrim=sourcePolish4Enabled(r)&&r.stage==="contact"&&!r.source?(r.id==="war_galleon"?-.9:r.id==="railgun_cruiser"?-.3:0):0;
  const art5MaterialTrim=sourcePolish5Enabled(r)&&r.stage==="contact"?
    !r.source?({relativistic_cannon:-1.3,merc_shock_flamer:-1.7,orbital_gunship:-1.1,hero_a6:-.3,at_rifleman:-.6} as Record<string,number>)[r.id]??0:
    r.id==="orbital_corvette"?(r.surface==="stone"?-1.6:r.surface==="machine"||r.surface==="metalHull"?1.6:r.surface==="mounted"?-.5:0):
    r.id==="relativistic_cannon"?(r.surface==="machine"||r.surface==="metalHull"?0:r.surface==="air"?0:-1.8):
    r.id==="hero_a6"?-2.2:r.id==="at_rifleman"?-.6:0:0;
  const art6MaterialTrim=sourcePolish6Enabled(r)&&r.stage==="contact"?
    !r.source?({hero_a15:-1.0,pulse_vanguard:-1.3,plasma_artillery:-.5,supersonic_jet:-2.9,de_aa_squad:-1.4} as Record<string,number>)[r.id]??0:
    r.id==="hero_a15"?(r.surface==="machine"||r.surface==="metalHull"||r.surface==="armor"?0:r.surface==="cloth"?-2.2:-1.5):
    r.id==="pulse_vanguard"?(r.surface==="machine"||r.surface==="metalHull"?0:-1.4):
    r.id==="supersonic_jet"?(r.surface==="machine"||r.surface==="metalHull"||r.surface==="air"?-1.6:-3.3):
    r.id==="plasma_artillery"?(r.surface==="machine"||r.surface==="metalHull"?0:-.9):
    r.id==="plasma_sea_fortress"?(r.surface==="machine"||r.surface==="air"?.7:0):
    r.id==="de_aa_squad"?-1.2:r.id==="matchlock_gunner"&&(r.surface==="machine"||r.surface==="armor")?-1.3:r.id==="hero_a4"&&r.surface==="guard"?.3:0:0;
  const art7MaterialTrim=sourcePolish7Enabled(r)&&r.stage==="contact"?
    !r.source?({merc_phantom_saboteur:-2.2,hero_a17:-1.1,hover_dreadnought:-.8,void_interceptor:-1.1} as Record<string,number>)[r.id]??0:
    r.id==="merc_phantom_saboteur"?(r.surface==="machine"||r.surface==="metalHull"||r.surface==="armor"?0:r.surface==="air"?-1.0:-2.8):
    r.id==="hero_a17"?(r.surface==="machine"||r.surface==="metalHull"||r.surface==="armor"||r.surface==="air"?0:-1.2):
    r.id==="hover_dreadnought"?(r.surface==="machine"||r.surface==="metalHull"||r.surface==="armor"?1.2:0):
    r.id==="void_interceptor"&&(r.surface==="stone"||r.surface==="mounted")?-.6:0:0;
  const trim=art?10**(((r.stage==="release"?art[1]:art[2])+contextual+canonicalTrim+art5MaterialTrim+art6MaterialTrim+art7MaterialTrim)/20):1;
  const gain=(peak>1e-6?Math.min(3.0,target/peak):1)*trim;
  for(let i=0;i<length;i++)out[i]!*=gain;
  return out;
}
export const SONIC_SAMPLE_RATE=SR;
