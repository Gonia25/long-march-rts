/**
 * Air and naval simulation: Airfield hangars, bomber sorties,
 * helicopters, submerged submarines, Aegis sonar, and anti-air counters.
 * Gameplay numbers come from `/data/*.json`. Air units ignore land pathing;
 * naval hulls travel on water/ford tiles.
 */

import { recordContact } from "../world/visibleContacts";
import { recordFieldAction } from "../world/fieldEvents";
import {
  fxAtan2,
  fxFromInt,
  fxFromJsonNumber,
  fxMul,
  type Fixed,
} from "../math/fixed";
import { fxRoundToInt, secondsFxToTicks } from "../pathing/fxUtil";
import { SIM_TICK_HZ } from "../world/clock";
import type { MercenaryDef, UnitDef } from "../data/schema";
import { airRoutes, moveTowardPoint, waterRoutes } from "../pathing/domainRoutes";
import type { NavGrid } from "../pathing/navgrid";
import { regionAt } from "../pathing/regions";
import { buildingBox, nearestWall, navigableWater } from "../pathing/perimeter";
import {
  markCombat, ORDER_ATTACK, ORDER_ATTACK_MOVE, ORDER_PATROL, reversePatrol, ORDER_HOLD, ORDER_MOVE, ORDER_NONE,
  ORDER_PERSIST_MOVE, STANCE_HOLD, STANCE_STAND_GROUND, TARGET_BUILDING, TARGET_NONE,
  TARGET_UNIT, tryGetCombatPathing,
} from "../pathing/session";
import { arePlayersHostile, usesCorrectedGameplayRules } from "../serialization/matchRules";
import { parseFootprint } from "../world/dataAccess";
import { concealedFrom } from "../world/visibility";
import { NavalOrder } from "../world/navalOrders";
import { Terrain } from "../world/tileMap";
import { resolveLoss } from "./casualties";
import { refreshFishingRoute, refreshFerryLanding, pendingBoardingParties, refreshBoardingRendezvous } from "./ferries";
import { applyHeroShield, commanderContact, commandMultiplier } from "./commanders";
import { damageAfterDome } from "./shieldAnchor";
import { heroSpeedFactorFx } from "./heroes";
import { mercenarySpeedFactorFx } from "./mercenaries";
import type { EconomySession } from "../world/session";
import { EntityFlag, type SimWorld } from "../worldState";
import {
  bindModernSim,
  buildingCenterFx,
  buildingDefAtSlot,
  firstCombatAirAge,
  isBuildingComplete,
  troopAt,
  playerCivId,
  playerHasTech,
  requireModernSim,
  unitDefAtSlot,
  type ModernSimState,
} from "./powerGrid";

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

type Troop = UnitDef | MercenaryDef;
interface Target { id: number; building: boolean; x: Fixed; y: Fixed }

function isAirUnit(session: EconomySession, slot: number): boolean {
  return troopAt(session, slot)?.armor_class === "air_unit";
}

function assignHangar(
  session: EconomySession, state: ModernSimState, slot: number, cap: number, routes:()=>NavGrid|null,
): number {
  const { entities: e, buildings: b, match:m } = session.world;
  const owner = e.owner[slot]!;
  // Only an actual returning aircraft needs a reachable service slot.
  // Normal flights keep their ordinary hangar assignments, and no grid
  // is built merely to enumerate idle parked aircraft.
  const grid=state.airReturning[slot] && !state.airRearmTicks[slot] && !m.stunTicks[slot] ? routes() : null;
  const region=grid && regionAt(grid,owner,e.posX[slot]!>>16,e.posY[slot]!>>16);
  const reachable=(id:number)=>{
    if(!grid || !region)return true;
    const center=buildingCenterFx(session,id);
    const x=center.x>>16,y=center.y>>16;
    return grid.inBounds(x,y) && region.labels[grid.index(x,y)]===region.tag;
  };
  const available = (id: number) => id >= 0 && b.owner[id] === owner && state.hangarUsed[id]! < cap &&
    buildingDefAtSlot(session, id)?.id === "airfield" && isBuildingComplete(session, id) && reachable(id);
  let home = state.airHome[slot]!;
  if (!available(home)) {
    home = -1;
    let best = Infinity;
    for (let i = 0; i < b.count; i++) {
      if (!available(i)) continue;
      const center = buildingCenterFx(session, i);
      const d = (center.x - e.posX[slot]!) ** 2 + (center.y - e.posY[slot]!) ** 2;
      if (d >= best) continue;
      home = i;
      best = d;
    }
    state.airHome[slot] = home;
    state.airRearmTicks[slot] = 0;
  }
  if (home >= 0) state.hangarUsed[home] = state.hangarUsed[home]! + 1;
  return home;
}

