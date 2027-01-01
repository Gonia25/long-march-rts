import { recruitFerry } from "./amphibious";
/**
 * CounterCompDirector: choose trainable units from the 10×10 armor/damage
 * matrix against Fog-of-War scouted enemy composition.
 */

import { fxFromInt, fxMul, fxToInt, type Fixed } from "../math/fixed";
import { preferAccessibleArmy, reserveForAge, reserveForConstruction, navalOrAir, needsAccessibleAirGroup, localDanger } from "./lateStrategy";
import { waterFocusedMap } from "./strategicMap";
import { getLobbyMatch, usesCorrectedGameplayRules } from "../serialization/matchRules";
import type { UnitDef } from "../data/schema";
import { canAfford, latestLineUnit, trainingCostResolver } from "./content";
import { cmdTick, pushCommand } from "./commands";
import { getPlayerStock } from "../worldState";
import type { DirectorContext } from "./types";

export interface CounterScore {
  unitId: string;
  score: number;
}

function scoutedArmorWeights(ctx: DirectorContext): Map<string, number> {
  const weights = new Map<string, number>();
  for (const enemy of ctx.perception.scoutedEnemies) {
    weights.set(enemy.armorClass, (weights.get(enemy.armorClass) ?? 0) + 1);
  }
  for (const enemy of ctx.perception.visibleEnemyBuildings) {
    weights.set(enemy.armorClass, (weights.get(enemy.armorClass) ?? 0) + 1);
  }
  return weights;
}

function scoutedNames(ctx: DirectorContext): Map<string, number> {
  const registry = ctx.runtime.registry;
  const names = new Map<string, number>();
  for (const enemy of ctx.perception.scoutedEnemies) {
    const def = registry.unitsById.get(enemy.typeId) ?? registry.mercenariesById.get(enemy.typeId);
    if (def) names.set(def.name, (names.get(def.name) ?? 0) + 1);
  }
  return names;
}

export function scoreUnitAgainstScouted(
  ctx: DirectorContext,
  unit: UnitDef,
  armorWeights: Map<string, number>,
): number {
  return scoreWithNames(ctx, unit, armorWeights, scoutedNames(ctx));
}

function scoreWithNames(
  ctx: DirectorContext,
  unit: UnitDef,
  armorWeights: Map<string, number>,
  names: ReadonlyMap<string, number>,
): number {
  const registry = ctx.runtime.registry;
  let scoreFx: Fixed = 0;
  for (const [armor, count] of armorWeights) {
    const multiplier = registry.damageMultiplierFx(unit.damage_class, armor);
    scoreFx = (scoreFx + fxMul(multiplier, fxFromInt(count))) | 0;
  }
  for (const counterName of unit.counters) {
    // Repeated addition modulo 2^32. Multiply after conversion so even
    // extreme group sizes preserve the original wrap, without saturating.
    scoreFx = (scoreFx + fxFromInt(1) * (names.get(counterName) ?? 0)) | 0;
  }
  return fxToInt(scoreFx) * 1000 + unit.attack;
}

export function chooseCounterUnit(ctx: DirectorContext, eligible?: (unit: UnitDef) => boolean): UnitDef | undefined {
  const registry = ctx.runtime.registry;
  const armorWeights = scoutedArmorWeights(ctx);
  const lines = new Set<string>();
  for (const unit of registry.units) {
    if (unit.upgrade_line === "civilian") continue;
    if (unit.upgrade_line === "hero_warrior") continue;
    if (unit.building_id === "home_base") continue;
    if (unit.age > ctx.perception.age) continue;
    lines.add(unit.upgrade_line);
  }

  let names: Map<string, number> | undefined;
  let best: UnitDef | undefined;
  let bestScore = -1;
  for (const line of lines) {
    const unit = latestLineUnit(registry, ctx.perception.age, line);
    if (unit === undefined || (eligible && !eligible(unit))) continue;
    const buildingReady = ctx.perception.ownBuildings.some((slot) => {
      if ((ctx.runtime.completedBuildings[slot] ?? 0) !== 1) return false;
      const def = registry.buildings[ctx.world.buildings.typeIndex[slot] ?? 0];
      return def?.id === unit.building_id;
    });
    if (!buildingReady) continue;
    const score = armorWeights.size === 0
      ? unit.attack
      : scoreWithNames(ctx, unit, armorWeights, names ??= scoutedNames(ctx));
    if (score > bestScore || (score === bestScore && (best === undefined || unit.id < best.id))) {
      best = unit;
      bestScore = score;
    }
  }
  return best;
}

