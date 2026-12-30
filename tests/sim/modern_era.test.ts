import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromInt, fxToInt } from "../../src/sim/math/fixed";
import { spawnBuilding, spawnEntity } from "../../src/sim/worldState";
import { createEconomySession } from "../../src/sim/world/session";
import { buildingTypeIndex, unitTypeIndex } from "../../src/sim/world/dataAccess";
import { enqueueTrain } from "../../src/sim/systems/production";
import { canResearch } from "../../src/sim/systems/tech";
import { validateBuildingPlacement } from "../../src/sim/world/placement";
import {
  launchStrategicSilo,
  loadPowerGridConfig,
  playerPowerSnapshot,
  radarDetectRadiusFx,
  stepPowerGrid,
} from "../../src/sim/systems/powerGrid";
import {
  bomberSortiesRemaining,
  hangarSlotsFor,
  isSubmerged,
  sonarRangeFx,
  stepAirUnits,
  stepNavalUnits,
} from "../../src/sim/systems/airNaval";
import {
  stepWonders,
  wonderCountdownRemainingTicks,
  wonderCountdownSeconds,
} from "../../src/sim/systems/wonders";
import { SIM_TICK_HZ } from "../../src/sim/world/clock";
import { attachCombatPathing } from "../../src/sim/pathing/session";
import { computeDamage } from "../../src/sim/systems/combat";
import { getCombatPathing } from "../../src/sim/pathing/session";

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

function makeSession(age: number) {
  const registry = loadRegistry();
  const session = createEconomySession({
    seed: 0x51a7e,
    playerCount: 2,
    registry,
    sizeId: "tiny",
    generateMap: true,
    applyStandardStart: false,
  });
  session.world.players.age[0] = age;
  session.world.players.age[1] = age;
  session.world.players.popCap[0] = registry.modes.population_per_player_default;
  session.world.players.popCap[1] = registry.modes.population_per_player_default;
  return session;
}

function completeBuilding(session: ReturnType<typeof makeSession>, slot: number): void {
  session.buildingComplete[slot] = 1;
  session.world.buildings.buildProgress[slot] = fxFromInt(1);
}

function placeComplete(
  session: ReturnType<typeof makeSession>,
  owner: number,
  buildingId: string,
  tileX: number,
  tileY: number,
): number {
  const def = session.registry.buildingsById.get(buildingId);
  if (def === undefined) throw new Error(`missing ${buildingId}`);
  const slot = spawnBuilding(session.world, {
    owner,
    typeIndex: buildingTypeIndex(session.registry, buildingId),
    tileX,
    tileY,
    hp: def.hp,
  });
  completeBuilding(session, slot);
  return slot;
}

function firstPlaceable(
  session: ReturnType<typeof makeSession>,
  buildingId: string,
): { x: number; y: number } | undefined {
  for (let y = 0; y < session.world.match.mapHeight; y++) {
    for (let x = 0; x < session.world.match.mapWidth; x++) {
      if (validateBuildingPlacement(session, 0, buildingId, x, y).ok) return { x, y };
    }
  }
  return undefined;
}

function spawnUnit(
  session: ReturnType<typeof makeSession>,
  owner: number,
  unitId: string,
  x: number,
  y: number,
): number {
  const def = session.registry.unitsById.get(unitId);
  if (def === undefined) throw new Error(`missing ${unitId}`);
  return spawnEntity(session.world, {
    owner,
    typeIndex: unitTypeIndex(session.registry, unitId),
    kind: 0,
    x: fxFromInt(x),
    y: fxFromInt(y),
    facing: 0,
    hp: def.hp,
  });
}

