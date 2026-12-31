/** First Watch is a stand-alone Hearth prologue to Blood on the Ford.
 * The campaign chapter and normal skirmish modes retain their own rules. */
import type { DataRegistry } from "../data/registry";
import { defaultSkirmishLobbyConfig, type SkirmishLobbyConfig } from "../serialization/lobbySettings";
import { SIM_TICK_HZ } from "./clock";
import type { EconomySession } from "./session";

export const HEARTH_PROLOGUE = "hearth_prologue";
export const PROLOGUE_RAIDS = [150 * SIM_TICK_HZ, 270 * SIM_TICK_HZ] as const;
export const PROLOGUE_DEADLINE = 360 * SIM_TICK_HZ;
export const PROLOGUE_WATER = 60;
export const PROLOGUE_WALLS = 3;

export interface PrologueStatus {
  launched: number;
  repelled: number;
  remaining: number;
  nextTick?: number;
  deadline: number;
  hearthHp: number;
  hearthMax: number;
  water: number;
  walls: number;
  ram: boolean;
}

/** Living slots by raid, plus the optional achievements that must survive
 * the loss of a wall or ram. Water comes from the cumulative ledger. */
export interface PrologueState {
  bands: number[][];
  walls: number;
  ram: boolean;
}

export function prologueLobby(registry: DataRegistry): SkirmishLobbyConfig {
  const lobby = defaultSkirmishLobbyConfig(registry, 1);
  lobby.slots = lobby.slots.slice(0, 2);
  lobby.slots[0]!.civId = "civ_valen";
  lobby.slots[1]!.civId = "civ_khorvath";
  return {
    ...lobby, gameModeId: HEARTH_PROLOGUE, mapTypeId: "river_valley", mapSizeId: "tiny",
    startAge: 1, endAge: 1, diplomacy: false, tribute: false, calamities: false, wonders: false,
  };
}

export function prologueStatus(session: EconomySession, water: number): PrologueStatus | undefined {
  const state = session.prologue;
  if (!state) return;
  const { bands, walls, ram } = state;
  const b = session.world.buildings;
  const nextTick = PROLOGUE_RAIDS[bands.length];
  return {
    launched: bands.length,
    repelled: bands.filter(band => !band.length).length,
    remaining: bands.reduce((sum, band) => sum + band.length, 0),
    ...(nextTick === undefined ? {} : { nextTick }),
    deadline: PROLOGUE_DEADLINE,
    hearthHp: b.alive[0] ? b.hp[0]! : 0,
    hearthMax: b.hpMax[0]!,
    water, walls, ram,
  };
}
