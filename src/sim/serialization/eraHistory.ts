/**
 * Later-era systems keep their own timers outside the legacy lockstep
 * columns. Retain them in local saves alongside the lobby rule clocks.
 * Only fields that differ from startup are copied, trimmed to the last
 * changed slot. No additional payload for the Hearth-only recordings.
 */
import { eraColumns, eraDefault, type Columns } from "../world/eraColumns";
import { getAntiquity, markEconomyAttached } from "../systems/morale";
import { bindModernSim } from "../systems/powerGrid";
import { getShieldRuntime } from "../systems/shieldAnchor";
import type { EconomySession } from "../world/session";

type Values = Record<string, number[]>;

export interface EraHistory {
  version: 1;
  tick: number;
  lastMercTick: number;
  shieldWinner: number;
  players: Values;
  units: Values;
  buildings: Values;
}

function columns(economy: EconomySession) {
  const { world } = economy;
  getAntiquity(world);
  bindModernSim(economy);
  return eraColumns(world);
}

function trimmed(table: Columns, count: number): Values {
  const saved: Values = {};
  for (const [key, data] of Object.entries(table)) {
    const blank = eraDefault(key);
    let end = count;
    while (end && data[end - 1] === blank) end--;
    if (end) saved[key] = Array.from(data.subarray(0, end));
  }
  return saved;
}

export function saveEraHistory(economy: EconomySession): EraHistory | undefined {
  const { world } = economy;
  if (!world.players.age.some(age => age > 1)) return undefined;
  const tables = columns(economy);
  return {
    version: 1,
    tick: world.tick,
    lastMercTick: getAntiquity(world).lastMercTick,
    shieldWinner: getShieldRuntime(world).winner,
    players: trimmed(tables.players, world.players.count),
    units: trimmed(tables.units, world.entities.count),
    buildings: trimmed(tables.buildings, world.buildings.count),
  };
}

function valid(table: Columns, values: Values, count: number): boolean {
  if (!values || typeof values !== "object" || Array.isArray(values)) return false;
  for (const [key, data] of Object.entries(values)) {
    if (!Object.hasOwn(table, key) || !Array.isArray(data) || data.length > count) return false;
    const byte = table[key] instanceof Uint8Array;
    for (const value of data) {
      if (!Number.isInteger(value) || (value | 0) !== value || (byte && (value < 0 || value > 255))) return false;
    }
  }
  return true;
}

/** Validate the script tables against the incoming counts before loading
 * the binary. No part of a corrupt save should reach the active battle. */
export function readableEraHistory(economy: EconomySession, saved: EraHistory, header: DataView): boolean {
  if (!saved || saved.version !== 1 || saved.tick !== header.getInt32(4, true)) return false;
  const units = header.getInt32(16, true), buildings = header.getInt32(20, true);
  const players = header.getInt32(28, true);
  if (units < 0 || units > economy.world.entities.capacity || buildings < 0 || buildings > economy.world.buildings.capacity ||
      !Number.isInteger(saved.shieldWinner) || saved.shieldWinner < -1 || saved.shieldWinner >= players ||
      !Number.isInteger(saved.lastMercTick) || saved.lastMercTick < -1 || saved.lastMercTick > saved.tick) return false;
  const tables = columns(economy);
  if (!valid(tables.players, saved.players, players) || !valid(tables.units, saved.units, units) ||
      !valid(tables.buildings, saved.buildings, buildings)) return false;
  const u = saved.units;
  return (u.focusOwner ?? []).every(id => id < players) &&
    (u.frontalHits ?? []).every(progress => progress < 100) &&
    (u.airHome ?? []).every(id => id >= -1 && id < buildings) &&
    (u.convertTarget ?? []).every(id => id >= -1 && id < units) &&
    (u.plantTarget ?? []).every((id, i) => id >= -1 && id < (u.plantIsBuilding?.[i] ? buildings : units)) &&
    (u.fuseTarget ?? []).every((id, i) => id >= -1 && id < (u.fuseIsBuilding?.[i] ? buildings : units));
}

function install(table: Columns, values?: Values): void {
  for (const [key, data] of Object.entries(table)) {
    data.fill(eraDefault(key));
    const saved = values?.[key];
    if (saved) data.set(saved);
  }
}

export function restoreEraHistory(economy: EconomySession, saved?: EraHistory): void {
  const { world } = economy;
  const tables = columns(economy);
  install(tables.players, saved?.players);
  install(tables.units, saved?.units);
  install(tables.buildings, saved?.buildings);
  getAntiquity(world).lastMercTick = saved?.lastMercTick ?? -1;
  getShieldRuntime(world).winner = saved?.shieldWinner ?? -1;
  markEconomyAttached(world, economy.researched);
}
