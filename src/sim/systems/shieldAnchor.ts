/**
 * Orbital Shield Anchor dome / warhead intercept and Singularity Core
 * Ascendance Victory. All radii, HP pools, timers, and power draws are
 * parsed from `/data/*.json` text fields.
 */

import { wondersAllowed } from "../serialization/matchRules";
import { registerEraColumns } from "../world/eraColumns";
import type { DataRegistry } from "../data/registry";
import type { BuildingDef, TechnologyDef } from "../data/schema";
import {
  fxAdd,
  fxDistSq,
  fxDiv,
  fxFromInt,
  fxFromJsonNumber,
  fxMul,
  type Fixed,
} from "../math/fixed";
import { parseFirstNumber, parseFootprint, requireFx, requireNumber } from "../pathing/parse";
import { fxRoundToInt, secondsFxToTicks } from "../pathing/fxUtil";
import { SIM_TICK_HZ } from "../world/clock";
import { SIM_WORLD_CAPACITY, type SimWorld } from "../worldState";
import type { EconomySession } from "../world/session";

export const SHIELD_ANCHOR_ID = "shield_anchor";
export const SINGULARITY_CORE_ID = "wonder_singularity_core";
export const STRATEGIC_SILO_ID = "strategic_silo";
export const POWER_PLANT_ID = "power_plant";
export const HARMONIC_SHIELDING_TECH_ID = "tech_a16_util";

export interface ShieldAnchorRules {
  buildingId: string;
  unlockAge: number;
  domeRadiusFx: Fixed;
  domeHp: number;
  interceptsPerCharge: number;
  rechargeSecondsFx: Fixed;
  powerRequired: number;
  harmonicCapacityBonusFx: Fixed;
  harmonicRechargeDeltaSecondsFx: Fixed;
}

export interface SingularityVictoryRules {
  buildingId: string;
  unlockAge: number;
  holdSecondsFx: Fixed;
}

export interface StrategicSiloRules {
  buildingId: string;
  unlockAge: number;
  cooldownSecondsFx: Fixed;
  warningSecondsFx: Fixed;
  powerRequired: number;
}

export interface PowerPlantRules {
  buildingId: string;
  unlockAge: number;
  baseOutput: number;
  fusionOutput: number;
  antimatterOutput: number;
}

export interface FutureDefenseRules {
  ticksPerSecond: number;
  shield: ShieldAnchorRules;
  singularity: SingularityVictoryRules;
  silo: StrategicSiloRules;
  plant: PowerPlantRules;
}

export interface WarheadLaunchResult {
  intercepted: boolean;
  interceptorSlot: number;
  targetTileX: number;
  targetTileY: number;
}

interface ShieldRuntime {
  coverage?: {session:EconomySession; slots:number[]};
  rules: FutureDefenseRules;
  domeHp: Int32Array;
  rechargeTicks: Int32Array;
  interceptReady: Uint8Array;
  disableTicks: Int32Array;
  singularityHoldTicks: Int32Array;
  singularityArmed: Uint8Array;
  winner: number;
}

interface ModernPowerView {
  powerGenerated: Int32Array;
  powerUsed: Int32Array;
}

type WorldWithFutureShield = SimWorld & {
  modernSim?: ModernPowerView;
  futureShieldIntercept?: (
    session: EconomySession,
    defenderId: number,
    x: Fixed,
    y: Fixed,
  ) => boolean;
};

const sessions = new WeakMap<SimWorld, ShieldRuntime>();

function parseBuilding(registry: DataRegistry, id: string): BuildingDef {
  const def = registry.buildingsById.get(id);
  if (def === undefined) throw new Error(`buildings.json missing ${id}`);
  return def;
}

function parseTech(registry: DataRegistry, id: string): TechnologyDef {
  const def = registry.technologiesById.get(id);
  if (def === undefined) throw new Error(`technologies.json missing ${id}`);
  return def;
}

function parseMinutesToSeconds(text: string, label: string): number {
  const minutes = parseFirstNumber(text, /(\d+(?:\.\d+)?)\s*-?\s*min(?:ute)?s?/i);
  if (minutes !== undefined) return minutes * 60;
  const seconds = parseFirstNumber(text, /(\d+(?:\.\d+)?)\s*s(?:ec(?:ond)?s?)?/i);
  return requireNumber(seconds, label);
}

