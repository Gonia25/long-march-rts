/** First exact-ID wave from the Contact-Only atlas. Two distinct visual
 * gestures per confirmed historical contact: immediate receiver mark and
 * local material finish. Neither is an additional hit, motion or status. */
import type { ParticlePool, RibbonKind } from "./particles";
import type { InteractionOutcome, InteractionRecipe } from "./interactionArt";
import {ADVANCED_CONTACT_SIGNATURES,isAdvancedContact,paintAdvancedContact} from "./advancedContactArt";
import {CONVENTIONAL_CONTACT_SIGNATURES,isConventionalContact,paintConventionalContact} from "./conventionalContactArt";
import {CONVENTIONAL_CONTACT_SIGNATURES_B,isConventionalContactB,paintConventionalContactB} from "./conventionalContactArtB";
export const INDIVIDUAL_CONTACT_SIGNATURES=Object.freeze({
  ...ADVANCED_CONTACT_SIGNATURES,
  ...CONVENTIONAL_CONTACT_SIGNATURES, ...CONVENTIONAL_CONTACT_SIGNATURES_B,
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
  merc_veiled_blade:["Veil Edge Catch","Hidden Petal Crumbs"],
  hero_a3:["Akkadian Cuneiform Nick","Copper Seal Fold"],
  hero_a4:["Macedonian Star Corner","Vergina Grain Fan"],
  hero_a2:["Two-Lands Facet","Narmer Knot"],
  merc_sellsword_pike:["Pike-Clasp Nick","Patchwork Dust Fold"],
  hero_a6:["Lionheart Edge Crest","Bastion Grain Ribbon"],
  scout_rider:["Steppe Ribbon Bite","Saddle-Edge Grit Crest"],
  cuirassier:["Silvery Saddle Crescent","Pressed Dust Collar"],
  merc_desert_raider:["Dune Edge Crescent","Dry Sand Knot"],
  hero_a5:["Roman Laurel Crease","Eagle Feather Receipt"],
  river_galley:["Prow-Water Nick","River Reed Flecks"],
  war_trireme:["Trireme Triple Crease","Bronze Foam Beads"],
  heavy_quadrireme:["Heavy Prow Scallop","Massed Foam Commas"],
  field_cannon:["Bombard Ember Cuff","Foundry-Flake Drop"],
  hero_a7:["Crescent Contact Ember","Ottoman Seal Fringe"],
  matchlock_gunner:["Ochre Pinhole Bloom","Soot Half-Moon"],
  siege_breacher_wagon:["Powder Alcove","Charred Corner Curl"],
  war_galleon:["Broadside Hull Impression","Tarred Mist Petals"],
  merc_apothecary_hitman:["Apothecary Glass Nick","Quiet Vapor Receipt"],
  merc_privateer_sapper:["Privateer Contact Cuff","Tar-Grain Curl"],
  merc_silenced_hitman:["Quiet Contact Pin","Grey Receipt Curl"],
  assault_grenadier:["Breach Lobes","Scorched Petal Fringe"],
  dragoon:["Dragoon Double Comma","Cavalry Dust Stitch"],
  frigate:["Hull-Corner Flare","Sheet-Foam Fold"],
  hero_a8:["Imperial Rosette Pin","Bicorne Dust Fold"],
  line_musketeer:["Tri-Fold Cloth Puff","Ivory Notch"],
  sharpshooter:["Quiet Pinpoint Glint","Still-Crescent Dust"],
  breech_rifleman:["Reverse Comma","Slate Stitch"],
  gatling_team:["Contact Grain Fan","Rotary Notch Fold"],
  hero_a9:["Union Iron Receipt","Brass-Gray Settlement"],
  ironclad:["Iron Plate Rosette","Gray Rivet Dust"],
} as const);
export type IndividualContactId=keyof typeof INDIVIDUAL_CONTACT_SIGNATURES;
export function isIndividualContact(id:string):id is IndividualContactId{return Object.hasOwn(INDIVIDUAL_CONTACT_SIGNATURES,id);}

/** Authored line-and-particle compositions against the visible receiver.
 * The fitted surface point is also the renderer's existing contact endpoint.
 * Only existing material vocabulary and the existing per-tick reserve. */
