import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../src/sim/data/registry";
import { computeSimStateHash64 } from "../../src/sim/worldState";
import { createDawnRuntime, stepDawnRuntime } from "../../src/sim/simWorker";
import {
  applyTribute,
  arePlayersAllied,
  defaultSkirmishLobbyConfig as defaultLobby,
  setPlayerStance,
  statsScreenPayload,
} from "../../src/sim/serialization/index";
import { getPlayerStock } from "../../src/sim/worldState";
import {
  MAP_SCRIPT_IDS,
  generateMap,
  generateMapDigest,
  hashGeneratedMap,
  listMapScripts,
  resolveRandomMapType,
} from "../../src/sim/world/maps/index";
import {
  clampAgeBracket,
  collectMatchStatistics,
  createScenarioFromMap,
  exportScenarioJson,
  decodeReplay,
  defaultSkirmishLobbyConfig,
  diplomacyCatalog,
  encodeReplay,
  exportScenarioJson,
  importScenarioJson,
  loadCampaignCatalog,
  loadWorldJson,
  parseLobbySettings,
  playReplay,
  recordHeadlessMatch,
  restoreWorldFromJson,
  saveWorldBinary,
  saveWorldJson,
  loadWorldBinary,
} from "../../src/sim/serialization/index";
import { Terrain } from "../../src/sim/world/tileMap";

const DATA_DIR = path.resolve(process.cwd(), "data");

function loadRegistry(): DataRegistry {
  const bundle = {} as Record<string, unknown>;
  for (const fileName of DATA_FILE_NAMES) {
    const key = fileName.slice(0, -".json".length);
    bundle[key] = JSON.parse(readFileSync(path.join(DATA_DIR, fileName), "utf8")) as unknown;
  }
  return DataRegistry.fromBundle(bundle as unknown as DataBundleInput);
}

function countTerrain(tiles: Uint8Array, terrain: number): number {
  let n = 0;
  for (let i = 0; i < tiles.length; i++) {
    if ((tiles[i] ?? 0) === terrain) n += 1;
  }
  return n;
}

