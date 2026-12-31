/**
 * Active systems register their detached timers once. The save codec and
 * allocator then agree on which fields belong to the current slot occupant,
 * without making the legacy binary depend on those systems or their layout.
 */
import type { SimWorld } from "../worldState";

type Column = Int32Array | Uint8Array;
export type Columns = Record<string, Column>;
type Tables = { players: Columns; units: Columns; buildings: Columns };
const active = new WeakMap<SimWorld, Tables>();

export function eraColumns(world: SimWorld): Tables {
  let tables = active.get(world);
  if (!tables) {
    tables = { players: {}, units: {}, buildings: {} };
    active.set(world, tables);
  }
  return tables;
}

export function registerEraColumns<K extends string>(
  world: SimWorld, group: keyof Tables, names: K[], runtime: Record<NoInfer<K>, Column>,
): void {
  const table = eraColumns(world)[group];
  for (const key of names) table[key] = runtime[key];
}

export function eraDefault(key: string): number {
  return key === "airHome" || key === "convertTarget" || key === "plantTarget" || key === "fuseTarget" ? -1 : 0;
}

/** Also invalidate channels and planted charges referring to the old
 * occupant. A unit and a building may have the very same numeric slot. */
export function resetEraSlot(world: SimWorld, slot: number, building: boolean): void {
  const tables = active.get(world);
  if (!tables) return;
  const u = tables.units;
  const fields = building ? tables.buildings : u;
  for (const key in fields) fields[key]![slot] = eraDefault(key);
  for (const key of [building ? "airHome" : "convertTarget", "plantTarget", "fuseTarget"]) {
    const data = u[key];
    if (!data) continue;
    const kinds = key === "plantTarget" ? u.plantIsBuilding : key === "fuseTarget" ? u.fuseIsBuilding : undefined;
    for (let i = data.indexOf(slot); i >= 0 && i < world.entities.count; i = data.indexOf(slot, i + 1)) {
      if (kinds && !!kinds[i] !== building) continue;
      data[i] = -1;
      if (key === "convertTarget") u.convertTicks![i] = 0;
      if (key === "plantTarget") u.plantTicks![i] = 0;
      if (key === "fuseTarget") u.fuseTicks![i] = u.fuseDamage![i] = 0;
      if (key === "airHome") u.airRearmTicks![i] = 0;
    }
  }
}
