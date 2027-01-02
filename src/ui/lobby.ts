/**
 * Empire Earth-style skirmish lobby.
 * Every option list is loaded from /data/*.json via UiData / DataRegistry.
 */

import {
  clampAgeBracket,
  defaultSkirmishLobbyConfig,
  diplomacyCatalog,
  loadCampaignCatalog,
  parseLobbySettings,
  type SkirmishLobbyConfig,
  type SkirmishSlotConfig,
} from "../sim/serialization/index";
import { DEFAULT_MAP_LAYOUT_VERSION } from "../sim/world/maps/types";
import type { DataRegistry } from "../sim/data/registry";
import { applyTheme } from "./theme/applyTheme";
import { createButton, createPanel } from "./theme/widgets";
import type { ThemeEraId } from "./theme/types";
import { TERRAIN_CHOICES, isTerrainThemeChoice } from "../terrainThemes";
import { TEAM_COLORS_HEX } from "../render/teamColors";
import { loadUiData, maxLobbySlots } from "./screens/loadUiData";
import type { ScreenMount, UiData } from "./screens/types";
import { availableMode, FIRST_WONDER_AGE, victoryDescription, wonderRestriction } from "./objective";

/** Choose outside the simulation. The exact number travels with settings,
 * saves and replays, so players can revisit a specific valley. */
export function newMapSeed(current:number):number {
  const rolled=1+Math.floor(Math.random()*999999);
  return rolled===current ? 1+rolled%999999 : rolled;
}

export type { SkirmishLobbyConfig, SkirmishSlotConfig };
export {
  clampAgeBracket,
  defaultSkirmishLobbyConfig,
  parseLobbySettings,
  loadCampaignCatalog,
  diplomacyCatalog,
};

export interface LobbyEvents {
  onBack(): void;
  onStart(settings: SkirmishLobbyConfig): void;
}

export interface LobbyDataBundle {
  ui: UiData;
  registry?: DataRegistry;
}

function uiDataFromRegistry(registry: DataRegistry): UiData {
  const lobby = parseLobbySettings(registry);
  return {
    ages: registry.ages.map((age) => ({
      id: age.id,
      name: age.name,
      era: age.era,
      era_index: age.era_index,
      summary: age.summary,
    })),
    resources: registry.resources.types.map((res) => ({
      id: res.id,
      name: res.name,
      color_hex: res.color_hex,
    })),
    civilizations: registry.civilizations.map((civ) => ({
      id: civ.id,
      name: civ.name,
      region: civ.region,
      emblem: civ.emblem,
      playstyle: civ.playstyle,
      signature_perk: civ.signature_perk,
    })),
    mapSizes: registry.maps.sizes.map((size) => ({ ...size })),
    mapTypes: registry.maps.types.map((type) => ({
      id: type.id,
      name: type.name,
      description: type.description,
    })),
    populationOptions: lobby.populationOptions,
    populationDefault: lobby.populationDefault,
    gameModes: registry.modes.game_modes.map((mode) => ({
      id: mode.id,
      name: mode.name,
      description: mode.description,
      starting_resources: { ...mode.starting_resources },
    })),
    lobby: {
      start_age: lobby.startAge,
      end_age: lobby.endAge,
      game_speed: lobby.gameSpeed,
      reveal_map: lobby.revealMap,
      starting_units: lobby.startingUnits,
      handicap_pct: lobby.handicap,
      ai_difficulties: lobby.aiDifficulties,
      diplomacy: {
        stances: lobby.diplomacyStances,
        lock_teams_toggle: lobby.lockTeamsToggle,
        shared_vision_with_allies: lobby.sharedVisionWithAllies,
        tribute_all_6_resources: lobby.tributeAllResources,
        tribute_default_tax_pct: lobby.tributeDefaultTaxPct,
      },
      toggles: lobby.toggles,
    },
    tutorialTitle: registry.campaign.tutorial_campaign.title,
    tutorialMissions: registry.campaign.tutorial_campaign.missions.map((m) => ({ ...m })),
    storyTitle: registry.campaign.story_campaign.title,
    storySetting: registry.campaign.story_campaign.setting,
    storyMissions: registry.campaign.story_campaign.missions.map((m) => ({ ...m })),
    historical: null,
    controls: {
      filterToggles: [],
      attackMoveLabel: "A",
      graphicsPresets: {},
      touchSettings: [],
    },
    teamColors: TEAM_COLORS_HEX,
  };
}