export function loadFutureDefenseRules(registry: DataRegistry): FutureDefenseRules {
  const shield = parseBuilding(registry, SHIELD_ANCHOR_ID);
  const wonder = parseBuilding(registry, SINGULARITY_CORE_ID);
  const silo = parseBuilding(registry, STRATEGIC_SILO_ID);
  const plant = parseBuilding(registry, POWER_PLANT_ID);
  const harmonic = parseTech(registry, HARMONIC_SHIELDING_TECH_ID);

  const domeRadius = parseFirstNumber(shield.function, /(\d+(?:\.\d+)?)t\s+dome/i);
  const domeHp = parseFirstNumber(shield.function, /absorbs\s+(\d+)\s*dmg/i);
  const intercepts = parseFirstNumber(shield.function, /intercepts\s+(\d+)\s+Strategic Warhead/i);
  const recharge = parseFirstNumber(shield.function, /(\d+(?:\.\d+)?)s\s+recharge/i);
  const shieldPower = parseFirstNumber(shield.function, /Requires\s+(\d+)\s+Power/i);
  const harmonicCapPct = parseFirstNumber(harmonic.effect, /\+(\d+(?:\.\d+)?)%\s+Shield Anchor capacity/i);
  const harmonicRecharge = parseFirstNumber(harmonic.effect, /-(\d+(?:\.\d+)?)s\s+recharge/i);

  const siloCd = parseFirstNumber(silo.function, /(\d+(?:\.\d+)?)s\s+CD/i);
  const siloWarn = parseFirstNumber(silo.function, /(\d+(?:\.\d+)?)s\s+visible warning/i);
  const siloPower = parseFirstNumber(silo.function, /Requires\s+(\d+)\s+Power/i);

  const plantBase = parseFirstNumber(plant.function, /\+(\d+)\s+Grid Power/i);
  const fusion = parseFirstNumber(plant.function, /Fusion\s*\(\+(\d+)\)/i);
  const antimatter = parseFirstNumber(plant.function, /Antimatter\s*\(\+(\d+)\)/i);

  return {
    ticksPerSecond: SIM_TICK_HZ,
    shield: {
      buildingId: shield.id,
      unlockAge: shield.age,
      domeRadiusFx: requireFx(domeRadius, "shield anchor dome radius"),
      domeHp: requireNumber(domeHp, "shield anchor dome HP"),
      interceptsPerCharge: requireNumber(intercepts, "shield anchor warhead intercepts"),
      rechargeSecondsFx: requireFx(recharge, "shield anchor recharge seconds"),
      powerRequired: requireNumber(shieldPower, "shield anchor power"),
      harmonicCapacityBonusFx: fxFromJsonNumber(
        requireNumber(harmonicCapPct, "harmonic shielding capacity percent") / 100,
      ),
      harmonicRechargeDeltaSecondsFx: requireFx(harmonicRecharge, "harmonic shielding recharge delta"),
    },
    singularity: {
      buildingId: wonder.id,
      unlockAge: wonder.age,
      holdSecondsFx: fxFromJsonNumber(parseMinutesToSeconds(wonder.function, "Singularity Core hold time")),
    },
    silo: {
      buildingId: silo.id,
      unlockAge: silo.age,
      cooldownSecondsFx: requireFx(siloCd, "strategic silo cooldown"),
      warningSecondsFx: requireFx(siloWarn, "strategic silo warning"),
      powerRequired: requireNumber(siloPower, "strategic silo power"),
    },
    plant: {
      buildingId: plant.id,
      unlockAge: plant.age,
      baseOutput: requireNumber(plantBase, "power plant output"),
      fusionOutput: requireNumber(fusion, "fusion plant output"),
      antimatterOutput: requireNumber(antimatter, "antimatter plant output"),
    },
  };
}

function buildingContentId(session: EconomySession | undefined, world: SimWorld, slot: number): string {
  const typeIndex = world.buildings.typeIndex[slot] ?? 0;
  const fromRegistry = session?.registry.buildings[typeIndex]?.id;
  if (fromRegistry !== undefined) return fromRegistry;
  return "";
}

function isBuildingComplete(session: EconomySession | undefined, slot: number): boolean {
  if (session === undefined) return true;
  return session.buildingComplete[slot] === 1;
}

function researchedHas(session: EconomySession | undefined, playerId: number, techId: string): boolean {
  return session?.researched[playerId]?.has(techId) === true;
}

