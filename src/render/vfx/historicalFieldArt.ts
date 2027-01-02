import type {ImpactEvent} from "../../sim/world/fieldEvents";
import type {SpectacleEvent} from "./spectacle";
import type {MotifElement,VisualMotifRecipe} from "../signatures/signatureRecipe";
import type {MotifEffects} from "../signatures/motifEffects";
/** Original field-only artistic accents for catalog-unique observed native kinds.
 * Never a fabricated actor, receiver, rule area, damage or status change. */
const part=(kind:MotifElement["kind"],x:number,y:number,w:number,h:number,rotation:number,palette:MotifElement["palette"],opacity:number,start=0,span=1):MotifElement=>({kind,offset:[x,y],scale:[w,h],rotation,palette,opacity,start,span,width:.065});
const make=(name:string,shapeId:string,description:string,elements:MotifElement[],delay=0):VisualMotifRecipe=>({name,shapeId,description,anchor:"receiver",elements,receiptDelay:delay,fadeFraction:.9,receiptMaterial:"facet"});
const storm=(blight:boolean)=>[
 make("Earth-Edge Veil",`storm_earth_veil_${blight?"blight":"tremor"}`,"Low irregular earthen scallops fold into the already visible field.",[part("arc",-.34,.06,.64,.24,-.24,"earth",.72,.1,2.4),part("arc",.24,.12,.48,.28,.46,blight?"cloth":"stone",.62,.4,1.9),part("facet",-.07,.24,.31,.15,.41,"earth",.58)]),
 make("Split Clay Motif",`storm_split_clay_${blight?"blight":"tremor"}`,"Two broken clay facets and a short uneven crease settle locally.",[part("facet",-.2,.04,.22,.11,.44,"earth",.84),part("facet",.23,.06,.18,.13,-.56,"warmMetal",.69),part("bar",.05,.03,.24,.05,-.2,"stone",.72)],.08)];
const elder=(gale:boolean)=>[
 make("Ash Petal Canopy",`elder_ash_petals_${gale?"gale":"ashfall"}`,"Fine overlapping dark petals open as a small local canopy.",[part("facet",-.34,.24,.22,.40,-.73,"cloth",.64),part("facet",.09,.38,.28,.37,.31,"steel",.68),part("facet",.32,.19,.16,.29,.72,gale?"earth":"warmMetal",.62)]),
 make("Wind-Leaf Flicker",`elder_wind_leaf_${gale?"gale":"ashfall"}`,"Curled irregular short leaf and ribbon flecks drift out of the local silhouette.",[part("arc",-.22,.13,.45,.18,.57,"cloth",.78,.2,2.2),part("arc",.18,.24,.37,.13,-.42,"earth",.68,.7,1.5),part("facet",.33,.16,.13,.15,-.6,"steel",.62)],.10)];
const solar=make("Solar Corona Receipt","harbinger_gravity_corona","An open tilted gold and violet solar wreath, only on the already observed gravity field.",[part("arc",-.12,.33,.79,.69,.38,"warmMetal",.82,.3,2.9),part("arc",.14,.37,.62,.56,-.63,"violet",.72,.5,2.5),part("bar",.05,.42,.20,.08,.54,"warmMetal",.72)]);
export const eclipseClosure=make("Eclipse Filament Closure","harbinger_eclipse_filament_closure","Three thin curling dark-gold and violet filaments briefly close around the existing observed corona as it fades.",[part("arc",-.32,.38,.63,.36,-.45,"warmMetal",.83,.4,2.6),part("arc",.29,.35,.60,.28,.49,"cloth",.72,1.1,2.9),part("arc",.10,.20,.42,.20,-.26,"violet",.71,.5,1.8)]);
const fieldRecipes={tremor:storm(false),blight:storm(true),ashfall:elder(false),gale:elder(true),gravity:[solar,{...eclipseClosure,receiptDelay:.15}]};
export const historicalFieldRecipes=Object.freeze(fieldRecipes);
export function isHistoricalField(kind:ImpactEvent["kind"]):kind is keyof typeof fieldRecipes{return Object.hasOwn(fieldRecipes,kind);}
export function paintHistoricalField(event:ImpactEvent,motifs:MotifEffects):boolean{
 if(!isHistoricalField(event.kind)||!Number.isFinite(event.x+event.y+event.radius)||event.radius<=0)return false;
 const [a,b]=fieldRecipes[event.kind];if(!a||!b)return false;
 const scale=Math.min(1.45,event.radius*.48);const first=motifs.emit(a,event.x,.30,event.y,scale),second=motifs.emit(b,event.x,.20,event.y,scale*.86);return first||second;
}
export function paintEclipseClosure(event:SpectacleEvent,motifs:MotifEffects):boolean{
 if(event.kind!=="harbinger"||!Number.isFinite(event.x+event.z+event.reach)||event.reach<=0)return false;
 const scale=Math.min(2.2,event.reach*.48);return motifs.emit(eclipseClosure,event.x,.38,event.z,scale);
}
