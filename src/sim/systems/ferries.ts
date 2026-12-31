/**
 * Naval logistics uses the existing orders, fixed-point cargo fields and
 * real map. Both ends of a crossing must be reachable. A passenger keeps
 * its slot and population allocation, but takes no part in ground systems.
 */
import type { UnitDef } from "../data/schema";
import { fxDiv, fxFromInt, fxFromJsonNumber, fxMul, type Fixed } from "../math/fixed";
import { tileCenter, tileOf } from "../pathing/avoidance";
import { waterRoutes } from "../pathing/domainRoutes";
import type { NavGrid } from "../pathing/navgrid";
import { openTile } from "../pathing/perimeter";
import { regionAt } from "../pathing/regions";
import { getCombatPathing, ORDER_MOVE, ORDER_NONE, TARGET_NONE } from "../pathing/session";
import type { EmbarkCommand, LandCommand } from "../types";
import { SIM_TICK_HZ } from "../world/clock";
import { parseFootprint, resourceIndexOf } from "../world/dataAccess";
import { embarked, loadingPlan, NavalOrder, seatCost, type LoadingPlan } from "../world/navalOrders";
import { addStock, SiteKind, type EconomySession } from "../world/session";
import { Terrain } from "../world/tileMap";
import { EntityFlag, type SimWorld } from "../worldState";
import { forgetTarget } from "./casualties";
import { reportOrderResult } from "./eraActions";
import { computeDeliveredLoad, gatherRateFx, releaseSite } from "./gather";
import { tryGetAntiquity } from "./morale";
import { troopAt, unitDefAtSlot } from "./powerGrid";

const sides = [[0, -1], [-1, 0], [1, 0], [0, 1]] as const;

export function transportCapacity(session: EconomySession, transport: number): number {
  return loadingPlan(unitDefAtSlot(session, transport))?.capacity ?? 0;
}

export function cargoCount(session: EconomySession, transport: number): number {
  const e = session.world.entities;
  let count = 0;
  for (let i = 0; i < e.count; i++) if (embarked(e, i) && e.orderTarget[i] === transport) count++;
  return count;
}

function notice(world: SimWorld, owner: number, text: string): void {
  if (owner === 0) reportOrderResult(world, text);
}

function order(world: SimWorld, id: number, kind: number, x: Fixed, y: Fixed, target = -1): void {
  const { entities: e, match: m } = world;
  e.orderType[id] = kind;
  e.orderTarget[id] = target;
  e.orderX[id] = x;
  e.orderY[id] = y;
  e.stance[id] = 0;
  e.stateFlags[id] = kind === ORDER_NONE ? e.stateFlags[id]! | EntityFlag.Idle : e.stateFlags[id]! & ~EntityFlag.Idle;
  m.formationCell[id] = -1;
  m.targetKind[id] = TARGET_NONE;
  m.persistHold[id] = 0;
}

function stop(world: SimWorld, id: number): void {
  order(world, id, ORDER_NONE, world.entities.posX[id]!, world.entities.posY[id]!);
}

/** Search pairs of edge-adjacent ground and water tiles. Prioritize the
 * hull for boarding, the player's requested shore for disembarkation. */
function crossing(session: EconomySession, ship: number, x: number, y: number, land: boolean) {
  const { world } = session;
  const e = world.entities, owner = e.owner[ship]!;
  const sx = tileOf(e.posX[ship]!), sy = tileOf(e.posY[ship]!);
  const grid = getCombatPathing(world).grid;
  grid.syncFromTileMap(session.map);
  const wet = regionAt(waterRoutes(world), owner, sx, sy);
  const dry = regionAt(grid, owner, x, y);
  if (!wet || !dry) return;
  const { width, height } = grid;
  let best: { shoreX: number; shoreY: number; waterX: number; waterY: number } | undefined;
  let first = Infinity, second = Infinity;
  for (let i = 0; i < wet.labels.length; i++) {
    if (wet.labels[i] !== wet.tag) continue;
    const wx = i % width, wy = Math.floor(i / width);
    const boatDistance = (wx - sx) ** 2 + (wy - sy) ** 2;
    if (!land && boatDistance > first) continue;
    for (const [dx, dy] of sides) {
      const tx = wx + dx, ty = wy + dy;
      if (tx < 0 || ty < 0 || tx >= width || ty >= height || dry.labels[ty * width + tx] !== dry.tag ||
          !openTile(world, tx, ty)) continue;
      const walkDistance = (tx - x) ** 2 + (ty - y) ** 2;
      const primary = land ? walkDistance : boatDistance;
      const secondary = land ? boatDistance : walkDistance;
      if (primary > first || (primary === first && secondary >= second)) continue;
      first = primary;
      second = secondary;
      best = { shoreX: tx, shoreY: ty, waterX: wx, waterY: wy };
    }
  }
  return best && { ...best, dry };
}

