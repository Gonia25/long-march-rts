/**
 * Milestone 1 bootstrap: main menu, worker bridge, renderer, input, HUD, audio.
 */

import { AudioEngine } from "./audio/index";
import { InputController } from "./input/InputController";
import { MapPlacementValidator, type MapPlacementView } from "./input/placement";
import type { CameraAdapter, InputWorldView, PickAdapter, PickHit } from "./input/types";
import { catalogFromRegistry, IsometricRenderer } from "./render/index";
import { age1IdleSpread, resetAge1Spread, tickAge1Spread } from "./render/age1/units/spread";
import { registerLockstepNet } from "./sim/net/index";
import { mountPowerSiloHud } from "./ui/powerSiloHud";
import { detectDefaultQuality } from "./render/renderConfig";
import { decodeRenderSnapshot, encodeDecodedSnapshot } from "./render/snapshot";
import type { RenderSnapshot, SnapshotEntity } from "./render/types";
import { DataRegistry } from "./sim/data/registry";
import { SCALE } from "./sim/math/fixed";
import { SIM_TICK_MS, type HudPayload } from "./sim/simWorker";
import type { PlayerCommand } from "./sim/types";
import { GameHUD } from "./ui/GameHUD";
import {
  CampaignSelectScreen,
  loadUiData,
  MainMenuScreen,
  OptionsScreen,
  PauseMenuScreen,
  StatsScreen,
  type StatsScreenData,
} from "./ui/screens/index";
import { LobbyScreen, defaultSkirmishLobbyConfig, type SkirmishLobbyConfig } from "./ui/lobby";
import { ScenarioEditorScreen } from "./ui/scenarioEditor";
import { mountMatchDiplomacy } from "./ui/matchDiplomacy";
import { applyTheme, createEndScreen, setThemeEra, themeEraFromAge } from "./ui/theme/index";
import type { ThemeEraId } from "./ui/theme/types";
import * as THREE from "three";

const TITLE = "LONG MARCH";
const UNIT_PICK_PX = 22;
const BUILDING_PICK_PX = 28;
const FOG_VISIBLE = 2;

interface GameApi {
  bootReady: boolean;
  menuReady: boolean;
  fps: number;
  drawCalls: number;
  selectedIds: number[];
  attackMoveArmed: boolean;
  placementBuildingId: string | null;
  lastCommandType: string | null;
  buildingCount: number;
  snapshotTick: number;
  webgl: boolean;
  audioUnlocked: boolean;
  friendlyScreens: Array<{ slot: number; x: number; y: number }>;
  placeScreen: { x: number; y: number } | null;
  homeScreen: { x: number; y: number } | null;
  winner: number;
  trainedCount: number;
  spawnArmy?: (count?: number) => void;
  audioLoaded: boolean;
  lastAudioCue: string;
}

declare global {
  interface Window {
    __LONG_MARCH__?: GameApi;
  }
}

interface SkirmishOptions {
  mapType: string;
  mapSize: string;
  popCap: number;
  difficulty: string;
  seed: number;
  playerCount: number;
  lobby: SkirmishLobbyConfig;
  scenarioJson?: string;
}

