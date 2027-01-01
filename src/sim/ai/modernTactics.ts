/**
 * Era III–IV combined-arms AI: Power Plant budgeting, Anti-Tank / Anti-Air
 * counter ratios, Radar / SAM placement, and naval / air strike coordination.
 *
 * Gameplay numbers are parsed from `/data/*.json` text and numeric fields.
 * Commands use Fog-of-War perception only. Integer / Fixed 16.16 math only.
 */

import { visibleBuildSite, nearestBuilder } from "./buildSites";
import { essentialWaterProducer, needsAccessibleAirGroup } from "./lateStrategy";
import { waterFocusedMap } from "./strategicMap";
import { OrderKind } from "../world/session";
import { getLobbyMatch } from "../serialization/matchRules";
import type { BuildingDef, TechnologyDef, UnitDef } from "../data/schema";
import { FX_ONE, fxFromJsonNumber, type Fixed } from "../math/fixed";
import type { PlayerCommand } from "../types";
import {
  buildingByTypeIndex,
  buildingTypeIndex,
  canAfford,
  quotedTrainingCost,
  latestLineUnit,
  unitByTypeIndex,
} from "./content";
import { cmdTick, pushCommand, tileCenter } from "./commands";
import { parseFootprint } from "./parseData";
import { difficultyFromUnknown } from "./parseData";
import { perceiveWorld } from "./perception";
import { getAIRuntime } from "./runtime";
import {
  getModernSim,
  loadPowerGridConfig,
  powerDrawOf,
  type PowerGridConfig,
} from "../systems/powerGrid";
import type { AIDifficulty, DirectorContext, ScoutedEnemy } from "./types";

/** Percent notation denominator used when data writes `+N%`. */
const PERCENT_DENOM = 100;

const POWER_SUPPLY_RE = /Generates\s+\+(\d+)\s+Grid Power/i;
const POWER_FUSION_RE = /Fusion\s+\(\+(\d+)\)/i;
const POWER_ANTIMATTER_RE = /Antimatter\s+\(\+(\d+)\)/i;
const POWER_DEMAND_RE = /Requires\s+(\d+)\s+(?:Grid\s+)?Power/i;
const RADAR_DETECT_RE = /(\d+)\s*-?\s*tile Stealth Detection/i;
const FLAK_RANGE_RE = /(\d+(?:\.\d+)?)t range/i;
const PLANT_OUTPUT_PCT_RE = /\+(\d+)%\s+(?:Power Plant output|Power output|output)/i;
const CIV_GRID_PCT_RE = /Power Plants generate\s+\+(\d+)% extra Grid Power/i;
const HANGAR_SLOTS_RE = /(\d+)\s+hangar slots/i;

export interface PowerBudget {
  readonly supply: number;
  readonly demand: number;
  readonly surplus: number;
  readonly lowPower: boolean;
  readonly plantCount: number;
  readonly plantOutput: number;
}

export interface CounterRatio {
  readonly threatCount: number;
  readonly counterCount: number;
  readonly deficit: number;
}

function parseIntField(text: string, re: RegExp): number | undefined {
  const match = re.exec(text);
  if (match === null || match[1] === undefined) return undefined;
  return Number.parseInt(match[1], 10);
}

export function parsePowerSupplyFromFunction(functionText: string): number {
  return parseIntField(functionText, POWER_SUPPLY_RE) ?? 0;
}

export function parseFusionOutputFromFunction(functionText: string): number {
  return parseIntField(functionText, POWER_FUSION_RE) ?? 0;
}

export function parseAntimatterOutputFromFunction(functionText: string): number {
  return parseIntField(functionText, POWER_ANTIMATTER_RE) ?? 0;
}

export function parsePowerDemandFromFunction(functionText: string): number {
  return parseIntField(functionText, POWER_DEMAND_RE) ?? 0;
}

export function parseRadarDetectionTiles(functionText: string): number {
  return parseIntField(functionText, RADAR_DETECT_RE) ?? 0;
}

export function parseFlakRangeTilesFx(functionText: string): Fixed {
  const match = FLAK_RANGE_RE.exec(functionText);
  if (match === null || match[1] === undefined) return 0;
  return fxFromJsonNumber(Number.parseFloat(match[1]));
}

export function parseHangarSlots(functionText: string): number {
  return parseIntField(functionText, HANGAR_SLOTS_RE) ?? 0;
}

