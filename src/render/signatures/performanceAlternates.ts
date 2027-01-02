import {MAX_POSE_CHANNELS,type PoseChannels} from './signatureRecipe';
/** Two distinct theatrical local body expressions chosen by the already
 * observed presentation ordinal. This augments the existing four pose channels
 * without new shaders, instances, geometry, effects or simulated events.
 * No practical weapon operation, and no contact-frame pose changes. */
interface PerformanceAlternate {readonly family:number;readonly first:readonly [PoseChannels,PoseChannels];readonly second:readonly [PoseChannels,PoseChannels]}
const a=(family:number,first:PerformanceAlternate['first'],second:PerformanceAlternate['second']):PerformanceAlternate=>({family,first,second});
// Exact already-qualified native motion signature names, never a generic
// fallback to other actors with a similar appearance.
export const PERFORMANCE_ALTERNATES:Readonly<Record<string,PerformanceAlternate>>=Object.freeze({
 // Each branch is an absolute authored local silhouette target; a bounded
 // phase blend, not a generic additive amplitude ramp. Opposite diagonal
 // targets make successive native performance cycles visibly distinct.
 'Bell Weight':a(1,[[.17,-.40,.27,-.17],[.15,.31,-.18,.15]],[[.09,.38,.34,-.13],[.10,-.33,.16,.07]]),
 'Bastion Hinge':a(2,[[.22,.19,-.12,-.17],[.08,-.24,.15,.13]],[[.14,-.25,.16,.15],[.19,.14,-.21,-.105]]),
 'Tournament Sculpture':a(3,[[.075,.26,.23,.15],[.045,-.24,-.11,-.15]],[[.10,-.19,.25,.10],[.035,.28,.09,-.08]]),
 'Crowned Sweep':a(3,[[.06,.38,.30,-.14],[.05,-.27,-.17,.12]],[[.085,-.33,.36,.10],[.10,.32,.13,-.09]]),
 'Legion Marble':a(4,[[.18,.34,-.23,.16],[.09,-.31,.17,-.13]],[[.11,-.35,.27,.12],[.15,.28,-.14,.11]]),
 'Stout Turntable':a(5,[[.17,-.35,.22,-.16],[.08,.32,-.12,.14]],[[.12,.37,-.16,.16],[.145,-.31,.20,-.08]]),
 'Workhorse Compress':a(6,[[.235,.19,.12,.19],[.18,-.21,-.16,-.16]],[[.19,-.23,-.14,.17],[.225,.17,.13,.105]]),
 'Athletic Compress':a(5,[[.145,.28,.18,-.16],[.07,-.24,-.14,.12]],[[.18,-.26,-.105,.13],[.055,.27,.20,-.11]]),
 'Slate Shoulder Ease':a(7,[[.055,-.15,.065,-.105],[.045,.14,-.075,.055]],[[.075,.12,-.085,.08],[.04,-.15,.08,-.04]]),
 'Boot-and-Shoulder Settle':a(8,[[.17,-.20,.14,-.15],[.085,.23,-.13,.11]],[[.105,.24,-.12,.13],[.155,-.19,.16,-.08]]),
});
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
function shape(family:number,t:number,returning:boolean):number{
 const bell=4*t*(1-t);
 switch(family){case 1:return bell*(returning?1.12-.72*t:.45+.75*t);case 2:return bell*bell*(returning?.92+.16*t:1.04);case 3:return bell*(.84+.16*bell);case 4:return bell*(returning?.8+.35*t:1.12-.46*t);case 5:return bell*(returning?1.15-.62*t:1.2-.48*t)*(returning?1:.8+.2*bell);case 6:return bell*(.72+.28*Math.abs(2*t-1))+.32*bell*bell;case 7:return bell*bell*bell;case 8:return bell*(.62+.38*bell)*(returning?1:.74+.26*t);default:return 0;}
}
/** Mutates only the renderer's existing reused scratch tuple. Nothing is
 * added at contact, incoming-hit observation, no-cue, fully parked, or while
 * an unsupported/hidden actor has no authoritative visible active pose. */
export function addPerformanceAlternate(name:string,gesture:number,releaseAge:number,recovery:number,travelWeight:number,ordinal:number,out:Float32Array):void{
 const r=PERFORMANCE_ALTERNATES[name];if(!r||!Number.isFinite(gesture)||!Number.isFinite(travelWeight)||gesture===0||gesture>=.62)return;
 const pre=gesture<0,confirmed=Number.isFinite(releaseAge)&&releaseAge>=0&&releaseAge<Math.max(1,recovery);
 if(!pre&&!confirmed)return;
 const t=pre?clamp(-gesture):clamp(gesture/.62),amount=clamp(shape(r.family,t,!pre)*1.12)*(1-.9*clamp(travelWeight));
 if(amount<=0)return;
 const c=((ordinal&1)?r.first:r.second)[pre?0:1];
 for(let i=0;i<4;i++){const cap=MAX_POSE_CHANNELS[i]!;out[i]=Math.max(-cap,Math.min(cap,out[i]!+(c[i]!-out[i]!)*amount));}
}
