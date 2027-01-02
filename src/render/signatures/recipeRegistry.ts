import { marchRig } from "../marchRig";
import { hasEraUnit } from "../eraUnits/wardrobe";
import { validLocalSignature,type LocalSignatureRecipe,type SignatureBody } from "./signatureRecipe";
import { LAND_SIGNATURE_RECIPES } from "./landProfiles";
import { SUPPORT_PROFILES } from "./supportProfiles";
import { RANGED_FOOT_PROFILES } from "./rangedFootProfiles";
import { MACHINE_PROFILES } from "./machineProfiles";
import { AIR_PROFILES } from "./airProfiles";
import { NAVAL_PROFILES } from "./navalProfiles";
import { MOUNTED_PROFILES } from "./mountedProfiles";
import { COVERT_PROFILES } from "./covertProfiles";
const rigs:readonly SignatureBody[]=["foot","horse","walker","rolling","vessel","air","hover"];
/** Deliberately opt-in activation: source data can describe additional work,
 * support or cast cues, but those stay dormant until their actual observer
 * and authored rig are independently qualified. No fallback signature. */
export function qualifyReleaseRecipes(recipes:Readonly<Record<string,LocalSignatureRecipe>>){
  const active:Record<string,LocalSignatureRecipe>=Object.create(null),dormant:Record<string,string>=Object.create(null);
  const shapeIds=new Set<string>(),gestureIds=new Set<string>();
  for(const [id,r] of Object.entries(recipes)){
    const rig=rigs[marchRig(id).kind];
    if(id!==r.id||!validLocalSignature(r))dormant[id]="invalid authored recipe";
    else if(!hasEraUnit(id))dormant[id]="bespoke or unsupported rendered kit";
    else if(shapeIds.has(r.visual.shapeId)||gestureIds.has(r.movement.gestureId))dormant[id]="duplicate authored signature ID";
    else if(r.movement.bodyFamily!==rig)dormant[id]="rendered rig mismatch";
    else if(r.signal&&r.signal!=="release")dormant[id]="actual event adapter not yet qualified";
    else {active[id]=r;shapeIds.add(r.visual.shapeId);gestureIds.add(r.movement.gestureId);}
  }
  return {active:Object.freeze(active),dormant:Object.freeze(dormant)};
}
// Explicitly merge only independently qualified family modules here. Source
// preparation for the other 158 authored profiles never activates a fallback.
export const RELEASE_RECIPES=qualifyReleaseRecipes({...LAND_SIGNATURE_RECIPES,...SUPPORT_PROFILES,...RANGED_FOOT_PROFILES,...MACHINE_PROFILES,...AIR_PROFILES,...NAVAL_PROFILES,...MOUNTED_PROFILES,...COVERT_PROFILES});