export function parsePlantOutputBonusPct(effect: string): number {
  return parseIntField(effect, PLANT_OUTPUT_PCT_RE) ?? 0;
}

export function parseCivGridBonusPct(signaturePerk: string): number {
  return parseIntField(signaturePerk, CIV_GRID_PCT_RE) ?? 0;
}

function applyPercentBonus(base: number, pct: number): number {
  if (pct === 0) return base;
  return Math.trunc((base * (PERCENT_DENOM + pct)) / PERCENT_DENOM);
}

function buildingComplete(ctx: DirectorContext, slot: number): boolean {
  if ((ctx.runtime.completedBuildings[slot] ?? 0) === 1) return true;
  return (ctx.world.buildings.buildProgress[slot] ?? 0) >= FX_ONE;
}

function ownBuildingSlots(ctx: DirectorContext, buildingId: string, completedOnly: boolean): number[] {
  const typeIndex = buildingTypeIndex(ctx.runtime.registry, buildingId);
  const out: number[] = [];
  for (const slot of ctx.perception.ownBuildings) {
    if ((ctx.world.buildings.typeIndex[slot] ?? 0) !== typeIndex) continue;
    if (completedOnly && !buildingComplete(ctx, slot)) continue;
    out.push(slot);
  }
  return out;
}

function countOwnBuildings(ctx: DirectorContext, buildingId: string, completedOnly: boolean): number {
  return ownBuildingSlots(ctx, buildingId, completedOnly).length;
}

function homeBaseSlot(ctx: DirectorContext): number | undefined {
  return ownBuildingSlots(ctx, "home_base", false)[0];
}

function homeTile(ctx: DirectorContext): { x: number; y: number } {
  const home = homeBaseSlot(ctx);
  if (home === undefined) return { x: 0, y: 0 };
  return {
    x: ctx.world.buildings.tileX[home] ?? 0,
    y: ctx.world.buildings.tileY[home] ?? 0,
  };
}

function currentEraIndex(ctx: DirectorContext): number {
  return ctx.runtime.registry.agesById.get(ctx.perception.age)?.era_index ?? 0;
}

function modernEraMinIndex(ctx: DirectorContext): number {
  const powderAge = ctx.runtime.registry.agesById.get(7);
  if (powderAge !== undefined) return powderAge.era_index;
  const powder = ctx.runtime.registry.ages.find((age) => /Powder/.test(age.era));
  if (powder !== undefined) return powder.era_index;
  throw new Error("ages.json is missing Era III: Powder & Sail");
}

function plantBuilding(ctx: DirectorContext): BuildingDef | undefined {
  return ctx.runtime.registry.buildingsById.get("power_plant");
}

function researched(ctx: DirectorContext): Set<string> {
  return ctx.runtime.researchedTechs[ctx.playerId] ?? new Set<string>();
}

function powerConfig(ctx: DirectorContext): PowerGridConfig {
  return getModernSim(ctx.world)?.config ?? loadPowerGridConfig(ctx.runtime.registry);
}

/**
 * Mirrors `plantOutputFor` in `src/sim/systems/powerGrid.ts`:
 * Fusion output from Neural Age, Antimatter from Orbital Age, then tech/civ bonuses.
 */
function plantOutputForAge(ctx: DirectorContext, plant: BuildingDef): number {
  const config = powerConfig(ctx);
  const fusionAge = ctx.runtime.registry.agesById.get(14)?.id ?? 14;
  const antimatterAge = ctx.runtime.registry.agesById.get(16)?.id ?? 16;
  let output = config.plantOutput;
  if (ctx.perception.age >= antimatterAge) output = config.antimatterOutput;
  else if (ctx.perception.age >= fusionAge) output = config.fusionOutput;
  const techs = researched(ctx);
  if (techs.has(config.highVoltageTechId)) {
    output = applyPercentBonus(output, config.highVoltageBonusPct);
  }
  const hardened = ctx.runtime.registry.technologiesById.get("tech_a15_util");
  if (hardened !== undefined && techs.has(hardened.id)) {
    output = applyPercentBonus(output, parsePlantOutputBonusPct(hardened.effect));
  }
  const antimatter = ctx.runtime.registry.technologiesById.get("tech_a16_eco");
  if (antimatter !== undefined && techs.has(antimatter.id)) {
    output = applyPercentBonus(output, parsePlantOutputBonusPct(antimatter.effect));
  }
  const civ = ctx.runtime.registry.civilizations[ctx.world.players.civIndex[ctx.playerId] ?? 0];
  if (civ !== undefined && civ.id === config.hyperGridCivId) {
    output = applyPercentBonus(output, config.hyperGridBonusPct);
  }
  void plant;
  return output;
}

