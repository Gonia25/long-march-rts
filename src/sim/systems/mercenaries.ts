import {recordStatusContact} from "../world/visibleContacts";
import {rememberPlantReceipt,advancePlantReceipt,recordResolvedPlantReceipt,clearPlantReceipt} from "../world/delayedContactReceipt";
/**
 * Mercenary Guild training (no hard caps), War Crucible upgrades,
 * Veiled Blade / Hitman / Saboteur carry-over, and detector flag sync.
 *
 * All costs, timers, radii, and percents come from mercenaries.json,
 * technologies.json, buildings.json, and civilizations.json.
 */

import { killBuilding, killUnit } from "./casualties";
import type { MercenaryDef, ResourceCost } from "../data/schema";
import {
  fxAdd,
  fxDistSq,
  fxFromInt,
  fxFromJsonNumber,
  fxMul,
  type Fixed,
} from "../math/fixed";
import { fxRoundToInt } from "../pathing/fxUtil";
import {
  EntityFlag,
  getPlayerStock,
  setPlayerStock,
  spawnEntity,
  type SimWorld,
} from "../worldState";
import {
  getCombatPathing,
  isStealthed,
  setStealthed,
  tryGetCombatPathing,
  type CombatPathingSession,
} from "../pathing/session";
import { breakStealth } from "./stealth";
import {
  antiquityTicks,
  attachAntiquity,
  buildingId,
  buildingReady,
  entityId,
  getAntiquity,
  isBiologicalArmor,
  playerHasTech,
} from "./morale";
import { civBonusPct } from "./heroes";

const RESOURCE_KEYS = ["food", "water", "wood", "stone", "gold", "copper"] as const;

function optionalCapturedNumber(text: string, pattern: RegExp): number | undefined {
  const match = pattern.exec(text);
  if (match === null || match[1] === undefined) return undefined;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : undefined;
}

function costAmount(cost: ResourceCost, key: (typeof RESOURCE_KEYS)[number]): number {
  return cost[key];
}

function canAfford(world: SimWorld, playerId: number, cost: ResourceCost): boolean {
  for (let i = 0; i < RESOURCE_KEYS.length; i++) {
    const key = RESOURCE_KEYS[i];
    if (key === undefined) continue;
    if (getPlayerStock(world, playerId, i) < costAmount(cost, key)) return false;
  }
  return true;
}

function deductCost(world: SimWorld, playerId: number, cost: ResourceCost): void {
  for (let i = 0; i < RESOURCE_KEYS.length; i++) {
    const key = RESOURCE_KEYS[i];
    if (key === undefined) continue;
    setPlayerStock(world, playerId, i, getPlayerStock(world, playerId, i) - costAmount(cost, key));
  }
}

function discountedMercCost(world: SimWorld, playerId: number, merc: MercenaryDef): ResourceCost {
  const pct = civBonusPct(world, playerId, "gold_cost", "mercenary");
  if (pct === 0) return merc.cost;
  const gold = fxRoundToInt(fxMul(fxFromInt(merc.cost.gold), fxAdd(fxFromInt(1), fxFromJsonNumber(pct / 100))));
  return { ...merc.cost, gold: gold < 0 ? 0 : gold };
}

function guildBuildingSlot(world: SimWorld, session: CombatPathingSession, playerId: number, buildingSlot: number): boolean {
  if (!buildingReady(world, buildingSlot)) return false;
  if ((world.buildings.owner[buildingSlot] ?? 0) !== playerId) return false;
  return buildingId(world, session, buildingSlot) === "mercenary_guild";
}

