/** Seventh independent original cosmetic source-only Foley group. */
export const SOURCE_POLISH7_ART:Readonly<Record<string,readonly [name:string,releaseTrimDb:number,contactTrimDb:number]>>={
 dragoon:["Warm leather folds and restrained mounted equipment resonance",-0.5,-0.9],
 aa_gun_squad:["Bright airy fictional metal edge and dry grain",-0.8,-1.1],
 gatling_team:["Dull timber-like equipment color and coarse fabric texture",-0.8,-1.1],
 merc_phantom_saboteur:["Fine ghostly ripple and retiring silky texture",-0.7,-1.0],
 plasma_suppressor:["Bright synthetic crystal coloration and low mechanical hum",-0.9,-1.3],
 hero_a17:["Deep fictional harmonic crown and heavy warm resonance",-1.0,-1.4],
 hover_dreadnought:["Wide smooth hovering cushion and submerged-like ripple texture",-1.2,-1.5],
 void_interceptor:["Fine dark crystalline filament and brief airy hush",-0.9,-1.2],
 alloy_phalanx:["Muted alloy shield-like resonance and fine wooden grain",-0.6,-0.9],
 merc_sellsword_pike:["Dry wooden sweep and soft hide-like brush",-0.5,-0.8],
};
export function sourcePolish7Enabled(r:{id:string;stage:string;sourceId?:string;sourceVersion?:"v2"|"polish1"|"polish2"|"polish3"|"polish4"|"polish5"|"polish6"|"polish7"}):boolean {return !!SOURCE_POLISH7_ART[r.id]&&r.sourceVersion!=="v2"&&(r.stage==="release"||(r.stage==="contact"&&(r.sourceVersion==="polish7"||r.sourceId===r.id)));}
