/**
 * Economy session: Wave 0 SimWorld plus the extra deterministic tables this
 * slice needs (carry loads, populate counts, queues, researched techs).
 * Shared SoA layouts stay untouched so parallel Wave 1 agents can merge.
 */

import type { DataRegistry } from "../data/registry";
import type { PrologueState } from "./hearthPrologue";
import type { ResourceCost } from "../data/schema";
import {
  RESOURCE_CHANNEL_COUNT,
  attachWorldMap,
  createSimWorld,
  getPlayerStock,
  setPlayerStock,
  spawnBuilding,
  spawnEntity,
  spawnResourceSite,
  worldTileMap,
  type SimWorld,
} from "../worldState";
import { QUEUE_SLOT_CAP, QueueKindCode, queueOffset } from "./matchState";
import { FX_HALF, fxAtan2, fxFromInt, type Fixed } from "../math/fixed";
import {
  buildingTypeIndex,
  catalogIndices,
  costAmount,
  parseFootprint,
  resourceIndexOf,
  startingCivilianCount,
  unitTypeIndex,
} from "./dataAccess";
import { generateMap } from "./maps/index";
import { refreshHutBlockers } from "./hutBlockers";
import { openingWorkers } from "./maps/approaches";
import type { GeneratedRiverValleyMap } from "./riverValley";
import { markOccupiedRect, type TileMap } from "./tileMap";

export { OrderKind } from "./economyOrders";

export const enum SiteKind {
  Generic = 0,
  RiverbankWater = 1,
  Aquifer = 2,
  Stone = 3,
  Gold = 4,
  Copper = 5,
  Forage = 6,
  Wood = 7,
  Farm = 8,
  Well = 9,
  Sheep = 10,
  Deer = 11,
  Spring = 12,
  FlushedDeer = 13,
}

export interface QueueItem {
  /** Up to five training modifiers at payment time, absent for base prices. */
  trainingFlags?:number;
  kind: "unit" | "tech" | "age";
  id: string;
  remainingFx: Fixed;
}

export interface MultiBuildState {
  playerId: number;
  buildingId: string;
  spots: Array<{ tileX: number; tileY: number }>;
}

export interface EconomySession {
  prologue?: PrologueState;
  /** Optional presentation hook. Only actual deliveries count as income. */
  onDeposit?: (playerId: number, resourceIndex: number, amount: number, building?: number) => void;
  world: SimWorld;
  registry: DataRegistry;
  map: TileMap;
  generated: GeneratedRiverValleyMap | undefined;
  winner: number;
  carryAmount: Int32Array;
  carryResource: Int32Array;
  gatherProgressFx: Int32Array;
  lastSiteX: Int32Array;
  lastSiteY: Int32Array;
  lastResource: Int32Array;
  assignedSite: Int32Array;
  dropoffSlot: Int32Array;
  buildTarget: Int32Array;
  populated: Uint8Array;
  buildingComplete: Uint8Array;
  farmSilo: Int32Array;
  siteKind: Uint8Array;
  siteOwnerFarm: Int32Array;
  queues: QueueItem[][];
  researched: Array<Set<string>>;
  multiBuild: MultiBuildState | undefined;
  ageUpBuilding: Int32Array;
}

export interface CreateEconomySessionOptions {
  seed: number;
  playerCount: number;
  registry: DataRegistry;
  sizeId?: string;
  typeId?: string;
  mapLayoutVersion?: import("./maps/types").MapLayoutVersion;
  populationCap?: number;
  generateMap?: boolean;
  applyStandardStart?: boolean;
  generated?: GeneratedRiverValleyMap;
}

export function wrapEconomySession(
  world: SimWorld,
  registry: DataRegistry,
  generated?: GeneratedRiverValleyMap,
): EconomySession {
  const match = world.match;
  return {
    world,
    registry,
    map: worldTileMap(world),
    generated,
    get winner() {
      return world.match.winner;
    },
    set winner(value: number) {
      world.match.winner = value;
    },
    carryAmount: match.carryAmount,
    carryResource: match.carryResource,
    gatherProgressFx: match.gatherProgressFx,
    lastSiteX: match.lastSiteX,
    lastSiteY: match.lastSiteY,
    lastResource: match.lastResource,
    assignedSite: match.assignedSite,
    dropoffSlot: match.dropoffSlot,
    buildTarget: match.buildTarget,
    populated: match.populated,
    buildingComplete: match.buildingComplete,
    farmSilo: match.farmSilo,
    siteKind: match.siteKind,
    siteOwnerFarm: match.siteOwnerFarm,
    queues: Array.from({ length: world.buildings.capacity }, () => []),
    researched: Array.from({ length: world.players.capacity }, () => new Set<string>()),
    multiBuild: undefined,
    ageUpBuilding: match.ageUpBuilding,
  };
}