/** A second boarding order must use the still-valid rendezvous of a
 * party already walking to this ferry. Changing shores would otherwise
 * silently cancel those passengers in tryBoard(). This needs no extra
 * queue or save field: the pending passenger and ship orders are enough. */
function pendingCrossing(session: EconomySession, ship: number, passenger: number): ReturnType<typeof crossing> {
  const { world } = session;
  const e = world.entities, owner = e.owner[ship]!;
  const shoreX = tileOf(e.orderX[passenger]!), shoreY = tileOf(e.orderY[passenger]!);
  const waterX = tileOf(e.orderX[ship]!), waterY = tileOf(e.orderY[ship]!);
  if ((e.orderType[ship] !== ORDER_MOVE && (e.orderType[ship] !== ORDER_NONE ||
      e.posX[ship] !== e.orderX[ship] || e.posY[ship] !== e.orderY[ship])) ||
      Math.abs(waterX - shoreX) + Math.abs(waterY - shoreY) !== 1 ||
      !openTile(world, shoreX, shoreY)) return;
  const grid = getCombatPathing(world).grid;
  grid.syncFromTileMap(session.map);
  const dry = regionAt(grid, owner, shoreX, shoreY);
  const water = waterRoutes(world);
  const wet = regionAt(water, owner, tileOf(e.posX[ship]!), tileOf(e.posY[ship]!));
  if (!dry || !wet || !water.inBounds(waterX, waterY) || wet.labels[water.index(waterX, waterY)] !== wet.tag) return;
  return { shoreX, shoreY, waterX, waterY, dry };
}

function embark(session: EconomySession, cmd: EmbarkCommand, plan: LoadingPlan): void {
  const { world } = session;
  const { entities: e, match: m } = world;
  const { transport, playerId } = cmd;
  let remaining = plan.credits;
  let pending = -1;
  for (let i = 0; i < e.count; i++) {
    if (e.orderTarget[i] === transport && (embarked(e, i) || (e.alive[i] && e.orderType[i] === NavalOrder.Embark))) {
      remaining -= seatCost(plan, troopAt(session, i));
      if (pending < 0 && e.alive[i] && e.owner[i] === playerId && e.orderType[i] === NavalOrder.Embark) pending = i;
    }
  }
  let spot = pending < 0 ? undefined : pendingCrossing(session, transport, pending);
  const reservedRendezvous = spot !== undefined;
  let rejected: Set<number> | undefined;
  let assigned = 0;
  for (const id of new Set(cmd.entityIds)) {
    if (remaining < plan.tankLimit) break;
    if (!e.alive[id] || e.owner[id] !== playerId || id === transport ||
        (e.orderType[id] === NavalOrder.Embark && e.orderTarget[id] === transport)) continue;
    const seats = seatCost(plan, troopAt(session, id));
    if (seats > remaining) continue;
    const x = tileOf(e.posX[id]!), y = tileOf(e.posY[id]!);
    if (!spot) {
      // A whole selected army can be on the wrong side of a sealed
      // channel. Search the coastline once per ground component.
      const grid = getCombatPathing(world).grid;
      if (rejected?.has(regionAt(grid, playerId, x, y)?.tag ?? 0)) continue;
      spot = crossing(session, transport, x, y, false);
      if (!spot) {
        (rejected ??= new Set()).add(regionAt(grid, playerId, x, y)?.tag ?? 0);
        continue;
      }
    }
    if (spot.dry.labels[y * m.mapWidth + x] !== spot.dry.tag) continue;
    releaseSite(session, id);
    m.buildTarget[id] = m.dropoffSlot[id] = -1;
    order(world, id, NavalOrder.Embark, tileCenter(spot.shoreX), tileCenter(spot.shoreY), transport);
    assigned++;
    remaining -= seats;
  }
  if (!spot || !assigned) {
    notice(world, playerId, remaining < plan.tankLimit ? "Transport full" : reservedRendezvous ?
      "Ferry already boarding on another shore" : "Choose ground units on a reachable shore");
    return;
  }
  if (!reservedRendezvous) order(world, transport, ORDER_MOVE, tileCenter(spot.waterX), tileCenter(spot.waterY));
  notice(world, playerId, "Boarding " + assigned + (assigned === 1 ? " unit" : " units"));
}

