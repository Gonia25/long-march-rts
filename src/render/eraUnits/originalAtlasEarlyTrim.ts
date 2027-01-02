import type { Form } from './form';
/** Fitted original atlas cues, reusing actual model triangles and existing motion. */
export const ORIGINAL_V4_EARLY_TRIM=Object.freeze({
 flint_spearman:'Geometric chest apron of three large leaf-shaped woven panels',
 shortbowman:'Sun-yellow diagonal quiver band and matching single sleeve stripes',
 composite_bow:'Bold crescent across the shoulder wrap',
 storm_caller:'Storm-cloud crown of bent ceremonial twigs and pale ribbons',
 temple_oracle:'Golden celestial waist disk, simplified at strategic scale',
 elder_prophet:'Rosette hem ribbon, simplified at strategic scale',
 field_medic:'Pale wrapped bandage carried on the actual medical bag',
});
type XY=readonly [number,number];
type Part={points:readonly XY[];ink:number;faces?:readonly number[]};
const p=(ink:number,...points:XY[]):Part=>({ink,points});
const leaf=(ink:number,x:number,h:number):Part=>p(ink,[x-.039,.035],[x+.039,.035],[x,-h]);
const leafs=[leaf(0xc59057,-.083,.113),leaf(0xf0dda8,0,.151),leaf(0xc59057,.083,.113)];
const stripe=(y:number):Part=>p(0xffcb58,[-.052,y+.008],[-.045,y+.035],[.052,y-.008],[.045,y-.035]);
const crescent:Part={ink:0xffe6ba,points:[[-.08,.065],[-.051,-.052],[.051,-.052],[.08,.065],[.035,.007],[-.035,.007]],faces:[0,1,5,1,2,5,2,4,5,2,3,4]};
const crown=[p(0xece0bd,[-.095,.02],[-.056,.087],[-.012,-.047]),p(0xece0bd,[.012,-.047],[.056,.087],[.095,.02])];
const triangles=(parts:readonly Part[])=>parts.reduce((n,a)=>n+(a.faces?a.faces.length/3:a.points.length-2),0);
export function atlasEarlyTrim(f:Form,id:string,range:{body:[number,number];arm?:[number,number];head:[number,number];equipment?:[number,number]},far=false):void {
 const cap=far?20:f.close?440:150;
 const fit=(r:readonly [number,number], anchors:readonly XY[], parts:readonly Part[])=>{
  if(f.triangleCount+triangles(parts)>cap)return false;
  return anchors.some(a=>f.fitSurfaceArtwork(r[0],r[1],a,parts));
 };
 switch(id){
  case 'flint_spearman':
   if(!f.close){ // Close already has draped leaves; move missing artwork up on simplified tiers.
    if(!fit(range.body,far?[[0,1.08],[0,1.16]]:[[0,.96],[0,1.04]],leafs)&&far)
      if(!fit(range.body,[[0,1.11],[0,1.17]],[p(0xc59057,[-.11,.04],[0,.04],[-.04,-.11]),p(0xf0dda8,[0,.04],[.11,.04],[.04,-.11])]))
        fit(range.body,[[0,1.11],[0,1.17]],[p(0xf0dda8,[-.075,.055],[.075,.055],[0,-.095])]);
   }break;
  case 'shortbowman':
   if(far){if(!fit(range.body,[[-.09,1.11],[-.06,1.13]],[stripe(.025)]))
     fit(range.body,[[-.09,1.11],[-.06,1.13]],[p(0xffcb58,[-.055,.052],[.065,-.047],[.02,-.018])]);}
   else if(range.arm)fit(range.arm,[[-.24,1.19],[-.21,1.13],[-.25,1.10]],[stripe(.035),stripe(-.035)]);
   break;
  case 'composite_bow':
   if(!f.close){
    if(!fit(range.body,far?[[.10,1.14],[.07,1.12]]:[[.14,1.21],[.09,1.16]],[crescent])&&far)
      if(!fit(range.body,[[.07,1.15],[.06,1.12]],[p(0xffe6ba,[-.07,.04],[-.034,-.05],[0,0]),p(0xffe6ba,[0,0],[.034,-.05],[.07,.04])]))
        fit(range.body,[[.07,1.15],[.06,1.12]],[p(0xffe6ba,[-.05,.05],[.06,.02],[-.012,-.06])]);
   }break;
  case 'temple_oracle': { // Existing close celestial badge is preserved.
   if(!f.close){const disk=p(0xf0cd75,[0,.06],[.055,.03],[.055,-.03],[0,-.06],[-.055,-.03],[-.055,.03]);
     if(far)fit(range.body,[[0,.96],[0,1.03]],[p(0xf0cd75,[-.068,.045],[.068,.045],[0,-.063])]);
     else fit(range.body,[[0,.85],[0,.91],[0,.96]],[disk]);}
   break;}
  case 'elder_prophet': { // Existing close rosette hem is preserved.
   if(!f.close){const hem=[p(0xccb579,[-.12,.025],[.12,.025],[.105,-.023],[-.105,-.02]),p(0x5d675e,[-.06,.023],[0,-.023],[.06,.023])];
     if(far)fit(range.body,[[0,.78],[0,.9]],[p(0xccb579,[-.09,.025],[.09,.025],[0,-.05])]);
     else fit(range.body,[[0,.72],[0,.78],[0,.85]],hem);}
   break;}
  case 'field_medic': // Only on the real carried bag; never pretend the far body is that bag.
   if(!f.close&&range.equipment)fit(range.equipment,[[.37,.78],[.37,.74]], [p(0xffefd5,[-.066,.038],[.066,.038],[.066,-.025],[-.066,-.025])]);
   break;
  case 'storm_caller': // Full twig crown close/combat; simplify ribbon shapes on existing far crest.
   if(far&&!fit(range.head,[[0,1.58],[0,1.55]],crown))
     fit(range.head,[[0,1.58],[0,1.55]],[p(0xece0bd,[-.045,.04],[.045,.04],[0,-.05])]);
   break;
 }
}
