/**
 * Ages 7–12 air and naval simulation: Airfield hangars, bomber sorties,
 * helicopters, submerged submarines, Aegis sonar, and anti-air counters.
 * Gameplay numbers come from `/data/*.json`. Air units ignore land pathing;
 * naval hulls travel on water/ford tiles.
 */

import {
  fxDistSq,
  fxFromInt,
  fxFromJsonNumber,
  fxMul,
  type Fixed,
} from "../math/fixed";
import { fxRoundToInt, secondsFxToTicks } from "../pathing/fxUtil";
import { SIM_TICK_HZ } from "../world/clock";
import { Terrain, terrainAt } from "../world/tileMap";
import type { EconomySession } from "../world/session";
import { EntityFlag, despawnEntity, worldTileMap } from "../worldState";
import {
  bindModernSim,
  buildingCenterFx,
  buildingDefAtSlot,
  firstCombatAirAge,
  isBuildingComplete,
  moveTowardPoint,
  playerCivId,
  playerHasTech,
  requireModernSim,
  unitDefAtSlot,
  type ModernSimState,
} from "./powerGrid";

const ORDER_ATTACK = 2;

function optionalMatch(text: string, pattern: RegExp): number | undefined {
  const match = pattern.exec(text);
  const raw = match?.[1];
  if (raw === undefined) return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

export function hangarSlotsFor(session: EconomySession, playerId: number): number {
  const airfield = session.registry.buildingsById.get("airfield");
  if (airfield === undefined) throw new Error("buildings.json missing airfield");
  const base = optionalMatch(airfield.function, /(\d+)\s+hangar slots/i);
  if (base === undefined) throw new Error("airfield.function must declare hangar slots");
  const civId = playerCivId(session, playerId);
  const civ = session.registry.civilizations.find((row) => row.id === civId);
  if (civ !== undefined) {
    const perkSlots = optionalMatch(civ.signature_perk, /hold\s+(\d+)\s+aircraft slots instead of\s+(\d+)/i);
    if (perkSlots !== undefined) return perkSlots;
  }
  return base;
}

export function bomberSortieLimit(unitSpecial: readonly string[]): number {
  for (const line of unitSpecial) {
    const n = optionalMatch(line, /(?:after|Rearms after)\s+(\d+)\s+sorties/i) ?? optionalMatch(line, /(\d+)\s+sorties/i);
    if (n !== undefined) return n;
  }
  return 0;
}

export function sonarRangeFx(session: EconomySession): Fixed {
  const aegis = session.registry.unitsById.get("missile_destroyer");
  if (aegis === undefined) throw new Error("units.json missing missile_destroyer");
  for (const line of aegis.special_abilities) {
    const tiles = optionalMatch(line, /(\d+(?:\.\d+)?)t\s+Sonar/i);
    if (tiles !== undefined) return fxFromJsonNumber(tiles);
  }
  throw new Error("missile_destroyer missing Sonar range");
}

function isAirUnit(session: EconomySession, slot: number): boolean {
  return unitDefAtSlot(session, slot)?.armor_class === "air_unit";
}

function isNavalUnit(session: EconomySession, slot: number): boolean {
  return unitDefAtSlot(session, slot)?.armor_class === "naval_hull";
}

function isBomber(session: EconomySession, slot: number): boolean {
  const unit = unitDefAtSlot(session, slot);
  return unit?.upgrade_line === "air_bomber";
}

function isSub(session: EconomySession, slot: number): boolean {
  const unit = unitDefAtSlot(session, slot);
  return unit?.upgrade_line === "naval_submarine";
}

function isAegisOrSonar(session: EconomySession, slot: number): boolean {
  const unit = unitDefAtSlot(session, slot);
  if (unit === undefined) return false;
  return unit.special_abilities.some((line) => /Sonar/i.test(line));
}

function nearestAirfield(session: EconomySession, owner: number, x: Fixed, y: Fixed): number {
  let best = -1;
  let bestSq = -1n;
  const b = session.world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if (!isBuildingComplete(session, slot)) continue;
    if ((b.owner[slot] ?? 0) !== owner) continue;
    const def = buildingDefAtSlot(session, slot);
    if (def?.id !== "airfield") continue;
    const center = buildingCenterFx(session, slot);
    const dSq = fxDistSq(x, y, center.x, center.y);
    if (best < 0 || dSq < bestSq) {
      best = slot;
      bestSq = dSq;
    }
  }
  return best;
}

