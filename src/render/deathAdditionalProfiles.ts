/** Additional, independently authored, renderer-only death pose directions.
 * These are visual programs for already confirmed visible losses, never a
 * source of contact, damage, movement commands or an independent actor.
 * Codes 3..22 are reserved for this exact complementary cohort. The main
 * death framework owns admission and removal. No added parts are required. */
export type DeathWindow=readonly [start:number,end:number];
export type DeathActorRig=0|1|3|4|5;
export type DeathLocalPose=Readonly<{
  /** Existing marchMotion.z tags: articulated linked limbs/equipment or
   * weighted cloth/head. Missing tag at any LOD is an exact visual no-op. */
  tags:readonly number[];
  /** Arm tags rotate the packed original pivot in local YZ; cloth tags
   * add this bounded relative, weighted offset (in model units). */
  amount:number;
  /** -1/+1 selects vertex side only for genuinely independent arm tags;
   * 0 means every tagged vertex moves together, keeping the held grip. */
  side:-1|0|1;
  window:DeathWindow;
}>;
export type AdditionalDeathProfile=Readonly<{
  code:number;
  kind:DeathActorRig;
  duration:number;
  /** Small decorative heading adjustment, never native facing. */
  turn:number;
  release:DeathWindow;
  fold:DeathWindow;
  settle:DeathWindow;
  /** Local body roll and pitch radians, downward translation in model
   * units, and original rig pivot height. Signed translation may lift a
   * side-settled foot silhouette; final fade remains framework-owned. */
  body:readonly [roll:number,pitch:number,drop:number,pivotY:number];
  /** Forward fold, torso lowering, and signed side bias for lower-body
   * silhouette only. Set to 0 for rigid chassis. */
  knee:readonly [forward:number,lower:number,bias:number];
  /** Single bounded, damped weight return, not a repeated animation. */
  rebound:number;
  local:readonly DeathLocalPose[];
  name:string;
}>;