export async function loadLobbyData(baseUrl?: string): Promise<UiData> {
  return loadUiData(baseUrl);
}

export class LobbyScreen implements ScreenMount {
  private readonly data: UiData;
  private readonly events: LobbyEvents;
  private readonly doc: Document;
  private readonly era: ThemeEraId;
  private root: HTMLElement | null = null;
  private settings: SkirmishLobbyConfig;

  constructor(data: UiData, events: LobbyEvents, era: ThemeEraId = "medieval", documentRef?: Document) {
    this.data = data;
    this.events = events;
    this.era = era;
    this.doc = documentRef ?? document;
    this.settings = defaultFromUi(data);
  }

  static fromRegistry(
    registry: DataRegistry,
    events: LobbyEvents,
    era: ThemeEraId = "medieval",
    documentRef?: Document,
  ): LobbyScreen {
    const screen = new LobbyScreen(uiDataFromRegistry(registry), events, era, documentRef);
    screen.settings = {...defaultSkirmishLobbyConfig(registry),crowdNavigationVersion:3,terrainTheme:"auto_age"};
    return screen;
  }

  getSettings(): SkirmishLobbyConfig {
    // Keep unavailable seats in the editor when switching maps, but never
    // start a match with hidden players from a larger map.
    const config = structuredClone(this.settings);
    config.gameModeId=availableMode(config.gameModeId,config.endAge,config.wonders);
    if(config.endAge<FIRST_WONDER_AGE)config.wonders=false;
    const limit = this.maxPlayers();
    for (const slot of config.slots) {
      if (slot.slot >= limit) {
        slot.kind = "closed";
        slot.occupied = false;
      }
    }
    return config;
  }

  private maxPlayers(): number {
    const size = this.data.mapSizes.find((entry) => entry.id === this.settings.mapSizeId);
    return Math.min(size?.max_players ?? this.settings.slots.length, this.settings.slots.length);
  }

  mount(host: HTMLElement): void {
    this.unmount();
    applyTheme({ document: this.doc, era: this.era });
    const screen = this.doc.createElement("section");
    screen.className = "lm-screen lm-skirmish";
    screen.dataset.testid = "screen-skirmish-lobby";
    const inner = this.doc.createElement("div");
    inner.className = "lm-screen-inner";
    const title = this.doc.createElement("h1");
    title.className = "lm-display";
    title.textContent = "Skirmish";
    const suffix = this.doc.createElement("span");
    suffix.textContent = " Lobby";
    title.append(suffix);

    const grid = this.doc.createElement("div");
    grid.className = "lm-lobby";
    grid.append(this.renderSlots(), ...this.renderOptions());
    const actions = this.doc.createElement("div");
    actions.className = "lm-lobby-actions";
    const back = createButton(this.doc, "Back", { testId: "lobby-back" });
    back.addEventListener("click", () => this.events.onBack());
    const start = createButton(this.doc, "Start Match", { primary: true, testId: "lobby-start" });
    start.addEventListener("click", () => this.events.onStart(this.getSettings()));
    actions.append(back, title, start);
    const campaigns = this.doc.createElement("details");
    const summary = this.doc.createElement("summary");
    summary.textContent = "Tutorial and campaign guide";
    campaigns.append(summary, this.renderCampaigns());
    inner.append(actions, grid, campaigns);
    screen.append(inner);
    host.append(screen);
    this.root = screen;
  }

  unmount(): void {
    this.root?.remove();
    this.root = null;
  }

  private renderSlots(): HTMLElement {
    const panel = createPanel(this.doc, this.era, "lm-players");
    const heading = this.doc.createElement("h2");
    heading.textContent = "Players";
    const count = this.doc.createElement("small");
    heading.append(count);
    const seats = this.doc.createElement("div");
    seats.className = "lm-seats";
    const slots = this.settings.slots.slice(0, this.maxPlayers());
    const updateCount = () => {
      count.textContent = `${slots.filter((s) => s.occupied).length} / ${slots.length}`;
    };
    for (const slot of slots) seats.append(this.renderSlot(slot));
    seats.addEventListener("change", updateCount);
    updateCount();
    panel.append(heading, seats);
    return panel;
  }

