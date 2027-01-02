/** Two exact source-specific fictional status application contact pairs.
 * Short local abstract appearance only; no real substance, injury, lethal
 * action, additional status, duration, damage or concealed source marker. */
import type {MotifElement,VisualMotifRecipe} from "../signatures/signatureRecipe";
type Raw=readonly [MotifElement["kind"],number,number,number,number,number,MotifElement["palette"],number,number,number];
const elem=(r:Raw):MotifElement=>({kind:r[0],offset:[r[1],r[2]],scale:[r[3],r[4]],rotation:r[5],palette:r[6],opacity:r[7],start:r[8],span:r[9],width:.066});
const make=(id:string,label:string,description:string,index:number,raw:readonly Raw[]):VisualMotifRecipe=>({
 name:label,description,shapeId:`covert_status_${id}_${index}`,anchor:"receiver",elements:raw.map(elem),fadeFraction:index===1?.79:.94,
});
export const COVERT_STATUS_RECEIPTS=Object.freeze({
 merc_apothecary_hitman:[
  make("merc_apothecary_hitman","Apothecary Glass Nick","Tiny translucent fictional teal-gold facet and subdued inert flecks, on actual native application only.",1,[
   ["facet",-.08,.09,.16,.17,.48,"cyan",.73,.12,2.2],["facet",.08,.12,.13,.19,-.37,"warmMetal",.64,.12,2.2],["facet",.16,.025,.048,.055,.20,"cloth",.55,.12,2.2],
  ]),
  make("merc_apothecary_hitman","Quiet Vapor Receipt","Pale local wispy fold closes at the confirmed recipient, no status duration implied.",2,[
   ["arc",-.035,.12,.25,.19,-.45,"cloth",.58,.2,2.1],["arc",.07,.15,.19,.23,.62,"cyan",.49,2.3,1.8],
  ]),
 ],
 merc_venom_hitman:[
  make("merc_venom_hitman","Venom Facet Pin","Small dark-edged translucent inert facet flickers at the actual native recipient surface.",1,[
   ["facet",-.085,.13,.20,.16,-.54,"earth",.70,.12,2.2],["facet",.035,.13,.16,.18,.36,"cyan",.67,.12,2.2],["bar",.11,.04,.11,.041,.72,"stone",.52,.12,2.2],
  ]),
  make("merc_venom_hitman","Muted Status Veil","Thin desaturated short local veil and unequal fleck fade on the confirmed application only.",2,[
   ["arc",.025,.095,.28,.22,.21,"cyan",.52,.45,2.8],["arc",-.045,.16,.23,.19,-.53,"stone",.49,2.6,1.8],["facet",.14,.18,.052,.065,.16,"cloth",.46,.12,2.2],
  ]),
 ],
} as const);
export type CovertStatusId=keyof typeof COVERT_STATUS_RECEIPTS;
export function isCovertStatus(id:string|undefined):id is CovertStatusId{return !!id&&Object.hasOwn(COVERT_STATUS_RECEIPTS,id);}
