/**
 * Attack-Move leash (aggro / chase / corridor) and military Persistent Orders.
 */

import { fxFromInt, type Fixed } from "../math/fixed";
import type { PlayerCommand } from "../types";
import { EntityFlag, worldTileMap, type SimWorld } from "../worldState";
import { formRanks } from "../pathing/formation";
import { indexUnits, tileCenter } from "../pathing/avoidance";
import { buildingBox, nearestWall, type Footprint } from "../pathing/perimeter";
import { clearRoute } from "../pathing/route";
import {regionAt} from "../pathing/regions";
import {fxLen} from "../pathing/fxUtil";
import { arePlayersHostile, usesCorrectedGameplayRules } from "../serialization/matchRules";
import { maxVisibleElevation } from "./fog";
import {BuildingCandidates} from "./buildingCandidates";
import {cancelPendingBoarding} from "./ferries";
import {HostileUnitCandidates,type AggroCandidates} from "./hostileUnitCandidates";
import {
  ORDER_ATTACK,
  ORDER_ATTACK_MOVE,
  ORDER_PATROL,
  isAttackMarch,
  ORDER_HOLD,
  ORDER_MOVE,
  ORDER_NONE,
  ORDER_PERSIST_MOVE,
  STANCE_AGGRESSIVE,
  STANCE_DEFENSIVE,
  STANCE_HOLD,
  STANCE_STAND_GROUND,
  TARGET_BUILDING,
  TARGET_NONE,
  TARGET_UNIT,
  getCombatPathing,
  isStealthed,
  stanceFromName,
  type CombatPathingSession,
} from "../pathing/session";

/** Leash a soldier to its own file. Using the centre of a wide formation
 * here made the wings ignore enemies right in front of them. */
function withinMarch(
  session: CombatPathingSession, slot: number, x: Fixed, y: Fixed, reach: Fixed,
): boolean {
  const { entities: e, match } = session.world;
  const cell = match.formationCell[slot] ?? -1;
  const ax = session.corridorX[slot]!, ay = session.corridorY[slot]!;
  const bx = cell >= 0 ? tileCenter(cell % session.grid.width) : e.orderX[slot]!;
  const by = cell >= 0 ? tileCenter(Math.floor(cell / session.grid.width)) : e.orderY[slot]!;
  const u = bx - ax, v = by - ay, dx = x - ax, dy = y - ay;
  const dot = dx * u + dy * v, lengthSq = u * u + v * v;
  if (dot <= 0) return dx * dx + dy * dy <= reach * reach;
  if (dot >= lengthSq) return (x - bx) ** 2 + (y - by) ** 2 <= reach * reach;

  // Map bounds keep the dot and cross products within 53 bits. The
  // max norm bounds the segment length from below and the sum from
  // above. Leave two fixed-point units for projection truncation.
  const cross = Math.abs(dx * v - dy * u);
  if (cross <= (reach - 2) * Math.max(Math.abs(u), Math.abs(v))) return true;
  if (cross > (reach + 2) * (Math.abs(u) + Math.abs(v))) return false;
  const n = BigInt(dot), d = BigInt(lengthSq);
  const rx = dx - Number(BigInt(u) * n / d), ry = dy - Number(BigInt(v) * n / d);
  return rx * rx + ry * ry <= reach * reach;
}

function visibleEnemy(session: CombatPathingSession, observer: number, enemy: number): boolean {
  const e = session.world.entities;
  const owner = e.owner[observer] ?? 0;
  const x = e.posX[enemy] ?? 0, y = e.posY[enemy] ?? 0;
  const tile = session.grid.index(x >> 16, y >> 16);
  if (isStealthed(session, enemy) && !session.detectors[owner]?.[tile]) return false;
  if (session.fog[owner]?.[tile] === 2) return true;
  // A freshly spawned unit can see nearby objects before its first fog pass.
  if (session.grid.elevationAt(x >> 16, y >> 16) > maxVisibleElevation(session, e.posX[observer]!, e.posY[observer]!)) return false;
  const sight = session.statsForSlot(observer)?.visionFx ?? 0;
  return (x - (e.posX[observer] ?? 0)) ** 2 + (y - (e.posY[observer] ?? 0)) ** 2 <= sight * sight;
}