  private renderSlot(slot: SkirmishSlotConfig): HTMLElement {
    const row = this.doc.createElement("div");
    row.className = "lm-slot";
    row.dataset.testid = `wave4-lobby-slot-${slot.slot}`;
    row.dataset.kind = slot.kind;

    const idx = this.doc.createElement("strong");
    idx.textContent = String(slot.slot + 1);

    const kind = this.doc.createElement("select");
    kind.className = "lm-seat-kind";
    kind.dataset.testid = `wave4-lobby-kind-${slot.slot}`;
    for (const value of ["human", "ai", "closed"] as const) {
      const opt = this.doc.createElement("option");
      opt.value = value;
      opt.textContent = value === "human" ? "Human" : value === "ai" ? "AI" : "Closed";
      if (slot.kind === value) opt.selected = true;
      kind.append(opt);
    }
    kind.addEventListener("change", () => {
      slot.kind = kind.value as SkirmishSlotConfig["kind"];
      slot.occupied = slot.kind !== "closed";
      row.dataset.kind = slot.kind;
    });

    const civ = this.doc.createElement("select");
    civ.className = "lm-seat-civ";
    civ.dataset.testid = `wave4-lobby-civ-${slot.slot}`;
    for (const option of this.data.civilizations) {
      const el = this.doc.createElement("option");
      el.value = option.id;
      el.textContent = option.name;
      if (slot.civId === option.id) el.selected = true;
      civ.append(el);
    }
    civ.addEventListener("change", () => {
      slot.civId = civ.value;
    });

    const team = this.doc.createElement("select");
    team.className = "lm-seat-team";
    team.dataset.testid = `wave4-lobby-team-${slot.slot}`;
    for (let t = 1; t <= 4; t++) {
      const el = this.doc.createElement("option");
      el.value = String(t);
      el.textContent = `Team ${t}`;
      if (slot.team === t) el.selected = true;
      team.append(el);
    }
    team.addEventListener("change", () => {
      slot.team = Number(team.value);
    });

    const stance = this.doc.createElement("select");
    stance.className = "lm-seat-stance";
    stance.dataset.testid = `wave4-lobby-stance-${slot.slot}`;
    for (const label of this.data.lobby.diplomacy.stances) {
      const el = this.doc.createElement("option");
      el.value = label;
      el.textContent = label;
      if (slot.stance === label) el.selected = true;
      stance.append(el);
    }
    stance.addEventListener("change", () => {
      slot.stance = stance.value;
    });

    const colorWrap = this.doc.createElement("div");
    colorWrap.className = "lm-slot-color";
    const color = this.doc.createElement("select");
    color.dataset.testid = `wave4-lobby-color-${slot.slot}`;
    this.data.teamColors.forEach((_hex, i) => {
      const el = this.doc.createElement("option");
      el.value = String(i);
      el.textContent = String(i + 1);
      if (slot.colorIndex === i) el.selected = true;
      color.append(el);
    });
    color.addEventListener("change", () => {
      slot.colorIndex = Number(color.value);
      swatch.style.background = this.data.teamColors[slot.colorIndex] ?? this.data.teamColors[0] ?? "#fff";
    });
    const swatch = this.doc.createElement("span");
    swatch.className = "lm-swatch";
    swatch.style.background = this.data.teamColors[slot.colorIndex] ?? "#fff";
    colorWrap.append(swatch, color);

    const diff = this.doc.createElement("select");
    diff.className = "lm-seat-diff";
    diff.dataset.testid = `wave4-lobby-diff-${slot.slot}`;
    for (const label of this.data.lobby.ai_difficulties) {
      const el = this.doc.createElement("option");
      el.value = label;
      // Preserve the serialized difficulty identifier, not the legacy
      // income multiplier in its player-facing name.
      el.textContent = label.split(" (")[0] ?? label;
      if (slot.aiDifficulty === label) el.selected = true;
      diff.append(el);
    }
    diff.addEventListener("change", () => {
      slot.aiDifficulty = diff.value;
    });

    const balance = this.doc.createElement("label");
    balance.className = "lm-seat-balance";
    balance.textContent = "Handicap";
    const value = this.doc.createElement("span");
    const handicap = this.doc.createElement("input");
    handicap.type = "range";
    handicap.min = String(this.data.lobby.handicap_pct.min);
    handicap.max = String(this.data.lobby.handicap_pct.max);
    handicap.step = String(this.data.lobby.handicap_pct.step);
    handicap.value = String(slot.handicapPct);
    handicap.dataset.testid = `wave4-lobby-handicap-${slot.slot}`;
    const updateHandicap = () => {
      slot.handicapPct = Number(handicap.value);
      value.textContent = `${handicap.value}%`;
      handicap.setAttribute("aria-valuetext", value.textContent);
    };
    handicap.addEventListener("input", updateHandicap);
    updateHandicap();
    balance.append(handicap, value);

    const label = (control: HTMLElement, name: string) => {
      control.setAttribute("aria-label", `Player ${slot.slot + 1} ${name}`);
      control.title = name;
    };
    label(kind, "Type");
    label(civ, "Civilization");
    label(team, "Team");
    label(stance, "Diplomatic stance");
    label(color, "Color");
    label(diff, "AI difficulty");
    diff.title="AI strategy difficulty; resources follow game mode and handicap.";
    label(handicap, "Handicap");
    const level = this.doc.createElement("div");
    level.className = "lm-seat-level";
    level.append(diff, balance);
    row.append(idx, kind, civ, team, stance, colorWrap, level);
    return row;
  }

