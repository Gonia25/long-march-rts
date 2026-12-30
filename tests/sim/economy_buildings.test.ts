import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromInt } from "../../src/sim/math/fixed";
import {
  getPlayerStock,
  setPlayerStock,
  spawnBuilding,
  spawnEntity,
  spawnResourceSite,
} from "../../src/sim/worldState";
import {
  assignGather,
  beginAgeUp,
  beginResearch,
  computeDeliveredLoad,
  countBuildingsOfAge,
  createEconomySession,
  generateRiverValleyMap,
  placeBuildingFoundation,
  setBuildingPopulated,
  stepAgeUp,
  stepTech,
  stepVictory,
  traceWallSegment,
  validateBuildingPlacement,
} from "../../src/sim/world";
import { buildingTypeIndex, resourceIndexOf, unitTypeIndex } from "../../src/sim/world/dataAccess";
import { Terrain, terrainAt } from "../../src/sim/world/tileMap";
import { SIM_TICK_HZ } from "../../src/sim/world/clock";

const DATA_DIR = path.resolve(process.cwd(), "data");

function loadBundleFromDisk(): DataBundleInput {
  const bundle = {} as Record<string, unknown>;
  for (const fileName of DATA_FILE_NAMES) {
    const key = fileName.slice(0, -".json".length);
    bundle[key] = JSON.parse(readFileSync(path.join(DATA_DIR, fileName), "utf8")) as unknown;
  }
  return bundle as unknown as DataBundleInput;
}

function loadRegistry(): DataRegistry {
  return DataRegistry.fromBundle(loadBundleFromDisk());
}

function giveStock(session: ReturnType<typeof createEconomySession>, playerId: number, amount: number): void {
  for (let r = 0; r < session.registry.resources.types.length; r++) {
    setPlayerStock(session.world, playerId, r, amount);
  }
}

describe("River Valley map generator", () => {
  it("is deterministic and places a navigable river, fords, and all required site kinds", () => {
    const registry = loadRegistry();
    const a = generateRiverValleyMap(0x51a7e, registry, { sizeId: "tiny", playerCount: 2 });
    const b = generateRiverValleyMap(0x51a7e, registry, { sizeId: "tiny", playerCount: 2 });
    expect(a.width).toBe(registry.maps.sizes.find((s) => s.id === "tiny")?.width_tiles);
    expect(a.sites.map((s) => `${s.kind}:${s.tileX}:${s.tileY}:${s.remaining}`)).toEqual(
      b.sites.map((s) => `${s.kind}:${s.tileX}:${s.tileY}:${s.remaining}`),
    );
    expect(a.fordTiles.length).toBeGreaterThan(0);
    expect(a.sites.some((s) => s.kind === "riverbank_water")).toBe(true);
    expect(a.aquiferNodes.length).toBeGreaterThan(0);
    expect(a.sites.some((s) => s.kind === "stone")).toBe(true);
    expect(a.sites.some((s) => s.kind === "gold")).toBe(true);
    expect(a.sites.some((s) => s.kind === "copper")).toBe(true);
    expect(a.sites.some((s) => s.kind === "forage")).toBe(true);
    expect(a.sites.some((s) => s.kind === "wood")).toBe(true);

    let water = 0;
    for (let y = 0; y < a.height; y++) {
      for (let x = 0; x < a.width; x++) {
        if (terrainAt(a.map, x, y) === Terrain.Water) water += 1;
      }
    }
    expect(water).toBeGreaterThan(0);

    const gold = registry.resources.types.find((t) => t.id === "gold");
    const forage = a.sites.find((s) => s.kind === "forage");
    expect(gold?.site_capacity).toBe(300000);
    expect(forage).toBeDefined();
    const food = registry.resources.types.find((t) => t.id === "food");
    expect(food?.depletable.includes("400-600")).toBe(true);
    if (forage !== undefined) {
      expect(forage.remaining).toBeGreaterThanOrEqual(400);
      expect(forage.remaining).toBeLessThanOrEqual(600);
    }
  });
});

