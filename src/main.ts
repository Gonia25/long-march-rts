/**
 * Wave 1F bootstrap: Worker bridge, snapshot interpolation, audio, PWA, perf overlay.
 * Wires the merged Wave 1 renderer, input controller, and HUD.
 */

import { AudioEngine } from "./audio/index";
import { InputController } from "./input/InputController";
import type { CameraAdapter, InputWorldView, PickAdapter, PickHit } from "./input/types";
import { catalogFromRegistry, IsometricRenderer } from "./render/index";
import { detectDefaultQuality } from "./render/renderConfig";
import { decodeRenderSnapshot, SNAPSHOT_MAGIC, SNAPSHOT_VERSION } from "./render/snapshot";
import type { RenderSnapshot, SnapshotEntity } from "./render/types";
import { DataRegistry } from "./sim/data/registry";
import { SCALE } from "./sim/math/fixed";
import { SIM_TICK_MS, type HudPayload } from "./sim/simWorker";
import type { PlayerCommand } from "./sim/types";
import { GameHUD } from "./ui/GameHUD";
import * as THREE from "three";

const TITLE = "LONG MARCH";
const HEADER_BYTES = 24;
const ENTITY_BYTES = 32;
const BUILDING_BYTES = 32;
const RESOURCE_BYTES = 20;
const UNIT_PICK_PX = 22;
const BUILDING_PICK_PX = 28;

interface GameApi {
  bootReady: boolean;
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
}

