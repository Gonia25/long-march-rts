import { buildHearth, staffHearth } from "./hearthEconomy";
/**
 * EconomyDirector: 40–50% Civilians, hub populate within drop-off radius,
 * Granary Silo + Farm Plots, gather assignment, Age-1 production buildings.
 */

import { ageBuildingPrerequisiteAge } from "../data/agePrerequisite";
import type { ResourceCost } from "../data/schema";
import { fxDistSq, fxFromInt } from "../math/fixed";
import { getPlayerStock } from "../worldState";
import {
  buildingByTypeIndex,
  buildingTypeIndex,
  canAfford,
  resourceIndex,
} from "./content";
import { cmdTick, pushCommand, tileCenter } from "./commands";
import { parseFarmPlotCap, parseFootprint, parsePopulateCap } from "./parseData";
import type { DirectorContext } from "./types";

/** Wave 1E tasking: keep Civilians between 40% and 50% of population. */
const CIVILIAN_RATIO_MIN_PCT = 40;
const CIVILIAN_RATIO_MAX_PCT = 50;
const PCT_DENOM = 100;

function ownBuildingSlots(ctx: DirectorContext, buildingId: string): number[] {
  const typeIndex = buildingTypeIndex(ctx.runtime.registry, buildingId);
  const out: number[] = [];
  for (const slot of ctx.perception.ownBuildings) {
    if ((ctx.world.buildings.typeIndex[slot] ?? 0) === typeIndex) out.push(slot);
  }
  return out;
}

function countOwnBuildings(ctx: DirectorContext, buildingId: string, completedOnly = false): number {
  const slots = ownBuildingSlots(ctx, buildingId);
  if (!completedOnly) return slots.length;
  return slots.filter((slot) => (ctx.runtime.completedBuildings[slot] ?? 0) === 1).length;
}

function reservedAgeUpCost(ctx: DirectorContext) {
  return ctx.runtime.registry.agesById.get(ctx.perception.age + 1)?.cost;
}

function canAffordAfterAgeReserve(ctx: DirectorContext, cost: ResourceCost): boolean {
  const registry = ctx.runtime.registry;
  if (!canAfford(ctx.world, registry, ctx.playerId, cost)) return false;
  const reserve = reservedAgeUpCost(ctx);
  if (reserve === undefined || ctx.perception.age >= 2) return true;
  const next = {
    food: cost.food + reserve.food,
    water: cost.water + reserve.water,
    wood: cost.wood + reserve.wood,
    stone: cost.stone + reserve.stone,
    gold: cost.gold + reserve.gold,
    copper: cost.copper + reserve.copper,
  };
  return canAfford(ctx.world, registry, ctx.playerId, next);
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

function findBuildTile(
  ctx: DirectorContext,
  buildingId: string,
  originX: number,
  originY: number,
): { x: number; y: number } | undefined {
  const def = ctx.runtime.registry.buildingsById.get(buildingId);
  if (def === undefined) return undefined;
  const footprint = parseFootprint(def.footprint);
  const occupied = occupiedTiles(ctx);
  const maxRadius = ctx.runtime.mapWidth;
  for (let radius = 2; radius < maxRadius; radius++) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx !== -radius && dx !== radius && dy !== -radius && dy !== radius) continue;
        const x = originX + dx;
        const y = originY + dy;
        if (x < 0 || y < 0 || x + footprint.w >= ctx.runtime.mapWidth || y + footprint.h >= ctx.runtime.mapHeight) {
          continue;
        }
        let free = true;
        for (let fy = 0; fy < footprint.h && free; fy++) {
          for (let fx = 0; fx < footprint.w; fx++) {
            if (occupied.has(`${x + fx},${y + fy}`)) {
              free = false;
              break;
            }
          }
        }
        if (free) return { x, y };
      }
    }
  }
  return undefined;
}

