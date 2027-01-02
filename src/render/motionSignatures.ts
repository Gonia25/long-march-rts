import { sampleLocalPose,type LocalPoseRecipe,type LocalSignatureRecipe,type VisualMotifRecipe,type MotifPalette,type SignatureBody } from "./signatures/signatureRecipe";
import { RELEASE_RECIPES } from "./signatures/recipeRegistry";
import { SUPPORT_ARRIVAL_PROFILES } from "./signatures/supportArrival";
import { TRANSPORT_ARRIVAL_PROFILES } from "./signatures/transportArrival";
import { SUPPORT_PROFILES } from "./signatures/supportProfiles";
import { NAVAL_WORK_PROFILES } from "./signatures/navalProfiles";
import { RECON_TRAVEL_PROFILES } from "./signatures/reconTravelProfiles";
import { qualifyObservedSignatureRecipes } from "./signatures/observedSignatureRecipes";
import type { BufferAttribute } from "three";
/** Authored presentation profiles. Only mapped IDs opt in. No game rules,
 * command fields, simulation timing or authored model geometry are involved. */
export type VisualSignatureShape = "crescent"|"dustFan"|"wisp"|"seam"|"upperHalo"|"motif";
export type MotionSignatureKind = "bellWeight"|"pendulumReturn"|"bootShoulder"|"anvilBalance"|"monolithUnfold"|"recipe";
export interface VisualSignatureProfile {
  name:string;shape:VisualSignatureShape;anchor:"source"|"receiver"|"both";
  palette:"steel"|"timber"|"khaki"|"foundry"|"obsidian"|MotifPalette;
  recipe?:VisualMotifRecipe;
  /** Relative scale of a brief local decorative accent. */ scale:number;
}
export interface MotionSignatureProfile {
  name:string;kind:MotionSignatureKind;bodyFamily:SignatureBody;
  recipe?:LocalPoseRecipe;
  observed?:LocalSignatureRecipe;
  /** Small visual-only variation in local pose, not unit displacement. */ amplitude:number;
  /** Fraction of the already observed recovery used to weight settling. */ settle:number;
  asymmetry:number;
}
export interface SignatureProfile { visual:VisualSignatureProfile;movement:MotionSignatureProfile }
export const PHASE_ONE_SIGNATURES:Readonly<Record<string,SignatureProfile>>=Object.freeze({
  bastion_swordsman:{visual:{name:"Iron Crescent Afterimage",shape:"crescent",anchor:"source",palette:"steel",scale:.92},movement:{name:"Bell Weight",kind:"bellWeight",bodyFamily:"foot",amplitude:1,settle:.82,asymmetry:.88}},
  trebuchet:{visual:{name:"Timber Echo",shape:"dustFan",anchor:"both",palette:"timber",scale:1.04},movement:{name:"Pendulum Return",kind:"pendulumReturn",bodyFamily:"rolling",amplitude:1,settle:1,asymmetry:.18}},
  trench_rifleman:{visual:{name:"Khaki Breath",shape:"wisp",anchor:"source",palette:"khaki",scale:.76},movement:{name:"Boot-and-Shoulder Settle",kind:"bootShoulder",bodyFamily:"foot",amplitude:1,settle:.72,asymmetry:.54}},
  combat_walker:{visual:{name:"Foundry Seam",shape:"seam",anchor:"both",palette:"foundry",scale:.94},movement:{name:"Anvil Balance",kind:"anvilBalance",bodyFamily:"walker",amplitude:1,settle:.87,asymmetry:.93}},
  singularity_colossus:{visual:{name:"Obsidian Halo",shape:"upperHalo",anchor:"both",palette:"obsidian",scale:1.12},movement:{name:"Monolith Unfold",kind:"monolithUnfold",bodyFamily:"walker",amplitude:1,settle:1,asymmetry:.16}},
});
const EXTENDED_SIGNATURES:Readonly<Record<string,SignatureProfile>>=Object.freeze(Object.fromEntries(Object.entries(RELEASE_RECIPES.active).map(([id,r])=>[id,{
  visual:{name:r.visual.name,shape:"motif",anchor:r.visual.anchor,palette:r.visual.elements[0]!.palette,scale:1,recipe:r.visual},
  movement:{name:r.movement.name,kind:"recipe",bodyFamily:r.movement.bodyFamily,amplitude:1,settle:r.movement.settleFraction,asymmetry:0,recipe:r.movement},
} satisfies SignatureProfile])));
export const OBSERVED_SIGNATURE_RECIPES=qualifyObservedSignatureRecipes({...SUPPORT_PROFILES,...NAVAL_WORK_PROFILES,...RECON_TRAVEL_PROFILES,...SUPPORT_ARRIVAL_PROFILES,...TRANSPORT_ARRIVAL_PROFILES}).active;
const OBSERVED_SIGNATURES:Readonly<Record<string,SignatureProfile>>=Object.freeze(Object.fromEntries(Object.entries(OBSERVED_SIGNATURE_RECIPES).map(([id,r])=>[id,{
  visual:{name:r.visual.name,shape:"motif",anchor:"source",palette:r.visual.elements[0]!.palette,scale:1,recipe:r.visual},
  movement:{name:r.movement.name,kind:"recipe",bodyFamily:r.movement.bodyFamily,amplitude:1,settle:r.movement.settleFraction,asymmetry:0,recipe:r.movement,observed:r},
} satisfies SignatureProfile])));
export function motionSignature(id:string):SignatureProfile|undefined {return PHASE_ONE_SIGNATURES[id]??EXTENDED_SIGNATURES[id]??OBSERVED_SIGNATURES[id];}
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(v:number)=>{v=clamp(v);return v*v*(3-2*v);};
/** Evaluate four bounded additional local-pose channels (dip, torso twist,
 * arm opening, pitch). Use the existing signed gesture and actual observed
 * release age, never invent a release or extend the native unit's order.
 * `out` is a reused scratch vector; no per-actor allocation on the paint path. */