  private renderOptions(): [HTMLElement, HTMLElement] {
    const panel = createPanel(this.doc, this.era, "lm-match");
    const heading = this.doc.createElement("h2");
    heading.textContent = "Match";
    panel.append(heading);
    const fields = this.doc.createElement("div");
    fields.className = "lm-fields";
    let otherAges={startAge:this.settings.startAge,endAge:this.settings.endAge};
    const hearthOnly=this.toggle("Primal Age only","lobby-hearth-only",this.settings.endAge===1,on=>{
      if(on){
        otherAges={startAge:this.settings.startAge,endAge:this.settings.endAge};
        this.settings.startAge=this.settings.endAge=1;
      }else{
        this.settings.startAge=otherAges.startAge;
        this.settings.endAge=otherAges.endAge===1 ? this.data.lobby.end_age.default : otherAges.endAge;
      }
      syncAges();
    });
    hearthOnly.style.gridColumn="1 / -1";
    const syncAges = () => {
      if(this.settings.endAge>1)otherAges={startAge:this.settings.startAge,endAge:this.settings.endAge};
      fields.querySelector<HTMLSelectElement>("#wave4-lobby-start-age")!.value = String(this.settings.startAge);
      fields.querySelector<HTMLSelectElement>("#wave4-lobby-end-age")!.value = String(this.settings.endAge);
      hearthOnly.dataset.on=String(this.settings.endAge===1);
      hearthOnly.setAttribute("aria-pressed",hearthOnly.dataset.on);
      chooseMode(this.settings.gameModeId);
    };

    fields.append(
      this.selectField(
        "Map type",
        "wave4-lobby-map-type",
        this.data.mapTypes.map((m) => ({ id: m.id, name: m.name })),
        this.settings.mapTypeId,
        (id) => {
          this.settings.mapTypeId = id;
          const type = this.data.mapTypes.find((entry) => entry.id === id);
          mapBlurb.textContent = type?.description ?? "";
        },
      ),
    );
    const mapBlurb = this.doc.createElement("p");
    mapBlurb.dataset.testid = "wave4-lobby-map-blurb";
    mapBlurb.textContent = this.data.mapTypes.find((m) => m.id === this.settings.mapTypeId)?.description ?? "";
    const terrainBlurb=this.doc.createElement("p");
    terrainBlurb.dataset.testid="lobby-terrain-theme-detail";
    terrainBlurb.textContent=TERRAIN_CHOICES.find(t=>t.id===(this.settings.terrainTheme??"original"))?.description??"";
    const terrain= this.selectField("Landscape style", "lobby-terrain-theme", TERRAIN_CHOICES.map(t=>({id:t.id,name:t.name})), this.settings.terrainTheme??"original", id=>{
      if(!isTerrainThemeChoice(id))return;
      this.settings.terrainTheme=id;
      terrainBlurb.textContent=TERRAIN_CHOICES.find(t=>t.id===id)!.description;
    });
    fields.append(terrain,terrainBlurb);

    fields.append(
      this.selectField(
        "Map size",
        "lobby-map-size",
        this.data.mapSizes.map((m) => ({
          id: m.id,
          name: `${m.name} (${m.width_tiles}×${m.height_tiles}, max ${m.max_players}p)`,
        })),
        this.settings.mapSizeId,
        (id) => {
          this.settings.mapSizeId = id;
          const previous = this.root?.querySelector(".lm-players");
          if (previous && this.root) {
            const top = fields.getBoundingClientRect().top;
            previous.replaceWith(this.renderSlots());
            // In portrait, seats sit above the map controls. Keep the
            // field under the player's finger as seats appear or disappear.
            this.root.scrollTop += fields.getBoundingClientRect().top - top;
          }
        },
      ),
    );
    const seed=this.doc.createElement("div");
    seed.className="lm-field";
    const label=this.doc.createElement("label");
    label.textContent="Map seed";
    const editor=this.doc.createElement("div");
    editor.className="lm-map-seed";
    const input=this.doc.createElement("input");
    input.type="text";
    input.inputMode="numeric";
    input.id=input.dataset.testid="lobby-seed";
    input.maxLength=10;
    input.value=String(this.settings.seed);
    label.htmlFor=input.id;
    input.addEventListener("input",()=>{
      const value=input.value.replace(/\D/g,"").slice(0,10);
      if(value!==input.value)input.value=value;
      this.settings.seed=Math.min(2147483647,Math.max(1,Number(value)));
    });
    input.addEventListener("blur",()=>{input.value=String(this.settings.seed);});
    const roll=createButton(this.doc,"Shuffle",{testId:"lobby-shuffle"});
    roll.addEventListener("click",()=>{
      this.settings.seed=newMapSeed(this.settings.seed);
      input.value=String(this.settings.seed);
    });
    editor.append(input,roll);
    seed.append(label,editor);
    fields.append(seed);
    fields.append(
      this.selectField(
        "Population cap",
        "wave4-lobby-pop",
        this.data.populationOptions.map((n) => ({ id: String(n), name: String(n) })),
        String(this.settings.populationCap),
        (id) => {
          this.settings.populationCap = Number(id);
        },
      ),
    );
    fields.append(
      hearthOnly,
      this.selectField(
        "Start age",
        "wave4-lobby-start-age",
        this.ageOptions(),
        String(this.settings.startAge),
        (id) => {
          const next = clampAgeBracket(Number(id), this.settings.endAge, {
            startAge: this.data.lobby.start_age,
            endAge: this.data.lobby.end_age,
            gameSpeed: this.data.lobby.game_speed,
            revealMap: this.data.lobby.reveal_map,
            startingUnits: this.data.lobby.starting_units,
            handicap: this.data.lobby.handicap_pct,
            aiDifficulties: this.data.lobby.ai_difficulties,
            diplomacyStances: this.data.lobby.diplomacy.stances,
            lockTeamsToggle: this.data.lobby.diplomacy.lock_teams_toggle,
            sharedVisionWithAllies: this.data.lobby.diplomacy.shared_vision_with_allies,
            tributeAllResources: this.data.lobby.diplomacy.tribute_all_6_resources,
            tributeDefaultTaxPct: this.data.lobby.diplomacy.tribute_default_tax_pct,
            toggles: this.data.lobby.toggles,
            populationOptions: this.data.populationOptions,
            populationDefault: this.data.populationDefault,
          });
          this.settings.startAge = next.startAge;
          this.settings.endAge = next.endAge;
          syncAges();
        },
      ),
    );
    fields.append(
      this.selectField(
        "End age",
        "wave4-lobby-end-age",
        this.ageOptions(),
        String(this.settings.endAge),
        (id) => {
          const next = clampAgeBracket(Math.min(this.settings.startAge,Number(id)), Number(id), {
            startAge: this.data.lobby.start_age,
            endAge: this.data.lobby.end_age,
            gameSpeed: this.data.lobby.game_speed,
            revealMap: this.data.lobby.reveal_map,
            startingUnits: this.data.lobby.starting_units,
            handicap: this.data.lobby.handicap_pct,
            aiDifficulties: this.data.lobby.ai_difficulties,
            diplomacyStances: this.data.lobby.diplomacy.stances,
            lockTeamsToggle: this.data.lobby.diplomacy.lock_teams_toggle,
            sharedVisionWithAllies: this.data.lobby.diplomacy.shared_vision_with_allies,
            tributeAllResources: this.data.lobby.diplomacy.tribute_all_6_resources,
            tributeDefaultTaxPct: this.data.lobby.diplomacy.tribute_default_tax_pct,
            toggles: this.data.lobby.toggles,
            populationOptions: this.data.populationOptions,
            populationDefault: this.data.populationDefault,
          });
          this.settings.startAge = next.startAge;
          this.settings.endAge = next.endAge;
          syncAges();
        },
      ),
    );
    fields.append(
      this.selectField(
        "Game speed",
        "wave4-lobby-speed",
        this.data.lobby.game_speed.map((s) => ({ id: s, name: s })),
        this.settings.gameSpeed,
        (id) => {
          this.settings.gameSpeed = id;
        },
      ),
    );
    fields.append(
      this.selectField(
        "Win condition",
        "wave4-lobby-mode",
        this.data.gameModes.map((m) => ({ id: m.id, name: m.name })),
        this.settings.gameModeId,
        (id) => chooseMode(id),
      ),
    );
    fields.append(
      this.selectField(
        "Reveal map",
        "wave4-lobby-reveal",
        this.data.lobby.reveal_map.map((s) => ({ id: s, name: s })),
        this.settings.revealMap,
        (id) => {
          this.settings.revealMap = id;
        },
      ),
    );
    // Keep unit counts readable when a native phone select is too narrow
    // for the full option. The values sent to the simulation stay unchanged.
    const roster = this.doc.createElement("small");
    roster.id = "lm-starting-roster";
    const rosterText = (id: string) => id.match(/\((.+)\)$/)?.[1] ?? "";
    roster.textContent = rosterText(this.settings.startingUnits);
    const startingUnits = this.selectField(
      "Starting units",
      "wave4-lobby-start-units",
      this.data.lobby.starting_units.map((s) => ({ id: s, name: s.replace(/\s*\(.+\)$/, "") })),
      this.settings.startingUnits,
      (id) => {
        this.settings.startingUnits = id;
        roster.textContent = rosterText(id);
      },
    );
    startingUnits.querySelector("select")?.setAttribute("aria-describedby", roster.id);
    startingUnits.append(roster);
    fields.append(startingUnits);

    const resources = this.doc.createElement("div");
    resources.className = "lm-starting-stock";
    resources.dataset.testid = "lobby-starting-resources";
    const stockTitle = this.doc.createElement("h3");
    stockTitle.textContent = "Starting resources";
    const baseline = this.doc.createElement("small");
    baseline.textContent = `At ${this.data.lobby.handicap_pct.default}% handicap`;
    stockTitle.append(baseline);
    const modeBlurb = this.doc.createElement("p");
    modeBlurb.dataset.testid = "wave4-lobby-win-conditions";
    modeBlurb.id="lm-victory-description";
    modeBlurb.setAttribute("aria-live","polite");
    const choice=fields.querySelector<HTMLSelectElement>("#wave4-lobby-mode")!;
    // On narrow screens the button group is in another panel, far below
    // the native selector. Keep the goal visible beside either control.
    const inlineDescription=this.doc.createElement("small");
    inlineDescription.className="lm-inline-victory";
    inlineDescription.setAttribute("aria-hidden","true");
    inlineDescription.style.gridColumn="1 / -1";
    const restriction=this.doc.createElement("small");
    restriction.id="lm-wonder-lock";
    restriction.style.gridColumn="1 / -1";
    choice.parentElement!.append(inlineDescription,restriction);
    const wonder=this.toggle("Wonders","wave4-lobby-wonders",this.settings.wonders,on=>{
      this.settings.wonders=on;
      chooseMode(this.settings.gameModeId);
    });

    const tribute = this.doc.createElement("p");
    tribute.dataset.testid = "wave4-lobby-tribute";
    const updateDiplomacy = () => {
      const tax = this.settings.tribute ? `Tribute tax ${this.settings.tributeTaxPct}%` : "Tribute off";
      tribute.textContent = `${tax} · Shared vision ${this.settings.sharedVision ? "on" : "off"}`;
    };
    updateDiplomacy();

    const toggles = this.doc.createElement("div");
    toggles.className = "lm-toggles";
    toggles.append(
      this.toggle("Diplomacy", "wave4-lobby-diplomacy", this.settings.diplomacy, (on) => {
        this.settings.diplomacy = on;
      }),
      this.toggle("Tribute", "wave4-lobby-tribute-toggle", this.settings.tribute, (on) => {
        this.settings.tribute = on;
        updateDiplomacy();
      }),
      this.toggle("Shared vision", "wave4-lobby-shared-vision", this.settings.sharedVision, (on) => {
        this.settings.sharedVision = on;
        updateDiplomacy();
      }),
      this.toggle("Lock teams", "wave4-lobby-lock-teams", this.settings.lockTeams, (on) => {
        this.settings.lockTeams = on;
      }),
      wonder,
      this.toggle("Custom civs", "wave4-lobby-custom-civs", this.settings.customCivs, (on) => {
        this.settings.customCivs = on;
      }),
      this.toggle("Calamities", "wave4-lobby-calamities", this.settings.calamities, (on) => {
        this.settings.calamities = on;
      }),
    );

    const modes = this.doc.createElement("div");
    modes.className = "lm-toggles";
    const chooseMode = (requested: string) => {
      const {endAge,wonders}=this.settings;
      const reason=wonderRestriction(endAge,wonders);
      const id=availableMode(requested,endAge,wonders);
      this.settings.gameModeId = id;
      choice.value=id;
      const option=choice.querySelector<HTMLOptionElement>('[value="wonder_race"]');
      if(option)option.disabled=!!reason;
      wonder.disabled=endAge<FIRST_WONDER_AGE;
      wonder.dataset.on=String(!wonder.disabled && wonders);
      wonder.setAttribute("aria-pressed",wonder.dataset.on);
      wonder.title=wonder.disabled?reason:"Allow construction of Wonders";
      restriction.hidden=!reason;
      restriction.textContent=(requested!==id?"Switched to Standard Conquest. ":"")+reason;
      choice.setAttribute("aria-describedby",modeBlurb.id+(reason?" "+restriction.id:""));
      const mode = this.data.gameModes.find((m) => m.id === id);
      modeBlurb.textContent = victoryDescription(id,endAge,mode?.description??"");
      inlineDescription.textContent=modeBlurb.textContent;
      resources.replaceChildren(...this.data.resources.map((resource) => {
        const chip = this.doc.createElement("span");
        const icon = this.doc.createElement("img");
        icon.alt = "";
        icon.src = import.meta.env.BASE_URL + "assets/age1/portraits/" + resource.id + ".webp";
        const amount = this.doc.createElement("strong");
        amount.textContent = String(mode?.starting_resources[resource.id as keyof typeof mode.starting_resources] ?? 0);
        chip.append(icon, resource.name, amount);
        return chip;
      }));
      for (const button of modes.querySelectorAll("button")) {
        const key=button.dataset.mode!;
        button.disabled=key==="wonder_race" && !!reason;
        button.style.opacity=button.disabled?".54":"";
        const detail=this.data.gameModes.find(item=>item.id===key)?.description??"";
        button.title=button.disabled?reason:victoryDescription(key,endAge,detail);
        const active = String(button.dataset.mode === id);
        button.dataset.on = active;
        button.setAttribute("aria-pressed", active);
      }
    };
    for (const mode of this.data.gameModes) {
      const button = this.toggle(mode.name, `wave4-lobby-win-${mode.id}`, this.settings.gameModeId === mode.id,
        () => chooseMode(mode.id));
      button.dataset.mode = mode.id;
      modes.append(button);
    }
    chooseMode(this.settings.gameModeId);
    panel.append(fields, mapBlurb, stockTitle, resources);
    const rules = createPanel(this.doc, this.era, "lm-rules");
    const rulesHeading = this.doc.createElement("h2");
    rulesHeading.textContent = "Rules";
    const winHeading = this.doc.createElement("h3");
    winHeading.textContent = "Win condition";
    rules.append(rulesHeading, toggles, tribute, winHeading, modes, modeBlurb);
    return [panel, rules];
  }

