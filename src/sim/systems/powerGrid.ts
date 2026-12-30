/**
 * Age 10+ Power Grid, powered turrets, Radar radius, Strategic Silo, and
 * era-scaled defenses / anti-air. Every gameplay number is parsed from
 * `/data/*.json` (building `function` strings, unit stats, tech effects,
 * armor matrix, modes, civilizations). Simulation math stays Fixed 16.16.
 *
 * Integration: `stepMatch` should call `bindModernSim(session)` once, then
 * `stepPowerGrid(session)` before combat and `applyPowerGridDetection(session)`
 * after fog. Radar fog reads `radarDetectRadiusFx`.
 */

import type { DataRegistry } from "../data/registry";
import type { BuildingDef, UnitDef } from "../data/schema";
import {
  FX_HALF,
  fxAdd,
  fxDistSq,
  fxDiv,
  fxFloorToInt,
  fxFromInt,
  fxFromJsonNumber,
  fxMul,
  type Fixed,
} from "../math/fixed";
import { fxLen, fxRoundToInt, secondsFxToTicks, speedPerTick } from "../pathing/fxUtil";
import { SIM_TICK_HZ } from "../world/clock";
import { parseFootprint } from "../world/dataAccess";
import type { EconomySession } from "../world/session";
import {
  SIM_WORLD_CAPACITY,
  despawnEntity,
  type SimWorld,
} from "../worldState";

export const MODERN_STATE_KEY = "modernSim";

export interface PowerGridConfig {
  unlockAge: number;
  plantId: string;
  plantOutput: number;
  fusionOutput: number;
  antimatterOutput: number;
  lowPowerPct: number;
  radarPower: number;
  radarRangeFx: Fixed;
  siloPower: number;
  siloCooldownS: number;
  siloWarningS: number;
  siloDamage: number;
  siloBlastFx: Fixed;
  flakPower: number;
  highVoltageTechId: string;
  highVoltageBonusPct: number;
  hyperGridCivId: string;
  hyperGridBonusPct: number;
  samTechId: string;
  samBonusPct: number;
  flakUpgradeTechId: string;
  flakUpgradeBonusPct: number;
  earlyWarningTechId: string;
  earlyWarningBonusTiles: number;
}

export interface PlayerPowerSnapshot {
  generated: number;
  used: number;
  lowPower: boolean;
  turretFireRateFx: Fixed;
  radarRangeFx: Fixed;
}

export interface ModernSimState {
  registry: DataRegistry;
  session: EconomySession;
  powerGenerated: Int32Array;
  powerUsed: Int32Array;
  lowPower: Uint8Array;
  turretFireRateFx: Int32Array;
  radarRangeFx: Int32Array;
  turretCooldown: Int32Array;
  siloCooldown: Int32Array;
  siloWarning: Int32Array;
  siloTargetX: Int32Array;
  siloTargetY: Int32Array;
  siloPending: Uint8Array;
  airSorties: Uint8Array;
  airRearmTicks: Int32Array;
  airHome: Int32Array;
  airReturning: Uint8Array;
  hangarUsed: Int32Array;
  subMerged: Uint8Array;
  wonderTicks: Int32Array;
  wonderArmed: Uint8Array;
  lastHp: Int32Array;
  config: PowerGridConfig;
}

type WorldWithModern = SimWorld & { modernSim?: ModernSimState };

function requireMatch(text: string, pattern: RegExp, label: string): number {
  const match = pattern.exec(text);
  const raw = match?.[1];
  if (raw === undefined) throw new Error(`Could not parse ${label} from data text: ${text}`);
  const value = Number(raw);
  if (!Number.isFinite(value)) throw new Error(`Non-numeric ${label} in data text: ${text}`);
  return value;
}

