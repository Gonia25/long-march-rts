/** Thirty conventional historical game actors from the exact Contact-Only
 * atlas. Receiving-surface art only, gated by existing native paired contact
 * and display-arrival pipeline. No source effect, new hit, gameplay state,
 * target selection, flight behavior, or hidden information. */
import type { ParticlePool,RibbonKind } from './particles';
import type { InteractionOutcome,InteractionRecipe } from './interactionArt';
type Stroke=readonly [normal:number,tangent:number,height:number,endNormal:number,endTangent:number,endHeight:number,weight:number];
type Accent=readonly [normal:number,tangent:number,height:number,turn:number,weight:number];
type Family='fineReceipt'|'warmBloom'|'hullBloom';
interface ConventionalProfile {
 readonly family:Family;
 readonly names:readonly [string,string];
 /** Local geometry entirely on the one genuine fitted receiving envelope. */
 readonly primary:readonly [Stroke,Stroke];
 readonly secondary:Stroke;
 readonly chip:Accent;
 readonly cloud:Accent;
 readonly finish:Accent;
}

// Distinct joined/disconnected contours and separate secondary material
// silhouettes, not hue swaps. All values are compact game-model art units.
export const CONVENTIONAL_CONTACT_PROFILES={
 trench_stormtrooper:{family:'warmBloom',names:['Churned Earth Notch','Cinder Envelope'],primary:[[0,-.19,.04,.13,.01,.23,.96],[.13,.01,.23,.07,.23,.015,.71]],secondary:[.04,-.15,-.025,.12,.17,.025,.55],chip:[.035,.04,.045,.36,.91],cloud:[.01,-.065,.025,-.28,.92],finish:[.025,.09,-.015,.24,.68]},
 armored_car:{family:'fineReceipt',names:['Rivet Rosette','Gray Powder Envelope'],primary:[[.02,-.12,.17,.08,.105,-.05,.80],[.03,-.12,-.03,.095,.135,.18,.65]],secondary:[.045,-.13,.04,.10,.12,.11,.44],chip:[.025,.035,.075,.49,.79],cloud:[.055,-.075,.035,-.23,.73],finish:[.02,.08,-.02,.17,.51]},
 mobile_flak:{family:'warmBloom',names:['Air-Surface Ember Specks','Cloud-Petal Cap'],primary:[[.025,-.115,.075,.045,-.065,.13,.71],[.08,.04,.045,.10,.115,.115,.48]],secondary:[.02,-.12,.16,.075,.095,.135,.36],chip:[.025,.025,.07,.34,.68],cloud:[.025,-.045,.13,-.30,.63],finish:[.03,.065,.035,.20,.43]},
 recon_gun_truck:{family:'fineReceipt',names:['Halftrack Panel Tick','Skirmisher Dust Knot'],primary:[[.018,-.16,.19,.09,-.135,.015,.79],[.09,-.135,.015,.12,.17,.065,.65]],secondary:[.035,.025,.02,.085,.16,.13,.48],chip:[.03,-.035,.06,.24,.78],cloud:[.045,.06,.018,-.41,.69],finish:[.035,-.10,.01,.34,.55]},
 aa_gun_squad:{family:'fineReceipt',names:['Crew Surface Tick','Air-Mist Notch'],primary:[[.015,-.10,.09,.045,-.035,.12,.63],[.08,.045,.015,.105,.115,.075,.48]],secondary:[.025,-.055,.16,.085,.045,.12,.35],chip:[.025,-.02,.07,.47,.68],cloud:[.015,.05,.105,-.24,.52],finish:[.03,-.04,.025,.13,.39]},
 heavy_mg:{family:'fineReceipt',names:['Heavy Stitch Cluster','Dust Strip Curtain'],primary:[[.02,-.20,.12,.075,-.02,.145,.84],[.05,.025,.105,.12,.19,.08,.64]],secondary:[.035,-.17,.02,.095,.18,.035,.51],chip:[.04,.02,.065,.27,.87],cloud:[.035,-.03,.04,-.50,.77],finish:[.025,.09,-.025,.52,.62]},
 landship_tank:{family:'warmBloom',names:['Iron-Rim Flash','Track-Plate Dust Scallop'],primary:[[.015,-.27,.09,.13,-.065,.26,1.12],[.13,-.065,.26,.115,.24,.10,.88]],secondary:[.03,-.22,.025,.13,.20,-.01,.70],chip:[.045,.02,.085,.55,1.08],cloud:[.03,-.075,.018,-.35,1.04],finish:[.055,.12,-.02,.29,.86]},
 biplane_fighter:{family:'fineReceipt',names:['Canvas-Surface Spark','Airframe Dust Tick'],primary:[[.02,-.105,.075,.065,.04,.105,.64],[.045,.045,.105,.10,.115,.055,.47]],secondary:[.03,-.065,.015,.06,.07,.025,.32],chip:[.025,.02,.055,.28,.59],cloud:[.025,-.02,.07,-.19,.42],finish:[.025,.045,.015,.18,.34]},
 trench_rifleman:{family:'fineReceipt',names:['Gravel Needle','Muted Dust Collar'],primary:[[.01,-.11,.03,.095,.075,.205,.78],[.055,.045,.105,.135,.14,.12,.48]],secondary:[.035,-.15,.005,.105,.14,.035,.41],chip:[.025,.025,.07,.42,.76],cloud:[.04,-.065,.02,-.25,.62],finish:[.02,.05,-.015,.20,.52]},
 heavy_howitzer:{family:'warmBloom',names:['Uneven Fire Knot','Chalk-Black Afterpuff'],primary:[[.02,-.24,.10,.16,-.055,.28,1.19],[.16,-.055,.28,.18,.235,.055,.91]],secondary:[.065,-.20,.015,.16,.17,.11,.70],chip:[.045,.015,.10,.44,1.12],cloud:[.055,-.09,.075,-.37,1.09],finish:[.055,.11,-.025,.32,.88]},
 recon_jeep:{family:'fineReceipt',names:['Road-Speck Chevron','Dust Cap'],primary:[[.025,-.17,.13,.10,-.005,.035,.74],[.10,-.005,.035,.13,.16,.12,.56]],secondary:[.02,-.10,.045,.09,.095,.065,.39],chip:[.03,.02,.045,.38,.72],cloud:[.03,.055,.02,-.34,.57],finish:[.02,-.075,-.015,.25,.46]},
 biplane_bomber:{family:'warmBloom',names:['Early Bomber Fire Petal','Short Soot Fan'],primary:[[.01,-.20,.065,.115,-.04,.24,1.0],[.115,-.04,.24,.16,.16,.07,.78]],secondary:[.05,-.13,.025,.14,.18,.09,.58],chip:[.045,.025,.08,.47,.94],cloud:[.055,-.07,.06,-.41,.92],finish:[.04,.105,-.01,.32,.68]},
 at_rifleman:{family:'fineReceipt',names:['Hard-Surface Star Nick','Dark Impact Collar'],primary:[[.045,-.02,.09,.14,.18,.23,.93],[.045,-.02,.09,.08,-.20,.02,.72]],secondary:[.05,-.02,.09,.13,.045,-.08,.55],chip:[.035,.035,.07,.52,.89],cloud:[.03,-.055,.04,-.27,.82],finish:[.03,.09,-.01,.23,.64]},
 hero_a10:{family:'fineReceipt',names:['Anatolian Contact Chevron','Stone-Gray Petal'],primary:[[.015,-.19,.14,.115,.015,.035,.90],[.115,.015,.035,.08,.17,.22,.71]],secondary:[.045,-.125,.025,.13,.12,.10,.52],chip:[.03,.025,.065,.35,.80],cloud:[.035,-.055,.05,-.31,.71],finish:[.045,.06,.015,.21,.56]},
 bazooka_squad:{family:'warmBloom',names:['Amber Contact Flash-Fold','Chipped Ember Tuft'],primary:[[.02,-.18,.06,.15,-.01,.255,1.08],[.15,-.01,.255,.16,.195,.095,.78]],secondary:[.045,-.11,.015,.15,.13,.105,.62],chip:[.04,.045,.08,.48,1.01],cloud:[.055,-.045,.045,-.34,.91],finish:[.05,.11,-.025,.33,.79]},
 modern_sniper:{family:'fineReceipt',names:['Fine Needle Receipt','Slate Pinch'],primary:[[.025,-.085,.06,.085,.045,.11,.61],[.06,.04,.08,.105,.115,.095,.43]],secondary:[.025,-.05,.02,.065,.065,.045,.31],chip:[.02,.015,.045,.25,.57],cloud:[.025,-.025,.025,-.16,.43],finish:[.015,.035,-.01,.11,.33]},
 smg_trooper:{family:'fineReceipt',names:['Dot-Cluster Fold','Fine Grain Curtain'],primary:[[.02,-.11,.11,.055,-.075,.145,.68],[.065,.025,.055,.095,.065,.09,.49]],secondary:[.03,-.12,.02,.11,.13,.055,.47],chip:[.035,.015,.065,.53,.80],cloud:[.035,-.035,.025,-.47,.65],finish:[.03,.065,-.015,.40,.48]},
 medium_ap_tank:{family:'warmBloom',names:['Dense Panel Spark','Cold Iron Dust'],primary:[[.025,-.19,.17,.15,.14,.025,1.03],[.045,-.12,.01,.135,.19,.22,.82]],secondary:[.04,-.135,.075,.12,.175,.09,.55],chip:[.045,.035,.09,.47,.98],cloud:[.04,-.08,.04,-.32,.90],finish:[.045,.09,-.025,.29,.77]},
 dive_bomber:{family:'warmBloom',names:['Dive Contact Fold','Chalk-Ember Fringe'],primary:[[.015,-.17,.24,.15,-.02,.035,1.02],[.15,-.02,.035,.19,.17,.155,.79]],secondary:[.04,-.16,.035,.16,.14,.075,.61],chip:[.05,.015,.085,.43,.98],cloud:[.04,-.075,.04,-.39,.86],finish:[.055,.105,-.025,.31,.72]},
 prop_interceptor:{family:'fineReceipt',names:['Prop-Flight Panel Nick','Short Vapor Curl'],primary:[[.015,-.13,.11,.09,-.015,.035,.73],[.09,-.015,.035,.125,.095,.16,.55]],secondary:[.025,-.075,.15,.085,.12,.10,.37],chip:[.025,.02,.065,.36,.71],cloud:[.035,-.04,.095,-.30,.57],finish:[.025,.045,.025,.19,.42]},
 hero_a11:{family:'warmBloom',names:['Command Plate Flash','Iron Flag Fringe'],primary:[[.02,-.22,.18,.12,-.18,.035,1.04],[.12,-.18,.035,.16,.205,.06,.83]],secondary:[.045,-.15,.045,.145,.17,.12,.63],chip:[.04,.03,.085,.49,.99],cloud:[.04,-.07,.045,-.38,.86],finish:[.045,.11,-.02,.34,.76]},
 manpads_squad:{family:'fineReceipt',names:['Aerial Contact Wedge','Soft Vapor Petal'],primary:[[.025,-.12,.045,.12,.015,.19,.78],[.12,.015,.19,.10,.14,.075,.58]],secondary:[.035,-.07,.13,.085,.095,.105,.37],chip:[.025,.025,.07,.41,.76],cloud:[.025,-.035,.10,-.25,.59],finish:[.03,.065,.015,.20,.43]},
 main_battle_tank:{family:'warmBloom',names:['Heavy Impact Coin','Black-Gold Granule Fringe'],primary:[[.015,-.255,.065,.15,-.055,.28,1.17],[.15,-.055,.28,.16,.25,.075,.92]],secondary:[.045,-.19,.035,.17,.19,.025,.73],chip:[.055,.035,.09,.52,1.10],cloud:[.055,-.085,.055,-.33,1.02],finish:[.055,.13,-.025,.37,.87]},
 supersonic_jet:{family:'fineReceipt',names:['Air-Skin Diamond','Compressed Mist Dot'],primary:[[.015,-.135,.075,.10,.01,.205,.77],[.10,.01,.205,.105,.135,.065,.59]],secondary:[.03,-.055,.065,.08,.055,.045,.33],chip:[.03,.015,.075,.37,.72],cloud:[.025,-.02,.085,-.21,.51],finish:[.025,.035,.025,.12,.39]},
 assault_marine:{family:'fineReceipt',names:['Contact Chevron','Chalk Snap-Out'],primary:[[.02,-.15,.165,.095,-.015,.04,.84],[.095,-.015,.04,.13,.17,.155,.67]],secondary:[.055,-.12,.02,.13,.12,.07,.52],chip:[.035,.03,.07,.47,.82],cloud:[.045,-.055,.04,-.45,.70],finish:[.035,.085,-.015,.38,.59]},
 heavy_he_tank:{family:'warmBloom',names:['Ember Fold','Smolder Tile'],primary:[[.015,-.23,.06,.14,-.095,.27,1.15],[.14,-.095,.27,.18,.23,.135,.90]],secondary:[.065,-.17,.03,.17,.19,.115,.69],chip:[.045,.035,.095,.44,1.11],cloud:[.055,-.085,.07,-.37,1.05],finish:[.045,.12,-.025,.34,.88]},
 rocket_artillery:{family:'warmBloom',names:['Contact Petal Cluster','Soot-Tip Scatter'],primary:[[.02,-.22,.09,.135,.015,.26,1.10],[.135,.015,.26,.18,.22,.08,.87]],secondary:[.045,-.18,.03,.18,.15,.10,.66],chip:[.05,.025,.085,.60,1.04],cloud:[.05,-.07,.055,-.45,.95],finish:[.045,.115,-.02,.40,.80]},
 autocannon_squad:{family:'warmBloom',names:['Auto Contact Star','Metal-Chalk Fringe'],primary:[[.04,.0,.08,.15,.19,.24,.98],[.04,.0,.08,.115,-.19,.025,.77]],secondary:[.055,.01,.08,.15,.075,-.07,.57],chip:[.04,.03,.08,.55,.95],cloud:[.04,-.055,.035,-.34,.82],finish:[.04,.095,-.02,.36,.67]},
 attack_heli:{family:'warmBloom',names:['Hover Receiver Flare','Rotor-Shape Dust Notch'],primary:[[.015,-.20,.08,.135,-.045,.23,1.02],[.135,-.045,.23,.16,.19,.13,.80]],secondary:[.06,-.17,.035,.13,.145,.075,.57],chip:[.045,.025,.08,.45,.97],cloud:[.04,-.07,.045,-.40,.88],finish:[.045,.09,-.02,.35,.72]},
 mobile_sam:{family:'fineReceipt',names:['Airframe Facet Catch','Soot Sliver'],primary:[[.015,-.145,.10,.12,-.015,.22,.81],[.12,-.015,.22,.14,.135,.065,.62]],secondary:[.045,-.095,.055,.115,.12,.085,.45],chip:[.035,.02,.075,.33,.78],cloud:[.035,-.05,.075,-.29,.70],finish:[.03,.065,.015,.24,.51]},
} as const satisfies Record<string,ConventionalProfile>;