describe("Wave 4 map generators", () => {
  it("lists ten scripts plus random from maps.json", () => {
    const registry = loadRegistry();
    expect(listMapScripts(registry)).toHaveLength(10);
    expect(registry.maps.types.some((t) => t.id === "random")).toBe(true);
    expect(MAP_SCRIPT_IDS).toHaveLength(10);
    expect(registry.maps.sizes).toHaveLength(6);
  });

  it("generates every script deterministically on tiny and respects size data", () => {
    const registry = loadRegistry();
    for (const typeId of MAP_SCRIPT_IDS) {
      const a = generateMap(0x51a7e, registry, { sizeId: "tiny", typeId, playerCount: 2 });
      const b = generateMap(0x51a7e, registry, { sizeId: "tiny", typeId, playerCount: 2 });
      expect(hashGeneratedMap(a)).toBe(hashGeneratedMap(b));
      expect(a.width).toBe(registry.maps.sizes.find((s) => s.id === "tiny")?.width_tiles);
      expect(a.height).toBe(registry.maps.sizes.find((s) => s.id === "tiny")?.height_tiles);
      expect(a.starts).toHaveLength(2);
      expect(a.sites.length).toBeGreaterThan(0);
      expect(a.sites.some((s) => s.kind === "gold")).toBe(true);
      expect(a.sites.some((s) => s.kind === "stone")).toBe(true);
      expect(a.sites.some((s) => s.resourceId === "water")).toBe(true);
      const water = countTerrain(a.map.tiles, Terrain.Water);
      expect(water).toBeGreaterThan(0);
    }
  });

  it("resolves Random to one of the ten scripts and stays seed-stable", () => {
    const registry = loadRegistry();
    const typeId = resolveRandomMapType(0xabc123, registry);
    expect(MAP_SCRIPT_IDS.includes(typeId)).toBe(true);
    const digestA = generateMapDigest(0xabc123, registry, { sizeId: "tiny", typeId: "random", playerCount: 2 });
    const digestB = generateMapDigest(0xabc123, registry, { sizeId: "tiny", typeId: "random", playerCount: 2 });
    expect(digestA).toBe(digestB);
    const generated = generateMap(0xabc123, registry, { sizeId: "tiny", typeId: "random", playerCount: 2 });
    expect(generated.typeId).toBe(typeId);
  });

  it("honors all six map sizes and player caps from maps.json", () => {
    const registry = loadRegistry();
    for (const size of registry.maps.sizes) {
      const generated = generateMap(7, registry, {
        sizeId: size.id,
        typeId: "great_plains",
        playerCount: size.max_players,
      });
      expect(generated.width).toBe(size.width_tiles);
      expect(generated.height).toBe(size.height_tiles);
      expect(generated.starts).toHaveLength(size.max_players);
    }
  });

  it("paints signature geography for water maps and timberlands", () => {
    const registry = loadRegistry();
    const islands = generateMap(11, registry, { sizeId: "small", typeId: "large_islands", playerCount: 4 });
    const sea = generateMap(11, registry, { sizeId: "small", typeId: "inland_sea", playerCount: 4 });
    const timber = generateMap(11, registry, { sizeId: "tiny", typeId: "deep_timberlands", playerCount: 2 });
    const plains = generateMap(11, registry, { sizeId: "tiny", typeId: "great_plains", playerCount: 2 });
    expect(countTerrain(islands.map.tiles, Terrain.Water)).toBeGreaterThan(countTerrain(plains.map.tiles, Terrain.Water));
    expect(countTerrain(sea.map.tiles, Terrain.Water)).toBeGreaterThan(0);
    expect(countTerrain(timber.map.tiles, Terrain.Forest)).toBeGreaterThan(countTerrain(plains.map.tiles, Terrain.Forest));
  });
});

describe("Wave 4 lobby settings", () => {
  it("loads start/end age, speed, pop, maps, and win conditions from data", () => {
    const registry = loadRegistry();
    const lobby = parseLobbySettings(registry);
    expect(lobby.startAge.min).toBe(1);
    expect(lobby.endAge.max).toBe(18);
    expect(lobby.populationDefault).toBe(registry.modes.population_per_player_default);
    expect(lobby.populationOptions).toEqual(registry.modes.population_per_player_options);
    expect(lobby.gameSpeed).toEqual(expect.arrayContaining(["0.85x Epic", "1.0x Standard", "1.35x Fast"]));
    const config = defaultSkirmishLobbyConfig(registry, 99);
    expect(config.populationCap).toBe(registry.modes.population_per_player_default);
    expect(config.startAge).toBe(lobby.startAge.default);
    expect(config.endAge).toBe(lobby.endAge.default);
    expect(registry.modes.game_modes.some((m) => m.id === "sovereign_hero")).toBe(true);
    const clamped = clampAgeBracket(12, 4, lobby);
    expect(clamped.startAge).toBe(12);
    expect(clamped.endAge).toBe(12);
    const diplo = diplomacyCatalog(registry);
    expect(diplo.stances).toEqual(lobby.diplomacyStances);
    expect(diplo.tributeDefaultTaxPct).toBe(lobby.tributeDefaultTaxPct);
  });

  it("exposes the 4-mission tutorial and 6-mission story campaign", () => {
    const registry = loadRegistry();
    const catalog = loadCampaignCatalog(registry);
    expect(catalog.tutorialMissions).toHaveLength(4);
    expect(catalog.storyMissions).toHaveLength(6);
    expect(catalog.scenarioEditor.features.length).toBeGreaterThan(0);
  });
});

