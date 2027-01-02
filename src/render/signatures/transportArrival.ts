import {sampleLocalPose,type LocalSignatureRecipe} from "./signatureRecipe";
/** Source-only, exact visible carrier stop. No cargo handling, passenger,
 * recipient or deployment is inferred. */
export const CARRIER_ARRIVAL_PROFILE:LocalSignatureRecipe=Object.freeze<LocalSignatureRecipe>({
  id:"hover_carrier",signal:"transportArrival",visual:{name:"Harbor Latch Lace",description:"The three original fitted bronze/ivory deck bands reflect a brief left-to-right material glint after an observed native hull stop, then return to the same surface finish. No extra plane or indicator.",shapeId:"harbor_latch_lace",anchor:"source",receiptMaterial:"facet",receiptMicrograin:true,receiptChoreography:{mode:"stitch",life:.38,stagger:.11,spread:.18,twist:-.07,lift:.007,pulse:.08},fadeFraction:.93,elements:[
    {kind:"arc",offset:[-.18,.12],scale:[.13,.14],rotation:.13,start:1.6,span:1.8,width:.012,opacity:.54,palette:"warmMetal"},
    {kind:"arc",offset:[-.015,.12],scale:[.12,.15],rotation:.02,start:1.75,span:1.5,width:.010,opacity:.45,palette:"cloth"},
    {kind:"arc",offset:[.17,.115],scale:[.13,.14],rotation:-.09,start:1.55,span:1.65,width:.012,opacity:.52,palette:"warmMetal"}
  ]},movement:{name:"Weighted Deck Recenter",description:"A small controlled hull pitch settles back over its own existing suspension after an actual visible stop, no invented load or unload.",gestureId:"harbor_deck_recenter",bodyFamily:"hover",prepare:[0,0,0,0],release:[.12,.06,0,.115],settle:[.035,-.028,0,-.045],settleFraction:.89,travelAttenuation:.1,alternateTwist:false}
});
export const TRANSPORT_ARRIVAL_PROFILES:Readonly<Record<string,LocalSignatureRecipe>>=Object.freeze({hover_carrier:CARRIER_ARRIVAL_PROFILE});
export function sampleTransportArrivalPose(recipe:LocalSignatureRecipe,age:number,travelWeight:number,ordinal:number,out:Float32Array):void {
 out.fill(0);if(recipe!==CARRIER_ARRIVAL_PROFILE||!Number.isFinite(age)||age<0||age>=15||!Number.isFinite(travelWeight)||travelWeight>.68)return;
 const phase=age/15,amp=Math.sin(Math.PI*phase)*Math.pow(1-phase,.43);
 sampleLocalPose(recipe.movement,amp,age,15,travelWeight,ordinal,out);
 // Geometry-only phase marker; the carrier has no held-hand opening. Other
 // model pose channels never use this reserved negative interval.
 out[2]=-3-phase;
}
