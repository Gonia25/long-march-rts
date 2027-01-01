import { applyTheme } from "../theme/applyTheme";
import { createButton, createPanel } from "../theme/widgets";
import type { ThemeEraId } from "../theme/types";
import { maxLobbySlots } from "./loadUiData";
import type {
  PlayerSlotSettings,
  ScreenMount,
  SkirmishLobbyEvents,
  SkirmishSettings,
  UiData,
} from "./types";

export class SkirmishLobbyScreen implements ScreenMount {
  private readonly data: UiData;
  private readonly events: SkirmishLobbyEvents;
  private readonly doc: Document;
  private readonly era: ThemeEraId;
  private root: HTMLElement | null = null;
  private settings: SkirmishSettings;

  constructor(data: UiData, events: SkirmishLobbyEvents, era: ThemeEraId = "medieval", documentRef?: Document) {
    this.data = data;
    this.events = events;
    this.era = era;
    this.doc = documentRef ?? document;
    this.settings = defaultSettings(data);
  }

  getSettings(): SkirmishSettings {
    return structuredClone(this.settings);
  }

  mount(host: HTMLElement): void {
    this.unmount();
    applyTheme({ document: this.doc, era: this.era });
    const screen = this.doc.createElement("section");
    screen.className = "lm-screen";
    screen.dataset.testid = "screen-skirmish-lobby";
    const inner = this.doc.createElement("div");
    inner.className = "lm-screen-inner";
    const title = this.doc.createElement("h1");
    title.className = "lm-display";
    title.textContent = "Skirmish Lobby";
    inner.append(title);

    const grid = this.doc.createElement("div");
    grid.className = "lm-lobby";
    grid.append(this.renderSlots(), this.renderOptions());
    inner.append(grid);

    const actions = this.doc.createElement("div");
    actions.className = "lm-lobby-actions";
    const back = createButton(this.doc, "Back", { testId: "lobby-back" });
    back.addEventListener("click", () => this.events.onBack());
    const start = createButton(this.doc, "Start Match", { primary: true, testId: "lobby-start" });
    start.addEventListener("click", () => this.events.onStartSkirmish(this.getSettings()));
    actions.append(back, start);
    inner.append(actions);
    screen.append(inner);
    host.append(screen);
    this.root = screen;
  }

  unmount(): void {
    this.root?.remove();
    this.root = null;
  }

  private renderSlots(): HTMLElement {
    const panel = createPanel(this.doc, this.era);
    const heading = this.doc.createElement("h2");
    heading.textContent = "Players";
    panel.append(heading);
    for (const slot of this.settings.slots) {
      panel.append(this.renderSlot(slot));
    }
    return panel;
  }

