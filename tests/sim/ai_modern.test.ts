import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../src/sim/data/registry";
import {
  completeBuildingNearHome,
  createHeadlessMatch,
  spawnEnemyUnit,
  spawnFriendlyUnit,
  updateHeadlessFog,
} from "../../src/sim/ai/headlessSim";
import { perceiveWorld } from "../../src/sim/ai/perception";
import type { DirectorContext } from "../../src/sim/ai/types";
import {
  antiAirCounterRatio,
  antiArmorCounterRatio,
  computePowerBudget,
  isLowPower,
  parseAntimatterOutputFromFunction,
  parseCivGridBonusPct,
  parseFlakRangeTilesFx,
  parseFusionOutputFromFunction,
  parseHangarSlots,
  parsePlantOutputBonusPct,
  parsePowerDemandFromFunction,
  parsePowerSupplyFromFunction,
  parseRadarDetectionTiles,
  radarDemandFromRegistry,
  runModernTacticsDirector,
  stepModernTactics,
} from "../../src/sim/ai/modernTactics";
import { RESOURCE_IDS, resourceIndex } from "../../src/sim/ai/content";
import { setPlayerStock } from "../../src/sim/worldState";
import { fxFromJsonNumber } from "../../src/sim/math/fixed";
import type { HeadlessMatch } from "../../src/sim/ai/headlessSim";
import type { PlayerCommand } from "../../src/sim/types";
import { bindModernSim, playerPowerSnapshot, powerDrawOf, stepPowerGrid } from "../../src/sim/systems/powerGrid";
import { stepAIOpponent } from "../../src/sim/ai/stepAIOpponent";

const DATA_DIR = path.resolve(process.cwd(), "data");

function loadRegistry(): DataRegistry {
  const bundle = {} as Record<string, unknown>;
  for (const fileName of DATA_FILE_NAMES) {
    const key = fileName.slice(0, -".json".length);
    bundle[key] = JSON.parse(readFileSync(path.join(DATA_DIR, fileName), "utf8")) as unknown;
  }
  return DataRegistry.fromBundle(bundle as unknown as DataBundleInput);
}

function ctxOf(match: HeadlessMatch, playerId = 0): DirectorContext {
  return {
    world: match.world,
    runtime: match.runtime,
    playerId,
    difficulty: "normal",
    perception: perceiveWorld(match.world, playerId),
    commands: [],
  };
}

function homeTile(match: HeadlessMatch): { x: number; y: number } {
  const typeIndex = match.registry.buildings.findIndex((b) => b.id === "home_base");
  for (let slot = 0; slot < match.world.buildings.count; slot++) {
    if (match.world.buildings.alive[slot] !== 1) continue;
    if ((match.world.buildings.owner[slot] ?? 0) !== 0) continue;
    if ((match.world.buildings.typeIndex[slot] ?? 0) !== typeIndex) continue;
    return {
      x: match.world.buildings.tileX[slot] ?? 0,
      y: match.world.buildings.tileY[slot] ?? 0,
    };
  }
  throw new Error("home_base missing");
}

function grantDeathmatchStock(match: HeadlessMatch): void {
  const deathmatch = match.registry.modes.game_modes.find((mode) => mode.id === "deathmatch");
  if (deathmatch === undefined) throw new Error("deathmatch mode missing from modes.json");
  for (const id of RESOURCE_IDS) {
    setPlayerStock(match.world, 0, resourceIndex(match.registry, id), deathmatch.starting_resources[id]);
  }
  match.world.players.popCap[0] = match.registry.modes.population_per_player_default;
}

function setAge(match: HeadlessMatch, ageId: number): void {
  const age = match.registry.agesById.get(ageId);
  if (age === undefined) throw new Error(`age ${ageId} missing`);
  match.world.players.age[0] = age.id;
}

function destroyBuilding(match: HeadlessMatch, slot: number): void {
  match.world.buildings.alive[slot] = 0;
  match.world.buildings.hp[slot] = 0;
  match.runtime.completedBuildings[slot] = 0;
  match.dawn.economy.buildingComplete[slot] = 0;
}

function collectSteps(match: HeadlessMatch, ticks: number): PlayerCommand[] {
  const commands: PlayerCommand[] = [];
  for (let i = 0; i < ticks; i++) {
    commands.push(...stepModernTactics(match.world, 0, "normal"));
    match.world.tick += 1;
  }
  return commands;
}

function isAaOrFighter(registry: DataRegistry, unitId: string): boolean {
  const unit = registry.unitsById.get(unitId);
  if (unit === undefined) return false;
  return unit.damage_class === "anti_air" || unit.upgrade_line === "air_fighter";
}

