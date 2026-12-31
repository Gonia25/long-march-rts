/**
 * 20 Hz deterministic simulation worker.
 * Posts Transferable LMR1 snapshot buffers for 60 FPS main-thread interpolation.
 * Simulation state stays Fixed 16.16 — floats appear only at the transfer boundary.
 * Gameplay numbers are loaded from DataRegistry.
 *
 * Wires Wave 1B combat/pathing, Wave 1C economy/map, and Wave 1E AI.
 */

import type { SlingRelease } from "../render/types";
import { ledgerFor, playerReport, restoreProduction, startLedger, type MatchHistory, type PlayerReport } from "./world/playerLedger";
import { countSiteWorkers, ObservedTiles, packEntityAnimWord } from "./world/siteDisplay";
import { DataRegistry, DATA_FILE_NAMES, type DataFileName } from "./data/index";
import type { PlayerCommand } from "./types";
import { fxFromInt } from "./math/fixed";
import { unitTypeIndex } from "./world/dataAccess";
import {
  computeSimStateHash64,
  enqueueCommand,
  getPlayerStock,
  spawnEntity,
  type SimWorld,
} from "./worldState";
import {
  attachCombatPathing,
  type CombatPathingSession,
} from "./pathing/session";
import { bindAIRuntime, createEmptyRuntime } from "./ai/runtime";
import type { AIDifficulty, AIRuntime } from "./ai/types";
import { addHearthFords, openHillApproaches } from "./world/maps/hearthFords";
import { prepareHearthObjective } from "./serialization/matchRules";
import { updateHearthObjective } from "./world/hearthObjectives";
import { prologueStatus } from "./world/hearthPrologue";
import { copyPrologue, validPrologue } from "./systems/firstWatch";
import { applyStandardStart, createEconomySession, type EconomySession } from "./world/session";
import {
  applyLobbyMatchSetup,
  applyTribute,
  bindScenarioTriggers,
  collectMatchStatistics,
  generatedFromScenario,
  getLobbyMatch,
  importScenarioJson,
  loadWorldBinary,
  lobbyConfigFromSetup,
  lobbyTickIntervalMs,
  playerCountFromLobby,
  sampleTimelinePoint,
  setPlayerStance,
  saveWorldBinary,
  statsScreenPayload,
  type SkirmishLobbyConfig,
} from "./serialization/index";
import { compactLobby } from "./serialization/lobbySettings";
import { parseFootprint } from "./world/dataAccess";
import { Terrain, terrainAt } from "./world/tileMap";
import { DuelCapture, duelFingerprint } from "./serialization/duelTape";
import { stepMatch } from "./step";
import { attachFutureEra } from "./systems/futureTech";
import { fogPlane } from "./world/matchState";

/** Engine tick rate from BUILD_PLAN: 20 Hz fixed-step simulation. */
export const SIM_TICK_HZ = 20;

/** Milliseconds per simulation tick (`1000 / SIM_TICK_HZ`). */
export const SIM_TICK_MS = 50;

/** LMR1 snapshot magic shared with `src/render/snapshot.ts`. */
export const SNAPSHOT_MAGIC = 0x4c4d5231;
export const SNAPSHOT_VERSION = 1;

const HEADER_BYTES = 24;
const ENTITY_BYTES = 32;
const BUILDING_BYTES = 32;
const RESOURCE_BYTES = 20;
const RESOURCE_KEYS = ["food", "water", "wood", "stone", "gold", "copper"] as const;

/**
 * GDD / BUILD_PLAN excerpts required by `loadCombatPathingRules`.
 * Copied verbatim from the committed docs so the worker can attach 1B
 * without fetching markdown at runtime.
 */
const COMBAT_PATHING_DOCS = {
  gameDesignDocument:
    "Advancing an Age requires 2 buildings of the current Age and grants **+10% damage per Age lead** (cap +40%) and **-8% damage taken** (cap -32%).\n" +
    "- **High-Ground**: Uphill ranged fire takes **-20% damage**; uphill units gain **+1.0 range** & unobstructed downhill vision.",
  buildPlan:
    "The entire RTS simulation runs in a dedicated **Web Worker** (`simWorker.ts`) at a fixed **20 Hz** (`50 ms` per tick).\n" +
    "Tiers 4–5 auto-use a `3.0t` suppressed sidearm fallback (60% dmg, no backstab bonus) only when melee path is blocked.",
} as const;

export const AudioEventCode = {
  ClubThud: 1,
  SlingSnap: 2,
  RamCrunch: 3,
  AgeUpChime: 4,
  AlertPing: 5,
} as const;

export interface HudPayload {
  tick: number;
  age: number;
  pop: number;
  popCap: number;
  stocks: Record<string, number>;
  incomePerMin: Record<string, number>;
  playerCount: number;
  winner: number;
  idleCivilians: number;
  report?: PlayerReport;
}

export interface SnapshotPacket {
  tick: number;
  hashLo: number;
  hashHi: number;
  snapshot: ArrayBuffer;
  events: Uint8Array;
  hud: HudPayload;
}

export interface DawnRuntime {
  world: SimWorld;
  registry: DataRegistry;
  economy: EconomySession;
  session: CombatPathingSession;
  ai: AIRuntime;
  mapWidth: number;
  mapHeight: number;
  unitIds: string[];
  buildingIds: string[];
  homeTileX: number;
  homeTileY: number;
  placeTileX: number;
  placeTileY: number;
  pendingEvents: number[];
  slingReleases:SlingRelease[];
  lastHp: Int32Array;
  lastAge: Int32Array;
  blockedBuildings: Uint8Array;
  difficulty: string;
  timeline: number[];
  populationHistory: number[][];
}