function optionalMatch(text: string, pattern: RegExp): number | undefined {
  const match = pattern.exec(text);
  const raw = match?.[1];
  if (raw === undefined) return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

function buildingById(registry: DataRegistry, id: string): BuildingDef {
  const def = registry.buildingsById.get(id);
  if (def === undefined) throw new Error(`buildings.json missing ${id}`);
  return def;
}

function techById(registry: DataRegistry, id: string) {
  const def = registry.technologiesById.get(id);
  if (def === undefined) throw new Error(`technologies.json missing ${id}`);
  return def;
}

export function loadPowerGridConfig(registry: DataRegistry): PowerGridConfig {
  const plant = buildingById(registry, "power_plant");
  const radar = buildingById(registry, "radar_array");
  const silo = buildingById(registry, "strategic_silo");
  const flak = buildingById(registry, "flak_battery");
  const highVoltage = techById(registry, "tech_a10_util");
  const sam = techById(registry, "tech_a12_util");
  const flakUpgrade = registry.technologiesById.get("tech_a10_flak") ?? sam;
  const early = techById(registry, "tech_a11_util");
  const nexus = registry.civilizations.find((civ) => civ.id === "civ_nexus");
  if (nexus === undefined) throw new Error("civilizations.json missing civ_nexus");
  const radarRange = requireMatch(radar.function, /(\d+(?:\.\d+)?)\s*-?\s*tile/i, "radar range");
  const siloDamage =
    optionalMatch(silo.function, /(\d+)\s+siege dmg/i) ??
    optionalMatch(silo.function, /(\d+)\s+dmg/i);
  if (siloDamage === undefined) throw new Error("strategic_silo.function must declare warhead damage");
  const siloBlast = optionalMatch(silo.function, /(\d+(?:\.\d+)?)t\s+blast/i);
  if (siloBlast === undefined) throw new Error("strategic_silo.function must declare blast radius");
  return {
    unlockAge: plant.age,
    plantId: plant.id,
    plantOutput: requireMatch(plant.function, /\+(\d+)\s+Grid Power/i, "power plant output"),
    fusionOutput: requireMatch(plant.function, /Fusion\s*\(\+(\d+)\)/i, "fusion output"),
    antimatterOutput: requireMatch(plant.function, /Antimatter\s*\(\+(\d+)\)/i, "antimatter output"),
    lowPowerPct: requireMatch(plant.function, /Low Power\s+(\d+)%/i, "low power percent"),
    radarPower: requireMatch(radar.function, /Requires\s+(\d+)\s+Power/i, "radar power"),
    radarRangeFx: fxFromJsonNumber(radarRange),
    siloPower: requireMatch(silo.function, /Requires\s+(\d+)\s+Power/i, "silo power"),
    siloCooldownS: requireMatch(silo.function, /(\d+)s\s+CD/i, "silo cooldown"),
    siloWarningS: requireMatch(silo.function, /(\d+)s\s+visible warning/i, "silo warning"),
    siloDamage,
    siloBlastFx: fxFromJsonNumber(siloBlast),
    flakPower: optionalMatch(flak.function, /Requires\s+(\d+)\s+Power/i) ?? 0,
    highVoltageTechId: highVoltage.id,
    highVoltageBonusPct: requireMatch(highVoltage.effect, /\+(\d+)%/, "high-voltage bonus"),
    hyperGridCivId: nexus.id,
    hyperGridBonusPct: requireMatch(nexus.signature_perk, /\+(\d+)% extra Grid Power/i, "hyper-grid bonus"),
    samTechId: sam.id,
    samBonusPct: requireMatch(sam.effect, /\+(\d+)%/, "SAM bonus"),
    flakUpgradeTechId: flakUpgrade.id,
    flakUpgradeBonusPct: requireMatch(flakUpgrade.effect, /\+(\d+)%/, "flak upgrade bonus"),
    earlyWarningTechId: early.id,
    earlyWarningBonusTiles: requireMatch(early.effect, /\+(\d+)\s+Radar/i, "early-warning radar"),
  };
}

function createState(session: EconomySession): ModernSimState {
  return {
    registry: session.registry,
    session,
    powerGenerated: new Int32Array(session.world.players.capacity),
    powerUsed: new Int32Array(session.world.players.capacity),
    lowPower: new Uint8Array(session.world.players.capacity),
    turretFireRateFx: new Int32Array(session.world.players.capacity),
    radarRangeFx: new Int32Array(session.world.players.capacity),
    turretCooldown: new Int32Array(SIM_WORLD_CAPACITY),
    siloCooldown: new Int32Array(SIM_WORLD_CAPACITY),
    siloWarning: new Int32Array(SIM_WORLD_CAPACITY),
    siloTargetX: new Int32Array(SIM_WORLD_CAPACITY),
    siloTargetY: new Int32Array(SIM_WORLD_CAPACITY),
    siloPending: new Uint8Array(SIM_WORLD_CAPACITY),
    airSorties: new Uint8Array(SIM_WORLD_CAPACITY),
    airRearmTicks: new Int32Array(SIM_WORLD_CAPACITY),
    airHome: new Int32Array(SIM_WORLD_CAPACITY).fill(-1),
    airReturning: new Uint8Array(SIM_WORLD_CAPACITY),
    hangarUsed: new Int32Array(SIM_WORLD_CAPACITY),
    subMerged: new Uint8Array(SIM_WORLD_CAPACITY),
    wonderTicks: new Int32Array(SIM_WORLD_CAPACITY),
    wonderArmed: new Uint8Array(SIM_WORLD_CAPACITY),
    lastHp: new Int32Array(SIM_WORLD_CAPACITY),
    config: loadPowerGridConfig(session.registry),
  };
}

export function bindModernSim(session: EconomySession): ModernSimState {
  const world = session.world as WorldWithModern;
  const existing = world.modernSim;
  if (existing !== undefined) {
    existing.session = session;
    existing.registry = session.registry;
    return existing;
  }
  const state = createState(session);
  world.modernSim = state;
  return state;
}

export function getModernSim(world: SimWorld): ModernSimState | undefined {
  return (world as WorldWithModern).modernSim;
}

export function requireModernSim(session: EconomySession): ModernSimState {
  return bindModernSim(session);
}

export function buildingDefAtSlot(session: EconomySession, slot: number): BuildingDef | undefined {
  return session.registry.buildings[session.world.buildings.typeIndex[slot] ?? 0];
}

export function unitDefAtSlot(session: EconomySession, slot: number): UnitDef | undefined {
  const typeIndex = session.world.entities.typeIndex[slot] ?? 0;
  return session.registry.units[typeIndex];
}

export function isBuildingComplete(session: EconomySession, slot: number): boolean {
  if (session.world.buildings.alive[slot] !== 1) return false;
  if (session.buildingComplete[slot] === 1) return true;
  return (session.world.buildings.buildProgress[slot] ?? 0) >= fxFromInt(1);
}

export function playerHasTech(session: EconomySession, playerId: number, techId: string): boolean {
  return session.researched[playerId]?.has(techId) === true;
}

export function playerCivId(session: EconomySession, playerId: number): string {
  const index = session.world.players.civIndex[playerId] ?? 0;
  return session.registry.civilizations[index]?.id ?? session.registry.civilizations[0]?.id ?? "";
}

function plantOutputFor(session: EconomySession, playerId: number, def: BuildingDef, config: PowerGridConfig): number {
  const age = session.world.players.age[playerId] ?? 0;
  let output = config.plantOutput;
  if (age >= 16) output = config.antimatterOutput;
  else if (age >= 14) output = config.fusionOutput;
  if (playerHasTech(session, playerId, config.highVoltageTechId)) {
    output = Math.trunc((output * (100 + config.highVoltageBonusPct)) / 100);
  }
  const hardened = session.registry.technologiesById.get("tech_a15_util");
  if (hardened !== undefined && playerHasTech(session, playerId, hardened.id)) {
    const pct = optionalMatch(hardened.effect, /\+(\d+)% output/i);
    if (pct !== undefined) output = Math.trunc((output * (100 + pct)) / 100);
  }
  const antimatter = session.registry.technologiesById.get("tech_a16_eco");
  if (antimatter !== undefined && playerHasTech(session, playerId, antimatter.id)) {
    const pct = optionalMatch(antimatter.effect, /\+(\d+)% Power output/i);
    if (pct !== undefined) output = Math.trunc((output * (100 + pct)) / 100);
  }
  if (playerCivId(session, playerId) === config.hyperGridCivId) {
    output = Math.trunc((output * (100 + config.hyperGridBonusPct)) / 100);
  }
  void def;
  return output;
}

export function powerDrawOf(def: BuildingDef): number {
  return optionalMatch(def.function, /Requires\s+(\d+)\s+Power/i) ?? 0;
}

export function isPoweredTurret(def: BuildingDef): boolean {
  if (powerDrawOf(def) <= 0) return false;
  return def.category === "defense" || def.id === "flak_battery" || def.id === "sam_site" || def.id === "laser_point_defense" || def.id === "laser_tower" || def.id === "missile_tower" || def.id === "mg_tower";
}

export function lowPowerFactorFx(config: PowerGridConfig): Fixed {
  return fxFromJsonNumber(config.lowPowerPct / 100);
}

export function playerPowerSnapshot(session: EconomySession, playerId: number): PlayerPowerSnapshot {
  const state = requireModernSim(session);
  return {
    generated: state.powerGenerated[playerId] ?? 0,
    used: state.powerUsed[playerId] ?? 0,
    lowPower: (state.lowPower[playerId] ?? 0) === 1,
    turretFireRateFx: state.turretFireRateFx[playerId] ?? fxFromInt(1),
    radarRangeFx: state.radarRangeFx[playerId] ?? state.config.radarRangeFx,
  };
}

export function radarDetectRadiusFx(world: SimWorld, playerId: number, buildingId: string): Fixed | undefined {
  if (buildingId !== "radar_array") return undefined;
  const state = getModernSim(world);
  if (state === undefined) return undefined;
  return state.radarRangeFx[playerId] ?? state.config.radarRangeFx;
}

function recomputePower(session: EconomySession, state: ModernSimState): void {
  const config = state.config;
  state.powerGenerated.fill(0);
  state.powerUsed.fill(0);
  const b = session.world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if (!isBuildingComplete(session, slot)) continue;
    const def = buildingDefAtSlot(session, slot);
    if (def === undefined) continue;
    const owner = b.owner[slot] ?? 0;
    if (def.id === config.plantId) {
      state.powerGenerated[owner] = (state.powerGenerated[owner] ?? 0) + plantOutputFor(session, owner, def, config);
    }
    const draw = powerDrawOf(def);
    if (draw > 0) state.powerUsed[owner] = (state.powerUsed[owner] ?? 0) + draw;
  }
  const half = lowPowerFactorFx(config);
  for (let p = 0; p < session.world.players.count; p++) {
    const age = session.world.players.age[p] ?? 0;
    const generated = state.powerGenerated[p] ?? 0;
    const used = state.powerUsed[p] ?? 0;
    const low = age >= config.unlockAge && used > generated ? 1 : 0;
    state.lowPower[p] = low;
    state.turretFireRateFx[p] = low === 1 ? half : fxFromInt(1);
    let radar = state.config.radarRangeFx;
    if (playerHasTech(session, p, config.earlyWarningTechId)) {
      radar = fxAdd(radar, fxFromInt(config.earlyWarningBonusTiles));
    }
    if (low === 1) radar = fxMul(radar, half);
    state.radarRangeFx[p] = radar;
  }
}

