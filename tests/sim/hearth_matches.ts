/** Optional headless match checks. See docs/HEARTH_MATCH_TESTS.md. */
import { readFileSync } from "node:fs";
import { stepAIOpponent } from "../../src/sim/ai/stepAIOpponent";
import type { AIDifficulty } from "../../src/sim/ai/types";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromInt } from "../../src/sim/math/fixed";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { getLobbyMatch } from "../../src/sim/serialization/matchRules";
import { createDawnRuntime, stepDawnRuntime } from "../../src/sim/simWorker";
import { killBuilding } from "../../src/sim/systems/casualties";
import { SIM_TICK_HZ } from "../../src/sim/world/clock";
import { computeSimStateHash64, enqueueCommand, getPlayerStock } from "../../src/sim/worldState";

const registry = DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name => [
  name.slice(0, -5), JSON.parse(readFileSync("data/" + name, "utf8")),
])) as unknown as DataBundleInput);
const [suite = "smoke", only] = process.argv.slice(2);
const maps = ["river_valley", "twin_continents", "highlands", "archipelago", "large_islands",
  "inland_sea", "great_plains", "deep_timberlands", "desert_oases", "tournament"];
let index = 0, ran = false;

function run(map: string, seed: number, left: AIDifficulty | "passive" | "occupy", right: AIDifficulty | "passive",
  limit: number, opponent = "civ_khorvath", gameModeId = "standard") {
  index++;
  if (only && Number(only) !== index) return;
  ran = true;
  const lobby = defaultSkirmishLobbyConfig(registry, seed);
  Object.assign(lobby, { mapSizeId: "tiny", mapTypeId: map, gameModeId, startAge: 1, endAge: 1 });
  lobby.slots[0]!.civId = "civ_valen";
  lobby.slots[1]!.civId = opponent;
  const rt = createDawnRuntime(registry, seed, 2, { lobby });
  const { world: w, economy } = rt, { entities: e, buildings: b, match: m } = w;
  const firstStrike = [0, 0];
  const field = getLobbyMatch(w)?.objective;
  const best = [0, 0];
  if (left === "occupy" && field) {
    // Issue ordinary Move orders to the starting workers. No teleportation
    // or timer changes. The worker must be able to walk to each marker.
    const workers = Array.from({ length: e.count }, (_, i) => i).filter(i => e.alive[i] && e.owner[i] === 0);
    field.targets.slice(0, field.required).forEach(({ x, y }, i) => {
      enqueueCommand(w, { type: "move", tick: w.tick, playerId: 0, entityIds: [workers[i]!],
        x: fxFromInt(x), y: fxFromInt(y) });
    });
  }
  const completed = (name: string) => {
    for (let i = 0; i < b.count; i++) {
      if (b.alive[i] && b.owner[i] === 1 && m.buildingComplete[i] &&
          registry.buildings[b.typeIndex[i]!]?.id === name) return i;
    }
    return -1;
  };
  let stock: number[] | undefined, outpost: number | undefined, rebuilt: number | undefined;
  while (w.tick < limit * SIM_TICK_HZ && economy.winner < 0) {
    const seconds = w.tick / SIM_TICK_HZ;
    if (Number.isInteger(seconds)) {
      for (let i = 0; i < e.count; i++) {
        if (e.alive[i] && e.cooldown[i]) firstStrike[e.owner[i]!] ||= seconds;
      }
      if (suite === "recovery" && seconds === 100) {
        const home = completed("home_base");
        if (home < 0) throw new Error("Missing Hearth at the start of the recovery check");
        stock = Array.from({ length: 6 }, (_, resource) => getPlayerStock(w, 1, resource));
        killBuilding(rt.session, home);
      }
      if (stock) {
        if (completed("supply_outpost") >= 0) outpost ??= seconds - 100;
        if (completed("home_base") >= 0) { rebuilt = seconds - 100; break; }
      }
    }
    // Both directors see the same pre-step state. Neither gets a free
    // economic or movement step before the other issues its commands.
    for (const [player, level] of [left, right].entries()) {
      if (level === "passive" || level === "occupy") continue;
      for (const order of stepAIOpponent(w, player, level)) enqueueCommand(w, order);
    }
    stepDawnRuntime(rt, "none");
    if (field && field.leader !== undefined) {
      best[field.leader] = Math.max(best[field.leader]!, field.progressTicks);
    }
  }
  console.log(JSON.stringify({ index, map, seed, left, right, opponent, firstStrike, stock, outpost, rebuilt,
    ...(field ? {
      gameModeId, flags: field.targets.length, required: field.required,
      bestSeconds: best.map(n => n / SIM_TICK_HZ),
      result: economy.winner < 0 ? "timeout" : field.progressTicks >= field.neededTicks ? "control" : "conquest",
    } : {}),
    winner: economy.winner, seconds: w.tick / SIM_TICK_HZ, hash: computeSimStateHash64(w).toString() }));
}

function pair(map: string, seed: number, a: AIDifficulty, b: AIDifficulty) {
  run(map, seed, a, b, 1650, "civ_valen");
  run(map, seed, b, a, 1650, "civ_valen");
}

if (suite === "smoke") run("river_valley", 1, "normal", "normal", 2400);
if (suite === "maps") maps.forEach((map, i) => {
  run(map, 1, "normal", "normal", 2400);
  run(map, 20 + i, "normal", "normal", 2400);
});
if (suite === "ladder") {
  for (const seed of [1, 2]) {
    pair("tournament", seed, "easy", "normal");
    pair("tournament", seed, "normal", "hard");
  }
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const map = seed <= 4 ? "tournament" : seed <= 6 ? "river_valley" : seed === 7 ? "highlands" : "desert_oases";
    pair(map, seed, "hard", "brutal");
  }
}
if (suite === "passive") for (const seed of [1, 2, 3]) {
  for (const level of ["easy", "normal", "hard", "brutal"] as const) run("river_valley", seed, "passive", level, 900);
}
if (suite === "civs") for (const civ of registry.civilizations) run("river_valley", 1, "passive", "normal", 900, civ.id);
if (suite === "recovery") for (const seed of [1, 2, 3]) run("river_valley", seed, "passive", "normal", 400);
if (suite === "objectives") {
  const hill = "king_of_the_hill", river = "territory_river";
  for (const [mode, map, seed, difficulty, idle] of [
    [river, "great_plains", 1, "normal", false],
    [hill, "inland_sea", 1, "normal", true],
    [river, "river_valley", 1, "normal", true],
    [hill, "archipelago", 1, "normal", false],
    [river, "archipelago", 7, "hard", false],
    [hill, "tournament", 10, "hard", false],
    [river, "tournament", 3, "normal", true],
    [hill, "large_islands", 2, "easy", true],
  ] as const) run(map, seed, idle ? "passive" : difficulty, difficulty, 1800, "civ_khorvath", mode);
  run("inland_sea", 1, "occupy", "passive", 600, "civ_khorvath", hill);
  run("river_valley", 1, "occupy", "passive", 600, "civ_khorvath", river);
}
if (!ran) throw new Error("Use smoke, maps, ladder, passive, civs, recovery or objectives and optionally a one-based match number.");