/** Building and unit ids share the same number space. An explicit kind
 * must never fall through to an unrelated occupant of the other table.
 * A persistent order headed into fog only knows its last visible point. */
function targetFor(session: EconomySession, slot: number): Target | undefined {
  const { world } = session;
  const { entities: e, buildings: b, match: m } = world;
  const order = e.orderType[slot]!;
  const id = e.orderTarget[slot]!;
  if (id < 0 || order === ORDER_MOVE || order === ORDER_PERSIST_MOVE || order >= 10) return;
  const owner = e.owner[slot]!, kind = m.targetKind[slot]!;
  // Old standalone orders did not encode a kind. Only infer one when a
  // hostile target exists, preferring a live unit to a friendly building.
  const untyped = kind === TARGET_NONE && order === ORDER_ATTACK;
  if ((kind === TARGET_UNIT || untyped) && e.alive[id] && arePlayersHostile(world, owner, e.owner[id]!)) {
    if (concealedFrom(world, owner, id)) return;
    return { id, building: false, x: e.posX[id]!, y: e.posY[id]! };
  }
  if ((kind !== TARGET_BUILDING && !untyped) || !b.alive[id] || !arePlayersHostile(world, owner, b.owner[id]!)) return;
  const def = buildingDefAtSlot(session, id);
  if (!def) return;
  const { w, h } = parseFootprint(def.footprint);
  const wall = nearestWall(buildingBox(world, id, w, h), e.posX[slot]!, e.posY[slot]!);
  return { id, building: true, ...wall };
}

function inRange(world: SimWorld, slot: number, target: Target, range: Fixed): boolean {
  const e = world.entities;
  return (target.x - e.posX[slot]!) ** 2 + (target.y - e.posY[slot]!) ** 2 <= range ** 2;
}

function movementSpeed(world: SimWorld, slot: number, unit: Troop): Fixed {
  const combat = tryGetCombatPathing(world);
  if (!combat) return unit.speedTilesFx;
  let speed = combat.statsForSlot(slot)?.speedFx ?? unit.speedTilesFx;
  speed = fxMul(speed, heroSpeedFactorFx(world, slot));
  if ("tier" in unit) speed = fxMul(speed, mercenarySpeedFactorFx(world, slot));
  return speed;
}

/** Route normal orders, attack marches, pursuit and lost-contact orders
 * identically in each domain. Only the traversable cells differ. */
