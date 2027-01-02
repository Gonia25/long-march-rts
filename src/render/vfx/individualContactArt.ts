/** First exact-ID wave from the Contact-Only atlas. Two distinct visual
 * gestures per confirmed historical contact: immediate receiver mark and
 * local material finish. Neither is an additional hit, motion or status. */
import type { ParticlePool, RibbonKind } from "./particles";
import type { InteractionOutcome, InteractionRecipe } from "./interactionArt";
export const INDIVIDUAL_CONTACT_SIGNATURES=Object.freeze({
  trebuchet:["Counterweight Stone Bloom","Falling Dust Scallop"],
  torsion_catapult:["Torsion Stone Split","Low Boulder Settlement"],
  legionary:["Shield-Rim Fold","Standard Tassel"],
  bastion_swordsman:["Greatsword Cross-Seam","Anvil Scallop"],
  heavy_crossbow:["Split Wedge","Latch Dust"],
  halberdier:["Hooked Edge Receipt","Hinge-Turn Dust"],
  copper_axeman:["Copper Crescent Chip","Oxide Fan"],
  flint_spearman:["Flint Tip Split","Dry Point Collar"],
  alloy_phalanx:["Bronze Corner Lock","Guard-Line Stitch"],
  shortbowman:["Feather Nick","Willow Curl"],
  composite_bow:["Layered Laminate Mark","Horn-Flake Pinwheel"],
  horse_archer:["Saddle Feather Notch","Trailgrain Receipt"],
  cataphract:["Laminated Arc","Dust Bridle Fan"],
  bastion_knight:["Lancer Pennon Nick","Armor-Step Flecks"],
  battering_ram:["Oak-Split Impression","Iron Pressure Fan"],
  copper_war_cart:["Copper Bracket Pinch","Axle-Track Dust Knot"],
} as const);
export type IndividualContactId=keyof typeof INDIVIDUAL_CONTACT_SIGNATURES;
export function isIndividualContact(id:string):id is IndividualContactId{return Object.hasOwn(INDIVIDUAL_CONTACT_SIGNATURES,id);}

/** Authored line-and-particle compositions against the visible receiver.
 * The fitted surface point is also the renderer's existing contact endpoint.
 * Only existing material vocabulary and the existing per-tick reserve. */
