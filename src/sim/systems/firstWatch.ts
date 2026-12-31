/** Two scripted reinforcements for First Watch. They enter from the
 * eastern edge and use the same pathing, targeting and combat as any army. */
import { FX_HALF, fxFromInt } from "../math/fixed";
import { getCombatPathing, ORDER_NONE, spawnCatalogUnit } from "../pathing/session";
import { SIM_TICK_HZ } from "../world/clock";
import { PROLOGUE_DEADLINE, PROLOGUE_RAIDS, type PrologueState } from "../world/hearthPrologue";
import { SiteKind, type EconomySession } from "../world/session";
import { enqueueCommand } from "../worldState";

const raiders = [
  ["clubman", "clubman", "clubman", "rock_slinger"],
  ["clubman", "clubman", "clubman", "clubman", "rock_slinger", "rock_slinger", "spiked_ram_cart"],
] as const;

/** The distant village works its own local deposits. It doesn't train an
 * extra army or start a skirmish director alongside the scheduled raids. */
function startVillage(session: EconomySession): void {
  const { world, siteKind } = session;
  const { buildings, entities: e, resourceSites: sites } = world;
  const workers: number[] = [];
  for (let i = 0; i < e.count; i++) if (e.alive[i] && e.owner[i] === 1) workers.push(i);
  const x = buildings.tileX[1]! + 2, y = buildings.tileY[1]! + 2;
  for (const kind of [SiteKind.Forage, SiteKind.Wood, SiteKind.RiverbankWater]) {
    let siteId = -1, distance = 10 ** 2;
    for (let i = 0; i < sites.count; i++) {
      if (!sites.alive[i] || siteKind[i] !== kind) continue;
      const d = (sites.tileX[i]! - x) ** 2 + (sites.tileY[i]! - y) ** 2;
      if (d < distance) { siteId = i; distance = d; }
    }
    if (siteId >= 0) enqueueCommand(world, {
      type: "gather", playerId: 1, tick: world.tick, siteId, entityIds: workers.splice(0, 2),
    });
  }
}

function enter(session: EconomySession, raid: number): number[] {
  const { map, registry, world } = session;
  const combat = getCombatPathing(world);
  const e = world.entities;
  const roster = raiders[raid]!;
  const band: number[] = [];
  const occupied = new Set<number>();
  for (let i = 0; i < e.count; i++) {
    if (e.alive[i]) occupied.add((e.posY[i]! >> 16) * map.width + (e.posX[i]! >> 16));
  }
  const x = map.width - 1, center = (map.height >> 1) + (raid === 0 ? -4 : 7);
  for (let k = 0; k < 2 * map.height && band.length < roster.length; k++) {
    const y = center + (k % 2 ? -(k + 1) / 2 : k / 2);
    if (!combat.grid.isWalkable(x, y, 1) || occupied.has(y * map.width + x)) continue;
    const contentId = roster[band.length]!;
    const slot = spawnCatalogUnit(combat, {
      owner: 1, contentId, x: fxFromInt(x) + FX_HALF, y: fxFromInt(y) + FX_HALF,
    });
    if (slot < 0) break;
    world.players.pop[1]! += registry.unitsById.get(contentId)!.pop;
    band.push(slot);
  }
  return band;
}

export function orderFirstWatch(session: EconomySession): void {
  const { world } = session;
  const state = session.prologue!;
  if (world.tick === 0) startVillage(session);
  const wave = state.bands.length;
  const arriving = world.tick + 1 === PROLOGUE_RAIDS[wave];
  if (arriving) state.bands.push(enter(session, wave));
  if (!arriving && world.tick % SIM_TICK_HZ) return;
  // Continue toward the known village after a detour around a palisade.
  // Never send a direct attack order to a hidden unit.
  const ids = state.bands.flat().filter(id => world.entities.orderType[id] === ORDER_NONE);
  if (ids.length) enqueueCommand(world, {
    type: "attackMove", playerId: 1, tick: world.tick, entityIds: ids,
    x: fxFromInt(world.buildings.tileX[0]! + 2), y: fxFromInt(world.buildings.tileY[0]! + 2),
  });
}

export function finishFirstWatchTick(session: EconomySession): void {
  const { world } = session;
  const { entities: e, buildings: b, players } = world;
  const state = session.prologue!;
  for (const band of state.bands) {
    for (let i = band.length - 1; i >= 0; i--) {
      const id = band[i]!;
      if (!e.alive[id] || e.owner[id] !== 1) band.splice(i, 1);
    }
  }
  // The original Hearth must still stand on the final tick, even if the
  // last attacker fell during the same exchange.
  const repelled = state.bands.length === PROLOGUE_RAIDS.length && state.bands.every(band => !band.length);
  if (!b.alive[0] || b.hp[0]! <= 0) session.winner = 1;
  else if (repelled || world.tick + 1 >= PROLOGUE_DEADLINE) session.winner = 0;
  if (session.winner >= 0) players.defeated[1 - session.winner] = 1;
}

export function copyPrologue({ bands, walls, ram }: PrologueState): PrologueState {
  return { bands: bands.map(band => band.slice()), walls, ram };
}

export function validPrologue(state: PrologueState, tick: number, capacity: number): boolean {
  return !!state && Number.isSafeInteger(state.walls) && state.walls >= 0 && typeof state.ram === "boolean" &&
    Array.isArray(state.bands) && state.bands.length === PROLOGUE_RAIDS.filter(t => t <= tick).length &&
    state.bands.every((band, i) => Array.isArray(band) && band.length <= raiders[i]!.length &&
      band.every(id => Number.isInteger(id) && id >= 0 && id < capacity)) &&
    new Set(state.bands.flat()).size === state.bands.flat().length;
}