function followOrder(
  world: SimWorld, slot: number, unit: Troop, target: Target | undefined, grid: () => NavGrid | null,
): void {
  const { entities: e, match: m } = world;
  const order = e.orderType[slot]!;
  if (order === ORDER_HOLD || e.stance[slot] === STANCE_HOLD || e.stance[slot] === STANCE_STAND_GROUND) return;
  const working = order === NavalOrder.Land || order === NavalOrder.Fishing || order === NavalOrder.FishDropoff;
  if (working && e.posX[slot] === e.orderX[slot] && e.posY[slot] === e.orderY[slot]) {
    // A foundation may have covered a formerly valid exact destination.
    // Avoid rebuilding water routes for stationary boats unless blocked.
    if(navigableWater(world,(e.posY[slot]!>>16)*m.mapWidth+(e.posX[slot]!>>16)))return;
  }
  if (target ? inRange(world, slot, target, tryGetCombatPathing(world)?.statsForSlot(slot)?.rangeFx ?? unit.rangeTilesFx) :
      !working && order !== ORDER_MOVE && order !== ORDER_ATTACK_MOVE && order!==ORDER_PATROL && order !== ORDER_PERSIST_MOVE) return;
  const speed = movementSpeed(world, slot, unit);
  const arrived = moveTowardPoint(world, slot, target?.x ?? e.orderX[slot]!, target?.y ?? e.orderY[slot]!, speed, grid());
  if (!arrived || target) return;
  if (working && e.posX[slot] === e.orderX[slot] && e.posY[slot] === e.orderY[slot]) {
    // A foundation may have covered a formerly valid exact destination.
    // Avoid rebuilding water routes for stationary boats unless blocked.
    if(navigableWater(world,(e.posY[slot]!>>16)*m.mapWidth+(e.posX[slot]!>>16)))return;
  }
  if(order===ORDER_PATROL){
    const noProgress=(e.posX[slot]!-m.corridorX[slot]!)**2+(e.posY[slot]!-m.corridorY[slot]!)**2<(fxFromInt(1)/2)**2;
    reversePatrol(world,slot,e.orderX[slot]!,e.orderY[slot]!,noProgress);
    return;
  }
  m.formationCell[slot] = -1;
  e.orderTarget[slot] = -1;
  m.targetKind[slot] = TARGET_NONE;
  // Maps have no separate shoal site. An explicit water move starts
  // fishing when the boat actually reaches the chosen open-water tile.
  if (order === ORDER_MOVE && unit.upgrade_line === "naval_eco" &&
      e.posX[slot] === e.orderX[slot] && e.posY[slot] === e.orderY[slot] &&
      m.tiles[(e.posY[slot]! >> 16) * m.mapWidth + (e.posX[slot]! >> 16)] === Terrain.Water) {
    e.orderType[slot] = NavalOrder.Fishing;
    m.lastSiteX[slot] = e.posX[slot]!;
    m.lastSiteY[slot] = e.posY[slot]!;
  } else if (order === ORDER_PERSIST_MOVE) {
    e.orderType[slot] = ORDER_HOLD;
    e.stance[slot] = 0;
    m.persistHold[slot] = 1;
  } else {
    e.orderType[slot] = ORDER_NONE;
    e.stateFlags[slot] = e.stateFlags[slot]! | EntityFlag.Idle;
  }
}

function applyAirDamage(session: EconomySession, attacker: number, unit: Troop, target: Target): void {
  const { world, registry } = session;
  const { id, building } = target;
  const { entities: e } = world;
  const victim = building ? buildingDefAtSlot(session, id) : troopAt(session, id);
  if (!victim) return;
  const combat = tryGetCombatPathing(world);
  const from = combat?.statsForSlot(attacker);
  const to = building ? combat?.buildingStats(id) : combat?.statsForSlot(id);
  let matrix = registry.damageMultiplierFx(unit.damage_class, victim.armor_class);
  if (combat && from && to) matrix = commandMultiplier(combat, attacker, id, from, to, matrix);
  let damage = fxRoundToInt(fxMul(fxFromInt(from?.attack ?? unit.attack), matrix));
  if (combat && !building) {
    damage = applyHeroShield(world, id, damage, unit.id);
    damage = commanderContact(combat, attacker, id, damage);
  }
  const table = building ? world.buildings : e;
  const applied=damageAfterDome(world, attacker, id, building, damage);
  table.hp[id] = table.hp[id]! - applied;
  if (applied>0) recordContact(world,attacker,building ? ~id : id);
  if (unit.id === "stealth_bomber") {
    e.stateFlags[attacker] = e.stateFlags[attacker]! & ~EntityFlag.Stealthed;
    world.match.revealed[attacker] = 1;
  }
  if (combat) {
    markCombat(combat, attacker);
    if (!building) markCombat(combat, id);
  }
  const dx = target.x - e.posX[attacker]!, dy = target.y - e.posY[attacker]!;
  if (dx || dy) e.facing[attacker] = fxAtan2(dy, dx);
  if (table.hp[id]! <= 0) resolveLoss(world, id, building);
  e.cooldown[attacker] = secondsFxToTicks(unit.attackCooldownFx, SIM_TICK_HZ);
  if (unit.armor_class === "light_machine" || unit.armor_class === "heavy_armor") recordFieldAction(world,attacker,"fire");
}