  private renderCampaigns(): HTMLElement {
    const panel = createPanel(this.doc, this.era);
    const heading = this.doc.createElement("h2");
    heading.textContent = this.data.tutorialTitle;
    panel.append(heading);
    const tut = this.doc.createElement("ul");
    tut.dataset.testid = "wave4-lobby-tutorial";
    for (const mission of this.data.tutorialMissions) {
      const item = this.doc.createElement("li");
      item.textContent = `${mission.name} — ${mission.teaches}`;
      tut.append(item);
    }
    const storyHead = this.doc.createElement("h2");
    storyHead.textContent = this.data.storyTitle;
    const story = this.doc.createElement("ul");
    story.dataset.testid = "wave4-lobby-story";
    for (const mission of this.data.storyMissions) {
      const item = this.doc.createElement("li");
      item.textContent = `${mission.name} (${mission.ages}) — ${mission.objective}`;
      story.append(item);
    }
    panel.append(tut, storyHead, story);
    return panel;
  }

  private ageOptions(): Array<{ id: string; name: string }> {
    return this.data.ages
      .filter((age) => age.id >= this.data.lobby.start_age.min && age.id <= this.data.lobby.end_age.max)
      .map((age) => ({ id: String(age.id), name: `${age.id}. ${age.name}` }));
  }

