import type {AdditionalDeathProfile} from './deathAdditionalProfiles';
/** Fourth independently authored cohort, codes73–97. All twenty-five
 * are archive-unverified native visible losses; model geometry, rig and
 * staged visual program are checked, not yet native-render accepted. */
export const ADDITIONAL_DEATH_PROFILES_D={
 siege_breacher_wagon:{code:73,kind:3,duration:1.75,turn:0,name:'Canvas wagon offset corner and slow wheel settle',release:[.04,.26],fold:[.20,.69],settle:[.63,.93],body:[-.52,.24,.15,.29],knee:[0,0,0],rebound:.058,local:[{tags:[92],amount:-.36,side:1,window:[.07,.35]},{tags:[-79],amount:.57,side:0,window:[.21,.67]},{tags:[-76],amount:.48,side:0,window:[.39,.82]}]},
 flint_spearman:{code:74,kind:0,duration:1.34,turn:.09,name:'Long shaft relaxes into low diagonal fold',release:[.02,.21],fold:[.15,.59],settle:[.52,.86],body:[.77,-.96,-.11,0],knee:[.27,.15,.13],rebound:.029,local:[{tags:[85],amount:-.39,side:0,window:[.02,.31]},{tags:[86],amount:-.19,side:0,window:[.24,.56]}]},
 fishing_boat:{code:75,kind:4,duration:1.66,turn:0,name:'Narrow fishing bow dips before gentle heel',release:[.04,.24],fold:[.15,.59],settle:[.52,.91],body:[.35,.24,.21,.20],knee:[0,0,0],rebound:.052,local:[]},
 log_ferry:{code:76,kind:4,duration:1.59,turn:0,name:'Broad log platform corner-low settling',release:[.03,.22],fold:[.15,.55],settle:[.48,.88],body:[-.25,.12,.17,.20],knee:[0,0,0],rebound:.059,local:[]},
 troop_galley:{code:77,kind:4,duration:1.78,turn:0,name:'Long light rowing deck lateral dip',release:[.06,.31],fold:[.21,.69],settle:[.64,.94],body:[.46,-.10,.28,.20],knee:[0,0,0],rebound:.041,local:[]},
 steam_transport:{code:78,kind:4,duration:1.93,turn:0,name:'Wide transport slow broad curve and bow-low rest',release:[.06,.34],fold:[.26,.76],settle:[.67,.96],body:[-.33,.22,.35,.20],knee:[0,0,0],rebound:.024,local:[]},
 cuirassier:{code:79,kind:1,duration:1.75,turn:.07,name:'Heavy rider waist follows horse-neck dip',release:[.02,.28],fold:[.20,.68],settle:[.61,.91],body:[1.02,.35,-.18,.73],knee:[.20,.26,.055],rebound:.020,local:[{tags:[84],amount:-.26,side:0,window:[.26,.64]},{tags:[-79,-77],amount:.11,side:0,window:[.53,.91]}]},
 river_galley:{code:80,kind:4,duration:1.63,turn:0,name:'Copper-prow lift ends then fine lateral dip',release:[.02,.23],fold:[.18,.59],settle:[.52,.87],body:[-.38,.16,.22,.20],knee:[0,0,0],rebound:.045,local:[]},
 missile_destroyer:{code:81,kind:4,duration:1.92,turn:0,name:'Tall modern deck contours roll into long low list',release:[.08,.33],fold:[.26,.76],settle:[.68,.95],body:[.31,-.17,.32,.20],knee:[0,0,0],rebound:.019,local:[]},
 dragoon:{code:82,kind:1,duration:1.55,turn:-.11,name:'Forward rider lean and light mount fold',release:[.02,.21],fold:[.15,.62],settle:[.56,.88],body:[-.92,.48,-.17,.73],knee:[.22,.19,-.075],rebound:.033,local:[{tags:[89],amount:-.29,side:0,window:[.22,.57]},{tags:[-77],amount:.09,side:0,window:[.51,.85]}]},
 torsion_catapult:{code:83,kind:3,duration:1.68,turn:0,name:'Compact timber frame twists into low offset rest',release:[.03,.24],fold:[.17,.65],settle:[.58,.91],body:[.23,.14,.08,.23],knee:[0,0,0],rebound:.046,local:[]},
 field_cannon:{code:84,kind:3,duration:1.60,turn:0,name:'One-wheel heavy frame settles behind crew contour',release:[.03,.21],fold:[.19,.62],settle:[.56,.87],body:[-.22,.08,.086,.25],knee:[0,0,0],rebound:.043,local:[]},
 heavy_quadrireme:{code:85,kind:4,duration:1.99,turn:0,name:'Broad stacked deck settles bow-to-stern',release:[.07,.35],fold:[.28,.79],settle:[.72,.97],body:[.49,.22,.38,.20],knee:[0,0,0],rebound:.021,local:[]},
 war_galleon:{code:86,kind:4,duration:1.98,turn:0,name:'Tall sail weight in slow heel with late rocking return',release:[.07,.34],fold:[.25,.78],settle:[.70,.97],body:[-.52,-.13,.37,.20],knee:[0,0,0],rebound:.029,local:[]},
 ironclad:{code:87,kind:4,duration:1.97,turn:0,name:'Heavy steam hull corner-down slow single roll',release:[.06,.33],fold:[.26,.78],settle:[.70,.96],body:[.37,.17,.34,.20],knee:[0,0,0],rebound:.016,local:[]},
 dreadnought_bb:{code:88,kind:4,duration:1.99,turn:0,name:'Very broad iron topside elongated list',release:[.10,.36],fold:[.29,.82],settle:[.74,.98],body:[-.31,.09,.43,.20],knee:[0,0,0],rebound:.009,local:[]},
 rail_sniper:{code:89,kind:0,duration:1.42,turn:.10,name:'Compact optical-contour knee and low shoulder rest',release:[.05,.26],fold:[.17,.59],settle:[.54,.87],body:[.76,-.77,-.09,0],knee:[.31,.28,.13],rebound:.020,local:[{tags:[89],amount:-.24,side:0,window:[.04,.34]},{tags:[-79],amount:.069,side:0,window:[.46,.86]}]},
 stealth_fighter:{code:90,kind:5,duration:1.48,turn:0,name:'Dark angular broad bank damps into oblique drop',release:[.02,.22],fold:[.16,.63],settle:[.57,.90],body:[-.68,-.17,1.52,3.23],knee:[0,0,0],rebound:.016,local:[]},
 stealth_bomber:{code:91,kind:5,duration:1.96,turn:0,name:'Large triangular airframe descends in shallow roll',release:[.07,.33],fold:[.28,.78],settle:[.72,.96],body:[.36,.16,1.32,3.23],knee:[0,0,0],rebound:.009,local:[]},
 supercarrier:{code:92,kind:4,duration:1.99,turn:0,name:'Massive deck stern-corner slow level departure',release:[.11,.38],fold:[.30,.83],settle:[.74,.99],body:[.21,-.12,.47,.20],knee:[0,0,0],rebound:.007,local:[]},
 stealth_gunship:{code:93,kind:5,duration:1.80,turn:0,name:'Wide hovering silhouette controlled heel and sink',release:[.04,.26],fold:[.20,.71],settle:[.64,.94],body:[-.40,.20,1.28,2.65],knee:[0,0,0],rebound:.026,local:[]},
 hero_a2:{code:94,kind:0,duration:1.86,turn:.12,name:'Narmer game leader royal crown and bent rear leg',release:[.05,.33],fold:[.25,.74],settle:[.68,.94],body:[.98,-.53,-.13,0],knee:[.19,.30,.10],rebound:.011,local:[{tags:[84],amount:-.29,side:0,window:[.14,.48]},{tags:[-79],amount:.17,side:0,window:[.52,.93]}]},
 hero_a3:{code:95,kind:0,duration:1.91,turn:-.08,name:'Sargon game leader tall guarded kneel',release:[.08,.35],fold:[.28,.78],settle:[.70,.96],body:[-1.10,.46,-.14,0],knee:[.17,.33,-.08],rebound:.009,local:[{tags:[84],amount:-.24,side:0,window:[.17,.51]},{tags:[-79],amount:.15,side:0,window:[.56,.95]}]},
 hero_a4:{code:96,kind:0,duration:1.79,turn:.15,name:'Alexander game leader front-leg sweeping shoulder rest',release:[.03,.26],fold:[.21,.71],settle:[.64,.92],body:[.96,.68,-.16,0],knee:[.24,.25,.13],rebound:.022,local:[{tags:[84],amount:-.31,side:0,window:[.09,.45]},{tags:[-79],amount:.18,side:0,window:[.52,.91]}]},
 hero_a5:{code:97,kind:1,duration:1.96,turn:.06,name:'Caesar game mounted leader paired neck-low fold',release:[.06,.32],fold:[.26,.77],settle:[.68,.96],body:[1.13,.24,-.20,.74],knee:[.18,.30,.08],rebound:.012,local:[{tags:[84],amount:-.21,side:0,window:[.32,.68]},{tags:[-79,-77],amount:.13,side:0,window:[.55,.94]}]},
} as const satisfies Record<string,AdditionalDeathProfile>;

export function additionalDeathProfileD(id:string|undefined):AdditionalDeathProfile|undefined {
 return id&&Object.prototype.hasOwnProperty.call(ADDITIONAL_DEATH_PROFILES_D,id)
  ?ADDITIONAL_DEATH_PROFILES_D[id as keyof typeof ADDITIONAL_DEATH_PROFILES_D]:undefined;
}
