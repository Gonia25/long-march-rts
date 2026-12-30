/** Canonical `/data/*.json` filenames loaded by {@link DataRegistry}. */
export const DATA_FILE_NAMES = [
  "ages.json",
  "resources.json",
  "armor_damage_matrix.json",
  "buildings.json",
  "units.json",
  "mercenaries.json",
  "technologies.json",
  "controls.json",
  "civ_bonus_pool.json",
  "civilizations.json",
  "maps.json",
  "modes.json",
  "campaign.json",
] as const;

export type DataFileName = (typeof DATA_FILE_NAMES)[number];

/** Parsed JSON bundle keyed by the short registry name (filename without `.json`). */
export interface DataBundleInput {
  ages: unknown;
  resources: unknown;
  armor_damage_matrix: unknown;
  buildings: unknown;
  units: unknown;
  mercenaries: unknown;
  technologies: unknown;
  controls: unknown;
  civ_bonus_pool: unknown;
  civilizations: unknown;
  maps: unknown;
  modes: unknown;
  campaign: unknown;
}

export const DATA_BUNDLE_KEYS = [
  "ages",
  "resources",
  "armor_damage_matrix",
  "buildings",
  "units",
  "mercenaries",
  "technologies",
  "controls",
  "civ_bonus_pool",
  "civilizations",
  "maps",
  "modes",
  "campaign",
] as const;

export type DataBundleKey = (typeof DATA_BUNDLE_KEYS)[number];

export function fileNameToBundleKey(fileName: DataFileName): DataBundleKey {
  return fileName.slice(0, -".json".length) as DataBundleKey;
}