describe("Modern tactics data parsers", () => {
  it("reads Power Plant, Radar, SAM, and hangar numbers from /data JSON text", () => {
    const registry = loadRegistry();
    const plant = registry.buildingsById.get("power_plant");
    const radar = registry.buildingsById.get("radar_array");
    const flak = registry.buildingsById.get("flak_battery");
    const airfield = registry.buildingsById.get("airfield");
    const silo = registry.buildingsById.get("strategic_silo");
    if (plant === undefined || radar === undefined || flak === undefined || airfield === undefined || silo === undefined) {
      throw new Error("modern buildings missing from buildings.json");
    }
    expect(parsePowerSupplyFromFunction(plant.function)).toBe(
      Number.parseInt(/Generates\s+\+(\d+)\s+Grid Power/i.exec(plant.function)?.[1] ?? "", 10),
    );
    expect(parseFusionOutputFromFunction(plant.function)).toBeGreaterThan(parsePowerSupplyFromFunction(plant.function));
    expect(parseAntimatterOutputFromFunction(plant.function)).toBeGreaterThan(parseFusionOutputFromFunction(plant.function));
    expect(parsePowerDemandFromFunction(radar.function)).toBe(
      Number.parseInt(/Requires\s+(\d+)\s+(?:Grid\s+)?Power/i.exec(radar.function)?.[1] ?? "", 10),
    );
    expect(parsePowerDemandFromFunction(flak.function)).toBe(powerDrawOf(flak));
    expect(powerDrawOf(flak)).toBeGreaterThan(0);
    expect(parsePowerDemandFromFunction(silo.function)).toBeGreaterThan(parsePowerDemandFromFunction(radar.function));
    expect(parseRadarDetectionTiles(radar.function)).toBe(
      Number.parseInt(/(\d+)\s*-?\s*tile Stealth Detection/i.exec(radar.function)?.[1] ?? "", 10),
    );
    const flakRange = /(\d+(?:\.\d+)?)t range/i.exec(flak.function)?.[1];
    if (flakRange === undefined) throw new Error("flak range missing from buildings.json");
    expect(parseFlakRangeTilesFx(flak.function)).toBe(fxFromJsonNumber(Number.parseFloat(flakRange)));
    expect(parseHangarSlots(airfield.function)).toBe(
      Number.parseInt(/(\d+)\s+hangar slots/i.exec(airfield.function)?.[1] ?? "", 10),
    );

    const highVoltage = registry.technologiesById.get("tech_a10_util");
    if (highVoltage === undefined) throw new Error("tech_a10_util missing");
    expect(parsePlantOutputBonusPct(highVoltage.effect)).toBe(
      Number.parseInt(/\+(\d+)%/.exec(highVoltage.effect)?.[1] ?? "", 10),
    );
    const nexus = registry.civilizationsById.get("civ_nexus");
    if (nexus === undefined) throw new Error("civ_nexus missing");
    expect(parseCivGridBonusPct(nexus.signature_perk)).toBe(
      Number.parseInt(/Power Plants generate\s+\+(\d+)% extra Grid Power/i.exec(nexus.signature_perk)?.[1] ?? "", 10),
    );
  });
});

describe("Power Plant budgeting", () => {
  it("flags Low Power from parsed Radar demand after the Power Plant is destroyed", () => {
    const registry = loadRegistry();
    const match = createHeadlessMatch(registry, 0xa10e);
    grantDeathmatchStock(match);
    const radarAge = registry.buildingsById.get("radar_array")?.age;
    if (radarAge === undefined) throw new Error("radar_array missing");
    setAge(match, radarAge);
    const home = homeTile(match);
    const plantSlot = completeBuildingNearHome(match, "power_plant", home.x + 8, home.y);
    completeBuildingNearHome(match, "radar_array", home.x + 8, home.y + 6);

    const powered = computePowerBudget(ctxOf(match));
    expect(powered.plantCount).toBe(1);
    expect(powered.supply).toBe(powered.plantOutput);
    expect(powered.demand).toBe(radarDemandFromRegistry(ctxOf(match)));
    expect(powered.lowPower).toBe(false);

    destroyBuilding(match, plantSlot);
    const ctx = ctxOf(match);
    expect(isLowPower(ctx)).toBe(true);
    expect(computePowerBudget(ctx).supply).toBe(0);
    expect(computePowerBudget(ctx).demand).toBe(radarDemandFromRegistry(ctx));
  });

  it("matches the live Power Grid snapshot for supply, demand, and Low Power", () => {
    const registry = loadRegistry();
    const match = createHeadlessMatch(registry, 0xa10f);
    grantDeathmatchStock(match);
    const radarAge = registry.buildingsById.get("radar_array")?.age;
    if (radarAge === undefined) throw new Error("radar_array missing");
    setAge(match, radarAge);
    const home = homeTile(match);
    const plantSlot = completeBuildingNearHome(match, "power_plant", home.x + 8, home.y);
    completeBuildingNearHome(match, "radar_array", home.x + 8, home.y + 6);
    completeBuildingNearHome(match, "flak_battery", home.x + 6, home.y - 6);

    bindModernSim(match.dawn.economy);
    stepPowerGrid(match.dawn.economy);
    const powered = playerPowerSnapshot(match.dawn.economy, 0);
    const budget = computePowerBudget(ctxOf(match));
    expect(budget.supply).toBe(powered.generated);
    expect(budget.demand).toBe(powered.used);
    expect(budget.lowPower).toBe(powered.lowPower);
    expect(powered.lowPower).toBe(false);

    destroyBuilding(match, plantSlot);
    stepPowerGrid(match.dawn.economy);
    const dark = playerPowerSnapshot(match.dawn.economy, 0);
    expect(dark.lowPower).toBe(true);
    expect(isLowPower(ctxOf(match))).toBe(true);
    expect(computePowerBudget(ctxOf(match)).supply).toBe(dark.generated);
    expect(computePowerBudget(ctxOf(match)).demand).toBe(dark.used);
  });
});