export function attachShieldAnchors(
  world: SimWorld,
  registry: DataRegistry,
  rules: FutureDefenseRules = loadFutureDefenseRules(registry),
): ShieldRuntime {
  void registry;
  const runtime: ShieldRuntime = {
    rules,
    domeHp: new Int32Array(SIM_WORLD_CAPACITY),
    rechargeTicks: new Int32Array(SIM_WORLD_CAPACITY),
    interceptReady: new Uint8Array(SIM_WORLD_CAPACITY),
    disableTicks: new Int32Array(SIM_WORLD_CAPACITY),
    singularityHoldTicks: new Int32Array(SIM_WORLD_CAPACITY),
    singularityArmed: new Uint8Array(SIM_WORLD_CAPACITY),
    winner: -1,
  };
  sessions.set(world, runtime);
  registerEraColumns(world, "buildings", [
    "domeHp", "rechargeTicks", "interceptReady", "disableTicks", "singularityHoldTicks", "singularityArmed",
  ], runtime);
  (world as WorldWithFutureShield).futureShieldIntercept = (session, defenderId, x, y) =>
    interceptWarheadAt(world, registry, session, defenderId, x, y);
  return runtime;
}

export function getShieldRuntime(world: SimWorld): ShieldRuntime {
  const runtime = sessions.get(world);
  if (runtime === undefined) throw new Error("Shield Anchor runtime is not attached to this SimWorld");
  return runtime;
}

export function tryGetShieldRuntime(world: SimWorld): ShieldRuntime | undefined {
  return sessions.get(world);
}

function playerPowerGenerated(
  world: SimWorld,
  registry: DataRegistry,
  session: EconomySession | undefined,
  playerId: number,
  rules: FutureDefenseRules,
): number {
  let generated = 0;
  const b = world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if (b.alive[slot] !== 1) continue;
    if ((b.owner[slot] ?? 0) !== playerId) continue;
    if (!isBuildingComplete(session, slot)) continue;
    if (buildingContentId(session, world, slot) !== rules.plant.buildingId) {
      const def = registry.buildings[b.typeIndex[slot] ?? 0];
      if (def?.id !== rules.plant.buildingId) continue;
    }
    generated += rules.plant.baseOutput;
  }
  return generated;
}

function buildingPowerDraw(registry: DataRegistry, buildingId: string): number {
  const def = registry.buildingsById.get(buildingId);
  if (def === undefined) return 0;
  return parseFirstNumber(def.function, /Requires\s+(\d+)\s+Power/i) ?? 0;
}

function playerPowerUsed(
  world: SimWorld,
  registry: DataRegistry,
  session: EconomySession | undefined,
  playerId: number,
): number {
  let used = 0;
  const b = world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if (b.alive[slot] !== 1) continue;
    if ((b.owner[slot] ?? 0) !== playerId) continue;
    if (!isBuildingComplete(session, slot)) continue;
    const id = buildingContentId(session, world, slot) || registry.buildings[b.typeIndex[slot] ?? 0]?.id || "";
    used += buildingPowerDraw(registry, id);
  }
  return used;
}

export function playerHasShieldPower(
  world: SimWorld,
  registry: DataRegistry,
  session: EconomySession | undefined,
  playerId: number,
  rules: FutureDefenseRules,
): boolean {
  const modern = (world as WorldWithFutureShield).modernSim;
  const generated = modern?.powerGenerated[playerId] ?? playerPowerGenerated(world, registry, session, playerId, rules);
  const used = modern?.powerUsed[playerId] ?? playerPowerUsed(world, registry, session, playerId);
  return generated >= used && generated >= rules.shield.powerRequired;
}

function harmonicActive(session: EconomySession | undefined, playerId: number): boolean {
  return researchedHas(session, playerId, HARMONIC_SHIELDING_TECH_ID);
}

export function shieldDomeCapacity(
  rules: FutureDefenseRules,
  session: EconomySession | undefined,
  playerId: number,
): number {
  if (!harmonicActive(session, playerId)) return rules.shield.domeHp;
  const boosted = fxMul(fxFromInt(rules.shield.domeHp), fxAdd(fxFromInt(1), rules.shield.harmonicCapacityBonusFx));
  const rounded = fxRoundToInt(boosted);
  return rounded < rules.shield.domeHp ? rules.shield.domeHp : rounded;
}