export function computePowerBudget(ctx: DirectorContext): PowerBudget {
  const plant = plantBuilding(ctx);
  const config = powerConfig(ctx);
  const plantOutput = plant === undefined ? 0 : plantOutputForAge(ctx, plant);
  const plantSlots = plant === undefined ? [] : ownBuildingSlots(ctx, plant.id, true);
  const supply = plantSlots.length * plantOutput;
  let demand = 0;
  for (const slot of ctx.perception.ownBuildings) {
    if (!buildingComplete(ctx, slot)) continue;
    const def = buildingByTypeIndex(ctx.runtime.registry, ctx.world.buildings.typeIndex[slot] ?? 0);
    if (def === undefined) continue;
    demand += powerDrawOf(def);
  }
  const surplus = supply - demand;
  const unlocked = ctx.perception.age >= config.unlockAge;
  return {
    supply,
    demand,
    surplus,
    lowPower: unlocked && demand > supply,
    plantCount: plantSlots.length,
    plantOutput,
  };
}

export function isLowPower(ctx: DirectorContext): boolean {
  return computePowerBudget(ctx).lowPower;
}

function occupiedTiles(ctx: DirectorContext): Set<string> {
  const occupied = new Set<string>();
  const registry = ctx.runtime.registry;
  for (let slot = 0; slot < ctx.world.buildings.count; slot++) {
    if (ctx.world.buildings.alive[slot] !== 1) continue;
    const def = buildingByTypeIndex(registry, ctx.world.buildings.typeIndex[slot] ?? 0);
    const footprint = def === undefined ? { w: 1, h: 1 } : parseFootprint(def.footprint);
    const x0 = ctx.world.buildings.tileX[slot] ?? 0;
    const y0 = ctx.world.buildings.tileY[slot] ?? 0;
    for (let y = 0; y < footprint.h; y++) {
      for (let x = 0; x < footprint.w; x++) {
        occupied.add(`${x0 + x},${y0 + y}`);
      }
    }
  }
  return occupied;
}

function findBuildTile(
  ctx: DirectorContext,
  buildingId: string,
  originX: number,
  originY: number,
): { x: number; y: number } | undefined {
  const def = ctx.runtime.registry.buildingsById.get(buildingId);
  if (def === undefined) return undefined;
  const footprint = parseFootprint(def.footprint);
  const occupied = occupiedTiles(ctx);
  const maxRadius = ctx.runtime.mapWidth;
  for (let radius = 2; radius < maxRadius; radius++) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx !== -radius && dx !== radius && dy !== -radius && dy !== radius) continue;
        const x = originX + dx;
        const y = originY + dy;
        if (x < 0 || y < 0 || x + footprint.w >= ctx.runtime.mapWidth || y + footprint.h >= ctx.runtime.mapHeight) {
          continue;
        }
        let free = true;
        for (let fy = 0; fy < footprint.h && free; fy++) {
          for (let fx = 0; fx < footprint.w; fx++) {
            if (occupied.has(`${x + fx},${y + fy}`)) {
              free = false;
              break;
            }
          }
        }
        if (free) return { x, y };
      }
    }
  }
  return undefined;
}

