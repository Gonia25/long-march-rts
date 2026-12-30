/**
 * Economy session: Wave 0 SimWorld plus the extra deterministic tables this
 * slice needs (carry loads, populate counts, queues, researched techs).
 * Shared SoA layouts stay untouched so parallel Wave 1 agents can merge.
 */

import type { DataRegistry } from "../data/registry";
import type { ResourceCost } from "../data/schema";
import {
  RESOURCE_CHANNEL_COUNT,
  SIM_WORLD_CAPACITY,
  createSimWorld,
  getPlayerStock,
  setPlayerStock,
  spawnBuilding,
  spawnEntity,
  spawnResourceSite,
  type SimWorld,
} from "../worldState";
import { fxFromInt, type Fixed } from "../math/fixed";
import {
  buildingTypeIndex,
  costAmount,
  parseFootprint,
  resourceIndexOf,
  startingCivilianCount,
  unitTypeIndex,
} from "./dataAccess";
import { generateRiverValleyMap, type GeneratedRiverValleyMap } from "./riverValley";
import { markOccupiedRect, type TileMap } from "./tileMap";

export const enum OrderKind {
  None = 0,
  Move = 1,
  /** Economy orders start after Wave 1B combat/pathing order ids (0–5). */
  Gather = 10,
  Build = 11,
  Dropoff = 12,
  Populate = 13,
  SeekLast = 14,
}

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
}

export interface QueueItem {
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
  generateMap?: boolean;
  applyStandardStart?: boolean;
}

function zeroI32(capacity: number, fill = 0): Int32Array {
  const arr = new Int32Array(capacity);
  if (fill !== 0) arr.fill(fill);
  return arr;
}

export function createEconomySession(options: CreateEconomySessionOptions): EconomySession {
  const world = createSimWorld({
    seed: options.seed,
    playerCount: options.playerCount,
    registry: options.registry,
  });
  const generated =
    options.generateMap === false
      ? undefined
      : generateRiverValleyMap(options.seed, options.registry, {
          playerCount: options.playerCount,
          ...(options.sizeId !== undefined ? { sizeId: options.sizeId } : {}),
        });
  const map =
    generated?.map ??
    ({
      width: 1,
      height: 1,
      tiles: new Uint8Array(1),
      elevation: new Uint8Array(1),
      occupied: new Uint8Array(1),
    } satisfies TileMap);

  const session: EconomySession = {
    world,
    registry: options.registry,
    map,
    generated,
    winner: -1,
    carryAmount: zeroI32(SIM_WORLD_CAPACITY),
    carryResource: zeroI32(SIM_WORLD_CAPACITY, -1),
    gatherProgressFx: zeroI32(SIM_WORLD_CAPACITY),
    lastSiteX: zeroI32(SIM_WORLD_CAPACITY),
    lastSiteY: zeroI32(SIM_WORLD_CAPACITY),
    lastResource: zeroI32(SIM_WORLD_CAPACITY, -1),
    assignedSite: zeroI32(SIM_WORLD_CAPACITY, -1),
    dropoffSlot: zeroI32(SIM_WORLD_CAPACITY, -1),
    buildTarget: zeroI32(SIM_WORLD_CAPACITY, -1),
    populated: new Uint8Array(SIM_WORLD_CAPACITY),
    buildingComplete: new Uint8Array(SIM_WORLD_CAPACITY),
    farmSilo: zeroI32(SIM_WORLD_CAPACITY, -1),
    siteKind: new Uint8Array(SIM_WORLD_CAPACITY),
    siteOwnerFarm: zeroI32(SIM_WORLD_CAPACITY, -1),
    queues: Array.from({ length: SIM_WORLD_CAPACITY }, () => []),
    researched: Array.from({ length: world.players.capacity }, () => new Set<string>()),
    multiBuild: undefined,
    ageUpBuilding: zeroI32(world.players.capacity, -1),
  };

  if (generated !== undefined) {
    applyGeneratedMap(session, generated);
  }
  if (options.applyStandardStart === true && generated !== undefined) {
    applyStandardStart(session, generated);
  }
  return session;
}

export function applyGeneratedMap(session: EconomySession, generated: GeneratedRiverValleyMap): void {
  session.generated = generated;
  session.map = generated.map;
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

export function addStock(session: EconomySession, playerId: number, resourceIndex: number, amount: number): void {
  const next = getPlayerStock(session.world, playerId, resourceIndex) + amount;
  setPlayerStock(session.world, playerId, resourceIndex, next);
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
    session.world.players.popCap[p] = home.pop_provide;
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
    }
    for (let i = 0; i < civCount; i++) {
      const unit = spawnEntity(session.world, {
        owner: p,
        typeIndex: civIndex,
        kind: 0,
        x: fxFromInt(start.tileX + footprint.w + (i % 3)),
        y: fxFromInt(start.tileY + Math.floor(i / 3)),
        facing: 0,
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
