import {preferNavigableBerth} from "../pathing/navalBerths";
/**
 * Construction, Multi-build / wall foundations, Auto-Continue Building, and unit queues.
 */

import { trainsHere } from "../data/forts";
import { enjoysWonder } from "../world/wonderBenefits";
import { tetherTime } from "../data/advances";
import {
  FX_HALF,
  fxAdd,
  fxAtan2,
  fxDistSq,
  fxDistSqLessOrEqual,
  fxDiv,
  fxFloorToInt,
  fxFromInt,
  type Fixed,
} from "../math/fixed";
import { BuildingFlag, EntityFlag, getPlayerStock, RESOURCE_CHANNEL_COUNT, setPlayerStock, spawnEntity } from "../worldState";
import { trainingQuote,trainingFlags,unitHealthPct,constructionSeconds,value } from "../data/advances";
import { hearthBuildingStats, hearthCiv, hearthUnitStats } from "../data/hearthBonuses";
import { SIM_TICK_HZ } from "../world/clock";
import { autoContinueRadiusFx, costAmount, parseFootprint, unitDefAt, unitTypeIndex } from "../world/dataAccess";
import {
  completeBuilding,
  nearestFootprintTile,
  placeBuildingFoundation,
  placeWallLine,
  type TilePoint,
} from "../world/placement";
import {
  OrderKind,
  SiteKind,
  canAfford,
  deductCost,
  isCivilian,
  syncSessionQueuesToMatch,
  type EconomySession,
  type QueueItem,
} from "../world/session";
import { tryGetCombatPathing } from "../pathing/session";
import { QUEUE_SLOT_CAP } from "../world/matchState";
import { getLobbyMatch,usesHomeOrdersRules,usesCorrectedGameplayRules } from "../serialization/matchRules";
import { buildingBox, nearestWall, perimeterPoint, type Footprint } from "../pathing/perimeter";
import { workPoint } from "./workPositions";
import { chooseAutoGatherSite } from "./autoGather";
import { releaseHomeResidents } from "./homeResidents";
import { assignGather, assignRallyGather, releaseSite } from "./gather";
import { isHerdSite } from "../world/siteDisplay";
import type { CancelLastCommand, PlayerCommand } from "../types";
import { attachAntiquity } from "./morale";

function ticksPerSecondFx(): Fixed {
  return fxFromInt(SIM_TICK_HZ);
}

function moveToward(session: EconomySession, entitySlot: number, targetX: Fixed, targetY: Fixed): boolean {
  const e = session.world.entities;
  const x = e.posX[entitySlot] ?? 0;
  const y = e.posY[entitySlot] ?? 0;
  const arrive = fxFromInt(1) >> 2;
  if (fxDistSqLessOrEqual(fxDistSq(x, y, targetX, targetY), arrive)) {
    e.orderX[entitySlot] = x;
    e.orderY[entitySlot] = y;
    return true;
  }
  if (tryGetCombatPathing(session.world) !== undefined) {
    e.orderX[entitySlot] = targetX;
    e.orderY[entitySlot] = targetY;
    return false;
  }
  const def = unitDefAt(session.registry, e.typeIndex[entitySlot] ?? 0);
  const step = fxDiv(def.speedTilesFx, ticksPerSecondFx());
  const dx = targetX - x;
  const dy = targetY - y;
  e.posX[entitySlot] = dx === 0 ? x : dx > 0 ? (x + step > targetX ? targetX : x + step) : x - step < targetX ? targetX : x - step;
  e.posY[entitySlot] = dy === 0 ? y : dy > 0 ? (y + step > targetY ? targetY : y + step) : y - step < targetY ? targetY : y - step;
  return fxDistSqLessOrEqual(
    fxDistSq(e.posX[entitySlot] ?? 0, e.posY[entitySlot] ?? 0, targetX, targetY),
    arrive,
  );
}

function unfinishedFriendly(session: EconomySession, playerId: number, slot: number): boolean {
  const b = session.world.buildings;
  if (b.alive[slot] !== 1) return false;
  if ((b.owner[slot] ?? 0) !== playerId) return false;
  return session.buildingComplete[slot] !== 1;
}

