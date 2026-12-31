/** Original LMS1 column width. Buildings and their production queues keep
 * this independent limit. Unit slots may grow beyond it in larger lobbies. */
export const SIM_WORLD_CAPACITY = 4096;
export const MAX_PLAYERS = 8;

/** The largest configured lobby and smallest configured unit cost determine
 * the wire bound. Tests check these assumptions against the game data. */
const MAX_PLAYER_POPULATION = 1200;
export const MAX_UNIT_SLOTS = MAX_PLAYERS * MAX_PLAYER_POPULATION;

/** Reserve once before combat, economy and AI take references to the columns.
 * A raw world without a lobby can accept any supported cap for its players. */
export function unitCapacity(players: number, popCap = MAX_PLAYER_POPULATION): number {
  const cap = Number.isInteger(popCap) && popCap > 0 && popCap <= MAX_PLAYER_POPULATION
    ? popCap : MAX_PLAYER_POPULATION;
  return Math.max(SIM_WORLD_CAPACITY, players * cap);
}
