import type { DataRegistry } from './registry';

/** Candidate design resolution: the canonical roster has no Stellar (17) building.
 * Hold the existing two-building requirement, using the last defined unlock tier
 * only for the Stellar→Singularity transition. All other ages remain untouched.
 * If Stellar buildings are added in a future approved roster, use them instead. */
export function ageBuildingPrerequisiteAge(registry: DataRegistry, currentAge: number): number {
  return currentAge === 17 && !registry.buildings.some(b => b.age === 17) ? 16 : currentAge;
}