function workRemaining(session: EconomySession, playerId: number, slot: number): boolean {
  const b = session.world.buildings;
  return b.alive[slot] === 1 && b.owner[slot] === playerId &&
    (session.buildingComplete[slot] !== 1 || (b.hp[slot] ?? 0) < (b.hpMax[slot] ?? 0));
}

function footprint(session: EconomySession, slot: number): Footprint {
  const def = session.registry.buildings[session.world.buildings.typeIndex[slot] ?? 0];
  const { w, h } = parseFootprint(def?.footprint ?? "1x1");
  return buildingBox(session.world, slot, w, h);
}

export function assignBuild(session: EconomySession, entitySlot: number, buildingSlot: number): boolean {
  const e = session.world.entities;
  if (e.alive[entitySlot] !== 1 || !isCivilian(session, entitySlot)) return false;
  if (!workRemaining(session, e.owner[entitySlot] ?? 0, buildingSlot)) return false;
  const approach = workPoint(session.world, entitySlot, footprint(session, buildingSlot), false);
  if (!approach) return false;
  releaseSite(session, entitySlot);
  session.buildTarget[entitySlot] = buildingSlot;
  e.orderX[entitySlot] = approach.x;
  e.orderY[entitySlot] = approach.y;
  e.orderType[entitySlot] = OrderKind.Build;
  e.orderTarget[entitySlot] = buildingSlot;
  e.stance[entitySlot] = 0;
  session.world.match.targetKind[entitySlot] = 0;
  e.stateFlags[entitySlot] = (e.stateFlags[entitySlot] ?? 0) & ~EntityFlag.Idle;
  return true;
}

function findNearestUnfinished(
  session: EconomySession,
  entitySlot: number,
  excludeSlot: number,
): number {
  const radius = autoContinueRadiusFx(session.registry);
  const owner = session.world.entities.owner[entitySlot] ?? 0;
  const x = session.world.entities.posX[entitySlot] ?? 0;
  const y = session.world.entities.posY[entitySlot] ?? 0;
  let best = -1;
  let bestDist = -1n;
  const b = session.world.buildings;
  for (let i = 0; i < b.count; i++) {
    if (i === excludeSlot) continue;
    if (!unfinishedFriendly(session, owner, i)) continue;
    const nearest = nearestFootprintTile(session, i, fxFloorToInt(x), fxFloorToInt(y));
    const dist = fxDistSq(x, y, fxFromInt(nearest.x), fxFromInt(nearest.y));
    if (!fxDistSqLessOrEqual(dist, radius)) continue;
    if ((best < 0 || dist < bestDist) && workPoint(session.world,entitySlot,footprint(session,i),false)) {
      // Auto-continue selects the nearest reachable foundation. An
      // unreachable wall/river pocket must not hide a second local job.
      best = i;
      bestDist = dist;
    }
  }
  return best;
}

/** Continue only to reachable work within the existing local radius.
 * A destroyed, completed or genuinely unreachable target cannot leave a
 * permanent stale Build order or silently pin the worker at a barrier. */
function continueOrIdleBuilder(session:EconomySession,slot:number,exclude:number):void {
  const next=findNearestUnfinished(session,slot,exclude);
  if(next>=0 && assignBuild(session,slot,next))return;
  const e=session.world.entities;
  e.orderType[slot]=OrderKind.None;
  e.orderTarget[slot]=-1;
  e.stateFlags[slot]=e.stateFlags[slot]! | EntityFlag.Idle;
  session.buildTarget[slot]=-1;
}

function atWall(session: EconomySession, slot: number, box: Footprint): boolean {
  const e = session.world.entities;
  const x = e.posX[slot] ?? 0, y = e.posY[slot] ?? 0;
  const wall = nearestWall(box, x, y);
  return fxDistSqLessOrEqual(fxDistSq(x, y, wall.x, wall.y), fxFromInt(1));
}

function buildersOn(session: EconomySession, buildingSlot: number): number {
  let count = 0;
  const e = session.world.entities;
  const box = footprint(session, buildingSlot);
  for (let i = 0; i < e.count; i++) {
    if (e.alive[i] !== 1 || e.orderType[i] !== OrderKind.Build || session.buildTarget[i] !== buildingSlot) continue;
    if (atWall(session, i, box)) count++;
  }
  return count;
}