interface Alarm { owner: number; x: Fixed; y: Fixed }

/**
 * Idle soldiers answer a nearby worker's call for help, even when the fight
 * is just outside their own acquisition radius. Send them to the attacked
 * ally rather than tracking an attacker through the fog.
 */
function alarms(session: CombatPathingSession): Alarm[] {
  const { entities: e, buildings: b, tick } = session.world;
  const calls: Alarm[] = [];
  if (tick <= 0) return calls;
  for (let i = 0; i < e.count; i++) {
    if (!e.alive[i] || session.lastCombatTick[i] !== tick - 1 || !e.cooldown[i]) continue;
    const target = e.orderTarget[i] ?? -1;
    if (target < 0) continue;
    const kind = session.targetKind[i];
    if (kind === TARGET_UNIT && e.alive[target] && session.statsForSlot(target)?.id === "civilian") {
      calls.push({ owner: e.owner[target] ?? 0, x: e.posX[target] ?? 0, y: e.posY[target] ?? 0 });
    } else if (kind === TARGET_BUILDING && b.alive[target]) {
      calls.push({ owner: b.owner[target] ?? 0, x: fxFromInt(b.tileX[target] ?? 0), y: fxFromInt(b.tileY[target] ?? 0) });
    }
  }
  return calls;
}

function defendNearby(session: CombatPathingSession, slot: number, calls: readonly Alarm[]): void {
  const e = session.world.entities;
  const x = e.posX[slot] ?? 0, y = e.posY[slot] ?? 0;
  let best = (2 * session.rules.attackMove.aggroRadiusFx) ** 2 + 1;
  let help: Alarm | undefined;
  for (const call of calls) {
    if (call.owner !== e.owner[slot]) continue;
    const d = (call.x - x) ** 2 + (call.y - y) ** 2;
    if (d >= best) continue;
    help = call;
    best = d;
  }
  if (!help) return;
  e.orderType[slot] = ORDER_ATTACK_MOVE;
  e.orderX[slot] = help.x;
  e.orderY[slot] = help.y;
  session.world.match.formationCell[slot] = -1;
  session.corridorX[slot] = x;
  session.corridorY[slot] = y;
  e.stateFlags[slot] = (e.stateFlags[slot] ?? 0) & ~EntityFlag.Idle;
}

/** Do not reacquire a target outside the chase corridor every other tick.
 * A bow can still fire across the boundary from an in-bounds position. */
function reachableFromMarch(session: CombatPathingSession, slot: number, x: Fixed, y: Fixed): boolean {
  const e = session.world.entities;
  if (!isAttackMarch(e.orderType[slot]!)) return true;
  const reach = session.rules.attackMove.corridorMaxFx + (session.statsForSlot(slot)?.rangeFx ?? 0);
  return withinMarch(session, slot, x, y, reach);
}

/** A visible enemy on a far bank can be close in a straight line but
 * dozens of tiles away on foot. Keep melee escorts with their column in
 * that case. Slingers can still shoot across, and an explicit attack
 * always takes the longer route. */
function shortApproach(session: CombatPathingSession, slot: number, enemy: number): boolean {
  const { entities: e, players } = session.world;
  const owner = e.owner[slot]!;
  const order=e.orderType[slot]!,corrected=usesCorrectedGameplayRules(session.world);
  if(!isAttackMarch(order) || (players.age[owner]!==1 && !corrected))return true;
  const stats=session.statsForSlot(slot);
  if(corrected&&(stats?.armorClass==="air_unit"||stats?.armorClass==="naval_hull"))return true;
  const range = stats?.rangeFx ?? 0;
  if (range >= fxFromInt(2)) return true;
  const x = e.posX[slot]!, y = e.posY[slot]!, tx = e.posX[enemy]!, ty = e.posY[enemy]!;
  const { grid, rules } = session;
  if ((x - tx) ** 2 + (y - ty) ** 2 <= range ** 2 || clearRoute(grid, owner, x, y, tx, ty)) return true;
  // One tile of tolerance accounts for rounding both positions to cells.
  const steps = 1 + Math.ceil((rules.attackMove.chaseLeashFx + range) / fxFromInt(1));
  return session.flowCache.withinSteps(grid, tx >> 16, ty >> 16, owner, grid.index(x >> 16, y >> 16), steps);
}

