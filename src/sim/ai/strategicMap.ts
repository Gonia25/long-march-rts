import type { DirectorContext } from "./types";
/** Public map setting suggests water access, not an opponent's hidden location. */
export function waterFocusedMap(ctx:DirectorContext):boolean {
  return ["large_islands","archipelago","twin_continents","inland_sea"].includes(ctx.world.match.mapTypeId);
}