function assignHangars(session: EconomySession, state: ModernSimState): void {
  state.hangarUsed.fill(0);
  const e = session.world.entities;
  for (let slot = 0; slot < e.count; slot++) {
    if (e.alive[slot] !== 1) continue;
    if (!isAirUnit(session, slot)) continue;
    const owner = e.owner[slot] ?? 0;
    let home = state.airHome[slot] ?? -1;
    if (home < 0 || session.world.buildings.alive[home] !== 1) {
      home = nearestAirfield(session, owner, e.posX[slot] ?? 0, e.posY[slot] ?? 0);
      state.airHome[slot] = home;
    }
    if (home >= 0) {
      const cap = hangarSlotsFor(session, owner);
      if ((state.hangarUsed[home] ?? 0) >= cap) {
        const alt = nearestAirfield(session, owner, e.posX[slot] ?? 0, e.posY[slot] ?? 0);
        state.airHome[slot] = alt;
        home = alt;
      }
      if (home >= 0) state.hangarUsed[home] = (state.hangarUsed[home] ?? 0) + 1;
    }
  }
}

function applyAirDamage(session: EconomySession, attacker: number, target: number, targetIsBuilding: boolean): void {
  const unit = unitDefAtSlot(session, attacker);
  if (unit === undefined || unit.attack <= 0) return;
  let dmg = fxFromInt(unit.attack);
  if (targetIsBuilding) {
    const def = buildingDefAtSlot(session, target);
    if (def === undefined) return;
    dmg = fxMul(dmg, session.registry.damageMultiplierFx(unit.damage_class, def.armor_class));
    const b = session.world.buildings;
    b.hp[target] = (b.hp[target] ?? 0) - fxRoundToInt(dmg);
    if ((b.hp[target] ?? 0) <= 0) b.alive[target] = 0;
  } else {
    const victim = unitDefAtSlot(session, target);
    if (victim === undefined) return;
    dmg = fxMul(dmg, session.registry.damageMultiplierFx(unit.damage_class, victim.armor_class));
    session.world.entities.hp[target] = (session.world.entities.hp[target] ?? 0) - fxRoundToInt(dmg);
    if ((session.world.entities.hp[target] ?? 0) <= 0) despawnEntity(session.world, target);
  }
  session.world.entities.cooldown[attacker] = secondsFxToTicks(unit.attackCooldownFx, SIM_TICK_HZ);
}

function tryAirAttack(session: EconomySession, slot: number): boolean {
  const e = session.world.entities;
  const unit = unitDefAtSlot(session, slot);
  if (unit === undefined || unit.attack <= 0) return false;
  if ((e.cooldown[slot] ?? 0) > 0) return false;
  const target = e.orderTarget[slot] ?? -1;
  if (target < 0) return false;
  const rangeSq = BigInt(unit.rangeTilesFx) * BigInt(unit.rangeTilesFx);
  if (session.world.buildings.alive[target] === 1 && (e.orderType[slot] ?? 0) === ORDER_ATTACK) {
    const bx = fxFromInt(session.world.buildings.tileX[target] ?? 0);
    const by = fxFromInt(session.world.buildings.tileY[target] ?? 0);
    const dSq = fxDistSq(e.posX[slot] ?? 0, e.posY[slot] ?? 0, bx, by);
    if (dSq <= rangeSq) {
      applyAirDamage(session, slot, target, true);
      return true;
    }
  }
  if (session.world.entities.alive[target] === 1) {
    const dSq = fxDistSq(e.posX[slot] ?? 0, e.posY[slot] ?? 0, e.posX[target] ?? 0, e.posY[target] ?? 0);
    if (dSq <= rangeSq) {
      applyAirDamage(session, slot, target, false);
      return true;
    }
  }
  return false;
}