function issueBuild(ctx: DirectorContext, buildingId: string, originX?: number, originY?: number): boolean {
  if (ctx.commands.some((command) => command.type === "build" && command.buildingId === buildingId)) {
    return false;
  }
  const registry = ctx.runtime.registry;
  const def = registry.buildingsById.get(buildingId);
  if (def === undefined) return false;
  if (def.age > ctx.perception.age) return false;
  if (!canAfford(ctx.world, registry, ctx.playerId, def.cost)) return false;
  const builders = ctx.perception.idleCivilians.length > 0 ? ctx.perception.idleCivilians : ctx.perception.civilians;
  if (builders.length === 0) return false;
  const home = homeTile(ctx);
  const live=!!getLobbyMatch(ctx.world);
  if(live&&(ctx.world.tick%4!==0||ctx.perception.civilians.some(i=>ctx.world.entities.orderType[i]===OrderKind.Build)))return false;
  const tile = live ? visibleBuildSite(ctx, buildingId, originX ?? home.x, originY ?? home.y) : findBuildTile(ctx, buildingId, originX ?? home.x, originY ?? home.y);
  if (tile === undefined) return false;
  const builder = live ? nearestBuilder(ctx,builders,tile.x,tile.y) : builders[0];
  if (builder === undefined) return false;
  pushCommand(ctx, {
    type: "build",
    tick: cmdTick(ctx),
    playerId: ctx.playerId,
    entityIds: [builder],
    buildingId,
    x: tileCenter(tile.x),
    y: tileCenter(tile.y),
  });
  return true;
}

function productionSlot(ctx: DirectorContext, buildingId: string): number | undefined {
  for (const slot of ownBuildingSlots(ctx, buildingId, true)) {
    if ((ctx.world.buildings.queueCount[slot] ?? 0) > 0) continue;
    return slot;
  }
  return undefined;
}

function issueTrain(ctx: DirectorContext, unit: UnitDef): boolean {
  const slot = productionSlot(ctx, unit.building_id);
  if (slot === undefined) return false;
  if (ctx.commands.some((command) => command.type === "train" && command.buildingSlot === slot)) return false;
  if (!canAfford(ctx.world, ctx.runtime.registry, ctx.playerId, quotedTrainingCost(ctx,unit))) return false;
  const pop = ctx.world.players.pop[ctx.playerId] ?? 0;
  const popCap = ctx.world.players.popCap[ctx.playerId] ?? 0;
  if (pop + unit.pop > popCap) return false;
  pushCommand(ctx, {
    type: "train",
    tick: cmdTick(ctx),
    playerId: ctx.playerId,
    buildingSlot: slot,
    unitId: unit.id,
  });
  return true;
}

function issueResearch(ctx: DirectorContext, tech: TechnologyDef): boolean {
  if (tech.age > ctx.perception.age) return false;
  if (researched(ctx).has(tech.id)) return false;
  const slot = productionSlot(ctx, tech.building_id);
  if (slot === undefined) return false;
  if (!canAfford(ctx.world, ctx.runtime.registry, ctx.playerId, tech.cost)) return false;
  pushCommand(ctx, {
    type: "research",
    tick: cmdTick(ctx),
    playerId: ctx.playerId,
    buildingSlot: slot,
    techId: tech.id,
  });
  return true;
}

function unitFromSlot(ctx: DirectorContext, slot: number): UnitDef | undefined {
  return unitByTypeIndex(ctx.runtime.registry, ctx.world.entities.typeIndex[slot] ?? 0);
}

// One ordered pass over this seat's visible contacts. Directing an attack
// and later reissuing it must both use the original first slot of each class.
function surveyThreats(ctx: DirectorContext) {
  let air: ScoutedEnemy | undefined, heavy: ScoutedEnemy | undefined, fleet: ScoutedEnemy | undefined;
  let aircraft = 0, armor = 0, wantsSonar = false;
  for (const enemy of ctx.perception.scoutedEnemies) {
    switch (enemy.armorClass) {
      case "air_unit":
        air ??= enemy;
        aircraft++;
        break;
      case "heavy_armor":
        heavy ??= enemy;
        armor++;
        break;
      case "light_machine":
        armor++;
        break;
      case "naval_hull":
        fleet ??= enemy;
        wantsSonar ||= ctx.runtime.registry.unitsById.get(enemy.typeId)?.upgrade_line === "naval_submarine";
        break;
    }
  }
  return { air, heavy, fleet, aircraft, armor, wantsSonar };
}

type Threats = ReturnType<typeof surveyThreats>;

function isAntiAirUnit(unit: UnitDef): boolean {
  return unit.damage_class === "anti_air" || unit.upgrade_line === "air_fighter";
}

function isAntiArmorUnit(unit: UnitDef): boolean {
  return unit.damage_class === "anti_armor";
}

function countOwnMatching(ctx: DirectorContext, pred: (unit: UnitDef) => boolean): number {
  let count = 0;
  for (const slot of ctx.perception.military) {
    const unit = unitFromSlot(ctx, slot);
    if (unit !== undefined && pred(unit)) count += 1;
  }
  return count;
}

