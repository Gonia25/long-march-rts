/**
 * Data-driven skirmish lobby settings parsed from modes.json / maps.json / ages.json.
 * No gameplay numbers are declared here.
 */

import type { TerrainThemeChoice } from "../../terrainThemes";
import type { DataRegistry } from "../data/registry";
import { DEFAULT_MAP_LAYOUT_VERSION, type MapLayoutVersion } from "../world/maps/types";
import { MAX_PLAYERS } from "../worldState";

export interface LobbyAgeBound {
  min: number;
  max: number;
  default: number;
}

export interface LobbyHandicapBound {
  min: number;
  max: number;
  step: number;
  default: number;
}

export interface ParsedLobbySettings {
  startAge: LobbyAgeBound;
  endAge: LobbyAgeBound;
  gameSpeed: string[];
  revealMap: string[];
  startingUnits: string[];
  handicap: LobbyHandicapBound;
  aiDifficulties: string[];
  diplomacyStances: string[];
  lockTeamsToggle: boolean;
  sharedVisionWithAllies: boolean;
  tributeAllResources: boolean;
  tributeDefaultTaxPct: number;
  toggles: Record<string, boolean>;
  populationOptions: number[];
  populationDefault: number;
}

export interface SkirmishSlotConfig {
  slot: number;
  occupied: boolean;
  kind: "human" | "ai" | "closed";
  civId: string;
  team: number;
  colorIndex: number;
  aiDifficulty: string;
  handicapPct: number;
  stance: string;
}

export interface SkirmishLobbyConfig {
  slots: SkirmishSlotConfig[];
  mapTypeId: string;
  mapSizeId: string;
  /** Optional visual terrain choice, deliberately independent of simulation rules. */
  terrainTheme?: TerrainThemeChoice;
  /** Original geography for pre-v2 saves and recorded matches. */
  mapLayoutVersion?: MapLayoutVersion;
  /** Absent/1 keeps original deterministic dock launches in old saves
   * and recordings. Stage A supports the new rule before any fresh game
   * opts into it; Stage B can activate 2. */
  navalBerthVersion?: 1 | 2;
  /** Absent/1 preserves historical command/economy rules; 2 opts in. */
  gameplayRulesVersion?: 1 | 2;
  /** Optional per-base home controls capability, absent in all old sessions. */
  homeOrdersVersion?: 1;
  /** Optional fresh-session ground formation mobility rule. */
  crowdNavigationVersion?: 1 | 2 | 3;
  populationCap: number;
  startAge: number;
  endAge: number;
  gameSpeed: string;
  gameModeId: string;
  revealMap: string;
  startingUnits: string;
  /** Optional replay compatibility marker; fresh games use the current roster. */
  startingArmyRosterVersion?: 1 | 2;
  lockTeams: boolean;
  sharedVision: boolean;
  diplomacy: boolean;
  tribute: boolean;
  tributeTaxPct: number;
  wonders: boolean;
  customCivs: boolean;
  calamities: boolean;
  seed: number;
}

