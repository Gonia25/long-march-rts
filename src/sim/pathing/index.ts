/**
 * Deterministic flow-field pathing, local avoidance, and friendly gates.
 */

import {
  FX_HALF_PI,
  FX_PI,
  fxAbs,
  fxAdd,
  fxAtan2,
  fxDistSq,
  fxDiv,
  fxFloorToInt,
  fxFromInt,
  fxMul,
  fxSub,
  type Fixed,
} from "../math/fixed";
import type { DataRegistry } from "../data/registry";
import type { SimWorld } from "../worldState";
import { applyLocalAvoidance, clampToSpeed, cornerDetour, indexUnits, tileOf } from "./avoidance";
import { ContactPoints } from "./contact";
import { isHistoricalRiverViewer } from "./historicalRiverReplay";
import { besideTerrainCorner,clearRoute, routeStep } from "./route";
import { buildingBox, nearestWall, perimeterPoint } from "./perimeter";
import { EntityFlag, worldTileMap } from "../worldState";
import { clampWorld, fxLen, speedPerTick } from "./fxUtil";
import { clearOccupiedSoloLanding, flankGoal, marchGoal } from "./formation";
import { stepGates } from "./gates";
import {
  ORDER_ATTACK,
  ORDER_ATTACK_MOVE,
  ORDER_PATROL,
  isAttackMarch,
  reversePatrol,
  ORDER_HOLD,
  ORDER_MOVE,
  ORDER_NONE,
  ORDER_PERSIST_MOVE,
  TARGET_UNIT,
  TARGET_BUILDING,
  STANCE_HOLD,
  STANCE_STAND_GROUND,
  getCombatPathing,
  isStealthed,
  type CombatPathingSession,
} from "./session";
import {usesCorrectedGameplayRules,usesCrowdNavigationRules,usesStableCrowdNavigationRules,usesCrowdRecoveryRules} from "../serialization/matchRules";
import { friendlySupportMask } from "../world/friendlySupport";
import { heroSpeedFactorFx } from "../systems/heroes";
import { mercenarySpeedFactorFx } from "../systems/mercenaries";

export { attachCombatPathing, getCombatPathing, spawnCatalogBuilding, spawnCatalogUnit } from "./session";
export type { AttachCombatPathingOptions, CombatPathingDocs, CombatPathingSession } from "./session";
export { NavGrid } from "./navgrid";
export { FlowFieldCache, buildFlowField } from "./flowField";
export { loadCombatPathingRules } from "./rules";

function wrapAngle(delta: Fixed): Fixed {
  let d = delta | 0;
  while (d > FX_PI) d -= FX_PI * 2;
  while (d < -FX_PI) d += FX_PI * 2;
  return d;
}

function rearArcGoal(
  session: CombatPathingSession,
  slot: number,
  targetSlot: number,
): { x: Fixed; y: Fixed } | undefined {
  const stats = session.statsForSlot(slot);
  if (stats === undefined || stats.backstabArcDeg <= 0) return undefined;
  const e = session.world.entities;
  const facing = e.facing[targetSlot] ?? 0;
  const rear = wrapAngle(fxAdd(facing, FX_PI));
  const tx = e.posX[targetSlot] ?? 0;
  const ty = e.posY[targetSlot] ?? 0;
  const range = stats.rangeFx;
  // Place the assassin on the rear axis at melee range using integer octant steps
  // derived from the rear angle, avoiding Math.sin/cos.
  const oct = rearOctant(rear);
  const step = range;
  return {
    x: fxAdd(tx, oct.dx === 0 ? 0 : oct.dx > 0 ? step : -step),
    y: fxAdd(ty, oct.dy === 0 ? 0 : oct.dy > 0 ? step : -step),
  };
}

function rearOctant(angle: Fixed): { dx: number; dy: number } {
  const a = wrapAngle(angle);
  const eighth = (FX_PI / 8) | 0;
  if (fxAbs(a) <= eighth) return { dx: 1, dy: 0 };
  if (fxAbs(fxSub(a, FX_PI)) <= eighth || fxAbs(fxAdd(a, FX_PI)) <= eighth) return { dx: -1, dy: 0 };
  if (fxAbs(fxSub(a, FX_HALF_PI)) <= eighth) return { dx: 0, dy: 1 };
  if (fxAbs(fxAdd(a, FX_HALF_PI)) <= eighth) return { dx: 0, dy: -1 };
  if (a > 0 && a < FX_HALF_PI) return { dx: 1, dy: 1 };
  if (a > FX_HALF_PI) return { dx: -1, dy: 1 };
  if (a < 0 && a > -FX_HALF_PI) return { dx: 1, dy: -1 };
  return { dx: -1, dy: -1 };
}

