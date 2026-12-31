/** Append-only order codes. These travel in recorded commands and old
 * recordings keep their original tags. A seer can only use its own pair. */
export const ACTIONS = [
  "launch", "tremor", "blight", "ashfall", "gale",
  "ion", "seismic", "flare", "gravity",
] as const;
export type SpecialAction = (typeof ACTIONS)[number];
export type Calamity = Exclude<SpecialAction, "launch">;
export type CalamityDef = {
  id: Calamity;
  radius: number;
  damage: number;
  seconds: number;
};
export const ACTION_NAMES: Record<SpecialAction,string> = {
  launch: "Launch", tremor: "Tremor", blight: "Blight", ashfall: "Ashfall",
  gale: "Gale", ion: "Ion Storm", seismic: "Seismic Surge", flare: "Solar Flare", gravity: "Gravity Well",
};
export const ACTION_DETAILS: Record<SpecialAction,string> = {
  launch: "Target an area for a strategic strike",
  tremor: "Damage structures", blight: "Afflict nearby biological units",
  ashfall: "Scorch troops and structures", gale: "Damage and slow troops",
  ion: "Disrupt radar and shielding", seismic: "Shake structures and ground forces",
  flare: "Burn enemy forces over time", gravity: "Pin ground forces in place",
};

export function decodeAction(code:number):SpecialAction {
  const action = ACTIONS[code];
  if (!action) throw new Error("Unknown special action");
  return action;
}
