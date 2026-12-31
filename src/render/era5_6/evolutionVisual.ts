/** Explicit visual evolutions with exact age thresholds found in buildings.json.
 * Generic future skins have no documented per-building cutover, so do not
 * activate them until their art direction is established. Gameplay untouched.
 */
export const EVOLUTION_VISUAL_MIN_AGE: Readonly<Record<string, number>> = {
  farm_plot: 13,
  field_clinic: 14,
};
export function evolutionVisualKey(id: string, ownerAge?: number): string | undefined {
  const minimum = EVOLUTION_VISUAL_MIN_AGE[id];
  if (minimum === undefined || ownerAge === undefined || ownerAge < minimum) return undefined;
  const era = ownerAge >= 16 ? 6 : 5;
  return id + "::evolution::" + era;
}
export function evolutionRegistryKey(id: string, era: number): string | undefined {
  return EVOLUTION_VISUAL_MIN_AGE[id] !== undefined && (era === 5 || era === 6)
    ? id + "::evolution::" + era : undefined;
}
