/** Fourth independent original cosmetic source-only Foley group. */
export const SOURCE_POLISH4_ART:Readonly<Record<string,readonly [name:string,releaseTrimDb:number,contactTrimDb:number]>>={
 armored_car:["Compact dry shell and short chassis brush",-0.6,-0.9],
 dreadnought_bb:["Deep aquatic hull wash and distant plate echo",-1.0,-1.2],
 frigate:["Weathered timber and fine sea-air feathering",-0.8,-0.9],
 merc_privateer_sapper:["Coarse satchel leather and dry granular tail",-0.7,-0.9],
 landship_tank:["Dark ribbed chassis and muted rattle",-0.8,-1.4],
 heavy_howitzer:["Wide dusty theatrical low resonance",-0.8,-1.1],
 hero_a2:["Ceremonial ornament, fine cloth and timber",-1.1,-0.8],
 war_galleon:["Broad sea cloth and timber cavity",-0.8,-1.6],
 hero_a7:["Muted personal resonance and soft leather",-0.5,-0.8],
 railgun_cruiser:["Fictional light shimmer above dark marine hum",-1.2,-1.4],
};
export function sourcePolish4Enabled(r:{id:string;stage:string;sourceId?:string;sourceVersion?:"v2"|"polish1"|"polish2"|"polish3"|"polish4"|"polish5"|"polish6"|"polish7"}):boolean {return !!SOURCE_POLISH4_ART[r.id]&&r.sourceVersion!=="v2"&&(r.stage==="release"||(r.stage==="contact"&&(r.sourceVersion==="polish4"||r.sourceId===r.id)));}