export function canTrainMercenary(
  world: SimWorld,
  playerId: number,
  buildingSlot: number,
  mercId: string,
): { ok: boolean; reason?: string } {
  const session = tryGetCombatPathing(world);
  const runtime = getAntiquity(world);
  const merc = runtime.registry.mercenariesById.get(mercId);
  if (merc === undefined) return { ok: false, reason: "unknown mercenary" };
  if (session === undefined) return { ok: false, reason: "combat session missing" };
  if (!guildBuildingSlot(world, session, playerId, buildingSlot)) return { ok: false, reason: "wrong building" };
  const age = world.players.age[playerId] ?? 1;
  if (merc.unlock_age > age) return { ok: false, reason: "age too low" };
  if (merc.obsolete_age <= age) return { ok: false, reason: "obsolete" };
  if (merc.hard_cap !== 0) return { ok: false, reason: "hard cap is forbidden" };
  const pop = world.players.pop[playerId] ?? 0;
  const cap = world.players.popCap[playerId] ?? 0;
  if (cap > 0 && pop + merc.pop > cap) return { ok: false, reason: "pop cap" };
  if (!canAfford(world, playerId, discountedMercCost(world, playerId, merc))) {
    return { ok: false, reason: "cannot afford" };
  }
  return { ok: true };
}

export function trainMercenaryNow(
  world: SimWorld,
  playerId: number,
  buildingSlot: number,
  mercId: string,
): { ok: boolean; slot?: number; reason?: string } {
  const check = canTrainMercenary(world, playerId, buildingSlot, mercId);
  if (!check.ok) return check;
  const session = getCombatPathing(world);
  const runtime = getAntiquity(world);
  const merc = runtime.registry.mercenariesById.get(mercId);
  if (merc === undefined) return { ok: false, reason: "unknown mercenary" };
  deductCost(world, playerId, discountedMercCost(world, playerId, merc));
  const mercIndex = runtime.registry.mercenaries.findIndex((entry) => entry.id === mercId);
  const slot = spawnEntity(world, {
    owner: playerId,
    typeIndex: runtime.registry.units.length + mercIndex,
    kind: 1,
    x: fxFromInt(world.buildings.tileX[buildingSlot] ?? 0),
    y: fxFromInt((world.buildings.tileY[buildingSlot] ?? 0) + 3),
    facing: 0,
    hp: merc.hp,
  });
  if (slot < 0) return { ok: false, reason: "world full" };
  session.entityContentId[slot] = mercId;
  world.players.pop[playerId] = (world.players.pop[playerId] ?? 0) + merc.pop;
  if (merc.restealth_ooc_seconds !== undefined || merc.armor_class === "stealth_bio") {
    world.entities.stateFlags[slot] = (world.entities.stateFlags[slot] ?? 0) | EntityFlag.Stealthed;
  }
  return { ok: true, slot };
}

function processMercenaryTrainCommands(world: SimWorld): void {
  const kept = [];
  for (const command of world.commandQueue.commands) {
    if (command.type === "train" && getAntiquity(world).registry.mercenariesById.has(command.unitId)) {
      trainMercenaryNow(world, command.playerId, command.buildingSlot, command.unitId);
      continue;
    }
    kept.push(command);
  }
  world.commandQueue.commands = kept;
  world.commandQueue.count = kept.length;
}

export function syncWarCrucibleFlags(world: SimWorld): void {
  const session = tryGetCombatPathing(world);
  if (session === undefined) return;
  let anyKeen = false;
  for (let p = 0; p < world.players.count; p++) {
    const keen = playerHasTech(world, p, "tech_crucible_keen_watch");
    const twin = playerHasTech(world, p, "tech_crucible_twin_strike");
    world.match.keenWatch[p] = keen ? 1 : 0;
    world.match.twinStrike[p] = twin ? 1 : 0;
    session.twinStrike[p] = twin ? 1 : 0;
    if (keen) anyKeen = true;
  }
  session.keenWatch = anyKeen;
}

export function keenWatchActive(world: SimWorld, playerId: number): boolean {
  if (playerHasTech(world, playerId, "tech_crucible_keen_watch")) return true;
  return (world.match.keenWatch[playerId] ?? 0) === 1;
}