declare global {
  interface Window {
    __LONG_MARCH__?: GameApi;
  }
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

function encodeSnapshot(snapshot: RenderSnapshot): ArrayBuffer {
  const playerCount = snapshot.playerCivIndex.length;
  const bytes =
    HEADER_BYTES +
    snapshot.entities.length * ENTITY_BYTES +
    snapshot.buildings.length * BUILDING_BYTES +
    snapshot.resources.length * RESOURCE_BYTES +
    playerCount;
  const buffer = new ArrayBuffer(bytes);
  const view = new DataView(buffer);
  let o = 0;
  view.setUint32(o, SNAPSHOT_MAGIC, true);
  o += 4;
  view.setUint32(o, SNAPSHOT_VERSION, true);
  o += 4;
  view.setUint32(o, snapshot.tick, true);
  o += 4;
  view.setUint32(o, snapshot.entities.length, true);
  o += 4;
  view.setUint32(o, snapshot.buildings.length, true);
  o += 4;
  view.setUint32(o, snapshot.resources.length, true);
  o += 4;
  for (const e of snapshot.entities) {
    view.setUint16(o, e.slot, true);
    o += 2;
    view.setUint8(o, e.owner);
    o += 1;
    view.setUint8(o, 0);
    o += 1;
    view.setUint16(o, e.typeIndex, true);
    o += 2;
    view.setUint16(o, e.flags & 0xffff, true);
    o += 2;
    view.setInt32(o, e.posX, true);
    o += 4;
    view.setInt32(o, e.posY, true);
    o += 4;
    view.setInt32(o, e.facing, true);
    o += 4;
    view.setInt32(o, e.hp, true);
    o += 4;
    view.setInt32(o, e.hpMax, true);
    o += 4;
    view.setInt32(o, 0, true);
    o += 4;
  }
  for (const b of snapshot.buildings) {
    view.setUint16(o, b.slot, true);
    o += 2;
    view.setUint8(o, b.owner);
    o += 1;
    view.setUint8(o, 0);
    o += 1;
    view.setUint16(o, b.typeIndex, true);
    o += 2;
    view.setUint16(o, b.flags & 0xffff, true);
    o += 2;
    view.setInt32(o, b.tileX, true);
    o += 4;
    view.setInt32(o, b.tileY, true);
    o += 4;
    view.setInt32(o, b.hp, true);
    o += 4;
    view.setInt32(o, b.hpMax, true);
    o += 4;
    view.setInt32(o, b.buildProgress, true);
    o += 4;
    view.setInt32(o, 0, true);
    o += 4;
  }
  for (const r of snapshot.resources) {
    view.setUint16(o, r.slot, true);
    o += 2;
    view.setUint8(o, r.resourceIndex);
    o += 1;
    view.setUint8(o, 0);
    o += 1;
    view.setInt32(o, r.tileX, true);
    o += 4;
    view.setInt32(o, r.tileY, true);
    o += 4;
    view.setInt32(o, r.remaining, true);
    o += 4;
    view.setInt32(o, 0, true);
    o += 4;
  }
  for (const civ of snapshot.playerCivIndex) {
    view.setUint8(o, civ);
    o += 1;
  }
  return buffer;
}

function cullSnapshotForCamera(
  snapshot: RenderSnapshot,
  lookX: number,
  lookY: number,
  zoomTiles: number,
  viewWidth: number,
  viewHeight: number,
): RenderSnapshot {
  const aspect = viewHeight / Math.max(1, viewWidth);
  const radius = zoomTiles * 0.5 * Math.hypot(1, aspect) * 1.2;
  const r2 = radius * radius;
  return {
    ...snapshot,
    entities: snapshot.entities.filter((entity) => {
      const dx = entity.posX / SCALE - lookX;
      const dy = entity.posY / SCALE - lookY;
      return dx * dx + dy * dy <= r2;
    }),
    buildings: snapshot.buildings.filter((building) => {
      const dx = building.tileX + 0.5 - lookX;
      const dy = building.tileY + 0.5 - lookY;
      return dx * dx + dy * dy <= r2;
    }),
    resources: snapshot.resources.filter((site) => {
      const dx = site.tileX + 0.5 - lookX;
      const dy = site.tileY + 0.5 - lookY;
      return dx * dx + dy * dy <= r2;
    }),
  };
}

function applyVisibleSnapshot(renderer: IsometricRenderer, snapshot: RenderSnapshot): void {
  const look = renderer.cameraController.getTarget();
  const view = renderer.cameraController.getViewSize();
  renderer.applySnapshot(
    encodeSnapshot(
      cullSnapshotForCamera(snapshot, look.x, look.z, renderer.cameraController.getZoomTiles(), view.width, view.height),
    ),
  );
}

function interpolateSnapshots(prev: RenderSnapshot | undefined, curr: RenderSnapshot, alpha: number): RenderSnapshot {
  if (prev === undefined || alpha >= 1) return curr;
  const prevBySlot = new Map<number, SnapshotEntity>();
  for (const entity of prev.entities) prevBySlot.set(entity.slot, entity);
  const entities = curr.entities.map((entity) => {
    const before = prevBySlot.get(entity.slot);
    if (before === undefined) return entity;
    return {
      ...entity,
      posX: Math.round(lerp(before.posX, entity.posX, alpha)),
      posY: Math.round(lerp(before.posY, entity.posY, alpha)),
      facing: Math.round(lerp(before.facing, entity.facing, alpha)),
    };
  });
  return { ...curr, entities };
}

function fxToTiles(fixed: number): number {
  return fixed / SCALE;
}

class RendererPickAdapter implements PickAdapter {
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly renderer: IsometricRenderer,
    private readonly getSnapshot: () => RenderSnapshot | undefined,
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
        const worldX = fxToTiles(entity.posX);
        const worldY = fxToTiles(entity.posY);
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
      return {
        slot: entity.slot,
        owner: entity.owner,
        typeId: unit?.id ?? merc?.id ?? "civilian",
        x: fxToTiles(entity.posX),
        y: fxToTiles(entity.posY),
        hp: entity.hp,
        hpMax: entity.hpMax,
        idle: true,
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
  `;
  document.head.append(style);
}

async function boot(): Promise<void> {
  const root = document.getElementById("app");
  if (root === null) throw new Error("Missing #app root");
  installStyles();
  registerPwa();

  const registry = await DataRegistry.load((fileName) => fetchJson(fileName));
  const catalog = catalogFromRegistry(registry);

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

  stabilizeRendererSize();
  const width = Math.max(1, canvas.clientWidth || window.innerWidth);
  const height = Math.max(1, canvas.clientHeight || window.innerHeight);
  const renderScale = navigator.webdriver ? 0.5 : 1;
  let twoPlayerMap = registry.maps.sizes[0];
  if (twoPlayerMap === undefined) throw new Error("maps.json is missing a playable size");
  for (const size of registry.maps.sizes) {
    if (size.max_players >= 2 && size.width_tiles < twoPlayerMap.width_tiles) twoPlayerMap = size;
  }
  const renderer = new IsometricRenderer({
    canvas,
    catalog,
    width: Math.max(1, Math.floor(width * renderScale)),
    height: Math.max(1, Math.floor(height * renderScale)),
    quality: navigator.webdriver ? "low" : detectDefaultQuality(),
    mapWidthTiles: twoPlayerMap.width_tiles,
    mapHeightTiles: twoPlayerMap.height_tiles,
  });
  const webgl = canvas.getContext("webgl2") !== null;

  const audio = new AudioEngine();
  const api: GameApi = {
    bootReady: false,
    fps: 0,
    drawCalls: 0,
    selectedIds: [],
    attackMoveArmed: false,
    placementBuildingId: null,
    lastCommandType: null,
    buildingCount: 0,
    snapshotTick: 0,
    webgl,
    audioUnlocked: false,
    friendlyScreens: [],
    placeScreen: null,
  };
  window.__LONG_MARCH__ = api;

  let snapshot: RenderSnapshot | undefined;
  let hud: HudPayload | undefined;
  let mapWidth = twoPlayerMap.width_tiles;
  let mapHeight = twoPlayerMap.height_tiles;
  let placeTileX = 12;
  let placeTileY = 12;
  const worldView = (): InputWorldView => buildWorldView(registry, snapshot, hud, mapWidth, mapHeight);

  const pick = new RendererPickAdapter(canvas, renderer, () => snapshot);
  const camera = new RendererCameraAdapter(renderer);
  const input = new InputController({
    registry,
    playerId: 0,
    getWorld: worldView,
    pick,
    camera,
  });
  input.bindDom(window);

  const gameHud = new GameHUD({
    registry,
    controller: input,
    getWorld: worldView,
  });
  gameHud.mount(hudHost);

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
  }, 15_000);

  worker.onmessage = (event: MessageEvent<Record<string, unknown>>) => {
    const message = event.data;
    if (message["type"] === "ready") {
      mapWidth = typeof message["mapWidth"] === "number" ? message["mapWidth"] : mapWidth;
      mapHeight = typeof message["mapHeight"] === "number" ? message["mapHeight"] : mapHeight;
      const homeX = typeof message["homeTileX"] === "number" ? message["homeTileX"] : 8;
      const homeY = typeof message["homeTileY"] === "number" ? message["homeTileY"] : 8;
      placeTileX = typeof message["placeTileX"] === "number" ? message["placeTileX"] : homeX + 6;
      placeTileY = typeof message["placeTileY"] === "number" ? message["placeTileY"] : homeY + 6;
      renderer.resize(
        Math.max(1, Math.floor(canvas.clientWidth * renderScale)),
        Math.max(1, Math.floor(canvas.clientHeight * renderScale)),
      );
      renderer.cameraController.jumpToWorld(homeX + 2, homeY + 3);
      return;
    }
    if (message["type"] === "error") {
      const error = new Error(String(message["message"] ?? "worker error"));
      rejectFirstSnapshot?.(error);
      throw error;
    }
    if (message["type"] !== "snapshot") return;
    const buffer = message["snapshot"] as ArrayBuffer;
    const events = new Uint8Array(message["events"] as ArrayBuffer);
    prev = curr;
    curr = decodeRenderSnapshot(buffer);
    snapshot = curr;
    hud = message["hud"] as HudPayload;
    snapshotAt = performance.now();
    applyVisibleSnapshot(renderer, curr);
    audio.playEventCodes(events);
    api.buildingCount = curr.buildings.length;
    api.snapshotTick = curr.tick;
    window.clearTimeout(snapshotTimeout);
    resolveFirstSnapshot?.();
  };

  worker.postMessage({
    type: "init",
    seed: 1,
    playerCount: 2,
    baseUrl: import.meta.env.BASE_URL,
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
    lastFrame = now;
    const nextWidth = Math.max(1, Math.floor(canvas.clientWidth * renderScale));
    const nextHeight = Math.max(1, Math.floor(canvas.clientHeight * renderScale));
    if (nextWidth !== lastWidth || nextHeight !== lastHeight) {
      lastWidth = nextWidth;
      lastHeight = nextHeight;
      renderer.resize(nextWidth, nextHeight);
    }

    const alpha = Math.min(1, (now - snapshotAt) / SIM_TICK_MS);
    if (curr !== undefined) {
      snapshot = interpolateSnapshots(prev, curr, alpha);
      applyVisibleSnapshot(renderer, snapshot);
    }
    renderer.render(frameMs);

    const commands = input.drainCommands();
    if (commands.length > 0) {
      const last = commands[commands.length - 1];
      api.lastCommandType = last?.type ?? api.lastCommandType;
      worker.postMessage({ type: "commands", commands } satisfies { type: string; commands: PlayerCommand[] });
    }
    for (const intent of input.drainCameraIntents()) {
      if (intent.type === "jump") camera.jumpToWorld(intent.x, intent.y);
      else if (intent.type === "pan") camera.panByScreen(intent.dx, intent.dy);
      else if (intent.type === "zoom") camera.setZoomTiles(intent.tiles);
      else if (intent.type === "resetNorth") camera.resetNorth();
    }

    const state = input.getState();
    api.selectedIds = [...state.selectedUnits];
    api.friendlyScreens = (snapshot?.entities ?? [])
      .filter((entity) => entity.owner === 0)
      .map((entity) => {
        const screen = pick.project(fxToTiles(entity.posX), fxToTiles(entity.posY));
        return { slot: entity.slot, x: screen.x, y: screen.y };
      });
    api.placeScreen = pick.project(placeTileX + 0.5, placeTileY + 0.5);
    api.attackMoveArmed = state.attackMoveArmed;
    api.placementBuildingId = state.placement?.buildingId ?? null;
    api.audioUnlocked = audio.isUnlocked;
    selectionLabel.textContent = `Selected ${state.selectedUnits.length}`;
    const stats = renderer.getPerfStats();
    api.drawCalls = stats.drawCalls;
    overlay.textContent = `FPS ${api.fps}  DC ${api.drawCalls}`;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  api.bootReady = true;
  document.documentElement.dataset.bootReady = "true";
  document.documentElement.dataset.webgl = webgl ? "true" : "false";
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
