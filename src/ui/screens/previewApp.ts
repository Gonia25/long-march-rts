/**
 * Standalone UI preview. Mock stocks are presentation samples, not gameplay tables.
 * Option lists still load from `/data/*.json`.
 */

import { applyTheme, setThemeEra } from "../theme/applyTheme";
import { themeEraFromAge } from "../theme/eras";
import {
  attachTooltip,
  createAttackMoveButton,
  createButton,
  createEndScreen,
  createEraBanner,
  createFilterBar,
  createIdleCounter,
  createLoadingScreen,
  createMinimapFrame,
  createPanel,
  createResourceBar,
  createToastHost,
  pushToast,
} from "../theme/widgets";
import { THEME_ERA_IDS, type ThemeEraId } from "../theme/types";
import { CampaignSelectScreen } from "./CampaignSelect";
import { loadUiData } from "./loadUiData";
import { MainMenuScreen } from "./MainMenu";
import { saveMixerLevels } from "../../audio/mixerSettings";
import { OptionsScreen } from "./OptionsScreen";
import { PauseMenuScreen } from "./PauseMenu";
import { SkirmishLobbyScreen } from "./SkirmishLobby";
import { StatsScreen } from "./StatsScreen";
import type { ScreenMount, StatsScreenData, UiData } from "./types";

const SCREENS = [
  "menu",
  "lobby",
  "campaign",
  "options",
  "pause",
  "stats",
  "hud",
  "loading",
  "victory",
  "defeat",
  "era",
  "credits",
] as const;

type PreviewScreen = (typeof SCREENS)[number];

function isPreviewScreen(value: string): value is PreviewScreen {
  return (SCREENS as readonly string[]).includes(value);
}

function isThemeEra(value: string): value is ThemeEraId {
  return (THEME_ERA_IDS as readonly string[]).includes(value);
}

export async function bootUiPreview(host: HTMLElement): Promise<void> {
  const doc = host.ownerDocument;
  applyTheme({ document: doc, era: "medieval", root: doc.documentElement });
  doc.body.style.margin = "0";
  doc.body.style.background = "var(--lm-bg)";
  doc.documentElement.dataset.uiPreview = "loading";

  const data = await loadUiData();
  const params = new URLSearchParams(window.location.search);
  let screen: PreviewScreen = isPreviewScreen(params.get("screen") ?? "") ? (params.get("screen") as PreviewScreen) : "menu";
  let era: ThemeEraId = isThemeEra(params.get("era") ?? "") ? (params.get("era") as ThemeEraId) : "medieval";

  const nav = doc.createElement("div");
  nav.className = "lm-preview-nav";
  nav.dataset.testid = "preview-nav";
  const stage = doc.createElement("div");
  stage.className = "lm-preview-stage";
  stage.dataset.testid = "preview-stage";
  host.replaceChildren(nav, stage);

  let current: ScreenMount | null = null;

  const show = (next: PreviewScreen, nextEra: ThemeEraId = era): void => {
    screen = next;
    era = nextEra;
    setThemeEra(doc.documentElement, era);
    current?.unmount();
    current = null;
    stage.replaceChildren();
    const url = new URL(window.location.href);
    url.searchParams.set("screen", screen);
    url.searchParams.set("era", era);
    window.history.replaceState(null, "", url);
    current = mountScreen(stage, data, screen, era, (action) => {
      if (action === "skirmish") show("lobby");
      else if (action === "campaign" || action === "tutorial") show("campaign");
      else if (action === "options") show("options");
      else if (action === "credits") show("credits");
      else show("menu");
    });
    doc.documentElement.dataset.uiPreview = "ready";
    doc.documentElement.dataset.previewScreen = screen;
  };

  for (const id of SCREENS) {
    const btn = createButton(doc, id, { testId: `preview-nav-${id}` });
    btn.addEventListener("click", () => show(id));
    nav.append(btn);
  }
  for (const id of THEME_ERA_IDS) {
    const btn = createButton(doc, id, { testId: `preview-era-${id}` });
    btn.addEventListener("click", () => show(screen, id));
    nav.append(btn);
  }

  show(screen, era);
}

