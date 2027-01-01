/** These dedicated greenhouse and nano-clinic thresholds take precedence
 * over the period refits in era2/retained. All keys are presentation-only. */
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
