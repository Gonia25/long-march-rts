import type { ThemeEraId } from "../theme/types";

export interface AgeOption {
  id: number;
  name: string;
  era: string;
  era_index: number;
  summary: string;
}

export interface ResourceOption {
  id: string;
  name: string;
  color_hex: string;
}

export interface CivOption {
  id: string;
  name: string;
  region: string;
  emblem: string;
  playstyle: string;
  signature_perk: string;
}

export interface MapSizeOption {
  id: string;
  name: string;
  width_tiles: number;
  height_tiles: number;
  recommended_players: string;
  max_players: number;
}

export interface MapTypeOption {
  id: string;
  name: string;
  description: string;
}

export interface ResourceCostView {
  food: number;
  water: number;
  wood: number;
  stone: number;
  gold: number;
  copper: number;
}

export interface GameModeOption {
  id: string;
  name: string;
  description: string;
  starting_resources: ResourceCostView;
}

export interface AgeBound {
  min: number;
  max: number;
  default: number;
}

export interface HandicapBound {
  min: number;
  max: number;
  step: number;
  default: number;
}

export interface DiplomacySettings {
  stances: string[];
  lock_teams_toggle: boolean;
  shared_vision_with_allies: boolean;
  tribute_all_6_resources: boolean;
  tribute_default_tax_pct: number;
}

export interface LobbySettingsData {
  start_age: AgeBound;
  end_age: AgeBound;
  game_speed: string[];
  reveal_map: string[];
  starting_units: string[];
  handicap_pct: HandicapBound;
  ai_difficulties: string[];
  diplomacy: DiplomacySettings;
  toggles: Record<string, boolean>;
}

export interface TutorialMission {
  id: string;
  name: string;
  age: number;
  teaches: string;
}

export interface StoryMission {
  id: string;
  name: string;
  ages: string;
  civ: string;
  hero: string;
  objective: string;
}

export interface HistoricalMission {
  id: string;
  name: string;
  ages?: string;
  objective?: string;
  date?: string;
  location?: string;
}

export interface HistoricalCampaignGroup {
  id: string;
  title: string;
  subtitle?: string;
  summary?: string;
  ages?: string;
  missions: HistoricalMission[];
}

export interface HistoricalCampaign {
  title: string;
  setting?: string;
  missions: HistoricalMission[];
  campaigns?: HistoricalCampaignGroup[];
}

export interface ControlsUiData {
  filterToggles: string[];
  attackMoveLabel: string;
  graphicsPresets: Record<string, string>;
  touchSettings: string[];
}

export interface UiData {
  ages: AgeOption[];
  resources: ResourceOption[];
  civilizations: CivOption[];
  mapSizes: MapSizeOption[];
  mapTypes: MapTypeOption[];
  populationOptions: number[];
  populationDefault: number;
  gameModes: GameModeOption[];
  lobby: LobbySettingsData;
  tutorialTitle: string;
  tutorialMissions: TutorialMission[];
  storyTitle: string;
  storySetting: string;
  storyMissions: StoryMission[];
  historical: HistoricalCampaign | null;
  controls: ControlsUiData;
  teamColors: readonly string[];
}

export interface PlayerSlotSettings {
  slot: number;
  occupied: boolean;
  kind: "human" | "ai" | "closed";
  civId: string;
  team: number;
  colorIndex: number;
  aiDifficulty: string;
  handicapPct: number;
}

export interface SkirmishSettings {
  slots: PlayerSlotSettings[];
  mapTypeId: string;
  mapSizeId: string;
  populationCap: number;
  startAge: number;
  endAge: number;
  gameSpeed: string;
  gameModeId: string;
  startingResources: ResourceCostView;
  revealMap: string;
  startingUnits: string;
  lockTeams: boolean;
  sharedVision: boolean;
  diplomacy: boolean;
  wonders: boolean;
  customCivs: boolean;
  calamities: boolean;
}

export type MainMenuAction =
  | "skirmish"
  | "campaign"
  | "tutorial"
  | "multiplayer"
  | "mapEditor"
  | "options"
  | "credits";

export interface MainMenuEvents {
  onExample?():void;
  onReplay?():void;
  council?: import("./hearthDuel").HearthCouncil;
  onHearth?(): void;
  onContinue?(): void;
  resumeLabel?: string;
  onRecover?():void;
  recoveryLabel?:string;
  onAction(action: MainMenuAction): void;
}

export interface SkirmishLobbyEvents {
  onBack(): void;
  onStartSkirmish(settings: SkirmishSettings): void;
}

export interface CampaignSelectEvents {
  onFirstWatch?():void;
  onBack(): void;
  onStartMission(payload: { campaign: "tutorial" | "story" | "historical"; missionId: string }): void;
}

export interface OptionsValues {
  graphicsPreset: string;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  voiceVolume: number;
  leftHandedHud: boolean;
  lassoDefault: boolean;
  showPerformance?: boolean;
  dynamicShadows?: boolean;
  treeShadows?: boolean;
  cinematicColorGrade?: boolean;
}

export interface OptionsEvents {
  onBack(): void;
  onChange(values: OptionsValues): void;
}

export interface PauseEvents {
  details?:string;
  onRestart?(): void;
  onManual?(): void;
  onPhoto?(): void;
  onResume(): void;
  onOptions(): void;
  onSave(): void;
  onLoad(): void;
  onSurrender(): void;
  onQuit(): void;
  onReturnEditor?():void;
}

export interface StatsRow {
  label: string;
  values: string[];
}

export interface StatsScreenData {
  prologue?:import("../../sim/world/hearthPrologue").PrologueStatus;
  conclusion?: string;
  civilizationIds?: string[];
  elapsedSeconds?: number;
  /** One series per player, sampled each second and again at the end of play. */
  populationHistory?: number[][];
  outcome: "victory" | "defeat" | "draw";
  title: string;
  durationLabel: string;
  players: string[];
  military: StatsRow[];
  economy: StatsRow[];
  tech: StatsRow[];
  score: StatsRow[];
  timeline: number[];
}

export interface StatsEvents {
  onReplay?():void;
  onContinue(): void;
  onRematch?(): void;
  onNewMap?():void;
}

export interface ScreenMount {
  mount(host: HTMLElement): void;
  unmount(): void;
}

export interface EraAware {
  setEra(era: ThemeEraId): void;
}