export interface HeadlessMatchResult {
  hash: bigint;
  ticks: number;
  seed: number;
}

/** Preview orders never mutate the match or the replay. A save is a
 * detached copy whose queue is applied exactly once by the load path. */
export function saveWithPlan(world:SimWorld,orders?:readonly PlayerCommand[]):ArrayBuffer{
  if(!orders?.length)return saveWorldBinary(world);
  const queue=world.commandQueue;
  const commands=[...queue.commands,...orders].slice(0,queue.capacity);
  return saveWorldBinary({...world,commandQueue:{capacity:queue.capacity,count:commands.length,commands}});
}

interface WorkerInbound {
  type: string;
  seed?: number;
  playerCount?: number;
  baseUrl?: string;
  commands?: PlayerCommand[];
  mapType?: string;
  mapSize?: string;
  popCap?: number;
  difficulty?: string;
  count?: number;
  unitId?: string;
  lobby?: Partial<SkirmishLobbyConfig>;
  tribute?: { fromPlayer: number; toPlayer: number; resourceIndex: number; amount: number };
  stance?: { playerId: number; stance: string };
  scenarioJson?: string;
  save?: ArrayBuffer;
  history?: MatchHistory;
  recovery?: boolean;
  practice?: boolean;
  waitForDisplay?: boolean;
}

export interface MatchSetupOptions {
  seed: number;
  playerCount?: number;
  mapType?: string;
  mapSize?: string;
  popCap?: number;
  difficulty?: string;
  lobby?: Partial<SkirmishLobbyConfig>;
  scenarioJson?: string;
}

function twoPlayerSizeId(registry: DataRegistry): string {
  const sizes = registry.maps.sizes;
  let chosen = sizes[0];
  if (chosen === undefined) throw new Error("maps.sizes is empty");
  for (const size of sizes) {
    if (size.max_players >= 2 && size.width_tiles < chosen.width_tiles) {
      chosen = size;
    }
  }
  return chosen.id;
}

function contentIdForUnit(registry: DataRegistry, typeIndex: number): string {
  const unit = registry.units[typeIndex];
  if (unit !== undefined) return unit.id;
  const merc = registry.mercenaries[typeIndex - registry.units.length];
  return merc?.id ?? "";
}

function contentIdForBuilding(registry: DataRegistry, typeIndex: number): string {
  return registry.buildings[typeIndex]?.id ?? "";
}

function choosePlaceTile(runtime: DawnRuntime): void {
  const home = runtime.registry.buildingsById.get("home_base");
  const dwelling = runtime.registry.buildingsById.get("dwelling");
  const homeFp = parseFootprint(home?.footprint ?? "4x4");
  const dwellFp = parseFootprint(dwelling?.footprint ?? "2x2");
  const originX = runtime.homeTileX + homeFp.w + 1;
  const originY = runtime.homeTileY + homeFp.h + 1;
  for (let radius = 0; radius < 12; radius++) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const tileX = originX + dx;
        const tileY = originY + dy;
        let ok = true;
        for (let y = tileY; y < tileY + dwellFp.h && ok; y++) {
          for (let x = tileX; x < tileX + dwellFp.w && ok; x++) {
            if (terrainAt(runtime.economy.map, x, y) === Terrain.Water) ok = false;
            const idx = y * runtime.mapWidth + x;
            if ((runtime.economy.map.occupied[idx] ?? 0) !== 0) ok = false;
          }
        }
        if (ok) {
          runtime.placeTileX = tileX;
          runtime.placeTileY = tileY;
          return;
        }
      }
    }
  }
}

function blockWaterTiles(runtime: DawnRuntime): void {
  for (let y = 0; y < runtime.mapHeight; y++) {
    for (let x = 0; x < runtime.mapWidth; x++) {
      if (terrainAt(runtime.economy.map, x, y) === Terrain.Water) {
        runtime.session.grid.blockRect(x, y, 1, 1);
      }
    }
  }
}

function syncCombatContent(runtime: DawnRuntime): void {
  const { world, registry, session } = runtime;
  for (let i = 0; i < world.entities.count; i++) {
    if (world.entities.alive[i] !== 1) continue;
    const id = contentIdForUnit(registry, world.entities.typeIndex[i] ?? 0);
    if (session.entityContentId[i] === id) continue;
    session.entityContentId[i] = id;
    const stats = session.statsForSlot(i);
    if (stats?.ramCharge === true) session.firstHitReady[i] = 1;
  }
  for (let i = 0; i < world.buildings.count; i++) {
    if (world.buildings.alive[i] !== 1) {
      runtime.blockedBuildings[i] = 0;
      session.buildingContentId[i] = "";
      continue;
    }
    const id = contentIdForBuilding(registry, world.buildings.typeIndex[i] ?? 0);
    session.buildingContentId[i] = id;
    if ((runtime.blockedBuildings[i] ?? 0) === 1) continue;
    const def = registry.buildingsById.get(id);
    const footprint = parseFootprint(def?.footprint ?? "1x1");
    const tileX = world.buildings.tileX[i] ?? 0;
    const tileY = world.buildings.tileY[i] ?? 0;
    if (id === "wall_gate") {
      session.grid.addGate(i, world.buildings.owner[i] ?? 0, tileX, tileY, def?.footprint ?? "3x1");
    } else {
      session.grid.blockRect(tileX, tileY, footprint.w, footprint.h);
    }
    runtime.blockedBuildings[i] = 1;
  }
}

