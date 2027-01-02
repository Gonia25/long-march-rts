import {queueScenarioEditorReturn,consumeScenarioEditorReturn} from "./ui/scenarioDesigns";
import { DEFAULT_MAP_LAYOUT_VERSION } from "./sim/world/maps/types";
import { presentation } from "./sim/data/presentation";
import { HEARTH_PROLOGUE, prologueLobby } from "./sim/world/hearthPrologue";
import { briefWatch } from "./ui/firstWatch";
import { openPhoto } from "./ui/photo";
import { briefCommander, riverRecording } from "./ui/riverBattle";
import { watchDuel } from "./ui/duelViewer";
import { lastDuel, keepDuel } from "./ui/duelArchive";
import type { DuelTape } from "./sim/serialization/duelTape";
/**
 * Milestone 1 bootstrap: main menu, worker bridge, renderer, input, HUD, audio.
 */

import { hearthUnitStats } from "./sim/data/hearthBonuses";
import { hearthDuel, type HearthChoice } from "./ui/screens/hearthDuel";
import { identity } from "./audio/catalog";
import { AudioEngine } from "./audio/index";
import { Exploration } from "./input/exploration";
import { InputController } from "./input/InputController";
import {StaticWorldRows} from "./input/worldRows";
import { MapPlacementValidator, type MapPlacementView } from "./input/placement";
import { groundProjection, unitPickScore } from "./input/targeting";
import type { CameraAdapter, InputWorldView, PickAdapter, PickHit, PointerKind, SelectionFrame, InputEntityView } from "./input/types";
import { catalogFromRegistry, IsometricRenderer } from "./render/index";
import { airAnchor } from "./render/eraUnits/air";
import { age1IdleSpread, resetAge1Spread, tickAge1Spread } from "./render/age1/units/spread";
import { registerLockstepNet } from "./sim/net/index";
import { mountPowerSiloHud } from "./ui/powerSiloHud";
import { detectDefaultQuality } from "./render/renderConfig";
import { decodeRenderSnapshot } from "./render/snapshot";
import { applyFogToSnapshot, interpolateSnapshots } from "./render/visibleSnapshot";
import { hash2 } from "./render/terrain/noise";
import { TerrainId } from "./render/terrain/types";
import { isHerdSite } from "./sim/world/siteDisplay";
import type { RenderCatalog, RenderSnapshot, SlingRelease } from "./render/types";
import { DataRegistry } from "./sim/data/registry";
import { SCALE } from "./sim/math/fixed";
import { SIM_TICK_MS, type HudPayload } from "./sim/simWorker";
import type {IdleWorkPreview} from "./sim/systems/autoGather";
import type { PlayerCommand } from "./sim/types";
import { compactLobby } from "./sim/serialization/lobbySettings";
import { canRecover, clearRecovery, consumeLaunch, lastMatch, matchClock, reloadGame, saveMatch, type LocalMatch } from "./ui/singlePlayer";
import { openManual } from "./ui/hearthManual";
import { HearthGuide, newTraining, type Lesson, type TrainingState } from "./ui/hearthGuide";
import { resolveTerrainTheme } from "./terrainThemes";
import { applyGraphicsDisplaySettings, playerSettings, storePlayerSettings } from "./ui/playerSettings";
import { PerformanceMeter, performanceLabel } from "./ui/performanceMeter";
import { battlePlan } from "./ui/battlePlan";
import { placementRiskCopy } from "./ui/placementRiskCopy";
import { FieldCues } from "./ui/fieldCues";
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
import { LobbyScreen, newMapSeed, type SkirmishLobbyConfig } from "./ui/lobby";
import { ScenarioEditorScreen } from "./ui/scenarioEditor";
import { prepareScenarioLaunch } from "./ui/scenarioLaunch";
import { importScenarioJson } from "./sim/serialization/scenario";
import { mountMatchDiplomacy } from "./ui/matchDiplomacy";
import { applyTheme, createEndScreen, setThemeEra, themeEraFromAge } from "./ui/theme/index";
import type { ThemeEraId } from "./ui/theme/types";
import {AgeAdvanceNotice} from "./ui/ageAdvanceNotice";
import * as THREE from "three";

const TITLE = "18,000";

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
  inspect?: () => {
    camera:{x:number;y:number;zoom:number}; width:number; height:number;
    sites:Array<{x:number;y:number;slot:number;kind:number;workers:number;remaining:number}>;
    buildings:Array<{x:number;y:number;slot:number;type:string;owner:number}>;
    report:InputWorldView["report"]; stocks:InputWorldView["stocks"]; paused:boolean;
    stats:ReturnType<IsometricRenderer["getPerfStats"]>;
    display:ReturnType<IsometricRenderer["getDisplaySettings"]>;
    terrainTheme:ReturnType<IsometricRenderer["getTerrainTheme"]>;
    paving:ReturnType<IsometricRenderer["getCivicPavingStats"]>;
    decorations:number;
  };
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
  restore?: LocalMatch;
  atFord?:boolean;
  training?: TrainingState;
}

