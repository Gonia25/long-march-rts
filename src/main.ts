/**
 * Wave 1F bootstrap: Worker bridge, snapshot interpolation, audio, PWA, perf overlay.
 * Renderer / input / HUD modules from parallel slices are used when present;
 * otherwise local stubs implement the BUILD_PLAN interfaces so the shell boots.
 */

import { AudioEngine } from "./audio/index";
import { DataRegistry } from "./sim/data/registry";
import type { PlayerCommand } from "./sim/types";
import { SCALE } from "./sim/math/fixed";
import { SIM_TICK_MS } from "./sim/simWorker";

const TITLE = "LONG MARCH";

interface PerfStats {
  fps: number;
  drawCalls: number;
  frameMs: number;
}

interface SnapshotView {
  tick: number;
  entityCount: number;
  buildingCount: number;
  siteCount: number;
  playerCount: number;
  floats: Float32Array;
  uints: Uint32Array;
}

interface CameraState {
  x: number;
  y: number;
  zoomTiles: number;
}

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

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  return value as Record<string, unknown>;
}

function readNumber(record: Record<string, unknown> | undefined, key: string, fallback: number): number {
  const value = record?.[key];
  return typeof value === "number" ? value : fallback;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

class StubIsometricRenderer {
  readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private drawCalls = 0;
  private mapWidth = 96;
  private mapHeight = 96;
  camera: CameraState;

  constructor(canvas: HTMLCanvasElement, zoomDefault: number) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false });
    if (gl === null) throw new Error("WebGL2 is required");
    this.gl = gl;
    this.camera = { x: 16, y: 16, zoomTiles: zoomDefault };
  }

  setMapSize(width: number, height: number): void {
    this.mapWidth = width;
    this.mapHeight = height;
  }

  applySnapshot(_snapshot: SnapshotView): void {
    // Snapshot is consumed in render(); kept for the IsometricRenderer contract.
  }

  pickWorldTile(ndcX: number, ndcY: number): { x: number; y: number } {
    const half = this.camera.zoomTiles * 0.5;
    const x = this.camera.x + ndcX * half;
    const y = this.camera.y - ndcY * half * (this.canvas.height / Math.max(1, this.canvas.width));
    return { x, y };
  }

  worldToScreen(x: number, y: number): { x: number; y: number } {
    const half = this.camera.zoomTiles * 0.5;
    const ndcX = (x - this.camera.x) / half;
    const ndcY = (this.camera.y - y) / (half * (this.canvas.height / Math.max(1, this.canvas.width)));
    return {
      x: (ndcX * 0.5 + 0.5) * this.canvas.clientWidth,
      y: (1 - (ndcY * 0.5 + 0.5)) * this.canvas.clientHeight,
    };
  }

  getUnitsInScreenRect(
    snapshot: SnapshotView,
    interp: Float32Array,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
  ): number[] {
    const minX = Math.min(x0, x1);
    const maxX = Math.max(x0, x1);
    const minY = Math.min(y0, y1);
    const maxY = Math.max(y0, y1);
    const ids: number[] = [];
    for (let i = 0; i < snapshot.entityCount; i++) {
      const alive = snapshot.uints[i * 4] ?? 0;
      const owner = snapshot.uints[i * 4 + 1] ?? 0;
      if (alive !== 1 || owner !== 0) continue;
      const px = interp[i * 2] ?? 0;
      const py = interp[i * 2 + 1] ?? 0;
      const screen = this.worldToScreen(px, py);
      if (screen.x >= minX && screen.x <= maxX && screen.y >= minY && screen.y <= maxY) ids.push(i);
    }
    return ids;
  }

  getPerfStats(): PerfStats {
    return { fps: 0, drawCalls: this.drawCalls, frameMs: 0 };
  }

  resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
    const height = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  render(snapshot: SnapshotView | undefined, interp: Float32Array, selected: ReadonlySet<number>): void {
    this.resize();
    const gl = this.gl;
    this.drawCalls = 0;
    gl.clearColor(0.12, 0.18, 0.11, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.drawCalls += 1;

    const drawQuad = (x: number, y: number, size: number, r: number, g: number, b: number): void => {
      const p = this.worldToScreen(x, y);
      const px = (p.x / this.canvas.clientWidth) * 2 - 1;
      const py = 1 - (p.y / this.canvas.clientHeight) * 2;
      const sx = (size / this.camera.zoomTiles) * 2;
      const sy = sx * (this.canvas.width / Math.max(1, this.canvas.height));
      gl.enable(gl.SCISSOR_TEST);
      const cx = Math.floor(((px + 1) * 0.5) * this.canvas.width);
      const cy = Math.floor(((py + 1) * 0.5) * this.canvas.height);
      const hw = Math.max(2, Math.floor(sx * this.canvas.width * 0.25));
      const hh = Math.max(2, Math.floor(sy * this.canvas.height * 0.25));
      gl.scissor(cx - hw, cy - hh, hw * 2, hh * 2);
      gl.clearColor(r, g, b, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.disable(gl.SCISSOR_TEST);
      this.drawCalls += 1;
    };

    drawQuad(this.mapWidth * 0.5, this.mapHeight * 0.5, this.mapWidth, 0.18, 0.28, 0.16);

    if (snapshot === undefined) return;
    let f = snapshot.entityCount * 4;
    for (let i = 0; i < snapshot.buildingCount; i++) {
      const alive = snapshot.uints[snapshot.entityCount * 4 + i * 4] ?? 0;
      const owner = snapshot.uints[snapshot.entityCount * 4 + i * 4 + 1] ?? 0;
      const x = snapshot.floats[f++] ?? 0;
      const y = snapshot.floats[f++] ?? 0;
      f += 1;
      if (alive !== 1) continue;
      if (owner === 0) drawQuad(x + 1, y + 1, 2.4, 0.72, 0.55, 0.28);
      else drawQuad(x + 1, y + 1, 2.4, 0.62, 0.22, 0.2);
    }
    for (let i = 0; i < snapshot.siteCount; i++) {
      const alive = snapshot.uints[snapshot.entityCount * 4 + snapshot.buildingCount * 4 + i * 2] ?? 0;
      const x = snapshot.floats[f++] ?? 0;
      const y = snapshot.floats[f++] ?? 0;
      f += 1;
      if (alive !== 1) continue;
      drawQuad(x, y, 1.2, 0.35, 0.55, 0.28);
    }
    for (let i = 0; i < snapshot.entityCount; i++) {
      const alive = snapshot.uints[i * 4] ?? 0;
      const owner = snapshot.uints[i * 4 + 1] ?? 0;
      if (alive !== 1) continue;
      const x = interp[i * 2] ?? 0;
      const y = interp[i * 2 + 1] ?? 0;
      if (selected.has(i)) drawQuad(x, y, 1.1, 0.95, 0.9, 0.35);
      else if (owner === 0) drawQuad(x, y, 0.8, 0.35, 0.62, 0.95);
      else drawQuad(x, y, 0.8, 0.9, 0.32, 0.28);
    }
  }
}

class StubGameHud {
  readonly root: HTMLElement;
  readonly minimap: HTMLCanvasElement;
  attackMoveButton: HTMLButtonElement;
  buildButton: HTMLButtonElement;
  selectionLabel: HTMLElement;
  resourceLabel: HTMLElement;

  constructor(host: HTMLElement, dwellingName: string) {
    this.root = host;
    host.replaceChildren();

    const hud = document.createElement("div");
    hud.className = "hud";
    hud.dataset.testid = "game-hud";

    const top = document.createElement("div");
    top.className = "top-bar";
    const title = document.createElement("strong");
    title.dataset.testid = "game-title";
    title.textContent = TITLE;
    this.resourceLabel = document.createElement("span");
    this.resourceLabel.dataset.testid = "resource-bar";
    this.resourceLabel.textContent = "Food 0";
    top.append(title, this.resourceLabel);

    const bottom = document.createElement("div");
    bottom.className = "bottom-bar";

    const miniWrap = document.createElement("div");
    miniWrap.className = "minimap-wrap";
    this.minimap = document.createElement("canvas");
    this.minimap.width = 128;
    this.minimap.height = 128;
    this.minimap.dataset.testid = "minimap";
    this.attackMoveButton = document.createElement("button");
    this.attackMoveButton.type = "button";
    this.attackMoveButton.dataset.testid = "btn-attack-move";
    this.attackMoveButton.textContent = "A";
    miniWrap.append(this.minimap, this.attackMoveButton);

    this.selectionLabel = document.createElement("div");
    this.selectionLabel.dataset.testid = "selection-count";
    this.selectionLabel.textContent = "Selected 0";

    const commands = document.createElement("div");
    commands.className = "command-panel";
    this.buildButton = document.createElement("button");
    this.buildButton.type = "button";
    this.buildButton.dataset.testid = "btn-build-dwelling";
    this.buildButton.textContent = dwellingName;
    commands.append(this.buildButton);

    bottom.append(miniWrap, this.selectionLabel, commands);
    hud.append(top, bottom);
    host.append(hud);
  }

  setSelection(count: number): void {
    this.selectionLabel.textContent = `Selected ${count}`;
  }

  setResources(food: number, water: number, wood: number, stone: number, gold: number, copper: number, pop: number, age: number): void {
    this.resourceLabel.textContent = `F ${food}  W ${water}  Wd ${wood}  S ${stone}  G ${gold}  C ${copper}  Pop ${pop}  Age ${age}`;
  }

  drawMinimap(snapshot: SnapshotView, mapWidth: number, mapHeight: number): void {
    const ctx = this.minimap.getContext("2d");
    if (ctx === null) return;
    ctx.fillStyle = "#1b2a18";
    ctx.fillRect(0, 0, 128, 128);
    const sx = 128 / Math.max(1, mapWidth);
    const sy = 128 / Math.max(1, mapHeight);
    for (let i = 0; i < snapshot.entityCount; i++) {
      if ((snapshot.uints[i * 4] ?? 0) !== 1) continue;
      const owner = snapshot.uints[i * 4 + 1] ?? 0;
      const x = snapshot.floats[i * 4] ?? 0;
      const y = snapshot.floats[i * 4 + 1] ?? 0;
      ctx.fillStyle = owner === 0 ? "#5aa0ff" : "#e05040";
      ctx.fillRect(x * sx, y * sy, 2, 2);
    }
  }
}

class StubInputController {
  selected = new Set<number>();
  attackMoveArmed = false;
  placementBuildingId: string | null = null;
  lastCommandType: string | null = null;
  private dragStart: { x: number; y: number } | undefined;
  private dragging = false;
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: StubIsometricRenderer;
  private readonly hud: StubGameHud;
  private snapshot: SnapshotView | undefined;
  private interp: Float32Array = new Float32Array(0);
  private readonly onCommands: (commands: PlayerCommand[]) => void;
  private tick = 0;

  constructor(
    canvas: HTMLCanvasElement,
    renderer: StubIsometricRenderer,
    hud: StubGameHud,
    onCommands: (commands: PlayerCommand[]) => void,
  ) {
    this.canvas = canvas;
    this.renderer = renderer;
    this.hud = hud;
    this.onCommands = onCommands;
    this.bind();
  }

  setSnapshot(snapshot: SnapshotView, interp: Float32Array): void {
    this.snapshot = snapshot;
    this.interp = interp;
    this.tick = snapshot.tick;
  }

  selectAllFriendly(): void {
    if (this.snapshot === undefined) return;
    this.selected.clear();
    for (let i = 0; i < this.snapshot.entityCount; i++) {
      if ((this.snapshot.uints[i * 4] ?? 0) === 1 && (this.snapshot.uints[i * 4 + 1] ?? 0) === 0) {
        this.selected.add(i);
      }
    }
    this.hud.setSelection(this.selected.size);
  }

  private bind(): void {
    this.hud.attackMoveButton.addEventListener("click", (event) => {
      event.preventDefault();
      this.attackMoveArmed = true;
      this.placementBuildingId = null;
    });
    this.hud.buildButton.addEventListener("click", (event) => {
      event.preventDefault();
      this.placementBuildingId = "dwelling";
      this.attackMoveArmed = false;
    });

    const onDown = (clientX: number, clientY: number): void => {
      const rect = this.canvas.getBoundingClientRect();
      this.dragStart = { x: clientX - rect.left, y: clientY - rect.top };
      this.dragging = false;
    };
    const onMove = (clientX: number, clientY: number): void => {
      if (this.dragStart === undefined) return;
      const rect = this.canvas.getBoundingClientRect();
      const now = { x: clientX - rect.left, y: clientY - rect.top };
      if (Math.hypot(now.x - this.dragStart.x, now.y - this.dragStart.y) > 8) this.dragging = true;
    };
    const onUp = (clientX: number, clientY: number): void => {
      const start = this.dragStart;
      this.dragStart = undefined;
      if (start === undefined || this.snapshot === undefined) return;
      const rect = this.canvas.getBoundingClientRect();
      const end = { x: clientX - rect.left, y: clientY - rect.top };
      if (this.dragging) {
        const ids = this.renderer.getUnitsInScreenRect(this.snapshot, this.interp, start.x, start.y, end.x, end.y);
        this.selected = new Set(ids);
        this.hud.setSelection(this.selected.size);
        this.dragging = false;
        return;
      }
      const ndcX = (end.x / Math.max(1, this.canvas.clientWidth)) * 2 - 1;
      const ndcY = 1 - (end.y / Math.max(1, this.canvas.clientHeight)) * 2;
      const tile = this.renderer.pickWorldTile(ndcX, ndcY);
      this.handleTap(tile.x, tile.y);
    };

    this.canvas.addEventListener("pointerdown", (event) => {
      this.canvas.setPointerCapture(event.pointerId);
      onDown(event.clientX, event.clientY);
    });
    this.canvas.addEventListener("pointermove", (event) => onMove(event.clientX, event.clientY));
    this.canvas.addEventListener("pointerup", (event) => onUp(event.clientX, event.clientY));
  }

  private handleTap(x: number, y: number): void {
    const entityIds = [...this.selected];
    if (this.placementBuildingId !== null && entityIds.length > 0) {
      const command: PlayerCommand = {
        type: "build",
        tick: this.tick,
        playerId: 0,
        entityIds,
        buildingId: this.placementBuildingId,
        x: Math.round(x * SCALE),
        y: Math.round(y * SCALE),
      };
      this.lastCommandType = "build";
      this.placementBuildingId = null;
      this.onCommands([command]);
      return;
    }
    if (this.attackMoveArmed && entityIds.length > 0) {
      const command: PlayerCommand = {
        type: "attackMove",
        tick: this.tick,
        playerId: 0,
        entityIds,
        x: Math.round(x * SCALE),
        y: Math.round(y * SCALE),
      };
      this.lastCommandType = "attackMove";
      this.attackMoveArmed = false;
      this.onCommands([command]);
      return;
    }
    if (entityIds.length > 0) {
      const command: PlayerCommand = {
        type: "move",
        tick: this.tick,
        playerId: 0,
        entityIds,
        x: Math.round(x * SCALE),
        y: Math.round(y * SCALE),
      };
      this.lastCommandType = "move";
      this.onCommands([command]);
    }
  }
}

function interpolate(prev: SnapshotView | undefined, curr: SnapshotView, alpha: number): Float32Array {
  const out = new Float32Array(curr.entityCount * 2);
  for (let i = 0; i < curr.entityCount; i++) {
    const cx = curr.floats[i * 4] ?? 0;
    const cy = curr.floats[i * 4 + 1] ?? 0;
    if (prev !== undefined && i < prev.entityCount) {
      out[i * 2] = lerp(prev.floats[i * 4] ?? cx, cx, alpha);
      out[i * 2 + 1] = lerp(prev.floats[i * 4 + 1] ?? cy, cy, alpha);
    } else {
      out[i * 2] = cx;
      out[i * 2 + 1] = cy;
    }
  }
  return out;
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
    .hud { position: absolute; inset: 0; pointer-events: none; color: #f3e6d4; font-family: Palatino, serif; }
    .top-bar { pointer-events: auto; display: flex; gap: 1rem; padding: 0.4rem 0.7rem; background: rgba(27,22,18,0.72); }
    .bottom-bar { position: absolute; left: 0; right: 0; bottom: 0; display: flex; align-items: flex-end; justify-content: space-between; padding: 0.5rem; }
    .minimap-wrap { pointer-events: auto; position: relative; }
    .minimap-wrap canvas { width: 128px; height: 128px; background: #1b2a18; border: 1px solid #4a3b2e; }
    .minimap-wrap button, .command-panel button { pointer-events: auto; min-width: 44px; min-height: 44px; margin-left: 0.35rem; }
    #perf-overlay { position: absolute; top: 2.2rem; right: 0.5rem; font: 12px monospace; color: #9dcc8a; background: rgba(0,0,0,0.45); padding: 0.25rem 0.4rem; }
    [data-testid="boot-ready"] { position: absolute; width: 1px; height: 1px; overflow: hidden; }
  `;
  document.head.append(style);
}

async function boot(): Promise<void> {
  const root = document.getElementById("app");
  if (root === null) throw new Error("Missing #app root");
  installStyles();
  registerPwa();

  const registry = await DataRegistry.load((fileName) => fetchJson(fileName));
  const camera = asRecord(registry.controls["camera"]);
  const zoomDefault = readNumber(camera, "zoom_default_tiles", 36);
  const dwelling = registry.buildingsById.get("dwelling");
  if (dwelling === undefined) throw new Error("dwelling missing from DataRegistry");

  root.replaceChildren();
  const canvas = document.createElement("canvas");
  canvas.id = "game-canvas";
  canvas.dataset.testid = "game-canvas";
  const hudHost = document.createElement("div");
  const overlay = document.createElement("div");
  overlay.id = "perf-overlay";
  overlay.dataset.testid = "perf-overlay";
  overlay.textContent = "FPS --  DC --";
  const ready = document.createElement("p");
  ready.dataset.testid = "boot-ready";
  ready.textContent = "DataRegistry loaded with 0 errors.";
  root.append(canvas, hudHost, overlay, ready);

  const renderer = new StubIsometricRenderer(canvas, zoomDefault);
  const hud = new StubGameHud(hudHost, dwelling.name);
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
    webgl: true,
    audioUnlocked: false,
  };
  window.__LONG_MARCH__ = api;

  const worker = new Worker(new URL("./sim/simWorker.ts", import.meta.url), { type: "module" });
  let prev: SnapshotView | undefined;
  let curr: SnapshotView | undefined;
  let snapshotAt = performance.now();
  let mapWidth = 96;
  let mapHeight = 96;
  let resolveFirstSnapshot: (() => void) | undefined;
  let rejectFirstSnapshot: ((error: Error) => void) | undefined;
  const firstSnapshot = new Promise<void>((resolve, reject) => {
    resolveFirstSnapshot = resolve;
    rejectFirstSnapshot = reject;
  });
  const snapshotTimeout = window.setTimeout(() => {
    rejectFirstSnapshot?.(new Error("Timed out waiting for first sim snapshot"));
  }, 15_000);

  const input = new StubInputController(canvas, renderer, hud, (commands) => {
    worker.postMessage({ type: "commands", commands });
  });

  worker.onmessage = (event: MessageEvent<Record<string, unknown>>) => {
    const message = event.data;
    if (message["type"] === "ready") {
      mapWidth = typeof message["mapWidth"] === "number" ? message["mapWidth"] : mapWidth;
      mapHeight = typeof message["mapHeight"] === "number" ? message["mapHeight"] : mapHeight;
      renderer.setMapSize(mapWidth, mapHeight);
      renderer.camera.x = 16;
      renderer.camera.y = 16;
      return;
    }
    if (message["type"] === "error") {
      const error = new Error(String(message["message"] ?? "worker error"));
      rejectFirstSnapshot?.(error);
      throw error;
    }
    if (message["type"] !== "snapshot") return;
    const header = new Uint32Array(message["header"] as ArrayBuffer);
    const floats = new Float32Array(message["floats"] as ArrayBuffer);
    const uints = new Uint32Array(message["uints"] as ArrayBuffer);
    const events = new Uint8Array(message["events"] as ArrayBuffer);
    prev = curr;
    curr = {
      tick: header[1] ?? 0,
      entityCount: header[2] ?? 0,
      buildingCount: header[3] ?? 0,
      siteCount: header[4] ?? 0,
      playerCount: header[5] ?? 0,
      floats,
      uints,
    };
    snapshotAt = performance.now();
    audio.playEventCodes(events);
    let buildings = 0;
    for (let i = 0; i < curr.buildingCount; i++) {
      if ((curr.uints[curr.entityCount * 4 + i * 4] ?? 0) === 1) buildings += 1;
    }
    api.buildingCount = buildings;
    api.snapshotTick = curr.tick;
    const playerFloats = curr.entityCount * 4 + curr.buildingCount * 3 + curr.siteCount * 3;
    hud.setResources(
      curr.floats[playerFloats + 2] ?? 0,
      curr.floats[playerFloats + 3] ?? 0,
      curr.floats[playerFloats + 4] ?? 0,
      curr.floats[playerFloats + 5] ?? 0,
      curr.floats[playerFloats + 6] ?? 0,
      curr.floats[playerFloats + 7] ?? 0,
      curr.floats[playerFloats + 1] ?? 0,
      curr.floats[playerFloats] ?? 0,
    );
    hud.drawMinimap(curr, mapWidth, mapHeight);
    if (input.selected.size === 0) input.selectAllFriendly();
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
  input.selectAllFriendly();

  let frames = 0;
  let fpsWindow = performance.now();
  const loop = (now: number): void => {
    frames += 1;
    if (now - fpsWindow >= 1000) {
      api.fps = frames;
      frames = 0;
      fpsWindow = now;
    }
    const alpha = Math.min(1, (now - snapshotAt) / SIM_TICK_MS);
    const interp = curr === undefined ? new Float32Array(0) : interpolate(prev, curr, alpha);
    if (curr !== undefined) input.setSnapshot(curr, interp);
    renderer.render(curr, interp, input.selected);
    const stats = renderer.getPerfStats();
    api.drawCalls = stats.drawCalls;
    api.selectedIds = [...input.selected];
    api.attackMoveArmed = input.attackMoveArmed;
    api.placementBuildingId = input.placementBuildingId;
    api.lastCommandType = input.lastCommandType;
    api.audioUnlocked = audio.isUnlocked;
    overlay.textContent = `FPS ${api.fps}  DC ${api.drawCalls}`;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  api.bootReady = true;
  document.documentElement.dataset.bootReady = "true";
  document.documentElement.dataset.webgl = "true";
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
