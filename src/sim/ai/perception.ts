/**
 * Build the AI's fog-filtered view of the match.
 * Unseen, shrouded, and undetected cloaked enemies are omitted.
 */

import { tryGetCombatPathing } from "../pathing/session";
import { arePlayersHostile } from "../serialization/matchRules";
import { EntityFlag, type SimWorld } from "../worldState";
import {
  buildingByTypeIndex,
  isCivilianUnit,
  mercenaryByTypeIndex,
  unitByTypeIndex,
} from "./content";
import {
  collectDetectorAuras,
  isEnemyBuildingVisibleToAI,
  isEnemyUnitVisibleToAI,
} from "./fog";
import { getAIRuntime } from "./runtime";
import type { AIPerception, ScoutedEnemy } from "./types";

export function perceiveWorld(world: SimWorld, playerId: number): AIPerception {
  return perceiveSeat(world, playerId);
}

// Only the command phase can share unit records. Public callers always
// receive fresh objects, including after same-tick edits and reloads.
export function perceiveSeat(world: SimWorld, playerId: number, contacts?: ScoutedEnemy[]): AIPerception {
  const runtime = getAIRuntime(world);
  const registry = runtime.registry;
  const auras = tryGetCombatPathing(world) ? [] : collectDetectorAuras(world, playerId);

  const civilians: number[] = [];
  const military: number[] = [];
  const idleCivilians: number[] = [];
  const idleMilitary: number[] = [];
  const scoutedEnemies: ScoutedEnemy[] = [];

  // Resolve each encountered owner once per snapshot. Stances can change
  // between snapshots, even during the same simulation tick.
  const hostile: boolean[] = [];
  const entities = world.entities;
  for (let slot = 0; slot < entities.count; slot++) {
    if (entities.alive[slot] !== 1) continue;
    const owner = entities.owner[slot] ?? 0;
    const typeIndex = entities.typeIndex[slot] ?? 0;
    if (owner === playerId) {
      const unit = unitByTypeIndex(registry, typeIndex);
      const idle = ((entities.stateFlags[slot] ?? 0) & EntityFlag.Idle) !== 0;
      if (isCivilianUnit(unit)) {
        civilians.push(slot);
        if (idle) idleCivilians.push(slot);
      } else {
        military.push(slot);
        if (idle) idleMilitary.push(slot);
      }
      continue;
    }
    if (!(hostile[owner] ??= arePlayersHostile(world, playerId, owner))) continue;
    if (!isEnemyUnitVisibleToAI(world, playerId, slot, auras)) continue;
    // A visible unit's description is player-independent. Never share the
    // decision to include it, or a player's ordered list of contacts.
    const known = contacts?.[slot];
    if (known) {
      scoutedEnemies.push(known);
      continue;
    }
    const unit = unitByTypeIndex(registry, typeIndex);
    const merc = unit === undefined ? mercenaryByTypeIndex(registry, typeIndex) : undefined;
    const typeId = unit?.id ?? merc?.id;
    const armorClass = unit?.armor_class ?? merc?.armor_class;
    const damageClass = unit?.damage_class ?? merc?.damage_class;
    if (typeId === undefined || armorClass === undefined || damageClass === undefined) continue;
    const contact: ScoutedEnemy = {
      slot,
      kind: "unit",
      typeId,
      armorClass,
      damageClass,
      x: entities.posX[slot] ?? 0,
      y: entities.posY[slot] ?? 0,
      hp: entities.hp[slot] ?? 0,
      cloaked: ((entities.stateFlags[slot] ?? 0) & EntityFlag.Stealthed) !== 0,
    };
    if (contacts) contacts[slot] = contact;
    scoutedEnemies.push(contact);
  }

  const ownBuildings: number[] = [];
  const visibleEnemyBuildings: ScoutedEnemy[] = [];
  const buildings = world.buildings;
  for (let slot = 0; slot < buildings.count; slot++) {
    if (buildings.alive[slot] !== 1) continue;
    const owner = buildings.owner[slot] ?? 0;
    if (owner === playerId) {
      ownBuildings.push(slot);
      continue;
    }
    if (!(hostile[owner] ??= arePlayersHostile(world, playerId, owner))) continue;
    if (!isEnemyBuildingVisibleToAI(world, playerId, slot)) continue;
    const def = buildingByTypeIndex(registry, buildings.typeIndex[slot] ?? 0);
    if (def === undefined) continue;
    visibleEnemyBuildings.push({
      slot,
      kind: "building",
      typeId: def.id,
      armorClass: def.armor_class,
      damageClass: "siege",
      x: (buildings.tileX[slot] ?? 0) << 16,
      y: (buildings.tileY[slot] ?? 0) << 16,
      hp: buildings.hp[slot] ?? 0,
      cloaked: false,
    });
  }

  return {
    playerId,
    age: world.players.age[playerId] ?? 1,
    civilians,
    military,
    idleCivilians,
    idleMilitary,
    ownBuildings,
    scoutedEnemies,
    visibleEnemyBuildings,
  };
}