export function shieldRechargeTicks(
  rules: FutureDefenseRules,
  session: EconomySession | undefined,
  playerId: number,
): number {
  let seconds = rules.shield.rechargeSecondsFx;
  if (harmonicActive(session, playerId)) {
    seconds = seconds - rules.shield.harmonicRechargeDeltaSecondsFx;
    if (seconds < 0) seconds = 0;
  }
  return secondsFxToTicks(seconds, rules.ticksPerSecond);
}

function anchorCenter(world: SimWorld, registry: DataRegistry, slot: number): { x: Fixed; y: Fixed } {
  const b = world.buildings;
  const def = registry.buildings[b.typeIndex[slot] ?? 0];
  const fp = parseFootprint(def?.footprint ?? "1x1");
  const halfW = fxDiv(fxFromInt(fp.w), fxFromInt(2));
  const halfH = fxDiv(fxFromInt(fp.h), fxFromInt(2));
  return {
    x: fxAdd(fxFromInt(b.tileX[slot] ?? 0), halfW),
    y: fxAdd(fxFromInt(b.tileY[slot] ?? 0), halfH),
  };
}

function tileCenter(tileX: number, tileY: number): { x: Fixed; y: Fixed } {
  const half = fxDiv(fxFromInt(1), fxFromInt(2));
  return {
    x: fxAdd(fxFromInt(tileX), half),
    y: fxAdd(fxFromInt(tileY), half),
  };
}

function syncAnchorState(
  world: SimWorld,
  registry: DataRegistry,
  session: EconomySession | undefined,
  runtime: ShieldRuntime,
): void {
  const b = world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if (b.alive[slot] !== 1) {
      runtime.domeHp[slot] = 0;
      runtime.interceptReady[slot] = 0;
      runtime.rechargeTicks[slot] = 0;
      runtime.singularityHoldTicks[slot] = 0;
      runtime.singularityArmed[slot] = 0;
      continue;
    }
    const id = buildingContentId(session, world, slot) || registry.buildings[b.typeIndex[slot] ?? 0]?.id || "";
    if (id === runtime.rules.shield.buildingId && isBuildingComplete(session, slot)) {
      if ((runtime.disableTicks[slot] ?? 0) > 0) {
        runtime.domeHp[slot] = 0;
        runtime.interceptReady[slot] = 0;
        continue;
      }
      if ((runtime.domeHp[slot] ?? 0) === 0 && (runtime.rechargeTicks[slot] ?? 0) === 0 && (runtime.interceptReady[slot] ?? 0) === 0) {
        const owner = b.owner[slot] ?? 0;
        runtime.domeHp[slot] = shieldDomeCapacity(runtime.rules, session, owner);
        runtime.interceptReady[slot] = runtime.rules.shield.interceptsPerCharge;
      }
    }
    if (id === runtime.rules.singularity.buildingId && isBuildingComplete(session, slot)) {
      runtime.singularityArmed[slot] = 1;
    } else if (id === runtime.rules.singularity.buildingId) {
      runtime.singularityArmed[slot] = 0;
      runtime.singularityHoldTicks[slot] = 0;
    }
  }
}

export function beginShieldRecharge(
  runtime: ShieldRuntime,
  session: EconomySession | undefined,
  world: SimWorld,
  slot: number,
): void {
  const owner = world.buildings.owner[slot] ?? 0;
  runtime.interceptReady[slot] = 0;
  runtime.domeHp[slot] = 0;
  runtime.rechargeTicks[slot] = shieldRechargeTicks(runtime.rules, session, owner);
}

export function findCoveringAnchor(
  world: SimWorld,
  registry: DataRegistry,
  session: EconomySession | undefined,
  defenderId: number,
  tileX: number,
  tileY: number,
): number {
  const runtime = getShieldRuntime(world);
  const target = tileCenter(tileX, tileY);
  const radius = runtime.rules.shield.domeRadiusFx;
  const rSq = BigInt(radius) * BigInt(radius);
  let best = -1;
  let bestSq = rSq + 1n;
  const b = world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if (b.alive[slot] !== 1) continue;
    if ((b.owner[slot] ?? 0) !== defenderId) continue;
    if (!isBuildingComplete(session, slot)) continue;
    const id = buildingContentId(session, world, slot) || registry.buildings[b.typeIndex[slot] ?? 0]?.id || "";
    if (id !== runtime.rules.shield.buildingId) continue;
    if ((runtime.disableTicks[slot] ?? 0) > 0) continue;
    if (!playerHasShieldPower(world, registry, session, defenderId, runtime.rules)) continue;
    const center = anchorCenter(world, registry, slot);
    const dSq = fxDistSq(center.x, center.y, target.x, target.y);
    if (dSq <= rSq && (best < 0 || dSq < bestSq || (dSq === bestSq && slot < best))) {
      best = slot;
      bestSq = dSq;
    }
  }
  return best;
}

