import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromInt, fxFromJsonNumber } from "../../src/sim/math/fixed";
import { createSimWorld, enqueueCommand, EntityFlag } from "../../src/sim/worldState";
import { stepPathing } from "../../src/sim/pathing/index";
import {
  attachCombatPathing,
  spawnCatalogBuilding,
  spawnCatalogUnit,
  type CombatPathingSession,
} from "../../src/sim/pathing/session";
import { stepAttackMove } from "../../src/sim/systems/attackMove";
import { computeDamage, stepCombat } from "../../src/sim/systems/combat";
import { stepStealthAndFog } from "../../src/sim/systems/stealth";
import {
  applyMoraleToDamage,
  attachAntiquity,
  grantTech,
  moraleForUnit,
  parseMoraleRules,
  stepMorale,
} from "../../src/sim/systems/morale";
import {
  applyCivilization,
  applyCustomCiv,
  castCalamity,
  stepHeroes,
  strategistHeroesInData,
  warriorHeroesForAge,
} from "../../src/sim/systems/heroes";
import {
  canTrainMercenary,
  stepMercenaries,
  trainMercenaryNow,
} from "../../src/sim/systems/mercenaries";
import { isDetected, isStealthed } from "../../src/sim/pathing/session";
import { fxFloorToInt } from "../../src/sim/math/fixed";

const ROOT = process.cwd();
const DATA_DIR = path.resolve(ROOT, "data");

function loadBundleFromDisk(): DataBundleInput {
  const bundle = {} as Record<string, unknown>;
  for (const fileName of DATA_FILE_NAMES) {
    const key = fileName.slice(0, -".json".length);
    bundle[key] = JSON.parse(readFileSync(path.join(DATA_DIR, fileName), "utf8")) as unknown;
  }
  return bundle as unknown as DataBundleInput;
}

function loadDocs(): { gameDesignDocument: string; buildPlan: string } {
  return {
    gameDesignDocument: readFileSync(path.join(ROOT, "docs/GAME_DESIGN_DOCUMENT.md"), "utf8"),
    buildPlan: readFileSync(path.join(ROOT, "docs/BUILD_PLAN.md"), "utf8"),
  };
}

function makeWorld(seed = 1): {
  registry: DataRegistry;
  world: ReturnType<typeof createSimWorld>;
  session: CombatPathingSession;
} {
  const registry = DataRegistry.fromBundle(loadBundleFromDisk());
  const world = createSimWorld({ seed, playerCount: 2, registry });
  const tiny = registry.maps.sizes.find((s) => s.id === "tiny");
  if (tiny === undefined) throw new Error("maps.json missing tiny size");
  const session = attachCombatPathing(world, registry, {
    width: tiny.width_tiles,
    height: tiny.height_tiles,
    docs: loadDocs(),
  });
  attachAntiquity(world, registry);
  world.players.age[0] = 6;
  world.players.age[1] = 6;
  world.players.popCap[0] = registry.modes.population_per_player_default;
  world.players.popCap[1] = registry.modes.population_per_player_default;
  return { registry, world, session };
}

function step(world: ReturnType<typeof createSimWorld>): void {
  stepMorale(world);
  stepAttackMove(world);
  stepPathing(world);
  stepCombat(world);
  stepStealthAndFog(world);
  stepHeroes(world);
  stepMercenaries(world);
  world.tick += 1;
}

function runUntil(world: ReturnType<typeof createSimWorld>, pred: () => boolean, maxTicks: number): number {
  for (let i = 0; i < maxTicks; i++) {
    if (pred()) return i;
    step(world);
  }
  return maxTicks;
}

