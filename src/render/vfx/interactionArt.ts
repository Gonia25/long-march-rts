/** Cosmetic receiver accents for already-confirmed native historical game
 * contacts. This is an art matrix, not a combat table: nothing here defines
 * permitted targets, projectile paths, damage, movement or additional events. */
import type { Surface } from "../combatArt";
import type { ParticlePool, RibbonKind } from "./particles";

import {CONVENTIONAL_CONTACT_FAMILIES} from "./conventionalContactArt";
import {CONVENTIONAL_CONTACT_FAMILIES_B} from "./conventionalContactArtB";

export type InteractionOutcome="survives"|"removed"|"destroyed";
type SourceFamily="siegeStone"|"blade"|"pole"|"shaft"|"mountedEdge"|"ram"|"fineReceipt"|"warmBloom"|"hullBloom"|"mutedReceipt"|"luminousReceipt";
type Receiver="soft"|"guard"|"mounted"|"hard"|"timber"|"masonry"|"wet"|"earth"|"field"|"aerial";
type AccentParticle=Parameters<ParticlePool["scatter"]>[0];
type Shape="split"|"slice"|"point"|"snap"|"sweep"|"press";
export interface InteractionRecipe {
  readonly family:SourceFamily;
  readonly receiver:Receiver;
  readonly shape:Shape;
  readonly mark:RibbonKind;
  readonly chips:AccentParticle;
  readonly cloud:AccentParticle;
  readonly finish:AccentParticle;
  readonly scale:number;
}
const sources:Readonly<Record<string,SourceFamily>>={
  ...CONVENTIONAL_CONTACT_FAMILIES, ...CONVENTIONAL_CONTACT_FAMILIES_B,
  torsion_catapult:"siegeStone",trebuchet:"siegeStone",
  copper_axeman:"blade",legionary:"blade",bastion_swordsman:"blade",
  merc_veiled_blade:"blade",hero_a3:"blade",hero_a4:"blade",
  flint_spearman:"pole",alloy_phalanx:"pole",halberdier:"pole",merc_sellsword_pike:"pole",hero_a2:"pole",
  bastion_knight:"pole",hero_a6:"pole",
  shortbowman:"shaft",composite_bow:"shaft",heavy_crossbow:"shaft",horse_archer:"shaft",
  river_galley:"shaft",war_trireme:"shaft",
  scout_rider:"mountedEdge",cataphract:"mountedEdge",cuirassier:"mountedEdge",
  merc_desert_raider:"mountedEdge",hero_a5:"mountedEdge",
  battering_ram:"ram",copper_war_cart:"ram",
  matchlock_gunner:"fineReceipt",line_musketeer:"fineReceipt",sharpshooter:"fineReceipt",
  merc_silenced_hitman:"fineReceipt",dragoon:"fineReceipt",breech_rifleman:"fineReceipt",gatling_team:"fineReceipt",
  merc_apothecary_hitman:"fineReceipt",
  scout_hound:"fineReceipt",stealth_fighter:"mutedReceipt",stealth_gunship:"mutedReceipt",
  rail_sniper:"luminousReceipt",de_aa_squad:"luminousReceipt",rail_lance_inf:"luminousReceipt",phase_sniper:"luminousReceipt",
  field_cannon:"warmBloom",siege_breacher_wagon:"warmBloom",merc_privateer_sapper:"warmBloom",
  assault_grenadier:"warmBloom",hero_a7:"warmBloom",hero_a8:"fineReceipt",hero_a9:"warmBloom",
  heavy_quadrireme:"hullBloom",war_galleon:"hullBloom",frigate:"hullBloom",ironclad:"hullBloom",
};
const receiver:Readonly<Partial<Record<Surface,Receiver>>>={
  cloth:"soft",guard:"guard",mounted:"mounted",armor:"hard",machine:"hard",
  wood:"timber",stone:"masonry",concrete:"masonry",earth:"earth",
  woodHull:"wet",metalHull:"wet",sub:"wet",water:"wet",air:"aerial",energy:"field",
};
/** Distinct sculpted contact mark, exposed material fragments, secondary
 * material cloud, and outcome-specific settling cue. Unlisted pairs simply
 * retain the existing art. All recipes require actual confirmed observation. */