/** Keep a marching healer a healing radius behind the line once combat
 * starts, even before the first wound. A direct move always overrides. */
function escortGoal(session: CombatPathingSession, id: number, reach: Fixed): { x: Fixed; y: Fixed } | undefined {
  const { entities: e } = session.world;
  const friendly=friendlySupportMask(session.world,e.owner[id]!);
  const x = e.posX[id] ?? 0, y = e.posY[id] ?? 0;
  const radius = (reach + fxFromInt(3)) ** 2;
  let best = radius, front = radius, escort = -1, target = -1;
  for (let ally = 0; ally < e.count; ally++) {
    if (ally === id || !e.alive[ally] || !(friendly&(1<<e.owner[ally]!))) continue;
    const fighting = session.targetKind[ally] || e.cooldown[ally];
    const injured = e.hp[ally] !== e.hpMax[ally];
    if (!fighting && !injured) continue;
    const d = ((e.posX[ally] ?? 0) - x) ** 2 + ((e.posY[ally] ?? 0) - y) ** 2;
    if (fighting && d < front) { front = d; escort = ally; }
    if (!injured || d >= best) continue;
    const armor = session.statsForSlot(ally)?.armorClass;
    if (armor !== "light_bio" && armor !== "heavy_bio" && armor !== "cavalry" && armor !== "stealth_bio") continue;
    best = d;
    target = ally;
  }
  if (target < 0) { target = escort; best = front; }
  if (target < 0) return marchGoal(session, id);
  if (best <= reach * reach) return;
  return { x: e.posX[target] ?? 0, y: e.posY[target] ?? 0 };
}

/** A short step back between casts gives a nearby clubman room to
 * intercept. Never cancel a focus command, walk through a wall, or kite
 * without a screen. Limit it to the middle third of a sling cooldown. */
function screenStep(
  session: CombatPathingSession, id: number, target: number,
  x: Fixed, y: Fixed, tx: Fixed, ty: Fixed, cooldown: Fixed,
): { x: Fixed; y: Fixed } | undefined {
  const e = session.world.entities;
  const phase = (e.cooldown[id] ?? 0) * fxFromInt(3);
  const duration = cooldown * session.rules.ticksPerSecond;
  if (phase <= duration || phase > 2 * duration) return;
  const enemy = session.statsForSlot(target);
  if (!enemy?.attack || enemy.id === "civilian" || enemy.rangeFx >= fxFromInt(2)) return;
  for (let ally = 0; ally < e.count; ally++) {
    if (!e.alive[ally] || e.owner[id] !== e.owner[ally]) continue;
    const dx = (e.posX[ally] ?? 0) - tx, dy = (e.posY[ally] ?? 0) - ty;
    if (dx * dx + dy * dy > fxFromInt(3) ** 2) continue;
    const role = session.statsForSlot(ally)?.id;
    if (role !== "clubman" && role !== "hero_a1") continue;
    const step = clampToSpeed(x - tx, y - ty, fxFromInt(1));
    const gx = x + step.x, gy = y + step.y;
    if (clearRoute(session.grid, e.owner[id] ?? 0, x, y, gx, gy)) return { x: gx, y: gy };
    return;
  }
}

