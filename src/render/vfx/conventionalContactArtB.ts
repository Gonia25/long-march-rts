/** Remaining twelve conventional exact-ID Contact-Only atlas profiles.
 * Decorative receiving-envelope art on one already confirmed native pair.
 * No source emission, real or game targeting, flight changes, new contact,
 * gameplay state, persistent status, gore, or hidden-position information. */
import type {ParticlePool,RibbonKind} from './particles';
import type {InteractionOutcome,InteractionRecipe} from './interactionArt';
type Stroke=readonly [normal:number,tangent:number,height:number,endNormal:number,endTangent:number,endHeight:number,weight:number];
type Accent=readonly [normal:number,tangent:number,height:number,turn:number,weight:number];
type Family='fineReceipt'|'warmBloom'|'hullBloom';
interface ConventionalProfileB {
 readonly names:readonly [string,string];readonly family:Family;
 readonly primary:readonly [Stroke,Stroke];readonly secondary:Stroke;
 readonly chip:Accent;readonly cloud:Accent;readonly finish:Accent;
 /** True only where the existing approved renderer spectacle is already the
  * primary signature. The conventional helper paints a tiny secondary edge. */
 readonly existingPrimary?:true;
}
export const CONVENTIONAL_CONTACT_PROFILES_B={
 gunboat_destroyer:{family:'hullBloom',names:['Escort Impact Bracket','Short Water-Silt Burst'],primary:[[.015,-.23,.20,.12,-.17,.035,.94],[.12,-.17,.035,.16,.18,.07,.76]],secondary:[.045,-.13,.025,.135,.18,.095,.57],chip:[.035,.035,.075,.39,.87],cloud:[.045,-.07,.06,-.34,.83],finish:[.045,.10,.01,.30,.67]},
 attack_sub:{family:'hullBloom',names:['Sub-Surface Foam Nick','Bubble-Edge Knot'],primary:[[.02,-.16,.045,.095,-.035,.12,.68],[.095,-.035,.12,.12,.13,.035,.54]],secondary:[.03,-.08,.015,.09,.11,.06,.41],chip:[.03,.015,.045,.37,.68],cloud:[.035,-.035,.055,-.28,.61],finish:[.03,.065,.015,.33,.51]},
 dreadnought_bb:{family:'hullBloom',names:['Capital Armor Bloom','Heavy Water Cuff'],primary:[[.015,-.29,.085,.16,-.075,.28,1.15],[.16,-.075,.28,.19,.27,.11,.93]],secondary:[.055,-.22,.025,.15,.22,.07,.73],chip:[.055,.035,.085,.49,1.08],cloud:[.055,-.09,.055,-.41,.99],finish:[.055,.14,.015,.40,.84]},
 fleet_carrier:{family:'hullBloom',names:['Deck-Wing Receipt','Naval Mist Fan'],primary:[[.015,-.22,.055,.13,-.055,.23,.91],[.055,.04,.22,.16,.23,.065,.74]],secondary:[.045,-.15,.025,.15,.17,.085,.55],chip:[.045,.025,.07,.44,.89],cloud:[.045,-.07,.075,-.30,.78],finish:[.035,.09,.015,.33,.62]},
 missile_destroyer:{family:'hullBloom',names:['Aegis Facet Flash','Naval Gray Halo'],primary:[[.025,-.18,.075,.145,-.015,.255,1.04],[.145,-.015,.255,.185,.20,.07,.84]],secondary:[.055,-.16,.045,.15,.17,.135,.60],chip:[.04,.035,.085,.47,.94],cloud:[.045,-.075,.075,-.37,.89],finish:[.04,.115,.015,.35,.72]},
 nuclear_sub:{family:'hullBloom',names:['Deep Contact Cuff','Heavy Foam Petals'],primary:[[.025,-.22,.12,.09,-.02,.04,.88],[.09,-.02,.04,.145,.22,.12,.70]],secondary:[.035,-.17,.025,.13,.16,.06,.55],chip:[.04,.03,.065,.49,.79],cloud:[.045,-.065,.055,-.43,.85],finish:[.045,.105,.015,.47,.72]},
 supercarrier:{family:'hullBloom',names:['Carrier Hull Facet Bloom','Sea-Deck Grain Fringe'],primary:[[.03,-.255,.115,.135,-.045,.27,1.06],[.055,.045,.25,.185,.23,.075,.88]],secondary:[.055,-.17,.035,.16,.19,.105,.67],chip:[.045,.04,.085,.53,.98],cloud:[.055,-.085,.06,-.38,.88],finish:[.055,.13,.02,.40,.78]},
 atgm_squad:{family:'warmBloom',names:['Angular Panel Receipt','Soot-Glass Pocket'],primary:[[.025,-.17,.08,.14,.015,.245,1.03],[.14,.015,.245,.17,.19,.065,.82]],secondary:[.05,-.135,.035,.15,.155,.095,.63],chip:[.04,.03,.085,.52,.94],cloud:[.045,-.075,.065,-.36,.91],finish:[.045,.105,-.015,.35,.75]},
 stealth_bomber:{family:'warmBloom',names:['Tall Stealth Plume','Sable Ember Edge'],existingPrimary:true,primary:[[0,0,0,0,0,0,0],[0,0,0,0,0,0,0]],secondary:[.025,-.11,.025,.075,.105,.065,.38],chip:[.025,.035,.055,.26,.56],cloud:[.025,-.04,.045,-.19,.34],finish:[.025,.065,-.01,.22,.43]},
 hero_a12:{family:'warmBloom',names:['Desert Contact Crest','Sandglass Dust Drop'],primary:[[.02,-.205,.125,.12,-.01,.255,1.01],[.12,-.01,.255,.16,.20,.065,.80]],secondary:[.05,-.125,.035,.14,.155,.11,.61],chip:[.045,.035,.08,.43,.91],cloud:[.045,-.08,.065,-.34,.83],finish:[.045,.12,-.015,.31,.73]},
 merc_contract_marksman:{family:'fineReceipt',names:['Contract Notch','Ash Grain Tick'],primary:[[.015,-.115,.11,.075,-.025,.035,.65],[.055,.03,.13,.115,.115,.075,.51]],secondary:[.03,-.075,.025,.085,.08,.055,.34],chip:[.025,.015,.055,.30,.61],cloud:[.025,-.035,.035,-.21,.48],finish:[.025,.055,-.01,.18,.41]},
 merc_shock_flamer:{family:'warmBloom',names:['Short Flame Petal','Cinder Dust Receipt'],primary:[[.02,-.18,.065,.13,-.045,.235,.91],[.13,-.045,.235,.16,.17,.09,.72]],secondary:[.05,-.14,.025,.15,.15,.10,.54],chip:[.04,.035,.075,.48,.85],cloud:[.045,-.055,.045,-.31,.79],finish:[.045,.095,-.02,.36,.66]},
} as const satisfies Record<string,ConventionalProfileB>;

