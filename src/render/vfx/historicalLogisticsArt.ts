/** Historical peaceful contact-only motifs at exact native owner-visible
 * logistics event points. No passenger IDs, cargo, hidden information,
 * additional resource, invented dock, actor, movement or gameplay. */
import {MachineLogisticsKind,type MachineLogisticsKindValue} from "../../sim/world/visibleMachineLogistics";
import type {MotifElement,VisualMotifRecipe} from "../signatures/signatureRecipe";
type Raw=readonly [MotifElement["kind"],number,number,number,number,number,MotifElement["palette"],number,number,number];
const elem=(r:Raw):MotifElement=>({kind:r[0],offset:[r[1],r[2]],scale:[r[3],r[4]],rotation:r[5],palette:r[6],opacity:r[7],start:r[8],span:r[9],width:.075});
const make=(id:string,label:string,description:string,index:number,raw:readonly Raw[]):VisualMotifRecipe=>({
 name:label,description,receiptMaterial:(id.startsWith("fishing")||id==="steam_trawler")&&index===1||(id==="log_ferry"||id==="troop_galley")&&index===2?"wet":"facet",shapeId:`historical_logistics_${id}_${index}`,anchor:"receiver",elements:raw.map(elem),fadeFraction:index===1?.79:.94,
});
export const HISTORICAL_LOGISTICS_ART=Object.freeze({
 log_ferry:[
  make("log_ferry","Timber Step Puff","Ochre timber dust tuft at the real boarding edge, no added passenger.",1,[
   ["facet",-.12,.06,.22,.21,-.57,"wood",.78,.1,2.1],["facet",.10,.14,.18,.16,.54,"earth",.70,.1,2.2],["bar",.03,.02,.28,.05,.08,"warmMetal",.55,.1,2.1],
  ]),
  make("log_ferry","Shoreline Footprint Tuple","Two short muted wood and water shapes at the exact native unloading point.",2,[
   ["arc",-.14,.045,.27,.11,-.13,"earth",.68,.2,2.8],["arc",.13,.065,.30,.13,.17,"cyan",.57,2.8,2.3],
  ]),
 ],
 troop_galley:[
  make("troop_galley","Gangplank Chevron","Small angled grain chevron briefly closes at genuine boarding edge.",1,[
   ["bar",-.14,.12,.30,.073,.68,"warmMetal",.79,.1,2.2],["bar",.15,.11,.29,.072,-.63,"wood",.77,.1,2.2],["facet",.01,.07,.08,.105,.05,"cloth",.64,.1,2.2],
  ]),
  make("troop_galley","Oar-Side Foam Receipt","Three uneven shore foam commas close at actual unloading, no wake trail.",2,[
   ["arc",-.19,.06,.22,.12,-.36,"cyan",.70,.31,2.4],["arc",.02,.09,.26,.13,.15,"cloth",.70,.45,2.1],["arc",.20,.04,.18,.10,.55,"cyan",.56,2.6,2.3],
  ]),
 ],
 steam_transport:[
  make("steam_transport","Steel Threshold Gleam","Two split metallic threshold gleams at the genuine boarding edge.",1,[
   ["bar",-.20,.095,.33,.065,.29,"steel",.80,.1,2.2],["bar",.16,.11,.31,.061,-.22,"cloth",.79,.1,2.2],["facet",.0,.22,.07,.13,.16,"warmMetal",.59,.1,2.2],
  ]),
  make("steam_transport","Pier Silt Fan","Compact three neutral silt slopes settle at the actual unloading point.",2,[
   ["facet",-.18,.065,.20,.14,-.46,"stone",.73,.1,2.2],["facet",.04,.13,.18,.17,.1,"earth",.71,.1,2.2],["facet",.19,.04,.18,.13,.52,"stone",.63,.1,2.2],
  ]),
 ],
 fishing_raft:[
  make("fishing_raft","Ripple Nest","Unequal pale water curls at the actual native positive fish-gain point.",1,[
   ["arc",-.13,.06,.29,.15,-.33,"cyan",.71,.22,2.4],["arc",.06,.08,.26,.17,.19,"cloth",.72,2.8,2.3],["arc",.19,.04,.19,.09,.42,"cyan",.54,.5,2.0],
  ]),
  make("fishing_raft","Wicker Drop Receipt","Small tan crossing wicker-like facets at the confirmed existing dock edge.",2,[
   ["bar",-.10,.12,.26,.057,.57,"wood",.76,.1,2.2],["bar",.09,.12,.25,.055,-.48,"warmMetal",.71,.1,2.2],["facet",.0,.045,.08,.10,.11,"earth",.55,.1,2.2],
  ]),
 ],
 fishing_boat:[
  make("fishing_boat","Net-Mesh Speckle","Two crossed thin pale water lines and a small droplet facet at actual harvest.",1,[
   ["bar",-.10,.08,.30,.05,.67,"cyan",.78,.1,2.2],["bar",.10,.12,.30,.05,-.65,"cloth",.74,.1,2.2],["facet",.02,.20,.07,.10,.13,"cyan",.59,.1,2.2],
  ]),
  make("fishing_boat","Gill-Scale Twinkle","Three tiny pale scale-like glints at the actual transfer edge.",2,[
   ["facet",-.19,.10,.095,.13,-.54,"cloth",.76,.1,2.2],["facet",.015,.15,.11,.14,.12,"cyan",.67,.1,2.2],["facet",.20,.08,.084,.11,.52,"steel",.63,.1,2.2],
  ]),
 ],
 steam_trawler:[
  make("steam_trawler","Foam Ladder","Three short staggered parallel foam strips at the already-observed harvest point.",1,[
   ["arc",0,.055,.39,.11,.06,"cyan",.73,.18,2.7],["arc",.07,.15,.31,.12,.07,"cloth",.72,.35,2.2],["arc",.11,.22,.24,.10,.08,"cyan",.55,.5,1.9],
  ]),
  make("steam_trawler","Dock Crate Dust","Three sides of a tiny neutral weathered frame fold at genuine dock deposit; no crate created.",2,[
   ["bar",-.16,.11,.05,.22,.06,"wood",.75,.1,2.2],["bar",.16,.10,.05,.21,-.08,"stone",.69,.1,2.2],["bar",0,.015,.29,.053,.02,"earth",.65,.1,2.2],
  ]),
 ],
} as const);
export function historicalLogisticsArtFor(id:string,kind:MachineLogisticsKindValue):VisualMotifRecipe|undefined{
 if(!Object.hasOwn(HISTORICAL_LOGISTICS_ART,id))return undefined;
 const pair=HISTORICAL_LOGISTICS_ART[id as keyof typeof HISTORICAL_LOGISTICS_ART];
 if(id==="log_ferry"||id==="troop_galley"||id==="steam_transport")
   return kind===MachineLogisticsKind.Board?pair[0]:kind===MachineLogisticsKind.Unload?pair[1]:undefined;
 return kind===MachineLogisticsKind.Harvest?pair[0]:kind===MachineLogisticsKind.Deposit?pair[1]:undefined;
}
