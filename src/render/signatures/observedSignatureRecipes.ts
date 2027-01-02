import {SUPPORT_ARRIVAL_IDS,sampleSupportArrivalPose} from "./supportArrival";
import {sampleTransportArrivalPose} from "./transportArrival";
import {marchRig} from "../marchRig";
import {hasEraUnit} from "../eraUnits/wardrobe";
import type {SnapshotEntity} from "../types";
import {observedSignatureSignal,type ObservedSignatureSignal} from "./observedSignals";
import {sampleLocalPose,validLocalSignature,type LocalSignatureRecipe,type SignatureBody} from "./signatureRecipe";

/** Explicit observed-role candidate IDs. Never promote a release profile,
 * support treatment, civilian, transport or other unproven role by fallback. */
export const OBSERVED_CAST_IDS=Object.freeze(["storm_caller","elder_prophet","weather_controller","singularity_harbinger"] as const);
export const OBSERVED_FISHING_IDS=Object.freeze(["fishing_raft","fishing_boat","steam_trawler","auto_harvester_ship"] as const);
export const OBSERVED_RECON_TRAVEL_IDS=Object.freeze(["scout_hound","obs_balloon","sensor_drone","recon_satellite"] as const);
export const OBSERVED_TRANSPORT_ARRIVAL_IDS=Object.freeze(["hover_carrier"] as const);
const expected = new Map<string,ObservedSignatureSignal>([
  ...OBSERVED_TRANSPORT_ARRIVAL_IDS.map(id=>[id,"transportArrival"] as const),
  ...OBSERVED_CAST_IDS.map(id=>[id,"cast"] as const),
  ...OBSERVED_FISHING_IDS.map(id=>[id,"work"] as const),
  ...OBSERVED_RECON_TRAVEL_IDS.map(id=>[id,"travel"] as const),
  ...SUPPORT_ARRIVAL_IDS.filter(id=>id!=="hearth_shaman").map(id=>[id,"supportArrival"] as const),
]);
const rigs:readonly SignatureBody[]=["foot","horse","walker","rolling","vessel","air","hover"];

/** Source-only candidate selection from independently authored recipes and
 * actual fitted rigs, with no registry activation or shared renderer change.
 * Only the exact explicitly observed adapters may qualify. */
export function qualifyObservedSignatureRecipes(recipes:Readonly<Record<string,LocalSignatureRecipe>>){
  const active:Record<string,LocalSignatureRecipe>=Object.create(null),dormant:Record<string,string>=Object.create(null);
  const shapes=new Set<string>(),gestures=new Set<string>();
  for(const [id,r] of Object.entries(recipes)){
    const signal=expected.get(id);
    if(!signal)dormant[id]="no confirmed observed-role adapter";
    else if(r.id!==id||r.signal!==signal||!validLocalSignature(r))dormant[id]="invalid observed recipe";
    else if(!hasEraUnit(id)||r.movement.bodyFamily!==rigs[marchRig(id).kind])dormant[id]="rendered rig mismatch";
    else if(r.visual.anchor!=="source")dormant[id]="observed source-only anchor required";
    else if(shapes.has(r.visual.shapeId)||gestures.has(r.movement.gestureId))dormant[id]="duplicate observed signature ID";
    else{active[id]=r;shapes.add(r.visual.shapeId);gestures.add(r.movement.gestureId);}
  }
  return {active:Object.freeze(active),dormant:Object.freeze(dormant)};
}

/** Choose the candidate cue from the actual current catalog type, never
 * caller-supplied role text. `lastCueTick` is the renderer's last consumed
 * native source cue (or absent after reset); no duplicate same-tick paint.
 * Caller passes consecutive raw filtered rows, omits known retired/reused
 * slots and clears its per-source history on seek/gap/visibility loss. */
export function observedSignatureRecipeForSource(
  qualified:Readonly<Record<string,LocalSignatureRecipe>>,
  unitIdByTypeIndex:readonly string[],
  previous:SnapshotEntity|undefined,current:SnapshotEntity,
  previousTick:number,tick:number,lastCueTick?:number,
):LocalSignatureRecipe|undefined{
  if(lastCueTick!==undefined && (!Number.isSafeInteger(lastCueTick)||tick<=lastCueTick))return undefined;
  const id=unitIdByTypeIndex[current.typeIndex],recipe=id===undefined?undefined:qualified[id],signal=id===undefined?undefined:expected.get(id);
  if(!recipe||recipe.id!==id||recipe.visual.anchor!=="source"||!signal||recipe.signal!==signal)return undefined;
  return observedSignatureSignal(previous,current,previousTick,tick,signal)?recipe:undefined;
}

/** Use only the already-observed positive native presentation envelope, e.g.
 * existing cast or fishing haul gesture and its observed age/recovery. Caller
 * supplies these from the native observer, not from an invented timer.
 * Negative preparation or missing/expired observation cannot produce a new
 * cosmetic pose. No world transform, action or gameplay field is affected. */
export function sampleObservedSignaturePose(
  recipe:LocalSignatureRecipe,gesture:number,observedAge:number,recovery:number,
  travelWeight:number,ordinal:number,out:Float32Array,
):void{
  if(recipe.signal==="supportArrival"){sampleSupportArrivalPose(recipe,observedAge,travelWeight,ordinal,out);return;}
  if(recipe.signal==="transportArrival"){sampleTransportArrivalPose(recipe,observedAge,travelWeight,ordinal,out);return;}
  out.fill(0);
  if(expected.get(recipe.id)!==recipe.signal || (recipe.signal!=="cast"&&recipe.signal!=="work") ||
    !Number.isFinite(observedAge)||!Number.isFinite(recovery)||recovery<=0||observedAge< -1||observedAge>=recovery||
    !Number.isFinite(gesture)||gesture<=0||!Number.isFinite(travelWeight))return;
  sampleLocalPose(recipe.movement,gesture,observedAge,recovery,travelWeight,ordinal,out);
}

/** Motion is solely a local body variation within a verified departure window.
 * Interpolation may precede the cue by a fraction of a tick; no cue is drawn
 * until its actual observed timestamp has arrived. */
export function sampleReconTravelPose(recipe:LocalSignatureRecipe,age:number,travelWeight:number,out:Float32Array):void {
  out.fill(0);
  if(expected.get(recipe.id)!=="travel" || recipe.signal!=="travel" || !Number.isFinite(age) ||
    age<0 || age>=16 || !Number.isFinite(travelWeight))return;
  const gesture=Math.sin(Math.PI*(age+1)/17);
  sampleLocalPose(recipe.movement,gesture,age,16,travelWeight,1,out);
}