function desiredGoal(session: CombatPathingSession, slot: number, contacts: ContactPoints): { x: Fixed; y: Fixed } | undefined {
  const e = session.world.entities;
  const order = e.orderType[slot] ?? ORDER_NONE;
  if (order === ORDER_HOLD || (e.stance[slot] ?? 0) === STANCE_HOLD) return undefined;
  if ((session.stunTicks[slot] ?? 0) > 0) return undefined;

  if (order === ORDER_ATTACK || isAttackMarch(order)) {
    const target = e.orderTarget[slot] ?? -1;
    const kind = session.targetKind[slot] ?? 0;
    const x = e.posX[slot] ?? 0, y = e.posY[slot] ?? 0;
    const stats = session.statsForSlot(slot);
    const range = stats?.rangeFx ?? 0;
    if (order === ORDER_ATTACK_MOVE && stats?.id === "hearth_shaman") return escortGoal(session, slot, range);
    if (kind === TARGET_UNIT && target >= 0 && e.alive[target] === 1) {
      const tx = e.posX[target] ?? 0, ty = e.posY[target] ?? 0;
      const bonus = range > fxFromInt(2) &&
        session.grid.elevationAt(tileOf(x), tileOf(y)) > session.grid.elevationAt(tileOf(tx), tileOf(ty))
        ? session.rules.highGround.downhillRangeBonusFx : 0;
      const d = (tx - x) ** 2 + (ty - y) ** 2;
      if (isAttackMarch(order) && stats?.id === "rock_slinger" && d < fxFromInt(3) ** 2) {
        const retreat = screenStep(session, slot, target, x, y, tx, ty, stats.cooldownFx);
        if (retreat) return retreat;
      }
      if (isAttackMarch(order) && range < fxFromInt(2) && d > fxFromInt(3) ** 2) {
        const flank = flankGoal(session, slot, x, y, tx, ty);
        if (flank) return flank;
      }
      if (range > 0 && d <= (range + bonus + fxFromInt(3)) ** 2 && !isStealthed(session, slot)) {
        return contacts.approach(session, slot, target, x, y, tx, ty, range + bonus);
      }
      if (range > 0 && d <= (range + bonus) ** 2) return undefined;
      const rear = rearArcGoal(session, slot, target);
      if (rear !== undefined && isStealthed(session, slot)) return rear;
      return { x: tx, y: ty };
    }
    if (kind === TARGET_BUILDING && target >= 0 && session.world.buildings.alive[target] === 1) {
      const def = session.buildingStats(target);
      const box = buildingBox(session.world, target, def?.footprintW ?? 1, def?.footprintH ?? 1);
      const wall = nearestWall(box, x, y);
      if (range > 0 && (wall.x - x) ** 2 + (wall.y - y) ** 2 <= (range + fxFromInt(3)) ** 2) {
        return contacts.approach(session, slot, target, x, y, wall.x, wall.y, range, box);
      }
      return perimeterPoint(session.world, box, x, y);
    }
    if (isAttackMarch(order)) return marchGoal(session, slot);
    return { x: session.lastTargetX[slot] ?? 0, y: session.lastTargetY[slot] ?? 0 };
  }

  if (order === ORDER_MOVE) return marchGoal(session, slot);
  if (order === ORDER_PERSIST_MOVE) return marchGoal(session, slot);

  if (order >= 10) {
    return { x: e.orderX[slot] ?? 0, y: e.orderY[slot] ?? 0 };
  }

  return undefined;
}

function currentSpeed(session: CombatPathingSession, slot: number): Fixed {
  const stats = session.statsForSlot(slot);
  if (stats === undefined) return 0;
  let speed = stats.speedFx;
  const escapeLeft = session.escapeTicks[slot] ?? 0;
  if (escapeLeft > 0 && stats.escapeBoostPct > 0) {
    speed = fxAdd(speed, fxDiv(fxMul(speed, fxFromInt(stats.escapeBoostPct)), fxFromInt(100)));
  }
  speed = fxMul(speed, mercenarySpeedFactorFx(session.world, slot));
  speed = fxMul(speed, heroSpeedFactorFx(session.world, slot));
  return speed;
}

function tryStep(
  session: CombatPathingSession,
  slot: number,
  nextX: Fixed,
  nextY: Fixed,
): { x: Fixed; y: Fixed } {
  const owner = session.world.entities.owner[slot] ?? 0;
  const tx = fxFloorToInt(nextX);
  const ty = fxFloorToInt(nextY);
  const curX = session.world.entities.posX[slot] ?? 0;
  const curY = session.world.entities.posY[slot] ?? 0;
  // A separation impulse must respect the same corner rule as the flow search.
  if (session.grid.isWalkable(tx, ty, owner) &&
      (tx === tileOf(curX) || ty === tileOf(curY) ||
      (session.grid.isWalkable(tx, tileOf(curY), owner) && session.grid.isWalkable(tileOf(curX), ty, owner)))) {
    return { x: nextX, y: nextY };
  }
  if (session.grid.isWalkable(fxFloorToInt(nextX), fxFloorToInt(curY), owner)) {
    return { x: nextX, y: curY };
  }
  if (session.grid.isWalkable(fxFloorToInt(curX), fxFloorToInt(nextY), owner)) {
    return { x: curX, y: nextY };
  }
  return { x: curX, y: curY };
}