describe("Wave 4 save/load, scenarios, and statistics", () => {
  it("round-trips JSON and binary saves to the same SimStateHash", () => {
    const registry = loadRegistry();
    const runtime = createDawnRuntime(registry, 0x51a7e, 2, { mapSize: "tiny" });
    for (let i = 0; i < 30; i++) stepDawnRuntime(runtime, "all");
    const hash = computeSimStateHash64(runtime.world);

    const binary = saveWorldBinary(runtime.world);
    const restoredBinary = createDawnRuntime(registry, 1, 2, { mapSize: "tiny" });
    loadWorldBinary(binary, restoredBinary.world);
    expect(computeSimStateHash64(restoredBinary.world)).toBe(hash);

    const json = saveWorldJson(runtime.world);
    const restoredJson = restoreWorldFromJson(json, registry);
    expect(computeSimStateHash64(restoredJson)).toBe(hash);
    const blank = createDawnRuntime(registry, 2, 2, { mapSize: "tiny" });
    loadWorldJson(json, blank.world);
    expect(computeSimStateHash64(blank.world)).toBe(hash);
  });

  it("exports and imports scenario JSON from a generated map", () => {
    const registry = loadRegistry();
    const scenario = createScenarioFromMap(registry, 42, "tiny", "tournament", 2, "Mirror Cup");
    const text = exportScenarioJson(scenario);
    const loaded = importScenarioJson(text);
    expect(loaded.name).toBe("Mirror Cup");
    expect(loaded.tiles).toHaveLength(scenario.width * scenario.height);
    expect(loaded.starts).toHaveLength(2);
    expect(loaded.sites.length).toBeGreaterThan(0);
  });

  it("collects post-match statistics from world state and data labels", () => {
    const registry = loadRegistry();
    const runtime = createDawnRuntime(registry, 0x51a7e, 2, { mapSize: "tiny" });
    const stats = collectMatchStatistics(runtime.world, registry, [6, 8]);
    expect(stats.players).toHaveLength(2);
    expect(stats.economy.some((row) => row.label === "Food" || row.label === registry.resources.types[0]?.name)).toBe(
      true,
    );
    expect(stats.tech[0]?.values[0]).toBe(registry.ages[0]?.name);
    expect(stats.timeline).toEqual([6, 8]);
    expect(stats.military[0]?.values).toHaveLength(2);
  });

  it("maps collected statistics onto the post-game stats screen payload", () => {
    const registry = loadRegistry();
    const runtime = createDawnRuntime(registry, 0x51a7e, 2, { mapSize: "tiny" });
    const payload = statsScreenPayload(collectMatchStatistics(runtime.world, registry, [4, 9]), 0);
    expect(payload.players).toHaveLength(2);
    expect(payload.timeline).toEqual([4, 9]);
    expect(payload.durationLabel).toMatch(/^\d+:\d{2}$/);
  });

  it("lets diplomacy stances change in-match unless teams are locked", () => {
    const registry = loadRegistry();
    const lobby = defaultLobby(registry, 8);
    lobby.diplomacy = true;
    lobby.lockTeams = false;
    const runtime = createDawnRuntime(registry, 8, 2, { mapSize: "tiny", lobby });
    expect(setPlayerStance(runtime.world, 1, "Ally")).toBe(true);
    expect(arePlayersAllied(runtime.world, 0, 1)).toBe(true);
    lobby.lockTeams = true;
    const locked = createDawnRuntime(registry, 9, 2, { mapSize: "tiny", lobby });
    expect(setPlayerStance(locked.world, 1, "Ally")).toBe(false);
  });

  it("starts a match from scenario JSON and fires a timer victory trigger", () => {
    const registry = loadRegistry();
    const scenario = createScenarioFromMap(registry, 3, "tiny", "great_plains", 2, "Timer Cup");
    scenario.triggers.push({ id: "t1", when: "timer", then: "victory", tick: 1, playerId: 0 });
    const runtime = createDawnRuntime(registry, 3, 2, {
      mapSize: "tiny",
      scenarioJson: exportScenarioJson(scenario),
      lobby: defaultLobby(registry, 3),
    });
    expect(runtime.world.match.mapTypeId).toBe("great_plains");
    stepDawnRuntime(runtime, "none");
    stepDawnRuntime(runtime, "none");
    expect(runtime.world.match.winner).toBe(0);
  });
});

