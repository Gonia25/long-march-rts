import type {ReceiptChoreography,ReceiptMotionMode,VisualMotifRecipe} from "../signatures/signatureRecipe";
// Exact individually authored decorative signatures. The parameter choices
// are constrained to the local visible receipt, never world motion, combat
// timing, new collisions, another action or additional source attribution.
const k=(mode:ReceiptMotionMode,life:number,stagger:number,spread:number,twist:number,lift:number,pulse:number):ReceiptChoreography=>Object.freeze({mode,life,stagger,spread,twist,lift,pulse});
type Pair=readonly [ReceiptChoreography|undefined,ReceiptChoreography];
export const MACHINE_RECEIPT_CHOREOGRAPHY:Readonly<Record<string,Pair>>=Object.freeze({
 exo_breacher:[k("stitch",.43,.07,.29,-.20,.012,.22),k("pinch",.36,.06,.24,.18,.018,.12)],
 exo_trooper:[k("ripple",.40,.035,.24,.33,.014,.20),k("peel",.32,.08,.27,-.41,.034,.15)],
 hero_a13:[k("stitch",.47,.10,.32,-.28,.022,.18),k("pinch",.38,.09,.19,.09,-.012,.11)],
 merc_bionanite_saboteur:[k("fold",.39,.075,.29,.45,.019,.14),k("pinch",.29,.13,.31,-.17,-.014,.08)],
 merc_phantom_saboteur:[k("fold",.35,.04,.17,-.52,.013,.10),k("veil",.31,.11,.24,.11,-.019,.06)],
 merc_rogue_exo:[k("shear",.42,.05,.33,.31,.017,.24),k("drop",.40,.10,.27,-.23,-.055,.10)],
 aa_mech:[k("shear",.39,.07,.29,-.34,.026,.18),k("curl",.42,.05,.25,.49,.017,.13)],
 combat_walker:[k("fan",.54,.06,.38,.47,.026,.32),k("fold",.46,.08,.29,-.40,-.022,.19)],
 fast_hover_skimmer:[k("shear",.31,.025,.27,.39,.021,.12),k("curl",.33,.10,.32,-.47,.036,.10)],
 hero_a14:[k("fold",.43,.08,.35,-.65,.017,.24),k("stitch",.29,.11,.25,.09,.034,.07)],
 laser_aa_walker:[k("fold",.45,.055,.34,.54,.026,.23),k("shiver",.41,.13,.28,-.17,.029,.10)],
 pulse_vanguard:[k("rosette",.49,.045,.36,.36,.018,.26),k("stitch",.38,.12,.33,-.18,.020,.09)],
 railgun_cruiser:[k("shear",.47,.04,.38,-.43,.017,.24),k("drop",.55,.085,.34,.28,-.083,.23)],
 railgun_tank:[k("shear",.44,.035,.31,.22,.009,.19),k("pinch",.48,.10,.36,-.29,.020,.16)],
 siege_walker:[k("rosette",.57,.055,.44,-.37,.024,.30),k("drop",.47,.07,.33,.24,-.078,.12)],
 drone_sub:[k("fold",.42,.065,.22,.32,.010,.12),k("drop",.48,.14,.31,-.13,.078,.09)],
 hero_a15:[k("rosette",.45,.08,.31,.51,.022,.22),k("peel",.39,.13,.35,-.29,.036,.14)],
 plasma_artillery:[k("rosette",.56,.04,.43,.62,.018,.33),k("drop",.49,.085,.37,-.35,-.080,.19)],
 plasma_suppressor:[k("ripple",.49,.065,.37,-.41,.015,.27),k("fold",.43,.11,.31,.47,.011,.13)],
 swarm_titan:[k("rosette",.53,.08,.37,.61,.030,.34),k("pinch",.52,.09,.34,-.43,.018,.24)],
 synth_construct:[k("stitch",.43,.095,.35,-.32,.022,.21),k("peel",.37,.08,.30,.45,.044,.11)],
 drone_carrier:[k("stitch",.50,.095,.39,.42,.031,.24),k("peel",.44,.105,.36,-.52,.025,.15)],
 grav_skimmer:[k("fold",.36,.035,.30,.53,.024,.18),k("drop",.42,.095,.33,-.20,.087,.10)],
 hero_a16:[k("curl",.48,.07,.37,.45,.023,.24),k("stitch",.39,.12,.28,-.14,.017,.12)],
 orbital_bomber:[undefined,k("fan",.63,.085,.46,-.57,.032,.31)],
 orbital_corvette:[k("fold",.47,.06,.40,-.44,.021,.25),k("shiver",.43,.12,.27,.26,-.036,.12)],
 orbital_gunship:[k("pinch",.40,.055,.37,.34,.017,.22),k("shiver",.39,.10,.32,-.34,.029,.15)],
 singularity_vanguard:[k("shear",.49,.035,.32,.61,.025,.31),k("drop",.46,.11,.27,-.36,.079,.22)],
 merc_singularity_saboteur:[k("pinch",.39,.05,.27,-.53,.016,.17),k("curl",.34,.09,.30,.41,.012,.11)],
 merc_void_corsair:[k("fan",.43,.07,.35,-.42,.022,.19),k("veil",.43,.11,.29,.23,.043,.10)],
 merc_void_saboteur:[k("fold",.35,.035,.24,.46,.012,.16),k("pinch",.34,.13,.25,-.24,.015,.08)],
 hero_a17:[k("rosette",.48,.045,.38,-.50,.020,.23),k("veil",.46,.12,.29,.17,-.052,.12)],
 hover_dreadnought:[k("fold",.61,.045,.44,.43,.018,.32),k("veil",.59,.085,.39,-.37,-.033,.22)],
 orbital_pd_skimmer:[k("rosette",.42,.065,.34,.29,.026,.20),k("pinch",.35,.10,.28,-.31,.022,.11)],
 plasma_sea_fortress:[k("rosette",.65,.08,.39,-.61,.014,.34),k("veil",.56,.13,.33,.34,-.028,.23)],
 relativistic_cannon:[k("fold",.59,.06,.43,.68,.022,.31),k("pinch",.51,.10,.40,-.43,.025,.19)],
 stellar_siege_titan:[k("rosette",.66,.07,.39,-.56,.023,.34),k("veil",.61,.12,.34,.36,-.042,.23)],
 void_interceptor:[k("fold",.39,.045,.30,-.48,.025,.18),k("pinch",.36,.095,.27,.27,.018,.13)],
 hero_a18:[k("curl",.51,.055,.40,.55,.026,.27),k("rosette",.48,.12,.36,-.44,.020,.19)],
 singularity_avatar:[k("curl",.52,.065,.39,-.64,.019,.30),k("rosette",.44,.11,.35,.48,.024,.21)],
 psi_splicer:[k("stitch",.44,.13,.28,.22,.013,.17),k("fold",.39,.07,.25,-.36,.023,.11)],
 nano_medic:[k("stitch",.46,.11,.26,-.20,.031,.16),k("pinch",.40,.12,.24,.14,.025,.10)],
 singularity_harmonizer:[k("rosette",.55,.085,.38,.23,.022,.23),k("curl",.53,.10,.34,-.27,.031,.17)],
 bio_restorer:[k("rosette",.51,.095,.35,-.28,.038,.21),k("stitch",.48,.12,.30,.19,.029,.13)],
});

