/**
 * Loads lobby/menu option lists from `/data/*.json`.
 * Never invents gameplay numbers — missing fields throw.
 */

import { TEAM_COLORS_HEX } from "../../render/teamColors";
import { resolveBaseUrl } from "../theme/fonts";
import type {
  AgeBound,
  AgeOption,
  CivOption,
  ControlsUiData,
  DiplomacySettings,
  GameModeOption,
  HandicapBound,
  HistoricalCampaign,
  LobbySettingsData,
  MapSizeOption,
  MapTypeOption,
  ResourceCostView,
  ResourceOption,
  StoryMission,
  TutorialMission,
  UiData,
} from "./types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown, path: string): string {
  if (typeof value !== "string") throw new Error(`${path} must be a string`);
  return value;
}

function asNumber(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${path} must be a number`);
  return value;
}

function asBoolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") throw new Error(`${path} must be a boolean`);
  return value;
}

function asStringArray(value: unknown, path: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new Error(`${path} must be a string array`);
  }
  return value as string[];
}

function asNumberArray(value: unknown, path: string): number[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "number")) {
    throw new Error(`${path} must be a number array`);
  }
  return value as number[];
}

async function fetchJson(baseUrl: string, fileName: string): Promise<unknown> {
  const url = `${baseUrl}data/${fileName}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to load ${url}: ${response.status}`);
  return response.json() as Promise<unknown>;
}

async function fetchOptionalJson(baseUrl: string, fileName: string): Promise<unknown | null> {
  const url = `${baseUrl}data/${fileName}`;
  const response = await fetch(url);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Failed to load ${url}: ${response.status}`);
  return response.json() as Promise<unknown>;
}

function parseCost(raw: unknown, path: string): ResourceCostView {
  if (!isRecord(raw)) throw new Error(`${path} must be an object`);
  return {
    food: asNumber(raw.food, `${path}.food`),
    water: asNumber(raw.water, `${path}.water`),
    wood: asNumber(raw.wood, `${path}.wood`),
    stone: asNumber(raw.stone, `${path}.stone`),
    gold: asNumber(raw.gold, `${path}.gold`),
    copper: asNumber(raw.copper, `${path}.copper`),
  };
}

function parseAgeBound(raw: unknown, path: string): AgeBound {
  if (!isRecord(raw)) throw new Error(`${path} must be an object`);
  return {
    min: asNumber(raw.min, `${path}.min`),
    max: asNumber(raw.max, `${path}.max`),
    default: asNumber(raw.default, `${path}.default`),
  };
}

function parseHandicap(raw: unknown, path: string): HandicapBound {
  if (!isRecord(raw)) throw new Error(`${path} must be an object`);
  return {
    min: asNumber(raw.min, `${path}.min`),
    max: asNumber(raw.max, `${path}.max`),
    step: asNumber(raw.step, `${path}.step`),
    default: asNumber(raw.default, `${path}.default`),
  };
}

function parseDiplomacy(raw: unknown, path: string): DiplomacySettings {
  if (!isRecord(raw)) throw new Error(`${path} must be an object`);
  return {
    stances: asStringArray(raw.stances, `${path}.stances`),
    lock_teams_toggle: asBoolean(raw.lock_teams_toggle, `${path}.lock_teams_toggle`),
    shared_vision_with_allies: asBoolean(raw.shared_vision_with_allies, `${path}.shared_vision_with_allies`),
    tribute_all_6_resources: asBoolean(raw.tribute_all_6_resources, `${path}.tribute_all_6_resources`),
    tribute_default_tax_pct: asNumber(raw.tribute_default_tax_pct, `${path}.tribute_default_tax_pct`),
  };
}

function parseLobby(raw: unknown): LobbySettingsData {
  if (!isRecord(raw)) throw new Error("modes.lobby_settings must be an object");
  const togglesRaw = raw.toggles;
  if (!isRecord(togglesRaw)) throw new Error("modes.lobby_settings.toggles must be an object");
  const toggles: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(togglesRaw)) {
    toggles[key] = asBoolean(value, `modes.lobby_settings.toggles.${key}`);
  }
  return {
    start_age: parseAgeBound(raw.start_age, "modes.lobby_settings.start_age"),
    end_age: parseAgeBound(raw.end_age, "modes.lobby_settings.end_age"),
    game_speed: asStringArray(raw.game_speed, "modes.lobby_settings.game_speed"),
    reveal_map: asStringArray(raw.reveal_map, "modes.lobby_settings.reveal_map"),
    starting_units: asStringArray(raw.starting_units, "modes.lobby_settings.starting_units"),
    handicap_pct: parseHandicap(raw.handicap_pct, "modes.lobby_settings.handicap_pct"),
    ai_difficulties: asStringArray(raw.ai_difficulties, "modes.lobby_settings.ai_difficulties"),
    diplomacy: parseDiplomacy(raw.diplomacy, "modes.lobby_settings.diplomacy"),
    toggles,
  };
}

