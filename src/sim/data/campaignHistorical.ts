/**
 * Additive loader for `/data/campaign_historical.json`.
 * Kept separate from DataRegistry so the original 13-file boot path stays intact.
 */

export interface HistoricalMapLayout {
  size_id: string;
  type_id: string;
  terrain: string;
  rivers: string;
  coasts: string;
  geography_summary: string;
}

export interface HistoricalForceEntry {
  unit_id: string;
  count: number;
}

export interface HistoricalMission {
  id: string;
  name: string;
  date: string;
  location: string;
  age_start: number;
  age_end: number;
  playable_civ_preset: string;
  closest_civ_id: string;
  enemy_civ_preset: string;
  enemy_closest_civ_id: string;
  hero_campaign_id: string;
  skirmish_hero_id: string;
  map: HistoricalMapLayout;
  starting_resources: Record<string, number>;
  starting_forces: {
    player: HistoricalForceEntry[];
    enemy: HistoricalForceEntry[];
  };
  starting_buildings: {
    player: string[];
    enemy: string[];
  };
  objectives: {
    primary: string[];
    secondary: string[];
  };
  triggers: Array<{ id: string; when: string; then: string }>;
  enemy_ai: {
    personality: string;
    difficulty: string;
    behaviors: string[];
  };
  briefing: string;
  historical_note: string;
}

export interface HistoricalCampaign {
  id: string;
  title: string;
  subtitle: string;
  ages: number[];
  playable_side: string;
  summary: string;
  missions: HistoricalMission[];
}

export interface HistoricalCivPreset {
  id: string;
  name: string;
  closest_civ_id: string;
  architecture_set: string;
  bonuses: string[];
  points_spent: number;
  signature_perk: string;
}

export interface UniqueHistoricalUnit {
  id: string;
  name: string;
  base_unit_id: string;
  age: number;
  hp: number;
  attack: number;
  attack_cooldown_s: number;
  range_tiles: number;
  min_range_tiles: number;
  speed_tiles_s: number;
  armor_class: string;
  damage_class: string;
  pop: number;
  cost: Record<string, number>;
  train_time_s: number;
  hp_ratio: number;
  attack_ratio: number;
  note: string;
}

export interface CampaignHeroDef {
  id: string;
  name: string;
  age: number;
  skirmish_hero_id: string;
  role: string;
  campaign_tuned: boolean;
  must_survive: boolean;
  respawn: { enabled: boolean; delay_s: number; max_respawns: number };
  hp: number;
  attack: number;
  attack_cooldown_s: number;
  range_tiles: number;
  min_range_tiles: number;
  speed_tiles_s: number;
  armor_class: string;
  damage_class: string;
  pop: number;
  cost: Record<string, number>;
  train_time_s: number;
  special_abilities: string[];
  hp_ratio_vs_skirmish: number;
  attack_ratio_vs_skirmish: number;
}

export interface SkirmishHeroRef {
  age: number;
  unit_id: string;
  name: string;
  campaign_hero_id: string;
}

export interface CampaignHistoricalDef {
  schema_version: number;
  schema: Record<string, unknown>;
  skirmish_heroes: SkirmishHeroRef[];
  historical_civ_presets: HistoricalCivPreset[];
  unique_units: UniqueHistoricalUnit[];
  campaign_heroes: CampaignHeroDef[];
  campaigns: HistoricalCampaign[];
}

export class CampaignHistoricalError extends Error {
  readonly issues: string[];

  constructor(issues: string[]) {
    super(`campaign_historical.json validation failed:\n${issues.join("\n")}`);
    this.name = "CampaignHistoricalError";
    this.issues = issues;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireNumber(issues: string[], path: string, value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    issues.push(`${path}: expected finite number`);
    return undefined;
  }
  return value;
}

function requireArray(issues: string[], path: string, value: unknown): unknown[] | undefined {
  if (!Array.isArray(value)) {
    issues.push(`${path}: expected array`);
    return undefined;
  }
  return value;
}

export function parseCampaignHistorical(raw: unknown): CampaignHistoricalDef {
  const issues: string[] = [];
  if (!isRecord(raw)) {
    throw new CampaignHistoricalError(["root: expected object"]);
  }

  const schemaVersion = requireNumber(issues, "schema_version", raw.schema_version);
  if (!isRecord(raw.schema)) issues.push("schema: expected object");

  const skirmish = requireArray(issues, "skirmish_heroes", raw.skirmish_heroes) ?? [];
  const presets = requireArray(issues, "historical_civ_presets", raw.historical_civ_presets) ?? [];
  const uniques = requireArray(issues, "unique_units", raw.unique_units) ?? [];
  const heroes = requireArray(issues, "campaign_heroes", raw.campaign_heroes) ?? [];
  const campaigns = requireArray(issues, "campaigns", raw.campaigns) ?? [];

  if (schemaVersion !== 1) issues.push("schema_version: expected 1");
  if (skirmish.length !== 18) issues.push("skirmish_heroes: expected 18 entries");
  if (presets.length === 0) issues.push("historical_civ_presets: expected at least one preset");
  if (uniques.length === 0) issues.push("unique_units: expected at least one variant");
  if (heroes.length !== 18) issues.push("campaign_heroes: expected 18 entries");
  if (campaigns.length < 6 || campaigns.length > 8) {
    issues.push("campaigns: expected 6-8 campaigns");
  }

  if (issues.length > 0) throw new CampaignHistoricalError(issues);

  return raw as unknown as CampaignHistoricalDef;
}

export function loadCampaignHistoricalFromJson(raw: unknown): CampaignHistoricalDef {
  return parseCampaignHistorical(raw);
}