  private selectField(
    label: string,
    testId: string,
    options: Array<{ id: string; name: string }>,
    value: string,
    onChange: (id: string) => void,
  ): HTMLElement {
    const wrap = this.doc.createElement("div");
    wrap.className = "lm-field";
    const lab = this.doc.createElement("label");
    lab.textContent = label;
    lab.htmlFor = testId;
    const select = this.doc.createElement("select");
    select.dataset.testid = testId;
    select.id = testId;
    for (const option of options) {
      const el = this.doc.createElement("option");
      el.value = option.id;
      el.textContent = option.name;
      if (option.id === value) el.selected = true;
      select.append(el);
    }
    select.addEventListener("change", () => onChange(select.value));
    wrap.append(lab, select);
    return wrap;
  }

  private toggle(label: string, testId: string, on: boolean, onChange: (value: boolean) => void): HTMLButtonElement {
    const btn = this.doc.createElement("button");
    btn.type = "button";
    btn.className = "lm-toggle";
    btn.dataset.testid = testId;
    btn.dataset.on = on ? "true" : "false";
    btn.setAttribute("aria-pressed", String(on));
    btn.textContent = label;
    btn.addEventListener("click", () => {
      const next = btn.dataset.on !== "true";
      btn.dataset.on = next ? "true" : "false";
      btn.setAttribute("aria-pressed", String(next));
      onChange(next);
    });
    return btn;
  }
}

