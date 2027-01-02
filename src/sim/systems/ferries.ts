import { recordBuildingDeposit } from "../world/buildingActivity";
import {MachineLogisticsKind,recordMachineLogistics} from "../world/visibleMachineLogistics";
const LOGISTICS_RECEIPT_TRANSPORTS=new Set(["log_ferry","troop_galley","steam_transport","hover_carrier"]);
const LOGISTICS_RECEIPT_HARVESTERS=new Set(["fishing_raft","fishing_boat","steam_trawler","auto_harvester_ship"]);
/**
 * Naval logistics uses the existing orders, fixed-point cargo fields and
 * real map. Both ends of a crossing must be reachable. A passenger keeps
 * its slot and population allocation, but takes no part in ground systems.
 */
import type { UnitDef } from "../data/schema";
import { fxDiv, fxFromInt, fxFromJsonNumber, fxMul, type Fixed } from "../math/fixed";
import { tileCenter, tileOf } from "../pathing/avoidance";
import { waterRoutes } from "../pathing/domainRoutes";
import { TILE_OPEN, type NavGrid } from "../pathing/navgrid";
import { openTile } from "../pathing/perimeter";
import { regionAt } from "../pathing/regions";
import { getCombatPathing, ORDER_MOVE, ORDER_NONE, TARGET_NONE } from "../pathing/session";
import type { EmbarkCommand, LandCommand, PlayerCommand } from "../types";
import { SIM_TICK_HZ } from "../world/clock";
import { parseFootprint, resourceIndexOf } from "../world/dataAccess";
import { embarked, loadingPlan, NavalOrder, seatCost, type LoadingPlan } from "../world/navalOrders";
import { addStock, SiteKind, type EconomySession } from "../world/session";
import { Terrain } from "../world/tileMap";
import { EntityFlag, type SimWorld } from "../worldState";
import {usesCorrectedGameplayRules} from "../serialization/matchRules";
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
function crossing(session: EconomySession, ship: number, x: number, y: number, land: boolean, existingWater?:NavGrid) {
  const { world } = session;
  const e = world.entities, owner = e.owner[ship]!;
  const sx = tileOf(e.posX[ship]!), sy = tileOf(e.posY[ship]!);
  const grid = getCombatPathing(world).grid;
  grid.syncFromTileMap(session.map);
  const wet = regionAt(existingWater??waterRoutes(world), owner, sx, sy);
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

/**
 * A committed landing has an exact beach and adjacent water slip. New
 * docks can close that slip or separate the ship from it while sailing.
 * Keep the intended bank: reselect from the beach's currently reachable
 * land component only, or explicitly leave the passengers aboard when
 * the beach itself is no longer a valid anchor.
 */
export function refreshFerryLanding(session:EconomySession, ship:number, water:NavGrid):void{
  const {world}=session,{entities:e,match:m}=world;
  if(e.orderType[ship]!==NavalOrder.Land)return;
  const owner=e.owner[ship]!, region=regionAt(water,owner,tileOf(e.posX[ship]!),tileOf(e.posY[ship]!));
  // Existing domain recovery handles a vessel whose current position was
  // covered by a foundation. Re-evaluate the exact crossing next tick.
  if(!region)return;
  const sx=tileOf(m.lastTargetX[ship]!),sy=tileOf(m.lastTargetY[ship]!);
  const wx=tileOf(e.orderX[ship]!),wy=tileOf(e.orderY[ship]!);
  const beach=openTile(world,sx,sy);
  if(beach && water.inBounds(wx,wy) && region.labels[water.index(wx,wy)]===region.tag &&
      Math.abs(sx-wx)+Math.abs(sy-wy)===1)return;
  const spot=beach?crossing(session,ship,sx,sy,true,water):undefined;
  if(!spot){
    stop(world,ship);
    notice(world,owner,"Landing blocked · passengers still aboard");
    return;
  }
  order(world,ship,NavalOrder.Land,tileCenter(spot.waterX),tileCenter(spot.waterY));
  m.lastTargetX[ship]=tileCenter(spot.shoreX);m.lastTargetY[ship]=tileCenter(spot.shoreY);
  notice(world,owner,"Landing rerouted to reachable shore");
}

/** Stop cancels walking reservations even when the ferry has already
 * reached its rendezvous (its normal arrived state is also ORDER_NONE).
 * Passengers already embarked and their original loads remain untouched. */
export function cancelPendingBoarding(world:SimWorld,ship:number):void{
  const e=world.entities;let count=0;
  if(e.orderType.indexOf(NavalOrder.Embark)<0)return;
  for(let id=0;id<e.count;id++){
    if(e.alive[id] && e.owner[id]===e.owner[ship] && e.orderType[id]===NavalOrder.Embark && e.orderTarget[id]===ship){
      stop(world,id);count++;
    }
  }
  if(count)notice(world,e.owner[ship]!,"Boarding cancelled · "+count+" on shore");
}

/** Derive parties once for the naval movement pass; no extra per-ship
 * scans in ordinary fights or maps with no pending boarding. */
export function pendingBoardingParties(world:SimWorld):Map<number,number[]>|undefined{
  const e=world.entities, first=e.orderType.indexOf(NavalOrder.Embark);
  if(first<0||first>=e.count)return;
  const parties=new Map<number,number[]>();
  for(let id=first;id<e.count;id++){
    if(!e.alive[id]||e.orderType[id]!==NavalOrder.Embark)continue;
    const ship=e.orderTarget[id]!;
    if(!e.alive[ship]||e.owner[ship]!==e.owner[id])continue;
    const party=parties.get(ship);if(party)party.push(id);else parties.set(ship,[id]);
  }
  return parties;
}

/**
 * Revalidate a live boarding rendezvous after terrain edits. A new
 * obstacle must not cancel an otherwise reachable party, and an isolated
 * passenger must not wait forever at the projection of an inaccessible
 * beach. Keep a valid existing rendezvous when some can still reach it;
 * otherwise find a real new crossing from a passenger's connected bank.
 * A ship explicitly moved/held elsewhere is never commandeered again.
 * Return true only if ordinary domain recovery must first move a vessel
 * covered by construction to its nearest legal water tile.
 */
export function refreshBoardingRendezvous(session:EconomySession,ship:number,party:number[],water:NavGrid):boolean{
  const {world}=session,{entities:e}=world,owner=e.owner[ship]!;
  const first=party[0];if(first===undefined)return false;
  const sx=tileOf(e.orderX[first]!),sy=tileOf(e.orderY[first]!);
  const wx=tileOf(e.orderX[ship]!),wy=tileOf(e.orderY[ship]!);
  if((e.orderType[ship]!==ORDER_MOVE && (e.orderType[ship]!==ORDER_NONE ||
      e.posX[ship]!==e.orderX[ship] || e.posY[ship]!==e.orderY[ship])) ||
      Math.abs(sx-wx)+Math.abs(sy-wy)!==1)return false;
  const matching=party.filter(id=>e.alive[id]&&e.orderType[id]===NavalOrder.Embark&&e.orderTarget[id]===ship&&
    tileOf(e.orderX[id]!)===sx&&tileOf(e.orderY[id]!)===sy);
  if(!matching.length)return false;
  const wet=regionAt(water,owner,tileOf(e.posX[ship]!),tileOf(e.posY[ship]!));
  if(!wet){
    if(water.walk.indexOf(TILE_OPEN)<0){
      stop(world,ship);for(const id of matching)stop(world,id);
      notice(world,owner,"Boarding blocked · no reachable water");
      return false;
    }
    // A waiting ferry is normally idle. Restore only its still-pending
    // movement intent, then allow followOrder's existing single recovery.
    if(e.orderType[ship]===ORDER_NONE)order(world,ship,ORDER_MOVE,e.orderX[ship]!,e.orderY[ship]!);
    return true;
  }
  const grid=getCombatPathing(world).grid;
  const dry=openTile(world,sx,sy)?regionAt(grid,owner,sx,sy):undefined;
  const reachable=(id:number,area:NonNullable<ReturnType<typeof regionAt>>)=> {
    const x=tileOf(e.posX[id]!),y=tileOf(e.posY[id]!);
    return grid.inBounds(x,y)&&area.labels[grid.index(x,y)]===area.tag;
  };
  const stillReachable=dry?matching.filter(id=>reachable(id,dry)):[];
  if(dry && stillReachable.length && water.inBounds(wx,wy) && wet.labels[water.index(wx,wy)]===wet.tag){
    let stranded=0;
    for(const id of matching)if(!reachable(id,dry)){stop(world,id);stranded++;}
    if(stranded)notice(world,owner,"Boarding continues · "+stranded+" cut off on shore");
    return false;
  }
  let spot=stillReachable.length?crossing(session,ship,sx,sy,true,water):undefined;
  if(!spot){
    const checked=new Set<number>();
    for(const id of matching){
      const x=tileOf(e.posX[id]!),y=tileOf(e.posY[id]!),area=regionAt(grid,owner,x,y);
      if(!area||checked.has(area.tag))continue;
      checked.add(area.tag);
      spot=crossing(session,ship,x,y,false,water);
      if(spot)break;
    }
  }
  if(!spot){
    stop(world,ship);for(const id of matching)stop(world,id);
    notice(world,owner,"Boarding blocked · no reachable shore");
    return false;
  }
  order(world,ship,ORDER_MOVE,tileCenter(spot.waterX),tileCenter(spot.waterY));
  let count=0;
  for(const id of matching){
    if(!reachable(id,spot.dry)){stop(world,id);continue;}
    order(world,id,NavalOrder.Embark,tileCenter(spot.shoreX),tileCenter(spot.shoreY),ship);
    count++;
  }
  notice(world,owner,"Boarding rerouted · "+count+" inbound"+(count<matching.length?" · "+(matching.length-count)+" cut off":""));
  return false;
}

/** Apply one due logistics order using the ordinary native validation. */
export function applyFerryOrder(session: EconomySession, cmd: EmbarkCommand | LandCommand): void {
  const { world } = session;
  const e = world.entities;
  const { transport, playerId } = cmd;
  if (!e.alive[transport] || e.owner[transport] !== playerId || world.players.defeated[playerId]) return;
  const plan = loadingPlan(unitDefAtSlot(session, transport));
  if (!plan) return;
  if (cmd.type === "embark") embark(session, cmd, plan);
  else land(session, cmd);
}

/** Issue logistics orders before gather and build reservations are processed. */
export function stepFerries(session: EconomySession, deferred?:ReadonlySet<PlayerCommand>): void {
  const { world } = session;
  const { commandQueue: q } = world;
  if (!q.count) return;
  let keep = 0;
  for (const cmd of q.commands) {
    if (deferred?.has(cmd) || (cmd.type !== "embark" && cmd.type !== "land") || cmd.tick > world.tick) {
      q.commands[keep++] = cmd;
      continue;
    }
    applyFerryOrder(session, cmd);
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
      Math.abs(tileOf(e.orderX[ship]!) - shoreX) + Math.abs(tileOf(e.orderY[ship]!) - shoreY) !== 1) {
    stop(world, id);
    return;
  }
  if(!openTile(world,shoreX,shoreY)){
    // A rules2 transport awaiting domain recovery can still have its old
    // blocked shore for a tick (e.g. while stunned). Its actual party
    // validator will replan or cancel explicitly, not lose the order here.
    if(!usesCorrectedGameplayRules(world))stop(world,id);
    return;
  }
  if (tileOf(e.posX[id]!) !== shoreX || tileOf(e.posY[id]!) !== shoreY ||
      e.posX[ship] !== e.orderX[ship] || e.posY[ship] !== e.orderY[ship]) return;
  forgetTarget(world, id, false);
  e.orderType[id] = NavalOrder.Embarked;
  e.stateFlags[id] = EntityFlag.Garrisoned | (e.stateFlags[id]! & EntityFlag.Stealthed);
  e.alive[id] = 0;
  if(LOGISTICS_RECEIPT_TRANSPORTS.has(unitDefAtSlot(session,ship)?.id??""))recordMachineLogistics(world,ship,MachineLogisticsKind.Board,-1,e.posX[ship]!,e.posY[ship]!);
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
      if(LOGISTICS_RECEIPT_TRANSPORTS.has(unitDefAtSlot(session,ship)?.id??""))recordMachineLogistics(world,ship,MachineLogisticsKind.Unload,-1,e.posX[id]!,e.posY[id]!);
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
      recordBuildingDeposit(world,dock,food,load);
      if(LOGISTICS_RECEIPT_HARVESTERS.has(unit.id)&&load>0)recordMachineLogistics(world,slot,MachineLogisticsKind.Deposit,dock,e.posX[slot]!,e.posY[slot]!);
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
    if(LOGISTICS_RECEIPT_HARVESTERS.has(unit.id)&&whole>0)recordMachineLogistics(world,slot,MachineLogisticsKind.Harvest,-1,e.posX[slot]!,e.posY[slot]!);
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