/** Only cancel the item the player could see at the back of their queue.
 * A duplicated tap or completed order changes its length. Neither may
 * remove another item or create a second refund. */
function cancelLast(session: EconomySession, command: CancelLastCommand): void {
  const { buildingSlot, playerId, expectedLength } = command;
  const { world, registry } = session;
  const b = world.buildings;
  const queue = session.queues[buildingSlot];
  if (!queue || !b.alive[buildingSlot] || b.owner[buildingSlot] !== playerId ||
      !session.buildingComplete[buildingSlot] || queue.length !== expectedLength ||
      b.queueCount[buildingSlot] !== expectedLength) return;
  const item = queue[expectedLength - 1];
  if (!item || item.kind === "age") return;
  const def = item.kind === "unit" ? registry.unitsById.get(item.id)??registry.mercenariesById.get(item.id) : registry.technologiesById.get(item.id);
  if (!def) return;
  // Later research/recruit cancellation is an explicitly marked rule.
  // Historical save/replay sessions keep Hearth-only refunds exactly.
  if (!usesCorrectedGameplayRules(world) && (!("age" in def) || def.age!==1)) return;
  queue.pop();
  b.queueCount[buildingSlot] = queue.length;
  // Reverse the exact faction price. A refund is not gathered income.
  const cost = "train_time_s" in def ? trainingQuote(registry, hearthCiv(world, playerId), def,item.trainingFlags??0).cost : def.cost;
  for (let r = 0; r < RESOURCE_CHANNEL_COUNT; r++) {
    const id = registry.resources.types[r]?.id;
    if (id === undefined) continue;
    const amount = costAmount(cost, id);
    if (amount) setPlayerStock(world, playerId, r, getPlayerStock(world, playerId, r) + amount);
  }
}

export function applyProductionOrders(session: EconomySession, commands: readonly PlayerCommand[]): PlayerCommand[] {
  const kept: PlayerCommand[] = [];
  for (const command of commands) {
    if (command.tick > session.world.tick) {
      kept.push(command);
      continue;
    }
    // A scheduled command can predate Regicide defeat; it must not start paid work afterward.
    if (session.world.players.defeated[command.playerId]) continue;
    if (command.type === "cancelLast") {
      cancelLast(session, command);
      continue;
    }
    if (command.type === "autoGather" || command.type === "clearRally" || command.type === "releaseResidents") {
      const {world,registry}=session,{buildingSlot:slot}=command;
      const {buildings:b,match:m}=world;
      if(!usesHomeOrdersRules(world) || !b.alive[slot] || b.owner[slot]!==command.playerId || !session.buildingComplete[slot])continue;
      const def=registry.buildings[b.typeIndex[slot]!];
      if(command.type==="clearRally"){
        const age=world.players.age[command.playerId]!;
        if(def && (registry.units.some(u=>trainsHere(registry,def.id,u,age)) || def.id==="mercenary_guild")){
          m.rallyX[slot]=m.rallyY[slot]=-1;
        }
      }else if(def?.id==="home_base"){
        if(command.type==="autoGather"){
          if(command.enabled)b.stateFlags[slot]=b.stateFlags[slot]!|BuildingFlag.AutoGather;
          else b.stateFlags[slot]=b.stateFlags[slot]!&~BuildingFlag.AutoGather;
        }else releaseHomeResidents(session,slot);
      }
      continue;
    }
    if (command.type === "rally") {
      const { buildingSlot, x, y } = command;
      const { buildings, match } = session.world;
      if (buildings.alive[buildingSlot] === 1 && buildings.owner[buildingSlot] === command.playerId &&
          x >= 0 && y >= 0 && x < fxFromInt(session.map.width) && y < fxFromInt(session.map.height)) {
        match.rallyX[buildingSlot] = x;
        match.rallyY[buildingSlot] = y;
      }
      continue;
    }
    if (command.type === "repair") {
      for (const id of command.entityIds) {
        if (session.world.entities.owner[id] === command.playerId) assignBuild(session, id, command.buildingSlot);
      }
      continue;
    }
    if (command.type === "build") {
      if (!command.entityIds.some((id) => session.world.entities.alive[id] === 1 &&
          session.world.entities.owner[id] === command.playerId && isCivilian(session, id))) continue;
      const tileX = fxFloorToInt(command.x);
      const tileY = fxFloorToInt(command.y);
      if (command.buildingId === "stone_wall" && command.entityIds.length > 0) {
        const start: TilePoint = { x: tileX, y: tileY };
        const end: TilePoint = { x: tileX, y: tileY };
        const placed = placeWallLine(session, command.playerId, start, end);
        const first = placed.slots[0];
        if (first !== undefined) {
          for (const id of command.entityIds) assignBuild(session, id, first);
        }
      } else {
        const placed = placeBuildingFoundation(session, command.playerId, command.buildingId, tileX, tileY);
        if (placed.ok && placed.slot !== undefined) {
          for (const id of command.entityIds) assignBuild(session, id, placed.slot);
        }
      }
      continue;
    }
    if (command.type === "train") {
      enqueueTrain(session, command.playerId, command.buildingSlot, command.unitId);
      continue;
    }
    kept.push(command);
  }
  return kept;
}