/** The power grid already visits every completed structure. Keep a short
 * list of active anchors there, so attacks never scan a city per projectile. */
export function indexDomes(session:EconomySession):number[]|undefined{
  const runtime=tryGetShieldRuntime(session.world);
  if(!runtime)return;
  const index=runtime.coverage??={session,slots:[]};
  index.slots.length=0;
  return index.slots;
}

export function damageAfterDome(world:SimWorld,attacker:number,target:number,building:boolean,raw:number):number{
  if(raw<=0)return 0;
  const runtime=tryGetShieldRuntime(world);
  const index=runtime?.coverage;
  if(!runtime || !index?.slots.length)return raw;
  const {session,slots}=index;
  const {registry}=session;
  const e=world.entities,b=world.buildings;
  if(attacker>=0 && registry.units[e.typeIndex[attacker]!]?.id==="hero_a18")return raw;
  const owner=(building?b:e).owner[target]!;
  if(!playerHasShieldPower(world,registry,session,owner,runtime.rules))return raw;
  const point=building ? anchorCenter(world,registry,target) : tileCenter(e.posX[target]!>>16,e.posY[target]!>>16);
  let best=-1, distance=runtime.rules.shield.domeRadiusFx**2+1;
  for(const slot of slots){
    if(!b.alive[slot] || b.owner[slot]!==owner || !runtime.domeHp[slot] || runtime.disableTicks[slot] || runtime.rechargeTicks[slot])continue;
    const center=anchorCenter(world,registry,slot);
    const square=(center.x-point.x)**2+(center.y-point.y)**2;
    if(square<distance){distance=square;best=slot;}
  }
  return absorbAt(runtime,session,world,best,raw);
}

/** Absorb incoming damage with a powered dome. Returns leftover damage. */
export function absorbDomeDamage(
  world: SimWorld,
  registry: DataRegistry,
  session: EconomySession | undefined,
  defenderId: number,
  tileX: number,
  tileY: number,
  damage: number,
): number {
  if (damage <= 0) return 0;
  const runtime = getShieldRuntime(world);
  syncAnchorState(world, registry, session, runtime);
  const slot = findCoveringAnchor(world, registry, session, defenderId, tileX, tileY);
  return absorbAt(runtime,session,world,slot,damage);
}

function absorbAt(runtime:ShieldRuntime,session:EconomySession|undefined,world:SimWorld,slot:number,damage:number):number{
  if (slot < 0) return damage;
  if ((runtime.rechargeTicks[slot] ?? 0) > 0) return damage;
  const pool = runtime.domeHp[slot] ?? 0;
  if (pool <= 0) return damage;
  if (damage < pool) {
    runtime.domeHp[slot] = pool - damage;
    return 0;
  }
  const leftover = damage - pool;
  beginShieldRecharge(runtime, session, world, slot);
  return leftover;
}

export function interceptWarheadAt(
  world: SimWorld,
  registry: DataRegistry,
  session: EconomySession | undefined,
  defenderId: number,
  x: Fixed,
  y: Fixed,
): boolean {
  const runtime = tryGetShieldRuntime(world);
  if (runtime === undefined) return false;
  syncAnchorState(world, registry, session, runtime);
  const tileX = Math.trunc((x | 0) / 65536);
  const tileY = Math.trunc((y | 0) / 65536);
  const slot = findCoveringAnchor(world, registry, session, defenderId, tileX, tileY);
  if (slot < 0) return false;
  if ((runtime.interceptReady[slot] ?? 0) <= 0 || (runtime.rechargeTicks[slot] ?? 0) > 0) return false;
  runtime.interceptReady[slot] = (runtime.interceptReady[slot] ?? 0) - 1;
  if ((runtime.interceptReady[slot] ?? 0) <= 0) {
    beginShieldRecharge(runtime, session, world, slot);
  }
  return true;
}

