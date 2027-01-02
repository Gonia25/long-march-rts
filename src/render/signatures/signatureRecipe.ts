/** Explicit per-character artwork recipe. Dimensionless local presentation
 * only; never game-world speed, range, HP, targeting or attack mechanics.
 * Unsupported events/recipes stay dormant until their actual observer and
 * corresponding native render rig are qualified. */
export type SignatureSignal="release"|"support"|"cast"|"work"|"travel"|"supportArrival"|"transportArrival";
export type SignatureBody="foot"|"horse"|"rolling"|"walker"|"vessel"|"air"|"hover";
export type MotifKind="arc"|"bar"|"facet";
export type MotifPalette="steel"|"warmMetal"|"wood"|"earth"|"stone"|"cyan"|"violet"|"cloth"|"pearl"|"whiteGold"|"jade"|"indigo"|"orchid"|"midnight"|"swarmAmethyst"|"swarmAmber";
export type MotifParticle="chalk"|"wood"|"alloy"|"ion"|"soot"|"grit";
export type PoseChannels=readonly [dip:number,twist:number,opening:number,pitch:number];
export interface MotifElement {
  kind:MotifKind;
  /** Offset and dimensions in a local vertical presentation plane. */
  offset:readonly [number,number];scale:readonly [number,number];
  rotation:number;start:number;span:number;width:number;opacity:number;palette:MotifPalette;
}
export type ReceiptMotionMode="fold"|"peel"|"stitch"|"shear"|"curl"|"pinch"|"fan"|"drop"|"ripple"|"rosette"|"shiver"|"veil";
export interface ReceiptChoreography {
  readonly mode:ReceiptMotionMode;
  /** Local decorative effect time and per-element stagger, neither gameplay timing nor a new event. */
  readonly life:number;readonly stagger:number;readonly spread:number;readonly twist:number;readonly lift:number;readonly pulse:number;
}
export interface VisualMotifRecipe {
  name:string;description:string;shapeId:string;anchor:"source"|"receiver"|"both";
  elements:readonly MotifElement[];particle?:MotifParticle;
  /** Optional normalized visual fade character (not native event duration). */
  fadeFraction?:number;
  /** Optional local decorative material style; previous flat motifs unchanged. */
  receiptMaterial?:"facet"|"glass"|"wet"|"hologram";
  receiptDelay?:number;
  /** Only the explicitly authored premium machine surfaces use broken local material grain. */
  receiptMicrograin?:boolean;
  /** Select the richer broken-material core only for individually reviewed local motifs. */
  receiptRichMaterial?:boolean;
  /** Optional small local material-fold angle in radians, not a trajectory. */
  receiptRelief?:number;
  /** Individually reviewed Swarm-only ribbed petal / contracting grain surface finish. */
  receiptLattice?:"petal"|"grain";
  receiptChoreography?:ReceiptChoreography;
}
export interface LocalPoseRecipe {
  name:string;description:string;gestureId:string;bodyFamily:SignatureBody;
  prepare:PoseChannels;release:PoseChannels;settle:PoseChannels;
  settleFraction:number;travelAttenuation:number;alternateTwist:boolean;
}
export interface LocalSignatureRecipe {
  id:string;visual:VisualMotifRecipe;movement:LocalPoseRecipe;signal?:SignatureSignal;
}
export const MAX_POSE_CHANNELS:PoseChannels=[.25,.45,.42,.20];
const KINDS=new Set<MotifKind>(["arc","bar","facet"]),PALETTES=new Set<MotifPalette>(["steel","warmMetal","wood","earth","stone","cyan","violet","cloth","pearl","whiteGold","jade","indigo","orchid","midnight","swarmAmethyst","swarmAmber"]);
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(v:number)=>{v=clamp(v);return v*v*(3-2*v);};
/** Evaluate authored coefficients against an existing observed local cue.
 * No positive release or settling curve is manufactured from a guard. */
export function sampleLocalPose(recipe:LocalPoseRecipe,gesture:number,releaseAge:number,recovery:number,travelWeight:number,ordinal:number,out:Float32Array):void {
  out.fill(0);
  if(!Number.isFinite(gesture)||!Number.isFinite(travelWeight))return;
  const pre=smooth(-gesture),post=smooth(gesture),confirmed=Number.isFinite(releaseAge)&&releaseAge>=-1&&releaseAge<Math.max(1,recovery);
  const drive=confirmed?post:0;
  const settle=confirmed&&releaseAge>=0?Math.sin(Math.PI*clamp(releaseAge/Math.max(1,recovery*recipe.settleFraction)))*drive:0;
  const motion=1-clamp(recipe.travelAttenuation)*clamp(travelWeight);
  for(let i=0;i<4;i++){
    const side=i===1&&recipe.alternateTwist&&!(ordinal&1)?-1:1,cap=MAX_POSE_CHANNELS[i]!;
    out[i]=Math.max(-cap,Math.min(cap,(recipe.prepare[i]!*pre+recipe.release[i]!*drive+recipe.settle[i]!*settle)*motion*side));
  }
}
/** Strict read-only validation for activation; invalid or missing recipes are
 * never approximated with a generic signature. */
export function validLocalSignature(recipe:LocalSignatureRecipe):boolean {
  const r=recipe.movement,v=recipe.visual;
  return !!recipe.id&&!!r.gestureId&&!!v.shapeId&&!!r.name&&!!v.name&&v.elements.length>0&&v.elements.length<=3&&(v.fadeFraction===undefined||Number.isFinite(v.fadeFraction)&&v.fadeFraction>=0&&v.fadeFraction<=1)&&
    [r.prepare,r.release,r.settle].every(c=>c.length===4&&c.every((x,i)=>Number.isFinite(x)&&Math.abs(x)<=MAX_POSE_CHANNELS[i]!))&&
    r.settleFraction>0&&r.settleFraction<=1&&r.travelAttenuation>=0&&r.travelAttenuation<=1&&
    v.elements.every(e=>KINDS.has(e.kind)&&PALETTES.has(e.palette)&&e.offset.length===2&&e.scale.length===2&&[...e.offset,...e.scale,e.rotation,e.start,e.span,e.width,e.opacity].every(Number.isFinite)&&
      e.scale.every(x=>x>0&&x<=1.5)&&e.offset.every(x=>Math.abs(x)<=1.5)&&e.width>0&&e.width<=.15&&e.opacity>0&&e.opacity<=.9&&Math.abs(e.span)<=2*Math.PI);
}