describe("Age 4-6 content is enabled from /data", () => {
  it("loads every Age 4-6 building, unit, technology, mercenary, and 15 civilizations", () => {
    const { registry } = makeWorld();
    const buildings = registry.buildings.filter((b) => b.age >= 4 && b.age <= 6);
    const units = registry.units.filter((u) => u.age >= 4 && u.age <= 6);
    const techs = registry.technologies.filter((t) => t.age >= 4 && t.age <= 6);
    expect(buildings.map((b) => b.id)).toEqual(
      expect.arrayContaining([
        "research_hall",
        "war_crucible",
        "mercenary_guild",
        "field_clinic",
        "citadel_fort",
        "wonder_grand_aqueduct",
      ]),
    );
    expect(units.map((u) => u.id)).toEqual(
      expect.arrayContaining([
        "composite_bow",
        "alloy_phalanx",
        "horse_archer",
        "torsion_catapult",
        "scout_hound",
        "temple_oracle",
        "legionary",
        "cataphract",
        "battering_ram",
        "hero_a4",
        "hero_a5",
        "hero_a6",
        "elder_prophet",
      ]),
    );
    expect(techs.map((t) => t.id)).toEqual(
      expect.arrayContaining([
        "tech_crucible_keen_watch",
        "tech_crucible_tempered_plate",
        "tech_crucible_shadow_stride",
        "tech_crucible_swift_footwork",
        "tech_academy_calamity_ward",
        "tech_faith_iron_will",
      ]),
    );
    expect(registry.mercenariesById.get("merc_veiled_blade")?.hard_cap).toBe(0);
    expect(registry.mercenariesById.get("merc_veiled_blade")?.pop).toBe(2);
    expect(registry.civilizations).toHaveLength(15);
    expect(registry.civBonusPool.total_civ_points).toBe(100);
    for (const civ of registry.civilizations) {
      expect(civ.points_spent).toBe(100);
    }
  });
});

describe("required Veiled Blade acceptance", () => {
  it("one-shots Composite Bowman from rear, escapes, stays visible while damaged, re-stealths after 5.0s OOC, and deals <=15% to Catapult/Watchtower", () => {
    const { world, session, registry } = makeWorld(21);
    const blade = spawnCatalogUnit(session, {
      owner: 0,
      contentId: "merc_veiled_blade",
      x: fxFromJsonNumber(29.2),
      y: fxFromInt(30),
    });
    const bow = spawnCatalogUnit(session, {
      owner: 1,
      contentId: "composite_bow",
      x: fxFromInt(30),
      y: fxFromInt(30),
      facing: 0,
    });
    world.entities.facing[bow] = 0;
    expect(isStealthed(session, blade)).toBe(true);
    enqueueCommand(world, {
      type: "attack",
      tick: 0,
      playerId: 0,
      entityIds: [blade],
      targetId: bow,
      targetKind: "unit",
    });
    runUntil(world, () => world.entities.alive[bow] !== 1, 40);
    expect(world.entities.alive[bow]).toBe(0);
    expect(isStealthed(session, blade)).toBe(false);
    const merc = registry.mercenariesById.get("merc_veiled_blade");
    if (merc === undefined) throw new Error("missing veiled blade");
    expect(merc.passive_escape_boost_pct).toBe(35);
    expect(merc.passive_escape_boost_s).toBe(2.5);
    expect(session.escapeTicks[blade] ?? 0).toBeGreaterThan(0);

    const club = spawnCatalogUnit(session, {
      owner: 1,
      contentId: "clubman",
      x: fxFromJsonNumber(29.3),
      y: fxFromInt(30),
    });
    enqueueCommand(world, {
      type: "attack",
      tick: world.tick,
      playerId: 1,
      entityIds: [club],
      targetId: blade,
      targetKind: "unit",
    });
    const hpBefore = world.entities.hp[blade] ?? 0;
    runUntil(world, () => (world.entities.hp[blade] ?? 0) < hpBefore || world.entities.alive[blade] !== 1, 40);
    expect(isStealthed(session, blade)).toBe(false);

    world.entities.alive[club] = 0;
    enqueueCommand(world, {
      type: "move",
      tick: world.tick,
      playerId: 0,
      entityIds: [blade],
      x: fxFromInt(10),
      y: fxFromInt(10),
    });
    const oocNeed = Math.round((merc.restealth_ooc_seconds ?? 0) * session.rules.ticksPerSecond);
    for (let i = 0; i < oocNeed + 2; i++) step(world);
    expect(isStealthed(session, blade)).toBe(true);
    expect((world.entities.stateFlags[blade] ?? 0) & EntityFlag.Stealthed).not.toBe(0);

    const blade2 = spawnCatalogUnit(session, {
      owner: 0,
      contentId: "merc_veiled_blade",
      x: fxFromInt(40),
      y: fxFromInt(40),
    });
    const catapult = spawnCatalogUnit(session, {
      owner: 1,
      contentId: "torsion_catapult",
      x: fxFromJsonNumber(40.5),
      y: fxFromInt(40),
    });
    const tower = spawnCatalogBuilding(session, {
      owner: 1,
      contentId: "watchtower",
      tileX: 44,
      tileY: 40,
    });
    world.entities.facing[catapult] = 0;
    world.entities.posX[blade2] = fxFromJsonNumber(41.2);
    const catDmg = computeDamage(session, blade2, catapult, false);
    const towerDmg = computeDamage(session, blade2, tower, true);
    const bladeAtk = merc.attack;
    expect(catDmg).toBeLessThanOrEqual(Math.ceil(bladeAtk * 0.15));
    expect(towerDmg / bladeAtk).toBeLessThanOrEqual(0.15);
  });
});