  private renderSlot(slot: PlayerSlotSettings): HTMLElement {
    const row = this.doc.createElement("div");
    row.className = "lm-slot";
    row.dataset.testid = `lobby-slot-${slot.slot}`;

    const idx = this.doc.createElement("strong");
    idx.textContent = String(slot.slot + 1);

    const kind = this.doc.createElement("select");
    kind.dataset.testid = `lobby-kind-${slot.slot}`;
    for (const value of ["human", "ai", "closed"] as const) {
      const opt = this.doc.createElement("option");
      opt.value = value;
      opt.textContent = value === "human" ? "Human" : value === "ai" ? "AI" : "Closed";
      if (slot.kind === value) opt.selected = true;
      kind.append(opt);
    }
    kind.addEventListener("change", () => {
      slot.kind = kind.value as PlayerSlotSettings["kind"];
      slot.occupied = slot.kind !== "closed";
    });

    const civ = this.doc.createElement("select");
    civ.dataset.testid = `lobby-civ-${slot.slot}`;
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

    const colorWrap = this.doc.createElement("div");
    colorWrap.className = "lm-slot-color";
    const color = this.doc.createElement("select");
    this.data.teamColors.forEach((_hex, i) => {
      const el = this.doc.createElement("option");
      el.value = String(i);
      el.textContent = String(i + 1);
      el.title = `Color ${i + 1}`;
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
    diff.dataset.testid = `lobby-diff-${slot.slot}`;
    diff.setAttribute("aria-label",`Player ${slot.slot+1} AI difficulty`);
    diff.title="AI strategy difficulty; resources follow game mode and handicap.";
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

    row.append(idx, kind, civ, team, colorWrap, diff);
    return row;
  }

  private renderOptions(): HTMLElement {
    const panel = createPanel(this.doc, this.era);
    const heading = this.doc.createElement("h2");
    heading.textContent = "Match";
    panel.append(heading);
    const fields = this.doc.createElement("div");
    fields.className = "lm-fields";

    fields.append(this.selectField("Map type", "lobby-map-type", this.data.mapTypes.map((m) => ({ id: m.id, name: m.name })), this.settings.mapTypeId, (id) => {
      this.settings.mapTypeId = id;
    }));
    fields.append(this.selectField("Map size", "lobby-map-size", this.data.mapSizes.map((m) => ({ id: m.id, name: `${m.name} (${m.width_tiles}×${m.height_tiles})` })), this.settings.mapSizeId, (id) => {
      this.settings.mapSizeId = id;
    }));
    fields.append(this.selectField("Population cap", "lobby-pop", this.data.populationOptions.map((n) => ({ id: String(n), name: String(n) })), String(this.settings.populationCap), (id) => {
      this.settings.populationCap = Number(id);
    }));
    fields.append(this.selectField("Start age", "lobby-start-age", this.ageOptions(), String(this.settings.startAge), (id) => {
      this.settings.startAge = Number(id);
    }));
    fields.append(this.selectField("End age", "lobby-end-age", this.ageOptions(), String(this.settings.endAge), (id) => {
      this.settings.endAge = Number(id);
    }));
    fields.append(this.selectField("Game speed", "lobby-speed", this.data.lobby.game_speed.map((s) => ({ id: s, name: s })), this.settings.gameSpeed, (id) => {
      this.settings.gameSpeed = id;
    }));
    fields.append(this.selectField("Game mode", "lobby-mode", this.data.gameModes.map((m) => ({ id: m.id, name: m.name })), this.settings.gameModeId, (id) => {
      this.settings.gameModeId = id;
      const mode = this.data.gameModes.find((m) => m.id === id);
      if (mode !== undefined) {
        this.settings.startingResources = { ...mode.starting_resources };
        stock.replaceChildren(...this.stockNodes());
        modeBlurb.textContent = mode.description;
      }
    }));
    fields.append(this.selectField("Reveal map", "lobby-reveal", this.data.lobby.reveal_map.map((s) => ({ id: s, name: s })), this.settings.revealMap, (id) => {
      this.settings.revealMap = id;
    }));
    fields.append(this.selectField("Starting units", "lobby-start-units", this.data.lobby.starting_units.map((s) => ({ id: s, name: s })), this.settings.startingUnits, (id) => {
      this.settings.startingUnits = id;
    }));

    const stockLabel = this.doc.createElement("label");
    stockLabel.textContent = "Starting resources";
    const stock = this.doc.createElement("div");
    stock.className = "lm-stock";
    stock.dataset.testid = "lobby-starting-resources";
    stock.append(...this.stockNodes());
    const stockWrap = this.doc.createElement("div");
    stockWrap.className = "lm-field";
    stockWrap.append(stockLabel, stock);

    const winLabel = this.doc.createElement("label");
    winLabel.textContent = "Win conditions";
    const modeBlurb = this.doc.createElement("p");
    modeBlurb.dataset.testid = "lobby-mode-blurb";
    const currentMode = this.data.gameModes.find((m) => m.id === this.settings.gameModeId);
    modeBlurb.textContent = currentMode?.description ?? "";
    const winWrap = this.doc.createElement("div");
    winWrap.className = "lm-field";
    winWrap.dataset.testid = "lobby-win-conditions";
    winWrap.append(winLabel, modeBlurb);

    const toggles = this.doc.createElement("div");
    toggles.className = "lm-toggles";
    toggles.append(
      this.toggle("Diplomacy", "lobby-diplomacy", this.settings.diplomacy, (on) => {
        this.settings.diplomacy = on;
      }),
      this.toggle("Shared vision", "lobby-shared-vision", this.settings.sharedVision, (on) => {
        this.settings.sharedVision = on;
      }),
      this.toggle("Lock teams", "lobby-lock-teams", this.settings.lockTeams, (on) => {
        this.settings.lockTeams = on;
      }),
      this.toggle("Wonders", "lobby-wonders", this.settings.wonders, (on) => {
        this.settings.wonders = on;
      }),
      this.toggle("Custom civs", "lobby-custom-civs", this.settings.customCivs, (on) => {
        this.settings.customCivs = on;
      }),
      this.toggle("Calamities", "lobby-calamities", this.settings.calamities, (on) => {
        this.settings.calamities = on;
      }),
    );

    fields.append(stockWrap, winWrap, toggles);
    panel.append(fields);
    return panel;
  }

  private stockNodes(): HTMLElement[] {
    return this.data.resources.map((res) => {
      const chip = this.doc.createElement("span");
      const amount = this.settings.startingResources[res.id as keyof typeof this.settings.startingResources];
      chip.textContent = `${res.name} ${amount ?? 0}`;
      chip.style.color = res.color_hex;
      return chip;
    });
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
    const select = this.doc.createElement("select");
    select.dataset.testid = testId;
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
    btn.textContent = label;
    btn.addEventListener("click", () => {
      const next = btn.dataset.on !== "true";
      btn.dataset.on = next ? "true" : "false";
      onChange(next);
    });
    return btn;
  }
}

function defaultSettings(data: UiData): SkirmishSettings {
  const slotCount = Math.max(1, maxLobbySlots(data.mapSizes));
  const defaultCiv = data.civilizations[0]?.id ?? "";
  const defaultDiff = data.lobby.ai_difficulties[1] ?? data.lobby.ai_difficulties[0] ?? "";
  const slots: PlayerSlotSettings[] = [];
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
    });
  }
  const defaultMode = data.gameModes[0];
  const defaultSize = data.mapSizes.find((s) => s.id === "medium") ?? data.mapSizes.find((s) => s.max_players >= 4) ?? data.mapSizes[0];
  const defaultMap = data.mapTypes[0];
  return {
    slots,
    mapTypeId: defaultMap?.id ?? "",
    mapSizeId: defaultSize?.id ?? "",
    populationCap: data.populationDefault,
    startAge: data.lobby.start_age.default,
    endAge: data.lobby.end_age.default,
    gameSpeed: data.lobby.game_speed[1] ?? data.lobby.game_speed[0] ?? "",
    gameModeId: defaultMode?.id ?? "",
    startingResources: defaultMode !== undefined ? { ...defaultMode.starting_resources } : { food: 0, water: 0, wood: 0, stone: 0, gold: 0, copper: 0 },
    revealMap: data.lobby.reveal_map[0] ?? "",
    startingUnits: data.lobby.starting_units[0] ?? "",
    lockTeams: false,
    sharedVision: data.lobby.diplomacy.shared_vision_with_allies,
    diplomacy: true,
    wonders: data.lobby.toggles.wonders ?? true,
    customCivs: data.lobby.toggles.custom_civs ?? true,
    calamities: data.lobby.toggles.calamities ?? true,
  };
}