// Ground ranks and workers ignore overhead aircraft, not naval hulls
// sharing a ford. Cache immutable catalog classifications by registry.
const airTypes=new WeakMap<DataRegistry,Uint8Array>();
function collisionBodyTypes(registry:DataRegistry):Uint8Array{
  let types=airTypes.get(registry);
  if(!types){
    types=Uint8Array.from([...registry.units,...registry.mercenaries],u=>u.armor_class==="air_unit"?0:1);
    airTypes.set(registry,types);
  }
  return types;
}

/** Advance every live unit one deterministic pathing tick. */
export function stepPathing(world: SimWorld, terrainReady = false): void {
  const session = getCombatPathing(world);
  if (!terrainReady) session.grid.syncFromTileMap(worldTileMap(world));
  stepGates(session);
  const e = world.entities;
  const bodyTypes=collisionBodyTypes(session.registry);
  // Pure ground matches keep the original spatial index and avoid extra
  // per-neighbour checks. Allocate the separate filter only when needed.
  let collisionBody:((id:number)=>boolean)|undefined;
  for(let id=0;id<e.count;id++){
    if(e.alive[id] && bodyTypes[e.typeIndex[id]!]===0){
      collisionBody=(other:number)=>bodyTypes[e.typeIndex[other]!]!==0;
      break;
    }
  }
  const nearby = indexUnits(world,collisionBody);
  const contacts = ContactPoints.begin(session);
  const corrected=usesCorrectedGameplayRules(world);
  const crowdNavigation=usesCrowdNavigationRules(world);
  const stableNavigation=usesStableCrowdNavigationRules(world);
  const recoveryNavigation=usesCrowdRecoveryRules(world);
  const crowdStride=Math.max(3,Math.ceil(e.count/48));
  const historicalRiver=isHistoricalRiverViewer(world);

  for (let slot = 0; slot < e.count; slot++) {
    const moved = session.movedThisTick[slot];
    session.movedThisTick[slot] = 0;
    if (e.alive[slot] !== 1) continue;
    // Specialists integrate once in stepAirUnits/stepNavalUnits. Applying
    // the land grid here too can eject an aircraft from its hangar, double
    // its speed or terminate a ship's order at the nearest patch of land.
    const index = e.typeIndex[slot]!;
    const armor = (session.registry.units[index] ?? session.registry.mercenaries[index - session.registry.units.length])?.armor_class;
    if (armor === "air_unit" || armor === "naval_hull") continue;
    if ((session.stunTicks[slot] ?? 0) > 0) {
      session.stunTicks[slot] = (session.stunTicks[slot] ?? 0) - 1;
      continue;
    }
    const owner = e.owner[slot] ?? 0;
    const previousX = tileOf(e.posX[slot] ?? 0), previousY = tileOf(e.posY[slot] ?? 0);
    // A foundation may be laid around a worker. Push that worker onto its
    // perimeter once, rather than leaving the unit trapped inside a new wall.
    if (world.match.occupied[session.grid.index(previousX, previousY)] &&
        !session.grid.isWalkable(previousX, previousY, owner)) {
      const tile = session.grid.nearestWalkable(previousX, previousY, owner);
      nearby?.moved(slot, e.posX[slot] ?? 0, e.posY[slot] ?? 0, fxFromInt(tile.x), fxFromInt(tile.y));
      e.posX[slot] = fxFromInt(tile.x) + 32768;
      e.posY[slot] = fxFromInt(tile.y) + 32768;
    }
    const stance = e.stance[slot] ?? 0;
    if (stance === STANCE_HOLD || stance === STANCE_STAND_GROUND) continue;

    if(corrected)clearOccupiedSoloLanding(session,slot,nearby);
    const goal = desiredGoal(session, slot, contacts);
    if (goal === undefined) continue;

    const stats = session.statsForSlot(slot);
    if (stats === undefined) continue;

    const px = e.posX[slot] ?? 0;
    const py = e.posY[slot] ?? 0;
    if ((e.orderType[slot] ?? 0) >= 10 && px === goal.x && py === goal.y) continue;
    const grid=session.grid;
    const curX=tileOf(px),curY=tileOf(py);
    const terrainCorner=stableNavigation&&besideTerrainCorner(grid,owner,curX,curY);
    const waypoint = !stableNavigation && "direct" in goal && goal.direct ? goal : routeStep(session, owner, px, py, goal.x, goal.y, stableNavigation,terrainCorner);
    const dirX = fxSub(waypoint.x, px);
    const dirY = fxSub(waypoint.y, py);

    const len = fxLen(dirX, dirY);
    let step = speedPerTick(currentSpeed(session, slot), session.rules.ticksPerSecond);
    // Shorten the last few strides into melee. Preserve full marching
    // speed and the longer wind-up of a charging ram.
    if (session.targetKind[slot] === TARGET_UNIT && !stats.ramCharge && stats.rangeFx < fxFromInt(2)) {
      step = Math.min(step, Math.max(Math.floor(step * 2 / 3), len >> 2));
    }
    let vx = 0;
    let vy = 0;
    if (len > 0 && len <= step) {
      vx = dirX;
      vy = dirY;
    } else if (len > 0) {
      vx = fxDiv(fxMul(dirX, step), len);
      vy = fxDiv(fxMul(dirY, step), len);
    }

    const heading = moved && session.targetKind[slot] ? rearOctant(e.facing[slot] ?? 0) : undefined;
    const nearObstacle=!historicalRiver && step>0 && len>0 && !!session.targetKind[slot] && (!grid.isWalkable(curX-1,curY,owner)||!grid.isWalkable(curX+1,curY,owner)||!grid.isWalkable(curX,curY-1,owner)||!grid.isWalkable(curX,curY+1,owner));
    // A lateral avoidance step must not lose the already established path
    // when a fractional step moves around terrain. This is general
    // walking geometry, independent of the order's eventual purpose.
    // Marked routeStep always returns an already traversable waypoint.
    const routeSafe=terrainCorner?(sx:Fixed,sy:Fixed)=>{
      const nx=px+sx,ny=py+sy;
      if(!sx&&!sy)return true;
      return clearRoute(grid,owner,px,py,nx,ny)&&clearRoute(grid,owner,nx,ny,waypoint.x,waypoint.y);
    }:undefined;
    const allowStep=nearObstacle?(sx:Fixed,sy:Fixed)=>{
      if(!sx&&!sy)return true;
      if(sx*vx+sy*vy < (vx*vx+vy*vy)/8)return false;
      const nx=px+sx,ny=py+sy;
      return clearRoute(grid,owner,px,py,nx,ny) && clearRoute(grid,owner,nx,ny,waypoint.x,waypoint.y);
    }:undefined;
    let avoided = applyLocalAvoidance(world, slot, vx, vy, nearby, stats.rangeFx, heading,undefined,collisionBody,stableNavigation,recoveryNavigation);
    const initialAvoided=avoided;
    const initialRouteOK=!routeSafe||routeSafe(avoided.x,avoided.y);
    if(!initialRouteOK)avoided=applyLocalAvoidance(world,slot,vx,vy,nearby,stats.rangeFx,heading,routeSafe,collisionBody,stableNavigation,recoveryNavigation);
    if(allowStep && (!allowStep(avoided.x,avoided.y)||avoided.x*vx+avoided.y*vy < (vx*vx+vy*vy)/3)){
      avoided=applyLocalAvoidance(world,slot,vx,vy,nearby,stats.rangeFx,undefined,allowStep,collisionBody,stableNavigation,recoveryNavigation);
      if(avoided.x*vx+avoided.y*vy < (vx*vx+vy*vy)/3){
        // Local recovery uses the same waypoint as ordinary walking.
        const localGoal=stableNavigation?waypoint:goal;
        avoided=cornerDetour(world,slot,step,localGoal.x,localGoal.y,(x,y,nx,ny)=>clearRoute(grid,owner,x,y,nx,ny),nearby,collisionBody,false,stableNavigation?(sx,sy)=>sx*vx+sy*vy>=0:undefined)??avoided;
      }
    }
    // A unit with a real, nonzero requested movement may be physically
    // trapped by a nearby body. Re-use the general local pocket search
    // around its existing route waypoint (never change order or target).
    // In small scenes the established steering is already adequate. Only
    // admit the extra search in larger crowds, and stagger it by slot/tick
    // to cap its CPU cost without changing the existing small-scene motion.
    if(recoveryNavigation&&routeSafe&&(!initialRouteOK||avoided!==initialAvoided)&&!routeSafe(avoided.x,avoided.y)){
      avoided={x:0,y:0};
    }
    let provenAlternate=false;
    if(crowdNavigation && (e.count>=96||recoveryNavigation) && len>step*2 && (slot+world.tick)%crowdStride===0 &&
      (avoided.x*avoided.x+avoided.y*avoided.y) < step*step/100){
      const recovery=cornerDetour(world,slot,step,waypoint.x,waypoint.y,(x,y,nx,ny)=>clearRoute(grid,owner,x,y,nx,ny),nearby,collisionBody,true,recoveryNavigation?routeSafe:undefined);
      if(recovery)avoided=recovery;
      else if(recoveryNavigation&&!moved&&(slot+world.tick)%(crowdStride*3)===0){
        const wider=cornerDetour(world,slot,step,waypoint.x,waypoint.y,(x,y,nx,ny)=>clearRoute(grid,owner,x,y,nx,ny),nearby,collisionBody,true,undefined,11,routeSafe?(x,y)=>clearRoute(grid,owner,x,y,waypoint.x,waypoint.y):undefined);
        if(wider){avoided=wider;provenAlternate=true;}
      }
    }
    if(routeSafe&&!provenAlternate&&(!initialRouteOK||avoided!==initialAvoided)&&!routeSafe(avoided.x,avoided.y)){avoided={x:0,y:0};}
    const clamped = clampToSpeed(avoided.x, avoided.y, step);
    const nextX = clampWorld(fxAdd(px, clamped.x), session.grid.width);
    const nextY = clampWorld(fxAdd(py, clamped.y), session.grid.height);
    let placed = tryStep(session, slot, nextX, nextY);
    if (placed.x !== nextX || placed.y !== nextY) {
      // A neighbour's separation force can aim into a corner, then slide
      // backwards along the wall forever. Fall back to the unobstructed
      // component of the original path when that makes better progress.
      const direct = tryStep(session, slot, clampWorld(px + vx, session.grid.width), clampWorld(py + vy, session.grid.height));
      if ((direct.x - placed.x) * dirX + (direct.y - placed.y) * dirY > 0) placed = direct;
    }
    if (placed.x !== px || placed.y !== py) {
      e.facing[slot] = fxAtan2(fxSub(placed.y, py), fxSub(placed.x, px));
      nearby?.moved(slot, px, py, placed.x, placed.y);
      e.posX[slot] = placed.x;
      e.posY[slot] = placed.y;
      session.movedThisTick[slot] = 1;
      // Following a knocked-back target during recovery is not a new charge.
      if (stats.ramCharge && !e.cooldown[slot]) session.firstHitReady[slot] = 1;
    }

    const order = e.orderType[slot] ?? 0;
    if (order === ORDER_MOVE || order === ORDER_PERSIST_MOVE ||
        (isAttackMarch(order) && (e.orderTarget[slot] ?? -1) < 0)) {
      const distSq = fxDistSq(e.posX[slot] ?? 0, e.posY[slot] ?? 0, goal.x, goal.y);
      // Fixed-point rounding must not strand an actor just outside arrival.
      const arrivalStep=stableNavigation?step+8:step;
      if (distSq <= BigInt(arrivalStep) * BigInt(arrivalStep) || len === 0) {
        if(order===ORDER_PATROL){
          const noProgress=len===0 && (px-session.corridorX[slot]!)**2+(py-session.corridorY[slot]!)**2<(fxFromInt(1)/2)**2;
          reversePatrol(world,slot,goal.x,goal.y,noProgress);
        } else if (order === ORDER_PERSIST_MOVE) {
          e.orderType[slot] = ORDER_HOLD;
          e.stance[slot] = 0;
          session.persistHold[slot] = 1;
          session.targetKind[slot] = 0;
          e.orderTarget[slot] = -1;
          world.match.formationCell[slot] = -1;
        } else {
          e.orderType[slot] = ORDER_NONE;
          world.match.formationCell[slot] = -1;
          e.stateFlags[slot] = (e.stateFlags[slot] ?? 0) | EntityFlag.Idle;
        }
      }
    }
  }
}