function land(session: EconomySession, cmd: LandCommand): void {
  const { world } = session;
  const { transport, playerId } = cmd;
  if (!cargoCount(session, transport)) {
    notice(world, playerId, "No passengers aboard");
    return;
  }
  const x = tileOf(cmd.x), y = tileOf(cmd.y);
  const spot = cmd.x === (cmd.x | 0) && cmd.y === (cmd.y | 0) && openTile(world, x, y)
    ? crossing(session, transport, x, y, true) : undefined;
  if (!spot) {
    notice(world, playerId, "Choose open land on a reachable shore");
    return;
  }
  order(world, transport, NavalOrder.Land, tileCenter(spot.waterX), tileCenter(spot.waterY));
  world.match.lastTargetX[transport] = tileCenter(spot.shoreX);
  world.match.lastTargetY[transport] = tileCenter(spot.shoreY);
}

/** Issue logistics orders before gather and build reservations are processed. */
export function stepFerries(session: EconomySession): void {
  const { world } = session;
  const { commandQueue: q, entities: e } = world;
  if (!q.count) return;
  let keep = 0;
  for (const cmd of q.commands) {
    if ((cmd.type !== "embark" && cmd.type !== "land") || cmd.tick > world.tick) {
      q.commands[keep++] = cmd;
      continue;
    }
    const { transport, playerId } = cmd;
    if (!e.alive[transport] || e.owner[transport] !== playerId || world.players.defeated[playerId]) continue;
    const plan = loadingPlan(unitDefAtSlot(session, transport));
    if (!plan) continue;
    if (cmd.type === "embark") embark(session, cmd, plan);
    else land(session, cmd);
  }
  q.count = q.commands.length = keep;
}

function tryBoard(session: EconomySession, id: number): void {
  const { world } = session;
  const { entities: e } = world;
  const ship = e.orderTarget[id]!;
  const shoreX = tileOf(e.orderX[id]!), shoreY = tileOf(e.orderY[id]!);
  if (!e.alive[ship] || e.owner[ship] !== e.owner[id] ||
      (e.orderType[ship] !== ORDER_MOVE && (e.orderType[ship] !== ORDER_NONE ||
        e.posX[ship] !== e.orderX[ship] || e.posY[ship] !== e.orderY[ship])) ||
      Math.abs(tileOf(e.orderX[ship]!) - shoreX) + Math.abs(tileOf(e.orderY[ship]!) - shoreY) !== 1 ||
      !openTile(world, shoreX, shoreY)) {
    stop(world, id);
    return;
  }
  if (tileOf(e.posX[id]!) !== shoreX || tileOf(e.posY[id]!) !== shoreY ||
      e.posX[ship] !== e.orderX[ship] || e.posY[ship] !== e.orderY[ship]) return;
  forgetTarget(world, id, false);
  e.orderType[id] = NavalOrder.Embarked;
  e.stateFlags[id] = EntityFlag.Garrisoned | (e.stateFlags[id]! & EntityFlag.Stealthed);
  e.alive[id] = 0;
  const a = tryGetAntiquity(world);
  if (a) a.lastAlive[id] = 0;
}

/** Flood only the connected landing beach. Never deposit a passenger
 * on top of another actor, through a wall or across a second channel. */
