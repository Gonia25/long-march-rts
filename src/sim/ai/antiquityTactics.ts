/**
 * Era II Antiquity tactics that extend EconomyDirector and CounterCompDirector.
 * Every radius, cap, cost, age gate, and unit/building id is read from `/data/*.json`.
 * Assassin-kill observation uses only the AI player's Fog of War and detector auras.
 */

import { quietLateEconomy, reserveForAge, essentialWaterProducer, needsAccessibleAirGroup } from "./lateStrategy";
import { visibleBuildSite, nearestBuilder } from "./buildSites";
import { OrderKind } from "../world/session";
import { getLobbyMatch } from "../serialization/matchRules";
import type { BuildingDef, MercenaryDef, ResourceCost, TechnologyDef, UnitDef } from "../data/schema";
import { fxDistSq, fxDistSqLessOrEqual, fxFromInt, fxFromJsonNumber, type Fixed } from "../math/fixed";
import { embarked } from "../world/navalOrders";
import type { SimWorld } from "../worldState";
import {
  buildingByTypeIndex,
  canAfford,
  latestLineUnit,
  mercenaryByTypeIndex,
} from "./content";
import { cmdTick, pushCommand, tileCenter } from "./commands";
import { collectDetectorAuras, isEnemyUnitVisibleToAI, isTileVisibleToPlayer } from "./fog";
import { parseFootprint } from "./parseData";
import { perceiveWorld } from "./perception";
import { getAIRuntime } from "./runtime";
import type { DirectorContext } from "./types";

/**
 * Wave 2C fair anti-Assassin rule: detectors stay queued only after this many
 * Assassin kills have been observed in the AI player's own vision.
 */
export const ASSASSIN_KILLS_BEFORE_DETECTORS = 2;

const MORALE_AURA_TILES_RE = /(\d+(?:\.\d+)?)-tile Morale aura/i;
const MORALE_CAP_RE = /max\s+(\d+)/i;
const HOME_MORALE_CAP_RE = /up to\s+(\d+)\s+Dwellings/i;
const HERO_AGE_SUMMARY_RE = /Hero/i;

interface OwnUnitSighting {
  slot: number;
  x: Fixed;
  y: Fixed;
}

interface AntiquityMemory {
  lastOwnUnits: OwnUnitSighting[];
  observedAssassinKills: number;
  countedVictimSlots: Set<number>;
}

const memoryByWorld = new WeakMap<SimWorld, Map<number, AntiquityMemory>>();

export interface MoraleAuraSpec {
  radiusTiles: number;
  radiusTilesFx: Fixed;
  dwellingCap: number;
}

function memoryFor(world: SimWorld, playerId: number): AntiquityMemory {
  let byPlayer = memoryByWorld.get(world);
  if (byPlayer === undefined) {
    byPlayer = new Map();
    memoryByWorld.set(world, byPlayer);
  }
  let memory = byPlayer.get(playerId);
  if (memory === undefined) {
    memory = {
      lastOwnUnits: [],
      observedAssassinKills: 0,
      countedVictimSlots: new Set(),
    };
    byPlayer.set(playerId, memory);
  }
  return memory;
}

export function observedAssassinKillCount(world: SimWorld, playerId: number): number {
  return memoryFor(world, playerId).observedAssassinKills;
}

export function parseMoraleAuraSpec(dwelling: BuildingDef, homeBase: BuildingDef): MoraleAuraSpec {
  const radiusMatch = MORALE_AURA_TILES_RE.exec(dwelling.function);
  if (radiusMatch === null || radiusMatch[1] === undefined) {
    throw new Error("dwelling.function is missing the Home Base Morale aura radius");
  }
  const capMatch = MORALE_CAP_RE.exec(dwelling.function) ?? HOME_MORALE_CAP_RE.exec(homeBase.function);
  if (capMatch === null || capMatch[1] === undefined) {
    throw new Error("dwelling/home_base function is missing the Morale dwelling cap");
  }
  const radiusTiles = Number.parseFloat(radiusMatch[1]);
  return {
    radiusTiles,
    radiusTilesFx: fxFromJsonNumber(radiusTiles),
    dwellingCap: Number.parseInt(capMatch[1], 10),
  };
}