function productionSlot(ctx: DirectorContext, buildingId: string): number | undefined {
  for (const slot of ctx.perception.ownBuildings) {
    if ((ctx.runtime.completedBuildings[slot] ?? 0) !== 1) continue;
    const def = ctx.runtime.registry.buildings[ctx.world.buildings.typeIndex[slot] ?? 0];
    if (def?.id !== buildingId) continue;
    if ((ctx.world.buildings.queueCount[slot] ?? 0) > 0) continue;
    return slot;
  }
  return undefined;
}

export function runCounterCompDirector(ctx: DirectorContext): void {
  const costOf=trainingCostResolver(ctx);

  if(getLobbyMatch(ctx.world)&&ctx.perception.age>=4 && waterFocusedMap(ctx) &&
      !ctx.perception.scoutedEnemies.length&&!ctx.perception.visibleEnemyBuildings.length){
    const registry=ctx.runtime.registry;
    const isScout=(u:UnitDef)=>u.upgrade_line==="scout_detector" && u.armor_class==="air_unit";
    const ownsAirScout=ctx.perception.military.some(i=>{const u=registry.units[ctx.world.entities.typeIndex[i]??-1];return u&&isScout(u);});
    if(!ownsAirScout){
      const scout=registry.units.filter(u=>u.age<=ctx.perception.age&&isScout(u)&&productionSlot(ctx,u.building_id)!==undefined&&canAfford(ctx.world,registry,ctx.playerId,costOf(u))).sort((a,b)=>b.age-a.age||a.id.localeCompare(b.id))[0];
      if(scout&&issueScout(ctx,scout))return;
    }
    const isNavalScout=(u:UnitDef)=>u.upgrade_line==="naval_light_warship";
    const ownsBoat=ctx.perception.military.some(i=>{const u=registry.units[ctx.world.entities.typeIndex[i]??-1];return u&&isNavalScout(u);});
    if(!ownsBoat){
      const ship=registry.units.filter(u=>u.age<=ctx.perception.age&&isNavalScout(u)&&productionSlot(ctx,u.building_id)!==undefined&&canAfford(ctx.world,registry,ctx.playerId,costOf(u))).sort((a,b)=>b.age-a.age||a.id.localeCompare(b.id))[0];
      if(ship&&issueScout(ctx,ship))return;
    }
  }
  if(recruitFerry(ctx))return;
  if(preferAccessibleArmy(ctx)){
    const registry=ctx.runtime.registry,units=ctx.perception.military.map(i=>registry.units[ctx.world.entities.typeIndex[i]??-1]).filter((u):u is UnitDef=>u!==undefined);
    const mobile=units.filter(u=>navalOrAir(u)&&u.attack>0).length;
    const guards=units.filter(u=>!navalOrAir(u)&&u.attack>0).length;
    if(needsAccessibleAirGroup(ctx)){
      const available=registry.units.filter(u=>u.age<=ctx.perception.age&&u.attack>0&&u.armor_class==="air_unit"&&
        (u.upgrade_line==="air_bomber"||u.upgrade_line==="air_gunship")&&productionSlot(ctx,u.building_id)!==undefined&&canAfford(ctx.world,registry,ctx.playerId,costOf(u))).sort((a,b)=>b.age-a.age||b.attack-a.attack||a.id.localeCompare(b.id))[0];
      if(available)issueScout(ctx,available);
      return;
    }
    if(guards>=5 && mobile<Math.max(3,Math.floor(guards/2))){
      const available=registry.units.filter(u=>u.age<=ctx.perception.age&&u.attack>0&&navalOrAir(u)&&productionSlot(ctx,u.building_id)!==undefined&&canAfford(ctx.world,registry,ctx.playerId,costOf(u))).sort((a,b)=>b.age-a.age||b.attack-a.attack||a.id.localeCompare(b.id))[0];
      if(available&&(mobile===0||reserveForConstruction(ctx,costOf(available)))&&issueScout(ctx,available))return;
      // An army confined to its island can defend five guards, but a sixth
      // identical ground recruit does not unlock a route or an airfield.
      return;
    }
  }
  // Hard and Brutal used to make identical late-game choices. Brutal is
  // now a stronger fair-resource planner once its economy can support it.
  // Native mirrored tests support Ages 4–5 and 7+, not Age 6.
  const advancedBrutal = ctx.difficulty === "brutal" && !!getLobbyMatch(ctx.world) && (ctx.perception.age >= 7 || (ctx.perception.age >= 4 && ctx.perception.age <= 5));
  // Hard uses proven available paid composition and a smaller worker
  // reserve than Brutal; only the validated Standard land ages.
  const advancedHard=ctx.difficulty==="hard"&&usesCorrectedGameplayRules(ctx.world)&&getLobbyMatch(ctx.world)?.config.gameModeId==="standard"&&!waterFocusedMap(ctx)&&(ctx.perception.age>=7||(ctx.perception.age>=4&&ctx.perception.age<=5));
  const availablePlanner=advancedBrutal||advancedHard;
  const remainingPop = (ctx.world.players.popCap[ctx.playerId] ?? 0) - (ctx.world.players.pop[ctx.playerId] ?? 0);
  // Four defenders are enough to bank the next civilian when the town
  // is safe, but a visible local threat takes priority over that reserve.
  const workerReserve = availablePlanner && ctx.perception.civilians.length < (advancedHard?16:20) && ctx.perception.military.length >= (advancedHard?5:4) && !localDanger(ctx);
  const worker = ctx.runtime.registry.unitsById.get("civilian")!;
  const canKeepWorkerBudget = (candidate: UnitDef):boolean => {
    if(!workerReserve)return true;
    const c=costOf(candidate),w=costOf(worker);
    return canAfford(ctx.world, ctx.runtime.registry, ctx.playerId, {
      food:c.food+w.food,water:c.water+w.water,wood:c.wood+w.wood,
      stone:c.stone+w.stone,gold:c.gold+w.gold,copper:c.copper+w.copper,
    });
  };
  // Rank only counters that can be recruited now, without adding stock
  // or reading the unseen opponent. Keep other difficulty behavior intact.
  const availableCounter = (unit: UnitDef) => unit.attack > 0 && unit.pop <= remainingPop &&
    productionSlot(ctx, unit.building_id) !== undefined && reserveForAge(ctx, costOf(unit)) &&
    canAfford(ctx.world, ctx.runtime.registry, ctx.playerId, costOf(unit)) && canKeepWorkerBudget(unit);
  let unit = availablePlanner ? chooseCounterUnit(ctx, availableCounter) : chooseCounterUnit(ctx);
  // At a late start the top counter can cost more copper than the
  // starting reserve. Do not deadlock the opening on that single pick.
  if (ctx.perception.age >= 4 && ctx.perception.military.length < 5 &&
      ((!unit && availablePlanner) || (unit && !canAfford(ctx.world, ctx.runtime.registry, ctx.playerId, costOf(unit))))) {
    let affordable: UnitDef | undefined;
    for (const candidate of ctx.runtime.registry.units) {
      if (candidate.age > ctx.perception.age || !candidate.attack || candidate.building_id === "home_base" ||
          candidate.upgrade_line === "hero_warrior" || candidate.armor_class === "air_unit" ||
          candidate.armor_class === "naval_hull" ||
          !canAfford(ctx.world, ctx.runtime.registry, ctx.playerId, costOf(candidate)) ||
          (availablePlanner && (!canKeepWorkerBudget(candidate) || !reserveForAge(ctx, costOf(candidate)))) ||
          productionSlot(ctx, candidate.building_id) === undefined) continue;
      if (!affordable || candidate.age > affordable.age ||
          (candidate.age === affordable.age && candidate.attack > affordable.attack)) affordable = candidate;
    }
    unit = affordable;
  }
  // Deathmatch has a real larger starting stock and late-era producers.
  // Don't idle an available factory because a better counter is in a busy
  // queue elsewhere. Standard's restrained economy is left untouched.
  if(getLobbyMatch(ctx.world)?.config.gameModeId==="deathmatch" && ctx.perception.age>=10 &&
    !waterFocusedMap(ctx) && ctx.difficulty!=="easy" && (!unit||!availableCounter(unit))){
    const available=chooseCounterUnit(ctx,availableCounter);
    if(available)unit=available;
  }
  const age=ctx.perception.age;
  if (getLobbyMatch(ctx.world)?.config.gameModeId==="standard" && !waterFocusedMap(ctx) &&
      (ctx.difficulty==="normal"||ctx.difficulty==="hard") && age>=10 &&
      ctx.perception.civilians.length>=10 && ctx.perception.military.length>=3 &&
      !localDanger(ctx) && (!unit||unit.age<age-3) &&
      ctx.perception.military.filter(i=>{
        const type=ctx.world.entities.typeIndex[i]!;
        return ((ctx.runtime.registry.units[type]??ctx.runtime.registry.mercenaries[type-ctx.runtime.registry.units.length])?.attack??0)>0;
      }).length>=3) {
    // When the economy and garrison are established, retain a small
    // budget for a near-current unit rather than endlessly buying legacy
    // units. Never postpone a visible local defence or an opening escort.
    const keys=["food","water","wood","stone","gold","copper"] as const;
    let plan:UnitDef|undefined,bestDeficit=Infinity,bestValue=-1;
    for(const candidate of ctx.runtime.registry.units){
      if(candidate.age>age||candidate.age<age-2||candidate.attack<=0||
        candidate.upgrade_line==="civilian"||candidate.upgrade_line==="hero_warrior"||
        candidate.building_id==="home_base"||navalOrAir(candidate)||
        candidate.pop>remainingPop||productionSlot(ctx,candidate.building_id)===undefined)continue;
      const cost=costOf(candidate);
      const deficit=Math.max(...keys.map((k,r)=>cost[k]?Math.max(0,cost[k]-getPlayerStock(ctx.world,ctx.playerId,r))/cost[k]:0));
      const value=candidate.attack/Math.max(.1,candidate.attack_cooldown_s);
      if(deficit<bestDeficit||(deficit===bestDeficit&&(value>bestValue||(value===bestValue&&(!plan||candidate.id<plan.id))))){
        plan=candidate;bestDeficit=deficit;bestValue=value;
      }
    }
    if(plan&&bestDeficit===0&&reserveForAge(ctx,costOf(plan)))unit=plan;
    else if(plan&&bestDeficit<=.5)return;
  }
  if (unit === undefined) return;
  const slot = productionSlot(ctx, unit.building_id);
  if (slot === undefined) return;
  const unitCost=costOf(unit);
  if(!reserveForAge(ctx,unitCost))return;
  const nextAge = ctx.runtime.registry.agesById.get(ctx.perception.age + 1);
  if (nextAge !== undefined && ctx.perception.age < 2) {
    const reserved = {
      food: unitCost.food + nextAge.cost.food,
      water: unitCost.water + nextAge.cost.water,
      wood: unitCost.wood + nextAge.cost.wood,
      stone: unitCost.stone + nextAge.cost.stone,
      gold: unitCost.gold + nextAge.cost.gold,
      copper: unitCost.copper + nextAge.cost.copper,
    };
    if (!canAfford(ctx.world, ctx.runtime.registry, ctx.playerId, reserved)) return;
  } else if (!canAfford(ctx.world, ctx.runtime.registry, ctx.playerId, unitCost)) {
    return;
  }
  const pop = ctx.world.players.pop[ctx.playerId] ?? 0;
  const popCap = ctx.world.players.popCap[ctx.playerId] ?? 0;
  if (pop + unit.pop > popCap) return;
  pushCommand(ctx, {
    type: "train",
    tick: cmdTick(ctx),
    playerId: ctx.playerId,
    buildingSlot: slot,
    unitId: unit.id,
  });
}

function issueScout(ctx:DirectorContext,unit:UnitDef):boolean {
  const slot=productionSlot(ctx,unit.building_id);
  if(slot===undefined||ctx.world.players.pop[ctx.playerId]!+unit.pop>ctx.world.players.popCap[ctx.playerId]!)return false;
  pushCommand(ctx,{type:"train",tick:cmdTick(ctx),playerId:ctx.playerId,buildingSlot:slot,unitId:unit.id});return true;
}
