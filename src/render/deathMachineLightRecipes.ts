/** Existing luminous ornament color transition only on already confirmed visible losses.
 * Codes are matched by the paired machine death profile; no new lights/geometry
 * or changes to living artwork, world state or simulation. A missing entry is
 * deliberately left untouched rather than inventing a light on human cloth. */
export type MachineDeathLightRecipe=Readonly<{tags:readonly number[];window:readonly[number,number];floor:number;pulse:number;settle:number;stagger:number}>;
export const MACHINE_DEATH_LIGHT_RECIPES={
  "weather_controller":{"tags":[-118],"window":[0.06,0.37],"floor":0.12,"pulse":0.025,"settle":0.79,"stagger":-0.08},
  "sensor_drone":{"tags":[-119,-115],"window":[0.02,0.23],"floor":0.055,"pulse":0.1,"settle":0.65,"stagger":0.14},
  "nano_medic":{"tags":[-118,-124],"window":[0.07,0.42],"floor":0.15,"pulse":0.035,"settle":0.83,"stagger":-0.11},
  "aa_mech":{"tags":[-101,-118],"window":[0.06,0.34],"floor":0.12,"pulse":0.1,"settle":0.82,"stagger":0.16},
  "combat_walker":{"tags":[-102,-118],"window":[0.04,0.41],"floor":0.085,"pulse":0.14,"settle":0.86,"stagger":-0.18},
  "siege_walker":{"tags":[-103,-118],"window":[0.09,0.44],"floor":0.11,"pulse":0.07,"settle":0.87,"stagger":0.1},
  "laser_aa_walker":{"tags":[-104],"window":[0.02,0.27],"floor":0.065,"pulse":0.16,"settle":0.71,"stagger":-0.06},
  "auto_harvester_ship":{"tags":[-124,-118],"window":[0.08,0.46],"floor":0.17,"pulse":0.03,"settle":0.87,"stagger":0.12},
  "hover_carrier":{"tags":[-118],"window":[0.09,0.4],"floor":0.13,"pulse":0.055,"settle":0.82,"stagger":-0.1},
  "fast_hover_skimmer":{"tags":[-118],"window":[0.02,0.22],"floor":0.065,"pulse":0.085,"settle":0.64,"stagger":0.07},
  "railgun_cruiser":{"tags":[-115,-118],"window":[0.08,0.44],"floor":0.075,"pulse":0.18,"settle":0.89,"stagger":-0.13},
  "railgun_tank":{"tags":[-118],"window":[0.05,0.3],"floor":0.1,"pulse":0.1,"settle":0.82,"stagger":0.08},
  "swarm_titan":{"tags":[-105,-118],"window":[0.12,0.48],"floor":0.08,"pulse":0.16,"settle":0.9,"stagger":0.17},
  "plasma_suppressor":{"tags":[-106,-115],"window":[0.04,0.39],"floor":0.06,"pulse":0.13,"settle":0.84,"stagger":-0.16},
  "drone_sub":{"tags":[-118],"window":[0.06,0.25],"floor":0.055,"pulse":0.025,"settle":0.68,"stagger":0.05},
  "plasma_artillery":{"tags":[-118],"window":[0.09,0.45],"floor":0.09,"pulse":0.12,"settle":0.91,"stagger":-0.14},
  "recon_satellite":{"tags":[-119,-118],"window":[0.05,0.29],"floor":0.03,"pulse":0.15,"settle":0.78,"stagger":0.18},
  "drone_carrier":{"tags":[-124,-118],"window":[0.12,0.46],"floor":0.08,"pulse":0.08,"settle":0.91,"stagger":-0.19},
  "orbital_gunship":{"tags":[-118],"window":[0.04,0.35],"floor":0.075,"pulse":0.1,"settle":0.8,"stagger":0.15},
  "grav_skimmer":{"tags":[-118],"window":[0.03,0.29],"floor":0.055,"pulse":0.08,"settle":0.76,"stagger":-0.07},
  "orbital_bomber":{"tags":[-118],"window":[0.1,0.45],"floor":0.085,"pulse":0.14,"settle":0.9,"stagger":0.16},
  "orbital_corvette":{"tags":[-115,-118],"window":[0.06,0.38],"floor":0.07,"pulse":0.13,"settle":0.85,"stagger":-0.12},
  "stellar_siege_titan":{"tags":[-107,-118],"window":[0.1,0.49],"floor":0.04,"pulse":0.18,"settle":0.93,"stagger":0.21},
  "orbital_pd_skimmer":{"tags":[-118],"window":[0.04,0.32],"floor":0.065,"pulse":0.115,"settle":0.77,"stagger":-0.09},
  "plasma_sea_fortress":{"tags":[-115,-118],"window":[0.12,0.49],"floor":0.08,"pulse":0.18,"settle":0.94,"stagger":0.13},
  "relativistic_cannon":{"tags":[-115,-118],"window":[0.08,0.42],"floor":0.05,"pulse":0.17,"settle":0.91,"stagger":-0.17},
  "hover_dreadnought":{"tags":[-118],"window":[0.11,0.46],"floor":0.06,"pulse":0.145,"settle":0.92,"stagger":0.19},
  "void_interceptor":{"tags":[-118],"window":[0.015,0.19],"floor":0.04,"pulse":0.09,"settle":0.63,"stagger":-0.05},
  "singularity_colossus":{"tags":[-108,-118],"window":[0.08,0.38],"floor":0.025,"pulse":0.18,"settle":0.89,"stagger":0.23},
} as const satisfies Record<string,MachineDeathLightRecipe>;
export function machineDeathLightRecipe(id:string|undefined):MachineDeathLightRecipe|undefined {return id&&Object.prototype.hasOwnProperty.call(MACHINE_DEATH_LIGHT_RECIPES,id)?MACHINE_DEATH_LIGHT_RECIPES[id as keyof typeof MACHINE_DEATH_LIGHT_RECIPES]:undefined;}
