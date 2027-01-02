import type {DeathWindow} from '../../deathAdditionalProfiles';
/** Remaining five catalogued Primal roles have a different render path than
 * era instancing: skinned VAT or rigid cart VAT. These data directions use
 * only existing death clip tracks. A native-confirmed, currently visible
 * receipt remains the shared death layer's gate. No new object or event. */
export interface BakedDeathBone {
 readonly bone:string;
 readonly window:DeathWindow;
 readonly euler:readonly [x:number,y:number,z:number];
 /** Optional small one-shot return; uses same Euler proportion. */
 readonly rebound?:number;
}
export interface BakedDeathProfile {
 readonly asset:string;
 readonly duration:number;
 readonly turn:number;
 readonly name:string;
 readonly bones:readonly BakedDeathBone[];
}
export const ADDITIONAL_BAKED_DEATH_PROFILES={
 civilian:{asset:'hearth_civilian',duration:1.38,turn:.09,name:'Work cadence ends, uneven seated-side rest',bones:[
  {bone:'Head',window:[.02,.25],euler:[.18,.06,.08]},
  {bone:'UpperArmR',window:[.04,.29],euler:[.19,-.08,-.14]},
  {bone:'ForearmR',window:[.05,.34],euler:[.14,.04,-.05]},
  {bone:'UpperArmL',window:[.24,.57],euler:[.11,.03,.19]},
  {bone:'ThighR',window:[.13,.37],euler:[.30,0,-.08]},
  {bone:'ShinR',window:[.15,.42],euler:[-.35,0,0]},
  {bone:'ThighL',window:[.30,.63],euler:[.12,0,.07]},
  {bone:'Hips',window:[.24,.72],euler:[-.08,.09,.26]},
  {bone:'Chest',window:[.37,.78],euler:[.15,.03,.11]},
  {bone:'Creel',window:[.59,.90],euler:[.06,0,.09],rebound:.12},
 ]},
 civilian_f:{asset:'hearth_civilian_f',duration:1.42,turn:-.10,name:'Lower side-seat with delayed creel and cloth',bones:[
  {bone:'Head',window:[.04,.27],euler:[.15,-.06,-.07]},
  {bone:'UpperArmL',window:[.06,.30],euler:[.20,.04,.16]},
  {bone:'ForearmL',window:[.07,.35],euler:[.12,-.05,.09]},
  {bone:'UpperArmR',window:[.27,.59],euler:[.08,-.07,-.12]},
  {bone:'ThighL',window:[.12,.39],euler:[.29,0,.09]},
  {bone:'ShinL',window:[.14,.42],euler:[-.36,0,0]},
  {bone:'ThighR',window:[.28,.65],euler:[.14,0,-.06]},
  {bone:'Hips',window:[.25,.72],euler:[-.06,-.11,-.24]},
  {bone:'Chest',window:[.39,.79],euler:[.12,-.03,-.12]},
  {bone:'Creel',window:[.57,.92],euler:[.07,0,-.09],rebound:.10},
 ]},
 rock_slinger:{asset:'hearth_slinger',duration:1.27,turn:-.17,name:'Slack hand and short light quarter-roll',bones:[
  {bone:'UpperArmR',window:[.01,.22],euler:[.25,-.11,-.17]},
  {bone:'ForearmR',window:[.02,.27],euler:[.19,.04,.07]},
  {bone:'Head',window:[.08,.32],euler:[.20,-.10,.08]},
  {bone:'Spine',window:[.18,.49],euler:[.10,-.13,-.09]},
  {bone:'ThighL',window:[.10,.33],euler:[.28,0,.08]},
  {bone:'ShinL',window:[.12,.38],euler:[-.33,0,0]},
  {bone:'ThighR',window:[.26,.55],euler:[.14,0,-.07]},
  {bone:'UpperArmL',window:[.24,.62],euler:[.12,.05,.22]},
  {bone:'Hips',window:[.20,.65],euler:[-.10,-.19,-.27]},
  {bone:'ForearmL',window:[.48,.86],euler:[.06,.04,.10],rebound:.13},
 ]},
 hearth_shaman:{asset:'hearth_shaman',duration:1.78,turn:.08,name:'Quiet staff-bearing kneel and robe stillness',bones:[
  {bone:'Head',window:[.05,.34],euler:[.14,.04,.07]},
  {bone:'UpperArmR',window:[.07,.39],euler:[.23,-.04,-.12]},
  {bone:'ForearmR',window:[.10,.43],euler:[.15,.03,.05]},
  {bone:'ThighL',window:[.18,.47],euler:[.31,0,.08]},
  {bone:'ShinL',window:[.21,.51],euler:[-.37,0,0]},
  {bone:'ThighR',window:[.33,.68],euler:[.19,0,-.07]},
  {bone:'Spine',window:[.29,.68],euler:[.16,.09,.07]},
  {bone:'Hips',window:[.38,.80],euler:[.10,.11,.21]},
  {bone:'UpperArmL',window:[.43,.78],euler:[.09,.04,.16]},
  {bone:'ForearmL',window:[.58,.92],euler:[.07,0,.065],rebound:.06},
 ]},
 hero_a1:{asset:'hearth_scorpion',duration:1.91,turn:-.07,name:'Scorpion game hero broad royal knee and shoulder counter-rotation',bones:[
  {bone:'Head',window:[.07,.32],euler:[.12,-.04,-.08]},
  {bone:'UpperArmR',window:[.03,.29],euler:[.21,.06,-.17]},
  {bone:'ForearmR',window:[.07,.35],euler:[.13,.02,.08]},
  {bone:'ThighR',window:[.16,.44],euler:[.34,0,-.11]},
  {bone:'ShinR',window:[.18,.47],euler:[-.40,0,0]},
  {bone:'ThighL',window:[.32,.66],euler:[.18,0,.09]},
  {bone:'Chest',window:[.22,.59],euler:[.16,.13,-.09]},
  {bone:'Hips',window:[.35,.76],euler:[-.11,-.16,-.28]},
  {bone:'UpperArmL',window:[.40,.78],euler:[.11,-.04,.20]},
  {bone:'ForearmL',window:[.57,.93],euler:[.08,0,-.07],rebound:.07},
 ]},
} as const satisfies Record<string,BakedDeathProfile>;

