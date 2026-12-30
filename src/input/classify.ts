/**
 * Classify units and buildings from DataRegistry — never from hardcoded stats.
 */

import type { DataRegistry } from "../sim/data/registry";
import type { InputBuildingView, InputEntityView, InputWorldView, SelectionFilter } from "./types";

const CIVILIAN_LINE = "civilian";
const POPULATE_TOKEN = "Populate";
const WALL_DRAG_TOKEN = "Tap-and-drag";

export function isCivilianType(registry: DataRegistry, typeId: string): boolean {
  const unit = registry.unitsById.get(typeId);
  if (unit !== undefined) {
    return unit.upgrade_line === CIVILIAN_LINE || unit.role === "Worker";
  }
  return false;
}

export function isMilitaryType(registry: DataRegistry, typeId: string): boolean {
  if (registry.mercenariesById.has(typeId)) return true;
  const unit = registry.unitsById.get(typeId);
  if (unit === undefined) return false;
  return !isCivilianType(registry, typeId);
}

export function entityPassesFilter(
  registry: DataRegistry,
  entity: InputEntityView,
  filter: SelectionFilter,
): boolean {
  if (filter === "All") return true;
  if (filter === "Civilians") return isCivilianType(registry, entity.typeId);
  return isMilitaryType(registry, entity.typeId);
}

export function isPopulateBuilding(registry: DataRegistry, typeId: string): boolean {
  const building = registry.buildingsById.get(typeId);
  if (building === undefined) return false;
  return building.function.includes(POPULATE_TOKEN);
}

export function isWallBuilding(registry: DataRegistry, typeId: string): boolean {
  const building = registry.buildingsById.get(typeId);
  if (building === undefined) return false;
  return building.function.includes(WALL_DRAG_TOKEN) || building.category === "defense" && building.footprint === "1x1";
}

export function buildingDamaged(building: InputBuildingView): boolean {
  return building.hp < building.hpMax;
}

export function selectedCivilians(
  registry: DataRegistry,
  world: InputWorldView,
  selectedUnits: readonly number[],
): number[] {
  const out: number[] = [];
  for (const slot of selectedUnits) {
    const entity = world.entities.find((e) => e.slot === slot && e.alive);
    if (entity !== undefined && entity.owner === world.playerId && isCivilianType(registry, entity.typeId)) {
      out.push(slot);
    }
  }
  return out;
}

export function idleCivilians(registry: DataRegistry, world: InputWorldView): InputEntityView[] {
  return world.entities.filter(
    (e) => e.alive && e.owner === world.playerId && e.idle && isCivilianType(registry, e.typeId),
  );
}

export function idleMilitary(registry: DataRegistry, world: InputWorldView): InputEntityView[] {
  return world.entities.filter(
    (e) => e.alive && e.owner === world.playerId && e.idle && isMilitaryType(registry, e.typeId),
  );
}

export function powerUnlockAge(registry: DataRegistry): number {
  const plant = registry.buildingsById.get("power_plant");
  if (plant !== undefined) return plant.age;
  const ages = registry.ages.map((a) => a.id);
  return ages[ages.length - 1] ?? 1;
}