/** Advance aircraft, hangar assignment, bomber rearm, helicopters, and AA infantry. */
export function stepAirUnits(session: EconomySession): void {
  const state = bindModernSim(session);
  const { world } = session;
  const { entities: e, match: m } = world;
  let sky: NavGrid | null | undefined;
  const routes = () => sky === undefined ? (sky = airRoutes(session)) : sky;
  state.hangarUsed.fill(0, 0, world.buildings.count);
  const capacity: number[] = [];
  for (let slot = 0; slot < e.count; slot++) {
    if (!e.alive[slot] || world.players.defeated[e.owner[slot]!]) continue;
    const unit = troopAt(session, slot);
    if (unit?.armor_class !== "air_unit") continue;
    const owner = e.owner[slot]!;
    const home = "building_id" in unit && unit.building_id === "airfield"
      ? assignHangar(session, state, slot, capacity[owner] ??= hangarSlotsFor(session, owner),routes) : -1;
    if (e.cooldown[slot]) e.cooldown[slot] = e.cooldown[slot]! - 1;
    if (m.stunTicks[slot]! > 0) {
      m.stunTicks[slot] = m.stunTicks[slot]! - 1;
      continue;
    }
    if (state.airRearmTicks[slot]! > 0) {
      state.airRearmTicks[slot] = state.airRearmTicks[slot]! - 1;
      if (!state.airRearmTicks[slot]) {
        state.airSorties[slot] = 0;
        state.airReturning[slot] = 0;
        if (unit.id === "stealth_bomber") {
          e.stateFlags[slot] = e.stateFlags[slot]! | EntityFlag.Stealthed;
          m.revealed[slot] = 0;
        }
      }
      continue;
    }
    if (state.airReturning[slot] && home >= 0) {
      const center = buildingCenterFx(session, home);
      if (moveTowardPoint(world, slot, center.x, center.y, movementSpeed(world, slot, unit), routes()) &&
          e.posX[slot] === center.x && e.posY[slot] === center.y) {
        state.airRearmTicks[slot] = secondsFxToTicks(unit.attackCooldownFx, SIM_TICK_HZ);
      }
      continue;
    }
    const target = targetFor(session, slot);
    followOrder(world, slot, unit, target, routes);
    if (state.airReturning[slot] || !target || unit.attack <= 0 || e.cooldown[slot] ||
        !inRange(world, slot, target, tryGetCombatPathing(world)?.statsForSlot(slot)?.rangeFx ?? unit.rangeTilesFx)) continue;
    applyAirDamage(session, slot, unit, target);
    if (unit.upgrade_line === "air_bomber" && "special_abilities" in unit) {
      const limit = bomberSortieLimit(unit.special_abilities);
      if (limit > 0) {
        state.airSorties[slot] = state.airSorties[slot]! + 1;
        if (state.airSorties[slot]! >= limit) state.airReturning[slot] = 1;
      }
    }
  }
  fireInfantryAa(session);
}

function fireInfantryAa(session: EconomySession): void {
  const e = session.world.entities;
  const firstAir = firstCombatAirAge(session.registry);
  // One ascending target list for the whole tick. No aircraft are spawned
  // during this pass, but earlier hits can still remove a viable target.
  let aircraft: number[] | undefined;
  for (let slot = 0; slot < e.count; slot++) {
    if (e.alive[slot] !== 1 || session.world.players.defeated[e.owner[slot]!]) continue;
    const unit = unitDefAtSlot(session, slot);
    if (unit === undefined) continue;
    if (unit.damage_class !== "anti_air") continue;
    if (unit.armor_class === "air_unit" || unit.armor_class === "naval_hull") continue;
    if ((e.cooldown[slot] ?? 0) > 0) e.cooldown[slot] = (e.cooldown[slot] ?? 0) - 1;
    const owner = e.owner[slot] ?? 0;
    if ((session.world.players.age[owner] ?? 0) < firstAir) continue;
    if ((e.cooldown[slot] ?? 0) > 0 || session.world.match.stunTicks[slot]) continue;
    const range = tryGetCombatPathing(session.world)?.statsForSlot(slot)?.rangeFx ?? unit.rangeTilesFx;
    const requested = targetFor(session, slot);
    if (requested && !requested.building && isAirUnit(session, requested.id) &&
        inRange(session.world, slot, requested, range)) {
      applyAirDamage(session, slot, unit, requested);
      continue;
    }
    let best = -1;
    if (!aircraft) {
      aircraft = [];
      for (let t = 0; t < e.count; t++) {
        if (e.alive[t] && isAirUnit(session, t)) aircraft.push(t);
      }
    }
    // The largest map is 256 tiles. Even the squared diagonal in 16.16
    // coordinates is an exact integer in Number.
    let bestSq = range ** 2 + 1;
    for (const t of aircraft) {
      if (!e.alive[t] || !arePlayersHostile(session.world, owner, e.owner[t]!) || concealedFrom(session.world, owner, t)) continue;
      const dx = e.posX[slot]! - e.posX[t]!, dy = e.posY[slot]! - e.posY[t]!;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestSq) {
        best = t;
        bestSq = dSq;
      }
    }
    if (best < 0) continue;
    applyAirDamage(session, slot, unit, { id: best, building: false, x: e.posX[best]!, y: e.posY[best]! });
  }
}