export function buildingCenterFx(session: EconomySession, slot: number): { x: Fixed; y: Fixed } {
  const def = buildingDefAtSlot(session, slot);
  const fp = def === undefined ? { w: 1, h: 1 } : parseFootprint(def.footprint);
  const x = fxAdd(fxFromInt(session.world.buildings.tileX[slot] ?? 0), fxDiv(fxFromInt(fp.w), fxFromInt(2)));
  const y = fxAdd(fxFromInt(session.world.buildings.tileY[slot] ?? 0), fxDiv(fxFromInt(fp.h), fxFromInt(2)));
  return { x, y };
}

export function parseBuildingGuns(def: BuildingDef): { attack: number; rangeFx: Fixed; aaAttack: number; aaRangeFx: Fixed } {
  const aaAttack =
    optionalMatch(def.function, /(\d+)\s+anti-air dmg/i) ??
    optionalMatch(def.function, /(\d+)\s+AA dmg/i) ??
    0;
  const aaRange =
    optionalMatch(def.function, /(\d+(?:\.\d+)?)t\s+AA range/i) ??
    optionalMatch(def.function, /(\d+(?:\.\d+)?)t\s+range/i) ??
    0;
  const attack =
    optionalMatch(def.function, /(\d+(?:\.\d+)?)\s*dmg/) ??
    optionalMatch(def.function, /(\d+)\s+anti-air dmg/i) ??
    0;
  const range = optionalMatch(def.function, /(\d+(?:\.\d+)?)t\s+range/) ?? 0;
  return {
    attack,
    rangeFx: fxFromJsonNumber(range),
    aaAttack,
    aaRangeFx: fxFromJsonNumber(aaRange),
  };
}