function counterRatio(ctx: DirectorContext, threatCount: number, matches: (unit: UnitDef) => boolean): CounterRatio {
  const counterCount = countOwnMatching(ctx, matches);
  return { threatCount, counterCount, deficit: Math.max(0, threatCount - counterCount) };
}

export function antiAirCounterRatio(ctx: DirectorContext): CounterRatio {
  return counterRatio(ctx, surveyThreats(ctx).aircraft, isAntiAirUnit);
}

export function antiArmorCounterRatio(ctx: DirectorContext): CounterRatio {
  return counterRatio(ctx, surveyThreats(ctx).armor, isAntiArmorUnit);
}

function latestTrainable(
  ctx: DirectorContext,
  pred: (unit: UnitDef) => boolean,
  requireReadyBuilding: boolean,
): UnitDef | undefined {
  const registry = ctx.runtime.registry;
  const lines = new Set<string>();
  for (const unit of registry.units) {
    if (unit.age > ctx.perception.age) continue;
    if (!pred(unit)) continue;
    lines.add(unit.upgrade_line);
  }
  let best: UnitDef | undefined;
  let bestScore = -1;
  for (const line of lines) {
    const unit = latestLineUnit(registry, ctx.perception.age, line);
    if (unit === undefined || !pred(unit)) continue;
    if (requireReadyBuilding && productionSlot(ctx, unit.building_id) === undefined) continue;
    const vsAir = registry.damageMultiplierFx(unit.damage_class, "air_unit");
    const vsArmor = registry.damageMultiplierFx(unit.damage_class, "heavy_armor");
    const score = (isAntiAirUnit(unit) ? vsAir : vsArmor) + unit.attack;
    if (score > bestScore || (score === bestScore && (best === undefined || unit.id < best.id))) {
      best = unit;
      bestScore = score;
    }
  }
  return best;
}

function chooseAntiAirUnit(ctx: DirectorContext): UnitDef | undefined {
  return latestTrainable(ctx, isAntiAirUnit, true) ?? latestTrainable(ctx, isAntiAirUnit, false);
}

function chooseAntiArmorUnit(ctx: DirectorContext): UnitDef | undefined {
  return latestTrainable(ctx, isAntiArmorUnit, true) ?? latestTrainable(ctx, isAntiArmorUnit, false);
}

function chooseNavalCounter(ctx: DirectorContext, threats: Threats): UnitDef | undefined {
  if (!threats.fleet) return undefined;
  const { wantsSonar } = threats;
  const line = wantsSonar ? "naval_light_warship" : "naval_capital";
  const unit = latestLineUnit(ctx.runtime.registry, ctx.perception.age, line);
  if (unit !== undefined && unit.building_id === "dockyard") return unit;
  return latestLineUnit(ctx.runtime.registry, ctx.perception.age, "naval_light_warship");
}

function queuedOrOwned(ctx: DirectorContext, buildingId: string): boolean {
  return countOwnBuildings(ctx, buildingId, false) > 0;
}

function plantsNeeded(ctx: DirectorContext, budget: PowerBudget): number {
  const plant = plantBuilding(ctx);
  if (plant === undefined || ctx.perception.age < plant.age) return 0;
  if (budget.plantOutput <= 0) return 0;
  let futureDemand = budget.demand;
  const radar = ctx.runtime.registry.buildingsById.get("radar_array");
  if (radar !== undefined && ctx.perception.age >= radar.age && !queuedOrOwned(ctx, radar.id)) {
    futureDemand += powerDrawOf(radar);
  }
  const flak = ctx.runtime.registry.buildingsById.get("flak_battery");
  if (flak !== undefined && ctx.perception.age >= flak.age && !queuedOrOwned(ctx, flak.id)) {
    futureDemand += powerDrawOf(flak);
  }
  const silo = ctx.runtime.registry.buildingsById.get("strategic_silo");
  if (silo !== undefined && ctx.perception.age >= silo.age && !queuedOrOwned(ctx, silo.id)) {
    futureDemand += powerDrawOf(silo);
  }
  const minPlants = futureDemand <= 0 ? 1 : Math.trunc((futureDemand + budget.plantOutput - 1) / budget.plantOutput);
  const ownedOrQueued = countOwnBuildings(ctx, plant.id, false);
  return minPlants > ownedOrQueued ? minPlants - ownedOrQueued : 0;
}