export function nearestEnemyInAggro(
  session: CombatPathingSession, slot: number, radius: Fixed, nearby: AggroCandidates|undefined,
  claims?: Uint16Array,
): number {
  const e = session.world.entities;
  const px = e.posX[slot] ?? 0, py = e.posY[slot] ?? 0;
  let best = -1;
  const radiusSq = radius * radius;
  const civilianPenalty = fxFromInt(3) ** 2;
  let bestSq = Infinity;
  const count = nearby?.collect(px, py, radius, e.owner[slot]??0) ?? e.count;
  for (let i = 0; i < count; i++) {
    const other = nearby?.candidates[i] ?? i;
    if (other === slot || e.alive[other] !== 1 || e.owner[other] === e.owner[slot]) continue;
    const dx = (e.posX[other] ?? 0) - px, dy = (e.posY[other] ?? 0) - py;
    if (Math.abs(dx) > radius || Math.abs(dy) > radius) continue;
    const dSq = dx * dx + dy * dy;
    if (dSq > radiusSq || dSq > bestSq || !arePlayersHostile(session.world, e.owner[slot] ?? 0, e.owner[other] ?? 0)) continue;
    if (!visibleEnemy(session, slot, other)) continue;
    // A nearby guard takes priority over an equally close worker.
    const congestion = claims && dSq > fxFromInt(1) ** 2 ? Math.min(4, claims[other] ?? 0) : 0;
    const score = dSq + (session.statsForSlot(other)?.id === "civilian" ? civilianPenalty : 0) +
      (congestion * fxFromInt(2)) ** 2;
    // Keep ties identical whether using buckets or a full slot scan.
    if (score > bestSq || (score === bestSq && other >= best) ||
        !reachableFromMarch(session, slot, e.posX[other] ?? 0, e.posY[other] ?? 0) ||
        !shortApproach(session, slot, other)) continue;
    best = other;
    bestSq = score;
  }
  return best;
}

/**
 * A late-age melee marcher used to latch onto a nearby structure across
 * a sealed river even when it could never stand in striking distance.
 * Check actual reachable firing positions under the same bounded chase
 * rule used for melee troop opportunities. Preserve ranged bank fire,
 * explicit focus orders and old replay behaviour.
 */
function shortStructureApproach(session:CombatPathingSession,slot:number,box:Footprint):boolean{
  const {world,grid,rules}=session,e=world.entities,order=e.orderType[slot]!;
  if(!isAttackMarch(order)||!usesCorrectedGameplayRules(world))return true;
  const stats=session.statsForSlot(slot),range=stats?.rangeFx??0;
  if(!stats||range>=fxFromInt(2)||stats.armorClass==="air_unit"||stats.armorClass==="naval_hull")return true;
  const x=e.posX[slot]!,y=e.posY[slot]!,owner=e.owner[slot]!;
  const wall=nearestWall(box,x,y);
  if((x-wall.x)**2+(y-wall.y)**2<=range*range)return true;
  const steps=1+Math.ceil((rules.attackMove.chaseLeashFx+range)/fxFromInt(1));
  const reach=fxFromInt(steps), pad=1+Math.ceil(range/fxFromInt(1));
  // The common open approach needs no connected-region scan or candidate
  // allocation. Integer fixed lengths preserve the same deterministic
  // rule while selecting a real point inside the weapon range.
  const dx=x-wall.x,dy=y-wall.y,len=fxLen(dx,dy);
  const contact=Math.max(0,range-Math.floor(fxFromInt(1)/20));
  if(len>0 && len<=reach+contact){
    const gx=wall.x+Math.trunc(dx*contact/len),gy=wall.y+Math.trunc(dy*contact/len);
    if(grid.isWalkable(gx>>16,gy>>16,owner)&&clearRoute(grid,owner,x,y,gx,gy))return true;
  }
  const area=regionAt(grid,owner,x>>16,y>>16);if(!area)return false;
  const origin=grid.index(x>>16,y>>16);
  // Try the closest physical contact cells first, so a nearby normal
  // approach exits on a direct ray rather than allocating a search.
  const choices:{x:Fixed;y:Fixed;cell:number;d:number}[]=[];
  for(let ty=box.y-pad;ty<box.y+box.h+pad;ty++)for(let tx=box.x-pad;tx<box.x+box.w+pad;tx++){
    if(!grid.inBounds(tx,ty))continue;
    const cell=grid.index(tx,ty);if(area.labels[cell]!==area.tag)continue;
    const gx=tileCenter(tx),gy=tileCenter(ty),d=(gx-x)**2+(gy-y)**2;
    if(d>reach*reach)continue;
    const edge=nearestWall(box,gx,gy);
    if((gx-edge.x)**2+(gy-edge.y)**2<=range*range)choices.push({x:gx,y:gy,cell,d});
  }
  choices.sort((a,b)=>a.d-b.d||a.cell-b.cell);
  for(const point of choices){
    if(clearRoute(grid,owner,x,y,point.x,point.y) ||
       session.flowCache.withinSteps(grid,point.x>>16,point.y>>16,owner,origin,steps))return true;
  }
  return false;
}