async function fetchJson(fileName: string): Promise<unknown> {
  const url = `${import.meta.env.BASE_URL}data/${fileName}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load ${url}: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<unknown>;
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

function fxToTiles(fixed: number): number {
  return fixed / SCALE;
}

class RendererPickAdapter implements PickAdapter {
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly renderer: IsometricRenderer,
    private readonly getSnapshot: () => RenderSnapshot | undefined,
    private readonly catalog: RenderCatalog,
    private readonly getTerrain: () => MapPlacementView | undefined,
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

  ground(screenX:number,screenY:number): PickHit {
    const p=this.renderer.cameraController.pickWorld(this.toNdc(screenX,screenY));
    return {kind:"ground", x:p?.x??-1, y:p?.z??-1, tileX:p?.tileX??-1, tileY:p?.tileY??-1};
  }

  pick(screenX: number, screenY: number, pointer:PointerKind="touch"): PickHit {
    const snapshot = this.getSnapshot();
    const hit = this.renderer.cameraController.pickWorld(this.toNdc(screenX,screenY));
    if (snapshot !== undefined) {
      // Work in CSS pixels. A vertical capsule catches both the crown of a tree
      // and its trunk, and a moving unit's head as well as its selection ring.
      const rect=this.canvas.getBoundingClientRect();
      const camera=this.renderer.cameraController;
      const view=camera.getViewSize();
      const px=rect.width / camera.getZoomTiles();
      const anchor=camera.worldToScreen(0,0,0), up=camera.worldToScreen(0,1,0);
      const vertical=(anchor.y-up.y)*rect.height/view.height;
      const projection=groundProjection(anchor,camera.worldToScreen(1,0,0),camera.worldToScreen(0,0,1),
        rect.width/view.width,rect.height/view.height,rect.left-screenX,rect.top-screenY);
      let best: { hit:PickHit; score:number } | undefined;
      const consider=(kind:"building"|"resource",slot:number,x:number,y:number,
        height:number,radius:number,priority:number):void=>{
        const dx=projection.x(x,y);
        if(Math.abs(dx)>radius) return;
        const dy=projection.y(x,y);
        const dist=Math.hypot(dx,Math.max(-dy,dy-height*vertical,0));
        const score=priority + dist/radius + .045*Math.abs(dy-height*vertical*.37)/Math.max(1,px);
        if(dist<=radius && (!best || score<best.score)) best={hit:{kind,slot,x,y},score};
      };
      for (const entity of snapshot.entities) {
        const unitId = this.catalog.unitIdByTypeIndex[entity.typeIndex] ?? "";
        const spread = age1IdleSpread(unitId, entity.slot, entity.orderType ?? 0, entity.animBits ?? 0);
        const x=fxToTiles(entity.posX)+spread.dx, y=fxToTiles(entity.posY)+spread.dz;
        const score=unitPickScore(projection.x(x,y),projection.y(x,y),px,vertical,pointer,unitId==="spiked_ram_cart",airAnchor(unitId));
        if(score<(best?.score??Infinity))best={hit:{kind:"unit",slot:entity.slot,x,y,owner:entity.owner,typeId:unitId},score};
      }
      // No non-unit has a priority below -.03.
      if(best && best.score<-.03)return best.hit;
      const map=this.getTerrain();
      const animals=new Map(this.renderer.animalPositions().map(a=>[a.slot,a]));
      for (const site of snapshot.resources) {
        if (site.remaining<=0 || site.siteKind===8 || site.siteKind===9) continue;
        const key=this.catalog.resources[site.resourceIndex]?.id;
        if (key==="wood" && map) {
          const left=site.tileX&~3, top=site.tileY&~3;
          for(let y=top;y<top+4 && y<map.mapHeight;y++) for(let x=left;x<left+4 && x<map.mapWidth;x++) {
            if (map.tiles[y*map.mapWidth+x]!==TerrainId.Forest) continue;
            const tx=x+.5+(hash2(x,y,5)-.5)*.72,tz=y+.5+(hash2(x,y,8)-.5)*.72;
            const scale=.73+hash2(x,y,17)*.38;
            consider("resource",site.slot,tx,tz,2.52*scale,Math.max(17,px*.69*scale),.31);
          }
          continue;
        }
        const herd=isHerdSite(site.siteKind);
        const animal=herd ? animals.get(site.slot) : undefined;
        consider("resource",site.slot,animal?.x??site.tileX+.5,animal?.z??site.tileY+.5,
          herd?.74:.53,Math.max(20,px*(herd?.49:key==="food"?1.05:.79)),herd?-.03:.08);
      }
      for(const b of snapshot.buildings) {
        const def=this.catalog.buildings[b.typeIndex];
        const w=def?.footprintW??1,h=def?.footprintH??1;
        const inside=hit && hit.x>=b.tileX && hit.x<b.tileX+w && hit.z>=b.tileY && hit.z<b.tileY+h;
        const x=b.tileX+w*.5,y=b.tileY+h*.5;
        consider("building",b.slot,x,y,Math.min(w,h)*.60,Math.max(22,Math.min(w,h)*px*.59),.15);
        if (inside && (!best || best.score>.72)) best={hit:{kind:"building",slot:b.slot,x,y},score:.72};
      }
      // The starting huts belong to the village. Tapping one opens its
      // Hearth, while a real Dwelling always gets its own building slot.
      if(!best) for(const hut of this.renderer.villageHuts()) {
        const home=snapshot.buildings.find(b=>b.owner===hut.owner &&
          this.catalog.buildings[b.typeIndex]?.id==="home_base");
        if(home && home.owner===0) consider("building",home.slot,hut.tileX+1,hut.tileY+1,
          1.21*hut.scale,Math.max(16,px*.77*hut.scale),.5);
      }
      if(best?.hit.kind==="building"){
        const chosen=best.hit;
        const b=snapshot.buildings.find(b=>b.slot===chosen.slot);
        if(b)return {...chosen,owner:b.owner,typeId:this.catalog.buildingIdByTypeIndex[b.typeIndex]??"",
          tileX:b.tileX,tileY:b.tileY};
      }
      if(best)return best.hit;
    }
    if (hit === null) {
      return { kind: "ground", x: 0, y: 0, tileX: 0, tileY: 0 };
    }
    return { kind: "ground", x: hit.x, y: hit.z, tileX: hit.tileX, tileY: hit.tileY };
  }

  /** Batch-project the last drawn poses with a single layout read, even
   * when a lasso encloses an entire army at the strategic zoom limit. */
  selectionFrame():SelectionFrame {
    const camera=this.renderer.cameraController;
    const rect=this.canvas.getBoundingClientRect();
    const view=camera.getViewSize();
    const anchor=camera.worldToScreen(0,0,0);
    const vertical=(anchor.y-camera.worldToScreen(0,1,0).y)*rect.height/view.height;
    const projection=groundProjection(anchor,camera.worldToScreen(1,0,0),
      camera.worldToScreen(0,0,1),rect.width/view.width,rect.height/view.height,rect.left,rect.top);
    const poses=new Map(this.getSnapshot()?.entities.map(e=>[e.slot,e]));
    const point=(unit:InputEntityView)=>{
      const pose=poses.get(unit.slot);
      if(!pose || pose.owner!==unit.owner || this.catalog.unitIdByTypeIndex[pose.typeIndex]!==unit.typeId)return;
      const offset=age1IdleSpread(unit.typeId,unit.slot,pose.orderType??0,pose.animBits??0);
      const x=fxToTiles(pose.posX)+offset.dx,z=fxToTiles(pose.posY)+offset.dz;
      return {x:projection.x(x,z),y:projection.y(x,z)-airAnchor(unit.typeId)*vertical};
    };
    return {point,visible:unit=>{
      const p=point(unit);
      return !!p && p.x>=rect.left && p.y>=rect.top && p.x<=rect.right && p.y<=rect.bottom;
    }};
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
  constructor(private readonly renderer: IsometricRenderer, private readonly scale = 1) {}

  panByScreen(dx: number, dy: number): void {
    this.renderer.cameraController.panScreen(dx * this.scale, dy * this.scale);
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
  rows:StaticWorldRows,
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
        carryResource: entity.carryResource??-1,
        carryAmount: entity.carryAmount??0,
        orderType: entity.orderType??0,
        stance:((entity.animBits??0)>>3)&3,
        idle: (entity.flags & 8) !== 0,
        alive: true,
      };
    }) ?? [];
  const buildings=rows.buildings(snapshot?.buildings);
  const resources=rows.resources(snapshot?.resources);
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
    powerGenerated: hud?.era?.generated??0,
    powerUsed: hud?.era?.used??0,
    ...(hud?.era ? {era:hud.era} : {}),
    entities,
    buildings,
    resources,
    playerCivs:snapshot?.playerCivIndex??[],
    ...(hud?.playerRelations?{playerRelations:hud.playerRelations}:{}),
    lastAlert: null,
  };
}

function registerPwa(): void {
  if (!("serviceWorker" in navigator)) return;
  // An immediate revisit after a deploy may still have the previous controller.
  // Change the script URL with the shell version so the browser installs the
  // new portrait and module cache before the next offline session.
  const swUrl = `${import.meta.env.BASE_URL}sw.js?v=5`;
  void navigator.serviceWorker.register(swUrl, { scope: import.meta.env.BASE_URL, updateViaCache:"none" }).catch(() => {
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
    #hud-host { position: absolute; inset: 0; pointer-events: none; z-index: 0; }
    #app > .lm-screen { z-index: 20; }
    #perf-overlay {
      pointer-events:none; user-select:none; position:absolute; z-index:6;
      top:max(60px,calc(env(safe-area-inset-top) + 52px)); right:max(8px,env(safe-area-inset-right));
      font:600 12px/1.45 ui-monospace,monospace; white-space:pre; text-align:right;
      color:#ffdfaa; background:#1b130de8; border:1px solid #b69155;
      border-radius:4px; padding:4px 8px; box-shadow:0 2px 6px #0006;
    }
    #perf-overlay::first-line { color:#e0efb5; }
    @media (max-width:855px) {
      #perf-overlay { font-size:10px; padding:3px 5px; }
      #hud-host:has(.lm-site:not(.lm-hidden)) ~ #perf-overlay { top:114px; }
    }
    @media (max-width:680px) {
      #perf-overlay { top:98px; }
      #hud-host:has(.lm-site:not(.lm-hidden)) ~ #perf-overlay { top:158px; }
    }
    [data-testid="boot-ready"], [data-testid="game-title"], [data-testid="selection-count"] {
      position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0);
    }
    #victory-screen { position: absolute; inset: 0; z-index: 8; }
  `;
  document.head.append(style);
}