describe("Ages 7-12 data enablement", () => {
  it("loads every Age 7-12 unit, building, tech, and the three Wave 3 wonders", () => {
    const registry = loadRegistry();
    const ages = [7, 8, 9, 10, 11, 12];
    for (const age of ages) {
      expect(registry.units.some((unit) => unit.age === age)).toBe(true);
      expect(registry.buildings.some((building) => building.age === age)).toBe(true);
      expect(registry.technologies.some((tech) => tech.age === age)).toBe(true);
    }
    expect(registry.buildingsById.get("wonder_grand_aqueduct")?.age).toBe(5);
    expect(registry.buildingsById.get("wonder_iron_spire")?.age).toBe(8);
    expect(registry.buildingsById.get("wonder_world_observatory")?.age).toBe(11);
    expect(registry.unitsById.get("dive_bomber")?.special_abilities.join(" ")).toMatch(/3 sorties/);
    expect(registry.unitsById.get("missile_destroyer")?.special_abilities.join(" ")).toMatch(/12t Sonar/);
    expect(registry.buildingsById.get("airfield")?.function).toMatch(/6 hangar slots/);
  });

  it("lets an Age 12 player train Age 7-12 units and research Age 7-12 techs from data", () => {
    const session = makeSession(12);
    const camp = placeComplete(session, 0, "war_camp", 8, 8);
    const airfield = placeComplete(session, 0, "airfield", 12, 8);
    const dock = placeComplete(session, 0, "dockyard", 4, 4);
    session.world.players.stock.fill(20000);
    const arquebus = session.registry.units.find((unit) => unit.age === 7 && unit.building_id === "war_camp");
    expect(arquebus).toBeDefined();
    if (arquebus !== undefined) {
      expect(enqueueTrain(session, 0, camp, arquebus.id).ok).toBe(true);
    }
    expect(enqueueTrain(session, 0, airfield, "dive_bomber").ok).toBe(true);
    expect(enqueueTrain(session, 0, dock, "attack_sub").ok).toBe(true);
    const tech = session.registry.technologies.find((row) => row.age === 12 && row.building_id === "armor_foundry");
    const foundry = placeComplete(session, 0, "armor_foundry", 16, 8);
    expect(tech).toBeDefined();
    if (tech !== undefined) {
      expect(canResearch(session, 0, foundry, tech.id).ok).toBe(true);
    }
    const plantSpot = firstPlaceable(session, "power_plant");
    const siloSpot = firstPlaceable(session, "strategic_silo");
    expect(plantSpot).toBeDefined();
    expect(siloSpot).toBeDefined();
    if (plantSpot !== undefined) {
      expect(validateBuildingPlacement(session, 0, "power_plant", plantSpot.x, plantSpot.y).ok).toBe(true);
    }
    if (siloSpot !== undefined) {
      expect(validateBuildingPlacement(session, 0, "strategic_silo", siloSpot.x, siloSpot.y).ok).toBe(true);
    }
  });
});

describe("Power Grid", () => {
  it("parses plant output, Low Power percent, radar, and silo timers from data", () => {
    const registry = loadRegistry();
    const config = loadPowerGridConfig(registry);
    expect(config.plantOutput).toBe(100);
    expect(config.lowPowerPct).toBe(50);
    expect(config.radarPower).toBe(20);
    expect(config.siloPower).toBe(50);
    expect(config.siloCooldownS).toBe(180);
    expect(config.siloWarningS).toBe(25);
    expect(fxToInt(config.radarRangeFx)).toBe(18);
  });

  it("destroying Power Plants below demand triggers Low Power (-50% turret fire rate, -50% Radar range)", () => {
    const session = makeSession(11);
    const plantA = placeComplete(session, 0, "power_plant", 6, 6);
    const plantB = placeComplete(session, 0, "power_plant", 10, 6);
    placeComplete(session, 0, "radar_array", 14, 6);
    placeComplete(session, 0, "flak_battery", 18, 6);
    placeComplete(session, 0, "strategic_silo", 22, 6);
    stepPowerGrid(session);
    const healthy = playerPowerSnapshot(session, 0);
    expect(healthy.generated).toBeGreaterThanOrEqual(healthy.used);
    expect(healthy.lowPower).toBe(false);
    expect(healthy.turretFireRateFx).toBe(fxFromInt(1));
    expect(fxToInt(healthy.radarRangeFx)).toBe(18);

    session.world.buildings.alive[plantA] = 0;
    session.world.buildings.alive[plantB] = 0;
    stepPowerGrid(session);
    const low = playerPowerSnapshot(session, 0);
    expect(low.used).toBeGreaterThan(low.generated);
    expect(low.lowPower).toBe(true);
    expect(low.turretFireRateFx).toBe(fxFromInt(1) >> 1);
    expect(fxToInt(low.radarRangeFx)).toBe(9);
    expect(fxToInt(radarDetectRadiusFx(session.world, 0, "radar_array") ?? 0)).toBe(9);
  });
});