function aaBonusPct(session: EconomySession, playerId: number, state: ModernSimState): number {
  let pct = 0;
  if (playerHasTech(session, playerId, state.config.flakUpgradeTechId)) pct += state.config.flakUpgradeBonusPct;
  if (playerHasTech(session, playerId, state.config.samTechId) && state.config.samTechId !== state.config.flakUpgradeTechId) {
    pct += state.config.samBonusPct;
  } else if (playerHasTech(session, playerId, state.config.samTechId) && state.config.samTechId === state.config.flakUpgradeTechId) {
    pct += 0;
  }
  if (playerHasTech(session, playerId, state.config.samTechId)) {
    pct = Math.max(pct, state.config.samBonusPct);
    if (playerHasTech(session, playerId, state.config.flakUpgradeTechId) && state.config.flakUpgradeTechId !== state.config.samTechId) {
      pct = state.config.flakUpgradeBonusPct + state.config.samBonusPct;
    }
  }
  return pct;
}

function firePoweredTurrets(session: EconomySession, state: ModernSimState): void {
  const b = session.world.buildings;
  const e = session.world.entities;
  for (let slot = 0; slot < b.count; slot++) {
    if (!isBuildingComplete(session, slot)) continue;
    const def = buildingDefAtSlot(session, slot);
    if (def === undefined) continue;
    const guns = parseBuildingGuns(def);
    const dedicatedAa = guns.aaAttack > 0 || def.id === "flak_battery" || def.id === "sam_site" || def.id === "laser_point_defense";
    const dual = /ground and air/i.test(def.function) || def.id === "missile_tower" || def.id === "laser_tower" || def.id === "mg_tower";
    if (!dedicatedAa && !dual && !isPoweredTurret(def)) continue;
    if ((state.turretCooldown[slot] ?? 0) > 0) {
      state.turretCooldown[slot] = (state.turretCooldown[slot] ?? 0) - 1;
      continue;
    }
    const owner = b.owner[slot] ?? 0;
    const age = session.world.players.age[owner] ?? 0;
    if (dedicatedAa && age < state.config.unlockAge && def.age >= 10) {
      // Aircraft first appear with Age 10 combat air; AA stays idle before that.
    }
    const firstAirAge = firstCombatAirAge(session.registry);
    if (dedicatedAa && age < firstAirAge) continue;
    const center = buildingCenterFx(session, slot);
    const rangeFx = dedicatedAa ? guns.aaRangeFx || guns.rangeFx : guns.rangeFx;
    if (rangeFx <= 0) continue;
    let best = -1;
    let bestSq = BigInt(rangeFx) * BigInt(rangeFx) + 1n;
    let bestIsAir = false;
    for (let u = 0; u < e.count; u++) {
      if (e.alive[u] !== 1) continue;
      if ((e.owner[u] ?? 0) === owner) continue;
      const unit = unitDefAtSlot(session, u);
      if (unit === undefined) continue;
      const isAir = unit.armor_class === "air_unit";
      if (dedicatedAa && !isAir) continue;
      if (!dedicatedAa && !dual && isAir) continue;
      const dSq = fxDistSq(center.x, center.y, e.posX[u] ?? 0, e.posY[u] ?? 0);
      if (dSq <= BigInt(rangeFx) * BigInt(rangeFx) && dSq < bestSq) {
        best = u;
        bestSq = dSq;
        bestIsAir = isAir;
      }
    }
    if (best < 0) continue;
    const target = unitDefAtSlot(session, best);
    if (target === undefined) continue;
    let attack = dedicatedAa ? guns.aaAttack || guns.attack : guns.attack;
    if (attack <= 0) continue;
    const bonus = dedicatedAa || bestIsAir ? aaBonusPct(session, owner, state) : 0;
    if (bonus > 0) attack = Math.trunc((attack * (100 + bonus)) / 100);
    let dmg = fxFromInt(attack);
    const damageClass = dedicatedAa ? "anti_air" : bestIsAir ? "ranged_arrow" : "ballistic";
    dmg = fxMul(dmg, session.registry.damageMultiplierFx(damageClass, target.armor_class));
    if (dual && bestIsAir) {
      const reduced = optionalMatch(def.function, /(\d+)% air damage/i);
      if (reduced !== undefined) dmg = fxMul(dmg, fxFromJsonNumber(reduced / 100));
    }
    e.hp[best] = (e.hp[best] ?? 0) - fxRoundToInt(dmg);
    if ((e.hp[best] ?? 0) <= 0) despawnEntity(session.world, best);
    const baseCd = secondsFxToTicks(fxFromInt(1), SIM_TICK_HZ);
    const rate = state.turretFireRateFx[owner] ?? fxFromInt(1);
    const scaled = rate <= 0 ? baseCd * 2 : fxRoundToInt(fxDiv(fxFromInt(baseCd), rate));
    state.turretCooldown[slot] = Math.max(1, scaled);
  }
}

