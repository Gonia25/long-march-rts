/** Original sound-art refinements only. dB trims compensate naturally denser
 * textures. No mechanics, event cadence, damage or actor identity changes. */
export const SOURCE_POLISH_ART:Readonly<Record<string,readonly [name:string,releaseTrimDb:number,contactTrimDb:number]>>={
  siege_breacher_wagon:["Timber cavity",0,0],
  biplane_bomber:["Canvas air ribbon",-1.9,-5.0],
  hero_a11:["Distinctive field-kit cloth",0,0],
  ironclad:["Steam-hull breath",-3.3,-5.3],
  main_battle_tank:["Damped chassis resonance",-1.3,-2.9],
  heavy_he_tank:["Deep hollow body",-1.5,-3.2],
  spiked_ram_cart:["Splintering grain",0,0],
  mobile_flak:["Dry metal shimmer",0,-.5],
  combat_walker:["Electric joint hum",0,-.3],
  singularity_colossus:["Radiant harmonic bloom",0,-3.3],
};
export function sourcePolishEnabled(r:{id:string;stage:string;sourceId?:string;sourceVersion?:"v2"|"polish1"|"polish2"|"polish3"|"polish4"|"polish5"|"polish6"|"polish7"}):boolean {
  return !!SOURCE_POLISH_ART[r.id]&&r.sourceVersion!=="v2"&&(r.stage==="release"||(r.stage==="contact"&&(r.sourceVersion==="polish1"||r.sourceId===r.id)));
}
