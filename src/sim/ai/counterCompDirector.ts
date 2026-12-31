/**
 * CounterCompDirector: choose trainable units from the 10×10 armor/damage
 * matrix against Fog-of-War scouted enemy composition.
 */

import { fxFromInt, fxMul, fxToInt, type Fixed } from "../math/fixed";
import type { UnitDef } from "../data/schema";
import { canAfford, latestLineUnit } from "./content";
import { cmdTick, pushCommand } from "./commands";
import type { DirectorContext } from "./types";

export interface CounterScore {
  unitId: string;
  score: number;
}

function scoutedArmorWeights(ctx: DirectorContext): Map<string, number> {
  const weights = new Map<string, number>();
  for (const enemy of ctx.perception.scoutedEnemies) {
    weights.set(enemy.armorClass, (weights.get(enemy.armorClass) ?? 0) + 1);
  }
  for (const enemy of ctx.perception.visibleEnemyBuildings) {
    weights.set(enemy.armorClass, (weights.get(enemy.armorClass) ?? 0) + 1);
  }
  return weights;
}

export function scoreUnitAgainstScouted(
  ctx: DirectorContext,
  unit: UnitDef,
  armorWeights: Map<string, number>,
): number {
  const registry = ctx.runtime.registry;
  let scoreFx: Fixed = 0;
  for (const [armor, count] of armorWeights) {
    const multiplier = registry.damageMultiplierFx(unit.damage_class, armor);
    scoreFx = (scoreFx + fxMul(multiplier, fxFromInt(count))) | 0;
  }
  for (const counterName of unit.counters) {
    for (const enemy of ctx.perception.scoutedEnemies) {
      const def = registry.unitsById.get(enemy.typeId) ?? registry.mercenariesById.get(enemy.typeId);
      if (def !== undefined && def.name === counterName) {
        scoreFx = (scoreFx + fxFromInt(1)) | 0;
      }
    }
  }
  return fxToInt(scoreFx) * 1000 + unit.attack;
}

export function chooseCounterUnit(ctx: DirectorContext): UnitDef | undefined {
  const registry = ctx.runtime.registry;
  const armorWeights = scoutedArmorWeights(ctx);
  const lines = new Set<string>();
  for (const unit of registry.units) {
    if (unit.upgrade_line === "civilian") continue;
    if (unit.upgrade_line === "hero_warrior") continue;
    if (unit.building_id === "home_base") continue;
    if (unit.age > ctx.perception.age) continue;
    lines.add(unit.upgrade_line);
  }

  let best: UnitDef | undefined;
  let bestScore = -1;
  for (const line of lines) {
    const unit = latestLineUnit(registry, ctx.perception.age, line);
    if (unit === undefined) continue;
    const buildingReady = ctx.perception.ownBuildings.some((slot) => {
      if ((ctx.runtime.completedBuildings[slot] ?? 0) !== 1) return false;
      const def = registry.buildings[ctx.world.buildings.typeIndex[slot] ?? 0];
      return def?.id === unit.building_id;
    });
    if (!buildingReady) continue;
    const score = armorWeights.size === 0 ? unit.attack : scoreUnitAgainstScouted(ctx, unit, armorWeights);
    if (score > bestScore || (score === bestScore && (best === undefined || unit.id < best.id))) {
      best = unit;
      bestScore = score;
    }
  }
  return best;
}

function productionSlot(ctx: DirectorContext, buildingId: string): number | undefined {
  for (const slot of ctx.perception.ownBuildings) {
    if ((ctx.runtime.completedBuildings[slot] ?? 0) !== 1) continue;
    const def = ctx.runtime.registry.buildings[ctx.world.buildings.typeIndex[slot] ?? 0];
    if (def?.id !== buildingId) continue;
    if ((ctx.world.buildings.queueCount[slot] ?? 0) > 0) continue;
    return slot;
  }
  return undefined;
}

export function runCounterCompDirector(ctx: DirectorContext): void {
  let unit = chooseCounterUnit(ctx);
  // At a late start the top counter can cost more copper than the
  // starting reserve. Do not deadlock the opening on that single pick.
  if (unit && ctx.perception.age >= 4 && ctx.perception.military.length < 5 &&
      !canAfford(ctx.world, ctx.runtime.registry, ctx.playerId, unit.cost)) {
    let affordable: UnitDef | undefined;
    for (const candidate of ctx.runtime.registry.units) {
      if (candidate.age > ctx.perception.age || !candidate.attack || candidate.building_id === "home_base" ||
          candidate.upgrade_line === "hero_warrior" || candidate.armor_class === "air_unit" ||
          candidate.armor_class === "naval_hull" ||
          !canAfford(ctx.world, ctx.runtime.registry, ctx.playerId, candidate.cost) ||
          productionSlot(ctx, candidate.building_id) === undefined) continue;
      if (!affordable || candidate.age > affordable.age ||
          (candidate.age === affordable.age && candidate.attack > affordable.attack)) affordable = candidate;
    }
    unit = affordable;
  }
  if (unit === undefined) return;
  const slot = productionSlot(ctx, unit.building_id);
  if (slot === undefined) return;
  const nextAge = ctx.runtime.registry.agesById.get(ctx.perception.age + 1);
  if (nextAge !== undefined && ctx.perception.age < 2) {
    const reserved = {
      food: unit.cost.food + nextAge.cost.food,
      water: unit.cost.water + nextAge.cost.water,
      wood: unit.cost.wood + nextAge.cost.wood,
      stone: unit.cost.stone + nextAge.cost.stone,
      gold: unit.cost.gold + nextAge.cost.gold,
      copper: unit.cost.copper + nextAge.cost.copper,
    };
    if (!canAfford(ctx.world, ctx.runtime.registry, ctx.playerId, reserved)) return;
  } else if (!canAfford(ctx.world, ctx.runtime.registry, ctx.playerId, unit.cost)) {
    return;
  }
  const pop = ctx.world.players.pop[ctx.playerId] ?? 0;
  const popCap = ctx.world.players.popCap[ctx.playerId] ?? 0;
  if (pop + unit.pop > popCap) return;
  pushCommand(ctx, {
    type: "train",
    tick: cmdTick(ctx),
    playerId: ctx.playerId,
    buildingSlot: slot,
    unitId: unit.id,
  });
}