// A named shape is supplied alongside each numeric program so that camera
// proof can check its distinct physical silhouette, not merely a different
// duration/hue. Local linked equipment always moves with its authored arm.
export const ADDITIONAL_DEATH_PROFILES={
 copper_axeman:{code:3,kind:0,duration:1.55,turn:-.12,name:'Copper shoulder kneel',release:[.02,.24],fold:[.17,.61],settle:[.58,.85],body:[-.98,-.52,-.07,0],knee:[.27,.20,-.11],rebound:.025,local:[{tags:[84],amount:-.54,side:0,window:[.02,.37]},{tags:[96],amount:.23,side:0,window:[.22,.55]}]},
 legionary:{code:4,kind:0,duration:1.72,turn:.09,name:'Shield-first low descent',release:[.04,.28],fold:[.25,.70],settle:[.62,.90],body:[1.28,-.38,-.16,0],knee:[.17,.24,.14],rebound:.016,local:[{tags:[86],amount:-.46,side:0,window:[.01,.26]},{tags:[84],amount:-.24,side:0,window:[.30,.72]},{tags:[-79],amount:.10,side:0,window:[.52,.88]}]},
 shortbowman:{code:5,kind:0,duration:1.20,turn:-.19,name:'Light recoil-free quarter-turn fold',release:[.02,.19],fold:[.14,.55],settle:[.53,.81],body:[-.73,-1.02,-.08,0],knee:[.21,.12,-.08],rebound:.046,local:[{tags:[88],amount:-.37,side:0,window:[.04,.29]},{tags:[97],amount:-.54,side:0,window:[.16,.43]}]},
 heavy_crossbow:{code:6,kind:0,duration:1.62,turn:.05,name:'Crossbow forward-weight fold',release:[.01,.25],fold:[.18,.68],settle:[.61,.91],body:[.46,1.26,-.13,0],knee:[.34,.27,.09],rebound:.015,local:[{tags:[88],amount:-.42,side:0,window:[.07,.42]},{tags:[-79],amount:.065,side:0,window:[.48,.84]}]},
 temple_oracle:{code:7,kind:0,duration:1.80,turn:.13,name:'Robed quiet kneel and side rest',release:[.08,.36],fold:[.26,.74],settle:[.68,.94],body:[.91,1.00,-.12,0],knee:[.18,.33,.06],rebound:.01,local:[{tags:[87],amount:-.39,side:0,window:[.09,.41]},{tags:[-79],amount:.16,side:0,window:[.51,.91]}]},
 field_medic:{code:8,kind:0,duration:1.44,turn:-.08,name:'Satchel-side seated collapse',release:[.03,.22],fold:[.20,.61],settle:[.54,.87],body:[-1.08,-.43,-.10,0],knee:[.30,.23,-.09],rebound:.021,local:[{tags:[86],amount:-.24,side:0,window:[.04,.32]},{tags:[87],amount:-.33,side:0,window:[.24,.60]},{tags:[-79],amount:.09,side:0,window:[.52,.84]}]},
 trauma_team:{code:9,kind:0,duration:1.56,turn:.08,name:'Packed shoulder lean',release:[.04,.26],fold:[.13,.63],settle:[.61,.90],body:[.81,-.77,-.05,0],knee:[.23,.20,.13],rebound:.034,local:[{tags:[87],amount:-.41,side:0,window:[.02,.25]},{tags:[86],amount:-.18,side:0,window:[.27,.61]},{tags:[-79],amount:.07,side:0,window:[.56,.86]}]},
 trench_rifleman:{code:10,kind:0,duration:1.37,turn:-.15,name:'Forearm-led low shoulder roll',release:[.01,.19],fold:[.17,.58],settle:[.52,.86],body:[-1.19,.47,-.15,0],knee:[.32,.19,-.12],rebound:.038,local:[{tags:[89],amount:-.29,side:0,window:[.02,.29]},{tags:[-79],amount:.055,side:0,window:[.49,.85]}]},
 smg_trooper:{code:11,kind:0,duration:1.12,turn:.13,name:'Compressed fast curl',release:[.01,.16],fold:[.08,.47],settle:[.44,.78],body:[.70,1.11,-.11,0],knee:[.39,.26,.13],rebound:.048,local:[{tags:[89],amount:-.44,side:0,window:[.06,.31]}]},
 hero_a9:{code:12,kind:0,duration:1.90,turn:-.10,name:'Split-coat measured commander rest',release:[.06,.31],fold:[.22,.73],settle:[.67,.95],body:[-1.20,-.57,-.16,0],knee:[.20,.27,-.07],rebound:.012,local:[{tags:[89],amount:-.22,side:0,window:[.17,.52]},{tags:[-79],amount:.18,side:0,window:[.48,.95]}]},
 hero_a12:{code:13,kind:0,duration:1.83,turn:.06,name:'Field-pack rear shoulder descent',release:[.08,.32],fold:[.26,.72],settle:[.65,.94],body:[.64,-1.12,-.18,0],knee:[.26,.20,.09],rebound:.013,local:[{tags:[89],amount:-.20,side:0,window:[.14,.49]},{tags:[-79],amount:.09,side:0,window:[.62,.91]}]},
 scout_rider:{code:14,kind:1,duration:1.61,turn:-.09,name:'Forequarter fold and rider lag',release:[.02,.27],fold:[.20,.64],settle:[.60,.91],body:[-.98,.32,-.18,.72],knee:[.18,.23,-.05],rebound:.027,local:[{tags:[85],amount:-.29,side:0,window:[.24,.59]},{tags:[-77],amount:.09,side:0,window:[.54,.88]}]},
 cataphract:{code:15,kind:1,duration:1.96,turn:.04,name:'Heavy paired flank settle',release:[.06,.36],fold:[.25,.76],settle:[.69,.95],body:[1.24,.18,-.21,.74],knee:[.12,.31,.06],rebound:.012,local:[{tags:[85],amount:-.18,side:0,window:[.35,.72]},{tags:[-79,-77],amount:.13,side:0,window:[.58,.94]}]},
 horse_archer:{code:16,kind:1,duration:1.46,turn:-.14,name:'Light paired diagonal settle',release:[.02,.22],fold:[.14,.60],settle:[.54,.86],body:[-.87,-.47,-.16,.72],knee:[.19,.19,-.06],rebound:.034,local:[{tags:[88],amount:-.30,side:0,window:[.18,.48]},{tags:[97],amount:-.40,side:0,window:[.28,.66]},{tags:[-77],amount:.08,side:0,window:[.52,.85]}]},
 battering_ram:{code:17,kind:3,duration:1.66,turn:0,name:'Covered frame corner settle',release:[.02,.23],fold:[.16,.68],settle:[.60,.89],body:[-.19,.11,.08,.28],knee:[0,0,0],rebound:.07,local:[]},
 trebuchet:{code:18,kind:3,duration:1.96,turn:0,name:'Tall timber broad lean',release:[.05,.30],fold:[.26,.74],settle:[.69,.94],body:[.25,-.13,.10,.26],knee:[0,0,0],rebound:.03,local:[]},
 landship_tank:{code:19,kind:3,duration:1.78,turn:0,name:'Heavy offset track settle',release:[.01,.18],fold:[.12,.66],settle:[.58,.91],body:[-.18,.15,.07,.29],knee:[0,0,0],rebound:.075,local:[]},
 fishing_raft:{code:20,kind:4,duration:1.68,turn:0,name:'Shallow buoyancy tilt',release:[.04,.26],fold:[.17,.65],settle:[.59,.94],body:[.42,-.19,.18,.20],knee:[0,0,0],rebound:.055,local:[]},
 war_trireme:{code:21,kind:4,duration:1.94,turn:0,name:'Long hull lengthwise list',release:[.07,.32],fold:[.25,.76],settle:[.67,.94],body:[-.57,.13,.36,.20],knee:[0,0,0],rebound:.026,local:[]},
 biplane_fighter:{code:22,kind:5,duration:1.50,turn:0,name:'Light visible bank and bounded descent',release:[.02,.22],fold:[.16,.67],settle:[.60,.91],body:[.72,.23,1.50,2.95],knee:[0,0,0],rebound:.023,local:[]},
} as const satisfies Record<string,AdditionalDeathProfile>;

export function additionalDeathProfile(id:string|undefined):AdditionalDeathProfile|undefined {
  return id && Object.prototype.hasOwnProperty.call(ADDITIONAL_DEATH_PROFILES,id)
    ? ADDITIONAL_DEATH_PROFILES[id as keyof typeof ADDITIONAL_DEATH_PROFILES]:undefined;
}