export function createEconomySession(options: CreateEconomySessionOptions): EconomySession {
  const world = createSimWorld({
    seed: options.seed,
    playerCount: options.playerCount,
    registry: options.registry,
    ...(options.populationCap !== undefined ? { populationCap: options.populationCap } : {}),
  });
  const generated =
    options.generated ??
    (options.generateMap === false
      ? undefined
      : generateMap(options.seed, options.registry, {
          playerCount: options.playerCount,
          ...(options.sizeId !== undefined ? { sizeId: options.sizeId } : {}),
          typeId: options.typeId ?? "river_valley",
          ...(options.mapLayoutVersion !== undefined ? {mapLayoutVersion:options.mapLayoutVersion} : {}),
        }));
  const session = wrapEconomySession(world, options.registry, generated);
  if (generated !== undefined) {
    applyGeneratedMap(session, generated);
  }
  if (options.applyStandardStart === true && generated !== undefined) {
    applyStandardStart(session, generated);
  }
  return session;
}

export function syncSessionQueuesToMatch(session: EconomySession): void {
  const match = session.world.match;
  const indices = catalogIndices(session.registry);
  // count includes vacated slots. Unallocated slots are zero-initialized
  // and never queued. Avoid walking all 4096 slots twenty times a second.
  const slots = session.world.buildings.count;
  match.queueKind.fill(0, 0, slots * QUEUE_SLOT_CAP);
  match.queueIndex.fill(0, 0, slots * QUEUE_SLOT_CAP);
  match.queueRemainingFx.fill(0, 0, slots * QUEUE_SLOT_CAP);
  for (let slot = 0; slot < slots; slot++) {
    const queue = session.queues[slot];
    if (queue === undefined) continue;
    const count = Math.min(queue.length, QUEUE_SLOT_CAP);
    session.world.buildings.queueCount[slot] = count;
    for (let i = 0; i < count; i++) {
      const item = queue[i];
      if (item === undefined) continue;
      const offset = queueOffset(slot, i);
      match.queueKind[offset] =
        item.kind === "unit" ? QueueKindCode.Unit : item.kind === "tech" ? QueueKindCode.Tech : QueueKindCode.Age;
      match.queueRemainingFx[offset] = item.remainingFx;
      if (item.kind === "unit") {
        // Unit indexes occupy the low eleven bits (168 current entries).
        // Earlier recordings and all undiscounted items have a zero prefix.
        const index = indices.soldiers.get(item.id) ?? 0;
        if(index>=2048)throw new Error("Unit catalogue exceeds the saved queue format");
        match.queueIndex[offset] = index | ((item.trainingFlags??0)<<11);
      } else if (item.kind === "tech") {
        match.queueIndex[offset] = indices.technologies.get(item.id) ?? 0;
      } else {
        match.queueIndex[offset] = Number(item.id) & 0xffff;
      }
    }
  }
  match.researchedBits.fill(0);
  for (let p = 0; p < session.researched.length; p++) {
    const set = session.researched[p];
    if (set === undefined) continue;
    for (const techId of set) {
      const techIndex = indices.technologies.get(techId) ?? -1;
      if (techIndex < 0 || techIndex >= 64) continue;
      const bitIndex = p * 64 + techIndex;
      const byte = bitIndex >> 3;
      match.researchedBits[byte] = (match.researchedBits[byte] ?? 0) | (1 << (bitIndex & 7));
    }
  }
}

export function applyGeneratedMap(session: EconomySession, generated: GeneratedRiverValleyMap): void {
  session.generated = generated;
  attachWorldMap(session.world, generated.map, generated.woodRemaining);
  session.map = worldTileMap(session.world);
  session.world.match.mapTypeId = generated.typeId;
  session.world.match.mapSizeId = generated.sizeId;
  for (const site of generated.sites) {
    if (site.kind === "aquifer") continue;
    const slot = spawnResourceSite(session.world, {
      resourceIndex: site.resourceIndex,
      tileX: site.tileX,
      tileY: site.tileY,
      remaining: site.remaining,
    });
    if (slot < 0) continue;
    session.siteKind[slot] = siteKindFromGenerated(site.kind);
  }
}

function siteKindFromGenerated(kind: GeneratedRiverValleyMap["sites"][number]["kind"]): number {
  switch (kind) {
    case "riverbank_water":
      return SiteKind.RiverbankWater;
    case "aquifer":
      return SiteKind.Aquifer;
    case "stone":
      return SiteKind.Stone;
    case "gold":
      return SiteKind.Gold;
    case "copper":
      return SiteKind.Copper;
    case "forage":
      return SiteKind.Forage;
    case "wood":
      return SiteKind.Wood;
    case "sheep":
      return SiteKind.Sheep;
    case "deer":
      return SiteKind.Deer;
    case "spring":
      return SiteKind.Spring;
    default:
      return SiteKind.Generic;
  }
}