describe("Wave 4 deterministic replays", () => {
  it("encodes and decodes a compact command log", () => {
    const registry = loadRegistry();
    const recorded = recordHeadlessMatch(registry, 0x51a7e, 2, { mapSize: "tiny", playerCount: 2 });
    const decoded = decodeReplay(encodeReplay(recorded.replay));
    expect(decoded.header.seed).toBe(recorded.replay.header.seed);
    expect(decoded.commands.length).toBe(recorded.replay.commands.length);
    expect(decoded.header.durationTicks).toBe(2 * 20);
  });

  it("keeps a one-minute command log compact enough for the hourly budget", () => {
    const registry = loadRegistry();
    const recorded = recordHeadlessMatch(registry, 0x51a7e, 60, { mapSize: "tiny", playerCount: 2 });
    const projectedHour = Math.ceil((recorded.bytes.byteLength * 3600) / 60);
    expect(recorded.replay.commands.length).toBeGreaterThan(0);
    expect(projectedHour).toBeLessThan(200 * 1024);
  });

  it("replaying a recorded 10-minute match reproduces the exact final 64-bit SimStateHash", async () => {
    const registry = loadRegistry();
    const recorded = recordHeadlessMatch(registry, 0x51a7e, 10 * 60, { mapSize: "tiny", playerCount: 2 });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const played = playReplay(registry, decodeReplay(recorded.bytes));
    expect(played.ticks).toBe(10 * 60 * 20);
    expect(played.hash).toBe(recorded.hash);
    const hourBudget = 200 * 1024;
    const projectedHour = Math.ceil((recorded.bytes.byteLength * 3600) / (10 * 60));
    expect(projectedHour).toBeLessThan(hourBudget);
  }, 480_000);
});

describe("Wave 4 in-match lobby rules", () => {
  it("boots a non-river map from lobby settings and applies deathmatch stockpiles", () => {
    const registry = loadRegistry();
    const lobby = defaultLobby(registry, 21);
    lobby.mapTypeId = "great_plains";
    lobby.mapSizeId = "tiny";
    lobby.gameModeId = "deathmatch";
    lobby.startAge = 3;
    const runtime = createDawnRuntime(registry, 21, 2, {
      mapType: lobby.mapTypeId,
      mapSize: lobby.mapSizeId,
      popCap: lobby.populationCap,
      lobby,
    });
    expect(runtime.world.match.mapTypeId).toBe("great_plains");
    expect(runtime.world.players.age[0]).toBe(3);
    const deathmatch = registry.modes.game_modes.find((mode) => mode.id === "deathmatch");
    expect(getPlayerStock(runtime.world, 0, 0)).toBe(deathmatch?.starting_resources.food);
  });

  it("applies tribute between allies using the lobby tax from modes.json", () => {
    const registry = loadRegistry();
    const lobby = defaultLobby(registry, 5);
    lobby.tribute = true;
    lobby.diplomacy = true;
    lobby.slots[0]!.stance = "Ally";
    lobby.slots[1]!.stance = "Ally";
    lobby.slots[0]!.team = 1;
    lobby.slots[1]!.team = 1;
    const runtime = createDawnRuntime(registry, 5, 2, { mapSize: "tiny", lobby });
    const beforeFrom = getPlayerStock(runtime.world, 0, 0);
    const beforeTo = getPlayerStock(runtime.world, 1, 0);
    const amount = registry.resources.carry_load_base;
    expect(applyTribute(runtime.world, 0, 1, 0, amount)).toBe(true);
    expect(getPlayerStock(runtime.world, 0, 0)).toBe(beforeFrom - amount);
    const received = Math.floor((amount * (100 - lobby.tributeTaxPct)) / 100);
    expect(getPlayerStock(runtime.world, 1, 0)).toBe(beforeTo + received);
  });
});