function mountScreen(
  stage: HTMLElement,
  data: UiData,
  screen: PreviewScreen,
  era: ThemeEraId,
  onMenu: (action: string) => void,
): ScreenMount {
  if (screen === "menu") {
    const view = new MainMenuScreen({ onAction: (action) => onMenu(action) }, era);
    view.mount(stage);
    return view;
  }
  if (screen === "lobby") {
    const view = new SkirmishLobbyScreen(
      data,
      {
        onBack: () => onMenu("back"),
        onStartSkirmish: () => undefined,
      },
      era,
    );
    view.mount(stage);
    return view;
  }
  if (screen === "campaign") {
    const view = new CampaignSelectScreen(
      data,
      {
        onBack: () => onMenu("back"),
        onStartMission: () => undefined,
      },
      era,
    );
    view.mount(stage);
    return view;
  }
  if (screen === "options") {
    const view = new OptionsScreen(
      data,
      {
        onBack: () => onMenu("back"),
        onChange: (values) => {
          saveMixerLevels({
            master: values.masterVolume,
            music: values.musicVolume,
            sfx: values.sfxVolume,
            voice: values.voiceVolume,
          });
        },
      },
      era,
    );
    view.mount(stage);
    return view;
  }
  if (screen === "pause") {
    const view = new PauseMenuScreen(
      {
        onResume: () => undefined,
        onOptions: () => onMenu("options"),
        onSave: () => undefined,
        onLoad: () => undefined,
        onSurrender: () => undefined,
        onQuit: () => onMenu("back"),
      },
      era,
    );
    view.mount(stage);
    return view;
  }
  if (screen === "stats") {
    const view = new StatsScreen(mockStats(data), { onContinue: () => onMenu("back") }, era);
    view.mount(stage);
    return view;
  }
  const overlay = new OverlayPreview(stage, data, screen, era);
  overlay.mount(stage);
  return overlay;
}

class OverlayPreview implements ScreenMount {
  constructor(
    private readonly stage: HTMLElement,
    private readonly data: UiData,
    private readonly screen: PreviewScreen,
    private readonly era: ThemeEraId,
  ) {}

  mount(host: HTMLElement): void {
    const doc = host.ownerDocument;
    if (this.screen === "hud") {
      host.append(buildHudGallery(doc, this.data, this.era));
      return;
    }
    if (this.screen === "loading") {
      host.append(createLoadingScreen(doc, this.era, "Long March", 0.62));
      return;
    }
    if (this.screen === "victory") {
      host.append(createEndScreen(doc, this.era, "victory", "Victory", "The river holds. Your banners still fly."));
      return;
    }
    if (this.screen === "defeat") {
      host.append(createEndScreen(doc, this.era, "defeat", "Defeat", "The march is broken. Raise a new host."));
      return;
    }
    if (this.screen === "era") {
      const age = this.data.ages.find((item) => themeEraFromAge(item.id, this.data.ages) === this.era) ?? this.data.ages[0];
      const stage = doc.createElement("div");
      stage.className = "lm-era-stage";
      stage.append(createEraBanner(doc, this.era, age?.name ?? "New Age", age?.summary ?? "The civilization advances."));
      host.append(stage);
      return;
    }
    const credits = doc.createElement("section");
    credits.className = "lm-screen";
    credits.dataset.testid = "screen-credits";
    const card = doc.createElement("div");
    card.className = "lm-panel lm-pause-card";
    const h = doc.createElement("h1");
    h.className = "lm-display";
    h.textContent = "Credits";
    const p = doc.createElement("p");
    p.textContent = "Long March is an original free RTS. Type, frames, and icons in this kit are original procedural work. Fonts are SIL OFL, self-hosted.";
    card.append(h, p);
    credits.append(card);
    host.append(credits);
  }

  unmount(): void {
    this.stage.replaceChildren();
  }
}