function repairDamagedPlants(ctx: DirectorContext): boolean {
  const civilians = ctx.perception.idleCivilians.length > 0 ? ctx.perception.idleCivilians : ctx.perception.civilians;
  if (civilians.length === 0) return false;
  for (const slot of ownBuildingSlots(ctx, "power_plant", true)) {
    const hp = ctx.world.buildings.hp[slot] ?? 0;
    const hpMax = ctx.world.buildings.hpMax[slot] ?? 0;
    if (hpMax <= 0 || hp >= hpMax) continue;
    const civ = civilians[0];
    if (civ === undefined) return false;
    pushCommand(ctx, {
      type: "repair",
      tick: cmdTick(ctx),
      playerId: ctx.playerId,
      entityIds: [civ],
      buildingSlot: slot,
    });
    return true;
  }
  return false;
}

function defendPowerPlants(ctx: DirectorContext): boolean {
  const plants = ownBuildingSlots(ctx, "power_plant", true);
  if (plants.length === 0 || ctx.perception.military.length === 0) return false;
  const aggro = attackMoveAggroTiles(ctx);
  for (const slot of plants) {
    const px = ctx.world.buildings.tileX[slot] ?? 0;
    const py = ctx.world.buildings.tileY[slot] ?? 0;
    for (const enemy of ctx.perception.scoutedEnemies) {
      const ex = enemy.x >> 16;
      const ey = enemy.y >> 16;
      const dx = ex - px;
      const dy = ey - py;
      if (dx * dx + dy * dy > aggro * aggro) continue;
      pushCommand(ctx, {
        type: "attack",
        tick: cmdTick(ctx),
        playerId: ctx.playerId,
        entityIds: ctx.perception.military.slice(),
        targetId: enemy.slot,
        targetKind: "unit",
      });
      return true;
    }
  }
  return false;
}

function attackMoveAggroTiles(ctx: DirectorContext): number {
  const raw = ctx.runtime.registry.controls.attack_move;
  if (raw === null || typeof raw !== "object") {
    throw new Error("controls.json missing attack_move");
  }
  const rec = raw as Record<string, unknown>;
  const aggro = rec.aggro_radius_tiles;
  if (typeof aggro !== "number") {
    throw new Error("controls.json attack_move is missing aggro_radius_tiles");
  }
  return aggro;
}

function radarOrigin(ctx: DirectorContext): { x: number; y: number } {
  const home = homeTile(ctx);
  const radar = ctx.runtime.registry.buildingsById.get("radar_array");
  const detect = radar === undefined ? 0 : parseRadarDetectionTiles(radar.function);
  if (detect <= 0) return home;
  // Keep the array inside its own detection umbrella of the Home Base.
  const inset = Math.trunc(detect / 2);
  return { x: home.x + inset, y: home.y };
}

function samOrigin(ctx: DirectorContext): { x: number; y: number } {
  const home = homeTile(ctx);
  const flak = ctx.runtime.registry.buildingsById.get("flak_battery");
  if (flak === undefined) return home;
  const rangeFx = parseFlakRangeTilesFx(flak.function);
  const rangeTiles = rangeFx >> 16;
  if (rangeTiles <= 0) return home;
  return { x: home.x, y: home.y + rangeTiles };
}

function budgetPowerPlants(ctx: DirectorContext): boolean {
  const plant = plantBuilding(ctx);
  if (plant === undefined || ctx.perception.age < plant.age) return false;
  const budget = computePowerBudget(ctx);
  if (budget.lowPower || plantsNeeded(ctx, budget) > 0 || budget.plantCount === 0) {
    return issueBuild(ctx, plant.id);
  }
  return false;
}

function placeRadarAndSam(ctx: DirectorContext): boolean {
  const radar = ctx.runtime.registry.buildingsById.get("radar_array");
  const flak = ctx.runtime.registry.buildingsById.get("flak_battery");
  const budget = computePowerBudget(ctx);
  if (flak !== undefined && ctx.perception.age >= flak.age && !queuedOrOwned(ctx, flak.id)) {
    const origin = samOrigin(ctx);
    if (issueBuild(ctx, flak.id, origin.x, origin.y)) return true;
  }
  if (radar !== undefined && ctx.perception.age >= radar.age && !queuedOrOwned(ctx, radar.id)) {
    const demand = powerDrawOf(radar);
    if (budget.supply >= budget.demand + demand || budget.plantCount > 0) {
      const origin = radarOrigin(ctx);
      if (issueBuild(ctx, radar.id, origin.x, origin.y)) return true;
    }
  }
  return false;
}

