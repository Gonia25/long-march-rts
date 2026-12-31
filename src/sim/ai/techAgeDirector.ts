/**
 * TechAgeDirector: Copper+Food economy techs and Age-Up when requirements
 * from `/data/ages.json` are met.
 */

import { reserveForAge, needsAccessibleAirGroup } from "./lateStrategy";
import { endAgeReached } from "../serialization/matchRules";
import { QUEUE_SLOT_CAP } from "../world/matchState";
import { ageBuildingPrerequisiteAge } from "../data/agePrerequisite";
import { canAfford } from "./content";
import { cmdTick, pushCommand } from "./commands";
import type { DirectorContext } from "./types";

function completedAgeBuildings(ctx: DirectorContext, age: number): number {
  let count = 0;
  for (const slot of ctx.perception.ownBuildings) {
    if ((ctx.runtime.completedBuildings[slot] ?? 0) !== 1) continue;
    const def = ctx.runtime.registry.buildings[ctx.world.buildings.typeIndex[slot] ?? 0];
    if (def !== undefined && def.age === age) count += 1;
  }
  return count;
}

function findResearchBuilding(ctx: DirectorContext, buildingId: string): number | undefined {
  for (const slot of ctx.perception.ownBuildings) {
    if ((ctx.runtime.completedBuildings[slot] ?? 0) !== 1) continue;
    const def = ctx.runtime.registry.buildings[ctx.world.buildings.typeIndex[slot] ?? 0];
    if (def?.id !== buildingId) continue;
    if ((ctx.world.buildings.queueCount[slot] ?? 0) > 0) continue;
    return slot;
  }
  return undefined;
}

function queueEcoTechs(ctx: DirectorContext): void {
  if(needsAccessibleAirGroup(ctx))return;
  const registry = ctx.runtime.registry;
  const researched = ctx.runtime.researchedTechs[ctx.playerId] ?? new Set<string>();
  const ecoTechs = registry.technologies.filter((tech) => {
    if (tech.age > ctx.perception.age) return false;
    if (researched.has(tech.id)) return false;
    const copperFood = tech.cost.copper > 0 && tech.cost.food > 0;
    return tech.category === "economy" && copperFood;
  });
  ecoTechs.sort((a, b) => a.age - b.age || a.id.localeCompare(b.id));
  for (const tech of ecoTechs) {
    if(!reserveForAge(ctx,tech.cost))continue;
    const slot = findResearchBuilding(ctx, tech.building_id);
    if (slot === undefined) continue;
    const nextAge = registry.agesById.get(ctx.perception.age + 1);
    if (nextAge !== undefined && ctx.perception.age < 2) {
      const reserved = {
        food: tech.cost.food + nextAge.cost.food,
        water: tech.cost.water + nextAge.cost.water,
        wood: tech.cost.wood + nextAge.cost.wood,
        stone: tech.cost.stone + nextAge.cost.stone,
        gold: tech.cost.gold + nextAge.cost.gold,
        copper: tech.cost.copper + nextAge.cost.copper,
      };
      if (!canAfford(ctx.world, registry, ctx.playerId, reserved)) continue;
    } else if (!canAfford(ctx.world, registry, ctx.playerId, tech.cost)) {
      continue;
    }
    pushCommand(ctx, {
      type: "research",
      tick: cmdTick(ctx),
      playerId: ctx.playerId,
      buildingSlot: slot,
      techId: tech.id,
    });
    return;
  }
}

function tryAgeUp(ctx: DirectorContext): void {
  const registry = ctx.runtime.registry;
  if (endAgeReached(ctx.world, ctx.playerId) || (ctx.runtime.ageUpInProgress[ctx.playerId] ?? 0) !== 0) return;
  const next = registry.agesById.get(ctx.perception.age + 1);
  if (next === undefined) return;
  if (completedAgeBuildings(ctx, ageBuildingPrerequisiteAge(registry, ctx.perception.age)) < next.req_buildings) return;
  if (!canAfford(ctx.world, registry, ctx.playerId, next.cost)) return;
  let home: number | undefined;
  for (const slot of ctx.perception.ownBuildings) {
    if ((ctx.runtime.completedBuildings[slot] ?? 0) !== 1) continue;
    const def = ctx.runtime.registry.buildings[ctx.world.buildings.typeIndex[slot] ?? 0];
    if (def?.id === "home_base") {
      home = slot;
      break;
    }
  }
  if (home === undefined) return;
  // The real engine inserts age advancement before existing civilian jobs.
  // Waiting for an empty queue can starve advancement indefinitely.
  if ((ctx.world.buildings.queueCount[home] ?? 0) >= QUEUE_SLOT_CAP) return;
  pushCommand(ctx, {
    type: "ageUp",
    tick: cmdTick(ctx),
    playerId: ctx.playerId,
    buildingSlot: home,
  });
}

export function runTechAgeDirector(ctx: DirectorContext): void {
  tryAgeUp(ctx);
  // Research commands are applied before advancement by stepMatch; do not
  // let a same-tick upgrade consume the resources the age-up needs.
  if (!ctx.commands.some(command => command.type === "ageUp")) queueEcoTechs(ctx);
}