function parseControls(raw: unknown): ControlsUiData {
  if (!isRecord(raw)) throw new Error("controls must be an object");
  const touch = raw.touch_controls;
  if (!isRecord(touch)) throw new Error("controls.touch_controls must be an object");
  const filter = touch.selection_filter_bar;
  if (!isRecord(filter)) throw new Error("controls.touch_controls.selection_filter_bar must be an object");
  const attack = raw.attack_move;
  const buttons = isRecord(touch) ? touch.minimap_border_buttons : undefined;
  let attackMoveLabel = "A";
  if (Array.isArray(buttons)) {
    const found = buttons.find((item) => isRecord(item) && item.id === "btn_attack_move");
    if (isRecord(found) && typeof found.label === "string") attackMoveLabel = found.label;
  } else if (isRecord(attack) && typeof attack.pc_hotkey === "string") {
    attackMoveLabel = "A";
  }
  const settings = raw.settings;
  if (!isRecord(settings)) throw new Error("controls.settings must be an object");
  const presetsRaw = settings.graphics_quality_presets;
  if (!isRecord(presetsRaw)) throw new Error("controls.settings.graphics_quality_presets must be an object");
  const graphicsPresets: Record<string, string> = {};
  for (const [key, value] of Object.entries(presetsRaw)) {
    graphicsPresets[key] = asString(value, `controls.settings.graphics_quality_presets.${key}`);
  }
  return {
    filterToggles: asStringArray(filter.toggles, "controls.touch_controls.selection_filter_bar.toggles"),
    attackMoveLabel,
    graphicsPresets,
    touchSettings: asStringArray(settings.touch_settings, "controls.settings.touch_settings"),
  };
}

function parseHistorical(raw: unknown): HistoricalCampaign | null {
  if (raw === null) return null;
  if (!isRecord(raw)) return null;
  const title = typeof raw.title === "string" ? raw.title : "Historical Campaigns";
  const missionsRaw = Array.isArray(raw.missions) ? raw.missions : Array.isArray(raw.campaigns) ? raw.campaigns : [];
  const missions = missionsRaw.flatMap((item, i) => {
    if (!isRecord(item)) return [];
    const id = typeof item.id === "string" ? item.id : `hist_${i + 1}`;
    const name = typeof item.name === "string" ? item.name : typeof item.title === "string" ? item.title : id;
    const mission: HistoricalCampaign["missions"][number] = { id, name };
    if (typeof item.ages === "string") mission.ages = item.ages;
    if (typeof item.objective === "string") mission.objective = item.objective;
    return [mission];
  });
  const campaign: HistoricalCampaign = { title, missions };
  if (typeof raw.setting === "string") campaign.setting = raw.setting;
  return campaign;
}