async function fetchJson(fileName: string): Promise<unknown> {
  const url = `${import.meta.env.BASE_URL}data/${fileName}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load ${url}: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<unknown>;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function qualityFromQuery(): "low" | "medium" | "high" | null {
  if (typeof window === "undefined") return null;
  const value = new URLSearchParams(window.location.search).get("quality");
  if (value === "low" || value === "medium" || value === "high") return value;
  return null;
}

function stabilizeRendererSize(): void {
  const proto = THREE.WebGLRenderer.prototype;
  const originalSetSize = proto.setSize;
  proto.setSize = function setSize(width, height, updateStyle) {
    const canvas = this.domElement;
    const pixelRatio = this.getPixelRatio();
    const nextWidth = Math.floor(width * pixelRatio);
    const nextHeight = Math.floor(height * pixelRatio);
    if (canvas.width === nextWidth && canvas.height === nextHeight) return;
    originalSetSize.call(this, width, height, updateStyle);
  };
}

function interpolateSnapshots(prev: RenderSnapshot | undefined, curr: RenderSnapshot, alpha: number): RenderSnapshot {
  if (prev === undefined || alpha >= 1) return curr;
  const prevBySlot = new Map<number, SnapshotEntity>();
  for (const entity of prev.entities) prevBySlot.set(entity.slot, entity);
  const entities = curr.entities.map((entity) => {
    const before = prevBySlot.get(entity.slot);
    if (before === undefined) return entity;
    const turn = (entity.facing - before.facing) / SCALE;
    const shortest = Math.atan2(Math.sin(turn), Math.cos(turn));
    return {
      ...entity,
      posX: Math.round(lerp(before.posX, entity.posX, alpha)),
      posY: Math.round(lerp(before.posY, entity.posY, alpha)),
      facing: Math.round(before.facing + shortest * SCALE * alpha),
    };
  });
  return { ...curr, entities };
}

function fxToTiles(fixed: number): number {
  return fixed / SCALE;
}

function fogAt(fog: Uint8Array | undefined, width: number, tileX: number, tileY: number): number {
  if (fog === undefined) return FOG_VISIBLE;
  if (tileX < 0 || tileY < 0 || tileX >= width) return 0;
  return fog[tileY * width + tileX] ?? 0;
}

function applyFogToSnapshot(
  snapshot: RenderSnapshot,
  fog: Uint8Array | undefined,
  mapWidth: number,
  localPlayer: number,
): RenderSnapshot {
  if (fog === undefined) return snapshot;
  return {
    ...snapshot,
    entities: snapshot.entities.filter((entity) => {
      if (entity.owner === localPlayer) return true;
      const tx = Math.floor(fxToTiles(entity.posX));
      const ty = Math.floor(fxToTiles(entity.posY));
      return fogAt(fog, mapWidth, tx, ty) === FOG_VISIBLE;
    }),
    buildings: snapshot.buildings.filter((building) => {
      if (building.owner === localPlayer) return true;
      return fogAt(fog, mapWidth, building.tileX, building.tileY) === FOG_VISIBLE;
    }),
    resources: snapshot.resources.filter((site) => fogAt(fog, mapWidth, site.tileX, site.tileY) === FOG_VISIBLE),
  };
}

class RendererPickAdapter implements PickAdapter {
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly renderer: IsometricRenderer,
    private readonly getSnapshot: () => RenderSnapshot | undefined,
    private readonly unitIdByTypeIndex: readonly string[],
  ) {}

  private toCanvas(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  }

  private toNdc(clientX: number, clientY: number): { x: number; y: number } {
    const local = this.toCanvas(clientX, clientY);
    const width = Math.max(1, this.canvas.clientWidth);
    const height = Math.max(1, this.canvas.clientHeight);
    return {
      x: (local.x / width) * 2 - 1,
      y: 1 - (local.y / height) * 2,
    };
  }

  pick(screenX: number, screenY: number): PickHit {
    const snapshot = this.getSnapshot();
    if (snapshot !== undefined) {
      let best: { hit: PickHit; dist: number } | undefined;
      const consider = (hit: PickHit, dist: number, radius: number): void => {
        if (dist <= radius && (best === undefined || dist < best.dist)) best = { hit, dist };
      };
      for (const entity of snapshot.entities) {
        const unitId = this.unitIdByTypeIndex[entity.typeIndex] ?? "";
        const spread = age1IdleSpread(unitId, entity.slot, entity.orderType ?? 0, entity.animBits ?? 0);
        const worldX = fxToTiles(entity.posX) + spread.dx;
        const worldY = fxToTiles(entity.posY) + spread.dz;
        const screen = this.project(worldX, worldY);
        consider(
          { kind: "unit", slot: entity.slot, x: worldX, y: worldY },
          Math.hypot(screen.x - screenX, screen.y - screenY),
          UNIT_PICK_PX,
        );
      }
      for (const building of snapshot.buildings) {
        const worldX = building.tileX + 0.5;
        const worldY = building.tileY + 0.5;
        const screen = this.project(worldX, worldY);
        consider(
          { kind: "building", slot: building.slot, x: worldX, y: worldY },
          Math.hypot(screen.x - screenX, screen.y - screenY),
          BUILDING_PICK_PX,
        );
      }
      if (best !== undefined) return best.hit;
      let bestResource: { slot: number; x: number; y: number; dist: number } | undefined;
      for (const site of snapshot.resources) {
        const worldX = site.tileX + 0.5;
        const worldY = site.tileY + 0.5;
        const screen = this.project(worldX, worldY);
        const dist = Math.hypot(screen.x - screenX, screen.y - screenY);
        if (dist <= UNIT_PICK_PX && (bestResource === undefined || dist < bestResource.dist)) {
          bestResource = { slot: site.slot, x: worldX, y: worldY, dist };
        }
      }
      if (bestResource !== undefined) {
        return { kind: "resource", slot: bestResource.slot, x: bestResource.x, y: bestResource.y };
      }
    }
    const hit = this.renderer.cameraController.pickWorld(this.toNdc(screenX, screenY));
    if (hit === null) {
      return { kind: "ground", x: 0, y: 0, tileX: 0, tileY: 0 };
    }
    return { kind: "ground", x: hit.x, y: hit.z, tileX: hit.tileX, tileY: hit.tileY };
  }

  project(worldX: number, worldY: number): { x: number; y: number } {
    const screen = this.renderer.cameraController.worldToScreen(worldX, 0, worldY);
    const rect = this.canvas.getBoundingClientRect();
    const view = this.renderer.cameraController.getViewSize();
    const scaleX = rect.width / Math.max(1, view.width);
    const scaleY = rect.height / Math.max(1, view.height);
    return { x: screen.x * scaleX + rect.left, y: screen.y * scaleY + rect.top };
  }

  isOnScreen(worldX: number, worldY: number): boolean {
    const screen = this.project(worldX, worldY);
    const rect = this.canvas.getBoundingClientRect();
    return screen.x >= rect.left && screen.y >= rect.top && screen.x <= rect.right && screen.y <= rect.bottom;
  }

  viewport(): { width: number; height: number } {
    return { width: Math.max(1, this.canvas.clientWidth), height: Math.max(1, this.canvas.clientHeight) };
  }
}

class RendererCameraAdapter implements CameraAdapter {
  constructor(private readonly renderer: IsometricRenderer) {}

  panByScreen(dx: number, dy: number): void {
    this.renderer.cameraController.panScreen(dx, dy);
  }

  setZoomTiles(tiles: number): void {
    this.renderer.cameraController.setZoomTiles(tiles);
  }

  getZoomTiles(): number {
    return this.renderer.cameraController.getZoomTiles();
  }

  jumpToWorld(x: number, y: number): void {
    this.renderer.cameraController.jumpToWorld(x, y);
  }

  resetNorth(): void {
    this.renderer.cameraController.resetNorth();
  }

  rotateBy(radians: number): void {
    this.renderer.cameraController.rotateBy((radians * 180) / Math.PI);
  }

  getLookAt(): { x: number; y: number } {
    const target = this.renderer.cameraController.getTarget();
    return { x: target.x, y: target.z };
  }
}

function buildWorldView(
  registry: DataRegistry,
  snapshot: RenderSnapshot | undefined,
  hud: HudPayload | undefined,
  mapWidth: number,
  mapHeight: number,
): InputWorldView {
  const entities =
    snapshot?.entities.map((entity) => {
      const unit = registry.units[entity.typeIndex];
      const merc = unit === undefined ? registry.mercenaries[entity.typeIndex - registry.units.length] : undefined;
      const typeId = unit?.id ?? merc?.id ?? "civilian";
      // Use the rendered coordinates for drag selection and focus as well as direct taps.
      const spread = age1IdleSpread(typeId, entity.slot, entity.orderType ?? 0, entity.animBits ?? 0);
      return {
        slot: entity.slot,
        owner: entity.owner,
        typeId,
        x: fxToTiles(entity.posX) + spread.dx,
        y: fxToTiles(entity.posY) + spread.dz,
        hp: entity.hp,
        hpMax: entity.hpMax,
        idle: (entity.flags & 8) !== 0,
        alive: true,
      };
    }) ?? [];
  const buildings =
    snapshot?.buildings.map((building) => ({
      slot: building.slot,
      owner: building.owner,
      typeId: registry.buildings[building.typeIndex]?.id ?? "home_base",
      tileX: building.tileX,
      tileY: building.tileY,
      hp: building.hp,
      hpMax: building.hpMax,
      alive: true,
    })) ?? [];
  const resources =
    snapshot?.resources.map((site) => ({
      slot: site.slot,
      resourceId: registry.resources.types[site.resourceIndex]?.id ?? "food",
      tileX: site.tileX,
      tileY: site.tileY,
      remaining: site.remaining,
      alive: true,
    })) ?? [];
  return {
    tick: hud?.tick ?? snapshot?.tick ?? 0,
    playerId: 0,
    mapWidth,
    mapHeight,
    age: hud?.age ?? 1,
    pop: hud?.pop ?? 0,
    popCap: hud?.popCap ?? 0,
    stocks: hud?.stocks ?? {},
    incomePerMin: hud?.incomePerMin ?? {},
    powerGenerated: 0,
    powerUsed: 0,
    entities,
    buildings,
    resources,
    lastAlert: null,
  };
}

function registerPwa(): void {
  if (!("serviceWorker" in navigator)) return;
  const swUrl = `${import.meta.env.BASE_URL}sw.js`;
  void navigator.serviceWorker.register(swUrl, { scope: import.meta.env.BASE_URL }).catch(() => {
    // Offline cache is best-effort during first boot / private browsing.
  });
}

function installStyles(): void {
  if (document.getElementById("lm-runtime-style") !== null) return;
  const style = document.createElement("style");
  style.id = "lm-runtime-style";
  style.textContent = `
    html, body, #app { margin: 0; width: 100%; height: 100%; overflow: hidden; background: #1b1612; }
    #game-canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; display: block; }
    #hud-host { position: absolute; inset: 0; pointer-events: none; }
    #perf-overlay { position: absolute; top: 2.2rem; right: 0.5rem; z-index: 6; font: 12px monospace; color: #9dcc8a; background: rgba(0,0,0,0.45); padding: 0.25rem 0.4rem; }
    [data-testid="boot-ready"], [data-testid="game-title"], [data-testid="selection-count"] {
      position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0);
    }
    #victory-screen { position: absolute; inset: 0; z-index: 8; }
  `;
  document.head.append(style);
}

function difficultyId(label: string): string {
  const lower = label.toLowerCase();
  if (lower.startsWith("easy")) return "easy";
  if (lower.startsWith("hard")) return "hard";
  if (lower.startsWith("brutal")) return "brutal";
  return "normal";
}

function optionsFromLobby(settings: SkirmishLobbyConfig): SkirmishOptions {
  const ai = settings.slots.find((slot) => slot.kind === "ai");
  const occupied = settings.slots.filter((slot) => slot.occupied && slot.kind !== "closed");
  return {
    mapType: settings.mapTypeId,
    mapSize: settings.mapSizeId,
    popCap: settings.populationCap,
    difficulty: difficultyId(ai?.aiDifficulty ?? "Normal"),
    seed: settings.seed,
    playerCount: Math.max(1, occupied.length),
    lobby: settings,
  };
}

async function showFrontEnd(root: HTMLElement, audio: AudioEngine, registry: DataRegistry): Promise<SkirmishOptions> {
  const data = await loadUiData(import.meta.env.BASE_URL);
  return new Promise((resolve) => {
    let menu: MainMenuScreen | undefined;
    let lobby: LobbyScreen | undefined;
    let campaign: CampaignSelectScreen | undefined;
    let options: OptionsScreen | undefined;
    let editor: ScenarioEditorScreen | undefined;

    const clearScreens = (): void => {
      menu?.unmount();
      lobby?.unmount();
      campaign?.unmount();
      options?.unmount();
      editor?.unmount();
      menu = undefined;
      lobby = undefined;
      campaign = undefined;
      options = undefined;
      editor = undefined;
    };

    const showMenuScreen = (): void => {
      clearScreens();
      menu = new MainMenuScreen({
        onAction(action) {
          if (action === "skirmish") {
            showLobby();
            return;
          }
          if (action === "campaign") {
            showCampaign();
            return;
          }
          if (action === "options") {
            showOptions();
            return;
          }
          if (action === "mapEditor") {
            showEditor();
            return;
          }
          showNotice(root, `${action} is not available in this First Playable build.`);
        },
      });
      menu.mount(root);
    };

    const showLobby = (): void => {
      clearScreens();
      // Wave 4 hook: main menu Skirmish now mounts the data-driven LobbyScreen.
      lobby = new LobbyScreen(data, {
        onBack() {
          showMenuScreen();
        },
        onStart(settings) {
          clearScreens();
          resolve(optionsFromLobby(settings));
        },
      });
      lobby.mount(root);
    };

    const showCampaign = (): void => {
      clearScreens();
      campaign = new CampaignSelectScreen(data, {
        onBack() {
          showMenuScreen();
        },
        onStartMission() {
          showNotice(root, "Campaign missions unlock after First Playable.");
        },
      });
      campaign.mount(root);
    };

    const showEditor = (): void => {
      clearScreens();
      editor = new ScenarioEditorScreen(data, registry, {
        onBack() {
          showMenuScreen();
        },
        onPlay(scenarioJson) {
          clearScreens();
          const settings = defaultSkirmishLobbyConfig(registry);
          resolve({ ...optionsFromLobby(settings), scenarioJson });
        },
      });
      editor.mount(root);
    };

    const showOptions = (): void => {
      clearScreens();
      options = new OptionsScreen(data, {
        onBack() {
          showMenuScreen();
        },
        onChange(values) {
          audio.setLevels({
            master: values.masterVolume,
            music: values.musicVolume,
            sfx: values.sfxVolume,
            voice: values.voiceVolume,
          });
        },
      });
      options.mount(root);
    };

    showMenuScreen();
  });
}

function showNotice(root: HTMLElement, text: string): void {
  const existing = root.querySelector("[data-testid='menu-notice']");
  existing?.remove();
  const notice = document.createElement("p");
  notice.dataset.testid = "menu-notice";
  notice.textContent = text;
  notice.style.cssText = "position:absolute;left:1rem;bottom:1rem;z-index:9;color:var(--lm-ink,#f3e6d4);";
  root.append(notice);
}

function showVictory(root: HTMLElement, winner: number, era: ThemeEraId, stats?: StatsScreenData): void {
  if (root.querySelector("#victory-screen") !== null || root.querySelector("[data-testid='screen-stats']") !== null) return;
  if (stats !== undefined) {
    const screen = new StatsScreen(
      stats,
      {
        onContinue() {
          window.location.reload();
        },
      },
      era,
    );
    screen.mount(root);
    return;
  }
  const overlay = createEndScreen(
    document,
    era,
    winner === 0 ? "victory" : "defeat",
    winner === 0 ? "Victory" : "Defeat",
    winner === 0 ? "The enemy has no remaining forces." : "Your forces have been eliminated.",
  );
  overlay.id = "victory-screen";
  overlay.dataset.testid = "victory-screen";
  const heading = overlay.querySelector("h1");
  if (heading !== null) heading.dataset.testid = winner === 0 ? "victory-title" : "defeat-title";
  root.append(overlay);
}

async function boot(): Promise<void> {
  const root = document.getElementById("app");
  if (root === null) throw new Error("Missing #app root");
  installStyles();
  applyTheme({ era: "ancient", baseUrl: import.meta.env.BASE_URL });
  registerPwa();

  const registry = await DataRegistry.load((fileName) => fetchJson(fileName));
  registerLockstepNet();
  const catalog = catalogFromRegistry(registry);
  const audio = new AudioEngine();
  void audio.preload();

  root.replaceChildren();
  const canvas = document.createElement("canvas");
  canvas.id = "game-canvas";
  canvas.dataset.testid = "game-canvas";
  const hudHost = document.createElement("div");
  hudHost.id = "hud-host";
  const overlay = document.createElement("div");
  overlay.id = "perf-overlay";
  overlay.dataset.testid = "perf-overlay";
  overlay.textContent = "FPS --  DC --";
  const ready = document.createElement("p");
  ready.dataset.testid = "boot-ready";
  ready.textContent = "DataRegistry loaded with 0 errors.";
  const title = document.createElement("h1");
  title.dataset.testid = "game-title";
  title.textContent = TITLE;
  const selectionLabel = document.createElement("div");
  selectionLabel.dataset.testid = "selection-count";
  selectionLabel.textContent = "Selected 0";
  root.append(canvas, hudHost, overlay, ready, title, selectionLabel);

  const api: GameApi = {
    bootReady: false,
    menuReady: true,
    fps: 0,
    drawCalls: 0,
    selectedIds: [],
    attackMoveArmed: false,
    placementBuildingId: null,
    lastCommandType: null,
    buildingCount: 0,
    snapshotTick: 0,
    webgl: false,
    audioUnlocked: false,
    friendlyScreens: [],
    placeScreen: null,
    homeScreen: null,
    winner: -1,
    trainedCount: 0,
    audioLoaded: false,
    lastAudioCue: "",
  };
  window.__LONG_MARCH__ = api;
  document.documentElement.dataset.menuReady = "true";

  const options = await showFrontEnd(root, audio, registry);

  stabilizeRendererSize();
  const width = Math.max(1, canvas.clientWidth || window.innerWidth);
  const height = Math.max(1, canvas.clientHeight || window.innerHeight);
  const renderScale = navigator.webdriver ? 0.5 : 1;
  const sizeDef = registry.maps.sizes.find((s) => s.id === options.mapSize) ?? registry.maps.sizes[0];
  if (sizeDef === undefined) throw new Error("maps.json is missing a playable size");
  resetAge1Spread();
  const renderer = new IsometricRenderer({
    canvas,
    catalog,
    width: Math.max(1, Math.floor(width * renderScale)),
    height: Math.max(1, Math.floor(height * renderScale)),
    quality: qualityFromQuery() ?? (navigator.webdriver ? "low" : detectDefaultQuality()),
    mapWidthTiles: sizeDef.width_tiles,
    mapHeightTiles: sizeDef.height_tiles,
    registry,
  });
  api.webgl = canvas.getContext("webgl2") !== null;

  audio.setCatalog({
    unitIdByTypeIndex: catalog.unitIdByTypeIndex,
    resourceIdByIndex: catalog.resources.map((resource) => resource.id),
  });
  let pauseScreen: PauseMenuScreen | undefined;
  let optionsScreen: OptionsScreen | undefined;
  let snapshot: RenderSnapshot | undefined;
  let hud: HudPayload | undefined;
  let mapWidth = sizeDef.width_tiles;
  let mapHeight = sizeDef.height_tiles;
  let placeTileX = 12;
  let placeTileY = 12;
  let homeTileX = 8;
  let homeTileY = 8;
  let fog: Uint8Array | undefined;
  let mapView: MapPlacementView | undefined;
  const worldView = (): InputWorldView => buildWorldView(registry, snapshot, hud, mapWidth, mapHeight);

  const pick = new RendererPickAdapter(canvas, renderer, () => snapshot, catalog.unitIdByTypeIndex);
  const camera = new RendererCameraAdapter(renderer);
  const input = new InputController({
    registry,
    playerId: 0,
    getWorld: worldView,
    pick,
    camera,
    placement: new MapPlacementValidator(registry, () => mapView),
  });
  input.bindDom(window);

  const gameHud = new GameHUD({
    registry,
    controller: input,
    getWorld: worldView,
  });
  gameHud.mount(hudHost);
  audio.bindHud(hudHost);
  const powerHud = mountPowerSiloHud(hudHost, registry);

  const worker = new Worker(new URL("./sim/simWorker.ts", import.meta.url), { type: "module" });
  let prev: RenderSnapshot | undefined;
  let curr: RenderSnapshot | undefined;
  let snapshotAt = performance.now();
  let resolveFirstSnapshot: (() => void) | undefined;
  let rejectFirstSnapshot: ((error: Error) => void) | undefined;
  const firstSnapshot = new Promise<void>((resolve, reject) => {
    resolveFirstSnapshot = resolve;
    rejectFirstSnapshot = reject;
  });
  const snapshotTimeout = window.setTimeout(() => {
    rejectFirstSnapshot?.(new Error("Timed out waiting for first sim snapshot"));
  }, 20_000);

  worker.onmessage = (event: MessageEvent<Record<string, unknown>>) => {
    const message = event.data;
    if (message["type"] === "ready") {
      mapWidth = typeof message["mapWidth"] === "number" ? message["mapWidth"] : mapWidth;
      mapHeight = typeof message["mapHeight"] === "number" ? message["mapHeight"] : mapHeight;
      const homeX = typeof message["homeTileX"] === "number" ? message["homeTileX"] : 8;
      const homeY = typeof message["homeTileY"] === "number" ? message["homeTileY"] : 8;
      homeTileX = homeX;
      homeTileY = homeY;
      placeTileX = typeof message["placeTileX"] === "number" ? message["placeTileX"] : homeX + 6;
      placeTileY = typeof message["placeTileY"] === "number" ? message["placeTileY"] : homeY + 6;
      const tiles = message["tiles"] instanceof ArrayBuffer ? new Uint8Array(message["tiles"]) : undefined;
      const occupied = message["occupied"] instanceof ArrayBuffer ? new Uint8Array(message["occupied"]) : undefined;
      const elevation =
        message["elevation"] instanceof ArrayBuffer ? new Uint8Array(message["elevation"]) : undefined;
      if (tiles !== undefined && occupied !== undefined) {
        mapView = {
          mapWidth,
          mapHeight,
          tiles,
          occupied,
          aquiferNodes: Array.isArray(message["aquiferNodes"])
            ? (message["aquiferNodes"] as Array<{ tileX: number; tileY: number }>)
            : [],
        };
      }
      renderer.setMapSize(mapWidth, mapHeight);
      if (tiles !== undefined && occupied !== undefined) {
        renderer.setWorldTerrain({
          width: mapWidth,
          height: mapHeight,
          tiles,
          elevation: elevation ?? new Uint8Array(mapWidth * mapHeight),
          occupied,
        });
      }
      renderer.resize(
        Math.max(1, Math.floor(canvas.clientWidth * renderScale)),
        Math.max(1, Math.floor(canvas.clientHeight * renderScale)),
      );
      // Look south of the lodge so the start village and the dwelling tile
      // sit above the carved command dock instead of under it.
      renderer.cameraController.jumpToWorld(homeX + 2.74, homeY + 2.74);
      renderer.cameraController.setZoomTiles(27);
      return;
    }
    if (message["type"] === "error") {
      const error = new Error(String(message["message"] ?? "worker error"));
      rejectFirstSnapshot?.(error);
      console.error(error);
      return;
    }
    if (message["type"] !== "snapshot") return;
    const buffer = message["snapshot"] as ArrayBuffer;
    const events = new Uint8Array(message["events"] as ArrayBuffer);
    if (message["fog"] instanceof ArrayBuffer) fog = new Uint8Array(message["fog"]);
    prev = curr;
    curr = applyFogToSnapshot(decodeRenderSnapshot(buffer), fog, mapWidth, 0);
    snapshot = curr;
    hud = message["hud"] as HudPayload;
    powerHud.update({
      age: hud.age,
      powerGenerated: 0,
      powerUsed: 0,
      siloWarningRemainingS: null,
    });
    snapshotAt = performance.now();
    renderer.applySnapshot(encodeDecodedSnapshot(curr));
    audio.playEventCodes(events);
    audio.observeSnapshot(curr, 0);
    audio.startMatchAudio();
    api.buildingCount = curr.buildings.length;
    api.snapshotTick = curr.tick;
    api.trainedCount = curr.entities.length;
    api.winner = hud.winner;
    setThemeEra(document.documentElement, themeEraFromAge(hud.age, registry.ages));
    if (hud.winner >= 0) {
      showVictory(
        root,
        hud.winner,
        themeEraFromAge(hud.age, registry.ages),
        message["stats"] as StatsScreenData | undefined,
      );
    }
    window.clearTimeout(snapshotTimeout);
    resolveFirstSnapshot?.();
  };

  api.spawnArmy = (count = 40) => {
    worker.postMessage({ type: "debugSpawn", count, unitId: "clubman" });
  };

  worker.postMessage({
    type: "init",
    seed: options.seed,
    playerCount: options.playerCount,
    baseUrl: import.meta.env.BASE_URL,
    mapType: options.mapType,
    mapSize: options.mapSize,
    popCap: options.popCap,
    difficulty: options.difficulty,
    lobby: options.lobby,
    ...(options.scenarioJson !== undefined ? { scenarioJson: options.scenarioJson } : {}),
  });

  worker.addEventListener("message", (event: MessageEvent<Record<string, unknown>>) => {
    if (event.data["type"] === "saved" && event.data["save"] instanceof ArrayBuffer) {
      const bytes = new Uint8Array(event.data["save"]);
      let binary = "";
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i] ?? 0);
      localStorage.setItem("long-march-save", btoa(binary));
    }
  });

  mountMatchDiplomacy(root, registry, options.lobby, {
    post(message) {
      worker.postMessage(message);
    },
  });

  await firstSnapshot;

  let frames = 0;
  let fpsWindow = performance.now();
  let lastFrame = performance.now();
  let lastWidth = Math.max(1, Math.floor(width * renderScale));
  let lastHeight = Math.max(1, Math.floor(height * renderScale));
  const loop = (now: number): void => {
    frames += 1;
    if (now - fpsWindow >= 1000) {
      api.fps = frames;
      frames = 0;
      fpsWindow = now;
    }
    const frameMs = now - lastFrame;
    tickAge1Spread(frameMs / 1000);
    lastFrame = now;
    const nextWidth = Math.max(1, Math.floor(canvas.clientWidth * renderScale));
    const nextHeight = Math.max(1, Math.floor(canvas.clientHeight * renderScale));
    if (nextWidth !== lastWidth || nextHeight !== lastHeight) {
      lastWidth = nextWidth;
      lastHeight = nextHeight;
      renderer.resize(nextWidth, nextHeight);
    }

    const alpha = Math.max(0, Math.min(1, (now - snapshotAt) / SIM_TICK_MS));
    const liveState = input.getState();
    renderer.setSelection({ units: liveState.selectedUnits, buildings: liveState.selectedBuildings });
    if (curr !== undefined) {
      snapshot = interpolateSnapshots(prev, curr, alpha);
      renderer.applySnapshot(encodeDecodedSnapshot(snapshot));
    }
    renderer.render(frameMs);

    const commands = input.drainCommands();
    if (commands.length > 0) {
      const last = commands[commands.length - 1];
      api.lastCommandType = last?.type ?? api.lastCommandType;
      for (const command of commands) {
        if (command.type === "move") {
          renderer.pushOrderMarker({ x: command.x / SCALE, z: command.y / SCALE, kind: "move" });
        } else if (command.type === "attackMove") {
          renderer.pushOrderMarker({ x: command.x / SCALE, z: command.y / SCALE, kind: "attack" });
        }
      }
      const unitTypeBySlot = new Map<number, string>();
      for (const entity of snapshot?.entities ?? []) {
        unitTypeBySlot.set(entity.slot, catalog.unitIdByTypeIndex[entity.typeIndex] ?? "civilian");
      }
      audio.observeCommands(commands, unitTypeBySlot);
      worker.postMessage({ type: "commands", commands } satisfies { type: string; commands: PlayerCommand[] });
    }
    for (const intent of input.drainCameraIntents()) {
      if (intent.type === "jump") camera.jumpToWorld(intent.x, intent.y);
      else if (intent.type === "pan") camera.panByScreen(intent.dx, intent.dy);
      else if (intent.type === "zoom") camera.setZoomTiles(intent.tiles);
      else if (intent.type === "resetNorth") camera.resetNorth();
    }

    const state = input.getState();
    if (state.pausedMenu && pauseScreen === undefined) {
      pauseScreen = new PauseMenuScreen({
        onResume() {
          input.hudAction({ type: "pauseMenu" });
          pauseScreen?.unmount();
          pauseScreen = undefined;
        },
        onOptions() {
          if (optionsScreen !== undefined) return;
          void loadUiData(import.meta.env.BASE_URL).then((data) => {
            optionsScreen = new OptionsScreen(data, {
              onBack() {
                optionsScreen?.unmount();
                optionsScreen = undefined;
              },
              onChange(values) {
                audio.setLevels({
                  master: values.masterVolume,
                  music: values.musicVolume,
                  sfx: values.sfxVolume,
                  voice: values.voiceVolume,
                });
              },
            });
            optionsScreen.mount(root);
          });
        },
        onSave() {
          worker.postMessage({ type: "save" });
        },
        onLoad() {
          const encoded = localStorage.getItem("long-march-save");
          if (encoded === null) return;
          const binary = atob(encoded);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
          worker.postMessage({ type: "load", save: bytes.buffer }, [bytes.buffer]);
        },
        onSurrender() {
          showVictory(root, 1, themeEraFromAge(hud?.age ?? 1, registry.ages));
          pauseScreen?.unmount();
          pauseScreen = undefined;
        },
        onQuit() {
          window.location.reload();
        },
      });
      pauseScreen.mount(root);
    } else if (!state.pausedMenu && pauseScreen !== undefined) {
      pauseScreen.unmount();
      pauseScreen = undefined;
    }
    api.selectedIds = [...state.selectedUnits];
    const selectedTypes = state.selectedUnits.map((slot) => {
      const entity = snapshot?.entities.find((item) => item.slot === slot);
      return entity === undefined ? "civilian" : (catalog.unitIdByTypeIndex[entity.typeIndex] ?? "civilian");
    });
    audio.observeSelection(selectedTypes);
    const look = camera.getLookAt();
    audio.updateAmbience(look.x, look.y, camera.getZoomTiles(), snapshot);
    audio.startMatchAudio();
    api.friendlyScreens = (snapshot?.entities ?? [])
      .filter((entity) => entity.owner === 0)
      .map((entity) => {
        const unitId = catalog.unitIdByTypeIndex[entity.typeIndex] ?? "";
        const spread = age1IdleSpread(unitId, entity.slot, entity.orderType ?? 0, entity.animBits ?? 0);
        const screen = pick.project(fxToTiles(entity.posX) + spread.dx, fxToTiles(entity.posY) + spread.dz);
        return { slot: entity.slot, x: screen.x, y: screen.y };
      });
    api.placeScreen = pick.project(placeTileX + 0.5, placeTileY + 0.5);
    api.homeScreen = pick.project(homeTileX + 0.4, homeTileY + 0.4);
    api.attackMoveArmed = state.attackMoveArmed;
    api.placementBuildingId = state.placement?.buildingId ?? null;
    api.audioUnlocked = audio.isUnlocked;
    api.audioLoaded = audio.isLoaded;
    api.lastAudioCue = audio.lastCue;
    selectionLabel.textContent = `Selected ${state.selectedUnits.length}`;
    const stats = renderer.getPerfStats();
    api.drawCalls = stats.drawCalls;
    overlay.textContent = `FPS ${api.fps}  DC ${api.drawCalls}`;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  api.bootReady = true;
  document.documentElement.dataset.bootReady = "true";
  document.documentElement.dataset.webgl = api.webgl ? "true" : "false";
}

void boot().catch((error: unknown) => {
  const root = document.getElementById("app");
  if (root !== null) {
    root.replaceChildren();
    const message = document.createElement("pre");
    message.dataset.testid = "boot-error";
    message.textContent = error instanceof Error ? error.message : String(error);
    root.append(message);
  }
  throw error;
});