function issueBuild(ctx: DirectorContext, buildingId: string): boolean {
  const registry = ctx.runtime.registry;
  const def = registry.buildingsById.get(buildingId);
  if (def === undefined) return false;
  if (def.age > ctx.perception.age) return false;
  const currentAgeBuildings = ctx.perception.ownBuildings.filter((slot) => {
    const building = buildingByTypeIndex(registry, ctx.world.buildings.typeIndex[slot] ?? 0);
    return building?.age === ageBuildingPrerequisiteAge(registry, ctx.perception.age);
  }).length;
  const nextAge = registry.agesById.get(ctx.perception.age + 1);
  const neededForAge = nextAge !== undefined && currentAgeBuildings < nextAge.req_buildings;
  if (!neededForAge && !canAffordAfterAgeReserve(ctx, def.cost)) return false;
  if (neededForAge && currentAgeBuildings + 1 >= (nextAge?.req_buildings ?? 0) && !canAffordAfterAgeReserve(ctx, def.cost)) {
    return false;
  }
  if (!canAfford(ctx.world, registry, ctx.playerId, def.cost)) return false;
  const builders = ctx.perception.idleCivilians.length > 0 ? ctx.perception.idleCivilians : ctx.perception.civilians;
  if (builders.length === 0) return false;
  const home = homeBaseSlot(ctx);
  const originX = home === undefined ? 8 : (ctx.world.buildings.tileX[home] ?? 8);
  const originY = home === undefined ? 8 : (ctx.world.buildings.tileY[home] ?? 8);
  const tile = findBuildTile(ctx, buildingId, originX, originY);
  if (tile === undefined) return false;
  const builder = builders[0];
  if (builder === undefined) return false;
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

function trainCivilian(ctx: DirectorContext): void {
  const registry = ctx.runtime.registry;
  const civilian = registry.unitsById.get("civilian");
  const home = homeBaseSlot(ctx);
  if (civilian === undefined || home === undefined) return;
  if ((ctx.runtime.completedBuildings[home] ?? 0) !== 1) return;
  if ((ctx.world.buildings.queueCount[home] ?? 0) > 0) return;
  if (!canAffordAfterAgeReserve(ctx, civilian.cost)) return;
  const pop = ctx.world.players.pop[ctx.playerId] ?? 0;
  const popCap = ctx.world.players.popCap[ctx.playerId] ?? 0;
  if (pop + civilian.pop > popCap) return;
  pushCommand(ctx, {
    type: "train",
    tick: cmdTick(ctx),
    playerId: ctx.playerId,
    buildingSlot: home,
    unitId: "civilian",
  });
}

function desiredCivilianCount(ctx: DirectorContext): { min: number; max: number } {
  const pop = Math.max(ctx.world.players.pop[ctx.playerId] ?? 0, ctx.perception.civilians.length);
  const min = Math.max(1, Math.trunc((pop * CIVILIAN_RATIO_MIN_PCT) / PCT_DENOM));
  const max = Math.max(min, Math.trunc((pop * CIVILIAN_RATIO_MAX_PCT) / PCT_DENOM));
  return { min, max };
}

function assignGatherers(ctx: DirectorContext): void {
  const registry = ctx.runtime.registry;
  const idle = ctx.perception.idleCivilians;
  if (idle.length === 0) return;

  const needed: string[] = [];
  const age = ctx.perception.age;
  const nextAge = registry.agesById.get(age + 1);
  if (nextAge !== undefined) {
    for (const id of ["food", "water", "wood", "stone", "gold", "copper"] as const) {
      if (nextAge.cost[id] > getPlayerStock(ctx.world, ctx.playerId, resourceIndex(registry, id))) {
        needed.push(id);
      }
    }
  }
  if (needed.length === 0) {
    needed.push("food", "wood", "water", "stone", "copper", "gold");
  }

  let idleIndex = 0;
  for (const resourceId of needed) {
    const rIndex = resourceIndex(registry, resourceId);
    const cap = registry.resources.types[rIndex]?.max_civilians_per_site ?? 0;
    for (let site = 0; site < ctx.world.resourceSites.count; site++) {
      if (ctx.world.resourceSites.alive[site] !== 1) continue;
      if ((ctx.world.resourceSites.resourceIndex[site] ?? 0) !== rIndex) continue;
      if ((ctx.world.resourceSites.remaining[site] ?? 0) <= 0) continue;
      const gatherers = ctx.world.resourceSites.gatherers[site] ?? 0;
      const siteCap = cap > 0 ? cap : idle.length;
      if (gatherers >= siteCap) continue;
      const civilian = idle[idleIndex];
      if (civilian === undefined) return;
      pushCommand(ctx, {
        type: "gather",
        tick: cmdTick(ctx),
        playerId: ctx.playerId,
        entityIds: [civilian],
        siteId: site,
      });
      idleIndex += 1;
    }
  }
}

function populateHubs(ctx: DirectorContext): void {
  const registry = ctx.runtime.registry;
  const radiusFx = registry.resources.dropoffBonusRadiusTilesFx;
  const idle = ctx.perception.idleCivilians;
  if (idle.length === 0) return;

  for (const slot of ctx.perception.ownBuildings) {
    if ((ctx.runtime.completedBuildings[slot] ?? 0) !== 1) continue;
    const def = buildingByTypeIndex(registry, ctx.world.buildings.typeIndex[slot] ?? 0);
    if (def === undefined) continue;
    const cap = parsePopulateCap(def);
    if (cap <= 0) continue;
    const populated = ctx.runtime.populatedCivilians[slot] ?? 0;
    if (populated >= cap) continue;
    const bx = fxFromInt(ctx.world.buildings.tileX[slot] ?? 0);
    const by = fxFromInt(ctx.world.buildings.tileY[slot] ?? 0);
    for (const civ of idle) {
      const distSq = fxDistSq(
        ctx.world.entities.posX[civ] ?? 0,
        ctx.world.entities.posY[civ] ?? 0,
        bx,
        by,
      );
      const r = BigInt(radiusFx);
      if (distSq > r * r) continue;
      pushCommand(ctx, {
        type: "populate",
        tick: cmdTick(ctx),
        playerId: ctx.playerId,
        entityIds: [civ],
        buildingSlot: slot,
      });
      return;
    }
  }
}

function ensureEconomyBuildings(ctx: DirectorContext): void {
  const registry = ctx.runtime.registry;
  if (ctx.perception.age === 17 && ageBuildingPrerequisiteAge(registry, 17) === 16) {
    const next = registry.agesById.get(18);
    const prereq = ctx.perception.ownBuildings.filter(slot =>
      buildingByTypeIndex(registry, ctx.world.buildings.typeIndex[slot] ?? 0)?.age === 16).length;
    if (next && prereq < next.req_buildings && issueBuild(ctx, "shield_anchor")) return;
  }
  const silo = registry.buildingsById.get("granary_silo");
  if (silo !== undefined && countOwnBuildings(ctx, "granary_silo") === 0) {
    if (issueBuild(ctx, "granary_silo")) return;
  }
  if (countOwnBuildings(ctx, "war_camp") === 0) {
    if (issueBuild(ctx, "war_camp")) return;
  }
  if (countOwnBuildings(ctx, "timber_yard") === 0) {
    if (issueBuild(ctx, "timber_yard")) return;
  }
  if (silo !== undefined && countOwnBuildings(ctx, "granary_silo", true) > 0) {
    const farmCap = parseFarmPlotCap(silo);
    if (countOwnBuildings(ctx, "farm_plot") < farmCap) {
      if (issueBuild(ctx, "farm_plot")) return;
    }
  }
  const pop = ctx.world.players.pop[ctx.playerId] ?? 0;
  const popCap = ctx.world.players.popCap[ctx.playerId] ?? 0;
  const dwelling = registry.buildingsById.get("dwelling");
  if (dwelling !== undefined && pop >= popCap) {
    if (issueBuild(ctx, "dwelling")) return;
  }
  if (countOwnBuildings(ctx, "sling_grounds") === 0) {
    if (issueBuild(ctx, "sling_grounds")) return;
  }
  if (ctx.perception.age >= 1 && countOwnBuildings(ctx, "cartwright_pit") === 0) {
    issueBuild(ctx, "cartwright_pit");
  }
}

export function runEconomyDirector(ctx: DirectorContext): void {
  const pop = Math.max(1, ctx.world.players.pop[ctx.playerId] ?? ctx.perception.civilians.length);
  const civCount = ctx.perception.civilians.length;
  const ratioPct = Math.trunc((civCount * PCT_DENOM) / pop);
  const band = desiredCivilianCount(ctx);
  if(ctx.perception.age>=4 && ctx.world.match.mapWidth && ctx.runtime.fogByPlayer[ctx.playerId]){
    // Six workers were assigned to the first deficient channel forever.
    // A fresh late start also has no army to seed a proportional worker
    // target. Reuse the actual (fog-aware) opening jobs and terrain pads.
    // Brutal's larger real workforce only applies after early advancement.
    // The Age 4 opener is unchanged; growing too aggressively there lost duels.
    const workforceFloor = ctx.difficulty==="easy" ? 14 : ctx.difficulty==="normal" ? 18 :
      ctx.difficulty==="hard" || ctx.perception.age<7 ? 22 : 26;
    if(civCount<Math.max(workforceFloor,band.min))trainCivilian(ctx);
    buildHearth(ctx);
    staffHearth(ctx);
    return;
  }
  if (civCount < band.min || ratioPct < CIVILIAN_RATIO_MIN_PCT) {
    trainCivilian(ctx);
  } else if (civCount < band.max && ratioPct < CIVILIAN_RATIO_MAX_PCT) {
    trainCivilian(ctx);
  }

  ensureEconomyBuildings(ctx);
  populateHubs(ctx);
  assignGatherers(ctx);
}