export function mercenarySpeedFactorFx(world: SimWorld, slot: number): Fixed {
  const session = getCombatPathing(world);
  const runtime = getAntiquity(world);
  const merc = runtime.registry.mercenariesById.get(entityId(session, slot));
  if (merc === undefined) return fxFromInt(1);
  const owner = world.entities.owner[slot] ?? 0;
  let factor = fxFromInt(1);
  const carry = merc.war_crucible_carryover ?? "";
  if (playerHasTech(world, owner, "tech_crucible_swift_footwork")) {
    const tech = runtime.registry.technologiesById.get("tech_crucible_swift_footwork");
    const pct =
      optionalCapturedNumber(tech?.effect ?? carry, /\+(\d+(?:\.\d+)?)%\s+(?:permanent )?base/i) ??
      optionalCapturedNumber(carry, /Swift Footwork\s*\(\+(\d+(?:\.\d+)?)%/i);
    if (pct !== undefined) factor = fxMul(factor, fxAdd(fxFromInt(1), fxFromJsonNumber(pct / 100)));
  }
  if (playerHasTech(world, owner, "tech_crucible_shadow_stride") && isStealthed(session, slot)) {
    const tech = runtime.registry.technologiesById.get("tech_crucible_shadow_stride");
    const pct =
      optionalCapturedNumber(tech?.effect ?? carry, /\+(\d+(?:\.\d+)?)%\s+movement speed while invisible/i) ??
      optionalCapturedNumber(carry, /Shadow Stride\s*\(\+(\d+(?:\.\d+)?)%/i);
    if (pct !== undefined) factor = fxMul(factor, fxAdd(fxFromInt(1), fxFromJsonNumber(pct / 100)));
  }
  return factor;
}

function isPoisoner(merc: MercenaryDef): boolean {
  return merc.poison_duration_s !== undefined || merc.line === "assassin_poisoner" || merc.line === "saboteur";
}

function isMarksman(merc: MercenaryDef): boolean {
  return merc.line === "assassin_marksman" || (merc.upgrade_line === "merc_assassin_ranged" && merc.detonator_damage === undefined);
}

function poisonRadiusFx(merc: MercenaryDef): Fixed {
  const text = merc.war_crucible_carryover ?? merc.stealth_mechanic;
  const radius = optionalCapturedNumber(text, /within\s+(\d+(?:\.\d+)?)t/i);
  return radius === undefined ? 0 : fxFromJsonNumber(radius);
}

function applyPoison(world: SimWorld, attacker: number, target: number, merc: MercenaryDef): void {
  const runtime = getAntiquity(world);
  const maxStacks = merc.poison_max_stacks ?? 1;
  const duration = merc.poison_duration_s ?? 0;
  if (duration <= 0) return;
  const stacks = runtime.poisonStacks[target] ?? 0;
  if (stacks < maxStacks) runtime.poisonStacks[target] = stacks + 1;
  const previousStatus=runtime.poisonRemainDmg[target]??0;
  runtime.poisonRemainDmg[target] = previousStatus + merc.attack;
  if(runtime.poisonRemainDmg[target]!>previousStatus)recordStatusContact(world,attacker,target);
  runtime.poisonTicksLeft[target] = antiquityTicks(fxFromJsonNumber(duration));
  runtime.poisonTickPeriod[target] = runtime.poisonTicksLeft[target] ?? 1;
  const grace = merc.stealth_grace_after_first_poison_s;
  if (grace !== undefined && (runtime.stealthGraceTicks[attacker] ?? 0) === 0 && stacks === 0) {
    runtime.stealthGraceTicks[attacker] = antiquityTicks(fxFromJsonNumber(grace));
  }
}

function spreadContagion(world: SimWorld, session: CombatPathingSession, attacker: number, primary: number, merc: MercenaryDef): void {
  const owner = world.entities.owner[attacker] ?? 0;
  if (!playerHasTech(world, owner, "tech_crucible_twin_strike") && (session.twinStrike[owner] ?? 0) === 0) return;
  const radius = poisonRadiusFx(merc);
  if (radius <= 0) return;
  const e = world.entities;
  let best = -1;
  let bestSq = BigInt(radius) * BigInt(radius) + 1n;
  for (let slot = 0; slot < e.count; slot++) {
    if (slot === primary || e.alive[slot] !== 1) continue;
    if ((e.owner[slot] ?? 0) === owner) continue;
    const stats = session.statsForSlot(slot);
    if (stats === undefined || !isBiologicalArmor(stats.armorClass)) continue;
    const dSq = fxDistSq(e.posX[primary] ?? 0, e.posY[primary] ?? 0, e.posX[slot] ?? 0, e.posY[slot] ?? 0);
    if (dSq <= BigInt(radius) * BigInt(radius) && (dSq < bestSq || (dSq === bestSq && slot < best))) {
      best = slot;
      bestSq = dSq;
    }
  }
  if (best >= 0) applyPoison(world, attacker, best, merc);
}

function piercingRound(world: SimWorld, session: CombatPathingSession, attacker: number, primary: number, merc: MercenaryDef): void {
  const owner = world.entities.owner[attacker] ?? 0;
  if (!playerHasTech(world, owner, "tech_crucible_twin_strike") && (session.twinStrike[owner] ?? 0) === 0) return;
  const radius = poisonRadiusFx(merc);
  if (radius <= 0) return;
  const e = world.entities;
  const ax = e.posX[attacker] ?? 0;
  const ay = e.posY[attacker] ?? 0;
  const px = e.posX[primary] ?? 0;
  const py = e.posY[primary] ?? 0;
  let best = -1;
  let bestSq = BigInt(radius) * BigInt(radius) + 1n;
  for (let slot = 0; slot < e.count; slot++) {
    if (slot === primary || e.alive[slot] !== 1) continue;
    if ((e.owner[slot] ?? 0) === owner) continue;
    const stats = session.statsForSlot(slot);
    if (stats === undefined || !isBiologicalArmor(stats.armorClass)) continue;
    const dSq = fxDistSq(px, py, e.posX[slot] ?? 0, e.posY[slot] ?? 0);
    const behind =
      fxDistSq(ax, ay, e.posX[slot] ?? 0, e.posY[slot] ?? 0) >= fxDistSq(ax, ay, px, py);
    if (!behind) continue;
    if (dSq <= BigInt(radius) * BigInt(radius) && (dSq < bestSq || (dSq === bestSq && slot < best))) {
      best = slot;
      bestSq = dSq;
    }
  }
  if (best >= 0) {
    e.hp[best] = 0;
    killUnit(session, best);
  }
}

function startDetonatorPlant(
  world: SimWorld,
  session: CombatPathingSession,
  attacker: number,
  target: number,
  targetIsBuilding: boolean,
  merc: MercenaryDef,
): boolean {
  const runtime = getAntiquity(world);
  if (merc.detonator_plant_time_s === undefined) return false;
  if ((runtime.detonatorCd[attacker] ?? 0) > 0) return false;
  runtime.plantTicks[attacker] = antiquityTicks(fxFromJsonNumber(merc.detonator_plant_time_s));
  runtime.plantTarget[attacker] = target;
  runtime.plantIsBuilding[attacker] = targetIsBuilding ? 1 : 0;
  rememberPlantReceipt(world,attacker,targetIsBuilding?~target:target);
  breakStealth(session, attacker);
  return true;
}

/**
 * Combat hook: poisoners, marksman piercing, saboteur plants.
 * Returns true when the default instant strike should be skipped.
 */
export function handleMercenaryStrike(
  world: SimWorld,
  attacker: number,
  target: number,
  targetIsBuilding: boolean,
): boolean {
  const session = tryGetCombatPathing(world);
  if (session === undefined) return false;
  const runtime = attachAntiquity(world, session.registry);
  const merc = runtime.registry.mercenariesById.get(entityId(session, attacker));
  if (merc === undefined) return false;

  if (merc.detonator_damage !== undefined) {
    const stats = targetIsBuilding ? session.buildingStats(target) : session.statsForSlot(target);
    const bio = stats !== undefined && isBiologicalArmor(stats.armorClass);
    if (!bio) {
      startDetonatorPlant(world, session, attacker, target, targetIsBuilding, merc);
      return true;
    }
  }

  if (!targetIsBuilding && isPoisoner(merc) && merc.poison_duration_s !== undefined) {
    applyPoison(world, attacker, target, merc);
    spreadContagion(world, session, attacker, target, merc);
    const graceLeft = runtime.stealthGraceTicks[attacker] ?? 0;
    if (graceLeft > 0) {
      setStealthed(session, attacker, true);
      world.entities.stateFlags[attacker] = (world.entities.stateFlags[attacker] ?? 0) | EntityFlag.Stealthed;
    } else {
      breakStealth(session, attacker);
    }
    world.entities.cooldown[attacker] = antiquityTicks(merc.attackCooldownFx);
    return true;
  }

  if (!targetIsBuilding && isMarksman(merc)) {
    piercingRound(world, session, attacker, target, merc);
  }
  return false;
}

function stepPoison(world: SimWorld, session: CombatPathingSession): void {
  const runtime = getAntiquity(world);
  const e = world.entities;
  for (let slot = 0; slot < e.count; slot++) {
    if ((runtime.poisonTicksLeft[slot] ?? 0) <= 0) continue;
    if (e.alive[slot] !== 1) {
      runtime.poisonTicksLeft[slot] = 0;
      runtime.poisonStacks[slot] = 0;
      runtime.poisonRemainDmg[slot] = 0;
      continue;
    }
    const left = runtime.poisonTicksLeft[slot] ?? 0;
    const remain = runtime.poisonRemainDmg[slot] ?? 0;
    const chunk = left <= 1 ? remain : Math.max(1, Math.floor(remain / left));
    e.hp[slot] = (e.hp[slot] ?? 0) - chunk;
    runtime.poisonRemainDmg[slot] = remain - chunk;
    runtime.poisonTicksLeft[slot] = left - 1;
    if ((e.hp[slot] ?? 0) <= 0) killUnit(session, slot);
  }
}

function stepGraceAndPlants(world: SimWorld, session: CombatPathingSession): void {
  const runtime = getAntiquity(world);
  const e = world.entities;
  for (let slot = 0; slot < e.count; slot++) {
    if ((runtime.stealthGraceTicks[slot] ?? 0) > 0) {
      runtime.stealthGraceTicks[slot] = (runtime.stealthGraceTicks[slot] ?? 0) - 1;
      if ((runtime.stealthGraceTicks[slot] ?? 0) === 0 && e.alive[slot] === 1) {
        breakStealth(session, slot);
      }
    }
    if ((runtime.detonatorCd[slot] ?? 0) > 0) runtime.detonatorCd[slot] = (runtime.detonatorCd[slot] ?? 0) - 1;
    if ((runtime.plantTicks[slot] ?? 0) > 0 && e.alive[slot] === 1) {
      runtime.plantTicks[slot] = (runtime.plantTicks[slot] ?? 0) - 1;
      if ((runtime.plantTicks[slot] ?? 0) === 0) {
        const merc = runtime.registry.mercenariesById.get(entityId(session, slot));
        const target = runtime.plantTarget[slot] ?? -1;
        const isBuilding = (runtime.plantIsBuilding[slot] ?? 0) === 1;
        runtime.plantTarget[slot] = -1;
        if (merc?.detonator_fuse_s !== undefined && merc.detonator_damage !== undefined && target >= 0) {
          runtime.fuseTicks[slot] = antiquityTicks(fxFromJsonNumber(merc.detonator_fuse_s));
          runtime.fuseTarget[slot] = target;
          runtime.fuseIsBuilding[slot] = isBuilding ? 1 : 0;
          advancePlantReceipt(world,slot,isBuilding?~target:target);
          let dmg = merc.detonator_damage;
          const owner = e.owner[slot] ?? 0;
          if (playerHasTech(world, owner, "tech_crucible_twin_strike") || (session.twinStrike[owner] ?? 0) === 1) {
            dmg = dmg + dmg;
          }
          runtime.fuseDamage[slot] = dmg;
          const cd = merc.detonator_cooldown_s ?? 0;
          runtime.detonatorCd[slot] = cd > 0 ? antiquityTicks(fxFromJsonNumber(cd)) : 0;
        }
      }
    }
    if ((runtime.fuseTicks[slot] ?? 0) > 0) {
      runtime.fuseTicks[slot] = (runtime.fuseTicks[slot] ?? 0) - 1;
      if ((runtime.fuseTicks[slot] ?? 0) === 0) {
        const target = runtime.fuseTarget[slot] ?? -1;
        const dmg = runtime.fuseDamage[slot] ?? 0;
        if (target >= 0 && dmg > 0) {
          if ((runtime.fuseIsBuilding[slot] ?? 0) === 1) {
            if (world.buildings.alive[target] === 1) {
              const before=world.buildings.hp[target]??0;
              world.buildings.hp[target] = before - dmg;
              if(world.buildings.hp[target]!<before)recordResolvedPlantReceipt(world,slot,~target);
              if ((world.buildings.hp[target] ?? 0) <= 0) killBuilding(session, target);
            }
          } else if (e.alive[target] === 1) {
            const before=e.hp[target]??0;
            e.hp[target] = before - dmg;
            if(e.hp[target]!<before)recordResolvedPlantReceipt(world,slot,target);
            if ((e.hp[target] ?? 0) <= 0) killUnit(session, target);
          }
        }
        clearPlantReceipt(world,slot);
        runtime.fuseTarget[slot] = -1;
        runtime.fuseDamage[slot] = 0;
      }
    }
  }
}

function stepRaiderPillage(world: SimWorld, session: CombatPathingSession): void {
  const runtime = getAntiquity(world);
  const goldIndex = runtime.registry.resources.types.findIndex((entry) => entry.id === "gold");
  if (goldIndex < 0) return;
  const e = world.entities;
  for (let slot = 0; slot < e.count; slot++) {
    if (e.alive[slot] !== 1) continue;
    const merc = runtime.registry.mercenariesById.get(entityId(session, slot));
    if (merc === undefined) continue;
    const gold = optionalCapturedNumber(merc.stealth_mechanic, /\+(\d+)\s+Gold/i);
    if (gold === undefined) continue;
    const target = e.orderTarget[slot] ?? -1;
    if (target < 0) continue;
    if ((runtime.lastAlive[target] ?? 0) === 1 && e.alive[target] !== 1) {
      const victim = session.statsForSlot(target);
      if (victim?.id === "civilian") {
        const owner = e.owner[slot] ?? 0;
        setPlayerStock(world, owner, goldIndex, getPlayerStock(world, owner, goldIndex) + gold);
      }
    }
  }
}

/** Train mercenaries, sync War Crucible flags, tick poison / detonators / grace. */
export function stepMercenaries(world: SimWorld): void {
  const session = getCombatPathing(world);
  const runtime = attachAntiquity(world, session.registry);
  processMercenaryTrainCommands(world);
  syncWarCrucibleFlags(world);
  if (runtime.lastMercTick === world.tick) return;
  runtime.lastMercTick = world.tick;
  stepPoison(world, session);
  stepGraceAndPlants(world, session);
  stepRaiderPillage(world, session);
}

export function veiledBladeStructureDamageCapPct(world: SimWorld): number {
  const merc = getAntiquity(world).registry.mercenariesById.get("merc_veiled_blade");
  if (merc === undefined) throw new Error("missing merc_veiled_blade");
  const fromWeakness = optionalCapturedNumber(merc.weaknesses, /(\d+(?:\.\d+)?)x Structures/i);
  if (fromWeakness !== undefined) return Math.round(fromWeakness * 100);
  const matrix = getAntiquity(world).registry.damageMultiplierFx(merc.damage_class, "light_machine");
  return fxRoundToInt(fxMul(matrix, fxFromInt(100)));
}