/** Cart is a rigid VAT, not a skeletal avatar. Add offsets only to the
 * existing decorative shell/axle positions in its death clip, never to a
 * simulation slot. Preserve the base end silhouette; bounded one-time
 * easing returns to zero at the end. No extra launched or colliding part. */
export interface CartDeathChannel {
 readonly track:string;
 readonly window:DeathWindow;
 readonly offset:number;
}
export const ADDITIONAL_RAM_DEATH_PROFILE={id:'spiked_ram_cart',duration:1.62,turn:0,name:'Shelter-side splayed wheel settle with staggered roof lag',channels:[
 {track:'Shelter.position[y]',window:[.13,.71],offset:-.045},
 {track:'Shelter.position[x]',window:[.24,.81],offset:.075},
 {track:'Shelter.rotation[z]',window:[.21,.73],offset:-.095},
 {track:'Chassis.position[y]',window:[.05,.65],offset:-.038},
 {track:'Wheel0.position[x]',window:[.16,.67],offset:-.035},
 {track:'Wheel1.position[x]',window:[.26,.78],offset:.026},
 {track:'Wheel2.position[x]',window:[.35,.85],offset:-.028},
 {track:'Wheel3.position[x]',window:[.21,.75],offset:.031},
] as const satisfies readonly CartDeathChannel[]} as const;

export function additionalBakedDeathProfile(id:string|undefined):BakedDeathProfile|undefined {
 return id&&Object.prototype.hasOwnProperty.call(ADDITIONAL_BAKED_DEATH_PROFILES,id)
  ?ADDITIONAL_BAKED_DEATH_PROFILES[id as keyof typeof ADDITIONAL_BAKED_DEATH_PROFILES]:undefined;
}