export function sampleMotionSignature(profile:MotionSignatureProfile,gesture:number,releaseAge:number,recovery:number,travelWeight:number,ordinal:number,out:Float32Array):void {
  if(profile.kind==="recipe"&&profile.recipe){sampleLocalPose(profile.recipe,gesture,releaseAge,recovery,travelWeight,ordinal,out);return;}
  out.fill(0);
  if(!Number.isFinite(gesture)||!Number.isFinite(travelWeight))return;
  const pre=smooth(-gesture),post=smooth(gesture),moving=1-.90*clamp(travelWeight);
  // Before an observed release only the already-native guard contributes.
  const confirmed=Number.isFinite(releaseAge)&&releaseAge>=-1&&releaseAge<Math.max(1,recovery);
  const settle=confirmed&&releaseAge>=0 ? Math.sin(Math.PI*clamp(releaseAge/Math.max(1,recovery*profile.settle)))*post : 0;
  const drive=confirmed?post:0;
  const side=(ordinal&1)?1:-1;
  const scale=profile.amplitude*moving,asym=side*profile.asymmetry;
  let dip=0,twist=0,opening=0,pitch=0;
  switch(profile.kind){
    case "bellWeight": dip=.11*pre+.15*drive+.05*settle;twist=asym*(.28*pre-.36*drive);opening=.14*drive;pitch=-.11*pre+.16*drive-.04*settle;break;
    case "pendulumReturn":dip=.035*pre+.055*drive;twist=.045*asym*(pre-drive);pitch=-.06*pre+.09*drive-.045*settle;break;
    case "bootShoulder":dip=.12*pre+.09*drive+.06*settle;twist=asym*(.16*pre-.08*drive);pitch=-.12*pre+.08*drive;opening=.045*drive;break;
    case "anvilBalance":dip=.20*pre+.16*drive+.08*settle;twist=asym*(.25*pre-.16*drive);opening=.25*pre-.15*drive;pitch=-.13*pre+.11*drive;break;
    case "monolithUnfold":dip=.11*pre+.22*drive+.065*settle;twist=asym*(.12*pre-.10*drive);opening=.38*pre+.20*drive;pitch=-.10*pre+.095*drive;break;
    case "recipe":return;
  }
  out[0]=dip*scale;out[1]=twist*scale;out[2]=opening*scale;out[3]=pitch*scale;
}
/** Signature slots are Float32; compare the exact destination bytes before
 * writing. Idle, repeated and already-cleared slots incur no upload. */
