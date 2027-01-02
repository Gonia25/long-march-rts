import { SUPPORT_PROFILES } from "./supportProfiles";
export { supportArrivalSignal } from "./observedSignals";
import { sampleLocalPose, type LocalSignatureRecipe } from "./signatureRecipe";

/** These nine names describe ONLY the visible kit settling after locomotion.
 * They do not identify a healer, recipient, heal, conversion or target. */
export const SUPPORT_ARRIVAL_IDS = Object.freeze([
  "hearth_shaman", "temple_oracle", "field_chaplain", "psi_splicer",
  "singularity_harmonizer","field_medic","trauma_team","nano_medic","bio_restorer",
] as const);
const labels = [
  ["Amber Staff Patina", "Staff-borne Rest"],
  ["Laurel Cloth Fold", "Column Recenter"],
  ["Linen Harness Fold", "Measured Halt"],
  ["Violet Harness Facet", "Diamond Recenter"],
  ["Pearlescent Kit Seam", "Harmonic Rest"],
  ["Folded Linen Glint", "Rescuer's Rest"],
  ["Ivory Kit Reflection", "Tandem Settle"],
  ["Porcelain Case Facets", "Nurture Recenter"],
  ["Jade Case Reflections", "Restorer's Rest"],
] as const;
/** Existing authored geometric palettes retained, source anchor only.
 * Alternative is deliberately NOT the original source/recipient aid recipe. */
export const SUPPORT_ARRIVAL_PROFILES: Readonly<Record<string, LocalSignatureRecipe>> = Object.freeze(
  Object.fromEntries(SUPPORT_ARRIVAL_IDS.map((id,i)=>{
    const base=SUPPORT_PROFILES[id]!, [visual,movement]=labels[i]!;
    return [id,{...base,signal:"supportArrival" as const,visual:{...base.visual,name:visual,shapeId:base.visual.shapeId+"_arrival",
      anchor:"source" as const,description:"Small body-local equipment or material accent after observed travel settles; not an aid effect."},
      movement:{...base.movement,name:movement,gestureId:base.movement.gestureId+"_arrival",
        description:"Distinct local upper-body and carried-gear recenter after an observed native travel stop, without displacement or assistance."}}];
  }))
);
export const SUPPORT_ARRIVAL_RECOVERY=12;
/** Bounded continuous local arrival ease, independent of heal gesture.
 * Do not enable a pose on missing, future, stale or resumed-moving cues. */
export function sampleSupportArrivalPose(recipe:LocalSignatureRecipe,age:number,travelWeight:number,ordinal:number,out:Float32Array):void {
  out.fill(0);
  if(SUPPORT_ARRIVAL_PROFILES[recipe.id]!==recipe||!Number.isFinite(age)||age<0||age>=SUPPORT_ARRIVAL_RECOVERY||
      !Number.isFinite(travelWeight)||travelWeight>.68)return;
  const phase=age/SUPPORT_ARRIVAL_RECOVERY;
  const amp=Math.sin(Math.PI*phase)*Math.pow(1-phase,.32);
  sampleLocalPose(recipe.movement,amp,age,SUPPORT_ARRIVAL_RECOVERY,travelWeight,ordinal,out);
}