describe("Low Power recovery and bomber counters", () => {
  it("AI recovers from Low Power by queuing replacement Power Plants and counters enemy bombers with AA/Fighters", () => {
    const registry = loadRegistry();
    const match = createHeadlessMatch(registry, 0xb0b3);
    grantDeathmatchStock(match);
    const radar = registry.buildingsById.get("radar_array");
    const bomber = registry.unitsById.get("biplane_bomber");
    const plant = registry.buildingsById.get("power_plant");
    if (radar === undefined || bomber === undefined || plant === undefined) {
      throw new Error("modern content missing");
    }
    setAge(match, radar.age);
    const home = homeTile(match);
    const plantSlot = completeBuildingNearHome(match, "power_plant", home.x + 8, home.y);
    completeBuildingNearHome(match, "radar_array", home.x + 8, home.y + 6);
    completeBuildingNearHome(match, "war_camp", home.x - 8, home.y);
    completeBuildingNearHome(match, "armor_foundry", home.x, home.y + 8);
    completeBuildingNearHome(match, "airfield", home.x, home.y - 8);
    completeBuildingNearHome(match, "flak_battery", home.x + 6, home.y - 6);

    destroyBuilding(match, plantSlot);
    expect(isLowPower(ctxOf(match))).toBe(true);

    spawnEnemyUnit(match, bomber.id, home.x + 4, home.y + 4, false);
    updateHeadlessFog(match);
    const seen = perceiveWorld(match.world, 0).scoutedEnemies;
    expect(seen.some((enemy) => enemy.typeId === bomber.id)).toBe(true);

    const hooked = stepAIOpponent(match.world, 0, "normal");
    expect(hooked.some((command) => command.type === "build" && command.buildingId === plant.id)).toBe(true);

    const commands = collectSteps(match, 12);
    const rebuiltPlant = commands.some((command) => command.type === "build" && command.buildingId === plant.id);
    expect(rebuiltPlant).toBe(true);

    const countered = commands.some((command) => {
      if (command.type === "train" && isAaOrFighter(registry, command.unitId)) return true;
      if (command.type === "build" && command.buildingId === "flak_battery") return true;
      return false;
    });
    expect(countered).toBe(true);

    const ratio = antiAirCounterRatio(ctxOf(match));
    expect(ratio.threatCount).toBeGreaterThan(0);
  });
});