export function disableShieldOrPlant(
  world: SimWorld,
  buildingSlot: number,
  disableSecondsFx: Fixed,
): void {
  const runtime = tryGetShieldRuntime(world);
  if (runtime === undefined) return;
  runtime.disableTicks[buildingSlot] = secondsFxToTicks(disableSecondsFx, runtime.rules.ticksPerSecond);
  runtime.domeHp[buildingSlot] = 0;
  runtime.interceptReady[buildingSlot] = 0;
}

export function launchStrategicWarhead(
  world: SimWorld,
  registry: DataRegistry,
  session: EconomySession | undefined,
  attackerId: number,
  defenderId: number,
  tileX: number,
  tileY: number,
): WarheadLaunchResult {
  const runtime = getShieldRuntime(world);
  syncAnchorState(world, registry, session, runtime);
  const slot = findCoveringAnchor(world, registry, session, defenderId, tileX, tileY);
  if (slot >= 0 && (runtime.interceptReady[slot] ?? 0) > 0 && (runtime.rechargeTicks[slot] ?? 0) === 0) {
    runtime.interceptReady[slot] = (runtime.interceptReady[slot] ?? 0) - 1;
    if ((runtime.interceptReady[slot] ?? 0) <= 0) {
      beginShieldRecharge(runtime, session, world, slot);
    }
    return { intercepted: true, interceptorSlot: slot, targetTileX: tileX, targetTileY: tileY };
  }
  void attackerId;
  return { intercepted: false, interceptorSlot: -1, targetTileX: tileX, targetTileY: tileY };
}

export function stepShieldAnchors(
  world: SimWorld,
  registry: DataRegistry,
  session?: EconomySession,
): void {
  const runtime = getShieldRuntime(world);
  syncAnchorState(world, registry, session, runtime);
  const b = world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if (b.alive[slot] !== 1) continue;
    if ((runtime.disableTicks[slot] ?? 0) > 0) {
      runtime.disableTicks[slot] = (runtime.disableTicks[slot] ?? 0) - 1;
    }
    const recharge = runtime.rechargeTicks[slot] ?? 0;
    if (recharge <= 0) continue;
    runtime.rechargeTicks[slot] = recharge - 1;
    if ((runtime.rechargeTicks[slot] ?? 0) > 0) continue;
    const owner = b.owner[slot] ?? 0;
    runtime.domeHp[slot] = shieldDomeCapacity(runtime.rules, session, owner);
    runtime.interceptReady[slot] = runtime.rules.shield.interceptsPerCharge;
  }
}

export function singularityHoldTicksRequired(rules: FutureDefenseRules): number {
  return secondsFxToTicks(rules.singularity.holdSecondsFx, rules.ticksPerSecond);
}

export function stepSingularityVictory(
  world: SimWorld,
  registry: DataRegistry,
  session?: EconomySession,
): number {
  const runtime = getShieldRuntime(world);
  if (session !== undefined && session.winner >= 0) return session.winner;
  if(!wondersAllowed(world))return -1;
  if (runtime.winner >= 0) return runtime.winner;
  syncAnchorState(world, registry, session, runtime);
  const need = singularityHoldTicksRequired(runtime.rules);
  const b = world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if ((runtime.singularityArmed[slot] ?? 0) !== 1) continue;
    if (b.alive[slot] !== 1 || world.players.defeated[b.owner[slot]!]) {
      runtime.singularityHoldTicks[slot] = 0;
      continue;
    }
    runtime.singularityHoldTicks[slot] = (runtime.singularityHoldTicks[slot] ?? 0) + 1;
    if ((runtime.singularityHoldTicks[slot] ?? 0) >= need && need > 0) {
      const owner = b.owner[slot] ?? 0;
      runtime.winner = owner;
      if (session !== undefined) session.winner = owner;
      return owner;
    }
  }
  return session?.winner ?? runtime.winner;
}

export function singularityHoldTicks(world: SimWorld, buildingSlot: number): number {
  return getShieldRuntime(world).singularityHoldTicks[buildingSlot] ?? 0;
}

export function shieldInterceptReady(world: SimWorld, buildingSlot: number): number {
  return getShieldRuntime(world).interceptReady[buildingSlot] ?? 0;
}

export function shieldRechargeRemaining(world: SimWorld, buildingSlot: number): number {
  return getShieldRuntime(world).rechargeTicks[buildingSlot] ?? 0;
}

export function shieldDomeHp(world: SimWorld, buildingSlot: number): number {
  return getShieldRuntime(world).domeHp[buildingSlot] ?? 0;
}