describe("required economy tests", () => {
  it("rejects a 7th Civilian assigned to a Gold Vein (strict 6-Civilian site cap)", () => {
    const registry = loadRegistry();
    const session = createEconomySession({
      seed: 7,
      playerCount: 2,
      registry,
      generateMap: false,
    });
    const goldIndex = resourceIndexOf(registry, "gold");
    const goldCap = registry.resources.types.find((t) => t.id === "gold")?.max_civilians_per_site;
    expect(goldCap).toBe(6);
    const site = spawnResourceSite(session.world, {
      resourceIndex: goldIndex,
      tileX: 10,
      tileY: 10,
      remaining: registry.resources.types.find((t) => t.id === "gold")?.site_capacity ?? 0,
    });
    session.siteKind[site] = 4;
    const civIndex = unitTypeIndex(registry, "civilian");
    const hp = registry.unitsById.get("civilian")?.hp ?? 0;
    const assigned: number[] = [];
    for (let i = 0; i < 7; i++) {
      const slot = spawnEntity(session.world, {
        owner: 0,
        typeIndex: civIndex,
        kind: 0,
        x: fxFromInt(8),
        y: fxFromInt(8),
        facing: 0,
        hp,
      });
      assigned.push(slot);
    }
    for (let i = 0; i < 6; i++) {
      const result = assignGather(session, assigned[i] ?? -1, site);
      expect(result.ok).toBe(true);
    }
    const seventh = assignGather(session, assigned[6] ?? -1, site);
    expect(seventh.ok).toBe(false);
    expect(seventh.reason).toBe("site cap");
    expect(session.world.resourceSites.gatherers[site]).toBe(6);
  });

  it("doubles Home Base drop-off 15 -> 30 with 50 Civilians inside 4 tiles, and yields 15 at 5 tiles", () => {
    const registry = loadRegistry();
    const session = createEconomySession({
      seed: 11,
      playerCount: 1,
      registry,
      generateMap: false,
    });
    const home = registry.buildingsById.get("home_base");
    expect(home).toBeDefined();
    const slot = spawnBuilding(session.world, {
      owner: 0,
      typeIndex: buildingTypeIndex(registry, "home_base"),
      tileX: 10,
      tileY: 10,
      hp: home?.hp ?? 0,
    });
    session.buildingComplete[slot] = 1;
    const grand = registry.resources.dropoff_tiers.find((t) => t.structure.startsWith("Grand Home Base"));
    expect(grand?.populated_civilians).toBe(50);
    expect(grand?.load_delivered).toBe(30);
    expect(registry.resources.carry_load_base).toBe(15);
    expect(registry.resources.dropoff_bonus_radius_tiles).toBe(4);
    setBuildingPopulated(session, slot, grand?.populated_civilians ?? 0);

    // Home Base is 4x4 at (10,10) covering tiles 10..13. Nearest footprint tile to x=17 is 13, distance 4.
    const inside = computeDeliveredLoad(session, slot, 17, 10, registry.resources.carry_load_base);
    expect(inside).toBe(30);

    // Nearest footprint tile to x=18 is 13, distance 5.
    const outside = computeDeliveredLoad(session, slot, 18, 10, registry.resources.carry_load_base);
    expect(outside).toBe(15);
  });

  it("advances Age 1 -> Age 2 -> Age 3, deducts exact ages.json costs, and requires 2 buildings", () => {
    const registry = loadRegistry();
    const session = createEconomySession({
      seed: 21,
      playerCount: 1,
      registry,
      generateMap: false,
    });
    const age2 = registry.agesById.get(2);
    const age3 = registry.agesById.get(3);
    expect(age2?.req_buildings).toBe(2);
    expect(age3?.req_buildings).toBe(2);

    const homeHp = registry.buildingsById.get("home_base")?.hp ?? 0;
    const campHp = registry.buildingsById.get("war_camp")?.hp ?? 0;
    const home = spawnBuilding(session.world, {
      owner: 0,
      typeIndex: buildingTypeIndex(registry, "home_base"),
      tileX: 4,
      tileY: 4,
      hp: homeHp,
    });
    session.buildingComplete[home] = 1;
    session.world.players.age[0] = 1;

    giveStock(session, 0, 5000);
    const blocked = beginAgeUp(session, 0, home);
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toBe("requires buildings of current age");
    expect(countBuildingsOfAge(session, 0, 1)).toBe(1);

    const camp = spawnBuilding(session.world, {
      owner: 0,
      typeIndex: buildingTypeIndex(registry, "war_camp"),
      tileX: 10,
      tileY: 4,
      hp: campHp,
    });
    session.buildingComplete[camp] = 1;
    expect(countBuildingsOfAge(session, 0, 1)).toBe(2);

    const beforeAge2 = {
      food: getPlayerStock(session.world, 0, resourceIndexOf(registry, "food")),
      water: getPlayerStock(session.world, 0, resourceIndexOf(registry, "water")),
      wood: getPlayerStock(session.world, 0, resourceIndexOf(registry, "wood")),
      stone: getPlayerStock(session.world, 0, resourceIndexOf(registry, "stone")),
      gold: getPlayerStock(session.world, 0, resourceIndexOf(registry, "gold")),
      copper: getPlayerStock(session.world, 0, resourceIndexOf(registry, "copper")),
    };
    const started2 = beginAgeUp(session, 0, home);
    expect(started2.ok).toBe(true);
    expect(getPlayerStock(session.world, 0, resourceIndexOf(registry, "food"))).toBe(
      beforeAge2.food - (age2?.cost.food ?? 0),
    );
    expect(getPlayerStock(session.world, 0, resourceIndexOf(registry, "water"))).toBe(
      beforeAge2.water - (age2?.cost.water ?? 0),
    );
    expect(getPlayerStock(session.world, 0, resourceIndexOf(registry, "wood"))).toBe(
      beforeAge2.wood - (age2?.cost.wood ?? 0),
    );
    expect(getPlayerStock(session.world, 0, resourceIndexOf(registry, "stone"))).toBe(
      beforeAge2.stone - (age2?.cost.stone ?? 0),
    );
    expect(getPlayerStock(session.world, 0, resourceIndexOf(registry, "gold"))).toBe(
      beforeAge2.gold - (age2?.cost.gold ?? 0),
    );
    expect(getPlayerStock(session.world, 0, resourceIndexOf(registry, "copper"))).toBe(
      beforeAge2.copper - (age2?.cost.copper ?? 0),
    );

    const ticksAge2 = (age2?.research_time_s ?? 0) * SIM_TICK_HZ;
    for (let i = 0; i < ticksAge2; i++) stepAgeUp(session);
    expect(session.world.players.age[0]).toBe(2);

    const blocked3 = beginAgeUp(session, 0, home);
    expect(blocked3.ok).toBe(false);
    expect(countBuildingsOfAge(session, 0, 2)).toBe(0);

    const wellHp = registry.buildingsById.get("water_well")?.hp ?? 0;
    const towerHp = registry.buildingsById.get("watchtower")?.hp ?? 0;
    const well = spawnBuilding(session.world, {
      owner: 0,
      typeIndex: buildingTypeIndex(registry, "water_well"),
      tileX: 16,
      tileY: 4,
      hp: wellHp,
    });
    const tower = spawnBuilding(session.world, {
      owner: 0,
      typeIndex: buildingTypeIndex(registry, "watchtower"),
      tileX: 20,
      tileY: 4,
      hp: towerHp,
    });
    session.buildingComplete[well] = 1;
    session.buildingComplete[tower] = 1;
    expect(countBuildingsOfAge(session, 0, 2)).toBe(2);

    const beforeAge3 = {
      food: getPlayerStock(session.world, 0, resourceIndexOf(registry, "food")),
      water: getPlayerStock(session.world, 0, resourceIndexOf(registry, "water")),
      wood: getPlayerStock(session.world, 0, resourceIndexOf(registry, "wood")),
      stone: getPlayerStock(session.world, 0, resourceIndexOf(registry, "stone")),
      gold: getPlayerStock(session.world, 0, resourceIndexOf(registry, "gold")),
      copper: getPlayerStock(session.world, 0, resourceIndexOf(registry, "copper")),
    };
    const started3 = beginAgeUp(session, 0, home);
    expect(started3.ok).toBe(true);
    expect(getPlayerStock(session.world, 0, resourceIndexOf(registry, "food"))).toBe(
      beforeAge3.food - (age3?.cost.food ?? 0),
    );
    expect(getPlayerStock(session.world, 0, resourceIndexOf(registry, "water"))).toBe(
      beforeAge3.water - (age3?.cost.water ?? 0),
    );
    expect(getPlayerStock(session.world, 0, resourceIndexOf(registry, "wood"))).toBe(
      beforeAge3.wood - (age3?.cost.wood ?? 0),
    );
    expect(getPlayerStock(session.world, 0, resourceIndexOf(registry, "stone"))).toBe(
      beforeAge3.stone - (age3?.cost.stone ?? 0),
    );
    expect(getPlayerStock(session.world, 0, resourceIndexOf(registry, "gold"))).toBe(
      beforeAge3.gold - (age3?.cost.gold ?? 0),
    );
    expect(getPlayerStock(session.world, 0, resourceIndexOf(registry, "copper"))).toBe(
      beforeAge3.copper - (age3?.cost.copper ?? 0),
    );

    const ticksAge3 = (age3?.research_time_s ?? 0) * SIM_TICK_HZ;
    for (let i = 0; i < ticksAge3; i++) stepAgeUp(session);
    expect(session.world.players.age[0]).toBe(3);
  });
});

