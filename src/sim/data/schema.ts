/**
 * Typed views of the 13 `/data/*.json` files.
 * Numeric gameplay fields that are fractional in JSON are stored as Fixed 16.16
 * on the `*Fx` properties; original integers remain integers.
 */

import type { Fixed } from "../math/fixed";

export interface ResourceCost {
  food: number;
  water: number;
  wood: number;
  stone: number;
  gold: number;
  copper: number;
}

export interface AgeDef {
  id: number;
  name: string;
  era: string;
  era_index: number;
  cost: ResourceCost;
  research_time_s: number;
  req_buildings: number;
  target_minute: number;
  damage_lead_bonus_per_age: number;
  damage_lead_cap: number;
  damageLeadBonusPerAgeFx: Fixed;
  damageLeadCapFx: Fixed;
  summary: string;
}

export interface ResourceTypeDef {
  id: string;
  name: string;
  color_hex: string;
  depletable: string;
  site_type: string;
  site_capacity: number;
  max_civilians_per_site: number;
  base_gather_rate_per_sec: number;
  baseGatherRatePerSecFx: Fixed;
  era_meaning: Record<string, string>;
}

export interface DropoffTierDef {
  structure: string;
  populated_civilians: number;
  load_delivered: number;
  bonus_pct: number;
}

export interface ResourcesDef {
  carry_load_base: number;
  dropoff_bonus_radius_tiles: number;
  dropoffBonusRadiusTilesFx: Fixed;
  dropoff_tiers: DropoffTierDef[];
  types: ResourceTypeDef[];
}

export interface ArmorDamageMatrixDef {
  armor_classes: string[];
  damage_classes: string[];
  multipliers: Record<string, Record<string, number>>;
  multipliersFx: Record<string, Record<string, Fixed>>;
}

export interface BuildingDef {
  id: string;
  name: string;
  age: number;
  category: string;
  cost: ResourceCost;
  hp: number;
  build_time_s: number;
  buildTimeFx: Fixed;
  footprint: string;
  armor_class: string;
  pop_provide: number;
  max_per_player: number;
  function: string;
}

export interface UnitDef {
  id: string;
  name: string;
  age: number;
  era: number;
  building_id: string;
  role: string;
  upgrade_line: string;
  upgrades_from: string | null;
  cost: ResourceCost;
  pop: number;
  train_time_s: number;
  trainTimeFx: Fixed;
  hard_cap: number;
  hp: number;
  attack: number;
  attack_cooldown_s: number;
  attackCooldownFx: Fixed;
  range_tiles: number;
  rangeTilesFx: Fixed;
  min_range_tiles: number;
  minRangeTilesFx: Fixed;
  speed_tiles_s: number;
  speedTilesFx: Fixed;
  armor_class: string;
  damage_class: string;
  vision_tiles: number;
  visionTilesFx: Fixed;
  special_abilities: string[];
  calamities?: readonly import("./actions").CalamityDef[];
  counters: string[];
  countered_by: string[];
}

export interface MercenaryDef {
  id: string;
  name: string;
  upgrade_line: string;
  upgrades_from: string | null;
  tier: number;
  line: string;
  unlock_age: number;
  obsolete_age: number;
  cost: ResourceCost;
  pop: number;
  train_time_s: number;
  trainTimeFx: Fixed;
  hard_cap: number;
  hp: number;
  attack: number;
  attack_cooldown_s: number;
  attackCooldownFx: Fixed;
  range_tiles: number;
  rangeTilesFx: Fixed;
  min_range_tiles: number;
  minRangeTilesFx: Fixed;
  speed_tiles_s: number;
  speedTilesFx: Fixed;
  armor_class: string;
  damage_class: string;
  vision_tiles: number;
  visionTilesFx: Fixed;
  stealth_mechanic: string;
  escape_boost: string;
  weaknesses: string;
  counters: string[];
  countered_by: string[];
  has_active_ability_button?: boolean;
  restealth_ooc_seconds?: number;
  restealthOocFx?: Fixed;
  backstab_arc_deg?: number;
  backstab_multiplier?: number;
  backstabMultiplierFx?: Fixed;
  passive_escape_boost_pct?: number;
  passive_escape_boost_s?: number;
  passiveEscapeBoostFx?: Fixed;
  war_crucible_carryover?: string;
  poison_duration_s?: number;
  poisonDurationFx?: Fixed;
  poison_max_stacks?: number;
  stealth_grace_after_first_poison_s?: number;
  stealthGraceAfterFirstPoisonFx?: Fixed;
  detonator_cooldown_s?: number;
  detonatorCooldownFx?: Fixed;
  detonator_damage?: number;
  detonator_fuse_s?: number;
  detonatorFuseFx?: Fixed;
  detonator_plant_time_s?: number;
  detonatorPlantTimeFx?: Fixed;
}

export interface TechnologyDef {
  id: string;
  name: string;
  age: number;
  category: string;
  building_id: string;
  cost: ResourceCost;
  research_time_s: number;
  researchTimeFx: Fixed;
  effect: string;
}

export interface CivBonusEffect {
  stat: string;
  pct: number;
  class?: string;
}

export interface CivBonusDef {
  id: string;
  category: string;
  label: string;
  cost_pts: number;
  effect: CivBonusEffect;
}

export interface CivBonusPoolDef {
  total_civ_points: number;
  max_in_game_unit_upgrades_per_stat: number;
  max_combined_stat_tiers: number;
  escalating_cost_rule: string;
  bonuses: CivBonusDef[];
}

export interface CivilizationDef {
  id: string;
  name: string;
  region: string;
  architecture_set: string;
  emblem: string;
  points_spent: number;
  bonuses: string[];
  signature_perk: string;
  playstyle: string;
}

export interface MapSizeDef {
  id: string;
  name: string;
  width_tiles: number;
  height_tiles: number;
  recommended_players: string;
  max_players: number;
}

export interface MapTypeDef {
  id: string;
  name: string;
  water_pct: number;
  forest_pct: number;
  description: string;
}

export interface MapsDef {
  sizes: MapSizeDef[];
  types: MapTypeDef[];
}

export interface GameModeDef {
  id: string;
  name: string;
  starting_resources: ResourceCost;
  description: string;
}

export interface ModesDef {
  population_per_player_options: number[];
  population_per_player_default: number;
  no_other_hard_caps: boolean;
  game_modes: GameModeDef[];
  lobby_settings: Record<string, unknown>;
  single_player_tools: Record<string, unknown>;
}

export interface CampaignMissionTutorial {
  id: string;
  name: string;
  age: number;
  teaches: string;
}

export interface CampaignMissionStory {
  id: string;
  name: string;
  ages: string;
  civ: string;
  hero: string;
  objective: string;
}

export interface CampaignDef {
  tutorial_campaign: {
    title: string;
    missions: CampaignMissionTutorial[];
  };
  story_campaign: {
    title: string;
    setting: string;
    missions: CampaignMissionStory[];
  };
  scenario_editor: {
    milestone: string;
    features: string[];
  };
}

/** Controls JSON is nested and UI-facing; keep the validated object intact. */
export type ControlsDef = Record<string, unknown>;

export interface DataRegistryCounts {
  ages: number;
  resources: number;
  buildings: number;
  units: number;
  warriorHeroes: number;
  mercenaries: number;
  technologies: number;
  civilizations: number;
  mapTypes: number;
  mapTypesExcludingRandom: number;
  mapSizes: number;
  modes: number;
  tutorialMissions: number;
  storyMissions: number;
}