function unload(session: EconomySession, ship: number): void {
  const { world } = session;
  const { entities: e, match: m } = world;
  const grid = getCombatPathing(world).grid;
  const sx = tileOf(m.lastTargetX[ship]!), sy = tileOf(m.lastTargetY[ship]!);
  const owner = e.owner[ship]!;
  const cargo: number[] = [];
  const taken = new Set<number>();
  for (let i = 0; i < e.count; i++) {
    if (embarked(e, i) && e.orderTarget[i] === ship) cargo.push(i);
    if (e.alive[i]) taken.add(grid.index(tileOf(e.posX[i]!), tileOf(e.posY[i]!)));
  }
  const queue = [{ x: sx, y: sy }];
  const seen = new Set([grid.index(sx, sy)]);
  let cursor = 0, placed = 0;
  // A compact landing formation, bounded by the number of passengers.
  let radius = 1;
  while (radius * radius < cargo.length) radius++;
  while (cursor < queue.length && placed < cargo.length) {
    const { x, y } = queue[cursor++]!;
    if (!grid.isWalkable(x, y, owner) || !openTile(world, x, y)) continue;
    if (!taken.has(grid.index(x, y))) {
      const id = cargo[placed++]!;
      e.posX[id] = tileCenter(x);
      e.posY[id] = tileCenter(y);
      e.alive[id] = 1;
      e.stateFlags[id] = EntityFlag.Alive | (e.stateFlags[id]! & EntityFlag.Stealthed);
      stop(world, id);
    }
    for (const [dx, dy] of sides) {
      const tx = x + dx, ty = y + dy;
      if (!grid.inBounds(tx, ty) || Math.max(Math.abs(tx - sx), Math.abs(ty - sy)) > radius) continue;
      const cell = grid.index(tx, ty);
      if (!seen.has(cell)) {
        seen.add(cell);
        queue.push({ x: tx, y: ty });
      }
    }
  }
  stop(world, ship);
  if (placed < cargo.length) notice(world, owner, "Shore blocked · " + (cargo.length - placed) + " still aboard");
  else notice(world, owner, "Landed " + placed + (placed === 1 ? " unit" : " units"));
}

function returnToDock(session: EconomySession, boat: number, water: NavGrid): void {
  const { world, registry } = session;
  const { entities: e, buildings: b } = world;
  const owner = e.owner[boat]!;
  const tx = tileOf(e.posX[boat]!), ty = tileOf(e.posY[boat]!);
  const region = regionAt(water, owner, tx, ty);
  let nearest = -1, best = Infinity, x = 0, y = 0;
  for (let i = 0; region && i < b.count; i++) {
    if (!b.alive[i] || b.owner[i] !== owner || !session.buildingComplete[i]) continue;
    const dock = registry.buildings[b.typeIndex[i]!];
    if (dock?.id !== "dockyard") continue;
    const { w, h } = parseFootprint(dock.footprint);
    for (let j = b.tileY[i]! - 1; j <= b.tileY[i]! + h; j++) {
      for (let k = b.tileX[i]! - 1; k <= b.tileX[i]! + w; k++) {
        if (!water.inBounds(k, j) || region.labels[water.index(k, j)] !== region.tag) continue;
        if (k >= b.tileX[i]! && k < b.tileX[i]! + w && j >= b.tileY[i]! && j < b.tileY[i]! + h) continue;
        const d = (k - tx) ** 2 + (j - ty) ** 2;
        if (d < best) { nearest = i; best = d; x = k; y = j; }
      }
    }
  }
  if (nearest < 0) {
    stop(world, boat);
    notice(world, owner, "Fishing boat needs a reachable River Dock");
    return;
  }
  order(world, boat, NavalOrder.FishDropoff, tileCenter(x), tileCenter(y), nearest);
}

/** A delivery's target is an exact dock slip, not a projected shoreline.
 * A new foundation can close that slip (or cut its water component).
 * Replan before domain movement can silently finish at the nearest tile.
 * If a vessel itself has been covered, normal domain recovery runs first. */
export function refreshFishingRoute(session: EconomySession, boat: number, water: NavGrid): void {
  const { world, registry } = session;
  const { entities: e, buildings: b, match:m } = world;
  const kind=e.orderType[boat]!;
  if (kind!==NavalOrder.FishDropoff && kind!==NavalOrder.Fishing) return;
  const owner=e.owner[boat]!, dock=e.orderTarget[boat]!;
  const region=regionAt(water,owner,tileOf(e.posX[boat]!),tileOf(e.posY[boat]!));
  if (!region) return;
  const x=tileOf(e.orderX[boat]!),y=tileOf(e.orderY[boat]!);
  if(kind===NavalOrder.Fishing){
    if(water.inBounds(x,y)){
      const cell=water.index(x,y);
      if(region.labels[cell]===region.tag && m.tiles[cell]===Terrain.Water)return;
    }
    // A routine's old fishing spot may have been covered while the boat
    // was delivering. Keep the existing job on the nearest reachable
    // open water, never across an impassable channel or on a dry shore.
    let nearest=-1,distance=Infinity;
    for(let i=0;i<region.labels.length;i++){
      if(region.labels[i]!==region.tag || m.tiles[i]!==Terrain.Water)continue;
      const d=(i%water.width-x)**2+(Math.floor(i/water.width)-y)**2;
      if(d<distance){nearest=i;distance=d;}
    }
    if(nearest<0){
      stop(world,boat);
      notice(world,owner,"Fishing needs reachable open water");
      return;
    }
    const nx=tileCenter(nearest%water.width),ny=tileCenter(Math.floor(nearest/water.width));
    order(world,boat,NavalOrder.Fishing,nx,ny);
    m.lastSiteX[boat]=nx;m.lastSiteY[boat]=ny;
    return;
  }
  if (!b.alive[dock] || b.owner[dock]!==owner || !session.buildingComplete[dock] ||
      registry.buildings[b.typeIndex[dock]!]?.id!=="dockyard" ||
      !water.inBounds(x,y) || region.labels[water.index(x,y)]!==region.tag) {
    returnToDock(session,boat,water);
  }
}