export function enqueueTrain(
  session: EconomySession,
  playerId: number,
  buildingSlot: number,
  unitId: string,
): { ok: boolean; reason?: string } {
  if(session.world.players.defeated[playerId]===1) return {ok:false,reason:"defeated"};
  const b = session.world.buildings;
  if (b.alive[buildingSlot] !== 1) return { ok: false, reason: "missing building" };
  if ((b.owner[buildingSlot] ?? 0) !== playerId) return { ok: false, reason: "not owner" };
  if (session.buildingComplete[buildingSlot] !== 1) return { ok: false, reason: "incomplete" };
  if ((b.queueCount[buildingSlot] ?? 0) >= QUEUE_SLOT_CAP) return { ok: false, reason: "queue full" };
  const building = session.registry.buildings[b.typeIndex[buildingSlot] ?? 0];
  const unit = session.registry.unitsById.get(unitId);
  if (building === undefined && unit === undefined) return { ok: false, reason: "unknown content" };
  if (unit === undefined && session.registry.mercenariesById.has(unitId)) {
    const merc = session.registry.mercenariesById.get(unitId);
    if (merc === undefined) return { ok: false, reason: "unknown content" };
    if (building === undefined || building.id !== "mercenary_guild") return { ok: false, reason: "wrong building" };
    const age = session.world.players.age[playerId] ?? 0;
    if (merc.unlock_age > age || merc.obsolete_age <= age) return { ok: false, reason: "age too low" };
    const pop = session.world.players.pop[playerId] ?? 0;
    const cap = session.world.players.popCap[playerId] ?? 0;
    if (pop + merc.pop > cap) return { ok: false, reason: "pop cap" };
    const {cost,ticks,applied}=trainingQuote(session.registry,-1,merc,trainingFlags(session.researched[playerId]));
    if (!canAfford(session, playerId, cost)) return { ok: false, reason: "cannot afford" };
    deductCost(session, playerId, cost);
    const item: QueueItem = { kind: "unit", id: unitId, remainingFx: fxDiv(fxFromInt(ticks),ticksPerSecondFx()), ...(applied?{trainingFlags:applied}:{}) };
    const queue = session.queues[buildingSlot];
    if (queue === undefined) return { ok: false, reason: "missing queue" };
    queue.push(item);
    b.queueCount[buildingSlot] = queue.length;
    return { ok: true };
  }
  if (building === undefined || unit === undefined) return { ok: false, reason: "unknown content" };
  if (unit.building_id !== building.id && !trainsHere(session.registry,building.id,unit,session.world.players.age[playerId]!))
    return {ok:false,reason:"wrong building"};
  if (unit.upgrade_line === "hero_warrior" && getLobbyMatch(session.world)?.config.gameModeId === "sovereign_hero") {
    // The one starting sovereign is the victory objective. A spare ruler
    // would keep a player alive when that sovereign is killed.
    return {ok:false,reason:"unique sovereign"};
  }
  if (unit.age > (session.world.players.age[playerId] ?? 0)) return { ok: false, reason: "age too low" };
  const pop = session.world.players.pop[playerId] ?? 0;
  const cap = session.world.players.popCap[playerId] ?? 0;
  if (pop + unit.pop > cap) return { ok: false, reason: "pop cap" };
  const { cost, ticks, applied } = trainingQuote(session.registry, hearthCiv(session.world, playerId), unit,trainingFlags(session.researched[playerId]));
  if (!canAfford(session, playerId, cost)) return { ok: false, reason: "cannot afford" };
  deductCost(session, playerId, cost);
  const item: QueueItem = { kind: "unit", id: unitId, remainingFx: fxDiv(fxFromInt(ticks), ticksPerSecondFx()), ...(applied?{trainingFlags:applied}:{}) };
  const queue = session.queues[buildingSlot];
  if (queue === undefined) return { ok: false, reason: "missing queue" };
  queue.push(item);
  b.queueCount[buildingSlot] = queue.length;
  return { ok: true };
}