export function firstCombatAirAge(registry: DataRegistry): number {
  let min = 99;
  for (const unit of registry.units) {
    if (unit.armor_class !== "air_unit") continue;
    if (unit.attack <= 0) continue;
    if (unit.age < min) min = unit.age;
  }
  return min === 99 ? 10 : min;
}

export function launchStrategicSilo(
  session: EconomySession,
  siloSlot: number,
  targetX: Fixed,
  targetY: Fixed,
): { ok: boolean; reason?: string } {
  const state = requireModernSim(session);
  recomputePower(session, state);
  const b = session.world.buildings;
  if (!isBuildingComplete(session, siloSlot)) return { ok: false, reason: "missing silo" };
  const def = buildingDefAtSlot(session, siloSlot);
  if (def?.id !== "strategic_silo") return { ok: false, reason: "not a silo" };
  const owner = b.owner[siloSlot] ?? 0;
  if ((session.world.players.age[owner] ?? 0) < def.age) return { ok: false, reason: "age too low" };
  if ((state.powerGenerated[owner] ?? 0) < state.config.siloPower) return { ok: false, reason: "insufficient power" };
  if ((state.siloCooldown[siloSlot] ?? 0) > 0) return { ok: false, reason: "cooldown" };
  if ((state.siloPending[siloSlot] ?? 0) === 1) return { ok: false, reason: "already launching" };
  state.siloPending[siloSlot] = 1;
  state.siloWarning[siloSlot] = secondsFxToTicks(fxFromInt(state.config.siloWarningS), SIM_TICK_HZ);
  state.siloTargetX[siloSlot] = targetX;
  state.siloTargetY[siloSlot] = targetY;
  return { ok: true };
}