function buildHudGallery(doc: Document, data: UiData, era: ThemeEraId): HTMLElement {
  const gallery = doc.createElement("section");
  gallery.className = "lm-hud-gallery";
  gallery.dataset.testid = "screen-hud-gallery";
  const stocks = data.resources.map((res, i) => ({
    id: res.id,
    name: res.name,
    colorHex: res.color_hex,
    amount: 120 + i * 35,
    incomePerMin: 40 + i * 8,
  }));
  gallery.append(createResourceBar(doc, stocks));

  const bl = doc.createElement("div");
  bl.className = "lm-hud-bl";
  const mini = doc.createElement("canvas");
  mini.width = 176;
  mini.height = 176;
  mini.dataset.testid = "theme-minimap-canvas";
  paintMockMinimap(mini);
  const frame = createMinimapFrame(doc, mini);
  const attack = createAttackMoveButton(doc, data.controls.attackMoveLabel);
  attack.style.position = "absolute";
  attack.style.left = "-0.4rem";
  attack.style.top = "-0.4rem";
  const idleCiv = createIdleCounter(doc, "civilian", 3);
  idleCiv.style.position = "absolute";
  idleCiv.style.left = "-0.4rem";
  idleCiv.style.bottom = "-0.4rem";
  const idleMil = createIdleCounter(doc, "military", 1);
  idleMil.style.position = "absolute";
  idleMil.style.right = "-0.4rem";
  idleMil.style.bottom = "-0.4rem";
  frame.append(attack, idleCiv, idleMil);
  bl.append(frame);
  gallery.append(bl);

  const bc = doc.createElement("div");
  bc.className = "lm-hud-bc";
  bc.append(createFilterBar(doc, data.controls.filterToggles, data.controls.filterToggles[0] ?? "All"));
  gallery.append(bc);

  const bannerAge = data.ages.find((age) => themeEraFromAge(age.id, data.ages) === era);
  if (bannerAge !== undefined) {
    const banner = createEraBanner(doc, era, bannerAge.name, bannerAge.era);
    banner.style.top = "22%";
    gallery.append(banner);
  }

  const command = createPanel(doc, era, "lm-hud-command");
  const commandTitle = doc.createElement("h2");
  commandTitle.className = "lm-display";
  commandTitle.textContent = "Command";
  const commandBody = doc.createElement("p");
  commandBody.textContent = "Select a host, then tap A and a destination to attack-move.";
  command.append(commandTitle, commandBody);
  gallery.append(command);

  const toasts = createToastHost(doc);
  gallery.append(toasts);
  pushToast(toasts, "Idle civilians are waiting by the timber.");
  attachTooltip(idleCiv, "Tap to cycle idle civilians");
  return gallery;
}

function paintMockMinimap(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext("2d");
  if (ctx === null) return;
  ctx.fillStyle = "#1c2a18";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#2a4a6a";
  ctx.fillRect(70, 0, 28, canvas.height);
  ctx.fillStyle = "#3a5a28";
  for (let i = 0; i < 18; i++) {
    ctx.fillRect((i * 37) % 160, (i * 53) % 160, 10, 8);
  }
  ctx.fillStyle = "#c94a38";
  ctx.fillRect(24, 40, 4, 4);
  ctx.fillStyle = "#e5b432";
  ctx.fillRect(130, 88, 4, 4);
  ctx.fillStyle = "#d4a054";
  ctx.fillRect(36, 120, 8, 8);
  ctx.fillStyle = "#c94a38";
  ctx.fillRect(128, 36, 8, 8);
  ctx.strokeStyle = "#f0d78c";
  ctx.strokeRect(48, 70, 42, 32);
}

function mockStats(data: UiData): StatsScreenData {
  const a = data.civilizations[0]?.name ?? "Player 1";
  const b = data.civilizations[1]?.name ?? "Player 2";
  return {
    outcome: "victory",
    title: "After Action",
    durationLabel: "42 min",
    players: [a, b],
    military: [
      { label: "Kills", values: ["184", "121"] },
      { label: "Losses", values: ["97", "160"] },
    ],
    economy: data.resources.map((res, i) => ({
      label: `${res.name} gathered`,
      values: [String(2400 + i * 180), String(1980 + i * 140)],
    })),
    tech: [
      { label: "Final age", values: [data.ages[8]?.name ?? "—", data.ages[7]?.name ?? "—"] },
    ],
    score: [{ label: "Overall", values: ["8120", "6440"] }],
    timeline: [4, 8, 7, 12, 18, 16, 22, 28, 26, 34, 40, 38],
  };
}
