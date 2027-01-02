import type {AdditionalDeathProfile} from './deathAdditionalProfiles';
/** Cohort C, codes48–72. Fourteen IDs have matched archived visible loss
 * receipts; eleven are authored directions whose native visual acceptance
 * remains pending, particularly vessels. The shared death framework alone
 * admits a genuinely confirmed, visible removal. */
export const ADDITIONAL_DEATH_PROFILES_C={
 aa_gun_squad:{code:48,kind:0,duration:1.55,turn:.05,name:'Crew posture closes through low outward shoulder',release:[.04,.25],fold:[.17,.65],settle:[.58,.89],body:[.68,.97,-.11,0],knee:[.27,.23,.09],rebound:.021,local:[{tags:[89],amount:-.27,side:0,window:[.09,.43]},{tags:[-79],amount:.052,side:0,window:[.51,.85]}]},
 at_rifleman:{code:49,kind:0,duration:1.60,turn:-.09,name:'Long carried contour follows supporting shoulder',release:[.02,.20],fold:[.18,.68],settle:[.61,.91],body:[-.87,1.08,-.14,0],knee:[.34,.26,-.12],rebound:.016,local:[{tags:[89],amount:-.46,side:0,window:[.04,.36]},{tags:[-79],amount:.071,side:0,window:[.52,.88]}]},
 mobile_flak:{code:50,kind:3,duration:1.40,turn:0,name:'Compact chassis downward diagonal compression',release:[.02,.22],fold:[.13,.53],settle:[.46,.86],body:[-.13,.17,.082,.23],knee:[0,0,0],rebound:.056,local:[]},
 prop_interceptor:{code:51,kind:5,duration:1.43,turn:0,name:'Streamlined wing-tip bank with short airy decline',release:[.01,.18],fold:[.15,.59],settle:[.55,.86],body:[-.79,.18,1.47,2.95],knee:[0,0,0],rebound:.031,local:[]},
 manpads_squad:{code:52,kind:0,duration:1.52,turn:.06,name:'Shoulder-borne mass and folded lateral knee',release:[.05,.26],fold:[.20,.67],settle:[.60,.91],body:[1.12,-.38,-.16,0],knee:[.29,.21,.10],rebound:.024,local:[{tags:[89],amount:-.37,side:0,window:[.07,.42]},{tags:[-79],amount:.058,side:0,window:[.57,.89]}]},
 supersonic_jet:{code:53,kind:5,duration:1.34,turn:0,name:'Sharp wing silhouette and low-oblique descent',release:[.01,.16],fold:[.09,.53],settle:[.47,.84],body:[.61,-.23,1.74,3.23],knee:[0,0,0],rebound:.015,local:[]},
 autocannon_squad:{code:54,kind:0,duration:1.65,turn:-.06,name:'Supporting crew silhouette lowers from waist first',release:[.06,.27],fold:[.21,.69],settle:[.62,.92],body:[-1.04,-.48,-.17,0],knee:[.32,.27,-.11],rebound:.014,local:[{tags:[89],amount:-.31,side:0,window:[.15,.50]},{tags:[-79],amount:.057,side:0,window:[.55,.89]}]},
 heavy_he_tank:{code:55,kind:3,duration:1.91,turn:0,name:'Broad heavy nose-to-rear low settle',release:[.03,.22],fold:[.19,.74],settle:[.67,.95],body:[.12,.24,.093,.29],knee:[0,0,0],rebound:.047,local:[]},
 rocket_artillery:{code:56,kind:3,duration:1.74,turn:0,name:'Long carrier front dip with delayed rear weight',release:[.03,.27],fold:[.20,.70],settle:[.64,.92],body:[-.09,.25,.079,.28],knee:[0,0,0],rebound:.038,local:[]},
 attack_heli:{code:57,kind:5,duration:1.64,turn:0,name:'Suspended silhouette damped side bank',release:[.04,.29],fold:[.23,.66],settle:[.61,.92],body:[-.47,-.15,1.53,2.65],knee:[0,0,0],rebound:.041,local:[]},
 atgm_squad:{code:58,kind:0,duration:1.58,turn:.12,name:'Angular held contour closes into compact side rest',release:[.03,.23],fold:[.18,.63],settle:[.58,.90],body:[1.15,.42,-.15,0],knee:[.28,.25,.13],rebound:.019,local:[{tags:[89],amount:-.35,side:0,window:[.06,.39]},{tags:[-79],amount:.064,side:0,window:[.55,.88]}]},
 hero_a6:{code:59,kind:1,duration:1.98,turn:-.07,name:'Royal mounted hindquarter and cape followthrough',release:[.06,.34],fold:[.28,.80],settle:[.74,.97],body:[-1.18,-.21,-.19,.74],knee:[.14,.29,-.10],rebound:.012,local:[{tags:[84],amount:-.26,side:0,window:[.34,.73]},{tags:[-79,-77],amount:.18,side:0,window:[.56,.95]}]},
 main_battle_tank:{code:60,kind:3,duration:1.89,turn:0,name:'Heavy centered longitudinal tilt with late offset rest',release:[.05,.29],fold:[.23,.75],settle:[.68,.94],body:[.16,-.21,.085,.29],knee:[0,0,0],rebound:.03,local:[]},
 mobile_sam:{code:61,kind:3,duration:1.66,turn:0,name:'Rear-first raised carrier silhouette settles front',release:[.06,.29],fold:[.25,.68],settle:[.62,.91],body:[-.08,-.24,.088,.29],knee:[0,0,0],rebound:.043,local:[]},
 // The remaining eleven are deliberately labelled archive-unverified in the
 // cohort evidence. They still use exact authored models and actual rig IDs.
 assault_grenadier:{code:62,kind:0,duration:1.49,turn:.10,name:'Coat-tail shoulder dip and folded stance',release:[.01,.24],fold:[.18,.61],settle:[.54,.87],body:[.75,1.06,-.12,0],knee:[.33,.22,.11],rebound:.032,local:[{tags:[89],amount:-.29,side:0,window:[.05,.31]},{tags:[-79],amount:.09,side:0,window:[.48,.86]}]},
 matchlock_gunner:{code:63,kind:0,duration:1.44,turn:-.12,name:'Tall gunner front-foot fold and sleeve lag',release:[.04,.25],fold:[.20,.62],settle:[.55,.90],body:[-.63,1.19,-.10,0],knee:[.27,.22,-.13],rebound:.026,local:[{tags:[89],amount:-.43,side:0,window:[.05,.40]},{tags:[-79],amount:.064,side:0,window:[.51,.87]}]},
 line_musketeer:{code:64,kind:0,duration:1.61,turn:.13,name:'Parade symmetry breaks into hip-led rear turn',release:[.06,.28],fold:[.21,.67],settle:[.60,.92],body:[1.01,-.65,-.13,0],knee:[.20,.27,.15],rebound:.022,local:[{tags:[89],amount:-.32,side:0,window:[.10,.47]},{tags:[-79],amount:.11,side:0,window:[.55,.91]}]},
 halberdier:{code:65,kind:0,duration:1.69,turn:-.17,name:'Long pole diagonal and back-side shoulder dip',release:[.04,.32],fold:[.22,.72],settle:[.64,.93],body:[-1.07,-.63,-.16,0],knee:[.24,.27,-.10],rebound:.018,local:[{tags:[85],amount:-.43,side:0,window:[.03,.41]},{tags:[96],amount:.17,side:0,window:[.28,.64]}]},
 obs_balloon:{code:66,kind:5,duration:1.96,turn:0,name:'Buoyant basket-side hanging-silhouette descent',release:[.08,.34],fold:[.28,.79],settle:[.72,.97],body:[-.19,.11,1.13,3.17],knee:[0,0,0],rebound:.039,local:[]},
 steam_trawler:{code:67,kind:4,duration:1.84,turn:0,name:'Fishing stern settles into shallow long list',release:[.05,.29],fold:[.21,.73],settle:[.65,.94],body:[-.40,-.18,.25,.20],knee:[0,0,0],rebound:.035,local:[]},
 frigate:{code:68,kind:4,duration:1.95,turn:0,name:'Tall mast-laden bow dips and fabric follows',release:[.06,.31],fold:[.20,.75],settle:[.69,.95],body:[.48,.20,.31,.20],knee:[0,0,0],rebound:.025,local:[]},
 gunboat_destroyer:{code:69,kind:4,duration:1.89,turn:0,name:'Long sleek stern-low list',release:[.04,.26],fold:[.24,.73],settle:[.65,.94],body:[-.37,-.23,.29,.20],knee:[0,0,0],rebound:.026,local:[]},
 attack_sub:{code:70,kind:4,duration:1.73,turn:0,name:'Visible narrow hull stern-low waterline dip',release:[.08,.35],fold:[.25,.68],settle:[.61,.92],body:[-.16,-.21,.40,.20],knee:[0,0,0],rebound:.012,local:[]},
 nuclear_sub:{code:71,kind:4,duration:1.98,turn:0,name:'Broad visible bow-low gradual buoyancy loss',release:[.06,.34],fold:[.28,.79],settle:[.70,.96],body:[.14,.19,.53,.20],knee:[0,0,0],rebound:.008,local:[]},
 fleet_carrier:{code:72,kind:4,duration:1.99,turn:0,name:'Wide deck very slow shallow heel',release:[.08,.33],fold:[.26,.78],settle:[.71,.97],body:[-.26,.11,.44,.20],knee:[0,0,0],rebound:.011,local:[]},
} as const satisfies Record<string,AdditionalDeathProfile>;

export const ARCHIVE_UNVERIFIED_C=['assault_grenadier','matchlock_gunner','line_musketeer','halberdier','obs_balloon','steam_trawler','frigate','gunboat_destroyer','attack_sub','nuclear_sub','fleet_carrier'] as const;
export function additionalDeathProfileC(id:string|undefined):AdditionalDeathProfile|undefined {
 return id&&Object.prototype.hasOwnProperty.call(ADDITIONAL_DEATH_PROFILES_C,id)
  ?ADDITIONAL_DEATH_PROFILES_C[id as keyof typeof ADDITIONAL_DEATH_PROFILES_C]:undefined;
}