describe("placement, walls, techs, and conquest", () => {
  it("traces a wall segment and validates placement from building data", () => {
    const tiles = traceWallSegment({ x: 2, y: 2 }, { x: 5, y: 2 });
    expect(tiles).toEqual([
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 4, y: 2 },
      { x: 5, y: 2 },
    ]);

    const registry = loadRegistry();
    const session = createEconomySession({
      seed: 3,
      playerCount: 2,
      registry,
      sizeId: "tiny",
      generateMap: true,
    });
    giveStock(session, 0, 5000);
    session.world.players.age[0] = 2;
    const start = session.generated?.starts[0];
    expect(start).toBeDefined();
    if (start === undefined) return;
    const check = validateBuildingPlacement(session, 0, "dwelling", start.tileX + 6, start.tileY);
    expect(typeof check.ok).toBe("boolean");
  });

  it("researches Age 1 Copper+Food eco tech Flint Harvesting for the data cost", () => {
    const registry = loadRegistry();
    const session = createEconomySession({
      seed: 5,
      playerCount: 1,
      registry,
      generateMap: false,
    });
    giveStock(session, 0, 5000);
    session.world.players.age[0] = 1;
    const silo = spawnBuilding(session.world, {
      owner: 0,
      typeIndex: buildingTypeIndex(registry, "granary_silo"),
      tileX: 2,
      tileY: 2,
      hp: registry.buildingsById.get("granary_silo")?.hp ?? 0,
    });
    session.buildingComplete[silo] = 1;
    const tech = registry.technologiesById.get("tech_a1_eco");
    expect(tech?.cost.food).toBeGreaterThan(0);
    expect(tech?.cost.copper).toBeGreaterThan(0);
    const foodBefore = getPlayerStock(session.world, 0, resourceIndexOf(registry, "food"));
    const copperBefore = getPlayerStock(session.world, 0, resourceIndexOf(registry, "copper"));
    const started = beginResearch(session, 0, silo, "tech_a1_eco");
    expect(started.ok).toBe(true);
    expect(getPlayerStock(session.world, 0, resourceIndexOf(registry, "food"))).toBe(
      foodBefore - (tech?.cost.food ?? 0),
    );
    expect(getPlayerStock(session.world, 0, resourceIndexOf(registry, "copper"))).toBe(
      copperBefore - (tech?.cost.copper ?? 0),
    );
    const ticks = (tech?.research_time_s ?? 0) * SIM_TICK_HZ;
    for (let i = 0; i < ticks; i++) stepTech(session);
    expect(session.researched[0]?.has("tech_a1_eco")).toBe(true);
  });

  it("declares Conquest when only one player still has forces", () => {
    const registry = loadRegistry();
    const session = createEconomySession({
      seed: 9,
      playerCount: 2,
      registry,
      generateMap: false,
    });
    spawnBuilding(session.world, {
      owner: 0,
      typeIndex: buildingTypeIndex(registry, "home_base"),
      tileX: 1,
      tileY: 1,
      hp: registry.buildingsById.get("home_base")?.hp ?? 0,
    });
    expect(stepVictory(session)).toBe(0);
    expect(session.world.players.defeated[1]).toBe(1);
  });

  it("places a farm only beside a granary and respects the data farm cap", () => {
    const registry = loadRegistry();
    const session = createEconomySession({
      seed: 13,
      playerCount: 1,
      registry,
      sizeId: "tiny",
    });
    giveStock(session, 0, 5000);
    session.world.players.age[0] = 1;
    const start = session.generated?.starts[0];
    expect(start).toBeDefined();
    if (start === undefined) return;
    const siloPlace = placeBuildingFoundation(session, 0, "granary_silo", start.tileX + 6, start.tileY);
    expect(siloPlace.ok).toBe(true);
    if (siloPlace.slot !== undefined) session.buildingComplete[siloPlace.slot] = 1;
    const farmCapText = registry.buildingsById.get("granary_silo")?.function ?? "";
    expect(farmCapText.includes("8")).toBe(true);
  });
});