function applyRally(session: EconomySession, buildingSlot: number, slot: number): void {
  const { match, entities: e } = session.world;
  const x = match.rallyX[buildingSlot] ?? -1, y = match.rallyY[buildingSlot] ?? -1;
  if (x < 0 || y < 0) {
    const {world,registry}=session,b=world.buildings;
    if(usesHomeOrdersRules(world) && isCivilian(session,slot) &&
       registry.buildings[b.typeIndex[buildingSlot]!]?.id==="home_base" &&
       (b.stateFlags[buildingSlot]!&BuildingFlag.AutoGather)){
      const site=chooseAutoGatherSite(session,slot);
      if(site!==undefined)assignGather(session,slot,site);
    }
    return;
  }
  // A resource tap snaps to its exact cell center. Other points keep
  // ordinary movement semantics even if they land near a deposit.
  if (isCivilian(session, slot) && x % fxFromInt(1) === FX_HALF && y % fxFromInt(1) === FX_HALF) {
    const sites = session.world.resourceSites;
    const tx = fxFloorToInt(x), ty = fxFloorToInt(y);
    for (let i = 0; i < sites.count; i++) {
      if (!sites.alive[i] || sites.tileX[i] !== tx || sites.tileY[i] !== ty ||
          session.siteKind[i] === SiteKind.Aquifer || isHerdSite(session.siteKind[i])) continue;
      // assignGather checks site capacity, ownership, depletion and reachability.
      if (assignRallyGather(session, slot, i)) return;
    }
  }
  e.orderType[slot] = OrderKind.Move;
  e.orderX[slot] = x;
  e.orderY[slot] = y;
  e.stateFlags[slot] = (e.stateFlags[slot] ?? 0) & ~EntityFlag.Idle;
}