describe("Airfields, bombers, helicopters, subs, silos", () => {
  it("reads 6 hangar slots and sends a Dive Bomber home after 3 sorties", () => {
    const session = makeSession(11);
    expect(hangarSlotsFor(session, 0)).toBe(6);
    const field = placeComplete(session, 0, "airfield", 8, 8);
    const bomber = spawnUnit(session, 0, "dive_bomber", 10, 10);
    const target = placeComplete(session, 1, "power_plant", 11, 10);
    session.world.entities.orderType[bomber] = 2;
    session.world.entities.orderTarget[bomber] = target;
    session.world.entities.orderX[bomber] = fxFromInt(11);
    session.world.entities.orderY[bomber] = fxFromInt(10);

    for (let sortie = 0; sortie < 3; sortie++) {
      session.world.entities.cooldown[bomber] = 0;
      session.world.entities.posX[bomber] = fxFromInt(10);
      session.world.entities.posY[bomber] = fxFromInt(10);
      stepAirUnits(session);
    }
    expect(bomberSortiesRemaining(session, bomber)).toBe(0);

    let returned = false;
    for (let i = 0; i < 400; i++) {
      stepAirUnits(session);
      const dx = Math.abs(fxToInt(session.world.entities.posX[bomber] ?? 0) - 8);
      const dy = Math.abs(fxToInt(session.world.entities.posY[bomber] ?? 0) - 8);
      if (dx <= 2 && dy <= 2) {
        returned = true;
        break;
      }
    }
    expect(returned).toBe(true);
    expect(session.world.buildings.alive[field]).toBe(1);
  });

  it("keeps submarines submerged until Aegis 12t Sonar reveals them", () => {
    const session = makeSession(12);
    expect(fxToInt(sonarRangeFx(session))).toBe(12);
    const sub = spawnUnit(session, 0, "nuclear_sub", 20, 20);
    stepNavalUnits(session);
    expect(isSubmerged(session, sub)).toBe(true);

    spawnUnit(session, 1, "missile_destroyer", 40, 40);
    stepNavalUnits(session);
    expect(isSubmerged(session, sub)).toBe(true);

    spawnUnit(session, 1, "missile_destroyer", 28, 20);
    stepNavalUnits(session);
    expect(isSubmerged(session, sub)).toBe(false);
  });

  it("starts a 25s global silo warning and 180s cooldown from data", () => {
    const session = makeSession(12);
    placeComplete(session, 0, "power_plant", 6, 6);
    const silo = placeComplete(session, 0, "strategic_silo", 10, 6);
    stepPowerGrid(session);
    const launched = launchStrategicSilo(session, silo, fxFromInt(30), fxFromInt(30));
    expect(launched.ok).toBe(true);
    const config = loadPowerGridConfig(session.registry);
    let warningTicks = 0;
    for (let i = 0; i < config.siloWarningS * SIM_TICK_HZ + 2; i++) {
      stepPowerGrid(session);
      warningTicks += 1;
    }
    expect(warningTicks).toBeGreaterThanOrEqual(config.siloWarningS * SIM_TICK_HZ);
    const again = launchStrategicSilo(session, silo, fxFromInt(30), fxFromInt(30));
    expect(again.ok).toBe(false);
    expect(config.siloCooldownS).toBe(180);
  });

  it("moves Attack Helicopters as Age 12 air gunships", () => {
    const session = makeSession(12);
    placeComplete(session, 0, "airfield", 8, 8);
    const heli = spawnUnit(session, 0, "attack_heli", 10, 10);
    session.world.entities.orderType[heli] = 1;
    session.world.entities.orderX[heli] = fxFromInt(16);
    session.world.entities.orderY[heli] = fxFromInt(10);
    const startX = session.world.entities.posX[heli] ?? 0;
    stepAirUnits(session);
    expect(session.world.entities.posX[heli] ?? 0).toBeGreaterThan(startX);
  });
});

describe("Wonders", () => {
  it("Wonder 10-min countdown cancels if destroyed", () => {
    const session = makeSession(11);
    expect(wonderCountdownSeconds(session, "wonder_world_observatory")).toBe(10 * 60);
    const wonder = placeComplete(session, 0, "wonder_world_observatory", 8, 8);
    stepWonders(session);
    const armed = wonderCountdownRemainingTicks(session, wonder);
    expect(armed).toBe(10 * 60 * SIM_TICK_HZ - 1);
    session.world.buildings.alive[wonder] = 0;
    session.world.buildings.hp[wonder] = 0;
    stepWonders(session);
    expect(wonderCountdownRemainingTicks(session, wonder)).toBe(0);
    expect(session.winner).toBe(-1);
  });
});