// The camera stores horizontal tiles. A wide desktop view fills a portrait
// tablet with black margins unless the opening uses a narrower horizontal span.
function openingSpan(width:number,height:number):number{
  return Math.max(18,Math.min(27,Math.round(27*Math.sqrt(width/Math.max(1,height)/1.22))));
}

function difficultyId(label: string): string {
  const lower = label.toLowerCase();
  if (lower.startsWith("easy")) return "easy";
  if (lower.startsWith("hard")) return "hard";
  if (lower.startsWith("brutal")) return "brutal";
  return "normal";
}

function optionsFromLobby(settings: SkirmishLobbyConfig): SkirmishOptions {
  settings=compactLobby({...settings,mapLayoutVersion:settings.mapLayoutVersion??DEFAULT_MAP_LAYOUT_VERSION});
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

function currentQuality(){return qualityFromQuery() ?? playerSettings().quality ?? (navigator.webdriver ? "low" : detectDefaultQuality());}

async function showFrontEnd(root: HTMLElement, audio: AudioEngine, registry: DataRegistry): Promise<SkirmishOptions> {
  const queued = consumeLaunch();
  const [saved,checkpoint,archive] = await Promise.all([
    lastMatch().catch(()=>null),lastMatch("recovery").catch(()=>null),lastDuel().catch(()=>null)
  ]);
  const resume = (state: LocalMatch): SkirmishOptions => ({
    ...optionsFromLobby({...state.lobby,mapLayoutVersion:state.lobby.mapLayoutVersion??1}),
    ...(state.scenarioJson !== undefined ? {scenarioJson: state.scenarioJson} : {}),
    restore: state,
    ...(state.training ? {training:state.training}:{}),
  });
  if (queued?.resume && saved) return resume(saved);
  if (queued && !queued.resume) {
    // Restart preserves the authored map even if a legacy editor launch saved
    // default skirmish metadata. Existing saves preserve their binary lobby.
    if(queued.scenarioJson){
      const launch=prepareScenarioLaunch(registry,queued.scenarioJson,queued.lobby);
      return {...optionsFromLobby({...launch.lobby,mapLayoutVersion:launch.lobby.mapLayoutVersion??1}),scenarioJson:launch.scenarioJson};
    }
    return { ...optionsFromLobby(queued.lobby), ...(queued.lesson ? {training:newTraining(queued.lesson)}:{}) };
  }
  let returningDraft:string|undefined;try{returningDraft=consumeScenarioEditorReturn(window.sessionStorage);}catch{/* ordinary menu remains available */}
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

    const startHearth = (lesson?:Lesson,choice?:HearthChoice):void => {
      const settings = hearthDuel(registry,choice);
      clearScreens();
      resolve({...optionsFromLobby(settings),...(lesson?{training:newTraining(lesson)}:{})});
    };

    const lessonName=(state:LocalMatch):string=>state.lobby.gameModeId===HEARTH_PROLOGUE?"First Watch":state.training?.lesson==="tut_1"
      ?"Hearth & Harvest":state.training?.lesson==="tut_2"?"Siege training":"";
    const showMenuScreen = (): void => {
      clearScreens();
      menu = new MainMenuScreen({
        onExample:()=>void watchDuel(root,registry,riverRecording(),audio,currentQuality(),state=>{
          clearScreens();
          resolve({...resume(state),atFord:true});
        }),
        ...(archive ? {onReplay:()=>void watchDuel(root,registry,archive,audio,currentQuality())}:{}),
        ...(canRecover(saved,checkpoint) ? {
          recoveryLabel:(lessonName(checkpoint)?"Resume "+lessonName(checkpoint):"Resume autosave")+" · "+matchClock(checkpoint.tick),
          onRecover(){clearScreens();resolve(resume(checkpoint));}
        }:{}),
        ...(saved ? { resumeLabel: "Continue · " + (lessonName(saved) || registry.agesById.get(saved.age)?.name || "Skirmish") + " · " + matchClock(saved.tick),
          onContinue() { clearScreens(); resolve(resume(saved)); } } : {}),
        onHearth() { startHearth(); },
        council: {
          registry,
          preview(index) { audio.playSfx(identity(index).signal,.38); },
          play(choice) { startHearth(undefined,choice); },
        },
        onAction(action) {
          if (action === "tutorial") { startHearth("tut_1"); return; }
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
          showNotice(root, "This mode is unavailable.");
        },
      }, "ancient");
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
        onFirstWatch(){
          clearScreens();
          resolve(optionsFromLobby(prologueLobby(registry)));
        },
        onBack() {
          showMenuScreen();
        },
        onStartMission({campaign,missionId}) {
          if(campaign==="tutorial" && (missionId==="tut_1" || missionId==="tut_2")) {
            startHearth(missionId); return;
          }
          showNotice(root, "The first two Primal Age tutorials are open for practice.");
        },
      });
      campaign.mount(root);
    };

    const showEditor = (draft?:string): void => {
      clearScreens();
      editor = new ScenarioEditorScreen(data, registry, {
        onBack() {
          showMenuScreen();
        },
        onPlay(scenarioJson) {
          const launch=prepareScenarioLaunch(registry,scenarioJson);
          clearScreens();
          resolve({ ...optionsFromLobby(launch.lobby), scenarioJson:launch.scenarioJson });
        },
      });
      if(draft!==undefined)try{editor.restoreDraft(importScenarioJson(draft));}catch{/* safe default editor */}
      editor.mount(root);
    };

    const showOptions = (): void => {
      clearScreens();
      options = new OptionsScreen(data, {
        onBack() {
          showMenuScreen();
        },
        onChange(values) {
          storePlayerSettings(values);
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

    if(returningDraft!==undefined)showEditor(returningDraft);else showMenuScreen();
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

function showVictory(root: HTMLElement, winner: number, era: ThemeEraId, onRematch:()=>void,
  stats?: StatsScreenData, onNewMap?:()=>void, leave:()=>void=()=>window.location.reload(),
  onReplay?:()=>void): void {
  if (root.querySelector("#victory-screen") !== null || root.querySelector("[data-testid='screen-stats']") !== null) return;
  if (stats !== undefined) {
    const screen = new StatsScreen(
      stats,
      {
        onRematch,
        ...(onReplay?{onReplay}:{}),
        ...(onNewMap?{onNewMap}:{}),
        onContinue:leave,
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
    winner === 0 ? "Your village prevailed." : "Your opponents prevailed.",
  );
  overlay.id = "victory-screen";
  overlay.dataset.testid = "victory-screen";
  const heading = overlay.querySelector("h1");
  if (heading !== null) heading.dataset.testid = winner === 0 ? "victory-title" : "defeat-title";
  const action=document.createElement("button");
  action.className="lm-btn lm-btn-primary";
  action.textContent="Main menu";
  action.addEventListener("click",leave);
  overlay.append(action);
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
  const meter = new PerformanceMeter();
  const forcePerformance = new URLSearchParams(location.search).has("perf");
  const overlay = document.createElement("div");
  overlay.id = "perf-overlay";
  overlay.hidden = true;
  overlay.dataset.testid = "perf-overlay";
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
  const loading=document.createElement("section");
  loading.className="lm-loading";
  loading.setAttribute("role","status");
  const heading=document.createElement("strong");
  heading.textContent=registry.agesById.get(options.lobby.startAge)?.name??TITLE;
  const step=document.createElement("span");
  step.textContent=options.restore?"Restoring your settlement…":"Preparing the map…";
  const progress=document.createElement("progress");
  progress.max=4;
  progress.value=1;
  loading.append(heading,progress,step);
  root.append(loading);
  // Paint before creating geometry on the main thread.
  await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));

  stabilizeRendererSize();
  const width = Math.max(1, canvas.clientWidth || window.innerWidth);
  const height = Math.max(1, canvas.clientHeight || window.innerHeight);
  const renderScale = navigator.webdriver ? 0.5 : 1;
  const sizeDef = registry.maps.sizes.find((s) => s.id === options.mapSize) ?? registry.maps.sizes[0];
  if (sizeDef === undefined) throw new Error("maps.json is missing a playable size");
  const authored=options.scenarioJson?importScenarioJson(options.scenarioJson):undefined;
  const initialMapWidth=authored?.width??sizeDef.width_tiles;
  const initialMapHeight=authored?.height??sizeDef.height_tiles;
  resetAge1Spread();
  const renderer = new IsometricRenderer({
    canvas,
    catalog,
    width: Math.max(1, Math.floor(width * renderScale)),
    height: Math.max(1, Math.floor(height * renderScale)),
    quality: currentQuality(),
    hearthOnly: options.lobby.endAge===1 && options.scenarioJson===undefined,
    mapWidthTiles: initialMapWidth,
    mapHeightTiles: initialMapHeight,
    registry,
  });
  audio.connectDisplayContactRenderer(renderer);
  applyGraphicsDisplaySettings(renderer);
  renderer.setTerrainTheme(resolveTerrainTheme(options.lobby.terrainTheme,options.lobby.startAge));
  api.webgl = canvas.getContext("webgl2") !== null;
  if(!api.webgl) throw new Error("WebGL 2 could not start. Close other graphics-heavy tabs and try again.");
  progress.value=2;
  const assets=Promise.race([
    renderer.prepareOpening(),new Promise<void>(resolve=>setTimeout(resolve,3800)),
  ]);

  const healer=registry.unitsById.get("hearth_shaman");
  audio.setCatalog({
    ...(options.lobby.endAge>1 ? {eraProfiles:presentation(registry)}:{}),
    buildings:catalog.buildings,
    buildingIdByTypeIndex:catalog.buildingIdByTypeIndex,
    ...(options.lobby.endAge===1 ? {
      hearthCivilizations:registry.civilizations.map(c=>c.id),
      healingRanges:registry.civilizations.map((_,i)=>healer?hearthUnitStats(registry,i,healer).range:6),
    }:{}),
    unitIdByTypeIndex: catalog.unitIdByTypeIndex,
    resourceIdByIndex: catalog.resources.map((resource) => resource.id),
  });
  let pauseScreen: PauseMenuScreen | undefined;
  let optionsScreen: OptionsScreen | undefined;
  let snapshot: RenderSnapshot | undefined;
  // A worker packet can arrive between two paints. Hit-test the picture
  // under the finger, then let InputController validate against live sight.
  let presented: RenderSnapshot | undefined;
  let hud: HudPayload | undefined;
  const ageNotice=new AgeAdvanceNotice(root,registry);
  let mapWidth = initialMapWidth;
  let mapHeight = initialMapHeight;
  let placeTileX = 12;
  let placeTileY = 12;
  let homeTileX = 8;
  let homeTileY = 8;
  let fog: Uint8Array | undefined;
  let mapView: MapPlacementView | undefined;
  let exploration: Exploration | undefined;
  let worldSource: RenderSnapshot | undefined;
  let cachedWorld: InputWorldView | undefined;
  const staticWorldRows=new StaticWorldRows(registry);
  const worldView = (): InputWorldView => {
    if (!cachedWorld || snapshot !== worldSource) {
      cachedWorld = buildWorldView(registry, snapshot, hud, mapWidth, mapHeight,staticWorldRows);
      worldSource = snapshot;
      if (hud?.report) cachedWorld.report = hud.report;
      cachedWorld.endAge = options.lobby.endAge;
      cachedWorld.wonders=options.lobby.wonders;
      cachedWorld.sovereign=options.lobby.gameModeId==="sovereign_hero";
      cachedWorld.gameModeId=options.lobby.gameModeId;
      const rulesVersion=(options.lobby as typeof options.lobby & {gameplayRulesVersion?:number}).gameplayRulesVersion;
      if(rulesVersion!==undefined)cachedWorld.gameplayRulesVersion=rulesVersion;
      cachedWorld.patrolAvailable=rulesVersion===2;
      cachedWorld.homeOrdersAvailable=rulesVersion===2&&(options.lobby as typeof options.lobby & {homeOrdersVersion?:number}).homeOrdersVersion===1;
      if (exploration) {
        cachedWorld.exploration = exploration;
        cachedWorld.lastAlert = exploration.alert;
      }
    }
    cachedWorld.viewport = renderer.cameraController.groundCorners();
    return cachedWorld;
  };

  const pick = new RendererPickAdapter(canvas, renderer, () => presented ?? snapshot, catalog, () => mapView);
  const camera = new RendererCameraAdapter(renderer, renderScale);
  const input = new InputController({
    registry,
    playerId: 0,
    getWorld: worldView,
    pick,
    camera,
    placement: new MapPlacementValidator(registry, () => mapView),
    requestSettlement:()=>hudHost.querySelector<HTMLButtonElement>("[data-testid='cmd-populate'],[data-testid='cmd-garrison'],[data-testid='cmd-sortie']")?.click(),
    requestCommandSlot:index=>gameHud.activateCommandSlot(index),
    onOrders:submitOrders,
  });
  const positionHud=():void=>{
    const settings=playerSettings();
    hudHost.classList.toggle("lm-left-handed",settings.leftHanded);
    if(input.getState().lassoMode!==settings.lasso) input.hudAction({type:"toggleLasso"});
  };
  positionHud();
  input.bindDom(canvas);
  window.addEventListener("blur",()=>input.cancelGesture());
  canvas.addEventListener("contextmenu",e=>e.preventDefault());

  const firstWatch=options.lobby.gameModeId===HEARTH_PROLOGUE;
  const fieldCues = new FieldCues(hudHost,registry,pick);
  const planning=options.lobby.endAge===1&&!options.training&&!options.scenarioJson
    ?battlePlan(hudHost,slots=>input.reservePlannedWorkers(slots),active=>{
      input.cancelGesture();
      // The HUD button, Execute and keyboard shortcut all commit at the
      // gesture boundary, even when Plan reopens before the next paint.
      if(active)syncClock(true);
      else if(clockPaused && !input.menuOpen && !briefing && !ended)resumeOrders();
    }):undefined;
  const togglePlanning=()=>{
    if(!planning||!api.bootReady||ended||input.getState().pausedMenu||document.querySelector("dialog[open]"))return;
    planning.toggle();
  };
  let idleWorkRequest=0,idleWorkResponse:IdleWorkPreview|undefined;
  const requestIdleWork=()=>{
    const requestId=++idleWorkRequest;
    worker.postMessage({type:"idleWorkPreview",requestId});
    return requestId;
  };
  const gameHud = new GameHUD({
    ...(options.lobby.gameplayRulesVersion===2&&options.lobby.homeOrdersVersion===1&&options.lobby.endAge>1
      ?{idleWorkPreview:{request:requestIdleWork,read:()=>idleWorkResponse}}:{}),
    ...(planning?{onPlan:togglePlanning}:{}),
    registry,
    controller: input,
    getWorld: worldView,
  });
  gameHud.mount(hudHost);
  audio.bindHud(hudHost);
  const guide=options.training ? new HearthGuide(hudHost,options.training,lesson=>{
    reloadGame(options.lobby,undefined,false,lesson??undefined);
  }) : undefined;
  const powerHud = mountPowerSiloHud(hudHost, registry);

  const worker = new Worker(new URL("./sim/simWorker.ts", import.meta.url), { type: "module" });
  const run=options.restore?.run ?? Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
  let ended = false;
  let writing = false;
  let exitSave = false;
  let failedExitTick = -1;
  let checkpointPending = false;
  let checkpointRetryAt = 0;
  let checkpointWasBackground = false;
  let backgroundRetryUsed = false;
  let checkpointTick = options.restore?.tick??0;
  let savingCheckpoint:Promise<void>|undefined;
  // Checkpoints include a copy of unexecuted orders. Reloading executes
  // them on the first playable tick. Undo in the running match remains local.
  const requestSave=(recovery=false)=>{
    worker.postMessage({type:"save",recovery,...(planning?.queue.length?{commands:planning.queue}:{})});
  };
  const checkpointMatch=(background=false,retrying=false):void=>{
    const tick=hud?.tick??0;
    if(ended || writing || checkpointPending || tick-checkpointTick<(background?100:1800)) return;
    if(!background && performance.now()<checkpointRetryAt) return;
    if(!retrying)backgroundRetryUsed=false;
    checkpointPending=true;
    checkpointWasBackground=background;
    requestSave(true);
  };
  let clockPaused = false;
  let placementWarningOpen=false;
  const syncClock = (paused:boolean,orders?:PlayerCommand[]):void => {
    if (paused===clockPaused) return;
    clockPaused=paused;
    meter.reset();
    overlay.hidden=paused || (!forcePerformance && !playerSettings().showPerformance);
    overlay.textContent="FPS …    p95 … ms\n… calls   … tris";
    api.fps=0;
    worker.postMessage({type: paused ? "pause" : "resume",...(orders?.length?{commands:orders}:{})});
    audio.setPaused(paused);
  };
  document.addEventListener("visibilitychange",()=>{
    if (!api.bootReady || !document.hidden || ended) return;
    if (!input.getState().pausedMenu) input.hudAction({type:"pauseMenu"});
    syncClock(true);
    checkpointMatch(true);
  });
  // WebKit can reclaim a background GPU context. Freeze play and keep the last
  // position recoverable even if the browser discards the tab entirely.
  canvas.addEventListener("webglcontextlost",event=>{
    if(ended)return;
    event.preventDefault();
    if(!api.bootReady) return;
    if(!input.getState().pausedMenu) input.hudAction({type:"pauseMenu"});
    syncClock(true);
    checkpointMatch(true);
  });
  canvas.addEventListener("webglcontextrestored",()=>{
    if(!ended && api.bootReady && curr){
      renderer.applySnapshot(curr,true);
      renderer.render(0);
    }
  });
  // Simulation delivery is independent of WebGL. Retain only the feedback
  // for the next paint. Planned commands ride the resume packet exactly once.
  let feedback:PlayerCommand[]=[];
  function submitOrders(orders:PlayerCommand[]):void {
    if(ended || !api.bootReady || briefing || input.menuOpen || placementWarningOpen)return;
    if(planning?.active) {
      planning.add(orders);
      return;
    }
    if(clockPaused)resumeOrders();
    worker.postMessage({type:"commands",commands:orders});
    feedback.push(...orders);
  }
  function resumeOrders():void {
    const plan=planning?.queue.length ? planning.take() : undefined;
    syncClock(false,plan);
    if(plan)feedback.push(...plan);
  }

  const endMatch = (winner:number,stats?:StatsScreenData,duel?:DuelTape):void=>{
    if (ended) return;
    ended=true;
    overlay.hidden=true;
    const cleanup=Promise.all([
      Promise.resolve(savingCheckpoint).then(()=>clearRecovery(run)).catch(()=>{}),
      duel?keepDuel(duel).catch(()=>{}):undefined,
    ]);
    let departing=false;
    const afterCleanup=(go:()=>void)=>()=>{
      if(departing)return;
      departing=true;
      const buttons=root.querySelectorAll<HTMLButtonElement>(".lm-stats button, #victory-screen button");
      for(const button of buttons)button.disabled=true;
      // Give a pending autosave and the matching deletion time to commit
      // before navigation closes the database, even after an instant rematch.
      const timeout=new Promise<void>(resolve=>window.setTimeout(resolve,4500));
      void Promise.race([cleanup,timeout]).then(go);
    };
    api.winner=winner;
    input.cancelGesture();
    input.unbindDom();
    gameHud.unmount();
    ageNotice.clear();
    planning?.remove();
    guide?.unmount();
    pauseScreen?.unmount();
    optionsScreen?.unmount();
    pauseScreen=undefined;
    optionsScreen=undefined;
    worker.terminate();
    renderer.dispose();
    audio.setPaused(false);
    audio.endMatch(stats?.outcome==="draw"?"draw":winner===0);
    showVictory(root,winner,themeEraFromAge(hud?.age ?? 1,registry.ages),
      afterCleanup(()=>reloadGame(options.lobby,options.scenarioJson,false,options.training?.lesson)),stats,
      options.training || options.scenarioJson || firstWatch ? undefined :
        afterCleanup(()=>reloadGame({...options.lobby,seed:newMapSeed(options.seed)},undefined,false)),
      afterCleanup(()=>window.location.reload()),
      duel ? ()=>void watchDuel(root,registry,duel,audio,currentQuality()):undefined);
  };
  let prev: RenderSnapshot | undefined;
  let curr: RenderSnapshot | undefined;
  let snapshotAt = performance.now();
  let tickInterval:number=SIM_TICK_MS;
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
    if(message["type"]==="idleWorkPreview"){
      const preview=message["preview"] as IdleWorkPreview|undefined;
      if(preview?.requestId===idleWorkRequest&&Array.isArray(preview.jobs))idleWorkResponse=preview;
      return;
    }
    if(message["type"]==="placementRisk"){
      placementWarningOpen=true;
      feedback=[];
      syncClock(true);
      input.cancelGesture();
      const dialog=document.createElement("dialog");
      dialog.dataset.testid="placement-risk";
      dialog.className="lm-placement-risk";
      Object.assign(dialog.style,{maxWidth:"min(90vw,420px)",padding:"24px",color:"#f5e8ca",background:"#302317",border:"1px solid #c5a56c",borderRadius:"10px"});
      const title=document.createElement("h2");
      const text=document.createElement("p");
      const copy=placementRiskCopy(Number(message["workers"]??0),Number(message["producers"]??0),Number(message["unreachableFoundations"]??0));
      title.textContent=copy.title;text.textContent=copy.text;
      const cancel=document.createElement("button"),accept=document.createElement("button");
      cancel.textContent="Choose another site";accept.textContent="Build anyway";
      cancel.dataset.testid="placement-risk-cancel";accept.dataset.testid="placement-risk-accept";
      let decided=false;
      const decide=(yes:boolean)=>{if(decided)return;decided=true;dialog.remove();
        placementWarningOpen=false;worker.postMessage({type:"placementDecision",accept:yes});};
      cancel.onclick=()=>decide(false);accept.onclick=()=>decide(true);
      dialog.addEventListener("cancel",event=>{event.preventDefault();decide(false);});
      dialog.append(title,text,cancel,accept);root.append(dialog);dialog.showModal();cancel.focus();
      return;
    }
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
        exploration = new Exploration(mapWidth, mapHeight, tiles, elevation);
        for (const site of options.restore?.deposits ?? []) exploration.deposits.set(site.slot,site);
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
          ...(authored?.paving===undefined?{}:{authoredPaving:authored.paving,authoredAge:options.lobby.startAge}),
          ...(authored?.decorations===undefined?{}:{authoredDecorations:authored.decorations}),
        });
      }
      renderer.resize(
        Math.max(1, Math.floor(canvas.clientWidth * renderScale)),
        Math.max(1, Math.floor(canvas.clientHeight * renderScale)),
      );
      // Look south of the lodge so the start village and the dwelling tile
      // sit above the carved command dock instead of under it.
      renderer.cameraController.jumpToWorld(homeX + 2.74, homeY + 2.74);
      renderer.cameraController.setZoomTiles(openingSpan(canvas.clientWidth,canvas.clientHeight));
      const savedView = options.restore?.camera;
      if (savedView) {
        renderer.cameraController.jumpToWorld(savedView.x,savedView.z);
        renderer.cameraController.setZoomTiles(savedView.zoom);
        renderer.cameraController.setYawDeg(savedView.yaw);
      }
      return;
    }
    if (message["type"] === "error") {
      const error = new Error(String(message["message"] ?? "worker error"));
      rejectFirstSnapshot?.(error);
      console.error(error);
      return;
    }
    if(message["type"]==="stanceResult" || message["type"]==="tributeResult"){
      const status=document.querySelector<HTMLElement>("[data-testid='diplomacy-result']");
      if(status) status.textContent=message["type"]==="tributeResult"
        ? (message["ok"]?"Tribute sent":"Select a neutral or allied player and check your stock")
        : (message["ok"]?"Player "+(Number(message["playerId"])+1)+" · "+String(message["stance"]):"Teams are locked");
      return;
    }
    if(message["type"]==="resigned"){
      endMatch(1,message["stats"] as StatsScreenData,message["duel"] as DuelTape|undefined);
      return;
    }
    if (ended || message["type"] !== "snapshot") return;
    const buffer = message["snapshot"] as ArrayBuffer;
    const events = new Uint8Array(message["events"] as ArrayBuffer);
    if (message["fog"] instanceof ArrayBuffer) fog = new Uint8Array(message["fog"]);
    const changes=message["tileChanges"];
    if (mapView && Array.isArray(changes) && changes.length) {
      renderer.updateTiles(changes);
      for (let k=0;k<changes.length;k+=3) {
        mapView.tiles[changes[k]]=changes[k+1];
        mapView.occupied[changes[k]]=changes[k+2];
      }
    }
    prev = curr;
    if (typeof message["tickInterval"]==="number" && message["tickInterval"]>0) tickInterval=message["tickInterval"];
    const frame=decodeRenderSnapshot(buffer);
    if(Array.isArray(message["friendlySupportMasks"]))frame.friendlySupportMasks=message["friendlySupportMasks"] as number[];
    if(message["buildingActivity"] instanceof Int32Array)frame.buildingActivity=message["buildingActivity"];
    if(message["contacts"] instanceof Int32Array)frame.contacts=message["contacts"];
    if(message["statusPairs"] instanceof Int32Array)frame.statusPairs=message["statusPairs"];
    if(message["treatmentPairs"] instanceof Int32Array)frame.treatmentPairs=message["treatmentPairs"];
    if(message["machineLogistics"] instanceof Int32Array)frame.machineLogistics=message["machineLogistics"];
    if(message["conversionPairs"] instanceof Int32Array)frame.conversionPairs=message["conversionPairs"];
    frame.slingReleases=(message["slingReleases"] as SlingRelease[] | undefined)??[];
    curr = applyFogToSnapshot(frame, fog, mapWidth, 0, prev);
    hud = message["hud"] as HudPayload;
    gameHud.observeHomeOrderReport(hud.report,curr.tick,curr.confirmedDeaths);
    if(hud.era?.impacts)curr.impacts=hud.era.impacts;
    renderer.observeTick(curr,fog);
    exploration?.update(curr, prev, fog);
    snapshot = curr;
    powerHud.update({
      age: hud.age,
      powerGenerated: hud.era?.generated??0,
      powerUsed: hud.era?.used??0,
      siloWarningRemainingS: hud.era?.warning||null,
      ...(hud.era?.wonder ? {wonder:hud.era.wonder} : {}),
    });
    snapshotAt = performance.now();
    audio.playEventCodes(events);
    audio.observeSnapshot(curr, 0, hud);
    audio.startMatchAudio();
    api.buildingCount = curr.buildings.length;
    api.snapshotTick = curr.tick;
    const results=message["stats"] as StatsScreenData | undefined;
    if(api.bootReady && hud.winner<0 && !results) checkpointMatch();
    api.trainedCount = curr.entities.reduce((n,e)=>n+(e.owner===0?1:0),0);
    api.winner = hud.winner;
    setThemeEra(document.documentElement, themeEraFromAge(hud.age, registry.ages));
    if(hud.winner<0 && !results)ageNotice.observe(hud.age);
    if (hud.winner >= 0 || results) {
      endMatch(hud.winner,results,message["duel"] as DuelTape|undefined);
    }
    window.clearTimeout(snapshotTimeout);
    resolveFirstSnapshot?.();
  };

  // Only expose the local player's view. Browser tests exercise the real
  // projections and pointer controls without issuing commands via this API.
  // Projecting every friendly unit requires a canvas bounds read and a
  // matrix transform. Only pay for the inspection API when it is queried.
  Object.defineProperties(api,{
    friendlyScreens:{enumerable:true,get:()=>((presented??snapshot)?.entities ?? [])
      .filter((entity) => entity.owner === 0)
      .map((entity) => {
        const unitId = catalog.unitIdByTypeIndex[entity.typeIndex] ?? "";
        const spread = age1IdleSpread(unitId, entity.slot, entity.orderType ?? 0, entity.animBits ?? 0);
        const screen = pick.project(fxToTiles(entity.posX) + spread.dx, fxToTiles(entity.posY) + spread.dz);
        return { slot: entity.slot, x: screen.x, y: screen.y };
      })},
    placeScreen:{enumerable:true,get:()=>pick.project(placeTileX+.5,placeTileY+.5)},
    homeScreen:{enumerable:true,get:()=>pick.project(homeTileX+2,homeTileY+2)},
  });
  api.inspect=()=>{
    const world=worldView();
    const animals=renderer.animalPositions();
    return {
      camera:{...camera.getLookAt(),zoom:camera.getZoomTiles()},width:mapWidth,height:mapHeight,
      sites:world.resources.map(r=>{
        const a=animals.find(a=>a.slot===r.slot);
        return {...pick.project(a?.x??r.tileX+.5,a?.z??r.tileY+.5),slot:r.slot,kind:r.siteKind??0,workers:r.workers??0,remaining:r.remaining};
      }),
      buildings:world.buildings.map(b=>{
        const fp=registry.buildingsById.get(b.typeId)?.footprint.split("x");
        return {...pick.project(b.tileX+Number(fp?.[0]??1)/2,b.tileY+Number(fp?.[1]??1)/2),slot:b.slot,type:b.typeId,owner:b.owner};
      }),
      report:world.report,stocks:world.stocks,paused:clockPaused,stats:renderer.getPerfStats(),display:renderer.getDisplaySettings(),terrainTheme:renderer.getTerrainTheme(),paving:renderer.getCivicPavingStats(),decorations:renderer.getAuthoredDecorationCount(),
    };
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
    practice:!!guide,
    waitForDisplay:true,
    ...(options.restore ? {save:options.restore.binary,history:options.restore.history} : {}),
    ...(options.scenarioJson !== undefined ? { scenarioJson: options.scenarioJson } : {}),
  });

  const saveStatus = (text:string) => {
    const label=root.querySelector<HTMLElement>("[data-testid='save-status']");
    if (label) label.textContent=text;
  };
  worker.addEventListener("message", (event: MessageEvent<Record<string, unknown>>) => {
    if (ended || event.data["type"] !== "saved" || !(event.data["save"] instanceof ArrayBuffer)) return;
    const c=renderer.cameraController;
    const tick=Number(event.data["tick"]);
    const recovery=event.data["recovery"]===true;
    const save:LocalMatch={
      version:1, run, savedAt:Date.now(), groups:input.getState().controlGroups, tick, age:hud?.age??1, lobby:options.lobby,
      ...(guide?{training:guide.save()}:{}),
      ...(options.scenarioJson ? {scenarioJson:options.scenarioJson} : {}),
      ...(event.data["history"] ? {history:event.data["history"] as NonNullable<LocalMatch["history"]>} : {}),
      binary:event.data["save"], camera:{...c.getTarget(),yaw:c.getYawDeg(),zoom:c.getZoomTiles()},
      deposits:[...exploration?.deposits.values()??[]],
    };
    if(recovery) {
      savingCheckpoint=saveMatch(save,"recovery").then(()=>{
        // A requested checkpoint is not durable until the transaction commits.
        checkpointTick=Math.max(checkpointTick,tick);
        checkpointRetryAt=0;
      },()=>{
        // Do not hammer failing storage on every simulation snapshot.
        checkpointRetryAt=performance.now()+5000;
        // A backgrounded match may be paused and emit no more snapshots.
        // Retry one transaction while the page is still alive.
        if(checkpointWasBackground&&!backgroundRetryUsed){
          backgroundRetryUsed=true;
          window.setTimeout(()=>checkpointMatch(true,true),1000);
        }
      }).finally(()=>{checkpointPending=false;});
      return;
    }
    if(exitSave){
      exitSave=false;
      // Returning to the menu preserves the explicit manual save. A prior
      // automatic write may still be under way on a slow IndexedDB backend.
      void Promise.resolve(savingCheckpoint).then(()=>saveMatch(save,"recovery")).then(()=>{
        checkpointTick=tick;
        if(input.getState().pausedMenu && !ended) window.location.reload();
      },()=>{
        failedExitTick=tick;
        saveStatus("Autosave failed. Tap Quit again to leave without saving.");
        const quit=root.querySelector<HTMLButtonElement>("[data-testid='pause-quit']");
        if(quit) quit.textContent=quit.dataset.label="Quit without saving";
      }).finally(()=>{writing=false;});
      return;
    }
    void saveMatch(save).then(()=>saveStatus("Saved on this device · " + matchClock(tick)+(planning?.queue.length?" · Orders run on load":"")),
      ()=>saveStatus("Save failed. Check available browser storage.")).finally(()=>{writing=false;});
  });

  const diplomacy=compactLobby(options.lobby);
  const stances=options.restore?.history?.rules?.stances;
  diplomacy.slots.forEach((slot,index)=>{slot.stance=stances?.[index]??slot.stance;});
  mountMatchDiplomacy(root, registry, diplomacy, {
    post(message) {
      worker.postMessage(message);
    },
  });

  await firstSnapshot;
  if(options.restore?.groups) input.restoreGroups(options.restore.groups);
  if(options.atFord) {
    const timeMs=performance.now();
    input.hudAction({type:"groupDown",slot:1,timeMs});
    input.hudAction({type:"groupUp",slot:1,timeMs});
  }
  progress.value=3;
  step.textContent="Preparing the village…";
  await assets;
  if(curr) {
    renderer.applySnapshot(curr,true);
    renderer.render(0);
    presented=curr;
  }
  progress.value=4;
  await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  loading.remove();
  if(!options.restore && !ended && !firstWatch)audio.villageReady();
  // The worker is waiting at tick one until the map can accept orders.
  clockPaused=true;
  if(document.hidden && !input.getState().pausedMenu) input.hudAction({type:"pauseMenu"});
  let briefing=!!options.atFord || (firstWatch&&!options.restore);
  let raids=options.restore ? -1 : 0;
  if(briefing && !ended)(firstWatch?briefWatch:briefCommander)(root,plan=>{
    briefing=false;
    if(firstWatch)audio.villageReady();
    if(plan)planning?.toggle();
  });
  if(!ended) syncClock(briefing||input.getState().pausedMenu);
  snapshotAt=performance.now();

  let briefingPainted=false;
  let lastFrame = performance.now();
  let lastWidth = Math.max(1, Math.floor(width * renderScale));
  let lastHeight = Math.max(1, Math.floor(height * renderScale));
  const loop = (now: number): void => {
    if (ended) return;
    const liveState = input.getState();
    const planningNow=!!planning?.active;
    planning?.hide(liveState.pausedMenu);
    const stopClock=briefing||liveState.pausedMenu||planningNow||placementWarningOpen;
    if(stopClock)syncClock(true);
    else if(clockPaused)resumeOrders();
    const frameMs = clockPaused ? 0 : Math.min(125,now-lastFrame);
    input.advanceTime(now,planningNow&&!liveState.pausedMenu?Math.min(125,now-lastFrame):frameMs);
    tickAge1Spread(frameMs / 1000);
    lastFrame = now;
    const nextWidth = Math.max(1, Math.floor(canvas.clientWidth * renderScale));
    const nextHeight = Math.max(1, Math.floor(canvas.clientHeight * renderScale));
    // Keep an already painted paused scene still. The menu remains interactive,
    // and rotating the tablet still recomputes the viewport behind it.
    if (clockPaused && ((liveState.pausedMenu && pauseScreen) || (briefing && briefingPainted)) && nextWidth===lastWidth && nextHeight===lastHeight) {
      feedback.length=0;
      input.drainCameraIntents();
      requestAnimationFrame(loop);
      return;
    }
    if (nextWidth !== lastWidth || nextHeight !== lastHeight) {
      const automatic=renderer.cameraController.getZoomTiles()===openingSpan(lastWidth,lastHeight);
      lastWidth = nextWidth;
      lastHeight = nextHeight;
      renderer.resize(nextWidth, nextHeight);
      if(automatic)renderer.cameraController.setZoomTiles(openingSpan(nextWidth,nextHeight));
      gameHud.setLayout(gameHud.detectLayout(canvas.clientWidth,canvas.clientHeight));
    }

    const alpha = Math.max(0, Math.min(1, (now - snapshotAt) / tickInterval));
    const observed=liveState.observed;
    const preview=input.previewSelection();
    renderer.setSelection({
      units:preview ?? (observed?.kind==="unit"?[observed.slot]:liveState.selectedUnits),
      buildings:preview ? [] : observed?.kind==="building"?[observed.slot]:liveState.selectedBuildings,
    });
    if (curr !== undefined) {
      snapshot = interpolateSnapshots(prev, curr, alpha);
      renderer.applySnapshot(snapshot,true);
    }
    const commands=feedback;
    if(commands.length)feedback=[];
    if (!clockPaused && commands.length > 0) {
      const last = commands[commands.length - 1];
      api.lastCommandType = last?.type ?? api.lastCommandType;
      for (const command of commands) {
        if (command.type === "move" || command.type === "patrol") {
          renderer.pushOrderMarker({ x: command.x / SCALE, z: command.y / SCALE, kind: "move" });
        } else if (command.type === "attackMove" || command.type === "ability") {
          renderer.pushOrderMarker({ x: command.x / SCALE, z: command.y / SCALE, kind: "attack" });
        }
      }
      const unitTypeBySlot = new Map<number, string>();
      for (const entity of snapshot?.entities ?? []) {
        unitTypeBySlot.set(entity.slot, catalog.unitIdByTypeIndex[entity.typeIndex] ?? "civilian");
      }
      audio.observeCommands(commands, unitTypeBySlot);
    }
    renderer.render(frameMs);
    presented=snapshot;
    briefingPainted=briefing;
    fieldCues.draw(frameMs/1000,worldView(),liveState,commands,renderer.animalPositions(),planning?.queue);
    // InputController has applied each gesture immediately, including pinch pans.
    // These records are for observers only.
    input.drainCameraIntents();

    const state = liveState;
    if (state.pausedMenu && pauseScreen === undefined) {
      pauseScreen = new PauseMenuScreen({
        details:firstWatch?"First Watch  ·  "+matchClock(worldView().tick):options.training?"Training  ·  "+matchClock(worldView().tick):
          options.scenarioJson?"Scenario  ·  "+matchClock(worldView().tick):
          (registry.maps.types.find(t=>t.id===options.mapType)?.name??options.mapType)+
            "  ·  Seed "+options.seed+"  ·  "+matchClock(worldView().tick),
        onManual(){
          const screen=root.querySelector<HTMLElement>("[data-testid='screen-pause']");
          if(screen) openManual(screen,registry,worldView());
        },...(worldView().age===1 ? {onPhoto(){
          openPhoto(root,renderer,renderScale,worldView().tick);
        }}:{}),
        onResume() {
          input.hudAction({ type: "pauseMenu" });
          pauseScreen?.unmount();
          pauseScreen = undefined;
        },
        onOptions() {
          if (optionsScreen !== undefined) return;
          void loadUiData(import.meta.env.BASE_URL).then((data) => {
            if (ended || !pauseScreen || optionsScreen) return;
            optionsScreen = new OptionsScreen(data, {
              onBack() {
                optionsScreen?.unmount();
                optionsScreen = undefined;
              },
              onChange(values) {
                const previous=playerSettings();
                const current=storePlayerSettings(values);
                if(previous.dynamicShadows!==current.dynamicShadows||previous.treeShadows!==current.treeShadows||
                    previous.cinematicColorGrade!==current.cinematicColorGrade) applyGraphicsDisplaySettings(renderer,current);
                if(previous.lasso!==current.lasso) positionHud();
                else hudHost.classList.toggle("lm-left-handed",current.leftHanded);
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
          if (writing) return;
          writing = true;
          saveStatus("Saving…");
          requestSave();
        },
        onLoad() {
          if (writing) { saveStatus("Saving…"); return; }
          void lastMatch().then(saved=>{
            if (!saved) { saveStatus("No saved skirmish on this device"); return; }
            reloadGame(saved.lobby,saved.scenarioJson,true);
          }).catch(()=>saveStatus("Could not open this save"));
        },
        onRestart() {
          if(writing){saveStatus("Finishing your save…");return;}
          reloadGame(options.lobby,options.scenarioJson,false,options.training?.lesson);
        },
        onSurrender() {
          if(writing){saveStatus("Finishing your save…");return;}
          worker.postMessage({type:"surrender"});
        },
        ...(options.scenarioJson===undefined?{}:{onReturnEditor(){
          if(writing){saveStatus("Finishing your save…");return;}
          try{queueScenarioEditorReturn(window.sessionStorage,options.scenarioJson!);window.location.reload();}catch{saveStatus("Could not restore the editor draft. Your saved designs are still in the Scenario Editor.");}
        }}),
        onQuit() {
          if(writing){saveStatus("Finishing your save…");return;}
          if(failedExitTick===hud?.tick){window.location.reload();return;}
          writing=exitSave=true;
          saveStatus("Saving your position…");
          requestSave();
        },
      });
      pauseScreen.mount(root);
    } else if (!state.pausedMenu && pauseScreen !== undefined) {
      optionsScreen?.unmount();
      optionsScreen = undefined;
      pauseScreen.unmount();
      pauseScreen = undefined;
    }
    api.selectedIds = [...state.selectedUnits];
    const selection = state.selectedUnits;
    audio.observeSlotSelection(selection,()=>{
      const many=selection.length>6 ? new Map(snapshot?.entities.map(u=>[u.slot,u.typeIndex])) : undefined;
      return selection.map(slot=>{
        const index=many?many.get(slot):snapshot?.entities.find(u=>u.slot===slot)?.typeIndex;
        return catalog.unitIdByTypeIndex[index??-1]??"civilian";
      });
    });
    const selectedHome=state.selectedBuildings[0];
    audio.observeHearth(selectedHome!==undefined && !!snapshot?.buildings.some(b=>b.slot===selectedHome &&
      b.owner===0 && catalog.buildingIdByTypeIndex[b.typeIndex]==="home_base"));
    const look = camera.getLookAt();
    if(firstWatch){
      const sent=worldView().report?.prologue?.launched;
      if(sent!==undefined){
        if(raids>=0 && sent>raids)audio.play("alertPing");
        raids=sent;
      }
    }
    guide?.sync(worldView(),state,{...look,zoom:camera.getZoomTiles()},commands);
    audio.updateAmbience(look.x, look.y, camera.getZoomTiles(), snapshot,renderer.cameraController.getYawDeg());
    audio.startMatchAudio();
    api.attackMoveArmed = state.attackMoveArmed;
    api.placementBuildingId = state.placement?.buildingId ?? null;
    api.audioUnlocked = audio.isUnlocked;
    api.audioLoaded = audio.isLoaded;
    api.lastAudioCue = audio.lastCue;
    const selectionLabelText="Selected "+state.selectedUnits.length;
    if(selectionLabel.textContent!==selectionLabelText)selectionLabel.textContent=selectionLabelText;
    const sample = !clockPaused && meter.frame(now);
    if (sample) {
      const stats = renderer.getPerfStats();
      api.drawCalls = stats.drawCalls;
      api.fps = sample.fps;
      overlay.textContent = performanceLabel(sample,stats);
    }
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
    const back=document.createElement("button");
    back.textContent="Back to menu";
    back.className="lm-btn";
    back.addEventListener("click",()=>location.reload());
    root.append(message,back);
  }
  throw error;
});