function syncAiAdapters(runtime: DawnRuntime): void {
  const { economy, ai, world } = runtime;
  for (let i = 0; i < world.buildings.count; i++) {
    ai.completedBuildings[i] = economy.buildingComplete[i] ?? 0;
    ai.populatedCivilians[i] = economy.populated[i] ?? 0;
  }
  for (let p = 0; p < world.players.count; p++) {
    const researched = economy.researched[p];
    const dest = ai.researchedTechs[p];
    if (researched === undefined || dest === undefined) continue;
    dest.clear();
    for (const techId of researched) dest.add(techId);
    ai.ageUpInProgress[p] = (economy.ageUpBuilding[p] ?? -1) >= 0 ? 1 : 0;
  }
  for (let p = 0; p < world.players.count; p++) {
    const src = runtime.session.fog[p];
    const dst = ai.fogByPlayer[p];
    if (src === undefined || dst === undefined) continue;
    dst.cells.set(src);
  }
}

export function createDawnRuntime(
  registry: DataRegistry,
  seed: number,
  playerCount = 2,
  setup: Partial<MatchSetupOptions> = {},
): DawnRuntime {
  const lobby = setup.lobby !== undefined ? compactLobby(lobbyConfigFromSetup(registry, setup.lobby)) : undefined;
  const popCap = setup.popCap ?? lobby?.populationCap ?? registry.modes.population_per_player_default;
  const resolvedPlayers = lobby !== undefined ? playerCountFromLobby(lobby) : (setup.playerCount ?? playerCount);
  const scenario =
    setup.scenarioJson !== undefined ? generatedFromScenario(importScenarioJson(setup.scenarioJson), registry) : undefined;
  const economy = createEconomySession({
    seed,
    playerCount: resolvedPlayers,
    registry,
    sizeId: setup.mapSize ?? scenario?.sizeId ?? lobby?.mapSizeId ?? twoPlayerSizeId(registry),
    typeId: setup.mapType ?? scenario?.typeId ?? lobby?.mapTypeId ?? "river_valley",
    generateMap: scenario === undefined,
    applyStandardStart: false,
    ...(scenario !== undefined ? { generated: scenario } : {}),
  });
  economy.world.match.lobbyPopCap = popCap;
  economy.world.match.mapTypeId = economy.generated?.typeId ?? setup.mapType ?? lobby?.mapTypeId ?? "river_valley";
  let hill: { x: number; y: number } | undefined;
  if (economy.generated !== undefined) {
    applyStandardStart(economy, economy.generated);
    if (lobby !== undefined) applyLobbyMatchSetup(economy, lobby);
    if (lobby?.endAge === 1 && !scenario) {
      addHearthFords(economy.map, economy.generated);
      if (lobby.gameModeId === "king_of_the_hill") {
        hill = openHillApproaches(economy.map, economy.generated, registry.resources.dropoff_bonus_radius_tiles);
      }
    }
    if (setup.scenarioJson !== undefined) {
      if (lobby === undefined) applyLobbyMatchSetup(economy, lobbyConfigFromSetup(registry, { seed }));
      bindScenarioTriggers(economy.world, importScenarioJson(setup.scenarioJson).triggers);
    }
  }
  const world = economy.world;
  const mapWidth = economy.map.width;
  const mapHeight = economy.map.height;
  const session = attachCombatPathing(world, registry, {
    width: mapWidth,
    height: mapHeight,
    docs: COMBAT_PATHING_DOCS,
  });
  attachFutureEra(world, registry, COMBAT_PATHING_DOCS, economy);
  const ai = createEmptyRuntime(registry, resolvedPlayers, mapWidth, mapHeight);
  bindAIRuntime(world, ai);
  const start = economy.generated?.starts[0];
  const runtime: DawnRuntime = {
    world,
    registry,
    economy,
    session,
    ai,
    mapWidth,
    mapHeight,
    unitIds: registry.units.map((unit) => unit.id),
    buildingIds: registry.buildings.map((building) => building.id),
    homeTileX: start?.tileX ?? 8,
    homeTileY: start?.tileY ?? 8,
    placeTileX: (start?.tileX ?? 8) + 6,
    placeTileY: (start?.tileY ?? 8) + 6,
    pendingEvents: [],
    slingReleases:[],
    lastHp: new Int32Array(world.entities.capacity),
    lastAge: new Int32Array(world.players.capacity),
    blockedBuildings: new Uint8Array(world.buildings.capacity),
    difficulty: setup.difficulty ?? "normal",
    timeline: [],
    populationHistory:Array.from({length:world.players.count},()=>[]),
  };
  // Combat runs before the simulation increments its clock. Publish the
  // completed tick of release and arrival alongside the corresponding packet.
  session.onSlingRelease=(from,target,building,due)=>{
    runtime.slingReleases.push({from,target,building,tick:world.tick+1,due:due+1});
  };
  startLedger(economy);
  session.onLoss=(owner,building)=>ledgerFor(economy).losses(owner,building);
  blockWaterTiles(runtime);
  choosePlaceTile(runtime);
  syncCombatContent(runtime);
  syncAiAdapters(runtime);
  if (!scenario) prepareHearthObjective(economy, hill);
  for (let i = 0; i < world.entities.count; i++) {
    runtime.lastHp[i] = world.entities.hp[i] ?? 0;
  }
  for (let p = 0; p < world.players.count; p++) {
    runtime.lastAge[p] = world.players.age[p] ?? 1;
  }
  return runtime;
}