function shieldWallBlocks(session: EconomySession, x: Fixed, y: Fixed, owner: number): boolean {
  const b = session.world.buildings;
  const tx = Math.trunc((x | 0) / 65536);
  const ty = Math.trunc((y | 0) / 65536);
  for (let slot = 0; slot < b.count; slot++) {
    if (b.alive[slot] !== 1) continue;
    if ((b.owner[slot] ?? 0) === owner) continue;
    const def = buildingDefAtSlot(session, slot);
    if (def === undefined) continue;
    if (!/block(?:s)? air/i.test(def.function) && def.id !== "energy_wall") continue;
    if ((b.tileX[slot] ?? 0) === tx && (b.tileY[slot] ?? 0) === ty) return true;
  }
  return false;
}

/** Advance aircraft, hangar assignment, bomber rearm, helicopters, and AA infantry. */
export function stepAirUnits(session: EconomySession): void {
  const state = bindModernSim(session);
  assignHangars(session, state);
  const e = session.world.entities;
  for (let slot = 0; slot < e.count; slot++) {
    if (e.alive[slot] !== 1) continue;
    if (!isAirUnit(session, slot)) continue;
    if ((e.cooldown[slot] ?? 0) > 0) e.cooldown[slot] = (e.cooldown[slot] ?? 0) - 1;
    const unit = unitDefAtSlot(session, slot);
    if (unit === undefined) continue;
    const owner = e.owner[slot] ?? 0;

    if ((state.airRearmTicks[slot] ?? 0) > 0) {
      state.airRearmTicks[slot] = (state.airRearmTicks[slot] ?? 0) - 1;
      if ((state.airRearmTicks[slot] ?? 0) <= 0) {
        state.airSorties[slot] = 0;
        state.airReturning[slot] = 0;
      }
      continue;
    }

    const home = state.airHome[slot] ?? -1;
    if ((state.airReturning[slot] ?? 0) === 1 && home >= 0 && session.world.buildings.alive[home] === 1) {
      const center = buildingCenterFx(session, home);
      const arrived = moveTowardPoint(session.world, slot, center.x, center.y, unit.speedTilesFx);
      if (arrived) {
        state.airRearmTicks[slot] = secondsFxToTicks(unit.attackCooldownFx, SIM_TICK_HZ);
      }
      continue;
    }

    const destX = e.orderX[slot] ?? e.posX[slot] ?? 0;
    const destY = e.orderY[slot] ?? e.posY[slot] ?? 0;
    if (!shieldWallBlocks(session, destX, destY, owner)) {
      if ((e.orderType[slot] ?? 0) !== 0) {
        moveTowardPoint(session.world, slot, destX, destY, unit.speedTilesFx);
      }
    }

    const fired = tryAirAttack(session, slot);
    if (fired && isBomber(session, slot)) {
      const limit = bomberSortieLimit(unit.special_abilities);
      if (limit > 0) {
        state.airSorties[slot] = (state.airSorties[slot] ?? 0) + 1;
        e.stance[slot] = state.airSorties[slot] ?? 0;
        if ((state.airSorties[slot] ?? 0) >= limit) {
          state.airReturning[slot] = 1;
        }
      }
    }
  }

  fireInfantryAa(session);
}

function fireInfantryAa(session: EconomySession): void {
  const e = session.world.entities;
  const firstAir = firstCombatAirAge(session.registry);
  for (let slot = 0; slot < e.count; slot++) {
    if (e.alive[slot] !== 1) continue;
    const unit = unitDefAtSlot(session, slot);
    if (unit === undefined) continue;
    if (unit.damage_class !== "anti_air") continue;
    if (unit.armor_class === "air_unit" || unit.armor_class === "naval_hull") continue;
    if ((e.cooldown[slot] ?? 0) > 0) e.cooldown[slot] = (e.cooldown[slot] ?? 0) - 1;
    const owner = e.owner[slot] ?? 0;
    if ((session.world.players.age[owner] ?? 0) < firstAir) continue;
    if ((e.cooldown[slot] ?? 0) > 0) continue;
    let best = -1;
    let bestSq = BigInt(unit.rangeTilesFx) * BigInt(unit.rangeTilesFx) + 1n;
    for (let t = 0; t < e.count; t++) {
      if (e.alive[t] !== 1) continue;
      if ((e.owner[t] ?? 0) === owner) continue;
      const target = unitDefAtSlot(session, t);
      if (target?.armor_class !== "air_unit") continue;
      const dSq = fxDistSq(e.posX[slot] ?? 0, e.posY[slot] ?? 0, e.posX[t] ?? 0, e.posY[t] ?? 0);
      if (dSq <= BigInt(unit.rangeTilesFx) * BigInt(unit.rangeTilesFx) && dSq < bestSq) {
        best = t;
        bestSq = dSq;
      }
    }
    if (best < 0) continue;
    applyAirDamage(session, slot, best, false);
  }
}

