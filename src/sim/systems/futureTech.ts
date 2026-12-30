/**
 * Ages 13–18 content enablement, Cyber/Transcendence training gates, and
 * Tier 4–5 melee assassin 3.0t suppressed sidearm fallback.
 *
 * BUILD_PLAN still names the Tier 4–5 melee assassins Optical Ghost and
 * Phase Reaver. Live `/data/mercenaries.json` ids are resolved from tier,
 * melee range, and the assassin_melee upgrade line so no gameplay stats
 * are invented here.
 */

import type { DataRegistry } from "../data/registry";
import type { BuildingDef, MercenaryDef, TechnologyDef, UnitDef } from "../data/schema";
import {
  fxDistSq,
  fxFloorToInt,
  fxFromInt,
  fxFromJsonNumber,
  fxMul,
  type Fixed,
} from "../math/fixed";
import { parseFirstNumber, requireFx, requireNumber } from "../pathing/parse";
import { fxRoundToInt, secondsFxToTicks } from "../pathing/fxUtil";
import {
  ORDER_ATTACK,
  TARGET_BUILDING,
  TARGET_UNIT,
  getCombatPathing,
  isStealthed,
  markCombat,
  tryGetCombatPathing,
  type CombatPathingSession,
} from "../pathing/session";
import { lookupStats } from "../pathing/rules";
import { breakStealth } from "./stealth";
import { SIM_WORLD_CAPACITY, despawnEntity, type SimWorld } from "../worldState";
import type { EconomySession } from "../world/session";
import {
  attachShieldAnchors,
  disableShieldOrPlant,
  loadFutureDefenseRules,
  playerHasShieldPower,
  stepShieldAnchors,
  stepSingularityVictory,
  type FutureDefenseRules,
} from "./shieldAnchor";

export const FUTURE_ERA_INDEX_MIN = 5;
export const OPTICAL_GHOST_ALIAS = "Optical Ghost";
export const PHASE_REAVER_ALIAS = "Phase Reaver";
export const LATTICE_WAR_CONSTRUCT_ID = "synth_construct";
export const CYBER_FOUNDRY_ID = "cyber_foundry";

export interface FutureEraDocs {
  gameDesignDocument: string;
  buildPlan: string;
}

export interface SidearmRules {
  minTier: number;
  maxTier: number;
  rangeFx: Fixed;
  damageFactorFx: Fixed;
}

export interface FutureEraRules {
  ages: number[];
  minAge: number;
  maxAge: number;
  sidearm: SidearmRules;
  defense: FutureDefenseRules;
}

export interface FutureContentCatalog {
  ages: number[];
  units: UnitDef[];
  buildings: BuildingDef[];
  technologies: TechnologyDef[];
  mercenaries: MercenaryDef[];
}

export type AssassinAttackMode = "none" | "melee" | "sidearm";

export interface FutureAssassinAttackResult {
  mode: AssassinAttackMode;
  damage: number;
  brokeStealth: boolean;
  usedBackstab: boolean;
}

interface EmpRules {
  disableSecondsFx: Fixed;
  cooldownSecondsFx: Fixed;
}

interface DetonatorRules {
  plantSecondsFx: Fixed;
  fuseSecondsFx: Fixed;
  cooldownSecondsFx: Fixed;
}

interface FutureRuntime {
  rules: FutureEraRules;
  economy: EconomySession | undefined;
  emp: EmpRules;
  empCooldown: Int32Array;
  detonatorPlant: Int32Array;
  detonatorFuse: Int32Array;
  detonatorCd: Int32Array;
  detonatorTarget: Int32Array;
  detonatorBuilding: Uint8Array;
}

const sessions = new WeakMap<SimWorld, FutureRuntime>();