export function nearestEnemyBuilding(session: CombatPathingSession, slot: number, radius: Fixed,index?:BuildingCandidates): number {
  const { entities: e, buildings: b } = session.world;
  const x = e.posX[slot] ?? 0, y = e.posY[slot] ?? 0;
  let best = -1, bestSq = radius * radius + 1;
  const candidates=index?.collect(x,y,radius),count=candidates?.length??b.count;
  for (let at=0;at<count;at++) {
    const i=candidates?.[at]??at;
    if (b.alive[i] !== 1 || b.owner[i] === e.owner[slot]) continue;
    if (!arePlayersHostile(session.world, e.owner[slot] ?? 0, b.owner[i] ?? 0)) continue;
    const def = session.buildingStats(i);
    if (!def) continue;
    const box=buildingBox(session.world,i,def.footprintW,def.footprintH);
    const wall = nearestWall(box, x, y);
    const dist = (wall.x - x) ** 2 + (wall.y - y) ** 2;
    if (dist >= bestSq || !reachableFromMarch(session, slot, wall.x, wall.y)) continue;
    const tx = b.tileX[i]!, ty = b.tileY[i]!;
    if (session.fog[e.owner[slot]!]?.[session.grid.index(tx, ty)] !== 2 &&
        session.grid.elevationAt(tx, ty) > maxVisibleElevation(session, x, y)) continue;
    if(!shortStructureApproach(session,slot,box))continue;
    bestSq = dist;
    best = i;
  }
  return best;
}

function rememberTarget(session: CombatPathingSession, slot: number, target: number, kind: number): void {
  const e = session.world.entities;
  session.targetKind[slot] = kind;
  e.orderTarget[slot] = target;
  if (kind === TARGET_UNIT && target >= 0) {
    session.lastTargetX[slot] = e.posX[target] ?? 0;
    session.lastTargetY[slot] = e.posY[target] ?? 0;
  } else if (kind === TARGET_BUILDING && target >= 0) {
    session.lastTargetX[slot] = fxFromInt(session.world.buildings.tileX[target] ?? 0);
    session.lastTargetY[slot] = fxFromInt(session.world.buildings.tileY[target] ?? 0);
  }
}

function beginPersist(session: CombatPathingSession, slot: number, groups: Map<string, number[]>, lostSight = false): void {
  const e = session.world.entities;
  e.orderType[slot] = ORDER_PERSIST_MOVE;
  e.orderX[slot] = session.lastTargetX[slot] ?? 0;
  e.orderY[slot] = session.lastTargetY[slot] ?? 0;
  if (!lostSight) {
    e.orderTarget[slot] = -1;
    session.targetKind[slot] = TARGET_NONE;
  }
  session.persistHold[slot] = 0;
  const key = e.owner[slot] + "/" + e.orderX[slot] + "/" + e.orderY[slot];
  const group = groups.get(key);
  if (group) group.push(slot);
  else groups.set(key, [slot]);
}

function leashBroken(session: CombatPathingSession, slot: number): boolean {
  const e = session.world.entities;
  const leash = session.rules.attackMove.chaseLeashFx;
  const corridor = session.rules.attackMove.corridorMaxFx;
  const x = e.posX[slot]!, y = e.posY[slot]!;
  if ((x - session.engageX[slot]!) ** 2 + (y - session.engageY[slot]!) ** 2 > leash * leash) return true;
  return !withinMarch(session, slot, x, y, corridor);
}