function researchModernUtilities(ctx: DirectorContext): boolean {
  const ids = ["tech_a10_util", "tech_a11_util", "tech_a12_util"] as const;
  for (const id of ids) {
    const tech = ctx.runtime.registry.technologiesById.get(id);
    if (tech === undefined) continue;
    if (issueResearch(ctx, tech)) return true;
  }
  return false;
}

function ensureModernProduction(ctx: DirectorContext): boolean {
  const age = ctx.perception.age;
  const registry = ctx.runtime.registry;
  const needed = ["armor_foundry", "airfield", "dockyard"] as const;
  for (const id of needed) {
    const def = registry.buildingsById.get(id);
    if (def === undefined || def.age > age) continue;
    if (queuedOrOwned(ctx, id)) continue;
    if (issueBuild(ctx, id)) return true;
  }
  return false;
}

function trainAntiAirCounters(ctx: DirectorContext, threats: Threats): boolean {
  const ratio = counterRatio(ctx, threats.aircraft, isAntiAirUnit);
  if (ratio.threatCount === 0 || ratio.deficit === 0) return false;
  const unit = chooseAntiAirUnit(ctx);
  if (unit !== undefined && issueTrain(ctx, unit)) return true;
  const flak = ctx.runtime.registry.buildingsById.get("flak_battery");
  if (flak !== undefined && ctx.perception.age >= flak.age && !queuedOrOwned(ctx, flak.id)) {
    const origin = samOrigin(ctx);
    if (issueBuild(ctx, flak.id, origin.x, origin.y)) return true;
  }
  if (unit !== undefined && !queuedOrOwned(ctx, unit.building_id)) {
    return issueBuild(ctx, unit.building_id);
  }
  return false;
}

function trainAntiArmorCounters(ctx: DirectorContext, threats: Threats): boolean {
  const ratio = counterRatio(ctx, threats.armor, isAntiArmorUnit);
  if (ratio.threatCount === 0 || ratio.deficit === 0) return false;
  const unit = chooseAntiArmorUnit(ctx);
  if (unit !== undefined && issueTrain(ctx, unit)) return true;
  if (unit !== undefined && !queuedOrOwned(ctx, unit.building_id)) {
    return issueBuild(ctx, unit.building_id);
  }
  return false;
}

function trainNavalCounters(ctx: DirectorContext, threats: Threats): boolean {
  const unit = chooseNavalCounter(ctx, threats);
  if (unit === undefined) return false;
  if (issueTrain(ctx, unit)) return true;
  if (!queuedOrOwned(ctx, "dockyard")) return issueBuild(ctx, "dockyard");
  return false;
}

function slotsMatching(ctx: DirectorContext, pred: (unit: UnitDef) => boolean): number[] {
  const out: number[] = [];
  for (const slot of ctx.perception.military) {
    const unit = unitFromSlot(ctx, slot);
    if (unit !== undefined && pred(unit)) out.push(slot);
  }
  return out;
}

function coordinateAirStrike(ctx: DirectorContext, threats: Threats): boolean {
  const bombers = slotsMatching(ctx, (unit) => unit.upgrade_line === "air_bomber" || unit.upgrade_line === "air_gunship");
  const fighters = slotsMatching(ctx, (unit) => unit.upgrade_line === "air_fighter");
  const airThreat = threats.air;
  if (fighters.length > 0 && airThreat !== undefined) {
    pushCommand(ctx, {
      type: "attack",
      tick: cmdTick(ctx),
      playerId: ctx.playerId,
      entityIds: fighters,
      targetId: airThreat.slot,
      targetKind: "unit",
    });
    return true;
  }
  const strikeTarget =
    ctx.perception.visibleEnemyBuildings[0] ??
    threats.heavy ??
    threats.fleet;
  if (bombers.length > 0 && strikeTarget !== undefined) {
    pushCommand(ctx, {
      type: "attackMove",
      tick: cmdTick(ctx),
      playerId: ctx.playerId,
      entityIds: fighters.length > 0 ? [...fighters, ...bombers] : bombers,
      x: strikeTarget.x,
      y: strikeTarget.y,
    });
    return true;
  }
  return false;
}