// Hand-selected visual finish pairs; no generic inheritance by name/age.
// This is an appearance catalog, not real-world material classification.
type Material=NonNullable<VisualMotifRecipe["receiptMaterial"]>;
type Finishes=readonly [Material|undefined,Material];
export const MACHINE_RECEIPT_MATERIALS:Readonly<Record<string,Finishes>>=Object.freeze({
 exo_breacher:["facet","glass"],exo_trooper:["glass","facet"],hero_a13:["facet","glass"],
 merc_bionanite_saboteur:["facet","hologram"],merc_phantom_saboteur:["hologram","glass"],merc_rogue_exo:["facet","glass"],
 aa_mech:["facet","glass"],combat_walker:["facet","glass"],fast_hover_skimmer:["glass","hologram"],hero_a14:["facet","hologram"],
 laser_aa_walker:["hologram","glass"],pulse_vanguard:["glass","hologram"],railgun_cruiser:["glass","wet"],railgun_tank:["hologram","facet"],
 siege_walker:["facet","glass"],drone_sub:["wet","wet"],hero_a15:["facet","glass"],plasma_artillery:["hologram","facet"],
 plasma_suppressor:["glass","hologram"],swarm_titan:["facet","hologram"],synth_construct:["hologram","glass"],drone_carrier:["glass","wet"],
 grav_skimmer:["facet","hologram"],hero_a16:["hologram","glass"],orbital_bomber:[undefined,"hologram"],orbital_corvette:["glass","wet"],
 orbital_gunship:["hologram","facet"],singularity_vanguard:["hologram","glass"],merc_singularity_saboteur:["hologram","facet"],
 merc_void_corsair:["facet","glass"],merc_void_saboteur:["glass","hologram"],hero_a17:["facet","hologram"],
 hover_dreadnought:["facet","wet"],orbital_pd_skimmer:["glass","hologram"],plasma_sea_fortress:["facet","wet"],relativistic_cannon:["hologram","glass"],
 stellar_siege_titan:["hologram","facet"],void_interceptor:["glass","hologram"],hero_a18:["hologram","glass"],singularity_avatar:["hologram","glass"],
 psi_splicer:["glass","facet"],nano_medic:["glass","facet"],singularity_harmonizer:["hologram","glass"],bio_restorer:["glass","hologram"],
});
