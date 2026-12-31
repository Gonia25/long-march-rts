import type { DataRegistry } from './registry';

/** The same canonical unlock/obsolete window used by enqueueTrain. */
export function availableMercenaries(registry: DataRegistry, buildingId: string, age: number) {
  return buildingId === 'mercenary_guild' ? registry.mercenaries.filter(m => m.unlock_age <= age && age < m.obsolete_age) : [];
}
