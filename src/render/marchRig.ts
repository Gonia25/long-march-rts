import { hasEraUnit, lookFor } from "./eraUnits/wardrobe";
import { walkerProfile, WALKER_STEP } from "./eraUnits/walkerProfiles";

export function marchPhase(slot:number):number {
  return (Math.imul(slot+17,0x9e3779b1)>>>16)/65536;
}

export const MARCH_KIND = { foot:0, horse:1, walker:2, rolling:3, vessel:4, air:5, hover:6 } as const;

export interface MarchRig {
  kind: number;
  /** Tiles per footfall pair, road wheel revolution or rowing cycle. */
  cycle: number;
  /** Maximum visual change of heading per simulation step, in radians. */
  turn: number;
  /** Chassis variant, local to this rig kind. */
  variant?: number;
  recovery?: number;
  avatarRhythm?:true;
}

const TAU = 2 * Math.PI;
export const FOOT_RIG:MarchRig = { kind:MARCH_KIND.foot, cycle:1.55, turn:1.58 };

/** Classify the rendered chassis, independently of armour and attack stats.
 * Only done once per catalogue. A heavy-armoured commander still has feet. */
export function marchRig(id:string):MarchRig {
  if (!hasEraUnit(id)) return FOOT_RIG;
  if (id === "merc_void_corsair" || id === "nano_medic") return {kind:MARCH_KIND.hover, cycle:1, turn:1, variant:1};
  const {model,period}=lookFor(id);
  switch (model) {
    case "horse": return {kind:MARCH_KIND.horse, cycle:2.02, turn:1.03};
    case "walker": {
      const {variant,step,recovery}=walkerProfile(id);
      return {kind:MARCH_KIND.walker, cycle:4*step*WALKER_STEP/64, variant, turn:variant===6?.94:.78,recovery};
    }
    case "cart": case "carriage": case "engine": case "truck": case "armor": {
      // Match the authored hub radii in engines.ts and chassis.ts.
      const radius = id === "copper_war_cart" ? .326 : id === "gatling_team" ? .297 :
        id === "field_cannon" || id === "heavy_howitzer" ? .388 :
        id === "recon_jeep" ? .196 : model === "engine" ? .194 : .245;
      const variant=model==="engine"?1:model==="armor"?2:model==="carriage"?3:model==="truck"?4:0;
      return {kind:MARCH_KIND.rolling, cycle:TAU*radius, turn:model==="truck"?.98:.74,
        variant, recovery:model==="engine"?24:model==="carriage"?14:model==="armor"?12:10};
    }
    case "raft": case "sail": case "steamer": case "warship": case "carrier": case "sub": {
      const large=model==="carrier" || id==="plasma_sea_fortress";
      return {kind:MARCH_KIND.vessel, cycle:id === "steam_trawler" || id === "steam_transport" ? TAU*.36 : 3.64,
        turn:large?.48:model==="raft"?.85:.61, recovery:large?16:13,
        variant:model==="sub"?3:large?2:model==="raft"||model==="sail"?0:1};
    }
    case "jet": case "prop": case "rotor": case "drone": case "balloon":
      return {kind:MARCH_KIND.air,cycle:1,turn:model==="drone"?1.09:model==="balloon"?.48:.83,
        variant:model==="prop"?1:model==="rotor"?2:model==="drone"?3:model==="balloon"?4:0};
    case "hover": return id==="hover_dreadnought" || id==="hover_carrier" ?
      {kind:MARCH_KIND.hover,cycle:1,turn:.61,variant:2,recovery:15} :
      {kind:MARCH_KIND.hover,cycle:1,turn:.85};
    case "avatar": return {kind:MARCH_KIND.hover,cycle:1, turn:.82, variant:1,avatarRhythm:true};
    case "leader": return {...FOOT_RIG,cycle:1.647, recovery:12};
    case "axe": case "spear": return {...FOOT_RIG,recovery:15};
    case "bow": return {...FOOT_RIG,recovery:11};
    default: return model==="heavy" || model==="launcher" || model==="shield" || period>=13 ?
      {...FOOT_RIG,variant:1,turn:1.17,recovery:11} : FOOT_RIG;
  }
}