function audioForDamageClass(damageClass: string): number {
  if (damageClass === "ranged_arrow") return AudioEventCode.SlingSnap;
  if (damageClass === "siege") return AudioEventCode.RamCrunch;
  return AudioEventCode.ClubThud;
}

function collectCombatAudio(runtime: DawnRuntime): void {
  const { world, registry } = runtime;
  let damaged = false;
  for (let i = 0; i < world.entities.count; i++) {
    const hp = world.entities.alive[i] === 1 ? (world.entities.hp[i] ?? 0) : 0;
    const prev = runtime.lastHp[i] ?? 0;
    if (hp < prev) {
      damaged = true;
      const unit = registry.units[world.entities.typeIndex[i] ?? 0];
      runtime.pendingEvents.push(audioForDamageClass(unit?.damage_class ?? "melee_blunt"));
    }
    runtime.lastHp[i] = hp;
  }
  if (damaged) runtime.pendingEvents.push(AudioEventCode.AlertPing);
  for (let p = 0; p < world.players.count; p++) {
    const age = world.players.age[p] ?? 1;
    if (p === 0 && age > (runtime.lastAge[p] ?? 1)) {
      runtime.pendingEvents.push(AudioEventCode.AgeUpChime);
    }
    runtime.lastAge[p] = age;
  }
}

function spawnDebugArmy(runtime: DawnRuntime, count: number, unitId: string): void {
  const unit = runtime.registry.unitsById.get(unitId) ?? runtime.registry.unitsById.get("clubman");
  if (unit === undefined) return;
  const typeIndex = unitTypeIndex(runtime.registry, unit.id);
  const homeX = runtime.homeTileX;
  const homeY = runtime.homeTileY;
  const n = Math.max(1, Math.min(count, 80));
  for (let i = 0; i < n; i++) {
    const col = i % 10;
    const row = Math.floor(i / 10);
    spawnEntity(runtime.world, {
      owner: 0,
      typeIndex,
      kind: 0,
      x: fxFromInt(homeX + 6 + col),
      y: fxFromInt(homeY + 6 + row),
      facing: 0,
      hp: unit.hp,
    });
    spawnEntity(runtime.world, {
      owner: 1,
      typeIndex,
      kind: 0,
      x: fxFromInt(homeX + 18 + col),
      y: fxFromInt(homeY + 6 + row),
      facing: 0,
      hp: unit.hp,
    });
  }
  runtime.world.players.pop[0] = (runtime.world.players.pop[0] ?? 0) + n * unit.pop;
  runtime.world.players.pop[1] = (runtime.world.players.pop[1] ?? 0) + n * unit.pop;
}

export function stepDawnRuntime(
  runtime: DawnRuntime,
  aiMode: "none" | "opponent" | "all",
  difficulty: AIDifficulty | string = "normal",
  beforeOrders?:(world:SimWorld)=>void,
): void {
  runtime.pendingEvents = [];
  runtime.slingReleases=[];
  syncCombatContent(runtime);
  syncAiAdapters(runtime);
  stepMatch(runtime.economy, { aiMode, difficulty, ...(beforeOrders?{beforeOrders}:{}) });
  if (runtime.world.tick % SIM_TICK_HZ === 0) {
    runtime.timeline.push(sampleTimelinePoint(runtime.world));
    runtime.populationHistory.forEach((row,p)=>row.push(runtime.world.players.pop[p]??0));
    ledgerFor(runtime.economy).sample(runtime.world.players.pop);
  }
  syncCombatContent(runtime);
  syncAiAdapters(runtime);
  collectCombatAudio(runtime);
}

function hudPayload(runtime: DawnRuntime): HudPayload {
  const { world } = runtime;
  const stocks: Record<string, number> = {};
  const incomePerMin: Record<string, number> = {};
  for (let r = 0; r < RESOURCE_KEYS.length; r++) {
    const key = RESOURCE_KEYS[r];
    if (key === undefined) continue;
    stocks[key] = getPlayerStock(world, 0, r);
    incomePerMin[key] = ledgerFor(runtime.economy).income(world.tick, r);
  }
  return {
    tick: world.tick,
    age: world.players.age[0] ?? 1,
    pop: world.players.pop[0] ?? 0,
    popCap: world.players.popCap[0] ?? 0,
    stocks,
    incomePerMin,
    playerCount: world.players.count,
    winner: world.match.winner,
    idleCivilians: countIdleCivilians(runtime),
    report: playerReport(runtime.economy),
  };
}

function countIdleCivilians(runtime: DawnRuntime): number {
  let count = 0;
  const civilianIndex = runtime.registry.units.findIndex((u) => u.id === "civilian");
  for (let i = 0; i < runtime.world.entities.count; i++) {
    if (runtime.world.entities.alive[i] !== 1) continue;
    if ((runtime.world.entities.owner[i] ?? 0) !== 0) continue;
    if ((runtime.world.entities.typeIndex[i] ?? 0) !== civilianIndex) continue;
    if (((runtime.world.entities.stateFlags[i] ?? 0) & 8) !== 0) count += 1;
  }
  return count;
}