export function heroUnlockAge(ctx: DirectorContext): number {
  for (const age of ctx.runtime.registry.ages) {
    if (HERO_AGE_SUMMARY_RE.test(age.summary)) return age.id;
  }
  throw new Error("ages.json is missing a Hero unlock summary");
}

export function eraIndexForAge(ctx: DirectorContext, age: number): number {
  return ctx.runtime.registry.agesById.get(age)?.era_index ?? 0;
}

function antiquityEraIndex(ctx: DirectorContext): number {
  const guild = ctx.runtime.registry.buildingsById.get("mercenary_guild");
  if (guild === undefined) throw new Error("mercenary_guild missing from buildings.json");
  return eraIndexForAge(ctx, guild.age);
}

function ownBuildingSlots(ctx: DirectorContext, buildingId: string): number[] {
  const out: number[] = [];
  for (const slot of ctx.perception.ownBuildings) {
    const def = buildingByTypeIndex(ctx.runtime.registry, ctx.world.buildings.typeIndex[slot] ?? 0);
    if (def?.id === buildingId) out.push(slot);
  }
  return out;
}

function countOwnBuildings(ctx: DirectorContext, buildingId: string): number {
  return ownBuildingSlots(ctx, buildingId).length;
}

function completedBuildingSlot(ctx: DirectorContext, buildingId: string): number | undefined {
  for (const slot of ownBuildingSlots(ctx, buildingId)) {
    if ((ctx.runtime.completedBuildings[slot] ?? 0) !== 1) continue;
    if ((ctx.world.buildings.queueCount[slot] ?? 0) > 0) continue;
    return slot;
  }
  return undefined;
}

function homeBaseSlot(ctx: DirectorContext): number | undefined {
  return ownBuildingSlots(ctx, "home_base")[0];
}

function occupiedTiles(ctx: DirectorContext): Set<string> {
  const occupied = new Set<string>();
  const registry = ctx.runtime.registry;
  for (let slot = 0; slot < ctx.world.buildings.count; slot++) {
    if (ctx.world.buildings.alive[slot] !== 1) continue;
    const def = buildingByTypeIndex(registry, ctx.world.buildings.typeIndex[slot] ?? 0);
    const footprint = def === undefined ? { w: 1, h: 1 } : parseFootprint(def.footprint);
    const x0 = ctx.world.buildings.tileX[slot] ?? 0;
    const y0 = ctx.world.buildings.tileY[slot] ?? 0;
    for (let y = 0; y < footprint.h; y++) {
      for (let x = 0; x < footprint.w; x++) {
        occupied.add(`${x0 + x},${y0 + y}`);
      }
    }
  }
  return occupied;
}

function footprintFree(
  occupied: Set<string>,
  x: number,
  y: number,
  w: number,
  h: number,
  mapWidth: number,
  mapHeight: number,
): boolean {
  if (x < 0 || y < 0 || x + w > mapWidth || y + h > mapHeight) return false;
  for (let fy = 0; fy < h; fy++) {
    for (let fx = 0; fx < w; fx++) {
      if (occupied.has(`${x + fx},${y + fy}`)) return false;
    }
  }
  return true;
}

function tileInsideMoraleAura(
  tileX: number,
  tileY: number,
  homeX: number,
  homeY: number,
  radiusFx: Fixed,
): boolean {
  return fxDistSqLessOrEqual(
    fxDistSq(fxFromInt(tileX), fxFromInt(tileY), fxFromInt(homeX), fxFromInt(homeY)),
    radiusFx,
  );
}