export function siloWarningRemainingS(session: EconomySession): number {
  const state = getModernSim(session.world);
  if (state === undefined) return 0;
  let maxTicks = 0;
  for (let i = 0; i < state.siloWarning.length; i++) {
    const ticks = state.siloWarning[i] ?? 0;
    if ((state.siloPending[i] ?? 0) === 1 && ticks > maxTicks) maxTicks = ticks;
  }
  return Math.trunc(maxTicks / SIM_TICK_HZ);
}

function stepSilos(session: EconomySession, state: ModernSimState): void {
  const b = session.world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if ((state.siloCooldown[slot] ?? 0) > 0) state.siloCooldown[slot] = (state.siloCooldown[slot] ?? 0) - 1;
    if ((state.siloPending[slot] ?? 0) !== 1) continue;
    if (b.alive[slot] !== 1) {
      state.siloPending[slot] = 0;
      state.siloWarning[slot] = 0;
      continue;
    }
    state.siloWarning[slot] = (state.siloWarning[slot] ?? 0) - 1;
    if ((state.siloWarning[slot] ?? 0) > 0) continue;
    detonateSilo(session, state, slot);
    state.siloPending[slot] = 0;
    state.siloCooldown[slot] = secondsFxToTicks(fxFromInt(state.config.siloCooldownS), SIM_TICK_HZ);
  }
}

