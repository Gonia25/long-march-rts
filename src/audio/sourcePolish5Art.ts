/** Fifth independent original cosmetic source-only Foley group. */
export const SOURCE_POLISH5_ART:Readonly<Record<string,readonly [name:string,releaseTrimDb:number,contactTrimDb:number]>>={
 merc_shock_flamer:["Dark airy theatrical cloth and gentle steam color",-0.8,-1.1],
 orbital_corvette:["Silky aquatic ripple and smooth synthetic resonance",-1.0,-1.2],
 orbital_gunship:["Fine glasslike crystalline shimmer and airy extinction",-1.1,-1.4],
 assault_grenadier:["Padded field coat and restrained coarse leather",-0.6,-0.9],
 copper_war_cart:["Warm bronze-like resonance and timber grain",-0.7,-1.0],
 relativistic_cannon:["Deep fictional harmonic void and smooth luminous ripple",-1.1,-1.5],
 at_rifleman:["Dark theatrical cavity and dry muted fabric",-0.8,-1.0],
 heavy_mg:["Rough dry metallic brush and grain texture",-0.8,-1.2],
 hero_a5:["Measured worn leather and warm tack ornament",-0.5,-0.9],
 hero_a6:["Bright crest-like plate resonance and soft air",-0.6,-1.0],
};
export function sourcePolish5Enabled(r:{id:string;stage:string;sourceId?:string;sourceVersion?:"v2"|"polish1"|"polish2"|"polish3"|"polish4"|"polish5"|"polish6"|"polish7"}):boolean {return !!SOURCE_POLISH5_ART[r.id]&&r.sourceVersion!=="v2"&&(r.stage==="release"||(r.stage==="contact"&&(r.sourceVersion==="polish5"||r.sourceId===r.id)));}