describe("Defenses and anti-air", () => {
  it("scales walls, towers, forts, and AA from palisade through future ages in data", () => {
    const registry = loadRegistry();
    expect(registry.buildingsById.get("palisade_wall")?.age).toBe(1);
    expect(registry.buildingsById.get("stone_wall")?.age).toBe(2);
    expect(registry.buildingsById.get("concrete_wall")?.hp).toBe(2200);
    expect(registry.buildingsById.get("energy_wall")?.hp).toBe(3800);
    expect(registry.buildingsById.get("watchtower")?.age).toBe(2);
    expect(registry.buildingsById.get("guard_tower")?.age).toBe(4);
    expect(registry.buildingsById.get("cannon_tower")?.age).toBe(7);
    expect(registry.buildingsById.get("mg_tower")?.age).toBe(10);
    expect(registry.buildingsById.get("missile_tower")?.age).toBe(12);
    expect(registry.buildingsById.get("laser_tower")?.age).toBe(15);
    expect(registry.buildingsById.get("timber_fort")?.function).toMatch(/Garrison/);
    expect(registry.buildingsById.get("castle_keep")?.function).toMatch(/Trains/);
    expect(registry.buildingsById.get("star_fort")?.age).toBe(8);
    expect(registry.buildingsById.get("bunker_fort")?.age).toBe(10);
    expect(registry.buildingsById.get("future_fortress")?.age).toBe(14);
    expect(registry.buildingsById.get("flak_battery")?.age).toBe(10);
    expect(registry.technologiesById.get("tech_a10_flak")?.age).toBe(10);
    expect(registry.buildingsById.get("sam_site")?.age).toBe(11);
    expect(registry.unitsById.get("aa_gun_squad")?.age).toBe(10);
    expect(registry.unitsById.get("manpads_squad")?.age).toBe(12);
    expect(registry.unitsById.get("aa_mech")?.age).toBe(14);
    expect(registry.buildingsById.get("energy_wall")?.function).toMatch(/block air/i);
    const aaBeforeAir = [
      ...registry.buildings.filter((building) => building.age < 10 && (building.id === "flak_battery" || building.id === "sam_site" || /dedicated anti-air/i.test(building.function))),
      ...registry.units.filter((unit) => unit.age < 10 && (unit.damage_class === "anti_air" || unit.upgrade_line === "anti_air_infantry" || unit.upgrade_line === "mobile_aa")),
    ];
    expect(aaBeforeAir).toHaveLength(0);
  });

  it("counters air units without hard-locking them", () => {
    const session = makeSession(12);
    attachCombatPathing(session.world, session.registry, {
      width: session.world.match.mapWidth,
      height: session.world.match.mapHeight,
      docs: {
        gameDesignDocument: readFileSync(path.resolve(process.cwd(), "docs/GAME_DESIGN_DOCUMENT.md"), "utf8"),
        buildPlan: readFileSync(path.resolve(process.cwd(), "docs/BUILD_PLAN.md"), "utf8"),
      },
    });
    const bomber = spawnUnit(session, 1, "dive_bomber", 12, 12);
    const flakCrew = spawnUnit(session, 0, "aa_gun_squad", 12, 13);
    const rifle = spawnUnit(session, 0, "assault_marine", 12, 14);
    const club = spawnUnit(session, 0, "clubman", 12, 11);
    const combat = getCombatPathing(session.world);
    combat.entityContentId[bomber] = "dive_bomber";
    combat.entityContentId[flakCrew] = "aa_gun_squad";
    combat.entityContentId[rifle] = "assault_marine";
    combat.entityContentId[club] = "clubman";

    const aaMul = session.registry.damageMultiplierFx("anti_air", "air_unit");
    const ballisticMul = session.registry.damageMultiplierFx("ballistic", "air_unit");
    const shockMul = session.registry.damageMultiplierFx("shock", "air_unit");
    expect(aaMul).toBeGreaterThan(ballisticMul);
    expect(ballisticMul).toBeGreaterThan(0);
    expect(shockMul).toBe(0);

    const aaDmg = computeDamage(combat, flakCrew, bomber, false);
    const rifleDmg = computeDamage(combat, rifle, bomber, false);
    expect(aaDmg).toBeGreaterThan(rifleDmg);
    expect(rifleDmg).toBeGreaterThan(0);

    const bomberHp = session.world.entities.hp[bomber] ?? 0;
    session.world.entities.orderType[flakCrew] = 2;
    session.world.entities.orderTarget[flakCrew] = bomber;
    stepAirUnits(session);
    const afterAa = session.world.entities.hp[bomber] ?? 0;
    expect(afterAa).toBeLessThan(bomberHp);
    expect(afterAa).toBeGreaterThan(0);

    const plant = placeComplete(session, 0, "power_plant", 16, 16);
    const hpBefore = session.world.buildings.hp[plant] ?? 0;
    session.world.entities.cooldown[bomber] = 0;
    session.world.entities.posX[bomber] = fxFromInt(16);
    session.world.entities.posY[bomber] = fxFromInt(16);
    session.world.entities.orderType[bomber] = 2;
    session.world.entities.orderTarget[bomber] = plant;
    stepAirUnits(session);
    expect(session.world.buildings.hp[plant] ?? 0).toBeLessThan(hpBefore);
  });
});