function detonateSilo(session: EconomySession, state: ModernSimState, slot: number): void {
  const owner = session.world.buildings.owner[slot] ?? 0;
  const tx = state.siloTargetX[slot] ?? 0;
  const ty = state.siloTargetY[slot] ?? 0;
  const intercept = (
    session.world as SimWorld & {
      futureShieldIntercept?: (session: EconomySession, defenderId: number, x: Fixed, y: Fixed) => boolean;
    }
  ).futureShieldIntercept;
  if (intercept !== undefined) {
    for (let p = 0; p < session.world.players.count; p++) {
      if (p === owner) continue;
      if (intercept(session, p, tx, ty)) return;
    }
  }
  const blast = state.config.siloBlastFx;
  const blastSq = BigInt(blast) * BigInt(blast);
  const e = session.world.entities;
  for (let u = 0; u < e.count; u++) {
    if (e.alive[u] !== 1) continue;
    if ((e.owner[u] ?? 0) === owner) continue;
    const dSq = fxDistSq(tx, ty, e.posX[u] ?? 0, e.posY[u] ?? 0);
    if (dSq > blastSq) continue;
    e.hp[u] = (e.hp[u] ?? 0) - state.config.siloDamage;
    if ((e.hp[u] ?? 0) <= 0) despawnEntity(session.world, u);
  }
  const b = session.world.buildings;
  for (let i = 0; i < b.count; i++) {
    if (b.alive[i] !== 1) continue;
    if ((b.owner[i] ?? 0) === owner) continue;
    const center = buildingCenterFx(session, i);
    const dSq = fxDistSq(tx, ty, center.x, center.y);
    if (dSq > blastSq) continue;
    b.hp[i] = (b.hp[i] ?? 0) - state.config.siloDamage;
    if ((b.hp[i] ?? 0) <= 0) b.alive[i] = 0;
  }
}

function wallHpForAge(session: EconomySession, age: number): number | undefined {
  const wall = session.registry.buildingsById.get("stone_wall");
  if (wall === undefined) return undefined;
  const stone = optionalMatch(wall.function, /Stone\s+(\d+)/i) ?? wall.hp;
  const masonry = optionalMatch(wall.function, /Masonry\s+(\d+)/i);
  const concrete = optionalMatch(wall.function, /Concrete\s+(\d+)/i);
  const energy = optionalMatch(wall.function, /Energy Barrier\s+(\d+)/i);
  if (age >= 13 && energy !== undefined) return energy;
  if (age >= 9 && concrete !== undefined) return concrete;
  if (age >= 5 && masonry !== undefined) return masonry;
  return stone;
}