export function setSignatureValues(attr:BufferAttribute,index:number,x:number,y:number,z:number,w:number):boolean {
  const a=attr.array,k=index*4;
  if(a[k]===x&&a[k+1]===y&&a[k+2]===z&&a[k+3]===w)return false;
  attr.setXYZW(index,x,y,z,w);return true;
}
/** Union unconsumed GPU ranges with this frame's dirty interval. A render
 * skipped by the browser must not lose previously pending slot bytes. */
export function uploadSignatureRange(attr:BufferAttribute,start:number,end:number):void {
  if(!(end>start))return;
  for(const range of attr.updateRanges){start=Math.min(start,range.start/4);end=Math.max(end,(range.start+range.count)/4);}
  attr.clearUpdateRanges();attr.addUpdateRange(start*4,(end-start)*4);attr.needsUpdate=true;
}
/** Applied after the existing pose, before the unchanged planar placement.
 * Feet remain on the existing ground; the upper silhouette and its held
 * objects share the extra body transform in both color and shadow passes. */
export const SIGNATURE_VERTEX = /* glsl */`
#ifdef MARCH_SIGNATURE
  if(dot(abs(instanceSignature),vec4(1.))>.00001 && instanceMarch.w>=0.) {
    #ifdef MARCH_AVATAR_RHYTHM
    if(instanceSignature.z==-2.){
      // Avatar-only local counterbalance follows the six hand poses.
      float level=instanceSignature.x+instanceSignature.y;
      mat2 lean=marchTurn(.048*level);
      mat2 twist=marchTurn(instanceSignature.w);
      vec2 local=transformed.yz-vec2(1.40,0.);
      transformed.yz=lean*local+vec2(1.40,0.);
      transformed.xz=twist*transformed.xz;
      posedNormal.yz=lean*posedNormal.yz;
      posedNormal.xz=twist*posedNormal.xz;
      transformed.y-=.028*level;
    }else
    #endif
    {
    float held=float(marchMotion.z>=82. && marchMotion.z<=100.);
    float kind=floor(instanceMarch.w*.5);
    // Whole hull/air/hover bodies keep their authored local base and do
    // not inherit human torso or foot anatomy. Horse rider upper weighting
    // remains distinct from the mount. Pilot foot/rolling/walker unchanged.
    float upper=kind>=4.?1.:kind==1.?max(held,smoothstep(.75,1.65,position.y)):max(held,smoothstep(.22,1.10,position.y));
    float pivotY=kind>=4.?max(.20,transformed.y-position.y+(kind==4.?.20:.60)):.55;
    mat2 bodyPitch=marchTurn(instanceSignature.w*upper);
    mat2 bodyTwist=marchTurn(instanceSignature.y*upper);
    transformed.yz=bodyPitch*(transformed.yz-vec2(pivotY,0.))+vec2(pivotY,0.);
    transformed.xz=bodyTwist*transformed.xz;
    posedNormal.yz=bodyPitch*posedNormal.yz;
    posedNormal.xz=bodyTwist*posedNormal.xz;
    if(held>0.) {
      float opening=instanceSignature.z*sign(position.x);
      mat2 armOpen=marchTurn(opening);
      vec2 pivotOffset=marchMotion.xy*(1./64.);
      vec2 local=vec2(pivotOffset.y,pivotOffset.x);
      transformed.xy+=armOpen*local-local;
      posedNormal.xy=armOpen*posedNormal.xy;
    }
    transformed.y-=instanceSignature.x*upper;
    }
  }
#endif
`;