function coordinateNavalStrike(ctx: DirectorContext, threats: Threats): boolean {
  const navy = slotsMatching(
    ctx,
    (unit) =>
      unit.upgrade_line === "naval_light_warship" ||
      unit.upgrade_line === "naval_capital" ||
      unit.upgrade_line === "naval_submarine" ||
      unit.upgrade_line === "naval_carrier",
  );
  if (navy.length === 0) return false;
  const hostileFleet = threats.fleet;
  // The actual late island commander already uses visible water destinations
  // for a shore approach; do not overwrite that with an unreachable land tile.
  if(getLobbyMatch(ctx.world)&&ctx.perception.age>=4&&waterFocusedMap(ctx)&&!hostileFleet)return false;
  const target = hostileFleet ?? ctx.perception.visibleEnemyBuildings[0];
  if (target === undefined) return false;
  pushCommand(ctx, {
    type: "attackMove",
    tick: cmdTick(ctx),
    playerId: ctx.playerId,
    entityIds: navy,
    x: target.x,
    y: target.y,
  });
  return true;
}

function eraThreePowderSail(ctx: DirectorContext, threats: Threats): void {
  if (threats.fleet) {
    trainNavalCounters(ctx, threats);
    coordinateNavalStrike(ctx, threats);
  }
  if (threats.armor > 0) trainAntiArmorCounters(ctx, threats);
}

/**
 * Combined-arms director for Era III (Powder & Sail) and Era IV (Mechanized).
 * Safe to call from tests without wiring into `stepAIOpponent`.
 */
export function runModernTacticsDirector(ctx: DirectorContext): void {
  if (currentEraIndex(ctx) < modernEraMinIndex(ctx)) return;
  const threats = surveyThreats(ctx);
  const planned=essentialWaterProducer(ctx);
  if(planned){
    issueBuild(ctx,planned.id);
    coordinateAirStrike(ctx, threats);coordinateNavalStrike(ctx, threats);
    return;
  }

  if(needsAccessibleAirGroup(ctx)){coordinateAirStrike(ctx, threats);coordinateNavalStrike(ctx, threats);return;}
  const budget = computePowerBudget(ctx);
  if (budget.lowPower) {
    budgetPowerPlants(ctx);
  }

  repairDamagedPlants(ctx);
  defendPowerPlants(ctx);
  if (!budget.lowPower) budgetPowerPlants(ctx);
  trainAntiAirCounters(ctx, threats);
  trainAntiArmorCounters(ctx, threats);
  placeRadarAndSam(ctx);
  researchModernUtilities(ctx);
  ensureModernProduction(ctx);
  trainNavalCounters(ctx, threats);
  coordinateAirStrike(ctx, threats);
  coordinateNavalStrike(ctx, threats);
  eraThreePowderSail(ctx, threats);
}

export function stepModernTactics(
  world: DirectorContext["world"],
  playerId: number,
  difficulty: AIDifficulty | string | number,
): PlayerCommand[] {
  const runtime = getAIRuntime(world);
  if (playerId < 0 || playerId >= world.players.count) return [];
  if ((world.players.defeated[playerId] ?? 0) !== 0) return [];
  const resolved = difficultyFromUnknown(difficulty);
  const perception = perceiveWorld(world, playerId);
  const commands: PlayerCommand[] = [];
  const ctx: DirectorContext = {
    world,
    runtime,
    playerId,
    difficulty: resolved,
    perception,
    commands,
  };
  runModernTacticsDirector(ctx);
  if (resolved === "easy" && commands.length > 1) {
    return commands.slice(0, 1);
  }
  return commands;
}

/** Re-export so tests can assert parsed plant / radar numbers against `/data`. */
export function powerPlantSupplyFromRegistry(ctx: DirectorContext): number {
  const plant = plantBuilding(ctx);
  if (plant === undefined) return 0;
  return parsePowerSupplyFromFunction(plant.function);
}

export function radarDemandFromRegistry(ctx: DirectorContext): number {
  const radar = ctx.runtime.registry.buildingsById.get("radar_array");
  if (radar === undefined) return 0;
  return parsePowerDemandFromFunction(radar.function);
}