export type ConventionalContactIdB=keyof typeof CONVENTIONAL_CONTACT_PROFILES_B;
export const CONVENTIONAL_CONTACT_SIGNATURES_B=Object.freeze(Object.fromEntries(Object.entries(CONVENTIONAL_CONTACT_PROFILES_B).map(([id,p])=>[id,p.names])) as Record<ConventionalContactIdB,readonly [string,string]>);
export const CONVENTIONAL_CONTACT_FAMILIES_B=Object.freeze(Object.fromEntries(Object.entries(CONVENTIONAL_CONTACT_PROFILES_B).map(([id,p])=>[id,p.family])) as Record<ConventionalContactIdB,Family>);
export function isConventionalContactB(id:string):id is ConventionalContactIdB{return Object.hasOwn(CONVENTIONAL_CONTACT_PROFILES_B,id);}

/** Existing fitted receiver point and current actual material are given by
 * the ordinary renderer receipt. 4 low/8 high pool entries max, approved
 * stealth spectacle secondary only 1 low/3 high. */
export function paintConventionalContactB(pool:ParticlePool,low:boolean,id:ConventionalContactIdB,recipe:InteractionRecipe,
 x:number,y:number,z:number,nx:number,nz:number,severity:number,outcome:InteractionOutcome,seed:number):void{
 const p:ConventionalProfileB=CONVENTIONAL_CONTACT_PROFILES_B[id],loss=Math.max(0,Math.min(1,severity)),gone=outcome!=='survives';
 if(!Number.isFinite(x+y+z+nx+nz)||!Number.isFinite(loss)||(!gone&&loss<=0))return;
 const size=recipe.scale*(.83+.26*loss),mirror=(seed&1)?1:-1,tx=-nz*mirror,tz=nx*mirror;
 const ground=recipe.receiver==='earth',wet=recipe.receiver==='wet',soft=recipe.receiver==='soft'||recipe.receiver==='mounted';const py=ground?.105:y;
 const height=(h:number)=>Math.max(ground?.045:.025,py+h*size);
 const markKind:RibbonKind=soft?'scree':recipe.mark;
 function mark(s:Stroke,subtle=false){const [a,b,h,A,B,H,power]=s;
  // Wet art is attached to the observed receiving anchor, never an unseen
  // submerged route or an invented second waterline contact.
  const kind=wet?'wake':ground?'scuff':subtle?'scree':markKind;
  pool.ribbon(kind,x+(nx*a+tx*b)*size,height(h),z+(nz*a+tz*b)*size,
   x+(nx*A+tx*B)*size,height(H),z+(nz*A+tz*B)*size,power*size);
 }
 function material(kind:Parameters<ParticlePool['scatter']>[0],accent:Accent,n:number,seedOffset:number){const [a,b,h,turn,power]=accent;
  pool.scatter(kind,x+(nx*a+tx*b)*size,height(h),z+(nz*a+tz*b)*size,
   nx*.67+tx*turn,nz*.67+tz*turn,n,seed+seedOffset,power*size);
 }
 if(p.existingPrimary){
  // Existing Tall Stealth Plume has its own approved renderer spectacle.
  // Sable Ember Edge is only a very small local material fringe. No new
  // plume, hot flash, smoke cloud, blast radius, fire or source effect.
  if(!low){mark(p.secondary,true);material(recipe.chips,p.chip,1,13);}
  material(recipe.finish,p.finish,1,53);return;
 }
 mark(p.primary[0]);if(!low){mark(p.primary[1]);mark(p.secondary);}
 material(recipe.chips,p.chip,low?1:2,13);
 material(recipe.cloud,p.cloud,1,29);
 material(recipe.finish,p.finish,gone&&!low?2:1,53);
}