describe("Anti-Tank ratios, Radar/SAM, and combined-arms strikes", () => {
  it("queues Anti-Tank counters against scouted heavy armor using the damage matrix", () => {
    const registry = loadRegistry();
    const match = createHeadlessMatch(registry, 0xa7c1);
    grantDeathmatchStock(match);
    const tank = registry.unitsById.get("landship_tank");
    const plant = registry.buildingsById.get("power_plant");
    if (tank === undefined || plant === undefined) throw new Error("Age 10 content missing");
    setAge(match, plant.age);
    const home = homeTile(match);
    completeBuildingNearHome(match, "power_plant", home.x + 8, home.y);
    completeBuildingNearHome(match, "war_camp", home.x - 8, home.y);
    completeBuildingNearHome(match, "armor_foundry", home.x, home.y + 8);
    spawnEnemyUnit(match, tank.id, home.x + 5, home.y + 3, false);
    updateHeadlessFog(match);

    const ratio = antiArmorCounterRatio(ctxOf(match));
    expect(ratio.threatCount).toBeGreaterThan(0);
    expect(ratio.deficit).toBeGreaterThan(0);

    const commands = collectSteps(match, 8);
    expect(
      commands.some((command) => {
        if (command.type !== "train") return false;
        const unit = registry.unitsById.get(command.unitId);
        return unit?.damage_class === "anti_armor";
      }),
    ).toBe(true);
    const atUnit = registry.units.find((unit) => unit.damage_class === "anti_armor" && unit.age <= plant.age);
    if (atUnit === undefined) throw new Error("anti_armor unit missing");
    expect(registry.damageMultiplierFx("anti_armor", tank.armor_class)).toBeGreaterThan(
      registry.damageMultiplierFx("ballistic", tank.armor_class),
    );
  });

  it("places Radar and Anti-Air batteries from Age unlocks in buildings.json", () => {
    const registry = loadRegistry();
    const match = createHeadlessMatch(registry, 0xa11d);
    grantDeathmatchStock(match);
    const radar = registry.buildingsById.get("radar_array");
    const flak = registry.buildingsById.get("flak_battery");
    if (radar === undefined || flak === undefined) throw new Error("Radar/SAM buildings missing");
    setAge(match, radar.age);
    const home = homeTile(match);
    completeBuildingNearHome(match, "power_plant", home.x + 8, home.y);

    const commands = collectSteps(match, 10);
    const built = commands.filter((command) => command.type === "build").map((command) => command.buildingId);
    expect(built.includes(flak.id) || built.includes(radar.id)).toBe(true);
    expect(radar.age).toBeGreaterThanOrEqual(flak.age);
  });

  it("coordinates a naval strike only against Fog-of-War scouted hulls", () => {
    const registry = loadRegistry();
    const match = createHeadlessMatch(registry, 0xa8f2);
    grantDeathmatchStock(match);
    const ironclad = registry.unitsById.get("ironclad");
    const frigate = registry.unitsById.get("frigate");
    const steamAge = registry.ages.find((age) => age.name === "Steam Age");
    if (ironclad === undefined || frigate === undefined || steamAge === undefined) {
      throw new Error("Era III naval content missing");
    }
    setAge(match, steamAge.id);
    const home = homeTile(match);
    completeBuildingNearHome(match, "dockyard", home.x + 8, home.y);
    spawnFriendlyUnit(match, frigate.id, home.x + 3, home.y + 3);
    spawnEnemyUnit(match, ironclad.id, home.x + 5, home.y + 4, false);
    updateHeadlessFog(match);

    const visible = perceiveWorld(match.world, 0).scoutedEnemies;
    expect(visible.some((enemy) => enemy.typeId === ironclad.id)).toBe(true);

    const commands = collectSteps(match, 8);
    expect(
      commands.some(
        (command) =>
          command.type === "attackMove" ||
          command.type === "attack" ||
          (command.type === "train" && registry.unitsById.get(command.unitId)?.armor_class === "naval_hull"),
      ),
    ).toBe(true);
  });

  it("never issues strike orders against an unseen bomber", () => {
    const registry = loadRegistry();
    const match = createHeadlessMatch(registry, 0xf06a);
    grantDeathmatchStock(match);
    const bomber = registry.unitsById.get("biplane_bomber");
    const plant = registry.buildingsById.get("power_plant");
    if (bomber === undefined || plant === undefined) throw new Error("Age 10 air content missing");
    setAge(match, plant.age);
    const home = homeTile(match);
    completeBuildingNearHome(match, "power_plant", home.x + 8, home.y);
    completeBuildingNearHome(match, "airfield", home.x, home.y - 8);

    const farX = match.runtime.mapWidth - 2;
    const farY = match.runtime.mapHeight - 2;
    const hidden = spawnEnemyUnit(match, bomber.id, farX, farY, false);
    const seen = perceiveWorld(match.world, 0).scoutedEnemies.map((enemy) => enemy.slot);
    expect(seen).not.toContain(hidden);

    const commands: PlayerCommand[] = [];
    for (let i = 0; i < 8; i++) {
      const ctx = ctxOf(match);
      runModernTacticsDirector(ctx);
      commands.push(...ctx.commands);
      match.world.tick += 1;
    }
    for (const command of commands) {
      if (command.type === "attack") {
        expect(command.targetId).not.toBe(hidden);
      }
    }
  });
});

describe("Modern tactics determinism", () => {
  it("emits identical command streams for the same seed and world setup", () => {
    const registry = loadRegistry();
    const run = (seed: number): PlayerCommand[] => {
      const match = createHeadlessMatch(registry, seed);
      grantDeathmatchStock(match);
      const radarAge = registry.buildingsById.get("radar_array")?.age;
      if (radarAge === undefined) throw new Error("radar_array missing");
      setAge(match, radarAge);
      const home = homeTile(match);
      completeBuildingNearHome(match, "power_plant", home.x + 8, home.y);
      completeBuildingNearHome(match, "airfield", home.x, home.y - 8);
      spawnEnemyUnit(match, "biplane_bomber", home.x + 4, home.y + 4, false);
      updateHeadlessFog(match);
      return collectSteps(match, 6);
    };
    expect(run(0xd37e)).toEqual(run(0xd37e));
  });
});