function tileIsNavigableWater(session: EconomySession, x: Fixed, y: Fixed): boolean {
  const map = worldTileMap(session.world);
  const tx = Math.max(0, Math.trunc((x | 0) / 65536));
  const ty = Math.max(0, Math.trunc((y | 0) / 65536));
  if (tx >= map.width || ty >= map.height) return false;
  const terrain = terrainAt(map, tx, ty);
  return terrain === Terrain.Water || terrain === Terrain.Ford;
}

function revealSub(session: EconomySession, slot: number): void {
  session.world.entities.stateFlags[slot] = (session.world.entities.stateFlags[slot] ?? 0) & ~EntityFlag.Stealthed;
}

function cloakSub(session: EconomySession, slot: number): void {
  session.world.entities.stateFlags[slot] = (session.world.entities.stateFlags[slot] ?? 0) | EntityFlag.Stealthed;
}

/** Subs stay submerged until they fire or a Sonar source is in range. */
export function stepNavalUnits(session: EconomySession): void {
  const state = bindModernSim(session);
  const e = session.world.entities;
  const sonar = sonarRangeFx(session);
  const sonarSq = BigInt(sonar) * BigInt(sonar);

  for (let slot = 0; slot < e.count; slot++) {
    if (e.alive[slot] !== 1) continue;
    if (!isNavalUnit(session, slot)) continue;
    const unit = unitDefAtSlot(session, slot);
    if (unit === undefined) continue;
    const destX = e.orderX[slot] ?? e.posX[slot] ?? 0;
    const destY = e.orderY[slot] ?? e.posY[slot] ?? 0;
    if ((e.orderType[slot] ?? 0) !== 0 && tileIsNavigableWater(session, destX, destY)) {
      moveTowardPoint(session.world, slot, destX, destY, unit.speedTilesFx);
    }

    if (!isSub(session, slot)) continue;
    state.subMerged[slot] = 1;
    cloakSub(session, slot);
    if ((e.cooldown[slot] ?? 0) > 0) {
      revealSub(session, slot);
      state.subMerged[slot] = 0;
    }
    for (let other = 0; other < e.count; other++) {
      if (e.alive[other] !== 1) continue;
      if ((e.owner[other] ?? 0) === (e.owner[slot] ?? 0)) continue;
      if (!isAegisOrSonar(session, other) && unitDefAtSlot(session, other)?.id !== "sensor_drone") continue;
      const dSq = fxDistSq(e.posX[slot] ?? 0, e.posY[slot] ?? 0, e.posX[other] ?? 0, e.posY[other] ?? 0);
      const range = unitDefAtSlot(session, other)?.id === "missile_destroyer" ? sonar : unitDefAtSlot(session, other)?.visionTilesFx ?? sonar;
      if (dSq <= BigInt(range) * BigInt(range) || dSq <= sonarSq) {
        revealSub(session, slot);
        state.subMerged[slot] = 0;
        break;
      }
    }
  }
}

export function bomberSortiesRemaining(session: EconomySession, slot: number): number {
  const state = requireModernSim(session);
  const unit = unitDefAtSlot(session, slot);
  const limit = unit === undefined ? 0 : bomberSortieLimit(unit.special_abilities);
  return Math.max(0, limit - (state.airSorties[slot] ?? 0));
}

export function isSubmerged(session: EconomySession, slot: number): boolean {
  const state = requireModernSim(session);
  return (state.subMerged[slot] ?? 0) === 1;
}

export function airfieldHangarUsed(session: EconomySession, airfieldSlot: number): number {
  const state = requireModernSim(session);
  return state.hangarUsed[airfieldSlot] ?? 0;
}

export { playerHasTech };