export type ConventionalContactId=keyof typeof CONVENTIONAL_CONTACT_PROFILES;
export const CONVENTIONAL_CONTACT_SIGNATURES=Object.freeze(Object.fromEntries(
 Object.entries(CONVENTIONAL_CONTACT_PROFILES).map(([id,p])=>[id,p.names])) as Record<ConventionalContactId,readonly [string,string]>);
export const CONVENTIONAL_CONTACT_FAMILIES=Object.freeze(Object.fromEntries(
 Object.entries(CONVENTIONAL_CONTACT_PROFILES).map(([id,p])=>[id,p.family])) as Record<ConventionalContactId,Family>);
export function isConventionalContact(id:string):id is ConventionalContactId{return Object.hasOwn(CONVENTIONAL_CONTACT_PROFILES,id);}

/** Called by the existing confirmed native display-arrival receipt, not the
 * source or flight path. Existing pools/budgets only: 4 low/8 high maximum.
 * Physical-looking work stays local and decorative, matched to actual
 * receiver material. The two motifs share exactly one native endpoint. */
export function paintConventionalContact(pool:ParticlePool,low:boolean,id:ConventionalContactId,recipe:InteractionRecipe,
 x:number,y:number,z:number,nx:number,nz:number,severity:number,outcome:InteractionOutcome,seed:number):void{
 const p=CONVENTIONAL_CONTACT_PROFILES[id],loss=Math.max(0,Math.min(1,severity)),gone=outcome!== 'survives';
 if(!gone&&loss<=0)return;
 if(!Number.isFinite(x+y+z+nx+nz)||!Number.isFinite(loss))return;
 const size=recipe.scale*(.83+.26*loss),mirror=(seed&1)?1:-1;
 const tx=-nz*mirror,tz=nx*mirror;
 const ground=recipe.receiver==='earth',wet=recipe.receiver==='wet',soft=recipe.receiver==='soft'||recipe.receiver==='mounted';
 const py=ground?.105:y;
 const height=(h:number)=>Math.max(ground?.045:.025,py+h*size);
 const markKind:RibbonKind=soft?'scree':recipe.mark;
 function mark(s:Stroke,secondary=false){
  const [a,b,h,A,B,H,power]=s;
  // Wet receiving surface stays at its actual display anchor. No second
  // waterline impact on a hull merely because its type is naval.
  const kind=wet?'wake':ground?'scuff':secondary&&soft?'scree':markKind;
  pool.ribbon(kind,x+(nx*a+tx*b)*size,height(h),z+(nz*a+tz*b)*size,
   x+(nx*A+tx*B)*size,height(H),z+(nz*A+tz*B)*size,power*size);
 }
 function material(kind:Parameters<ParticlePool['scatter']>[0],accent:Accent,n:number,seedOffset:number){
  const [a,b,h,turn,power]=accent;
  pool.scatter(kind,x+(nx*a+tx*b)*size,height(h),z+(nz*a+tz*b)*size,
   nx*.67+tx*turn,nz*.67+tz*turn,n,seed+seedOffset,power*size);
 }
 mark(p.primary[0]);
 if(!low){mark(p.primary[1]);mark(p.secondary,true);}
 material(recipe.chips,p.chip,low?1:2,13);
 material(recipe.cloud,p.cloud,1,29);
 material(recipe.finish,p.finish,gone&&!low?2:1,53);
}
