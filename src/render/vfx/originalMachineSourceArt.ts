import type {MotifPalette,ReceiptChoreography,ReceiptMotionMode,VisualMotifRecipe} from "../signatures/signatureRecipe";
/** These rows refine existing source-local motifs on the original fictional
 * native presentation event. Source geometry, release, receipt, gameplay,
 * movement, actual source/receiver identity and source particle remain intact. */
interface SourceDirection {
 readonly expectedShape:string;readonly material:NonNullable<VisualMotifRecipe["receiptMaterial"]>;
 readonly colors:readonly MotifPalette[];readonly sx:number;readonly sy:number;readonly offset:number;readonly alpha:number;
 readonly motion:ReceiptChoreography;
}
const c=(mode:ReceiptMotionMode,life:number,stagger:number,spread:number,twist:number,lift:number,pulse:number):ReceiptChoreography=>Object.freeze({mode,life,stagger,spread,twist,lift,pulse});
const d=(expectedShape:string,material:SourceDirection["material"],colors:readonly MotifPalette[],sx:number,sy:number,offset:number,alpha:number,motion:ReceiptChoreography):SourceDirection=>Object.freeze({expectedShape,material,colors,sx,sy,offset,alpha,motion});
export const ORIGINAL_MACHINE_SOURCE_ART:Readonly<Record<string,SourceDirection>>=Object.freeze({
 "merc_bionanite_saboteur":d("patina_bloom","glass",["jade","pearl","warmMetal"],.89,.86,.75,1.20,c("peel",.32,.08,.23,-.33,.018,.13)),
 "hero_a13":d("circuit_crest","facet",["pearl","steel","cyan"],1.08,.94,.88,1.08,c("fan",.40,.07,.29,.41,.026,.18)),
 "exo_breacher":d("molten_seam_stamp","facet",["warmMetal","whiteGold","steel"],.84,.92,.79,1.15,c("pinch",.35,.055,.25,-.30,.016,.15)),
 "exo_trooper":d("servo_satin","glass",["whiteGold","pearl","steel"],.86,.89,.73,1.26,c("ripple",.27,.035,.20,.25,.012,.18)),
 "merc_phantom_saboteur":d("negative_space_glint","glass",["pearl","steel","midnight"],.94,.76,.81,1.18,c("stitch",.29,.095,.24,-.24,.015,.11)),
 "merc_rogue_exo":d("cracked_alloy","facet",["orchid","pearl","violet"],.97,.91,.85,1.12,c("shear",.34,.075,.28,.35,.021,.17)),
 "fast_hover_skimmer":d("mercury_chevron","glass",["cyan","pearl","steel"],1.08,.80,.86,1.13,c("curl",.31,.04,.27,-.41,.016,.16)),
 "railgun_tank":d("titanium_stripe","hologram",["indigo","pearl","cyan"],1.12,.78,.85,1.16,c("stitch",.34,.06,.22,.11,.015,.17)),
 "hero_a14":d("tempered_crest","facet",["steel","pearl","cyan"],.92,1.05,.82,1.14,c("fold",.35,.075,.26,-.37,.024,.15)),
 "pulse_vanguard":d("boreal_plate_echo","glass",["cyan","pearl","jade"],1.03,.96,.90,1.12,c("ripple",.38,.065,.30,.28,.019,.21)),
 "synth_construct":d("whiteglass_origami","glass",["orchid","pearl","violet"],.98,.93,.87,1.18,c("fold",.33,.055,.28,.43,.018,.18)),
 "plasma_artillery":d("ceramic_pool","hologram",["pearl","orchid","violet"],1.02,1.08,.87,1.15,c("rosette",.44,.045,.36,-.35,.026,.25)),
 "hero_a15":d("lattice_starlight","facet",["whiteGold","pearl","steel"],.97,.96,.78,1.12,c("stitch",.37,.08,.29,.33,.022,.18)),
 "singularity_vanguard":d("brushed_platinum_arc","hologram",["orchid","indigo","pearl"],1.10,.88,.86,1.14,c("shear",.35,.045,.33,.45,.023,.24)),
 "orbital_gunship":d("aurora_flank_facet","glass",["pearl","cyan","indigo"],1.04,.91,.87,1.10,c("fan",.38,.065,.32,-.37,.028,.21)),
 "grav_skimmer":d("iridium_fold","glass",["pearl","orchid","steel"],1.08,.79,.87,1.16,c("curl",.32,.05,.28,.39,.032,.17)),
 "hero_a16":d("moonstone_crest","glass",["steel","pearl","indigo"],.93,.89,.79,1.17,c("fold",.36,.08,.24,-.41,.020,.15)),
 "merc_singularity_saboteur":d("darkglass_pollen","hologram",["pearl","violet","midnight"],.89,.91,.74,1.15,c("pinch",.31,.09,.26,.38,.015,.17)),
 "merc_void_corsair":d("void_sail_facet","facet",["orchid","pearl","midnight"],.97,.88,.81,1.18,c("peel",.34,.075,.28,-.43,.027,.18)),
 "merc_void_saboteur":d("graphene_stitch","glass",["midnight","orchid","steel"],.91,.76,.77,1.14,c("veil",.30,.09,.24,.28,.012,.12)),
 "orbital_pd_skimmer":d("silver_mantle_tessellation","glass",["pearl","orchid","indigo"],.96,.97,.82,1.12,c("stitch",.34,.085,.28,-.31,.017,.19)),
 "plasma_sea_fortress":d("fortress_mosaic_curtain","hologram",["pearl","orchid","indigo"],1.08,.93,.87,1.16,c("veil",.46,.08,.36,.29,-.023,.26)),
 "relativistic_cannon":d("mercury_glass_compression","glass",["pearl","indigo","orchid"],.95,.94,.80,1.18,c("pinch",.43,.045,.34,-.42,.022,.27)),
 "hover_dreadnought":d("basalt_prism_shadow","facet",["steel","orchid","midnight"],1.10,.84,.83,1.13,c("fold",.45,.065,.35,.39,.017,.23)),
 "void_interceptor":d("midnight_prism","glass",["pearl","steel","indigo"],1.05,.79,.83,1.14,c("shear",.31,.055,.25,-.34,.027,.16)),
 "hero_a17":d("stellar_medal","facet",["pearl","steel","whiteGold"],.97,.96,.82,1.12,c("fan",.39,.075,.29,.37,.025,.18)),
 "hero_a18":d("night_pearl","glass",["pearl","whiteGold","midnight"],.92,.93,.77,1.17,c("pinch",.41,.085,.31,-.34,.021,.20)),
});
/** Compile once on renderer initialization. Only the exact existing source
 * recipe identity can be refined; all unlisted/unknown/receiving-only art
 * remains unchanged. This object never enters the receiver cue path. */
export function originalMachineSourceArt(id:string,base:VisualMotifRecipe|undefined):VisualMotifRecipe|undefined {
 const r=ORIGINAL_MACHINE_SOURCE_ART[id];if(!r||!base||base.shapeId!==r.expectedShape||base.anchor==="receiver")return undefined;
 return Object.freeze({...base,anchor:"source",receiptMaterial:r.material,receiptMicrograin:true,receiptChoreography:r.motion,
   elements:Object.freeze(base.elements.map((e,i)=>Object.freeze({...e,palette:r.colors[i%r.colors.length]!,scale:[Math.min(1.5,e.scale[0]*r.sx),Math.min(1.5,e.scale[1]*r.sy)] as const,offset:[e.offset[0]*r.offset,e.offset[1]*r.offset] as const,opacity:Math.min(.9,e.opacity*r.alpha)})))});
}