type Detail=readonly [RibbonKind,AccentParticle,AccentParticle,AccentParticle,number];
type Table=Readonly<Partial<Record<Receiver,Detail>>>;
const tables:Readonly<Record<SourceFamily,{shape:Shape;rows:Table}>>={
  siegeStone:{shape:"split",rows:{
    soft:["scree","mortar","powder","grit",1.14],
    guard:["scree","mortar","chalk","powder",1.08],
    mounted:["scree","grit","powder","grit",1.19],
    hard:["streak","mortar","chalk","soot",1.13],
    timber:["scree","wood","powder","wood",1.11],
    masonry:["scree","mortar","chalk","grit",1.20],
    wet:["wake","spray","spray","spray",1.11],
    earth:["scuff","grit","powder","grit",1.24],
  }},
  blade:{shape:"slice",rows:{
    soft:["glint","fibre","powder","grit",.78],
    guard:["streak","alloy","powder","grit",.90],
    mounted:["glint","fibre","powder","grit",.96],
    hard:["glint","alloy","soot","slag",.89],
    timber:["glint","wood","powder","wood",.94],
    masonry:["glint","mortar","chalk","grit",.72],
  }},
  pole:{shape:"point",rows:{
    soft:["bolt","fibre","powder","grit",.82],
    guard:["glint","alloy","chalk","grit",.91],
    mounted:["bolt","fibre","powder","grit",1.03],
    hard:["streak","alloy","soot","slag",.92],
    timber:["bolt","wood","powder","wood",.85],
    masonry:["scree","mortar","chalk","grit",.83],
  }},
  shaft:{shape:"snap",rows:{
    soft:["bolt","fibre","powder","grit",.60],
    guard:["bolt","wood","chalk","grit",.70],
    mounted:["bolt","fibre","powder","grit",.77],
    hard:["glint","alloy","chalk","slag",.65],
    timber:["bolt","wood","powder","wood",.76],
    masonry:["scree","mortar","chalk","grit",.66],
    wet:["wake","spray","spray","spray",.75],
  }},
  mountedEdge:{shape:"sweep",rows:{
    soft:["glint","fibre","powder","grit",.96],
    guard:["streak","alloy","powder","grit",1.04],
    mounted:["glint","fibre","powder","grit",1.12],
    hard:["streak","alloy","soot","slag",1.05],
    timber:["glint","wood","powder","wood",.95],
    masonry:["scree","mortar","chalk","grit",.83],
  }},
  // Additional historical presentation families describe decorative local
  // receiving materials only, not attack classes or weapon mechanics.
  fineReceipt:{shape:"snap",rows:{
    soft:["scree","fibre","powder","grit",.66],
    guard:["glint","alloy","chalk","grit",.73],
    mounted:["scree","fibre","powder","grit",.72],
    hard:["streak","alloy","chalk","slag",.69],
    timber:["bolt","wood","powder","grit",.72],
    masonry:["scree","mortar","chalk","grit",.77],
    wet:["wake","spray","spray","spray",.70],
    earth:["scuff","grit","powder","grit",.71],
  }},
  warmBloom:{shape:"split",rows:{
    soft:["scree","fibre","powder","grit",.84],
    guard:["streak","alloy","chalk","slag",1.01],
    mounted:["scree","fibre","powder","grit",.87],
    hard:["streak","alloy","soot","slag",1.09],
    timber:["scree","wood","powder","wood",1.06],
    masonry:["scree","mortar","chalk","grit",1.07],
    wet:["wake","spray","spray","spray",.92],
    earth:["scuff","grit","powder","grit",1.03],
  }},
  hullBloom:{shape:"press",rows:{
    soft:["scree","fibre","powder","grit",.89],
    guard:["glint","alloy","chalk","grit",.99],
    mounted:["scree","fibre","powder","grit",.90],
    hard:["streak","alloy","soot","slag",1.04],
    timber:["scree","wood","powder","wood",1.04],
    masonry:["scree","mortar","chalk","grit",1.01],
    wet:["wake","spray","spray","spray",1.04],
    earth:["scuff","grit","powder","grit",.97],
  }},
  mutedReceipt:{shape:"snap",rows:{
    soft:["scree","fibre","powder","grit",.74],
    guard:["filament","alloy","chalk","grit",.82],
    mounted:["scree","fibre","powder","grit",.79],
    hard:["filament","alloy","soot","slag",.88],
    timber:["scree","wood","powder","wood",.83],
    masonry:["scree","mortar","chalk","grit",.85],
    wet:["wake","spray","spray","spray",.82],
    earth:["scuff","grit","powder","grit",.79],
    aerial:["filament","alloy","chalk","slag",.87],
    field:["filament","ion","violetGlow","ion",.83],
  }},
  luminousReceipt:{shape:"point",rows:{
    soft:["filament","fibre","powder","grit",.73],
    guard:["pulse","alloy","chalk","slag",.85],
    mounted:["filament","fibre","powder","grit",.84],
    hard:["violet","alloy","chalk","slag",.95],
    timber:["filament","wood","powder","wood",.85],
    masonry:["pulse","mortar","chalk","grit",.91],
    wet:["wake","spray","spray","spray",.87],
    earth:["scuff","grit","powder","grit",.85],
    aerial:["pulse","alloy","chalk","slag",.90],
    field:["violet","ion","violetGlow","ion",.88],
  }},
  ram:{shape:"press",rows:{
    soft:["scree","grit","powder","grit",1.08],
    guard:["scree","grit","powder","grit",1.10],
    mounted:["scree","grit","powder","grit",1.13],
    hard:["streak","alloy","chalk","soot",1.13],
    timber:["scree","wood","powder","wood",1.22],
    masonry:["scree","mortar","chalk","grit",1.25],
    earth:["scuff","grit","powder","grit",1.08],
  }},
};
const recipes:Record<string,Partial<Record<Surface,InteractionRecipe>>>={};
for(const [id,family] of Object.entries(sources)){
  const table=tables[family],bySurface:Partial<Record<Surface,InteractionRecipe>>={};
  recipes[id]=bySurface;
  for(const [surface,group] of Object.entries(receiver)){
    const row=table.rows[group];if(!row)continue;
    bySurface[surface as Surface]={family,receiver:group,shape:table.shape,mark:row[0],chips:row[1],cloud:row[2],finish:row[3],scale:row[4]};
  }
}
export function interactionRecipe(sourceId:string,surface:Surface):InteractionRecipe|undefined{
  return recipes[sourceId]?.[surface];
}
export const INTERACTION_SOURCE_IDS=Object.freeze(Object.keys(sources));
export const INTERACTION_SURFACES=Object.freeze(Object.keys(receiver) as Surface[]);

