/** Individual non-emissive costume/trim edge-reflection settle, only on the
 * actual ornament, cape/apron or pennon tags already present in native visuals.
 * Not a light or a change to the original material hue; no living actor change. */
export type MachineDeathSurfaceRecipe=Readonly<{tags:readonly number[];window:readonly[number,number];floor:number;pulse:number;settle:number;stagger:number}>;
export const MACHINE_DEATH_SURFACE_RECIPES={
  "merc_bionanite_saboteur":{"tags":[-78,-79],"window":[0.05,0.29],"floor":0.38,"pulse":0.035,"settle":0.78,"stagger":-0.13},
  "hero_a13":{"tags":[-78,-79],"window":[0.08,0.38],"floor":0.5,"pulse":0.035,"settle":0.89,"stagger":0.12},
  "exo_breacher":{"tags":[-79],"window":[0.05,0.35],"floor":0.42,"pulse":0.045,"settle":0.84,"stagger":-0.09},
  "exo_trooper":{"tags":[-78,-79],"window":[0.03,0.31],"floor":0.34,"pulse":0.045,"settle":0.75,"stagger":0.14},
  "psi_splicer":{"tags":[-78,-79],"window":[0.08,0.41],"floor":0.54,"pulse":0.02,"settle":0.91,"stagger":-0.12},
  "merc_phantom_saboteur":{"tags":[-78,-79],"window":[0.02,0.22],"floor":0.43,"pulse":0.025,"settle":0.66,"stagger":0.08},
  "merc_rogue_exo":{"tags":[-78,-79],"window":[0.04,0.34],"floor":0.38,"pulse":0.05,"settle":0.8,"stagger":-0.155},
  "hero_a14":{"tags":[-78,-79],"window":[0.07,0.37],"floor":0.47,"pulse":0.038,"settle":0.88,"stagger":-0.1},
  "pulse_vanguard":{"tags":[-78,-79],"window":[0.04,0.32],"floor":0.32,"pulse":0.055,"settle":0.79,"stagger":0.16},
  "synth_construct":{"tags":[-78,-79],"window":[0.05,0.37],"floor":0.28,"pulse":0.06,"settle":0.85,"stagger":-0.16},
  "hero_a15":{"tags":[-78,-79],"window":[0.09,0.43],"floor":0.48,"pulse":0.036,"settle":0.92,"stagger":0.13},
  "singularity_harbinger":{"tags":[-78,-79],"window":[0.11,0.45],"floor":0.36,"pulse":0.06,"settle":0.94,"stagger":-0.18},
  "singularity_harmonizer":{"tags":[-78,-79],"window":[0.08,0.4],"floor":0.5,"pulse":0.04,"settle":0.91,"stagger":0.09},
  "singularity_vanguard":{"tags":[-78,-79],"window":[0.05,0.39],"floor":0.3,"pulse":0.07,"settle":0.87,"stagger":0.17},
  "hero_a16":{"tags":[-78,-79],"window":[0.08,0.39],"floor":0.46,"pulse":0.04,"settle":0.91,"stagger":-0.07},
  "merc_singularity_saboteur":{"tags":[-78,-79],"window":[0.02,0.24],"floor":0.42,"pulse":0.026,"settle":0.7,"stagger":-0.11},
  "merc_void_corsair":{"tags":[-76,-79],"window":[0.03,0.27],"floor":0.39,"pulse":0.06,"settle":0.76,"stagger":0.14},
  "merc_void_saboteur":{"tags":[-78,-79],"window":[0.02,0.23],"floor":0.35,"pulse":0.03,"settle":0.69,"stagger":0.08},
  "bio_restorer":{"tags":[-78,-79],"window":[0.06,0.36],"floor":0.48,"pulse":0.038,"settle":0.86,"stagger":-0.13},
  "hero_a17":{"tags":[-78,-79],"window":[0.08,0.41],"floor":0.43,"pulse":0.05,"settle":0.92,"stagger":0.17},
  "singularity_avatar":{"tags":[-78,-79],"window":[0.02,0.23],"floor":0.29,"pulse":0.075,"settle":0.73,"stagger":-0.19},
  "hero_a18":{"tags":[-78,-79],"window":[0.09,0.43],"floor":0.45,"pulse":0.052,"settle":0.94,"stagger":0.18},
} as const satisfies Record<string,MachineDeathSurfaceRecipe>;
export function machineDeathSurfaceRecipe(id:string|undefined):MachineDeathSurfaceRecipe|undefined {return id&&Object.prototype.hasOwnProperty.call(MACHINE_DEATH_SURFACE_RECIPES,id)?MACHINE_DEATH_SURFACE_RECIPES[id as keyof typeof MACHINE_DEATH_SURFACE_RECIPES]:undefined;}
