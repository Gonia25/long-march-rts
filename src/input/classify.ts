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

/** Preferred settlement; the worker still decides reachability and in-flight capacity. */
export function populateTarget(registry:DataRegistry,world:InputWorldView):InputBuildingView|undefined {
  const eligible=world.buildings.filter(b=>{
    if(!b.alive||b.owner!==world.playerId||!isPopulateBuilding(registry,b.typeId))return false;
    const info=world.report?.workshops[b.slot];
    if(info?.ready===false)return false;
    return world.gameplayRulesVersion!==2||!info||info.occupants<(info.capacity??0);
  });
  return eligible.find(b=>b.typeId==="home_base")??eligible[0];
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
  if (!selectedUnits.length) return [];
  const isWorker = (e: InputEntityView): boolean =>
    e.alive && e.owner === world.playerId && isCivilianType(registry, e.typeId);
  if (selectedUnits.length === 1) {
    const unit = world.entities.find(e => e.slot === selectedUnits[0]);
    return unit && isWorker(unit) ? [unit.slot] : [];
  }
  // Snapshots omit dead and unseen units. Index the visible slots once so
  // selecting an entire village stays linear and preserves selection order.
  const workers = new Set<number>();
  for (const entity of world.entities) if (isWorker(entity)) workers.add(entity.slot);
  return selectedUnits.filter(slot => workers.has(slot));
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