export function encodeLmr1Snapshot(world: SimWorld): ArrayBuffer {
  const entities: number[] = [];
  const buildings: number[] = [];
  const resources: number[] = [];
  for (let i = 0; i < world.entities.count; i++) {
    if (world.entities.alive[i] === 1) entities.push(i);
  }
  for (let i = 0; i < world.buildings.count; i++) {
    if (world.buildings.alive[i] === 1) buildings.push(i);
  }
  for (let i = 0; i < world.resourceSites.count; i++) {
    if (world.resourceSites.alive[i] === 1) resources.push(i);
  }
  const playerCount = world.players.count;
  const bytes =
    HEADER_BYTES +
    entities.length * ENTITY_BYTES +
    buildings.length * BUILDING_BYTES +
    resources.length * RESOURCE_BYTES +
    playerCount;
  const buffer = new ArrayBuffer(bytes);
  const view = new DataView(buffer);
  let o = 0;
  view.setUint32(o, SNAPSHOT_MAGIC, true);
  o += 4;
  view.setUint32(o, SNAPSHOT_VERSION, true);
  o += 4;
  view.setUint32(o, world.tick, true);
  o += 4;
  view.setUint32(o, entities.length, true);
  o += 4;
  view.setUint32(o, buildings.length, true);
  o += 4;
  view.setUint32(o, resources.length, true);
  o += 4;

  for (const i of entities) {
    view.setUint16(o, i, true);
    o += 2;
    view.setUint8(o, world.entities.owner[i] ?? 0);
    o += 1;
    // LMR1 entity byte +3 was padding. Keep the 32-byte stride and trailer intact.
    view.setUint8(o, Math.min(255, Math.max(0, world.entities.cooldown[i] ?? 0)));
    o += 1;
    view.setUint16(o, world.entities.typeIndex[i] ?? 0, true);
    o += 2;
    view.setUint16(o, (world.entities.stateFlags[i] ?? 0) & 0xffff, true);
    o += 2;
    view.setInt32(o, world.entities.posX[i] ?? 0, true);
    o += 4;
    view.setInt32(o, world.entities.posY[i] ?? 0, true);
    o += 4;
    view.setInt32(o, world.entities.facing[i] ?? 0, true);
    o += 4;
    view.setInt32(o, world.entities.hp[i] ?? 0, true);
    o += 4;
    view.setInt32(o, world.entities.hpMax[i] ?? 0, true);
    o += 4;
    view.setInt32(o, packEntityAnimWord(world, i), true);
    o += 4;
  }
  for (const i of buildings) {
    view.setUint16(o, i, true);
    o += 2;
    view.setUint8(o, world.buildings.owner[i] ?? 0);
    o += 1;
    view.setUint8(o, 0);
    o += 1;
    view.setUint16(o, world.buildings.typeIndex[i] ?? 0, true);
    o += 2;
    view.setUint16(o, (world.buildings.stateFlags[i] ?? 0) & 0xffff, true);
    o += 2;
    view.setInt32(o, world.buildings.tileX[i] ?? 0, true);
    o += 4;
    view.setInt32(o, world.buildings.tileY[i] ?? 0, true);
    o += 4;
    view.setInt32(o, world.buildings.hp[i] ?? 0, true);
    o += 4;
    view.setInt32(o, world.buildings.hpMax[i] ?? 0, true);
    o += 4;
    view.setInt32(o, world.buildings.buildProgress[i] ?? 0, true);
    o += 4;
    view.setInt32(o, 0, true);
    o += 4;
  }
  const gatherers = countSiteWorkers(world);
  for (const i of resources) {
    view.setUint16(o, i, true);
    o += 2;
    view.setUint8(o, world.resourceSites.resourceIndex[i] ?? 0);
    o += 1;
    view.setUint8(o, world.match.siteKind[i] ?? 0);
    o += 1;
    view.setInt32(o, world.resourceSites.tileX[i] ?? 0, true);
    o += 4;
    view.setInt32(o, world.resourceSites.tileY[i] ?? 0, true);
    o += 4;
    view.setInt32(o, world.resourceSites.remaining[i] ?? 0, true);
    o += 4;
    view.setInt32(o, gatherers[i] ?? 0, true);
    o += 4;
  }
  for (let p = 0; p < playerCount; p++) {
    view.setUint8(o, world.players.civIndex[p] ?? 0);
    o += 1;
  }
  return buffer;
}

const hashes = new WeakMap<DawnRuntime, {tick:number;hash:bigint}>();

export function serializeSnapshot(runtime: DawnRuntime): SnapshotPacket {
  let cached = hashes.get(runtime);
  const tick = runtime.world.tick;
  if (!cached || (tick !== cached.tick && tick % SIM_TICK_HZ === 0)) {
    cached = {tick, hash: computeSimStateHash64(runtime.world)};
    hashes.set(runtime,cached);
  }
  const {hash} = cached;
  const hashLo = Number(hash & 0xffffffffn);
  const hashHi = Number((hash >> 32n) & 0xffffffffn);
  return {
    tick: runtime.world.tick,
    hashLo,
    hashHi,
    snapshot: encodeLmr1Snapshot(runtime.world),
    events: Uint8Array.from(runtime.pendingEvents),
    hud: hudPayload(runtime),
  };
}

export function encodeFogPlane(runtime: DawnRuntime, playerId = 0): ArrayBuffer {
  const plane = fogPlane(runtime.world.match, playerId);
  const copy = new Uint8Array(plane.length);
  copy.set(plane);
  return copy.buffer;
}