export function applyCombatOrder(session: CombatPathingSession, command: PlayerCommand): void {
  const e = session.world.entities;
  const owns = (id: number) => e.alive[id] === 1 && e.owner[id] === command.playerId;
  const resume = (id: number) => {
    if (e.stance[id] === STANCE_HOLD || e.stance[id] === STANCE_STAND_GROUND) e.stance[id] = STANCE_AGGRESSIVE;
    session.persistHold[id] = 0;
    e.stateFlags[id] = (e.stateFlags[id] ?? 0) & ~EntityFlag.Idle;
  };
  switch (command.type) {
    case "move":
    case "attackMove":
    case "patrol": {
      if(command.type==="patrol"&&(!usesCorrectedGameplayRules(session.world)||!session.grid.inBounds(command.x>>16,command.y>>16)))break;
      const owned = Array.from(new Set(command.entityIds.filter(owns)));
      formRanks(session, owned, command.playerId, command.x, command.y);
      for (const id of owned) {
        resume(id);
        e.orderType[id] = command.type === "move" ? ORDER_MOVE : command.type==="patrol"?ORDER_PATROL:ORDER_ATTACK_MOVE;
        e.orderX[id] = command.x;
        e.orderY[id] = command.y;
        e.orderTarget[id] = -1;
        session.targetKind[id] = TARGET_NONE;
        session.corridorX[id] = e.posX[id] ?? 0;
        session.corridorY[id] = e.posY[id] ?? 0;
      }
      break;
    }
    case "attack": {
      const targets = command.targetKind === "building" ? session.world.buildings : e;
      if (!targets.alive[command.targetId] ||
          !arePlayersHostile(session.world, command.playerId, targets.owner[command.targetId] ?? 0)) break;
      for (const id of command.entityIds) {
        if (!owns(id)) continue;
        if (command.targetKind === "unit" && isStealthed(session, command.targetId) &&
            !visibleEnemy(session, id, command.targetId)) continue;
        resume(id);
        e.orderType[id] = ORDER_ATTACK;
        rememberTarget(session, id, command.targetId, command.targetKind === "building" ? TARGET_BUILDING : TARGET_UNIT);
        session.engageX[id] = e.posX[id] ?? 0;
        session.engageY[id] = e.posY[id] ?? 0;
      }
      break;
    }
    case "stop":
      for (const id of command.entityIds) {
        if (!owns(id)) continue;
        if(usesCorrectedGameplayRules(session.world) && session.registry.units[e.typeIndex[id]!]?.upgrade_line==="naval_transport")cancelPendingBoarding(session.world,id);
        resume(id);
        e.stateFlags[id] = (e.stateFlags[id] ?? 0) | EntityFlag.Idle;
        e.orderType[id] = ORDER_NONE;
        e.orderTarget[id] = -1;
        session.targetKind[id] = TARGET_NONE;
      }
      break;
    case "holdPosition":
      for (const id of command.entityIds) {
        if (!owns(id)) continue;
        session.targetKind[id] = TARGET_NONE;
        session.persistHold[id] = 0;
        e.orderType[id] = ORDER_HOLD;
        e.stance[id] = STANCE_HOLD;
        e.orderTarget[id] = -1;
      }
      break;
    case "stance":
      for (const id of command.entityIds) {
        if (!owns(id)) continue;
        const stance = stanceFromName(command.stance);
        if (e.orderType[id] === ORDER_HOLD && (stance === STANCE_AGGRESSIVE || stance === STANCE_DEFENSIVE)) {
          e.orderType[id] = ORDER_NONE;
          e.orderTarget[id] = -1;
          session.targetKind[id] = TARGET_NONE;
          session.persistHold[id] = 0;
          e.stateFlags[id] = (e.stateFlags[id] ?? 0) | EntityFlag.Idle;
        }
        e.stance[id] = stance;
      }
      break;
    default:
      break;
  }
}

export function applyQueuedCommands(world: SimWorld): void {
  const session = getCombatPathing(world);
  // Construction may have altered a route this tick. Use the same grid
  // for every order and target check, including immediately after a load.
  session.grid.syncFromTileMap(worldTileMap(world));
  const queue = world.commandQueue;
  for (const command of queue.commands) {
    if (command.tick <= world.tick) applyCombatOrder(session, command);
  }
  queue.commands = queue.commands.filter((c) => c.tick > world.tick);
  queue.count = queue.commands.length;
}