function stripMd(text: string): string {
  return text.replace(/\*/g, "").replace(/`/g, "");
}

export function loadFutureEraRules(registry: DataRegistry, docs: FutureEraDocs): FutureEraRules {
  const futureAges = registry.ages.filter((age) => age.era_index >= FUTURE_ERA_INDEX_MIN).map((age) => age.id);
  if (futureAges.length === 0) throw new Error("ages.json has no Cybernetic/Transcendence ages");
  const minAge = futureAges[0] ?? 0;
  const maxAge = futureAges[futureAges.length - 1] ?? minAge;
  const plain = stripMd(docs.buildPlan);
  const range = parseFirstNumber(plain, /(\d+(?:\.\d+)?)t\s+suppressed sidearm/i);
  const dmgPct = parseFirstNumber(plain, /suppressed sidearm fallback\s+\((\d+(?:\.\d+)?)%\s*dmg/i)
    ?? parseFirstNumber(plain, /(\d+(?:\.\d+)?)%\s*dmg,\s*no backstab/i);
  const tierMatch = /Tiers?\s+(\d+)\s*[–-]\s*(\d+)\s+auto-use/i.exec(plain)
    ?? /Tiers?\s+(\d+)\s*[–-]\s*(\d+)/i.exec(plain);
  const minTier = requireNumber(tierMatch?.[1] !== undefined ? Number(tierMatch[1]) : undefined, "BUILD_PLAN sidearm min tier");
  const maxTier = requireNumber(tierMatch?.[2] !== undefined ? Number(tierMatch[2]) : undefined, "BUILD_PLAN sidearm max tier");
  return {
    ages: futureAges,
    minAge,
    maxAge,
    sidearm: {
      minTier,
      maxTier,
      rangeFx: requireFx(range, "BUILD_PLAN sidearm range"),
      damageFactorFx: fxFromJsonNumber(requireNumber(dmgPct, "BUILD_PLAN sidearm damage percent") / 100),
    },
    defense: loadFutureDefenseRules(registry),
  };
}

export function listFutureContent(registry: DataRegistry, rules?: FutureEraRules): FutureContentCatalog {
  const ages = rules?.ages ?? registry.ages.filter((age) => age.era_index >= FUTURE_ERA_INDEX_MIN).map((age) => age.id);
  const ageSet = new Set(ages);
  return {
    ages,
    units: registry.units.filter((unit) => ageSet.has(unit.age)),
    buildings: registry.buildings.filter((building) => ageSet.has(building.age)),
    technologies: registry.technologies.filter((tech) => ageSet.has(tech.age)),
    mercenaries: registry.mercenaries.filter(
      (merc) => merc.unlock_age <= (ages[ages.length - 1] ?? 0) && merc.obsolete_age > (ages[0] ?? 0),
    ),
  };
}

export function attachFutureEra(
  world: SimWorld,
  registry: DataRegistry,
  docs: FutureEraDocs,
  economy?: EconomySession,
): FutureRuntime {
  const rules = loadFutureEraRules(registry, docs);
  attachShieldAnchors(world, registry, rules.defense);
  const corsair = registry.mercenariesById.get("merc_void_corsair");
  if (corsair === undefined) throw new Error("mercenaries.json missing merc_void_corsair");
  const disableS = parseFirstNumber(corsair.stealth_mechanic, /for\s+(\d+(?:\.\d+)?)s/i);
  const empCd = parseFirstNumber(corsair.stealth_mechanic, /\((\d+(?:\.\d+)?)s\s+CD\)/i);
  const runtime: FutureRuntime = {
    rules,
    economy,
    emp: {
      disableSecondsFx: requireFx(disableS, "Void Corsair EMP disable seconds"),
      cooldownSecondsFx: requireFx(empCd, "Void Corsair EMP cooldown"),
    },
    empCooldown: new Int32Array(SIM_WORLD_CAPACITY),
    detonatorPlant: new Int32Array(SIM_WORLD_CAPACITY),
    detonatorFuse: new Int32Array(SIM_WORLD_CAPACITY),
    detonatorCd: new Int32Array(SIM_WORLD_CAPACITY),
    detonatorTarget: new Int32Array(SIM_WORLD_CAPACITY).fill(-1),
    detonatorBuilding: new Uint8Array(SIM_WORLD_CAPACITY),
  };
  sessions.set(world, runtime);
  return runtime;
}

export function getFutureEra(world: SimWorld): FutureRuntime {
  const runtime = sessions.get(world);
  if (runtime === undefined) throw new Error("Future era runtime is not attached to this SimWorld");
  return runtime;
}

export function tryGetFutureEra(world: SimWorld): FutureRuntime | undefined {
  return sessions.get(world);
}

function meleeAssassins(registry: DataRegistry, rules: FutureEraRules): MercenaryDef[] {
  return registry.mercenaries.filter((merc) => {
    if (merc.tier < rules.sidearm.minTier || merc.tier > rules.sidearm.maxTier) return false;
    return merc.rangeTilesFx < rules.sidearm.rangeFx;
  });
}

/** Resolve BUILD_PLAN aliases onto live mercenaries.json ids. */
export function resolveFutureAssassinId(registry: DataRegistry, rules: FutureEraRules, idOrAlias: string): string {
  const direct = registry.mercenariesById.get(idOrAlias);
  if (direct !== undefined) return direct.id;
  const melee = meleeAssassins(registry, rules).slice().sort((a, b) => a.tier - b.tier || a.unlock_age - b.unlock_age);
  const alias = idOrAlias.trim().toLowerCase();
  if (alias === OPTICAL_GHOST_ALIAS.toLowerCase() || alias === "optical_ghost") {
    const ghost = melee.find((merc) => merc.tier === rules.sidearm.minTier) ?? melee[0];
    if (ghost === undefined) throw new Error("No Tier-4 melee assassin in mercenaries.json");
    return ghost.id;
  }
  if (alias === PHASE_REAVER_ALIAS.toLowerCase() || alias === "phase_reaver") {
    const reaver = [...melee].reverse().find((merc) => merc.tier === rules.sidearm.maxTier) ?? melee[melee.length - 1];
    if (reaver === undefined) throw new Error("No Tier-5 melee assassin in mercenaries.json");
    return reaver.id;
  }
  throw new Error(`Unknown future assassin '${idOrAlias}'`);
}

export function usesSidearmFallback(registry: DataRegistry, rules: FutureEraRules, contentId: string): boolean {
  const merc = registry.mercenariesById.get(contentId);
  if (merc === undefined) return false;
  if (merc.tier < rules.sidearm.minTier || merc.tier > rules.sidearm.maxTier) return false;
  return merc.rangeTilesFx < rules.sidearm.rangeFx;
}

function lineTiles(ax: number, ay: number, bx: number, by: number): Array<{ x: number; y: number }> {
  const tiles: Array<{ x: number; y: number }> = [];
  let x = ax;
  let y = ay;
  const dx = bx > ax ? bx - ax : ax - bx;
  const dy = by > ay ? by - ay : ay - by;
  const sx = ax < bx ? 1 : -1;
  const sy = ay < by ? 1 : -1;
  let err = dx - dy;
  tiles.push({ x, y });
  while (x !== bx || y !== by) {
    const e2 = err * 2;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
    tiles.push({ x, y });
  }
  return tiles;
}

export function isMeleePathBlocked(
  session: CombatPathingSession,
  attacker: number,
  target: number,
): boolean {
  const e = session.world.entities;
  const owner = e.owner[attacker] ?? 0;
  const ax = fxFloorToInt(e.posX[attacker] ?? 0);
  const ay = fxFloorToInt(e.posY[attacker] ?? 0);
  const tx = fxFloorToInt(e.posX[target] ?? 0);
  const ty = fxFloorToInt(e.posY[target] ?? 0);
  const tiles = lineTiles(ax, ay, tx, ty);
  for (let i = 1; i < tiles.length - 1; i++) {
    const tile = tiles[i];
    if (tile === undefined) continue;
    if (!session.grid.isWalkable(tile.x, tile.y, owner)) return true;
  }
  return false;
}

function assassinMeleeRange(session: CombatPathingSession, slot: number): Fixed {
  return session.statsForSlot(slot)?.rangeFx ?? 0;
}

export function resolveAssassinAttackMode(
  world: SimWorld,
  attacker: number,
  target: number,
): AssassinAttackMode {
  const future = getFutureEra(world);
  const combat = getCombatPathing(world);
  const contentId = combat.entityContentId[attacker] ?? "";
  if (!usesSidearmFallback(combat.registry, future.rules, contentId)) {
    const stats = combat.statsForSlot(attacker);
    if (stats === undefined) return "none";
    const dSq = fxDistSq(
      world.entities.posX[attacker] ?? 0,
      world.entities.posY[attacker] ?? 0,
      world.entities.posX[target] ?? 0,
      world.entities.posY[target] ?? 0,
    );
    return dSq <= BigInt(stats.rangeFx) * BigInt(stats.rangeFx) ? "melee" : "none";
  }
  const dSq = fxDistSq(
    world.entities.posX[attacker] ?? 0,
    world.entities.posY[attacker] ?? 0,
    world.entities.posX[target] ?? 0,
    world.entities.posY[target] ?? 0,
  );
  const meleeRange = assassinMeleeRange(combat, attacker);
  const blocked = isMeleePathBlocked(combat, attacker, target);
  if (!blocked && dSq <= BigInt(meleeRange) * BigInt(meleeRange)) return "melee";
  if (blocked && dSq <= BigInt(future.rules.sidearm.rangeFx) * BigInt(future.rules.sidearm.rangeFx)) return "sidearm";
  return "none";
}

export function computeFutureAssassinDamage(
  world: SimWorld,
  attacker: number,
  target: number,
  mode: AssassinAttackMode,
): number {
  if (mode === "none") return 0;
  const future = getFutureEra(world);
  const combat = getCombatPathing(world);
  const atk = combat.statsForSlot(attacker);
  const def = combat.statsForSlot(target);
  if (atk === undefined || def === undefined) return 0;
  let dmg: Fixed = fxFromInt(atk.attack);
  dmg = fxMul(dmg, combat.registry.damageMultiplierFx(atk.damageClass, def.armorClass));
  if (mode === "sidearm") {
    dmg = fxMul(dmg, future.rules.sidearm.damageFactorFx);
  }
  const rounded = fxRoundToInt(dmg);
  return rounded < 0 ? 0 : rounded;
}

export function applyFutureAssassinAttack(
  world: SimWorld,
  attacker: number,
  target: number,
): FutureAssassinAttackResult {
  const combat = getCombatPathing(world);
  const mode = resolveAssassinAttackMode(world, attacker, target);
  if (mode === "none") {
    return { mode, damage: 0, brokeStealth: false, usedBackstab: false };
  }
  const damage = computeFutureAssassinDamage(world, attacker, target, mode);
  const e = world.entities;
  e.hp[target] = (e.hp[target] ?? 0) - damage;
  markCombat(combat, attacker);
  markCombat(combat, target);
  const stats = combat.statsForSlot(attacker);
  const wasStealthed = isStealthed(combat, attacker);
  if (stats?.stealthCapable) breakStealth(combat, attacker);
  const cooldownFx = stats?.cooldownFx ?? fxFromInt(1);
  e.cooldown[attacker] = Math.max(1, secondsFxToTicks(cooldownFx, combat.rules.ticksPerSecond));
  if ((e.hp[target] ?? 0) <= 0) despawnEntity(world, target);
  return {
    mode,
    damage,
    brokeStealth: wasStealthed,
    usedBackstab: false,
  };
}

function buildingIdOf(registry: DataRegistry, world: SimWorld, slot: number): string {
  return registry.buildings[world.buildings.typeIndex[slot] ?? 0]?.id ?? "";
}

function powerDraw(building: BuildingDef): number {
  return parseFirstNumber(building.function, /Requires\s+(\d+)\s+Power/i) ?? 0;
}

export function canTrainFutureUnit(
  session: EconomySession,
  playerId: number,
  buildingSlot: number,
  unitId: string,
): { ok: boolean; reason?: string } {
  const future = tryGetFutureEra(session.world);
  const unit = session.registry.unitsById.get(unitId);
  const merc = session.registry.mercenariesById.get(unitId);
  if (unit === undefined && merc === undefined) return { ok: false, reason: "unknown content" };
  const age = session.world.players.age[playerId] ?? 0;
  const unlock = unit?.age ?? merc?.unlock_age ?? 0;
  const obsolete = merc?.obsolete_age;
  if (unlock > age) return { ok: false, reason: "age too low" };
  if (obsolete !== undefined && age >= obsolete) return { ok: false, reason: "obsolete" };
  const b = session.world.buildings;
  if (b.alive[buildingSlot] !== 1) return { ok: false, reason: "missing building" };
  if ((b.owner[buildingSlot] ?? 0) !== playerId) return { ok: false, reason: "not owner" };
  if (session.buildingComplete[buildingSlot] !== 1) return { ok: false, reason: "incomplete" };
  const buildingId = buildingIdOf(session.registry, session.world, buildingSlot);
  if (unit !== undefined && unit.building_id !== buildingId) return { ok: false, reason: "wrong building" };
  if (merc !== undefined && buildingId !== "mercenary_guild") return { ok: false, reason: "wrong building" };
  const building = session.registry.buildingsById.get(buildingId);
  if (building !== undefined && powerDraw(building) > 0) {
    const rules = future?.rules.defense ?? loadFutureDefenseRules(session.registry);
    const modern = (session.world as SimWorld & { modernSim?: { powerGenerated: Int32Array } }).modernSim;
    const generated = modern?.powerGenerated[playerId];
    if (generated !== undefined) {
      if (generated < powerDraw(building)) return { ok: false, reason: "insufficient power" };
    } else if (buildingId === CYBER_FOUNDRY_ID) {
      const generatedNeed = powerDraw(building);
      const plant = session.registry.buildingsById.get("power_plant");
      const output = plant === undefined ? 0 : (parseFirstNumber(plant.function, /\+(\d+)\s+Grid Power/i) ?? 0);
      let plants = 0;
      for (let i = 0; i < b.count; i++) {
        if (b.alive[i] !== 1) continue;
        if ((b.owner[i] ?? 0) !== playerId) continue;
        if (session.buildingComplete[i] !== 1) continue;
        if (buildingIdOf(session.registry, session.world, i) === "power_plant") plants += 1;
      }
      if (plants * output < generatedNeed) return { ok: false, reason: "insufficient power" };
    } else if (!playerHasShieldPower(session.world, session.registry, session, playerId, rules)) {
      return { ok: false, reason: "insufficient power" };
    }
  }
  return { ok: true };
}

export function canResearchFutureTech(
  session: EconomySession,
  playerId: number,
  techId: string,
): { ok: boolean; reason?: string } {
  const tech = session.registry.technologiesById.get(techId);
  if (tech === undefined) return { ok: false, reason: "unknown tech" };
  if (tech.age > (session.world.players.age[playerId] ?? 0)) return { ok: false, reason: "age too low" };
  return { ok: true };
}

export function canPlaceFutureBuilding(
  session: EconomySession,
  playerId: number,
  buildingId: string,
): { ok: boolean; reason?: string } {
  const building = session.registry.buildingsById.get(buildingId);
  if (building === undefined) return { ok: false, reason: "unknown building" };
  if (building.age > (session.world.players.age[playerId] ?? 0)) return { ok: false, reason: "age too low" };
  return { ok: true };
}

function stepFutureAssassins(world: SimWorld): void {
  const combat = tryGetCombatPathing(world);
  if (combat === undefined) return;
  const future = getFutureEra(world);
  const e = world.entities;
  for (let slot = 0; slot < e.count; slot++) {
    if (e.alive[slot] !== 1) continue;
    if ((e.cooldown[slot] ?? 0) > 0) continue;
    const contentId = combat.entityContentId[slot] ?? "";
    if (!usesSidearmFallback(combat.registry, future.rules, contentId)) continue;
    if ((e.orderType[slot] ?? 0) !== ORDER_ATTACK) continue;
    if ((combat.targetKind[slot] ?? 0) !== TARGET_UNIT) continue;
    const target = e.orderTarget[slot] ?? -1;
    if (target < 0 || e.alive[target] !== 1) continue;
    const mode = resolveAssassinAttackMode(world, slot, target);
    if (mode !== "sidearm") continue;
    applyFutureAssassinAttack(world, slot, target);
  }
}

function detonatorStats(merc: MercenaryDef): DetonatorRules | undefined {
  if (merc.detonatorPlantTimeFx === undefined || merc.detonatorFuseFx === undefined || merc.detonatorCooldownFx === undefined) {
    return undefined;
  }
  return {
    plantSecondsFx: merc.detonatorPlantTimeFx,
    fuseSecondsFx: merc.detonatorFuseFx,
    cooldownSecondsFx: merc.detonatorCooldownFx,
  };
}

function isMachineArmor(armor: string): boolean {
  return armor === "light_machine" || armor === "heavy_armor" || armor === "naval_hull" || armor === "structure" || armor === "fortification";
}

function stepEmpAndDetonators(session: EconomySession): void {
  const future = getFutureEra(session.world);
  const combat = tryGetCombatPathing(session.world);
  if (combat === undefined) return;
  const e = session.world.entities;
  const b = session.world.buildings;
  for (let slot = 0; slot < e.count; slot++) {
    if ((future.empCooldown[slot] ?? 0) > 0) future.empCooldown[slot] = (future.empCooldown[slot] ?? 0) - 1;
    if ((future.detonatorCd[slot] ?? 0) > 0) future.detonatorCd[slot] = (future.detonatorCd[slot] ?? 0) - 1;
    if (e.alive[slot] !== 1) continue;
    const contentId = combat.entityContentId[slot] ?? "";
    const merc = session.registry.mercenariesById.get(contentId);
    if (merc === undefined) continue;

    if (contentId === "merc_void_corsair" && (future.empCooldown[slot] ?? 0) <= 0) {
      if ((e.orderType[slot] ?? 0) === ORDER_ATTACK && (combat.targetKind[slot] ?? 0) === TARGET_BUILDING) {
        const target = e.orderTarget[slot] ?? -1;
        if (target >= 0 && b.alive[target] === 1) {
          const def = session.registry.buildings[b.typeIndex[target] ?? 0];
          if (def?.id === "shield_anchor" || def?.id === "power_plant") {
            const stats = combat.statsForSlot(slot);
            const range = stats?.rangeFx ?? 0;
            const dSq = fxDistSq(
              e.posX[slot] ?? 0,
              e.posY[slot] ?? 0,
              fxFromInt(b.tileX[target] ?? 0),
              fxFromInt(b.tileY[target] ?? 0),
            );
            if (dSq <= BigInt(range) * BigInt(range)) {
              disableShieldOrPlant(session.world, target, future.emp.disableSecondsFx);
              future.empCooldown[slot] = secondsFxToTicks(future.emp.cooldownSecondsFx, combat.rules.ticksPerSecond);
            }
          }
        }
      }
    }

    const det = detonatorStats(merc);
    if (det === undefined || merc.detonator_damage === undefined) continue;
    if ((future.detonatorFuse[slot] ?? 0) > 0) {
      future.detonatorFuse[slot] = (future.detonatorFuse[slot] ?? 0) - 1;
      if ((future.detonatorFuse[slot] ?? 0) > 0) continue;
      const target = future.detonatorTarget[slot] ?? -1;
      const dmg = merc.detonator_damage;
      if ((future.detonatorBuilding[slot] ?? 0) === 1) {
        if (target >= 0 && b.alive[target] === 1) {
          b.hp[target] = (b.hp[target] ?? 0) - dmg;
          if ((b.hp[target] ?? 0) <= 0) b.alive[target] = 0;
        }
      } else if (target >= 0 && e.alive[target] === 1) {
        e.hp[target] = (e.hp[target] ?? 0) - dmg;
        if ((e.hp[target] ?? 0) <= 0) despawnEntity(session.world, target);
      }
      future.detonatorTarget[slot] = -1;
      future.detonatorCd[slot] = secondsFxToTicks(det.cooldownSecondsFx, combat.rules.ticksPerSecond);
      continue;
    }
    if ((future.detonatorPlant[slot] ?? 0) > 0) {
      future.detonatorPlant[slot] = (future.detonatorPlant[slot] ?? 0) - 1;
      if ((future.detonatorPlant[slot] ?? 0) <= 0) {
        future.detonatorFuse[slot] = secondsFxToTicks(det.fuseSecondsFx, combat.rules.ticksPerSecond);
        breakStealth(combat, slot);
      }
      continue;
    }
    if ((future.detonatorCd[slot] ?? 0) > 0) continue;
    if ((e.orderType[slot] ?? 0) !== ORDER_ATTACK) continue;
    const kind = combat.targetKind[slot] ?? 0;
    const target = e.orderTarget[slot] ?? -1;
    if (kind === TARGET_BUILDING && target >= 0 && b.alive[target] === 1) {
      future.detonatorPlant[slot] = secondsFxToTicks(det.plantSecondsFx, combat.rules.ticksPerSecond);
      future.detonatorTarget[slot] = target;
      future.detonatorBuilding[slot] = 1;
      breakStealth(combat, slot);
    } else if (kind === TARGET_UNIT && target >= 0 && e.alive[target] === 1) {
      const armor = combat.statsForSlot(target)?.armorClass ?? "";
      if (!isMachineArmor(armor)) continue;
      future.detonatorPlant[slot] = secondsFxToTicks(det.plantSecondsFx, combat.rules.ticksPerSecond);
      future.detonatorTarget[slot] = target;
      future.detonatorBuilding[slot] = 0;
      breakStealth(combat, slot);
    }
  }
}

export function stepFutureEra(session: EconomySession): number {
  const runtime = tryGetFutureEra(session.world);
  if (runtime === undefined) {
    return session.winner;
  }
  runtime.economy = session;
  stepFutureAssassins(session.world);
  stepEmpAndDetonators(session);
  stepShieldAnchors(session.world, session.registry, session);
  return stepSingularityVictory(session.world, session.registry, session);
}

export function stepFutureEraWorld(world: SimWorld, registry: DataRegistry): number {
  if (tryGetFutureEra(world) === undefined) return -1;
  stepFutureAssassins(world);
  stepShieldAnchors(world, registry);
  return stepSingularityVictory(world, registry);
}

export function futureUnitByRole(registry: DataRegistry, id: string): UnitDef {
  const unit = registry.unitsById.get(id);
  if (unit === undefined) throw new Error(`units.json missing ${id}`);
  return unit;
}

export { lookupStats };
