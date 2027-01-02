/** Sixth independent original cosmetic source-only Foley group. */
export const SOURCE_POLISH6_ART:Readonly<Record<string,readonly [name:string,releaseTrimDb:number,contactTrimDb:number]>>={
 de_aa_squad:["Bright fictional edge and soft airy glass",-0.9,-1.1],
 railgun_tank:["Dark compact synthetic hum and plate texture",-1.0,-1.3],
 pulse_vanguard:["Quick luminous crystalline texture and delicate ripple",-3.0,-1.0],
 supersonic_jet:["Crisp air ribbon and subdued synthetic whine",-0.9,-1.2],
 plasma_artillery:["Deep fictional harmonic bloom and dry air feathering",-1.1,-1.5],
 plasma_sea_fortress:["Broad sea-like dark harmonic ripple",-1.1,-1.6],
 matchlock_gunner:["Coarse cloth and warm timber cavity",-0.6,-0.9],
 hero_a15:["Composed synthetic lattice shimmer and restrained resonance",-1.0,-1.2],
 hero_a4:["Broad muted bronze-like plate and woven strap",0,-0.9],
 merc_rogue_exo:["Compact broken synthetic texture and dark fabric hush",-0.8,-1.2],
};
export function sourcePolish6Enabled(r:{id:string;stage:string;sourceId?:string;sourceVersion?:"v2"|"polish1"|"polish2"|"polish3"|"polish4"|"polish5"|"polish6"|"polish7"}):boolean {return !!SOURCE_POLISH6_ART[r.id]&&r.sourceVersion!=="v2"&&(r.stage==="release"||(r.stage==="contact"&&(r.sourceVersion==="polish6"||r.sourceId===r.id)));}
