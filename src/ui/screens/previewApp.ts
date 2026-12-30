/**
 * Standalone UI preview. HUD stocks come from the selected mode in `/data/modes.json`.
 * Option lists still load from `/data/*.json`.
 */

import { applyTheme, setThemeEra } from "../theme/applyTheme";
import { themeEraFromAge } from "../theme/eras";
import {
  attachTooltip,
  createAttackMoveButton,
  createButton,
  createCommandConsole,
  createCommandGrid,
  createEndScreen,
  createEraBanner,
  createFilterBar,
  createIdleCounter,
  createLoadingScreen,
  createMinimapFrame,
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
  const mode = data.gameModes.find((item) => item.id === "standard") ?? data.gameModes[0];
  const stocks = data.resources.map((res) => {
    const key = res.id as keyof UiData["gameModes"][number]["starting_resources"];
    return {
      id: res.id,
      name: res.name,
      colorHex: res.color_hex,
      amount: mode?.starting_resources[key] ?? 0,
    };
  });
  const field = doc.createElement("canvas");
  field.className = "lm-hud-battlefield";
  field.width = 1366;
  field.height = 1024;
  paintBattlefield(field);
  gallery.append(field);
  gallery.append(createResourceBar(doc, stocks));

  const bannerAge = data.ages.find((age) => themeEraFromAge(age.id, data.ages) === era);
  if (bannerAge !== undefined) {
    const banner = createEraBanner(doc, era, bannerAge.name, bannerAge.era);
    banner.style.top = "18%";
    gallery.append(banner);
  }

  const consoleBar = doc.createElement("div");
  consoleBar.className = "lm-hud-console";
  consoleBar.dataset.testid = "theme-hud-console";
  const mini = doc.createElement("canvas");
  mini.width = 214;
  mini.height = 214;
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

  const portrait = createCommandConsole(doc, era, {
    unitName: "Host Captain",
    unitClass: "Selected warband",
    hp: 86,
    hpMax: 100,
    stats: [
      { label: "Stance", value: "Hold" },
      { label: "Order", value: "Ready" },
      { label: "Formation", value: "Line" },
      { label: "Morale", value: "Steady" },
    ],
    commands: [],
  });
  const commands = createCommandGrid(doc, era, [
    { id: "move", label: "Move" },
    { id: "stop", label: "Stop" },
    { id: "hold", label: "Hold" },
    { id: "attack", label: "Attack" },
    { id: "patrol", label: "Patrol" },
    { id: "build", label: "Build" },
    { id: "gather", label: "Gather" },
    { id: "stance", label: "Stance" },
  ]);
  consoleBar.append(frame, portrait, commands);
  gallery.append(consoleBar);

  const bc = doc.createElement("div");
  bc.className = "lm-hud-bc";
  bc.style.bottom = "calc(17.4rem + var(--lm-safe-b))";
  bc.append(createFilterBar(doc, data.controls.filterToggles, data.controls.filterToggles[0] ?? "All"));
  gallery.append(bc);

  const toasts = createToastHost(doc);
  toasts.style.top = "calc(5.8rem + var(--lm-safe-t))";
  toasts.style.bottom = "auto";
  gallery.append(toasts);
  pushToast(toasts, "Idle civilians are waiting by the timber.");
  attachTooltip(idleCiv, "Tap to cycle idle civilians");
  return gallery;
}