describe("required detector and morale acceptance", () => {
  it("Watchtower (9t) and Scout Patrol (10t) reveal Veiled Blade; 5 Dwellings cap Morale at 5 (-40% dmg)", () => {
    const { world, session, registry } = makeWorld(22);
    const blade = spawnCatalogUnit(session, {
      owner: 0,
      contentId: "merc_veiled_blade",
      x: fxFromInt(30),
      y: fxFromInt(30),
    });
    spawnCatalogBuilding(session, {
      owner: 1,
      contentId: "watchtower",
      tileX: 30,
      tileY: 22,
    });
    stepStealthAndFog(world);
    const bx = fxFloorToInt(world.entities.posX[blade] ?? 0);
    const by = fxFloorToInt(world.entities.posY[blade] ?? 0);
    expect(isDetected(session, 1, bx, by)).toBe(true);
    step(world);
    expect(isStealthed(session, blade)).toBe(false);

    const { world: world2, session: session2 } = makeWorld(23);
    const blade2 = spawnCatalogUnit(session2, {
      owner: 0,
      contentId: "merc_veiled_blade",
      x: fxFromInt(40),
      y: fxFromInt(40),
    });
    spawnCatalogUnit(session2, {
      owner: 1,
      contentId: "scout_hound",
      x: fxFromInt(40),
      y: fxFromInt(31),
    });
    stepStealthAndFog(world2);
    expect(
      isDetected(session2, 1, fxFloorToInt(world2.entities.posX[blade2] ?? 0), fxFloorToInt(world2.entities.posY[blade2] ?? 0)),
    ).toBe(true);
    step(world2);
    expect(isStealthed(session2, blade2)).toBe(false);

    const scout = registry.unitsById.get("scout_hound");
    const tower = registry.buildingsById.get("watchtower");
    expect(scout?.special_abilities.join(" ")).toMatch(/10t stealth detector/);
    expect(tower?.function).toMatch(/9-tile Stealth Detection/);

    const { world: world3, session: session3 } = makeWorld(24);
    spawnCatalogBuilding(session3, { owner: 0, contentId: "home_base", tileX: 10, tileY: 10 });
    for (let i = 0; i < 6; i++) {
      spawnCatalogBuilding(session3, {
        owner: 0,
        contentId: "dwelling",
        tileX: 16 + (i % 3) * 2,
        tileY: 10 + Math.floor(i / 3) * 2,
      });
    }
    const defender = spawnCatalogUnit(session3, {
      owner: 0,
      contentId: "clubman",
      x: fxFromInt(12),
      y: fxFromInt(12),
    });
    const attacker = spawnCatalogUnit(session3, {
      owner: 1,
      contentId: "clubman",
      x: fxFromJsonNumber(12.6),
      y: fxFromInt(12),
    });
    stepMorale(world3);
    const rules = parseMoraleRules(registry);
    expect(moraleForUnit(world3, defender)).toBe(rules.moraleMax);
    const reduced = computeDamage(session3, attacker, defender, false);
    const open = spawnCatalogUnit(session3, {
      owner: 0,
      contentId: "clubman",
      x: fxFromInt(50),
      y: fxFromInt(50),
    });
    const attacker2 = spawnCatalogUnit(session3, {
      owner: 1,
      contentId: "clubman",
      x: fxFromJsonNumber(50.6),
      y: fxFromInt(50),
    });
    stepMorale(world3);
    expect(moraleForUnit(world3, open)).toBe(0);
    const raw = computeDamage(session3, attacker2, open, false);
    expect(rules.moraleMax).toBe(5);
    expect(reduced).toBe(applyMoraleToDamage(world3, defender, raw));
    expect(reduced).toBeLessThan(raw);
    const keep = 1 - rules.moraleMax * 0.08;
    expect(reduced).toBe(Math.round(raw * keep));
  });
});

