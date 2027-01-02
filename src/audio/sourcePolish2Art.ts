/** Second independent original sound pack. These are cosmetic material tones only. */
export const SOURCE_POLISH2_ART:Readonly<Record<string,readonly [name:string,releaseTrimDb:number,contactTrimDb:number]>>={
 bastion_knight:["Compressed leather and bright plate edge",-1.0,-1.2],
 laser_aa_walker:["Glassy rising shimmer and soft joint hum",-1.2,-1.7],
 fleet_carrier:["Broad aquatic cavity and deck resonance",-1.4,-2.4],
 medium_ap_tank:["Damped compact metallic chamber",-1.3,-1.7],
 gunboat_destroyer:["Compact lapping metal hull",-1.0,-1.6],
 trebuchet:["Heavy timber tension and granular stone tail",-1.1,0],
 singularity_vanguard:["Crystalline oblique pulse and dark airy tail",-1.0,-2.0],
 shortbowman:["Delicate pluck and dry wood-fiber tail",-.4,-.8],
 rock_slinger:["Rounded grain flutter and soft cord texture",-.4,-.8],
 line_musketeer:["Dark theatrical air and cloth decay",-.8,-1.3],
};
export function sourcePolish2Enabled(r:{id:string;stage:string;sourceId?:string;sourceVersion?:"v2"|"polish1"|"polish2"|"polish3"|"polish4"|"polish5"|"polish6"|"polish7"}):boolean {
 return !!SOURCE_POLISH2_ART[r.id]&&r.sourceVersion!=="v2"&&(r.stage==="release"||(r.stage==="contact"&&(r.sourceVersion==="polish2"||r.sourceId===r.id)));
}