function spawnTrainedUnit(session: EconomySession, buildingSlot: number, unitId: string): boolean {
  const ownerId = session.world.buildings.owner[buildingSlot] ?? 0;
  const def = session.registry.unitsById.get(unitId) ?? session.registry.mercenariesById.get(unitId);
  if (!def || (session.world.players.pop[ownerId] ?? 0) + def.pop > (session.world.players.popCap[ownerId] ?? 0)) return false;
  const box = footprint(session, buildingSlot);
  const spawn = def.armor_class === "naval_hull" ? "ship" : true;
  const sx=fxFromInt(box.x),sy=fxFromInt(box.y+box.h);
  const near = perimeterPoint(session.world,box,sx,sy,spawn);
  const perimeter=near&&spawn==="ship"&&getLobbyMatch(session.world)?.config.navalBerthVersion===2
    ?preferNavigableBerth(session.world,box,sx,sy,near):near;
  // Prefer normal unoccupied exits. A friendly auto-opening gate on the
  // exact rim is also a physical ground exit, unlike a hostile gate or
  // solid wall. Aircraft do not require a land exit at all.
  const grid=!perimeter && def.armor_class!=="air_unit" && def.armor_class!=="naval_hull"?
    tryGetCombatPathing(session.world)?.grid:undefined;
  const exit=perimeter ?? (def.armor_class==="air_unit" ? {
    x:fxFromInt(box.x)+fxFromInt(box.w)/2,y:fxFromInt(box.y)+fxFromInt(box.h)/2,
  } : grid ? perimeterPoint(session.world,box,sx,sy,true,(x,y)=>
    grid.inBounds(x,y) && grid.gateOwner[grid.index(x,y)]!>=0 && grid.isWalkable(x,y,ownerId)) : undefined);
  if (!exit) return false;
  const merc = session.registry.mercenariesById.get(unitId);
  if (merc !== undefined) {
    if (tryGetCombatPathing(session.world) === undefined) return false;
    attachAntiquity(session.world, session.registry);
    const owner = session.world.buildings.owner[buildingSlot] ?? 0;
    const mercIndex = session.registry.mercenaries.findIndex((entry) => entry.id === unitId);
    const slot = spawnEntity(session.world, {
      owner,
      typeIndex: session.registry.units.length + mercIndex,
      kind: 1,
      x: exit.x,
      y: exit.y,
      facing: 0,
      hp: merc.hp,
    });
    if (slot >= 0) {
      applyRally(session, buildingSlot, slot);
      session.world.players.pop[owner] = (session.world.players.pop[owner] ?? 0) + merc.pop;
      const combat = tryGetCombatPathing(session.world);
      if (combat !== undefined) combat.entityContentId[slot] = unitId;
      if (merc.armor_class === "stealth_bio") {
        session.world.entities.stateFlags[slot] =
          (session.world.entities.stateFlags[slot] ?? 0) | EntityFlag.Stealthed;
      }
    }
    return slot >= 0;
  }
  const unit = session.registry.unitsById.get(unitId);
  if (unit === undefined) return false;
  const owner = session.world.buildings.owner[buildingSlot] ?? 0;
  const slot = spawnEntity(session.world, {
    owner,
    typeIndex: unitTypeIndex(session.registry, unitId),
    kind: 0,
    x: exit.x,
    y: exit.y,
    facing: 0,
    hp: hearthUnitStats(session.registry, hearthCiv(session.world, owner), unit).hp+
      Math.round(unit.hp*unitHealthPct(session.registry,session.researched[owner],unit)/100),
  });
  if (slot >= 0) {
    applyRally(session, buildingSlot, slot);
    session.world.players.pop[owner] = (session.world.players.pop[owner] ?? 0) + unit.pop;
    const combat = tryGetCombatPathing(session.world);
    if (combat) {
      combat.entityContentId[slot] = unitId;
      const stats = combat.statsForSlot(slot);
      combat.firstHitReady[slot] = stats?.ramCharge ? 1 : 0;
      if (stats?.stealthCapable) session.world.entities.stateFlags[slot] = session.world.entities.stateFlags[slot]! | EntityFlag.Stealthed;
    }
  }
  return slot >= 0;
}