export function paintIndividualContact(pool:ParticlePool,low:boolean,id:IndividualContactId,recipe:InteractionRecipe,
    x:number,y:number,z:number,nx:number,nz:number,severity:number,outcome:InteractionOutcome,seed:number):void{
  if(isConventionalContact(id)){paintConventionalContact(pool,low,id,recipe,x,y,z,nx,nz,severity,outcome,seed);return;}
  if(isConventionalContactB(id)){paintConventionalContactB(pool,low,id,recipe,x,y,z,nx,nz,severity,outcome,seed);return;}
  if(isAdvancedContact(id)){paintAdvancedContact(pool,low,id,recipe,x,y,z,nx,nz,severity,outcome,seed);return;}
  const loss=Math.max(0,Math.min(1,severity)),gone=outcome!=="survives";
  if(!gone&&loss<=0)return;
  const size=recipe.scale*(.83+.26*loss),side=(seed&1)?1:-1;
  const tx=-nz*side,tz=nx*side,soft=recipe.receiver==="soft"||recipe.receiver==="mounted";
  const wet=recipe.receiver==="wet",earth=recipe.receiver==="earth";
  const py=earth?.105:y;
  // Lines lie near the confirmed receiving envelope. Local offsets are
  // authored mark geometry, not separate impacts or real strike paths.
  const mark=(kind:RibbonKind,a:number,b:number,h:number,A:number,B:number,H:number,power:number)=>
    pool.ribbon(kind,x+(nx*a+tx*b)*size,(kind==="wake"?.11:py)+h*size,z+(nz*a+tz*b)*size,
      x+(nx*A+tx*B)*size,(kind==="wake"?.11:py)+H*size,z+(nz*A+tz*B)*size,power*size);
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
        if(!low)mark("scree",-.03,.01,.09,.19,-.23,-.025,.73);
      }
      if(recipe.receiver==="masonry"){
        // Falling Dust Scallop: soft-grained stone flour opens at the exact
        // confirmed exterior and an uneven denser dust fold descends.
        // Only this receiving material, preserve native contact/timing.
        base(chip,.02,low?1:2,7,1.12,.34);
        pool.scatter("trebuchetStoneFlour",x+nx*.12,py+.09,z+nz*.12,nx,nz,1,seed+13,1.22);
        if(!low)pool.scatter("trebuchetDustCurtain",x+nx*.16+tx*.14,py-.05,z+nz*.16+tz*.14,nx*.7-tx*.22,nz*.7-tz*.22,1,seed+17,.90);
        return;
      }
      // Falling Dust Scallop: a separate shallow asymmetric bent lip below
      // the rising split, visible even at low detail. No enlarged field.
      mark(wet?"wake":earth?"scuff":"scree",.025,-.28,-.015,.15,.035,-.065,.88);
      if(!low)mark(wet?"wake":earth?"scuff":"scree",.15,.035,-.065,.07,.29,-.015,.74);
      base(chip,.02,low?1:2,7,1.12,.34);
      base(cloud,.045,1,13,.98,-.25);
      if(!low)settle(finish,1,17,gone?1.13:.77);
      return;
    case "torsion_catapult":
      // Torsion Stone Split; no bright metal line on a soft receiver.
      if(wet||earth)mark(recipe.mark,0,-.18,.01,.04,.21,0,.80);
      else {
        mark("scree",0,-.05,.05,.22,.21,.23,.91);
        if(!low)mark("scree",0,.025,.05,.21,-.19,.14,.67);
      }
      // Low Boulder Settlement: a small flat step with an abrupt offset
      // corner, rather than Trebuchet's broad curved scallop.
      mark(wet?"wake":earth?"scuff":"scree",.07,-.12,-.055,.16,.13,-.055,.73);
      if(!low)mark(wet?"wake":earth?"scuff":"scree",.16,.13,-.055,.065,.16,.025,.46);
      base(chip,.06,low?1:2,9,.83,-.47);
      base(cloud,.035,1,11,.70,.41);
      if(!low)settle(finish,1,23,gone?1.02:.60);
      return;
    case "legionary":
      // Shield-Rim Fold — two joined short edges, then a tassel of grains.
      mark(hardEdge,0,-.29,.19,.075,-.02,.04,.92);
      // Standard Tassel: a compact offset vertical tassel with unequal
      // descending threads, not another strike or source movement.
      mark("scree",.055,.16,.19,.085,.20,-.17,.77);
      if(!low){mark(hardEdge,.075,-.02,.04,.025,.21,.18,.66);mark("scree",.085,.20,-.17,.12,.29,-.09,.51);}
      base(chip,.03,low?1:2,3,.75,.22);
      base(cloud,.035,1,17,.67,-.28);
      if(!low)settle(finish,1,41,gone?.98:.59);
      return;
    case "bastion_swordsman":
      // Greatsword Cross-Seam. Distinct offset crossed short strips.
      mark(hardEdge,0,-.26,.24,.10,.27,-.16,1.17);
      // Anvil Scallop: a broad short horizontal lip with one angular foot,
      // visually unlike the diagonal sword seam; quiet on soft receivers.
      mark("scree",.08,-.28,-.12,.12,.27,-.12,.98);
      if(!low){mark(hardEdge,.045,-.20,-.13,.14,.19,.20,.89);mark("scree",.12,.27,-.12,.16,.12,-.21,.69);}
      base(chip,.07,low?1:2,19,1.03,-.31);
      base(cloud,.02,1,31,1.12,.18);
      if(!low)settle(finish,1,43,gone?1.14:.84);
      return;
    case "heavy_crossbow":
      // Split Wedge, localized to the paired endpoint, not another shaft.
      if(wet)mark("wake",0,-.14,.01,.02,.17,.01,.74);
      else {
        mark(recipe.mark,.025,-.03,.04,.14,.16,-.06,.81);
        if(!low)mark(recipe.mark,.025,-.03,.04,.11,-.16,-.04,.68);
      }
      // Latch Dust: a compact offset angular hook distinct from the upper
      // split wedge; retain foam for actual wet receiving material.
      mark(wet?"wake":"scree",.13,.14,-.035,.035,.09,-.145,.72);
      if(!low)mark(wet?"wake":"scree",.035,.09,-.145,.08,-.09,-.12,.53);
      base(chip,.025,low?1:2,13,.73,.11);
      base(cloud,.045,1,33,.52,-.22);
      if(!low)settle(finish,1,57,gone?.90:.47);
      return;
    case "halberdier":
      // Hooked Edge Receipt, a bent point rather than the straight pole cue.
      mark(hardEdge,0,-.16,.13,.12,.02,.22,.88);
      // Hinge-Turn Dust: two lopsided descending fold edges, separate
      // from the hooked upper mark, even at low detail.
      mark("scree",.19,-.12,-.06,.08,.08,-.18,.72);
      if(!low){mark(hardEdge,.12,.02,.22,.09,.19,.04,.65);mark("scree",.08,.08,-.18,.18,.25,-.055,.57);}
      base(chip,.035,low?1:2,11,.77,.36);
      base(cloud,.065,1,27,.73,-.42);
      if(!low)settle(finish,1,49,gone?1.05:.61);
      return;
    case "copper_axeman":
      // Copper Crescent Chip: rounded upward-canted edge. Oxide Fan:
      // oblique offset descending material fan with separate local spine.
      mark(hardEdge,.02,-.25,.04,.12,-.06,.22,1.05);
      mark("scree",.055,.03,.025,.22,.29,-.13,.82);
      if(!low){mark(hardEdge,.12,-.06,.22,.06,.20,.09,.75);mark("scree",.055,.03,.025,.17,.06,-.18,.55);}
      base(chip,.055,low?1:2,7,.87,.41);
      base(cloud,.025,1,29,.77,-.32);
      if(!low)settle(finish,1,51,gone?1.03:.62);
      return;
    case "flint_spearman":
      // Flint Tip Split — coarse small triangular notch and dry point collar.
      mark(recipe.mark,.025,-.03,.065,.18,.13,.18,.77);
      // Dry Point Collar: a narrow sideways collar folded around the local
      // notch, and not a second point or new impact.
      mark("scree",.10,-.17,-.015,.035,.15,.035,.68);
      if(!low){mark("scree",.025,-.03,.065,.16,-.15,-.045,.64);mark("scree",.035,.15,.035,.085,.19,-.03,.40);}
      base(chip,.025,low?1:2,5,.75,-.53);
      base(cloud,.035,1,21,.61,.25);
      if(!low)settle(finish,1,39,gone?.98:.56);
      return;
    case "alloy_phalanx":
      // Bronze Corner Lock: paired right-angle facets, then guard-line stitch.
      mark(hardEdge,0,-.17,.23,.065,-.17,.02,.88);
      // Guard-Line Stitch: offset small horizontal stitch with a raised
      // irregular end, separate from the vertical bronze corner.
      mark("scree",.11,-.045,.105,.17,.17,.105,.72);
      if(!low){mark(hardEdge,.065,-.17,.02,.07,.07,.02,.71);mark("scree",.17,.17,.105,.12,.17,.23,.47);}
      base(chip,.04,low?1:2,19,.78,-.18);
      base(cloud,.04,1,43,.62,.34);
      if(!low)settle(finish,1,59,gone?.96:.61);
      return;
    case "shortbowman":
      // Feather Nick: one clearly swept edge; Willow Curl: low compact
      // hook outside that edge. Wet surfaces retain foam, not dry fibre.
      mark(wet?"wake":recipe.mark,.025,-.26,.15,.13,.03,.26,.88);
      mark(wet?"wake":"scree",.12,.025,.02,.04,.27,-.06,.70);
      if(!low)mark(wet?"wake":recipe.mark,.13,.03,.26,.10,.19,.18,.56);
      base(chip,.035,low?1:2,3,.59,.22);
      base(cloud,.025,1,19,.43,-.33);
      if(!low)settle(finish,gone?2:1,33,gone?.78:.41);
      return;
    case "composite_bow":
      // Layered Laminate Mark: long stepped laminate edge, distinct from
      // Feather Nick. Horn-Flake Pinwheel: a crossing diagonal fan wing.
      mark(recipe.mark,.025,-.29,.19,.15,.25,.19,.90);
      mark(wet?"wake":"scree",.18,-.07,-.025,.06,.22,.11,.84);
      if(!low){
        mark(recipe.mark,.01,-.22,.10,.13,.23,.10,.75);
        mark(wet?"wake":"scree",.06,.22,.11,.22,.04,.29,.55);
      }
      base(chip,.045,low?1:2,13,.67,.67);
      base(cloud,.06,1,35,.51,-.47);
      if(!low)settle(finish,1,61,gone?.80:.49);
      return;
    case "horse_archer":
      // Saddle Feather Notch: broad steep oblique fold. Trailgrain
      // Receipt: horizontally stretched lower grain, independent of notch.
      mark(recipe.mark,.02,-.26,.27,.15,.08,-.035,.89);
      mark(wet?"wake":"scree",.06,-.32,.018,.13,.31,.018,.77);
      if(!low)mark(recipe.mark,.15,.08,-.035,.11,.24,.14,.61);
      base(chip,.045,low?1:2,11,.70,-.52);
      base(cloud,.015,1,29,.54,.22);
      if(!low)settle(finish,gone?2:1,47,gone?.96:.52);
      return;
    case "cataphract":
      // Laminated Arc — overlapping short plated facets, Dust Bridle Fan.
      mark(hardEdge,0,-.30,.16,.11,.24,.055,1.06);
      // Dust Bridle Fan: off-center short uneven falling spokes beneath
      // the plated upper arc. No receiving actor motion is implied.
      mark("scree",.05,.08,.055,.20,.30,-.10,.81);
      if(!low){mark(hardEdge,.05,-.21,.23,.16,.17,.15,.83);mark("scree",.05,.08,.055,.10,-.12,-.17,.62);}
      base(chip,.055,low?1:2,17,.92,.35);
      base(cloud,.025,1,31,.83,-.31);
      if(!low)settle(finish,1,57,gone?1.07:.73);
      return;
    case "bastion_knight":
      // Lancer Pennon Nick — tapered folded wedge and stepped armor flecks.
      mark(recipe.mark,.02,-.07,.26,.18,.06,.035,.92);
      // Armor-Step Flecks: a separate short stepped side fold, not a
      // duplicate tapered pennon mark.
      mark("scree",.12,-.24,-.065,.12,-.065,.025,.75);
      if(!low){mark(hardEdge,.02,-.07,.26,.15,.21,.17,.64);mark("scree",.12,-.065,.025,.19,.04,-.08,.51);}
      base(chip,.055,low?1:2,7,.85,.58);
      base(cloud,.065,1,17,.69,-.39);
      if(!low)settle(finish,1,43,gone?1.04:.68);
      return;
    case "battering_ram":
      // Oak-Split Impression: broad uneven creases on the actual material.
      mark("scree",0,-.29,.19,.16,.20,.02,1.15);
      // Iron Pressure Fan: two low broad offset pressure folds, local and
      // material-neutral; not a structural break or changed outcome.
      mark("scree",.16,-.31,-.095,.035,.12,-.18,.98);
      if(!low){mark("scree",.02,-.20,.04,.19,.26,.25,.84);mark("scree",.035,.12,-.18,.19,.29,-.065,.72);}
      base(chip,.06,low?1:2,9,1.08,-.42);
      base(cloud,.012,1,31,1.12,.34);
      if(!low)settle(finish,1,55,gone?1.15:.83);
      return;
    case "copper_war_cart":
      // Copper Bracket Pinch — asymmetric curved bracket, elongated dust knot.
      mark(hardEdge,.025,-.26,.14,.14,-.07,.02,.93);
      // Axle-Track Dust Knot: low stretched skewed material loop, separate
      // from the upright curved bracket and never a source travel effect.
      mark("scree",.045,-.32,-.13,.14,.12,-.045,.88);
      if(!low){mark(hardEdge,.14,-.07,.02,.04,.21,.14,.72);mark("scree",.14,.12,-.045,.06,.29,-.13,.58);}
      base(chip,.05,low?1:2,23,.88,.36);
      base(cloud,.015,1,41,.86,-.27);
      if(!low)settle(finish,1,67,gone?1.07:.71);
      return;
    case "merc_veiled_blade":
      // Veil Edge Catch / Hidden Petal Crumbs: separate tapered local folds.
      mark(soft?"scree":"glint",.015,-.17,.145,.09,.13,.025,.59);
      mark("scree",.06,.08,.025,.13,.19,-.075,.46);
      if(!low){mark("scree",.055,-.10,.10,.12,.19,.015,.42);mark("scree",.13,.19,-.075,.075,.22,.025,.32);}
      base(chip,.02,low?1:2,13,.58,-.26);
      base(cloud,.025,1,29,.46,.12);
      if(!low)settle(finish,1,53,gone?.81:.39);
      return;
    case "hero_a3":
      // Akkadian Cuneiform Nick / Copper Seal Fold: lower angular seal lip.
      mark(hardEdge,0,-.22,.19,.15,-.06,.02,.98);
      mark("scree",.12,-.14,-.095,.12,.19,-.095,.84);
      if(!low){mark(hardEdge,.04,-.03,.22,.17,.13,.035,.78);mark("scree",.12,.19,-.095,.065,.19,.055,.52);}
      base(chip,.065,low?1:2,19,.90,.38);
      base(cloud,.015,1,47,.80,-.29);
      if(!low)settle(finish,1,71,gone?1.06:.68);
      return;
    case "hero_a4":
      // Macedonian Star Corner / Vergina Grain Fan: offset converging lobes.
      mark(hardEdge,.02,-.16,.19,.12,.15,-.08,1.02);
      mark("scree",.055,.035,-.055,.21,-.26,-.17,.80);
      if(!low){mark(hardEdge,.07,-.19,-.03,.12,.14,.19,.82);mark("scree",.055,.035,-.055,.13,.27,-.145,.58);}
      base(chip,.035,low?1:2,11,.91,.47);
      base(cloud,.055,1,35,.74,-.31);
      if(!low)settle(finish,1,67,gone?1.11:.62);
      return;
    case "hero_a2":
      // Two-Lands Facet / Narmer Knot: offset opposing local folds.
      mark(hardEdge,0,-.22,.11,.14,-.01,.22,.95);
      mark("scree",.055,-.13,-.085,.19,.15,.035,.77);
      if(!low){mark(hardEdge,.14,-.01,.22,.07,.26,-.04,.82);mark("scree",.045,.13,-.08,.16,-.11,.015,.58);}
      base(chip,.05,low?1:2,9,.84,-.51);
      base(cloud,.015,1,21,.78,.26);
      if(!low)settle(finish,1,45,gone?1.04:.66);
      return;
    case "merc_sellsword_pike":
      // Pike-Clasp Nick — a little clasp-shaped edge; Patchwork Dust Fold.
      mark(recipe.mark,.025,-.11,.20,.16,.03,.13,.84);
      if(!low)mark(hardEdge,.16,.03,.13,.085,.19,-.035,.63);
      base(chip,.04,low?1:2,7,.82,.39);
      base(cloud,.03,1,17,.64,-.42);
      settle(finish,gone&&!low?3:1,63,gone?1.02:.58);
      return;
    case "hero_a6":
      // Lionheart Edge Crest — three joined angular lobes, one compact crease.
      mark(hardEdge,.015,-.26,.08,.105,-.095,.24,1.07);
      if(!low){
        mark(hardEdge,.105,-.095,.24,.16,.075,.09,.86);
        mark(hardEdge,.16,.075,.09,.055,.25,.19,.61);
      }
      base(chip,.035,low?1:2,17,.97,.45);
      // Bastion Grain Ribbon — short irregular descending material fan.
      base(cloud,.075,1,37,.79,-.30);
      settle(finish,gone&&!low?2:1,61,gone?1.11:.73);
      return;
    case "scout_rider":
      // Steppe Ribbon Bite / Saddle-Edge Grit Crest: uphill local material ridge.
      mark(hardEdge,0,-.25,.04,.13,-.045,.18,.87);
      mark("scree",.045,-.21,-.11,.14,.19,-.035,.74);
      if(!low){mark(hardEdge,.13,-.045,.18,.065,.17,.095,.69);mark("scree",.14,.19,-.035,.055,.28,-.105,.47);}
      base(chip,.035,low?1:2,3,.75,-.38);
      base(cloud,.02,1,25,.66,.29);
      if(!low)settle(finish,1,59,gone?.98:.56);
      return;
    case "cuirassier":
      // Silvery Saddle Crescent — broad, uneven crescent with articulated edge.
      mark(hardEdge,.005,-.33,.16,.135,-.045,.015,1.09);
      if(!low)mark(hardEdge,.135,-.045,.015,.06,.30,.15,.83);
      base(chip,.065,low?1:2,31,.91,.46);
      // Pressed Dust Collar — compact flattened material fade.
      base(cloud,.015,1,43,.88,-.23);
      settle(finish,gone&&!low?3:1,79,gone?1.15:.72);
      return;
    case "merc_desert_raider":
      // Dune Edge Crescent — narrow tan/hard edge, Dry Sand Knot below.
      mark(soft?"scree":recipe.mark,.01,-.21,.08,.16,.075,.17,.79);
      if(!low)mark(recipe.mark,.16,.075,.17,.09,.22,.025,.55);
      base(chip,.04,low?1:2,23,.71,.43);
      base(cloud,.018,1,39,.63,-.52);
      settle(finish,gone&&!low?3:1,71,gone?.99:.49);
      return;
    case "hero_a5":
      // Roman Laurel Crease — two short leaf-like edges around the contact.
      mark(hardEdge,0,-.25,.12,.13,-.03,.25,1.03);
      if(!low){
        mark(hardEdge,.13,-.03,.25,.085,.22,.11,.74);
        mark(hardEdge,.035,-.15,.025,.10,.15,.035,.52);
      }
      base(chip,.04,low?1:2,15,.93,-.33);
      // Eagle Feather Receipt — staggered neutral grain descent.
      base(cloud,.05,1,33,.79,.43);
      settle(finish,gone&&!low?2:1,73,gone?1.09:.67);
      return;
    case "river_galley":
      // Prow-Water Nick / River Reed Flecks: unequal local wet-surface curls.
      mark(wet?"scree":recipe.mark,0,-.17,.08,.08,.14,.02,.78);
      mark(wet?"wake":"scree",.065,.025,.04,.17,-.23,-.025,.69);
      if(!low){mark(wet?"wake":recipe.mark,.03,-.13,.01,.17,.23,.015,.59);mark(wet?"wake":"scree",.17,-.23,-.025,.08,-.32,.035,.42);}
      base(chip,.035,low?1:2,13,.67,-.39);
      base(cloud,.05,1,37,.58,.24);
      if(!low)settle(finish,1,69,gone?.98:.56);
      return;
    case "war_trireme":
      // Trireme Triple Crease: three short layered hull-material slivers.
      mark(wet?"scree":hardEdge,.02,-.24,.15,.13,-.04,.02,.93);
      if(!low){
        mark(wet?"scree":recipe.mark,.05,-.03,.11,.15,.12,-.015,.72);
        mark(wet?"wake":recipe.mark,.01,.07,.015,.21,.23,.02,.57);
      }
      base(chip,.03,low?1:2,23,.82,.39);
      // Bronze Foam Beads: heavier staggered local settlement.
      base(cloud,.05,1,41,.70,-.31);
      settle(finish,gone&&!low?2:1,83,gone?1.07:.65);
      return;

    case "heavy_quadrireme":
      // Heavy Prow Scallop: paired broad low notches; unequal foam commas.
      mark(wet?"scree":hardEdge,.025,-.32,.08,.19,-.02,.18,1.10);
      if(!low){
        mark(wet?"scree":hardEdge,.19,-.02,.18,.08,.30,.05,.79);
        mark(wet?"wake":recipe.mark,.06,-.30,.025,.27,.12,.02,.72);
      }
      base(chip,.02,low?1:2,37,1.13,.45);
      base(cloud,.025,1,71,.91,-.25);
      settle(finish,gone&&!low?2:1,93,gone?1.20:.70);
      return;
    case "field_cannon":
      // Bombard Ember Cuff: angular warm sleeve only on hard material.
      mark(soft?"scree":"streak",.04,-.23,-.025,.16,-.09,.22,1.16);
      if(!low)mark(soft?"scree":"glint",.16,-.09,.22,.07,.25,.10,.81);
      base(chip,.075,low?1:2,11,1.10,.32);
      base(soft?cloud:"flash",.015,1,51,.74,-.20);
      settle(finish,gone&&!low?3:1,79,gone?1.15:.60);
      return;
    case "hero_a7":
      // Crescent Contact Ember: inward-facing curved wedge and seal fringe.
      mark(soft?"scree":"streak",.015,-.26,.15,.13,.02,.25,.96);
      if(!low){
        mark(soft?"scree":"streak",.13,.02,.25,.19,.25,.04,.74);
        mark(hardEdge,.18,-.07,.04,.09,.13,-.04,.46);
      }
      base(chip,.055,low?1:2,17,.92,-.31);
      base(cloud,.01,1,47,.70,.41);
      settle(finish,gone&&!low?2:1,83,gone?1.04:.56);
      return;
    case "matchlock_gunner":
      // Ochre Pinhole Bloom: compact warm pin with explicit offset Soot
      // Half-Moon; the dark fold is visible at low quality as well.
      mark(soft?"glint":"streak",.025,-.03,.095,.07,.07,.19,.85);
      mark("scree",.03,-.25,.04,.16,-.05,-.09,.84);
      if(!low)mark("scree",.16,-.05,-.09,.04,.23,.015,.73);
      base(chip,.02,low?1:2,11,.56,.14);
      base(soft?cloud:"soot",.025,1,29,.54,-.27);
      if(!low)settle(finish,gone?2:1,43,gone?.82:.40);
      return;
    case "siege_breacher_wagon":
      // Powder Alcove: warm interior framed by unequal local dark shell edges.
      mark("scree",.01,-.29,.17,.19,-.14,.28,1.15);
      if(!low){
        mark("scree",.19,-.14,.28,.21,.23,.08,.93);
        mark(soft?"scree":"streak",.09,-.09,.07,.16,.13,.04,.60);
      }
      base(chip,.03,low?1:2,7,1.13,.54);
      base(soft?cloud:"flash",.06,1,33,.88,-.25);
      settle(soft?finish:"soot",gone&&!low?2:1,59,gone?1.12:.75);
      return;
    case "war_galleon":
      // Broadside Hull Impression: long local oval edge, tarred mist petals.
      mark(wet?"scree":hardEdge,.03,-.33,.12,.13,-.12,.23,1.06);
      if(!low){
        mark(wet?"scree":hardEdge,.13,-.12,.23,.19,.29,.12,.86);
        mark(wet?"wake":recipe.mark,.06,-.24,.015,.25,.30,.03,.82);
      }
      base(chip,.055,low?1:2,19,.98,-.38);
      base(wet?"spray":cloud,.02,1,41,.82,.22);
      settle(finish,gone&&!low?2:1,71,gone?1.16:.71);
      return;
    case "merc_apothecary_hitman":
      // Glass Nick: neutral fine fleck; no attributed native status here.
      // Poison coloration is intentionally absent unless a separate native
      // confirmed status receiver lane establishes it.
      mark(soft?"scree":"filament",.035,-.09,.10,.13,.04,.16,.49);
      if(!low)mark(soft?"scree":"filament",.13,.04,.16,.045,.12,.01,.40);
      base(chip,.04,low?1:2,3,.54,.11);
      base(cloud,.065,1,17,.45,-.22);
      settle(finish,gone&&!low?2:1,47,gone?.77:.38);
      return;
    case "merc_privateer_sapper":
      // Privateer Contact Cuff: irregular half-frame; tar-grain curl.
      mark("scree",0,-.22,.04,.19,-.08,.17,.95);
      if(!low)mark(soft?"scree":"streak",.19,-.08,.17,.10,.21,-.03,.69);
      base(chip,.025,low?1:2,13,.83,-.44);
      base(cloud,.06,1,31,.71,.24);
      settle(soft?finish:"soot",gone&&!low?3:1,63,gone?1.02:.58);
      return;
    case "merc_silenced_hitman":
      // Quiet Contact Pin: upright pale pin. Grey Receipt Curl: offset broad,
      // low material crease; preserve both forms even at low detail.
      mark(soft?"scree":"glint",.07,-.10,.02,.07,-.10,.25,.72);
      mark("scree",.025,.045,.02,.19,.28,.09,.75);
      if(!low)mark("scree",.19,.28,.09,.25,.16,.13,.61);
      base(chip,.02,low?1:2,7,.40,.09);
      base(cloud,.023,1,17,.39,-.21);
      if(!low)settle(finish,gone?2:1,37,gone?.68:.34);
      return;
    case "assault_grenadier":
      // Breach Lobes: unequal warm rims, compact ragged fringe.
      mark(soft?"scree":"streak",.02,-.24,.14,.15,-.025,.22,.88);
      if(!low){
        mark(soft?"scree":"streak",.04,.01,.10,.21,.24,.055,.83);
        mark("scree",.06,-.20,-.03,.19,.19,-.05,.51);
      }
      base(chip,.055,low?1:2,17,.91,.33);
      base(soft?cloud:"flash",.02,1,31,.72,-.47);
      settle(soft?finish:"soot",gone&&!low?2:1,67,gone?1.09:.66);
      return;
    case "dragoon":
      // Dragoon Double Comma: two unequal warm folds, then dust stitch.
      mark(soft?"scree":"glint",.015,-.24,.11,.14,-.095,.02,.75);
      if(!low){
        mark(soft?"scree":"glint",.07,.025,.14,.15,.21,.035,.61);
        mark(recipe.mark,.065,-.10,.02,.105,.17,.015,.39);
      }
      base(chip,.03,low?1:2,19,.68,-.36);
      base(cloud,.04,1,37,.58,.23);
      settle(finish,gone&&!low?2:1,53,gone?.94:.47);
      return;
    case "frigate":
      // Hull-Corner Flare: one short corner, a jagged sheetlike foam fold.
      mark(wet?"scree":hardEdge,0,-.20,.19,.10,.04,.10,.91);
      if(!low){
        mark(wet?"scree":recipe.mark,.10,.04,.10,.08,.24,-.02,.62);
        mark(wet?"wake":recipe.mark,.03,-.23,.015,.29,.29,.02,.77);
      }
      base(chip,.045,low?1:2,11,.85,.39);
      base(cloud,.02,1,37,.65,-.27);
      settle(finish,gone&&!low?2:1,59,gone?1.03:.56);
      return;
    case "hero_a8":
      // Imperial Rosette Pin: tilted central pin bounded by asymmetric folds.
      mark(hardEdge,.025,-.17,.06,.14,.13,.18,.80);
      if(!low){
        mark(hardEdge,.06,-.13,.18,.14,.13,.035,.66);
        mark(soft?"scree":"glint",.07,-.005,-.05,.19,.045,.23,.48);
      }
      base(chip,.065,low?1:2,23,.81,.39);
      base(cloud,.02,1,47,.66,-.32);
      settle(finish,gone&&!low?2:1,69,gone?1.05:.61);
      return;
    case "line_musketeer":
      // Tri-Fold Cloth Puff: neutral three folds, pale local vertical notch.
      mark(soft?"scree":"filament",.045,-.06,-.025,.045,-.06,.17,.55);
      if(!low){
        mark("scree",.05,-.13,.06,.16,.01,.19,.51);
        mark("scree",.065,-.01,.035,.12,.16,.095,.35);
      }
      base(chip,.035,low?1:2,11,.63,.36);
      base(cloud,.06,1,29,.72,-.25);
      settle(finish,gone&&!low?2:1,49,gone?.92:.51);
      return;
    case "sharpshooter":
      // Quiet Pinpoint Glint: tiny bright horizontal pin. Still-Crescent
      // Dust: offset downward-facing crescent, not the upright quiet pin.
      mark(soft?"scree":"glint",.04,-.17,.18,.04,.04,.18,.84);
      mark("scree",.04,.10,.03,.20,.25,-.055,.79);
      if(!low)mark("scree",.20,.25,-.055,.28,.11,-.015,.64);
      base(chip,.025,low?1:2,3,.48,.12);
      base(cloud,.01,1,23,.42,-.35);
      if(!low)settle(finish,gone?2:1,41,gone?.73:.36);
      return;
    case "breech_rifleman":
      // Reverse Comma: contact fold retracts inward; staggered slate stitch.
      mark(soft?"scree":"streak",.19,-.15,.13,.055,-.015,.035,.69);
      if(!low){
        mark(soft?"scree":"filament",.025,-.08,.13,.13,.02,.08,.46);
        mark("scree",.065,.04,.01,.16,.18,.04,.39);
      }
      base(chip,.03,low?1:2,13,.73,-.37);
      base(cloud,.045,1,43,.63,.19);
      settle(finish,gone&&!low?2:1,71,gone?.95:.53);
      return;
    case "gatling_team":
      // Contact Grain Fan: one fan opening; local arc folds, not extra hits.
      mark(soft?"scree":"streak",.02,-.22,.07,.14,.02,.18,.79);
      if(!low){
        mark(soft?"scree":"glint",.14,.02,.18,.07,.22,.045,.62);
        mark("scree",.08,-.14,-.02,.17,.18,-.025,.52);
      }
      base(chip,.055,low?1:2,17,.88,.53);
      base(cloud,.04,1,37,.76,-.38);
      settle(finish,gone&&!low?2:1,67,gone?1.03:.63);
      return;
    case "hero_a9":
      // Union Iron Receipt: dark-edged unequal facets, brass-grey fold.
      mark(soft?"scree":"streak",.05,-.27,.13,.17,.13,.21,.99);
      if(!low){
        mark(hardEdge,.06,-.20,.25,.15,.12,-.07,.79);
        mark("scree",.03,.015,.02,.22,.045,.24,.59);
      }
      base(chip,.055,low?1:2,23,.99,-.35);
      base(cloud,.02,1,47,.83,.31);
      settle(finish,gone&&!low?2:1,79,gone?1.14:.67);
      return;
    case "ironclad":
      // Iron Plate Rosette: flattened local metallic folds, muted mist below.
      mark(soft?"scree":"glint",.02,-.22,.09,.13,.09,.16,.94);
      if(!low){
        mark(soft?"scree":"glint",.045,-.15,.20,.13,.22,.02,.75);
        mark(wet?"wake":recipe.mark,.09,-.18,.015,.25,.26,.025,.72);
      }
      base(wet?"alloy":chip,.04,low?1:2,31,.90,.34);
      base(cloud,.05,1,53,.71,-.27);
      settle(finish,gone&&!low?2:1,91,gone?1.13:.64);
      return;
  }
}