describe("Mercenary Guild, War Crucible, civs, priests, heroes", () => {
  it("trains uncapped 2-pop Veiled Blades from the guild and applies crucible flags", () => {
    const { world, session, registry } = makeWorld(25);
    const guild = spawnCatalogBuilding(session, {
      owner: 0,
      contentId: "mercenary_guild",
      tileX: 8,
      tileY: 8,
    });
    world.players.age[0] = 4;
    const gold = registry.resources.types.findIndex((r) => r.id === "gold");
    const water = registry.resources.types.findIndex((r) => r.id === "water");
    world.players.stock[gold] = 100000;
    world.players.stock[water] = 100000;
    const merc = registry.mercenariesById.get("merc_veiled_blade");
    if (merc === undefined) throw new Error("missing merc");
    expect(canTrainMercenary(world, 0, guild, "merc_veiled_blade").ok).toBe(true);
    const trained: number[] = [];
    for (let i = 0; i < 8; i++) {
      const result = trainMercenaryNow(world, 0, guild, "merc_veiled_blade");
      expect(result.ok).toBe(true);
      if (result.slot !== undefined) trained.push(result.slot);
    }
    expect(trained).toHaveLength(8);
    expect(world.players.pop[0]).toBe(8 * merc.pop);
    grantTech(world, 0, "tech_crucible_twin_strike");
    grantTech(world, 0, "tech_crucible_keen_watch");
    stepMercenaries(world);
    expect(session.twinStrike[0]).toBe(1);
    expect(world.match.keenWatch[0]).toBe(1);
  });

  it("validates 15 civs and the 100-pt Custom Civ Builder escalating costs", () => {
    const { world, registry } = makeWorld(26);
    for (const civ of registry.civilizations) {
      expect(civ.points_spent).toBe(registry.civBonusPool.total_civ_points);
      applyCivilization(world, 0, civ.id);
    }
    const over = applyCustomCiv(world, 0, [
      "eco_food_20",
      "eco_water_20",
      "eco_wood_20",
      "eco_stone_20",
      "eco_gold_20",
      "eco_copper_20",
    ]);
    expect(over.ok).toBe(false);
    const legal = applyCustomCiv(world, 0, ["mil_merc_cost_20", "eco_gold_20", "mil_ranged_rng_15"]);
    expect(legal.ok).toBe(true);
  });

  it("priests heal, conversion respects Iron Will, and Academy ward blocks calamities", () => {
    const { world, session, registry } = makeWorld(27);
    const priest = spawnCatalogUnit(session, {
      owner: 0,
      contentId: "temple_oracle",
      x: fxFromInt(20),
      y: fxFromInt(20),
    });
    const wounded = spawnCatalogUnit(session, {
      owner: 0,
      contentId: "clubman",
      x: fxFromJsonNumber(20.5),
      y: fxFromInt(20),
    });
    world.entities.hp[wounded] = 20;
    stepHeroes(world);
    for (let i = 0; i < 40; i++) stepHeroes(world);
    expect(world.entities.hp[wounded] ?? 0).toBeGreaterThan(20);

    const victim = spawnCatalogUnit(session, {
      owner: 1,
      contentId: "clubman",
      x: fxFromJsonNumber(21),
      y: fxFromInt(20),
    });
    world.entities.orderTarget[priest] = victim;
    grantTech(world, 1, "tech_faith_iron_will");
    const oracle = registry.unitsById.get("temple_oracle");
    const channel = oracle?.special_abilities.join(" ") ?? "";
    expect(channel).toMatch(/6s channel/);
    for (let i = 0; i < 80; i++) stepHeroes(world);
    expect(world.entities.owner[victim]).toBe(1);

    const seer = spawnCatalogUnit(session, {
      owner: 0,
      contentId: "storm_caller",
      x: fxFromInt(50),
      y: fxFromInt(50),
    });
    spawnCatalogBuilding(session, { owner: 1, contentId: "research_hall", tileX: 52, tileY: 50 });
    grantTech(world, 1, "tech_academy_calamity_ward");
    const blocked = castCalamity(world, seer, fxFromInt(53), fxFromInt(51));
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toBe("calamity ward");
  });

  it("exposes Age 1-6 Warrior Heroes and no Strategist Heroes", () => {
    const { world } = makeWorld(28);
    const heroes = warriorHeroesForAge(world, 6);
    expect(heroes.map((h) => h.id)).toEqual(["hero_a1", "hero_a2", "hero_a3", "hero_a4", "hero_a5", "hero_a6"]);
    expect(strategistHeroesInData(world)).toHaveLength(0);
  });

  it("Hitman poisoner keeps stealth grace while marksman reveals on shot", () => {
    const { world, session, registry } = makeWorld(29);
    world.players.age[0] = 7;
    world.players.age[1] = 7;
    const poisoner = spawnCatalogUnit(session, {
      owner: 0,
      contentId: "merc_apothecary_hitman",
      x: fxFromInt(18),
      y: fxFromInt(18),
    });
    const prey = spawnCatalogUnit(session, {
      owner: 1,
      contentId: "clubman",
      x: fxFromJsonNumber(18.6),
      y: fxFromInt(18),
    });
    enqueueCommand(world, {
      type: "attack",
      tick: 0,
      playerId: 0,
      entityIds: [poisoner],
      targetId: prey,
      targetKind: "unit",
    });
    runUntil(world, () => (world.entities.hp[prey] ?? 0) < (registry.unitsById.get("clubman")?.hp ?? 0), 30);
    expect(isStealthed(session, poisoner)).toBe(true);
    const grace = registry.mercenariesById.get("merc_apothecary_hitman")?.stealth_grace_after_first_poison_s ?? 0;
    expect(grace).toBe(2.5);

    const marksman = spawnCatalogUnit(session, {
      owner: 0,
      contentId: "merc_silenced_hitman",
      x: fxFromInt(24),
      y: fxFromInt(24),
    });
    const prey2 = spawnCatalogUnit(session, {
      owner: 1,
      contentId: "clubman",
      x: fxFromInt(30),
      y: fxFromInt(24),
    });
    enqueueCommand(world, {
      type: "attack",
      tick: world.tick,
      playerId: 0,
      entityIds: [marksman],
      targetId: prey2,
      targetKind: "unit",
    });
    runUntil(world, () => !isStealthed(session, marksman) || world.entities.alive[prey2] !== 1, 40);
    expect(isStealthed(session, marksman)).toBe(false);
  });
});