function stepConstruction(session: EconomySession): void {
  const e = session.world.entities;
  for (let i = 0; i < e.count; i++) {
    if (e.alive[i] !== 1 || session.world.players.defeated[e.owner[i]!]) continue;
    if (!isCivilian(session, i)) continue;
    if ((e.orderType[i] ?? 0) !== OrderKind.Build) continue;
    const target = session.buildTarget[i] ?? -1;
    if (target < 0 || !workRemaining(session, e.owner[i] ?? 0, target)) {
      continueOrIdleBuilder(session,i,target);
      continue;
    }
    const box = footprint(session, target);
    const x = e.posX[i] ?? 0, y = e.posY[i] ?? 0;
    const inside = x >= fxFromInt(box.x) && x < fxFromInt(box.x + box.w) &&
      y >= fxFromInt(box.y) && y < fxFromInt(box.y + box.h);
    if (!inside && atWall(session, i, box)) {
      e.orderX[i] = x;
      e.orderY[i] = y;
      const wall = nearestWall(box, x, y);
      e.facing[i] = fxAtan2(wall.y - y, wall.x - x);
      continue;
    }
    const point = workPoint(session.world, i, box);
    if (point) moveToward(session, i, point.x, point.y);
    else continueOrIdleBuilder(session,i,target);
  }

  const b = session.world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if (b.alive[slot] !== 1 || session.world.players.defeated[b.owner[slot]!]) continue;
    if (session.buildingComplete[slot] === 1) {
      // Repairs consume civilian time. One worker restores 1% of the structure per second.
      if ((b.hp[slot] ?? 0) < (b.hpMax[slot] ?? 0) && session.world.tick % SIM_TICK_HZ === 0) {
        const n = buildersOn(session, slot);
        const max = b.hpMax[slot] ?? 0;
        if (n > 0) {
          const pct=session.researched[b.owner[slot]!]!.has("tech_a18_eco")?value(session.registry,"tech_a18_eco"):0;
          b.hp[slot] = Math.min(max, (b.hp[slot] ?? 0) + Math.round(Math.max(1, Math.trunc(max / 100)) * n*(100+pct)/100));
        }
      }
      continue;
    }
    const builders = buildersOn(session, slot);
    if (builders <= 0) continue;
    const def = session.registry.buildings[b.typeIndex[slot] ?? 0];
    if (def === undefined) continue;
    const { seconds } = hearthBuildingStats(session.registry, hearthCiv(session.world, b.owner[slot]!), def);
    const totalTicks = Math.max(1,Math.round(constructionSeconds(session.registry,session.researched[b.owner[slot]!],def.id,seconds) * SIM_TICK_HZ));
    const progressPerTick = fxDiv(fxFromInt(builders), fxFromInt(totalTicks));
    const old = b.buildProgress[slot] ?? 0;
    const progress = Math.min(fxFromInt(1), fxAdd(old, progressPerTick));
    b.buildProgress[slot] = progress;
    const max = b.hpMax[slot] ?? def.hp;
    const gained = Math.trunc(progress * max / fxFromInt(1)) - Math.trunc(old * max / fxFromInt(1));
    b.hp[slot] = Math.min(max, (b.hp[slot] ?? 0) + gained);
    if ((b.buildProgress[slot] ?? 0) >= fxFromInt(1)) {
      const remainingHp = b.hp[slot] ?? 0;
      completeBuilding(session, slot);
      // First Watch counts completions even if the wall later falls.
      if (session.prologue && b.owner[slot] === 0 && def.id === "palisade_wall") session.prologue.walls++;
      // Finishing a foundation must not erase damage suffered during construction.
      b.hp[slot] = remainingHp;
      for (let i = 0; i < e.count; i++) {
        if (e.alive[i] !== 1) continue;
        if (e.orderType[i] !== OrderKind.Build || session.buildTarget[i] !== slot) continue;
        continueOrIdleBuilder(session,i,slot);
      }
    }
  }
}

function stepQueues(session: EconomySession): void {
  const b = session.world.buildings;
  const dt = fxDiv(fxFromInt(1), ticksPerSecondFx());
  for (let slot = 0; slot < b.count; slot++) {
    if (b.alive[slot] !== 1 || session.world.players.defeated[b.owner[slot]!]) continue;
    if (session.buildingComplete[slot] !== 1) continue;
    const queue = session.queues[slot];
    if (queue === undefined || queue.length === 0) continue;
    const head = queue[0];
    if (head === undefined || head.kind !== "unit") continue;
    const owner=b.owner[slot]!;
    const troop=(session.world.players.age[owner]??0)>=16 ? session.registry.unitsById.get(head.id):undefined;
    const rate=troop?tetherTime(session.registry,troop,enjoysWonder(session,owner,"wonder_orbital_elevator")):1;
    head.remainingFx = Math.max(0, head.remainingFx - Math.round(dt/rate));
    if (head.remainingFx === 0 && spawnTrainedUnit(session, slot, head.id)) {
      if (session.prologue && b.owner[slot] === 0 && head.id === "spiked_ram_cart") session.prologue.ram = true;
      queue.shift();
      b.queueCount[slot] = queue.length;
    }
  }
}

export function stepProduction(session: EconomySession, persist = true): void {
  const kept = applyProductionOrders(session, session.world.commandQueue.commands);
  session.world.commandQueue.commands = kept;
  session.world.commandQueue.count = kept.length;
  stepConstruction(session);
  stepQueues(session);
  if (persist) syncSessionQueuesToMatch(session);
}
