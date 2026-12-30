/**
 * Maps campaign ages onto the six visual UI eras.
 * Age ids and era_index values come from `/data/ages.json` at runtime.
 */

import type { ThemeEraId } from "./types";
import { THEME_ERA_IDS } from "./types";

export interface AgeEraRef {
  id: number;
  era_index: number;
}

/**
 * Visual mapping requested by the UI kit:
 * Ancient / Medieval / Gunpowder / Industrial / Modern / Future.
 * Game data uses six era_index values (1–6); each maps onto one visual era.
 */
export function themeEraFromEraIndex(eraIndex: number): ThemeEraId {
  const clamped = Math.min(THEME_ERA_IDS.length, Math.max(1, Math.round(eraIndex)));
  return THEME_ERA_IDS[clamped - 1] ?? "ancient";
}

export function themeEraFromAge(ageId: number, ages: readonly AgeEraRef[]): ThemeEraId {
  const found = ages.find((age) => age.id === ageId);
  if (found !== undefined) return themeEraFromEraIndex(found.era_index);
  if (ages.length === 0) return "ancient";
  const sorted = [...ages].sort((a, b) => a.id - b.id);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (first !== undefined && ageId <= first.id) return themeEraFromEraIndex(first.era_index);
  if (last !== undefined && ageId >= last.id) return themeEraFromEraIndex(last.era_index);
  return "ancient";
}

export function nextThemeEra(era: ThemeEraId): ThemeEraId {
  const i = THEME_ERA_IDS.indexOf(era);
  return THEME_ERA_IDS[(i + 1) % THEME_ERA_IDS.length] ?? "ancient";
}