function defaultFromUi(data: UiData): SkirmishLobbyConfig {
  const slotCount = Math.max(1, maxLobbySlots(data.mapSizes));
  const defaultCiv = data.civilizations[0]?.id ?? "";
  const defaultDiff = data.lobby.ai_difficulties[1] ?? data.lobby.ai_difficulties[0] ?? "";
  const enemy = data.lobby.diplomacy.stances.find((s) => s === "Enemy") ?? data.lobby.diplomacy.stances[0] ?? "";
  const ally = data.lobby.diplomacy.stances.find((s) => s === "Ally") ?? data.lobby.diplomacy.stances[0] ?? "";
  const slots: SkirmishSlotConfig[] = [];
  for (let i = 0; i < slotCount; i++) {
    slots.push({
      slot: i,
      occupied: i < 2,
      kind: i === 0 ? "human" : i === 1 ? "ai" : "closed",
      civId: data.civilizations[i % Math.max(1, data.civilizations.length)]?.id ?? defaultCiv,
      team: i === 0 ? 1 : 2,
      colorIndex: i % Math.max(1, data.teamColors.length),
      aiDifficulty: defaultDiff,
      handicapPct: data.lobby.handicap_pct.default,
      stance: i === 0 ? ally : enemy,
    });
  }
  const defaultMode = data.gameModes[0];
  const defaultSize =
    data.mapSizes.find((s) => s.id === "medium") ?? data.mapSizes.find((s) => s.max_players >= 4) ?? data.mapSizes[0];
  return {
    slots,
    mapTypeId: data.mapTypes[0]?.id ?? "",
    mapSizeId: defaultSize?.id ?? "",
    terrainTheme:"auto_age",
    mapLayoutVersion: DEFAULT_MAP_LAYOUT_VERSION,
    navalBerthVersion: 2,
    gameplayRulesVersion: 2,
    homeOrdersVersion: 1,
    crowdNavigationVersion: 3,
    populationCap: data.populationDefault,
    startAge: data.lobby.start_age.default,
    endAge: data.lobby.end_age.default,
    gameSpeed: data.lobby.game_speed[1] ?? data.lobby.game_speed[0] ?? "",
    gameModeId: defaultMode?.id ?? "",
    revealMap: data.lobby.reveal_map[0] ?? "",
    startingUnits: data.lobby.starting_units[0] ?? "",
    lockTeams: false,
    sharedVision: data.lobby.diplomacy.shared_vision_with_allies,
    diplomacy: true,
    tribute: data.lobby.diplomacy.tribute_all_6_resources,
    tributeTaxPct: data.lobby.diplomacy.tribute_default_tax_pct,
    wonders: data.lobby.toggles.wonders ?? true,
    customCivs: data.lobby.toggles.custom_civs ?? true,
    calamities: data.lobby.toggles.calamities ?? true,
    seed: 1,
  };
}