function paintBattlefield(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext("2d");
  if (ctx === null) return;
  const w = canvas.width;
  const h = canvas.height;
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = Math.sin(x * 0.017 + y * 0.013) * 0.5 + 0.5;
      const m = Math.sin(x * 0.041 - y * 0.03) * 0.5 + 0.5;
      const i = (y * w + x) * 4;
      img.data[i] = 48 + n * 26 + m * 10;
      img.data[i + 1] = 72 + n * 32 + m * 8;
      img.data[i + 2] = 32 + n * 12;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  ctx.fillStyle = "rgba(70, 58, 32, 0.28)";
  ctx.beginPath();
  ctx.ellipse(w * 0.28, h * 0.62, 180, 70, -0.3, 0, Math.PI * 2);
  ctx.ellipse(w * 0.7, h * 0.48, 150, 54, 0.2, 0, Math.PI * 2);
  ctx.fill();

  const bank = ctx.createLinearGradient(w * 0.38, 0, w * 0.56, 0);
  bank.addColorStop(0, "#6a7a40");
  bank.addColorStop(0.5, "#3d6a58");
  bank.addColorStop(1, "#6a7a40");
  ctx.fillStyle = bank;
  ctx.beginPath();
  ctx.moveTo(w * 0.4, 0);
  for (let y = 0; y <= h; y += 8) ctx.lineTo(w * 0.4 + Math.sin(y * 0.018) * 26, y);
  for (let y = h; y >= 0; y -= 8) ctx.lineTo(w * 0.56 + Math.sin(y * 0.018) * 26, y);
  ctx.fill();
  const river = ctx.createLinearGradient(w * 0.44, 0, w * 0.52, 0);
  river.addColorStop(0, "#1e4e64");
  river.addColorStop(0.5, "#3a86a0");
  river.addColorStop(1, "#1e4e64");
  ctx.fillStyle = river;
  ctx.beginPath();
  ctx.moveTo(w * 0.44, 0);
  for (let y = 0; y <= h; y += 8) ctx.lineTo(w * 0.44 + Math.sin(y * 0.018) * 22, y);
  for (let y = h; y >= 0; y -= 8) ctx.lineTo(w * 0.52 + Math.sin(y * 0.018) * 22, y);
  ctx.fill();
  ctx.strokeStyle = "rgba(220, 240, 255, 0.28)";
  ctx.beginPath();
  for (let y = 0; y <= h; y += 10) {
    const x = w * 0.48 + Math.sin(y * 0.03) * 8;
    if (y === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  for (let i = 0; i < 90; i++) {
    const x = (i * 97) % w;
    const y = (i * 53) % h;
    if (x > w * 0.4 && x < w * 0.56) continue;
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.beginPath();
    ctx.ellipse(x + 8, y + 20, 10, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#3a2814";
    ctx.fillRect(x + 6, y + 12, 3, 8);
    if (i % 3 === 0) {
      ctx.fillStyle = i % 2 === 0 ? "#2f6230" : "#3d7040";
      ctx.beginPath();
      ctx.ellipse(x + 8, y + 8, 11, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#4a8448";
      ctx.beginPath();
      ctx.ellipse(x + 4, y + 6, 6, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      for (let tier = 0; tier < 4; tier++) {
        const top = y + tier * 4;
        const wide = 9 - tier;
        ctx.fillStyle = tier === 0 ? "#4a8a4c" : tier === 1 ? "#3d7c42" : tier === 2 ? "#2a5c30" : "#1e4424";
        ctx.beginPath();
        ctx.moveTo(x + 8, top);
        ctx.quadraticCurveTo(x + 8 + wide * 0.7, top + 6, x + 8 + wide, top + 11);
        ctx.quadraticCurveTo(x + 8, top + 8, x + 8 - wide, top + 11);
        ctx.quadraticCurveTo(x + 8 - wide * 0.7, top + 6, x + 8, top);
        ctx.fill();
      }
    }
  }

  ctx.fillStyle = "rgba(90, 70, 40, 0.35)";
  ctx.beginPath();
  ctx.moveTo(w * 0.18, h * 0.7);
  ctx.quadraticCurveTo(w * 0.4, h * 0.62, w * 0.62, h * 0.4);
  ctx.lineTo(w * 0.64, h * 0.43);
  ctx.quadraticCurveTo(w * 0.4, h * 0.66, w * 0.2, h * 0.74);
  ctx.fill();
  for (let i = 0; i < 8; i++) {
    const x = w * 0.58 + (i % 4) * 16;
    const y = h * 0.42 + Math.floor(i / 4) * 14;
    ctx.fillStyle = i % 2 === 0 ? "#d4af37" : "#8b3a2a";
    ctx.fillRect(x, y, 6, 8);
  }
  const stone = ctx.createLinearGradient(w * 0.6, h * 0.18, w * 0.76, h * 0.36);
  stone.addColorStop(0, "#b0aaa0");
  stone.addColorStop(1, "#6a665c");
  ctx.fillStyle = stone;
  ctx.fillRect(w * 0.62, h * 0.26, 86, 64);
  ctx.fillRect(w * 0.6, h * 0.2, 22, 84);
  ctx.fillRect(w * 0.72, h * 0.2, 22, 84);
  ctx.fillStyle = "#5a2030";
  ctx.beginPath();
  ctx.moveTo(w * 0.6, h * 0.2);
  ctx.lineTo(w * 0.622, h * 0.14);
  ctx.lineTo(w * 0.644, h * 0.2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w * 0.72, h * 0.2);
  ctx.lineTo(w * 0.742, h * 0.14);
  ctx.lineTo(w * 0.764, h * 0.2);
  ctx.fill();
  ctx.fillStyle = "#f0d78c";
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) ctx.fillRect(w * 0.64 + col * 18, h * 0.3 + row * 16, 8, 10);
  }
  const hutAt = (hx: number, hy: number, s: number): void => {
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath();
    ctx.ellipse(hx, hy + 8, 28 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#8a8074";
    ctx.beginPath();
    ctx.ellipse(hx, hy + 2, 26 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#8a6230";
    ctx.beginPath();
    ctx.ellipse(hx, hy - 10 * s, 24 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2a4a78";
    ctx.fillRect(hx - 20 * s, hy - 16 * s, 40 * s, 5 * s);
    ctx.fillStyle = "#6a3a18";
    ctx.beginPath();
    ctx.moveTo(hx - 30 * s, hy - 18 * s);
    ctx.quadraticCurveTo(hx, hy - 48 * s, hx + 30 * s, hy - 18 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#2a180c";
    ctx.fillRect(hx - 5 * s, hy - 8 * s, 10 * s, 14 * s);
  };
  hutAt(w * 0.24, h * 0.6, 1.15);
  hutAt(w * 0.3, h * 0.66, 0.9);
  ctx.fillStyle = "#6a4a28";
  for (let i = 0; i < 18; i++) {
    const px = w * 0.16 + i * 11;
    ctx.fillRect(px, h * 0.52, 5, 28);
    ctx.beginPath();
    ctx.moveTo(px, h * 0.52);
    ctx.lineTo(px + 2.5, h * 0.5);
    ctx.lineTo(px + 5, h * 0.52);
    ctx.fill();
  }

  const shaft = ctx.createLinearGradient(w * 0.7, 0, w * 0.45, h);
  shaft.addColorStop(0, "rgba(255, 220, 150, 0.12)");
  shaft.addColorStop(1, "transparent");
  ctx.fillStyle = shaft;
  ctx.fillRect(0, 0, w, h);
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.4, 80, w * 0.5, h * 0.5, h * 0.72);
  vig.addColorStop(0, "transparent");
  vig.addColorStop(1, "rgba(0,0,0,0.4)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}

function paintMockMinimap(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext("2d");
  if (ctx === null) return;
  const s = canvas.width;
  ctx.fillStyle = "#1c2a18";
  ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = "#2a4a6a";
  ctx.fillRect(s * 0.42, 0, s * 0.14, s);
  ctx.fillStyle = "#3a5a28";
  for (let i = 0; i < 22; i++) {
    ctx.fillRect((i * 37) % (s - 12), (i * 53) % (s - 12), 10, 8);
  }
  ctx.fillStyle = "#c94a38";
  ctx.fillRect(24, 40, 5, 5);
  ctx.fillStyle = "#e5b432";
  ctx.fillRect(s - 70, 88, 5, 5);
  ctx.fillStyle = "#d4a054";
  ctx.fillRect(36, s - 70, 9, 9);
  ctx.fillStyle = "#c94a38";
  ctx.fillRect(s - 60, 36, 9, 9);
  ctx.strokeStyle = "#f0d78c";
  ctx.strokeRect(s * 0.28, s * 0.38, s * 0.24, s * 0.18);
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