function targetAlive(session: CombatPathingSession, slot: number): boolean {
  const kind = session.targetKind[slot] ?? 0;
  const target = session.world.entities.orderTarget[slot] ?? -1;
  const owner = session.world.entities.owner[slot] ?? 0;
  if (kind === TARGET_UNIT) return target >= 0 && session.world.entities.alive[target] === 1 &&
    arePlayersHostile(session.world, owner, session.world.entities.owner[target] ?? 0);
  if (kind === TARGET_BUILDING) return target >= 0 && session.world.buildings.alive[target] === 1 &&
    arePlayersHostile(session.world, owner, session.world.buildings.owner[target] ?? 0);
  return false;
}

/** Acquire, leash, persist, and refresh military orders. */
export function stepAttackMove(world: SimWorld): void {
  const session = getCombatPathing(world);
  applyQueuedCommands(world);
  const calls = alarms(session);
  const regroup = new Map<string, number[]>();
  const e = world.entities;
  const nearby = e.count > 240 ? HostileUnitCandidates.create(world)??indexUnits(world) : undefined;
  const claims = new Uint16Array(e.count);
  let indexedBuildings=false,buildings:BuildingCandidates|undefined;
  for (let i = 0; i < e.count; i++) {
    if (!e.alive[i] || session.targetKind[i] !== TARGET_UNIT) continue;
    const target = e.orderTarget[i] ?? -1;
    if (target >= 0) claims[target] = (claims[target] ?? 0) + 1;
  }

  for (let slot = 0; slot < e.count; slot++) {
    if (e.alive[slot] !== 1 || world.players.defeated[e.owner[slot]!]) continue;
    let order = e.orderType[slot] ?? ORDER_NONE;
    if (order >= 10) {
      // Gather and repair also use orderTarget, but as site/building indices.
      session.targetKind[slot] = TARGET_NONE;
      continue;
    }
    if (order === ORDER_MOVE) continue;
    if (order === ORDER_PERSIST_MOVE) {
      // An enemy crossing fog may be seen again before the soldiers
      // reach its last known position. Resume the original attack then.
      if (session.targetKind[slot] !== TARGET_UNIT || !targetAlive(session, slot) ||
          !visibleEnemy(session, slot, e.orderTarget[slot] ?? -1)) continue;
      order = e.orderType[slot] = ORDER_ATTACK;
      world.match.formationCell[slot] = -1;
    }
    const stats = session.statsForSlot(slot);
    // A selected healer accompanies a focus order, even before conversion
    // unlocks. It must release that target on death like the rest of the squad.
    if (!stats || (stats.attack <= 0 && !(order === ORDER_ATTACK &&
        session.registry.units[e.typeIndex[slot]!]?.upgrade_line === "mystic_priest"))) continue;
    const stance = e.stance[slot] ?? STANCE_AGGRESSIVE;

    if (order === ORDER_ATTACK) {
      if (targetAlive(session, slot)) {
        const target = e.orderTarget[slot] ?? -1;
        if ((session.targetKind[slot] ?? 0) === TARGET_UNIT) {
          if (!visibleEnemy(session, slot, target)) {
            beginPersist(session, slot, regroup, true);
            continue;
          }
          session.lastTargetX[slot] = e.posX[target] ?? 0;
          session.lastTargetY[slot] = e.posY[target] ?? 0;
        }
      } else if (stats.id === "civilian" || stats.attack <= 0 ||
          (!session.lastTargetX[slot] && !session.lastTargetY[slot])) {
        e.orderType[slot] = ORDER_NONE;
        e.orderTarget[slot] = -1;
        session.targetKind[slot] = TARGET_NONE;
        e.stateFlags[slot] = (e.stateFlags[slot] ?? 0) | EntityFlag.Idle;
      } else {
        beginPersist(session, slot, regroup);
      }
      continue;
    }

    if (stats.id === "civilian" && !isAttackMarch(order) && order !== ORDER_HOLD) continue;
    const anchored = (order === ORDER_HOLD && !session.persistHold[slot]) ||
      stance === STANCE_HOLD || stance === STANCE_STAND_GROUND;
    const aggro = session.rules.attackMove.aggroRadiusFx;
    const radius = anchored ? stats.rangeFx : stance === STANCE_DEFENSIVE ? Math.max(stats.rangeFx, aggro >> 1) : aggro;
    const currentKind = session.targetKind[slot];
    const current = e.orderTarget[slot] ?? -1;
    if (isAttackMarch(order) && targetAlive(session, slot) && currentKind === TARGET_UNIT) {
      if (leashBroken(session, slot) || !visibleEnemy(session, slot, current) ||
          ((world.tick + slot) % 4 === 0 && !shortApproach(session, slot, current))) {
        e.orderTarget[slot] = -1;
        session.targetKind[slot] = TARGET_NONE;
      } else {
        // A soldier blocked by the enemy line should strike the opponent
        // in front instead of pushing through to reach an earlier target.
        if (stats.rangeFx < fxFromInt(2) && (world.tick + slot) % 4 === 0) {
          const d = ((e.posX[current] ?? 0) - (e.posX[slot] ?? 0)) ** 2 +
            ((e.posY[current] ?? 0) - (e.posY[slot] ?? 0)) ** 2;
          if (d > stats.rangeFx ** 2) {
            const close = nearestEnemyInAggro(session, slot, fxFromInt(4), nearby);
            const delta = ((e.posX[close] ?? 0) - (e.posX[slot] ?? 0)) ** 2 +
              ((e.posY[close] ?? 0) - (e.posY[slot] ?? 0)) ** 2;
            if (close >= 0 && close !== current && (delta <= stats.rangeFx ** 2 || delta * 4 < d * 3)) {
              claims[close] = (claims[close] ?? 0) + 1;
              rememberTarget(session, slot, close, TARGET_UNIT);
              continue;
            }
          }
        }
        session.lastTargetX[slot] = e.posX[current] ?? 0;
        session.lastTargetY[slot] = e.posY[current] ?? 0;
      }
      continue;
    }

    // Marchers protect themselves from defenders before demolishing the next
    // structure. Siege sticks to walls while escorts handle mobile threats.
    let buildingEngaged = isAttackMarch(order) && currentKind === TARGET_BUILDING && targetAlive(session, slot);
    if(buildingEngaged && usesCorrectedGameplayRules(world)){
      const def=session.buildingStats(current);
      buildingEngaged=!!def && shortStructureApproach(session,slot,buildingBox(world,current,def.footprintW,def.footprintH));
    }
    if (buildingEngaged && stats.ramCharge) continue;
    const balance = isAttackMarch(order) && stats.rangeFx < fxFromInt(2) ? claims : undefined;
    let target = nearestEnemyInAggro(session, slot, radius, nearby, balance);
    if (target >= 0) claims[target] = (claims[target] ?? 0) + 1;
    let kind = TARGET_UNIT;
    if (target < 0 && buildingEngaged) continue;
    if (target < 0 && (isAttackMarch(order) || anchored || session.persistHold[slot])) {
      if(!indexedBuildings){indexedBuildings=true;buildings=BuildingCandidates.create(session);}
      target = nearestEnemyBuilding(session, slot, Math.min(radius, stats.visionFx),buildings);
      kind = TARGET_BUILDING;
    }
    if (target < 0) {
      e.orderTarget[slot] = -1;
      session.targetKind[slot] = TARGET_NONE;
      if (calls.length && order === ORDER_NONE && stance === STANCE_AGGRESSIVE &&
          stats.armorClass !== "air_unit" && stats.armorClass !== "naval_hull") {
        defendNearby(session, slot, calls);
      }
      continue;
    }
    if (!isAttackMarch(order) && !anchored) e.orderType[slot] = ORDER_ATTACK;
    e.stateFlags[slot] = (e.stateFlags[slot] ?? 0) & ~EntityFlag.Idle;
    rememberTarget(session, slot, target, kind);
    session.engageX[slot] = e.posX[slot] ?? 0;
    session.engageY[slot] = e.posY[slot] ?? 0;
  }
  for (const group of regroup.values()) {
    const id = group[0]!;
    formRanks(session, group, e.owner[id] ?? 0, e.orderX[id] ?? 0, e.orderY[id] ?? 0);
  }
}