/** Sonar ranges are defined by each ship, not by a universal default. */
function detectors(session: EconomySession): { id: number; radiusSq: number }[] {
  const e = session.world.entities;
  const sources = [];
  for (let id = 0; id < e.count; id++) {
    if (!e.alive[id]) continue;
    const unit = unitDefAtSlot(session, id);
    if (!unit) continue;
    if (unit.id === "sensor_drone") sources.push({ id, radiusSq: unit.visionTilesFx ** 2 });
    else if (unit.armor_class === "naval_hull") {
      for (const line of unit.special_abilities) {
        const radius = optionalMatch(line, /(\d+(?:\.\d+)?)t\s+Sonar/i);
        if (radius !== undefined) sources.push({ id, radiusSq: fxFromJsonNumber(radius) ** 2 });
      }
    }
  }
  return sources;
}

/** Subs stay submerged until they fire or a Sonar source is in range. */
export function stepNavalUnits(session: EconomySession): void {
  const state = bindModernSim(session);
  const { world } = session;
  const { entities: e, match: m } = world;
  let water: NavGrid | undefined;
  const routes = () => water ??= waterRoutes(world);
  let sonar: ReturnType<typeof detectors> | undefined;
  const corrected=usesCorrectedGameplayRules(world);
  const parties=corrected?pendingBoardingParties(world):undefined;
  for (let slot = 0; slot < e.count; slot++) {
    if (!e.alive[slot]) continue;
    const unit = unitDefAtSlot(session, slot);
    if (unit?.armor_class !== "naval_hull") continue;
    const party=parties?.get(slot);
    const recovering=party && refreshBoardingRendezvous(session,slot,party,routes());
    if (m.stunTicks[slot]! > 0) m.stunTicks[slot] = m.stunTicks[slot]! - 1;
    else {
      const order=e.orderType[slot]!;
      const stationaryFishing=order===NavalOrder.Fishing && e.posX[slot]===e.orderX[slot] && e.posY[slot]===e.orderY[slot] &&
        m.tiles[(e.posY[slot]!>>16)*m.mapWidth+(e.posX[slot]!>>16)]===Terrain.Water &&
        !m.occupied[(e.posY[slot]!>>16)*m.mapWidth+(e.posX[slot]!>>16)];
      if(corrected && order===NavalOrder.Land)refreshFerryLanding(session,slot,routes());
      if(order===NavalOrder.FishDropoff || (order===NavalOrder.Fishing && !stationaryFishing))refreshFishingRoute(session,slot,routes());
      followOrder(world, slot, unit, targetFor(session, slot), routes);
      if(recovering && party)refreshBoardingRendezvous(session,slot,party,routes());
    }
    if (unit.upgrade_line !== "naval_submarine") continue;
    sonar ??= detectors(session);
    let revealed = !!e.cooldown[slot];
    for (const { id, radiusSq } of sonar) {
      if (revealed) break;
      if (!arePlayersHostile(world, e.owner[slot]!, e.owner[id]!)) continue;
      const dx = e.posX[slot]! - e.posX[id]!, dy = e.posY[slot]! - e.posY[id]!;
      if (dx * dx + dy * dy <= radiusSq) revealed = true;
    }
    state.subMerged[slot] = revealed ? 0 : 1;
    e.stateFlags[slot] = revealed ? e.stateFlags[slot]! & ~EntityFlag.Stealthed : e.stateFlags[slot]! | EntityFlag.Stealthed;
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
