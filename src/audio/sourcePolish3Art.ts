/** Third independent original sound pack. These are cosmetic material tones only. */
export const SOURCE_POLISH3_ART:Readonly<Record<string,readonly [name:string,releaseTrimDb:number,contactTrimDb:number]>>={
 autocannon_squad:["Dry rolling grain and metallic brush",-.8,-1.0],
 hero_a8:["Weighted leather and muted personal resonance",-.5,-.9],
 heavy_quadrireme:["Wooden deck fiber and deep surf",-.8,-1.3],
 nuclear_sub:["Rounded submerged hollow and soft watery ripple",-1.0,-3.1],
 mobile_sam:["Theatrical air and restrained crystalline texture",-.9,-1.4],
 missile_destroyer:["Deep marine hum and hull punctuation",-.8,-1.2],
 field_cannon:["Antique carriage grain and dark acoustic tail",-.9,.3],
 cataphract:["Leather plate pressure and tack tail",-.5,-.9],
 rail_lance_inf:["Thin bright grain-breath crystalline texture",-.9,-1.4],
 stellar_siege_titan:["Dark bowed harmonic bloom and luminous feathering",-1.3,-1.8],
};
export function sourcePolish3Enabled(r:{id:string;stage:string;sourceId?:string;sourceVersion?:"v2"|"polish1"|"polish2"|"polish3"|"polish4"|"polish5"|"polish6"|"polish7"}):boolean {
 return !!SOURCE_POLISH3_ART[r.id]&&r.sourceVersion!=="v2"&&(r.stage==="release"||(r.stage==="contact"&&(r.sourceVersion==="polish3"||r.sourceId===r.id)));
}