const fishingBonuses = new WeakMap<UnitDef, Fixed>();
function fishingBonus(session: EconomySession, unit: UnitDef): Fixed {
  const previous = fishingBonuses.get(unit);
  if (previous !== undefined) return previous;
  const from = unit.upgrades_from ? session.registry.unitsById.get(unit.upgrades_from) : undefined;
  const bonus = (def?: UnitDef) => def && /\+(\d+)%/.exec(def.special_abilities.join(" "))?.[1];
  const multiplier = fxFromJsonNumber(1 + Number(bonus(unit) ?? bonus(from) ?? 0) / 100);
  fishingBonuses.set(unit, multiplier);
  return multiplier;
}

function fish(session: EconomySession, slot: number, routes: () => NavGrid): void {
  const { world, registry } = session;
  const { entities: e, match: m, buildings: b } = world;
  const unit = unitDefAtSlot(session, slot);
  if (!unit || unit.upgrade_line !== "naval_eco") return;
  const owner = e.owner[slot]!, food = resourceIndexOf(registry, "food");
  if (e.orderType[slot] === NavalOrder.FishDropoff) {
    const dock = e.orderTarget[slot]!;
    if (!b.alive[dock] || b.owner[dock] !== owner || !session.buildingComplete[dock] ||
        registry.buildings[b.typeIndex[dock]!]?.id !== "dockyard") {
      returnToDock(session, slot, routes());
      return;
    }
    const amount = m.carryAmount[slot]!;
    if (amount > 0) {
      const load = computeDeliveredLoad(session, dock, tileOf(m.lastSiteX[slot]!), tileOf(m.lastSiteY[slot]!), amount);
      addStock(session, owner, food, load, dock);
      m.carryAmount[slot] = 0;
      m.carryResource[slot] = -1;
    }
    order(world, slot, NavalOrder.Fishing, m.lastSiteX[slot]!, m.lastSiteY[slot]!);
    return;
  }
  const cell = tileOf(e.posY[slot]!) * m.mapWidth + tileOf(e.posX[slot]!);
  if (m.tiles[cell] !== Terrain.Water || m.occupied[cell]) {
    stop(world, slot);
    notice(world, owner, "Choose open water for fishing");
    return;
  }
  const load = registry.resources.carry_load_base;
  if (m.carryAmount[slot]! < load) {
    const rate = fxMul(gatherRateFx(session, owner, food, SiteKind.Generic), fishingBonus(session, unit));
    const progress = m.gatherProgressFx[slot]! + fxDiv(rate, fxFromInt(SIM_TICK_HZ));
    const whole = Math.min(load - m.carryAmount[slot]!, progress >> 16);
    m.gatherProgressFx[slot] = progress - fxFromInt(whole);
    m.carryResource[slot] = food;
    m.carryAmount[slot] = m.carryAmount[slot]! + whole;
  }
  if (m.carryAmount[slot]! >= load) returnToDock(session, slot, routes());
}

/** Check actual arrivals after both movement passes. No per-tick map work
 * is necessary in a match without an active crossing or a fishing haul. */
export function finishFerries(session: EconomySession): void {
  const { world } = session;
  const { entities: e } = world;
  let water: NavGrid | undefined;
  const routes = () => water ??= waterRoutes(world);
  for (let id = 0; id < e.count; id++) {
    const kind = e.orderType[id]!;
    if (kind < NavalOrder.Embark || !e.alive[id] || world.match.stunTicks[id]) continue;
    if (kind === NavalOrder.Embark) tryBoard(session, id);
    else if (e.posX[id] === e.orderX[id] && e.posY[id] === e.orderY[id]) {
      if (kind === NavalOrder.Land) unload(session, id);
      else if (kind === NavalOrder.Fishing || kind === NavalOrder.FishDropoff) fish(session, id, routes);
    }
  }
}