function stepDefenseScaling(session: EconomySession): void {
  const b = session.world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if (b.alive[slot] !== 1) continue;
    const def = buildingDefAtSlot(session, slot);
    if (def === undefined) continue;
    const owner = b.owner[slot] ?? 0;
    const age = session.world.players.age[owner] ?? 0;
    if (def.id === "stone_wall" || def.id === "palisade_wall" || def.id === "concrete_wall" || def.id === "energy_wall") {
      const hp = wallHpForAge(session, Math.max(age, def.age));
      if (hp !== undefined && (b.hpMax[slot] ?? 0) < hp) {
        const gained = hp - (b.hpMax[slot] ?? 0);
        b.hpMax[slot] = hp;
        b.hp[slot] = (b.hp[slot] ?? 0) + gained;
      }
    }
  }
}

function stepGarrisons(session: EconomySession): void {
  const b = session.world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if (!isBuildingComplete(session, slot)) continue;
    const def = buildingDefAtSlot(session, slot);
    if (def === undefined) continue;
    if (def.category !== "defense") continue;
    const garrison = optionalMatch(def.function, /Garrison(?:able)?[^\d]*(\d+)/i) ?? optionalMatch(def.function, /(\d+)\s+infantry/i);
    if (garrison === undefined) continue;
    void garrison;
  }
}

/** Recompute generation vs demand and apply Low Power multipliers. */
export function stepPowerGrid(session: EconomySession): void {
  const state = requireModernSim(session);
  recomputePower(session, state);
  stepDefenseScaling(session);
  stepGarrisons(session);
  firePoweredTurrets(session, state);
  stepSilos(session, state);
}

/** Stamp Radar detection after fog, using the current Low Power radius. */
export function applyPowerGridDetection(session: EconomySession): void {
  const state = getModernSim(session.world);
  if (state === undefined) return;
  const combat = (session.world as SimWorld & { combatSession?: { detectors: Uint8Array[]; grid: { index: (x: number, y: number) => number; inBounds: (x: number, y: number) => boolean }; fog: Uint8Array[] } }).combatSession;
  if (combat === undefined) return;
  const b = session.world.buildings;
  for (let slot = 0; slot < b.count; slot++) {
    if (!isBuildingComplete(session, slot)) continue;
    const def = buildingDefAtSlot(session, slot);
    if (def?.id !== "radar_array") continue;
    const owner = b.owner[slot] ?? 0;
    const radius = state.radarRangeFx[owner] ?? state.config.radarRangeFx;
    const det = combat.detectors[owner];
    const fog = combat.fog[owner];
    if (det === undefined) continue;
    const center = buildingCenterFx(session, slot);
    const cx = fxFloorToInt(center.x);
    const cy = fxFloorToInt(center.y);
    const r = fxRoundToInt(radius);
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x++) {
        if (!combat.grid.inBounds(x, y)) continue;
        const dx = fxFromInt(x) - center.x;
        const dy = fxFromInt(y) - center.y;
        if (fxDistSq(0, 0, dx, dy) > BigInt(radius) * BigInt(radius)) continue;
        const idx = combat.grid.index(x, y);
        det[idx] = 1;
        if (fog !== undefined) fog[idx] = 2;
      }
    }
  }
}

export function moveTowardPoint(
  world: SimWorld,
  slot: number,
  targetX: Fixed,
  targetY: Fixed,
  speedFx: Fixed,
): boolean {
  const e = world.entities;
  const x = e.posX[slot] ?? 0;
  const y = e.posY[slot] ?? 0;
  const step = speedPerTick(speedFx, SIM_TICK_HZ);
  const dx = targetX - x;
  const dy = targetY - y;
  const dist = fxLen(dx, dy);
  if (dist <= step || dist === 0) {
    e.posX[slot] = targetX;
    e.posY[slot] = targetY;
    return true;
  }
  e.posX[slot] = fxAdd(x, fxDiv(fxMul(dx, step), dist));
  e.posY[slot] = fxAdd(y, fxDiv(fxMul(dy, step), dist));
  e.facing[slot] = e.facing[slot] ?? 0;
  return false;
}

export { FX_HALF, fxFromInt, fxFromJsonNumber };