export async function loadUiData(baseUrl?: string): Promise<UiData> {
  const base = resolveBaseUrl(baseUrl);
  const [agesRaw, resourcesRaw, civsRaw, mapsRaw, modesRaw, campaignRaw, controlsRaw, historicalRaw] = await Promise.all([
    fetchJson(base, "ages.json"),
    fetchJson(base, "resources.json"),
    fetchJson(base, "civilizations.json"),
    fetchJson(base, "maps.json"),
    fetchJson(base, "modes.json"),
    fetchJson(base, "campaign.json"),
    fetchJson(base, "controls.json"),
    fetchOptionalJson(base, "campaign_historical.json"),
  ]);

  if (!Array.isArray(agesRaw)) throw new Error("ages.json must be an array");
  const ages: AgeOption[] = agesRaw.map((item, i) => {
    if (!isRecord(item)) throw new Error(`ages[${i}] must be an object`);
    return {
      id: asNumber(item.id, `ages[${i}].id`),
      name: asString(item.name, `ages[${i}].name`),
      era: asString(item.era, `ages[${i}].era`),
      era_index: asNumber(item.era_index, `ages[${i}].era_index`),
      summary: asString(item.summary, `ages[${i}].summary`),
    };
  });

  if (!isRecord(resourcesRaw) || !Array.isArray(resourcesRaw.types)) {
    throw new Error("resources.json.types must be an array");
  }
  const resources: ResourceOption[] = resourcesRaw.types.map((item, i) => {
    if (!isRecord(item)) throw new Error(`resources.types[${i}] must be an object`);
    return {
      id: asString(item.id, `resources.types[${i}].id`),
      name: asString(item.name, `resources.types[${i}].name`),
      color_hex: asString(item.color_hex, `resources.types[${i}].color_hex`),
    };
  });

  if (!Array.isArray(civsRaw)) throw new Error("civilizations.json must be an array");
  const civilizations: CivOption[] = civsRaw.map((item, i) => {
    if (!isRecord(item)) throw new Error(`civilizations[${i}] must be an object`);
    return {
      id: asString(item.id, `civilizations[${i}].id`),
      name: asString(item.name, `civilizations[${i}].name`),
      region: asString(item.region, `civilizations[${i}].region`),
      emblem: asString(item.emblem, `civilizations[${i}].emblem`),
      playstyle: asString(item.playstyle, `civilizations[${i}].playstyle`),
      signature_perk: asString(item.signature_perk, `civilizations[${i}].signature_perk`),
    };
  });

  if (!isRecord(mapsRaw) || !Array.isArray(mapsRaw.sizes) || !Array.isArray(mapsRaw.types)) {
    throw new Error("maps.json must contain sizes and types");
  }
  const mapSizes: MapSizeOption[] = mapsRaw.sizes.map((item, i) => {
    if (!isRecord(item)) throw new Error(`maps.sizes[${i}] must be an object`);
    return {
      id: asString(item.id, `maps.sizes[${i}].id`),
      name: asString(item.name, `maps.sizes[${i}].name`),
      width_tiles: asNumber(item.width_tiles, `maps.sizes[${i}].width_tiles`),
      height_tiles: asNumber(item.height_tiles, `maps.sizes[${i}].height_tiles`),
      recommended_players: asString(item.recommended_players, `maps.sizes[${i}].recommended_players`),
      max_players: asNumber(item.max_players, `maps.sizes[${i}].max_players`),
    };
  });
  const mapTypes: MapTypeOption[] = mapsRaw.types.map((item, i) => {
    if (!isRecord(item)) throw new Error(`maps.types[${i}] must be an object`);
    return {
      id: asString(item.id, `maps.types[${i}].id`),
      name: asString(item.name, `maps.types[${i}].name`),
      description: asString(item.description, `maps.types[${i}].description`),
    };
  });

  if (!isRecord(modesRaw) || !Array.isArray(modesRaw.game_modes)) {
    throw new Error("modes.json must contain game_modes");
  }
  const gameModes: GameModeOption[] = modesRaw.game_modes.map((item, i) => {
    if (!isRecord(item)) throw new Error(`modes.game_modes[${i}] must be an object`);
    return {
      id: asString(item.id, `modes.game_modes[${i}].id`),
      name: asString(item.name, `modes.game_modes[${i}].name`),
      description: asString(item.description, `modes.game_modes[${i}].description`),
      starting_resources: parseCost(item.starting_resources, `modes.game_modes[${i}].starting_resources`),
    };
  });

  if (!isRecord(campaignRaw) || !isRecord(campaignRaw.tutorial_campaign) || !isRecord(campaignRaw.story_campaign)) {
    throw new Error("campaign.json is missing tutorial or story campaign");
  }
  const tutorial = campaignRaw.tutorial_campaign;
  const story = campaignRaw.story_campaign;
  if (!Array.isArray(tutorial.missions) || !Array.isArray(story.missions)) {
    throw new Error("campaign missions must be arrays");
  }
  const tutorialMissions: TutorialMission[] = tutorial.missions.map((item, i) => {
    if (!isRecord(item)) throw new Error(`tutorial.missions[${i}] must be an object`);
    return {
      id: asString(item.id, `tutorial.missions[${i}].id`),
      name: asString(item.name, `tutorial.missions[${i}].name`),
      age: asNumber(item.age, `tutorial.missions[${i}].age`),
      teaches: asString(item.teaches, `tutorial.missions[${i}].teaches`),
    };
  });
  const storyMissions: StoryMission[] = story.missions.map((item, i) => {
    if (!isRecord(item)) throw new Error(`story.missions[${i}] must be an object`);
    return {
      id: asString(item.id, `story.missions[${i}].id`),
      name: asString(item.name, `story.missions[${i}].name`),
      ages: asString(item.ages, `story.missions[${i}].ages`),
      civ: asString(item.civ, `story.missions[${i}].civ`),
      hero: asString(item.hero, `story.missions[${i}].hero`),
      objective: asString(item.objective, `story.missions[${i}].objective`),
    };
  });

  return {
    ages,
    resources,
    civilizations,
    mapSizes,
    mapTypes,
    populationOptions: asNumberArray(modesRaw.population_per_player_options, "modes.population_per_player_options"),
    populationDefault: asNumber(modesRaw.population_per_player_default, "modes.population_per_player_default"),
    gameModes,
    lobby: parseLobby(modesRaw.lobby_settings),
    tutorialTitle: asString(tutorial.title, "campaign.tutorial_campaign.title"),
    tutorialMissions,
    storyTitle: asString(story.title, "campaign.story_campaign.title"),
    storySetting: asString(story.setting, "campaign.story_campaign.setting"),
    storyMissions,
    historical: parseHistorical(historicalRaw),
    controls: parseControls(controlsRaw),
    teamColors: TEAM_COLORS_HEX,
  };
}

export function maxLobbySlots(mapSizes: readonly MapSizeOption[]): number {
  return mapSizes.reduce((max, size) => Math.max(max, size.max_players), 0);
}