function findBuildTile(
  ctx: DirectorContext,
  buildingId: string,
  originX: number,
  originY: number,
  morale?: MoraleAuraSpec,
): { x: number; y: number } | undefined {
  const def = ctx.runtime.registry.buildingsById.get(buildingId);
  if (def === undefined) return undefined;
  const footprint = parseFootprint(def.footprint);
  const occupied = occupiedTiles(ctx);
  const maxRadius = ctx.runtime.mapWidth;
  for (let radius = 1; radius < maxRadius; radius++) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx !== -radius && dx !== radius && dy !== -radius && dy !== radius) continue;
        const x = originX + dx;
        const y = originY + dy;
        if (!footprintFree(occupied, x, y, footprint.w, footprint.h, ctx.runtime.mapWidth, ctx.runtime.mapHeight)) {
          continue;
        }
        if (morale !== undefined && !tileInsideMoraleAura(x, y, originX, originY, morale.radiusTilesFx)) {
          continue;
        }
        return { x, y };
      }
    }
  }
  return undefined;
}

function issueBuild(
  ctx: DirectorContext,
  buildingId: string,
  morale?: MoraleAuraSpec,
): boolean {
  const registry = ctx.runtime.registry;
  const def = registry.buildingsById.get(buildingId);
  if (def === undefined) return false;
  if (def.age > ctx.perception.age) return false;
  if (!canAfford(ctx.world, registry, ctx.playerId, def.cost)) return false;
  const builders = ctx.perception.idleCivilians.length > 0 ? ctx.perception.idleCivilians : ctx.perception.civilians;
  if(!builders.length) return false;
  const home = homeBaseSlot(ctx);
  const originX = home === undefined ? 0 : (ctx.world.buildings.tileX[home] ?? 0);
  const originY = home === undefined ? 0 : (ctx.world.buildings.tileY[home] ?? 0);
  const live=!!getLobbyMatch(ctx.world);
  if(live&&(ctx.world.tick%4!==0||ctx.perception.civilians.some(i=>ctx.world.entities.orderType[i]===OrderKind.Build)))return false;
  const tile = live ? visibleBuildSite(ctx, buildingId, originX, originY) : findBuildTile(ctx, buildingId, originX, originY, morale);
  if (tile === undefined || (morale && !tileInsideMoraleAura(tile.x,tile.y,originX,originY,morale.radiusTilesFx))) return false;
  const builder=live?nearestBuilder(ctx,builders,tile.x,tile.y):builders[0];
  if(builder===undefined)return false;
  pushCommand(ctx, {
    type: "build",
    tick: cmdTick(ctx),
    playerId: ctx.playerId,
    entityIds: [builder],
    buildingId,
    x: tileCenter(tile.x),
    y: tileCenter(tile.y),
  });
  return true;
}

function dwellingsInsideMoraleAura(ctx: DirectorContext, morale: MoraleAuraSpec): number {
  const home = homeBaseSlot(ctx);
  if (home === undefined) return 0;
  const homeX = ctx.world.buildings.tileX[home] ?? 0;
  const homeY = ctx.world.buildings.tileY[home] ?? 0;
  let count = 0;
  for (const slot of ownBuildingSlots(ctx, "dwelling")) {
    const x = ctx.world.buildings.tileX[slot] ?? 0;
    const y = ctx.world.buildings.tileY[slot] ?? 0;
    if (tileInsideMoraleAura(x, y, homeX, homeY, morale.radiusTilesFx)) count += 1;
  }
  return count;
}

function currentAgeHero(ctx: DirectorContext): UnitDef | undefined {
  let best: UnitDef | undefined;
  for (const unit of ctx.runtime.registry.units) {
    if (unit.upgrade_line !== "hero_warrior") continue;
    if (unit.age > ctx.perception.age) continue;
    if (best === undefined || unit.age > best.age) best = unit;
  }
  return best;
}

function livingHeroCount(ctx: DirectorContext): number {
  let count = 0;
  for (const slot of ctx.perception.military) {
    const unit = ctx.runtime.registry.units[ctx.world.entities.typeIndex[slot] ?? 0];
    if (unit?.upgrade_line === "hero_warrior") count += 1;
  }
  return count;
}

