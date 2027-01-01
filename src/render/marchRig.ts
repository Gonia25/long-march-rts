import { hasEraUnit, lookFor } from "./eraUnits/wardrobe";

export function marchPhase(slot:number):number {
  return (Math.imul(slot+17,0x9e3779b1)>>>16)/65536;
}

export const MARCH_KIND = { foot:0, horse:1, walker:2, rolling:3, vessel:4, air:5, hover:6 } as const;

export interface MarchRig {
  kind: number;
  /** Tiles per footfall pair, road wheel revolution or rowing cycle. */
  cycle: number;
}

const TAU = 2 * Math.PI;
export const FOOT_RIG:MarchRig = { kind:MARCH_KIND.foot, cycle:1.55 };

/** Classify the rendered chassis, independently of armour and attack stats.
 * Only done once per catalogue. A heavy-armoured commander still has feet. */
export function marchRig(id:string):MarchRig {
  if (!hasEraUnit(id)) return FOOT_RIG;
  if (id === "merc_void_corsair" || id === "nano_medic") return {kind:MARCH_KIND.hover, cycle:1};
  switch (lookFor(id).model) {
    case "horse": return {kind:MARCH_KIND.horse, cycle:2.02};
    case "walker": return {kind:MARCH_KIND.walker, cycle:1.68};
    case "cart": case "carriage": case "engine": case "truck": case "armor": {
      // Match the authored hub radii in engines.ts and chassis.ts.
      const radius = id === "copper_war_cart" ? .326 : id === "gatling_team" ? .297 :
        id === "field_cannon" || id === "heavy_howitzer" ? .388 :
        id === "recon_jeep" ? .196 : lookFor(id).model === "engine" ? .194 : .245;
      return {kind:MARCH_KIND.rolling, cycle:TAU*radius};
    }
    case "raft": case "sail": case "steamer": case "warship": case "carrier": case "sub":
      return {kind:MARCH_KIND.vessel, cycle:id === "steam_trawler" || id === "steam_transport" ? TAU*.36 : 3.64};
    case "jet": case "prop": case "rotor": case "drone": case "balloon":
      return {kind:MARCH_KIND.air,cycle:1};
    case "hover": case "avatar": return {kind:MARCH_KIND.hover,cycle:1};
    default: return FOOT_RIG;
  }
}