export function canAfford(session: EconomySession, playerId: number, cost: ResourceCost): boolean {
  for (let r = 0; r < RESOURCE_CHANNEL_COUNT; r++) {
    const id = session.registry.resources.types[r]?.id;
    if (id === undefined) continue;
    if (getPlayerStock(session.world, playerId, r) < costAmount(cost, id)) return false;
  }
  return true;
}

export function deductCost(session: EconomySession, playerId: number, cost: ResourceCost): void {
  for (let r = 0; r < RESOURCE_CHANNEL_COUNT; r++) {
    const id = session.registry.resources.types[r]?.id;
    if (id === undefined) continue;
    const next = getPlayerStock(session.world, playerId, r) - costAmount(cost, id);
    setPlayerStock(session.world, playerId, r, next);
  }
}

export function addStock(
  session: EconomySession, playerId: number, resourceIndex: number, amount: number, building?: number,
): void {
  if (session.world.players.defeated[playerId]) return;
  const next = getPlayerStock(session.world, playerId, resourceIndex) + amount;
  setPlayerStock(session.world, playerId, resourceIndex, next);
  session.onDeposit?.(playerId, resourceIndex, amount, building);
}

export function applyStandardStart(session: EconomySession, generated: GeneratedRiverValleyMap): void {
  const mode = session.registry.modes.game_modes.find((m) => m.id === "standard");
  if (mode === undefined) throw new Error("standard mode missing");
  const home = session.registry.buildingsById.get("home_base");
  const civilian = session.registry.unitsById.get("civilian");
  if (home === undefined || civilian === undefined) throw new Error("start content missing");
  const civCount = startingCivilianCount(session.registry);
  const homeIndex = buildingTypeIndex(session.registry, "home_base");
  const civIndex = unitTypeIndex(session.registry, "civilian");
  const footprint = parseFootprint(home.footprint);

  for (let p = 0; p < session.world.players.count; p++) {
    for (let r = 0; r < RESOURCE_CHANNEL_COUNT; r++) {
      const id = session.registry.resources.types[r]?.id;
      if (id === undefined) continue;
      setPlayerStock(session.world, p, r, costAmount(mode.starting_resources, id));
    }
    session.world.players.age[p] = session.registry.ages[0]?.id ?? 1;
    const lobbyCap =
      session.world.match.lobbyPopCap > 0
        ? session.world.match.lobbyPopCap
        : (session.registry.modes.population_per_player_default ?? home.pop_provide);
    session.world.match.lobbyPopCap = lobbyCap;
    session.world.players.popCap[p] = Math.min(home.pop_provide, lobbyCap);
    const start = generated.starts[p];
    if (start === undefined) continue;
    const slot = spawnBuilding(session.world, {
      owner: p,
      typeIndex: homeIndex,
      tileX: start.tileX,
      tileY: start.tileY,
      hp: home.hp,
    });
    if (slot >= 0) {
      session.buildingComplete[slot] = 1;
      session.world.buildings.buildProgress[slot] = fxFromInt(1);
      markOccupiedRect(session.map, start.tileX, start.tileY, footprint.w, footprint.h, 1);
      refreshHutBlockers(session.world, session.registry);
    }
    const center = { x: start.tileX + (footprint.w >> 1), y: start.tileY + (footprint.h >> 1) };
    const workers = openingWorkers(session.map, center, civCount, generated.typeId === "tournament" && p % 2 === 1);
    for (const [i, worker] of workers.entries()) {
      const unit = spawnEntity(session.world, {
        owner: p,
        typeIndex: civIndex,
        kind: 0,
        x: fxFromInt(worker.x) + FX_HALF,
        y: fxFromInt(worker.y) + FX_HALF,
        facing: fxAtan2(fxFromInt(1 + i % 4), fxFromInt(1 + (i * 3 + 2) % 5)),
        hp: civilian.hp,
      });
      if (unit >= 0) {
        session.world.players.pop[p] = (session.world.players.pop[p] ?? 0) + civilian.pop;
      }
    }
  }
}

export function findBuildingAt(session: EconomySession, tileX: number, tileY: number): number {
  const b = session.world.buildings;
  for (let i = 0; i < b.count; i++) {
    if (b.alive[i] !== 1) continue;
    const def = session.registry.buildings[b.typeIndex[i] ?? 0];
    if (def === undefined) continue;
    const fp = parseFootprint(def.footprint);
    const x = b.tileX[i] ?? 0;
    const y = b.tileY[i] ?? 0;
    if (tileX >= x && tileY >= y && tileX < x + fp.w && tileY < y + fp.h) return i;
  }
  return -1;
}

export function isCivilian(session: EconomySession, entitySlot: number): boolean {
  const typeIndex = session.world.entities.typeIndex[entitySlot] ?? 0;
  return session.registry.units[typeIndex]?.id === "civilian";
}

export function playerHasTech(session: EconomySession, playerId: number, techId: string): boolean {
  return session.researched[playerId]?.has(techId) === true;
}

export function resourceIndex(session: EconomySession, id: string): number {
  return resourceIndexOf(session.registry, id);
}
