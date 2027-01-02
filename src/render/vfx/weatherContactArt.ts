import type {ImpactEvent} from "../../sim/world/fieldEvents";
import type {VisualMotifRecipe,MotifElement} from "../signatures/signatureRecipe";
import type {MotifEffects} from "../signatures/motifEffects";
/** The two native field kinds uniquely catalogued to Weather Controller are
 * art labels only. No receiving actor, hidden source, new radius, disable,
 * contact or simulation outcome is inferred. */
const part=(kind:MotifElement["kind"],x:number,y:number,w:number,h:number,rotation:number,palette:MotifElement["palette"],opacity:number,start=0,span=1):MotifElement=>({kind,offset:[x,y],scale:[w,h],rotation,palette,opacity,start,span,width:.075});
const glass=(kind:"ion"|"seismic"):VisualMotifRecipe=>({name:"Atmospheric Glass Fold",description:"Three discontinuous transparent facets briefly fold over the already observed local field.",shapeId:`weather_glass_fold_${kind}`,anchor:"receiver",fadeFraction:.95,receiptMaterial:"glass",elements:[part("facet",-.35,.20,.53,.42,-.57,kind==="ion"?"cyan":"steel",.74),part("facet",.12,.34,.49,.33,.32,kind==="ion"?"violet":"cloth",.68),part("arc",.32,.08,.56,.27,-.28,"cloth",.62,.24,2.4)]});
const gravel=(kind:"ion"|"seismic"):VisualMotifRecipe=>({name:"Static Gravel Blend",description:"Three asymmetric short local material grains settle in the same genuine field; not a new receiver or marker.",shapeId:`weather_static_gravel_${kind}`,anchor:"receiver",fadeFraction:.82,receiptMaterial:kind==="ion"?"hologram":"facet",receiptDelay:.07,elements:[part("facet",-.20,.03,.15,.13,.61,kind==="ion"?"cyan":"stone",.8),part("bar",.064,.06,.24,.14,-.38,kind==="ion"?"violet":"earth",.72),part("facet",.25,.04,.16,.13,-.41,kind==="ion"?"steel":"warmMetal",.74)]});
export const WEATHER_CONTACT_ART=Object.freeze({ion:[glass("ion"),gravel("ion")],seismic:[glass("seismic"),gravel("seismic")]});
export function weatherContactArt(event:ImpactEvent,motifs:MotifEffects):boolean {
 if(event.kind!=="ion"&&event.kind!=="seismic")return false;
 const [first,second]=WEATHER_CONTACT_ART[event.kind];if(!Number.isFinite(event.x+event.y+event.radius)||event.radius<=0)return false;
 // A small existing-field-centered local ornament only, well inside the
 // observed field. No additional world-space area or persistent object.
 const scale=Math.min(1.45,event.radius*.48);
 const a=motifs.emit(first!,event.x,.34,event.y,scale),b=motifs.emit(second!,event.x,.21,event.y,scale*.79);return a||b;
}