/** Existing surviving, removed and destroyed outcomes are represented by
 * different brief settling accents, never an invented stumble or displacement.
 * The origin, normal, health change and outcome are the confirmed snapshot pair.
 * Four small visual gestures fit the existing bounded particle batch. */
export function paintInteractionAccent(pool:ParticlePool,low:boolean,recipe:InteractionRecipe,
    x:number,y:number,z:number,nx:number,nz:number,severity:number,outcome:InteractionOutcome,seed:number):void{
  const loss=Math.max(0,Math.min(1,severity)),gone=outcome!=="survives";
  if(!gone&&loss<=0)return;
  const s=recipe.scale*(.83+.26*loss),side=(seed&1)?1:-1;
  const tx=-nz*side,tz=nx*side;
  const wet=recipe.receiver==="wet",earth=recipe.receiver==="earth";
  const py=wet||earth?.105:y;
  const mark=recipe.mark;
  // Source-specific silhouette at the same observed contact. The short
  // shapes are not flight paths, physical projectiles or new damage.
  switch(recipe.shape){
    case "split":
      if(wet||earth)pool.ribbon(mark,x-tx*.24*s,py,z-tz*.24*s,x+tx*.26*s,py,z+tz*.26*s,.85*s);
      else {
        pool.ribbon(mark,x-nx*.045*s,py+.15*s,z-nz*.045*s,x+nx*.27*s+tx*.29*s,py+.27*s,z+nz*.27*s+tz*.29*s,.80*s);
        if(!low)pool.ribbon(mark,x,py+.12*s,z,x+nx*.18*s-tx*.24*s,py-.035*s,z+nz*.18*s-tz*.24*s,.63*s);
      }
      break;
    case "slice":
      pool.ribbon(mark,x-tx*.31*s,py+.25*s,z-tz*.31*s,x+tx*.28*s+nx*.09*s,py-.12*s,z+tz*.28*s+nz*.09*s,.94*s);
      break;
    case "point":
      pool.ribbon(mark,x+nx*.13*s,py+.12*s,z+nz*.13*s,x-nx*.16*s,py-.035*s,z-nz*.16*s,.78*s);
      break;
    case "snap":
      if(wet)pool.ribbon(mark,x-tx*.15*s,py,z-tz*.15*s,x+tx*.17*s,py,z+tz*.17*s,.74*s);
      else pool.ribbon(mark,x+nx*.10*s-tx*.08*s,py+.08*s,z+nz*.10*s-tz*.08*s,x+tx*.17*s,py-.07*s,z+tz*.17*s,.67*s);
      break;
    case "sweep":
      pool.ribbon(mark,x-tx*.35*s,py+.16*s,z-tz*.35*s,x+tx*.36*s+nx*.08*s,py+.035*s,z+tz*.36*s+nz*.08*s,1.02*s);
      break;
    case "press":
      pool.ribbon(mark,x-tx*.26*s,py,z-tz*.26*s,x+tx*.26*s,py+.09*s,z+tz*.26*s,1.02*s);
      break;
  }
  // The receiving material itself flicks away, not a second damaging hit.
  pool.scatter(recipe.chips,x,py+.035*s,z,nx*.76+tx*.45,nz*.76+tz*.45,low?1:2,seed+7,s);
  pool.scatter(recipe.cloud,x,py+.08*s,z,nx,nz,1,seed+13,.79*s);
  const settle=wet?.11:recipe.receiver==="timber"||recipe.receiver==="masonry"||recipe.receiver==="hard"?py*.72:.075;
  // Confirmed removals can leave a slightly richer local material settling
  // cue; existing model fall/collapse remains entirely authoritative.
  pool.scatter(recipe.finish,x,settle,z,nx*.42-tx*.18,nz*.42-tz*.18,gone&&!low?3:1,seed+17,(gone?1.12:.66)*s);
}
