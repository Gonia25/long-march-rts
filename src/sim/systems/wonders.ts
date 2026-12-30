/**
 * Wonder construction effects and victory countdowns for Ages 5–18.
 * Countdown length is parsed from `/data/modes.json` and wonder `function`
 * strings. Destroying a Wonder cancels its countdown.
 */

import { fxFromInt } from "../math/fixed";
import { secondsFxToTicks } from "../pathing/fxUtil";
import { SIM_TICK_HZ } from "../world/clock";
import type { EconomySession } from "../world/session";
import { wondersAllowed } from "../serialization/matchRules";
import {
  bindModernSim,
  buildingDefAtSlot,
  isBuildingComplete,
  requireModernSim,
} from "./powerGrid";

function optionalMatch(text: string, pattern: RegExp): number | undefined {
  const match = pattern.exec(text);
  const raw = match?.[1];
  if (raw === undefined) return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

export function wonderCountdownSeconds(session: EconomySession, wonderId: string): number {
  const wonder = session.registry.buildingsById.get(wonderId);
  if (wonder === undefined) throw new Error(`buildings.json missing ${wonderId}`);
  const fromWonder =
    optionalMatch(wonder.function, /(\d+)\s*-?\s*min(?:ute)?s?/i) ??
    optionalMatch(wonder.function, /(\d+)\s*-\s*minute/i);
  if (fromWonder !== undefined) return fromWonder * 60;
  const mode = session.registry.modes.game_modes.find((row) => row.id === "wonder_race");
  if (mode === undefined) throw new Error("modes.json missing wonder_race");
  if (wonderId === "wonder_singularity_core") {
    const singularity = optionalMatch(mode.description, /Singularity Core:\s*(\d+)\s*minutes/i);
    if (singularity === undefined) throw new Error("wonder_race missing Singularity Core minutes");
    return singularity * 60;
  }
  const minutes = optionalMatch(mode.description, /(\d+)\s*minutes/i);
  if (minutes === undefined) throw new Error("wonder_race missing countdown minutes");
  return minutes * 60;
}

export function wondersEnabled(session: EconomySession): boolean {
  const toggles = session.registry.modes.lobby_settings.toggles;
  const dataDefault =
    typeof toggles === "object" && toggles !== null && "wonders" in toggles
      ? (toggles as { wonders?: unknown }).wonders !== false
      : true;
  return dataDefault && wondersAllowed(session.world);
}

function applyWonderHpBonus(session: EconomySession, owner: number): void {
  const citadel = session.registry.buildingsById.get("wonder_iron_spire");
  if (citadel === undefined) return;
  const pct = optionalMatch(citadel.function, /\+(\d+)% HP/i);
  if (pct === undefined) return;
  const b = session.world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if (b.alive[slot] !== 1) continue;
    if ((b.owner[slot] ?? 0) !== owner) continue;
    const def = buildingDefAtSlot(session, slot);
    if (def === undefined) continue;
    if (def.category !== "defense") continue;
    const boosted = Math.trunc(((b.hpMax[slot] ?? def.hp) * (100 + pct)) / 100);
    if ((b.hpMax[slot] ?? 0) >= boosted) continue;
    const gained = boosted - (b.hpMax[slot] ?? 0);
    b.hpMax[slot] = boosted;
    b.hp[slot] = (b.hp[slot] ?? 0) + gained;
  }
}

function playerHasCompletedWonder(session: EconomySession, owner: number, wonderId: string): boolean {
  const b = session.world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if (!isBuildingComplete(session, slot)) continue;
    if ((b.owner[slot] ?? 0) !== owner) continue;
    if (buildingDefAtSlot(session, slot)?.id === wonderId) return true;
  }
  return false;
}

/** Arm completed Wonders, tick countdowns, cancel on destruction, award victory. */
export function stepWonders(session: EconomySession): void {
  const state = bindModernSim(session);
  if (!wondersEnabled(session)) return;
  const b = session.world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    const def = buildingDefAtSlot(session, slot);
    const isWonder = def?.category === "wonder";
    if (!isWonder) continue;
    const alive = b.alive[slot] === 1 && (b.hp[slot] ?? 0) > 0;
    if (!alive) {
      state.wonderArmed[slot] = 0;
      state.wonderTicks[slot] = 0;
      continue;
    }
    if (!isBuildingComplete(session, slot)) continue;
    const owner = b.owner[slot] ?? 0;
    if ((state.wonderArmed[slot] ?? 0) !== 1) {
      const seconds = wonderCountdownSeconds(session, def.id);
      state.wonderTicks[slot] = secondsFxToTicks(fxFromInt(seconds), SIM_TICK_HZ);
      state.wonderArmed[slot] = 1;
      if (def.id === "wonder_iron_spire") applyWonderHpBonus(session, owner);
    }
    state.wonderTicks[slot] = (state.wonderTicks[slot] ?? 0) - 1;
    if ((state.wonderTicks[slot] ?? 0) <= 0) {
      session.winner = owner;
      session.world.match.winner = owner;
    }
  }

  for (let p = 0; p < session.world.players.count; p++) {
    if (playerHasCompletedWonder(session, p, "wonder_world_observatory")) {
      const radar = state.radarRangeFx[p] ?? state.config.radarRangeFx;
      state.radarRangeFx[p] = radar * 2;
    }
  }
}

export function wonderCountdownRemainingTicks(session: EconomySession, wonderSlot: number): number {
  const state = requireModernSim(session);
  if ((state.wonderArmed[wonderSlot] ?? 0) !== 1) return 0;
  return state.wonderTicks[wonderSlot] ?? 0;
}

export function wonderGatherBonusPct(session: EconomySession, playerId: number, resourceId: string): number {
  if (!playerHasCompletedWonder(session, playerId, "wonder_grand_aqueduct")) return 0;
  const wonder = session.registry.buildingsById.get("wonder_grand_aqueduct");
  if (wonder === undefined) return 0;
  if (resourceId !== "food" && resourceId !== "water") return 0;
  return optionalMatch(wonder.function, /\+(\d+)% Water & Food/i) ?? optionalMatch(wonder.function, /\+(\d+)%/) ?? 0;
}