function asRecord(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${path} must be an object`);
  }
  return value as Record<string, unknown>;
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

function asAgeBound(value: unknown, path: string): LobbyAgeBound {
  const rec = asRecord(value, path);
  return {
    min: asNumber(rec.min, `${path}.min`),
    max: asNumber(rec.max, `${path}.max`),
    default: asNumber(rec.default, `${path}.default`),
  };
}

export function parseLobbySettings(registry: DataRegistry): ParsedLobbySettings {
  const lobby = asRecord(registry.modes.lobby_settings, "modes.lobby_settings");
  const diplomacy = asRecord(lobby.diplomacy, "modes.lobby_settings.diplomacy");
  const togglesRaw = asRecord(lobby.toggles, "modes.lobby_settings.toggles");
  const handicap = asRecord(lobby.handicap_pct, "modes.lobby_settings.handicap_pct");
  const toggles: Record<string, boolean> = {};
  for (const [key, value] of Object.entries(togglesRaw)) {
    toggles[key] = asBoolean(value, `modes.lobby_settings.toggles.${key}`);
  }
  return {
    startAge: asAgeBound(lobby.start_age, "modes.lobby_settings.start_age"),
    endAge: asAgeBound(lobby.end_age, "modes.lobby_settings.end_age"),
    gameSpeed: asStringArray(lobby.game_speed, "modes.lobby_settings.game_speed"),
    revealMap: asStringArray(lobby.reveal_map, "modes.lobby_settings.reveal_map"),
    startingUnits: asStringArray(lobby.starting_units, "modes.lobby_settings.starting_units"),
    handicap: {
      min: asNumber(handicap.min, "modes.lobby_settings.handicap_pct.min"),
      max: asNumber(handicap.max, "modes.lobby_settings.handicap_pct.max"),
      step: asNumber(handicap.step, "modes.lobby_settings.handicap_pct.step"),
      default: asNumber(handicap.default, "modes.lobby_settings.handicap_pct.default"),
    },
    aiDifficulties: asStringArray(lobby.ai_difficulties, "modes.lobby_settings.ai_difficulties"),
    diplomacyStances: asStringArray(diplomacy.stances, "modes.lobby_settings.diplomacy.stances"),
    lockTeamsToggle: asBoolean(diplomacy.lock_teams_toggle, "modes.lobby_settings.diplomacy.lock_teams_toggle"),
    sharedVisionWithAllies: asBoolean(
      diplomacy.shared_vision_with_allies,
      "modes.lobby_settings.diplomacy.shared_vision_with_allies",
    ),
    tributeAllResources: asBoolean(
      diplomacy.tribute_all_6_resources,
      "modes.lobby_settings.diplomacy.tribute_all_6_resources",
    ),
    tributeDefaultTaxPct: asNumber(
      diplomacy.tribute_default_tax_pct,
      "modes.lobby_settings.diplomacy.tribute_default_tax_pct",
    ),
    toggles,
    populationOptions: registry.modes.population_per_player_options.slice(),
    populationDefault: registry.modes.population_per_player_default,
  };
}

export function clampAgeBracket(
  startAge: number,
  endAge: number,
  bounds: ParsedLobbySettings,
): { startAge: number; endAge: number } {
  const min = bounds.startAge.min;
  const max = bounds.endAge.max;
  let start = Math.min(max, Math.max(min, startAge));
  let end = Math.min(max, Math.max(min, endAge));
  if (start > end) end = start;
  return { startAge: start, endAge: end };
}

export function defaultSkirmishLobbyConfig(registry: DataRegistry, seed = 1): SkirmishLobbyConfig {
  const parsed = parseLobbySettings(registry);
  const maxSlots = Math.min(
    MAX_PLAYERS,
    registry.maps.sizes.reduce((max, size) => Math.max(max, size.max_players), 1),
  );
  const defaultCiv = registry.civilizations[0]?.id ?? "";
  const defaultDiff = parsed.aiDifficulties[1] ?? parsed.aiDifficulties[0] ?? "";
  const enemy = parsed.diplomacyStances.find((s) => s === "Enemy") ?? parsed.diplomacyStances[0] ?? "";
  const ally = parsed.diplomacyStances.find((s) => s === "Ally") ?? parsed.diplomacyStances[0] ?? "";
  const slots: SkirmishSlotConfig[] = [];
  for (let i = 0; i < maxSlots; i++) {
    slots.push({
      slot: i,
      occupied: i < 2,
      kind: i === 0 ? "human" : i === 1 ? "ai" : "closed",
      civId: registry.civilizations[i % Math.max(1, registry.civilizations.length)]?.id ?? defaultCiv,
      team: i === 0 ? 1 : 2,
      colorIndex: i,
      aiDifficulty: defaultDiff,
      handicapPct: parsed.handicap.default,
      stance: i === 0 ? ally : enemy,
    });
  }
  const defaultSize =
    registry.maps.sizes.find((s) => s.id === "medium") ??
    registry.maps.sizes.find((s) => s.max_players >= 4) ??
    registry.maps.sizes[0];
  const defaultMode = registry.modes.game_modes[0];
  return {
    slots,
    mapTypeId: registry.maps.types[0]?.id ?? "",
    mapSizeId: defaultSize?.id ?? "",
    mapLayoutVersion: DEFAULT_MAP_LAYOUT_VERSION,
    navalBerthVersion: 2,
    gameplayRulesVersion: 2,
    homeOrdersVersion: 1,
    populationCap: parsed.populationDefault,
    startAge: parsed.startAge.default,
    endAge: parsed.endAge.default,
    gameSpeed: parsed.gameSpeed[1] ?? parsed.gameSpeed[0] ?? "",
    gameModeId: defaultMode?.id ?? "",
    revealMap: parsed.revealMap[0] ?? "",
    startingUnits: parsed.startingUnits[0] ?? "",
    lockTeams: false,
    sharedVision: parsed.sharedVisionWithAllies,
    diplomacy: true,
    tribute: parsed.tributeAllResources,
    tributeTaxPct: parsed.tributeDefaultTaxPct,
    wonders: parsed.toggles.wonders ?? true,
    customCivs: parsed.toggles.custom_civs ?? true,
    calamities: parsed.toggles.calamities ?? true,
    seed,
  };
}

export function occupiedPlayerCount(config: SkirmishLobbyConfig): number {
  return config.slots.filter((slot) => slot.occupied && slot.kind !== "closed").length;
}

/** The simulation indexes active players densely even if the lobby has empty seats. */
export function compactLobby(config:SkirmishLobbyConfig):SkirmishLobbyConfig {
  const active=config.slots.filter(s=>s.occupied && s.kind!=="closed");
  return {...config, slots:active.map((entry,slot)=>({...entry,slot}))};
}
