/**
 * Stable typeIndex mapping and content lookups for the AI.
 * Unit typeIndex = index in registry.units.
 * Building typeIndex = index in registry.buildings.
 * Mercenary typeIndex = units.length + index in registry.mercenaries.
 */

import { trainingFlags,trainingQuote } from "../data/advances";
import { hearthCiv } from "../data/hearthBonuses";
import type { DirectorContext } from "./types";
import type { DataRegistry } from "../data/registry";
import type { BuildingDef, MercenaryDef, ResourceCost, UnitDef } from "../data/schema";
import { getPlayerStock, RESOURCE_CHANNEL_COUNT, type SimWorld } from "../worldState";

export const RESOURCE_IDS = ["food", "water", "wood", "stone", "gold", "copper"] as const;
export type ResourceKey = (typeof RESOURCE_IDS)[number];

export function unitTypeIndex(registry: DataRegistry, unitId: string): number {
  const index = registry.units.findIndex((u) => u.id === unitId);
  if (index < 0) throw new Error(`Unknown unit id '${unitId}'`);
  return index;
}

export function buildingTypeIndex(registry: DataRegistry, buildingId: string): number {
  const index = registry.buildings.findIndex((b) => b.id === buildingId);
  if (index < 0) throw new Error(`Unknown building id '${buildingId}'`);
  return index;
}

export function mercenaryTypeIndex(registry: DataRegistry, mercId: string): number {
  const index = registry.mercenaries.findIndex((m) => m.id === mercId);
  if (index < 0) throw new Error(`Unknown mercenary id '${mercId}'`);
  return registry.units.length + index;
}

export function unitByTypeIndex(registry: DataRegistry, typeIndex: number): UnitDef | undefined {
  return registry.units[typeIndex];
}

export function buildingByTypeIndex(
  registry: DataRegistry,
  typeIndex: number,
): BuildingDef | undefined {
  return registry.buildings[typeIndex];
}

export function mercenaryByTypeIndex(
  registry: DataRegistry,
  typeIndex: number,
): MercenaryDef | undefined {
  const local = typeIndex - registry.units.length;
  if (local < 0) return undefined;
  return registry.mercenaries[local];
}

export function resourceIndex(registry: DataRegistry, id: string): number {
  const index = registry.resources.types.findIndex((t) => t.id === id);
  if (index < 0) throw new Error(`Unknown resource '${id}'`);
  return index;
}

export function costEntries(cost: ResourceCost): Array<[ResourceKey, number]> {
  return RESOURCE_IDS.map((id) => [id, cost[id]]);
}

/** Match the actual production quote, including the player's researched
 * discounts. AI affordability/reservation checks must not insist on paying
 * the obsolete list price. This lookup never mutates stock or research. */
export function quotedTrainingCost(ctx: DirectorContext, unit: UnitDef | MercenaryDef): ResourceCost {
  const {world,runtime,playerId}=ctx;
  const flags=trainingFlags(runtime.researchedTechs[playerId]);
  const civ=hearthCiv(world,playerId);
  return flags || civ>=0 ? trainingQuote(runtime.registry,civ,unit,flags).cost : unit.cost;
}

/** A counter director may evaluate many candidates; resolve its seat's
 * quote modifiers once, and allocate a cache only when they are active. */
export function trainingCostResolver(ctx: DirectorContext): (unit: UnitDef) => ResourceCost {
  const {world,runtime,playerId}=ctx;
  const flags=trainingFlags(runtime.researchedTechs[playerId]);
  const civ=hearthCiv(world,playerId);
  if(!flags&&civ<0)return unit=>unit.cost;
  const quotes=new Map<string,ResourceCost>();
  return unit=>{
    const cached=quotes.get(unit.id);if(cached)return cached;
    const cost=trainingQuote(runtime.registry,civ,unit,flags).cost;
    quotes.set(unit.id,cost);
    return cost;
  };
}

export function canAfford(world: SimWorld, registry: DataRegistry, playerId: number, cost: ResourceCost): boolean {
  for (const [id, amount] of costEntries(cost)) {
    if (amount <= 0) continue;
    if (getPlayerStock(world, playerId, resourceIndex(registry, id)) < amount) return false;
  }
  return true;
}

export function spendCost(
  world: SimWorld,
  registry: DataRegistry,
  playerId: number,
  cost: ResourceCost,
): boolean {
  if (!canAfford(world, registry, playerId, cost)) return false;
  for (const [id, amount] of costEntries(cost)) {
    if (amount <= 0) continue;
    const index = resourceIndex(registry, id);
    const next = getPlayerStock(world, playerId, index) - amount;
    world.players.stock[playerId * RESOURCE_CHANNEL_COUNT + index] = next;
  }
  return true;
}

export function isCivilianUnit(unit: UnitDef | undefined): boolean {
  return unit?.upgrade_line === "civilian";
}

export function isMilitaryUnit(unit: UnitDef | undefined): boolean {
  return unit !== undefined && unit.upgrade_line !== "civilian";
}

export function currentAgeUnits(registry: DataRegistry, age: number): UnitDef[] {
  return registry.units.filter((u) => u.age <= age && u.upgrade_line !== "civilian");
}

export function latestLineUnit(registry: DataRegistry, age: number, upgradeLine: string): UnitDef | undefined {
  let best: UnitDef | undefined;
  for (const unit of registry.units) {
    if (unit.upgrade_line !== upgradeLine) continue;
    if (unit.age > age) continue;
    if (best === undefined || unit.age > best.age) best = unit;
  }
  return best;
}