function trainFromBuilding(ctx: DirectorContext, buildingId: string, unit: { id: string; cost: ResourceCost; pop: number }): boolean {
  const slot = completedBuildingSlot(ctx, buildingId);
  if (slot === undefined) return false;
  if (!canAfford(ctx.world, ctx.runtime.registry, ctx.playerId, unit.cost)) return false;
  const pop = ctx.world.players.pop[ctx.playerId] ?? 0;
  const popCap = ctx.world.players.popCap[ctx.playerId] ?? 0;
  if (pop + unit.pop > popCap) return false;
  pushCommand(ctx, {
    type: "train",
    tick: cmdTick(ctx),
    playerId: ctx.playerId,
    buildingSlot: slot,
    unitId: unit.id,
  });
  return true;
}

function isAssassinMercenary(merc: MercenaryDef): boolean {
  if (merc.damage_class === "assassin_blade") return true;
  const line = `${merc.upgrade_line} ${merc.line}`.toLowerCase();
  return line.includes("assassin");
}

function snapshotOwnUnits(ctx: DirectorContext): OwnUnitSighting[] {
  const out: OwnUnitSighting[] = [];
  const entities = ctx.world.entities;
  for (let slot = 0; slot < entities.count; slot++) {
    if (entities.alive[slot] !== 1) continue;
    if ((entities.owner[slot] ?? 0) !== ctx.playerId) continue;
    out.push({
      slot,
      x: entities.posX[slot] ?? 0,
      y: entities.posY[slot] ?? 0,
    });
  }
  return out;
}

function visibleAssassinNear(
  ctx: DirectorContext,
  x: Fixed,
  y: Fixed,
): boolean {
  const auras = collectDetectorAuras(ctx.world, ctx.playerId);
  const entities = ctx.world.entities;
  for (let slot = 0; slot < entities.count; slot++) {
    if (entities.alive[slot] !== 1) continue;
    if ((entities.owner[slot] ?? 0) === ctx.playerId) continue;
    const merc = mercenaryByTypeIndex(ctx.runtime.registry, entities.typeIndex[slot] ?? 0);
    if (merc === undefined || !isAssassinMercenary(merc)) continue;
    if (!isEnemyUnitVisibleToAI(ctx.world, ctx.playerId, slot, auras)) continue;
    if (!fxDistSqLessOrEqual(fxDistSq(x, y, entities.posX[slot] ?? 0, entities.posY[slot] ?? 0), merc.visionTilesFx)) {
      continue;
    }
    return true;
  }
  return false;
}

/**
 * Count friendly deaths that occurred on a Visible tile while a Fog-of-War
 * visible Assassin stood within that Assassin's vision radius.
 * Cloaked, shrouded, or otherwise unseen Assassins never increment the count.
 */
export function observeVisibleAssassinKills(ctx: DirectorContext): number {
  const memory = memoryFor(ctx.world, ctx.playerId);
  for (const previous of memory.lastOwnUnits) {
    if (memory.countedVictimSlots.has(previous.slot)) continue;
    if (ctx.world.entities.alive[previous.slot] || embarked(ctx.world.entities, previous.slot)) continue;
    if (!isTileVisibleToPlayer(ctx.world, ctx.playerId, previous.x, previous.y)) continue;
    if (!visibleAssassinNear(ctx, previous.x, previous.y)) continue;
    memory.countedVictimSlots.add(previous.slot);
    memory.observedAssassinKills += 1;
  }
  memory.lastOwnUnits = snapshotOwnUnits(ctx);
  return memory.observedAssassinKills;
}

function keenWatchTech(ctx: DirectorContext): TechnologyDef | undefined {
  return ctx.runtime.registry.technologiesById.get("tech_crucible_keen_watch");
}

function scoutPatrolUnit(ctx: DirectorContext): UnitDef | undefined {
  return latestLineUnit(ctx.runtime.registry, ctx.perception.age, "scout_detector");
}