export function runHeadlessDawnMatch(
  registry: DataRegistry,
  seed: number,
  durationSeconds: number,
  setup: Partial<MatchSetupOptions> = {},
): HeadlessMatchResult {
  const runtime = createDawnRuntime(registry, seed, setup.playerCount ?? 2, setup);
  const ticks = durationSeconds * SIM_TICK_HZ;
  for (let i = 0; i < ticks; i++) {
    stepDawnRuntime(runtime, "all", setup.difficulty ?? "normal");
  }
  return { hash: computeSimStateHash64(runtime.world), ticks, seed };
}

async function loadRegistryFromNetwork(baseUrl: string): Promise<DataRegistry> {
  return DataRegistry.load(async (fileName: DataFileName) => {
    const url = `${baseUrl}data/${fileName}`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Worker failed to load ${url}: ${response.status}`);
    }
    return response.json() as Promise<unknown>;
  });
}

export function saveHistory(runtime: DawnRuntime, observed?: ObservedTiles): MatchHistory {
  const lobby=getLobbyMatch(runtime.world);
  return {
    ...(runtime.economy.prologue ? { prologue: copyPrologue(runtime.economy.prologue) } : {}),
    ...(lobby ? {rules:{
      holdTicks:Array.from(lobby.holdTicks),
      stances:lobby.config.slots.map(slot=>slot.stance),
      firedTriggers:[...lobby.firedTriggers],
    }}:{}),
    timeline: runtime.timeline.slice(),
    ...(runtime.populationHistory.length?{populationHistory:runtime.populationHistory.map(row=>row.slice())}:{}),
    totals:ledgerFor(runtime.economy).players.map(row=>({...row,delivered:row.delivered.slice()})),
    deliveries: ledgerFor(runtime.economy).recent(runtime.world.tick),
    ...observed?.snapshot(),
  };
}

/** A malformed history must not fail midway through restoring the live simulation.
 * Older saves can omit totals, rules, or the whole history. */
function readableHistory(history: MatchHistory): boolean {
  const numbers = (values: unknown) => Array.isArray(values) && values.every(Number.isFinite);
  const strings = (values: unknown) => Array.isArray(values) && values.every(s => typeof s === "string");
  const { timeline, deliveries, totals, rules } = history;
  return numbers(timeline) && Array.isArray(deliveries) && deliveries.every(entry => entry &&
    Number.isInteger(entry.tick) && Number.isInteger(entry.index) && Number.isFinite(entry.amount)) &&
    (totals === undefined || (Array.isArray(totals) && totals.every(row => row && numbers(row.delivered)))) &&
    (rules === undefined || (!!rules && numbers(rules.holdTicks) && strings(rules.stances) && strings(rules.firedTriggers)));
}

/** Load into a freshly initialized session using the saved map and lobby settings.
 * Rebuild derived indices before any input, sound or AI observes the restored tick. */
export function restoreDawnGame(runtime: DawnRuntime, save: ArrayBuffer, history?: MatchHistory): void {
  const {world,session}=runtime;
  const header = new DataView(save);
  if (save.byteLength < 48 || header.getInt32(32, true)!==runtime.mapWidth ||
    header.getInt32(36, true)!==runtime.mapHeight || header.getInt32(28,true)!==world.players.count) {
    throw new Error("Save and map dimensions differ.");
  }
  if (history && !readableHistory(history)) throw new Error("Invalid match history");
  const watch = history?.prologue;
  if (!!runtime.economy.prologue !== !!watch ||
      (watch && !validPrologue(watch, header.getInt32(4, true), header.getInt32(16, true)))) {
    throw new Error("Invalid First Watch history");
  }
  loadWorldBinary(save,world);
  if (watch) runtime.economy.prologue = copyPrologue(watch);
  restoreProduction(runtime.economy);
  const rules = getLobbyMatch(world);
  const opening = runtime.economy.generated?.map;
  if (rules?.objective?.mode === "king_of_the_hill" && opening) {
    // Older single-age saves could leave their hill under open water.
    for (let i = 0; i < world.match.tiles.length; i++) {
      if (opening.tiles[i] === Terrain.Ford && world.match.tiles[i] === Terrain.Water) world.match.tiles[i] = Terrain.Ford;
    }
  }
  session.grid.manualBlocked.fill(0);
  session.grid.gates.length=0;
  session.grid.gateOwner.fill(-1);
  session.grid.syncFromTileMap(runtime.economy.map);
  runtime.blockedBuildings.fill(0);
  session.entityContentId.fill("");
  session.buildingContentId.fill("");
  // Do not re-arm an already discharged ram on restore.
  for(let i=0;i<world.entities.count;i++) {
    if (world.entities.alive[i]) session.entityContentId[i]=contentIdForUnit(runtime.registry,world.entities.typeIndex[i]??0);
  }
  runtime.lastHp.set(world.entities.hp);
  runtime.lastAge.set(world.players.age);
  runtime.timeline.length=0;
  // Old saves only have the combined series. Keep that intact rather than
  // drawing individual lines with the first half of the game missing.
  const historyByPlayer=history?.populationHistory;
  runtime.populationHistory=Array.isArray(historyByPlayer) && historyByPlayer.length===world.players.count &&
    historyByPlayer.every(row=>Array.isArray(row)&&row.length===history?.timeline.length && row.every(Number.isFinite))
    ? historyByPlayer.map(row=>row.slice()) : [];
  runtime.pendingEvents.length=0;
  runtime.slingReleases.length=0;
  hashes.delete(runtime);
  const log=startLedger(runtime.economy);
  if (history) {
    for (const point of history.timeline) runtime.timeline.push(point);
    const lobby=getLobbyMatch(world);
    if(lobby && history.rules){
      const rules=history.rules;
      lobby.holdTicks.set(rules.holdTicks.slice(0,lobby.holdTicks.length));
      lobby.firedTriggers=new Set(rules.firedTriggers);
      lobby.config.slots.forEach((slot,index)=>{slot.stance=rules.stances[index]??slot.stance;});
    }
    history.totals?.slice(0,world.players.count).forEach((row,index)=>{
      log.players[index]={...row,delivered:row.delivered.slice()};
    });
    for(const entry of history.deliveries) {
      if (entry.tick<=world.tick && entry.tick>world.tick-60*SIM_TICK_HZ) {
        log.record(entry.tick,entry.index,entry.amount,entry.building);
      }
    }
  }
  syncCombatContent(runtime);
  syncAiAdapters(runtime);
  if (rules?.objective) updateHearthObjective(runtime.economy, rules.objective, rules.holdTicks, false);
  choosePlaceTile(runtime);
}

/** Offline play ends for the local player as soon as their own side falls.
 * A multi-opponent simulation may have no global victor for many more ticks. */
export function localMatchEnded(world:SimWorld):boolean {
  return world.match.winner>=0 || world.players.defeated[0]===1;
}

export function finalReport(game: DawnRuntime, resigned = false) {
  const log=ledgerFor(game.economy);
  log.sample(game.world.players.pop);
  const stats = statsScreenPayload(collectMatchStatistics(game.world,game.registry,
    [...game.timeline,sampleTimelinePoint(game.world)],log.players,resigned),0);
  const report={
    ...stats,
    elapsedSeconds:game.world.tick/SIM_TICK_HZ,
    civilizationIds:stats.players.map((_,p)=>game.registry.civilizations[game.world.players.civIndex[p]??0]?.id??""),
    ...(game.populationHistory.length?{populationHistory:game.populationHistory.map((row,p)=>[...row,game.world.players.pop[p]??0])}:{}),
  };
  const mode = getLobbyMatch(game.world)?.config.gameModeId;
  const prologue = prologueStatus(game.economy, log.players[0]?.delivered[1] ?? 0);
  if (prologue) {
    if (resigned) return { ...report, prologue, title: "Resigned", conclusion: "Resigned" };
    return { ...report, prologue, conclusion: prologue.hearthHp <= 0 ? "Your Hearth fell" :
      prologue.remaining ? "The Hearth held for six minutes" : "Both raids repelled" };
  }
  if (resigned) return {...report, conclusion:"You surrendered"};
  const survivors=game.world.players.defeated.subarray(0,game.world.players.count);
  if(game.world.match.winner<0 && survivors.every(flag=>flag===1)) {
    return {...report,outcome:"draw" as const,title:"Draw",conclusion:mode==="sovereign_hero"?"All sovereigns fell":"No forces remain"};
  }
  if (mode === "sovereign_hero") return {
    ...report, conclusion:report.outcome==="victory" ? "The enemy sovereign fell" : "Your sovereign fell",
  };
  return report;
}

function runningAsSimWorker(): boolean {
  const nodeVersion = (globalThis as { process?: { versions?: { node?: string } } }).process?.versions?.node;
  return typeof window === "undefined" && nodeVersion === undefined;
}

function startWorkerLoop(): void {
  let runtime: DawnRuntime | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let observed: ObservedTiles | undefined;
  let paused = false;
  let finished = false;
  let practice = false;
  let tape:DuelCapture | undefined;
  const finishDuel=(game:DawnRuntime,surrender=false)=>tape?.serialize(game.world.tick,duelFingerprint(game.world),surrender);
  let tickInterval: number = SIM_TICK_MS;
  const scope = globalThis as unknown as {
    onmessage: ((event: MessageEvent<WorkerInbound>) => void) | null;
    postMessage: (message: unknown, transfer?: Transferable[]) => void;
  };

  const postSnapshot = (): void => {
    if (runtime === undefined || paused || finished) return;
    try {
      stepDawnRuntime(runtime, practice?"none":"opponent", runtime.difficulty,tape?.capture);
      if(tape && !tape.firstClash && runtime.pendingEvents.includes(AudioEventCode.AlertPing))tape.firstClash=runtime.world.tick;
      const packet = serializeSnapshot(runtime);
      finished = localMatchEnded(runtime.world);
      const events = packet.events.buffer.slice(
        packet.events.byteOffset,
        packet.events.byteOffset + packet.events.byteLength,
      );
      const fog = encodeFogPlane(runtime, 0);
      scope.postMessage(
        {
          type: "snapshot",
          tick: packet.tick,
          tickInterval,
          hashLo: packet.hashLo,
          hashHi: packet.hashHi,
          snapshot: packet.snapshot,
          events,
          fog,
          hud: packet.hud,
          slingReleases: runtime.slingReleases,
          tileChanges: packet.tick%4===0 ? observed?.changes(runtime.world.match,new Uint8Array(fog)) : undefined,
          stats: finished ? finalReport(runtime) : undefined,
          duel: finished ? finishDuel(runtime) : undefined,
        },
        [packet.snapshot, events, fog],
      );
    } catch (error: unknown) {
      scope.postMessage({
        type: "error",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  };

  scope.onmessage = (event: MessageEvent<WorkerInbound>) => {
    const message = event.data;
    if (message.type === "pause" || message.type === "resume") {
      if(paused&&!finished&&runtime&&message.type==="resume"&&message.commands){
        for(const command of message.commands)enqueueCommand(runtime.world,command);
      }
      paused = message.type === "pause";
      scope.postMessage({type: "clock", paused, tick: runtime?.world.tick});
      return;
    }
    if (message.type === "init") {
      const baseUrl = message.baseUrl ?? "/";
      const seed = message.seed ?? 1;
      void loadRegistryFromNetwork(baseUrl)
        .then((registry) => {
          runtime = createDawnRuntime(registry, seed, message.playerCount ?? 2, {
            seed,
            playerCount: message.playerCount ?? 2,
            ...(message.mapType !== undefined ? { mapType: message.mapType } : {}),
            ...(message.mapSize !== undefined ? { mapSize: message.mapSize } : {}),
            ...(message.popCap !== undefined ? { popCap: message.popCap } : {}),
            ...(message.difficulty !== undefined ? { difficulty: message.difficulty } : {}),
            ...(message.lobby !== undefined ? { lobby: message.lobby } : {}),
            ...(message.scenarioJson !== undefined ? { scenarioJson: message.scenarioJson } : {}),
          });
          // On resume keep the terrain as the local player last saw it. The next
          // visibility update will refresh nearby tiles without disclosing enemy work.
          const h=message.history;
          const n=runtime.mapWidth*runtime.mapHeight;
          observed=new ObservedTiles(h?.tiles?.length===n && h.occupied?.length===n
            ? {tiles:h.tiles,occupied:h.occupied} : runtime.world.match);
          if (message.save instanceof ArrayBuffer) {
            restoreDawnGame(runtime, message.save, h);
          }
          practice=message.practice===true;
          tape=practice||message.scenarioJson ? undefined :
            DuelCapture.begin(getLobbyMatch(runtime.world)?.config,runtime.world.tick,h?.recording);
          finished = false;
          const {tiles,occupied}=observed.snapshot();
          const elevation = runtime.world.match.elevation;
          scope.postMessage({
            type: "ready",
            mapWidth: runtime.mapWidth,
            mapHeight: runtime.mapHeight,
            homeTileX: runtime.homeTileX,
            homeTileY: runtime.homeTileY,
            placeTileX: runtime.placeTileX,
            placeTileY: runtime.placeTileY,
            unitIds: runtime.unitIds,
            buildingIds: runtime.buildingIds,
            tickHz: SIM_TICK_HZ,
            tiles: tiles.buffer.slice(tiles.byteOffset, tiles.byteOffset + tiles.byteLength),
            occupied: occupied.buffer.slice(occupied.byteOffset, occupied.byteOffset + occupied.byteLength),
            elevation: elevation.buffer.slice(elevation.byteOffset, elevation.byteOffset + elevation.byteLength),
            aquiferNodes: runtime.economy.generated?.aquiferNodes ?? [],
          });
          if (timer !== undefined) clearInterval(timer);
          const tickMs =
            runtime !== undefined && message.lobby !== undefined
              ? lobbyTickIntervalMs(lobbyConfigFromSetup(registry, message.lobby), SIM_TICK_MS)
              : SIM_TICK_MS;
          tickInterval=tickMs;
          // A slow first WebGL frame must not cost the human a head start.
          if(message.waitForDisplay) {
            postSnapshot();
            paused=true;
          }
          timer = setInterval(postSnapshot, tickMs);
        })
        .catch((error: unknown) => {
          scope.postMessage({
            type: "error",
            message: error instanceof Error ? error.message : String(error),
          });
        });
      return;
    }
    if (message.type==="surrender" && runtime && !finished) {
      finished=true;
      scope.postMessage({type:"resigned",stats:finalReport(runtime,true),duel:finishDuel(runtime,true)});
      return;
    }
    if ((paused || finished) && message.type !== "save" && message.type !== "load") return;
    if (message.type === "commands" && runtime !== undefined && message.commands !== undefined) {
      for (const command of message.commands) enqueueCommand(runtime.world, command);
    }
    if (message.type === "debugSpawn" && runtime !== undefined) {
      tape=undefined;
      spawnDebugArmy(runtime, message.count ?? 40, message.unitId ?? "clubman");
    }
    if (message.type === "tribute" && runtime !== undefined && message.tribute !== undefined) {
      const ok=applyTribute(
        runtime.world,
        message.tribute.fromPlayer,
        message.tribute.toPlayer,
        message.tribute.resourceIndex,
        message.tribute.amount,
      );
      scope.postMessage({type:"tributeResult",ok});
    }
    if (message.type === "stance" && runtime !== undefined && message.stance !== undefined) {
      const {playerId,stance}=message.stance;
      const ok=setPlayerStance(runtime.world, playerId, stance);
      scope.postMessage({type:"stanceResult",playerId,stance,ok});
    }
    if (message.type === "save" && runtime !== undefined) {
      const buffer = saveWithPlan(runtime.world,message.commands);
      const history=saveHistory(runtime,observed);
      const recording=tape?.serialize(runtime.world.tick);
      if(recording)history.recording=recording;
      scope.postMessage({ type: "saved", recovery:message.recovery===true, save: buffer, tick: runtime.world.tick, history }, [buffer]);
    }
    if (message.type === "load" && runtime !== undefined && message.save instanceof ArrayBuffer) {
      tape=undefined;
      restoreDawnGame(runtime, message.save, message.history);
      finished = false;
    }
  };
}

if (runningAsSimWorker()) {
  startWorkerLoop();
}

export { DATA_FILE_NAMES };