export function paintIndividualContact(pool:ParticlePool,low:boolean,id:IndividualContactId,recipe:InteractionRecipe,
    x:number,y:number,z:number,nx:number,nz:number,severity:number,outcome:InteractionOutcome,seed:number):void{
  const loss=Math.max(0,Math.min(1,severity)),gone=outcome!=="survives";
  if(!gone&&loss<=0)return;
  const size=recipe.scale*(.83+.26*loss),side=(seed&1)?1:-1;
  const tx=-nz*side,tz=nx*side,soft=recipe.receiver==="soft"||recipe.receiver==="mounted";
  const wet=recipe.receiver==="wet",earth=recipe.receiver==="earth";
  const py=wet||earth?.105:y;
  // Lines lie near the confirmed receiving envelope. Local offsets are
  // authored mark geometry, not separate impacts or real strike paths.
  const mark=(kind:RibbonKind,a:number,b:number,h:number,A:number,B:number,H:number,power:number)=>
    pool.ribbon(kind,x+(nx*a+tx*b)*size,py+h*size,z+(nz*a+tz*b)*size,
      x+(nx*A+tx*B)*size,py+H*size,z+(nz*A+tz*B)*size,power*size);
  const chip=recipe.chips,cloud=recipe.cloud,finish=recipe.finish;
  const base=(kind:Parameters<ParticlePool["scatter"]>[0],lift:number,count:number,st:number,power:number,turn=0)=>
    pool.scatter(kind,x,py+lift*size,z,nx*.74+tx*turn,nz*.74+tz*turn,count,seed+st,power*size);
  const lowFinish=wet?.11:recipe.receiver==="timber"||recipe.receiver==="masonry"||recipe.receiver==="hard"?py*.72:.075;
  const settle=(kind:Parameters<ParticlePool["scatter"]>[0],count:number,st:number,power:number)=>
    pool.scatter(kind,x,lowFinish,z,nx*.42-tx*.18,nz*.42-tz*.18,count,seed+st,power*size);
  const hardEdge:RibbonKind=soft?"scree":"glint";
  switch(id){
    case "trebuchet":
      // Counterweight Stone Bloom. A central sharp facet and asymmetric split.
      if(wet||earth)mark(recipe.mark,0,-.28,0,0,.26,.012,.98);
      else {
        mark("scree",-.04,-.05,.08,.28,.31,.26,1.08);
        if(!low){
          mark("scree",-.03,.01,.09,.19,-.23,-.025,.73);
          mark("scree",0,.03,.13,.09,.13,.36,.55);
        }
      }
      base(chip,.02,low?1:2,7,1.12,.34);
      // Falling Dust Scallop. The coarse lower fold and settling grains.
      base(cloud,.045,1,13,.98,-.25);
      settle(finish,gone&&!low?2:1,17,gone?1.13:.77);
      return;
    case "torsion_catapult":
      // Torsion Stone Split; no bright metal line on a soft receiver.
      if(wet||earth)mark(recipe.mark,0,-.18,.01,.04,.21,0,.80);
      else {
        mark("scree",0,-.05,.05,.22,.21,.23,.91);
        if(!low)mark("scree",0,.025,.05,.21,-.19,.14,.67);
      }
      base(chip,.06,low?1:2,9,.83,-.47);
      // Low Boulder Settlement. More compact and flatter than Trebuchet.
      base(cloud,.035,1,11,.70,.41);
      settle(finish,gone&&!low?3:1,23,gone?1.02:.60);
      return;
    case "legionary":
      // Shield-Rim Fold — two joined short edges, then a tassel of grains.
      mark(hardEdge,0,-.29,.19,.075,-.02,.04,.92);
      if(!low)mark(hardEdge,.075,-.02,.04,.025,.21,.18,.66);
      base(chip,.03,low?1:2,3,.75,.22);
      // Standard Tassel. Short descending material accents, not a second hit.
      base(cloud,.035,1,17,.67,-.28);
      settle(finish,gone&&!low?2:1,41,gone?.98:.59);
      return;
    case "bastion_swordsman":
      // Greatsword Cross-Seam. Distinct offset crossed short strips.
      mark(hardEdge,0,-.26,.24,.10,.27,-.16,1.17);
      if(!low)mark(hardEdge,.045,-.20,-.13,.14,.19,.20,.89);
      base(chip,.07,low?1:2,19,1.03,-.31);
      // Anvil Scallop — a thicker low material puff.
      base(cloud,.02,1,31,1.12,.18);
      settle(finish,gone&&!low?3:1,43,gone?1.14:.84);
      return;
    case "heavy_crossbow":
      // Split Wedge, localized to the paired endpoint, not another shaft.
      if(wet)mark("wake",0,-.14,.01,.02,.17,.01,.74);
      else {
        mark(recipe.mark,.025,-.03,.04,.14,.16,-.06,.81);
        if(!low)mark(recipe.mark,.025,-.03,.04,.11,-.16,-.04,.68);
      }
      base(chip,.025,low?1:2,13,.73,.11);
      // Latch Dust: a very compact puff and quiet settlement.
      base(cloud,.045,1,33,.52,-.22);
      settle(finish,gone&&!low?2:1,57,gone?.90:.47);
      return;
    case "halberdier":
      // Hooked Edge Receipt, a bent point rather than the straight pole cue.
      mark(hardEdge,0,-.16,.13,.12,.02,.22,.88);
      if(!low)mark(hardEdge,.12,.02,.22,.09,.19,.04,.65);
      base(chip,.035,low?1:2,11,.77,.36);
      // Hinge-Turn Dust: a tightly angled neutral fan.
      base(cloud,.065,1,27,.73,-.42);
      settle(finish,gone&&!low?3:1,49,gone?1.05:.61);
      return;
    case "copper_axeman":
      // Copper Crescent Chip — one hooked edge, material flecks, oxide fan.
      mark(hardEdge,.02,-.25,.04,.12,-.06,.22,1.05);
      if(!low)mark(hardEdge,.12,-.06,.22,.06,.20,.09,.75);
      base(chip,.055,low?1:2,7,.87,.41);
      base(cloud,.025,1,29,.77,-.32);
      settle(finish,gone&&!low?3:1,51,gone?1.03:.62);
      return;
    case "flint_spearman":
      // Flint Tip Split — coarse small triangular notch and dry point collar.
      mark(recipe.mark,.025,-.03,.065,.18,.13,.18,.77);
      if(!low)mark("scree",.025,-.03,.065,.16,-.15,-.045,.64);
      base(chip,.025,low?1:2,5,.75,-.53);
      base(cloud,.035,1,21,.61,.25);
      settle(finish,gone&&!low?2:1,39,gone?.98:.56);
      return;
    case "alloy_phalanx":
      // Bronze Corner Lock: paired right-angle facets, then guard-line stitch.
      mark(hardEdge,0,-.17,.23,.065,-.17,.02,.88);
      if(!low){
        mark(hardEdge,.065,-.17,.02,.07,.07,.02,.71);
        mark(hardEdge,.11,.08,.105,.17,.08,.26,.50);
      }
      base(chip,.04,low?1:2,19,.78,-.18);
      base(cloud,.04,1,43,.62,.34);
      settle(finish,gone&&!low?2:1,59,gone?.96:.61);
      return;
    case "shortbowman":
      // Feather Nick — little bifurcated mark; Willow Curl is fine and low.
      mark(recipe.mark,.035,-.03,.105,.10,.10,.03,.68);
      if(!low)mark(recipe.mark,.035,-.03,.105,.08,-.14,.015,.52);
      base(chip,.035,low?1:2,3,.59,.22);
      base(cloud,.025,1,19,.43,-.33);
      settle(finish,gone&&!low?2:1,33,gone?.78:.41);
      return;
    case "composite_bow":
      // Layered Laminate Mark — offset stacked strips, then Horn-Flake Pinwheel.
      mark(recipe.mark,.02,-.18,.06,.14,.12,.17,.78);
      if(!low){
        mark(recipe.mark,.01,-.11,-.005,.13,.17,.06,.61);
        mark(recipe.mark,.04,-.09,.16,.17,.07,.22,.47);
      }
      base(chip,.045,low?1:2,13,.67,.67);
      base(cloud,.06,1,35,.51,-.47);
      settle(finish,gone&&!low?2:1,61,gone?.80:.49);
      return;
    case "horse_archer":
      // Saddle Feather Notch — bent feather silhouette, compact trailgrain.
      mark(recipe.mark,.01,-.15,.10,.10,.025,.18,.74);
      if(!low)mark(recipe.mark,.10,.025,.18,.13,.16,.02,.55);
      base(chip,.045,low?1:2,11,.70,-.52);
      base(cloud,.015,1,29,.54,.22);
      settle(finish,gone&&!low?3:1,47,gone?.96:.52);
      return;
    case "cataphract":
      // Laminated Arc — overlapping short plated facets, Dust Bridle Fan.
      mark(hardEdge,0,-.30,.16,.11,.24,.055,1.06);
      if(!low){
        mark(hardEdge,.05,-.21,.23,.16,.17,.15,.83);
        mark(hardEdge,.04,-.14,.075,.12,.20,-.08,.61);
      }
      base(chip,.055,low?1:2,17,.92,.35);
      base(cloud,.025,1,31,.83,-.31);
      settle(finish,gone&&!low?2:1,57,gone?1.07:.73);
      return;
    case "bastion_knight":
      // Lancer Pennon Nick — tapered folded wedge and stepped armor flecks.
      mark(recipe.mark,.02,-.07,.26,.18,.06,.035,.92);
      if(!low)mark(hardEdge,.02,-.07,.26,.15,.21,.17,.64);
      base(chip,.055,low?1:2,7,.85,.58);
      base(cloud,.065,1,17,.69,-.39);
      settle(finish,gone&&!low?3:1,43,gone?1.04:.68);
      return;
    case "battering_ram":
      // Oak-Split Impression: broad uneven creases on the actual material.
      mark("scree",0,-.29,.19,.16,.20,.02,1.15);
      if(!low){
        mark("scree",.02,-.20,.04,.19,.26,.25,.84);
        mark(recipe.mark,.01,-.06,.12,.19,.12,.08,.59);
      }
      base(chip,.06,low?1:2,9,1.08,-.42);
      // Iron Pressure Fan — a low flattened material cloud, no break inferred.
      base(cloud,.012,1,31,1.12,.34);
      settle(finish,gone&&!low?2:1,55,gone?1.15:.83);
      return;
    case "copper_war_cart":
      // Copper Bracket Pinch — asymmetric curved bracket, elongated dust knot.
      mark(hardEdge,.025,-.26,.14,.14,-.07,.02,.93);
      if(!low)mark(hardEdge,.14,-.07,.02,.04,.21,.14,.72);
      base(chip,.05,low?1:2,23,.88,.36);
      base(cloud,.015,1,41,.86,-.27);
      settle(finish,gone&&!low?3:1,67,gone?1.07:.71);
      return;
  }
}