function queueAntiAssassinDetectors(ctx: DirectorContext): void {
  if (memoryFor(ctx.world, ctx.playerId).observedAssassinKills < ASSASSIN_KILLS_BEFORE_DETECTORS) {
    return;
  }

  const watchtower = ctx.runtime.registry.buildingsById.get("watchtower");
  if (watchtower !== undefined && countOwnBuildings(ctx, "watchtower") === 0) {
    if (issueBuild(ctx, "watchtower")) return;
  }

  const scout = scoutPatrolUnit(ctx);
  if (scout !== undefined && scout.age <= ctx.perception.age) {
    if (countOwnBuildings(ctx, scout.building_id) === 0) {
      if (issueBuild(ctx, scout.building_id)) return;
    } else {
      const alreadyHasScout = ctx.perception.military.some((slot) => {
        const unit = ctx.runtime.registry.units[ctx.world.entities.typeIndex[slot] ?? 0];
        return unit?.id === scout.id;
      });
      if (!alreadyHasScout) {
        trainFromBuilding(ctx, scout.building_id, scout);
      }
    }
  }

  const keen = keenWatchTech(ctx);
  if (keen === undefined) return;
  if (keen.age > ctx.perception.age) return;
  const researched = ctx.runtime.researchedTechs[ctx.playerId];
  if (researched?.has(keen.id) === true) return;
  const crucible = ctx.runtime.registry.buildingsById.get(keen.building_id);
  if (crucible !== undefined && countOwnBuildings(ctx, crucible.id) === 0) {
    if (issueBuild(ctx, crucible.id)) return;
  }
  const crucibleSlot = completedBuildingSlot(ctx, keen.building_id);
  if (crucibleSlot === undefined) return;
  if (!canAfford(ctx.world, ctx.runtime.registry, ctx.playerId, keen.cost)) return;
  pushCommand(ctx, {
    type: "research",
    tick: cmdTick(ctx),
    playerId: ctx.playerId,
    buildingSlot: crucibleSlot,
    techId: keen.id,
  });
}

/** Era II economy: Dwellings inside the Home Base Morale aura, plus Mercenary Guilds. */
export function runAntiquityEconomyTactics(ctx: DirectorContext): void {
  if (eraIndexForAge(ctx, ctx.perception.age) < antiquityEraIndex(ctx)) return;
  if(essentialWaterProducer(ctx)||needsAccessibleAirGroup(ctx))return;

  const dwelling = ctx.runtime.registry.buildingsById.get("dwelling");
  const home = ctx.runtime.registry.buildingsById.get("home_base");
  if (dwelling !== undefined && home !== undefined) {
    const morale = parseMoraleAuraSpec(dwelling, home);
    if (dwellingsInsideMoraleAura(ctx, morale) < morale.dwellingCap &&
      (!quietLateEconomy(ctx) || reserveForAge(ctx,dwelling.cost))) {
      if (issueBuild(ctx, "dwelling", morale)) return;
    }
  }

  const guild = ctx.runtime.registry.buildingsById.get("mercenary_guild");
  if (guild !== undefined && ctx.perception.age >= guild.age && countOwnBuildings(ctx, "mercenary_guild") === 0) {
    issueBuild(ctx, "mercenary_guild");
  }
}

/** Era II counters: Age-6+ Heroes and fair anti-Assassin detectors. */
export function runAntiquityCounterTactics(ctx: DirectorContext): void {
  observeVisibleAssassinKills(ctx);

  if (ctx.perception.age >= heroUnlockAge(ctx)) {
    const hero = currentAgeHero(ctx);
    if (hero !== undefined && livingHeroCount(ctx) === 0) {
      trainFromBuilding(ctx, hero.building_id, hero);
    }
  }

  queueAntiAssassinDetectors(ctx);
}

/**
 * Combined Era II pass used by tests and by the live AI hook.
 * Observation always runs so kill counts stay current even off the counter tick.
 */
export function runAntiquityTactics(ctx: DirectorContext): void {
  observeVisibleAssassinKills(ctx);
  runAntiquityEconomyTactics(ctx);
  runAntiquityCounterTactics(ctx);
}

export function stepAntiquityAI(
  world: SimWorld,
  playerId: number,
  difficulty: DirectorContext["difficulty"],
): DirectorContext["commands"] {
  const runtime = getAIRuntime(world);
  const perception = perceiveWorld(world, playerId);
  const commands: DirectorContext["commands"] = [];
  const ctx: DirectorContext = {
    world,
    runtime,
    playerId,
    difficulty,
    perception,
    commands,
  };
  runAntiquityTactics(ctx);
  return commands;
}
