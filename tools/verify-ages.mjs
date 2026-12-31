/**
 * Long, opt-in integration check. Run from the repository root after npm ci:
 *   node tools/verify-ages.mjs /tmp/long-march
 *
 * A fixed scripted player can inspect map sites and order workers. No state
 * mutations, resource grants, instant construction, AI partner or tick skips.
 * It sends ordinary commands to the Standard economy, saves mid-age-up, then
 * compares a fresh command-only replay that never sees that save. The second
 * player is idle by design, to isolate the entire economic arc from combat.
 */
import { createServer } from "vite";
import { readFileSync, writeFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { join } from "node:path";
import { tmpdir } from "node:os";

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
});
const load = (path) => vite.ssrLoadModule("/src/sim/" + path + ".ts");
const { DataRegistry, DATA_FILE_NAMES } = await load("data/registry");
const { defaultSkirmishLobbyConfig } = await load("serialization/lobbySettings");
const { createDawnRuntime, stepDawnRuntime, restoreDawnGame, saveHistory } = await load("simWorker");
const { getPlayerStock, enqueueCommand, serializeSimWorld } = await load("worldState");
const { canAgeUp, countBuildingsOfAge } = await load("systems/ageUp");
const { validateBuildingPlacement } = await load("world/placement");
const { siteCivilianCap } = await load("systems/gather");
const { duelFingerprint } = await load("serialization/duelTape");
const { canAfford } = await load("world/session");
const { encodeReplay, decodeReplay, playReplay } = await load("serialization/replay");
await vite.close();
const registry = DataRegistry.fromBundle(
  Object.fromEntries(
    DATA_FILE_NAMES.map((name) => [name.slice(0, -5), JSON.parse(readFileSync("data/" + name, "utf8"))]),
  ),
);
const seed = 1,
  lobby = defaultSkirmishLobbyConfig(registry, seed);
Object.assign(lobby, {
  mapTypeId: "river_valley",
  mapSizeId: "tiny",
  gameModeId: "standard",
  startAge: 1,
  endAge: 18,
});
const make = () => createDawnRuntime(registry, seed, 2, { lobby });
let rt = make(),
  eco = rt.economy,
  w = rt.world,
  b = w.buildings,
  e = w.entities,
  s = w.resourceSites;
const sites = () => Array.from({ length: s.count }, (_, i) => i).filter((i) => s.alive[i] && s.remaining[i] > 0);
const workers = () =>
  Array.from({ length: e.count }, (_, i) => i).filter(
    (i) => e.alive[i] && e.owner[i] == 0 && registry.units[e.typeIndex[i]].id == "civilian",
  );
const owned = () => Array.from({ length: b.count }, (_, i) => i).filter((i) => b.alive[i] && b.owner[i] == 0);
const home = owned()[0],
  hx = b.tileX[home] + 2,
  hy = b.tileY[home] + 2;
const dist = (x, y) => Math.hypot(x - hx, y - hy);
const stock = () => Array.from({ length: 6 }, (_, i) => getPlayerStock(w, 0, i));
assert.equal(workers().length, 6);
console.log("Opening stocks", stock());
// Research prerequisites. Stellar has no new buildings so its two
// prerequisite structures are actual, paid Orbital buildings.
const known = [
  "",
  "dwelling",
  "stone_wall",
  "corral_stables",
  "guard_tower",
  "field_clinic",
  "citadel_fort",
  "cannon_tower",
  "star_fort",
  "concrete_wall",
  "power_plant",
  "radar_array",
  "missile_tower",
  "energy_wall",
  "future_fortress",
  "laser_tower",
  "shield_anchor",
  "shield_anchor",
  "wonder_singularity_core",
];
const orders = [],
  logs = [],
  start = performance.now(),
  out = process.argv[2] || join(tmpdir(), "long-march");
const order = (cmd) => {
  let o = { ...cmd, playerId: 0, tick: w.tick };
  if (!enqueueCommand(w, o).ok) throw Error("command rejected " + JSON.stringify(o));
  orders.push(o);
};
const name = (slot) => registry.buildings[b.typeIndex[slot]].id;
let current = 0,
  lastBuild = 0,
  lastProgress = 0,
  stuck = 0,
  restored = false,
  saveTick = 0;
function count(id) {
  return owned().filter((i) => name(i) === id && eco.buildingComplete[i]).length;
}
const land = [];
for (let y = 3; y < rt.mapHeight - 5; y++)
  for (let x = 3; x < rt.mapWidth - 5; x++) if (dist(x, y) < 31) land.push({ x, y });
land.sort((a, b) => dist(a.x, a.y) - dist(b.x, b.y));
function place(id) {
  const [fw, fh] = registry.buildingsById.get(id).footprint.split("x").map(Number);
  const spots = land.filter(({ x, y }) => {
    if (!validateBuildingPlacement(eco, 0, id, x, y).ok) return false;
    for (let a = y - 1; a <= y + fh; a++)
      for (let c = x - 1; c <= x + fw; c++) if (eco.map.occupied[a * rt.mapWidth + c]) return false;
    return true;
  });
  if (!spots.length) {
    return land.find(({ x, y }) => validateBuildingPlacement(eco, 0, id, x, y).ok);
  }
  if (id === "granary_silo") {
    const spots2 = spots.filter(({ x, y }) => {
      for (let a = y - 4; a <= y + 5; a++)
        for (let c = x - 4; c <= x + 5; c++)
          if (eco.map.occupied[a * rt.mapWidth + c] || eco.map.tiles[a * rt.mapWidth + c] === 1) return false;
      return true;
    });
    if (spots2.length) return spots2[0];
  }
  return spots[0];
}
const jobs = [
  0, 0, 2, 1, 3, 2, 0, 5, 4, 0, 2, 1, 5, 4, 3, 0, 2, 1, 5, 4, 3, 0, 2, 0, 1, 5, 4, 3, 0, 5, 4, 2, 1, 3, 0, 5, 4, 0,
  2, 1, 3, 5, 4, 5, 1, 0, 3, 2, 4, 5, 1, 3, 0, 5, 4, 2, 5, 4, 1, 0, 3, 5, 4, 0, 5, 4, 1, 0, 5, 4, 0, 3, 5, 2, 1, 0,
  4, 5,
];
function play() {
  const age = w.players.age[0],
    civs = workers(),
    pop = civs.length,
    st = stock(),
    queue = eco.queues[home],
    ids = owned();
  const pending = ids.find((i) => !eco.buildingComplete[i]);
  const why = canAgeUp(eco, 0, home);
  if (age !== current || w.tick % 12000 === 0) {
    const log = {
      age,
      tick: w.tick,
      pop,
      stock: st,
      actual: ids.length,
      farm: count("farm_plot"),
      time: Math.round((performance.now() - start) * 0.001),
      pending: pending === undefined ? "" : name(pending) + " " + b.buildProgress[pending],
      ready: why.reason || "yes",
      jobs: Array.from(
        { length: 6 },
        (_, r) => civs.filter((i) => s.resourceIndex[eco.assignedSite[i]] === r).length,
      ),
      hash: duelFingerprint(w).toString(),
    };
    console.log(JSON.stringify(log));
    logs.push(log);
    current = age;
  }
  if (age === 9 && !restored && queue[0]?.kind === "age" && queue[0].remainingFx < 50 * 65536) {
    const next = make();
    saveTick = w.tick;
    restoreDawnGame(next, serializeSimWorld(w), structuredClone(saveHistory(rt)));
    rt = next;
    eco = rt.economy;
    w = rt.world;
    b = w.buildings;
    e = w.entities;
    s = w.resourceSites;
    restored = true;
    console.log("restore", w.tick, eco.queues[home][0]);
    return;
  }
  let target;
  if (pop >= 19 && w.players.popCap[0] < jobs.length && w.players.popCap[0] - pop < 7) target = "dwelling";
  else if (pop >= 17 && count("granary_silo") < 1) target = "granary_silo";
  else if (count("granary_silo") && count("farm_plot") < Math.min(Math.floor(pop / 5), count("granary_silo") * 7))
    target = "farm_plot";
  else if (count("farm_plot") >= 7 && count("granary_silo") < 3 && pop >= count("granary_silo") * 30)
    target = "granary_silo";
  else if (
    (age === 18 && !count(known[18])) ||
    (age < 18 && countBuildingsOfAge(eco, 0, age === 17 ? 16 : age) < 2)
  )
    target = known[age];
  const canBuild = target && canAfford(eco, 0, registry.buildingsById.get(target).cost);
  let builders = [];
  if (pending !== undefined) {
    if (lastProgress === b.buildProgress[pending]) stuck++;
    else stuck = 0;
    lastProgress = b.buildProgress[pending];
    if (stuck > 10 || !civs.some((i) => eco.buildTarget[i] === pending)) {
      builders = civs.slice(-Math.min(5 + Math.floor(stuck / 10), civs.length));
      order({ type: "repair", buildingSlot: pending, entityIds: builders });
    }
  } else if (canBuild) {
    const pt = place(target);
    if (pt) {
      builders = civs
        .slice()
        .sort(
          (i, j) =>
            Math.hypot(e.posX[i] / 65536 - pt.x, e.posY[i] / 65536 - pt.y) -
            Math.hypot(e.posX[j] / 65536 - pt.x, e.posY[j] / 65536 - pt.y),
        )
        .slice(0, Math.min(5, Math.ceil(pop * 0.35)));
      order({ type: "build", buildingId: target, x: pt.x * 65536, y: pt.y * 65536, entityIds: builders });
      lastBuild = w.tick;
    } else if (w.tick % 2000 === 0) console.log("no space", target);
  }
  if (!queue.length && w.tick !== lastBuild) {
    if (why.ok && (pop >= 15 || age > 1)) order({ type: "ageUp", buildingSlot: home });
    else if (pop < jobs.length && pop < w.players.popCap[0] && st[0] >= 50)
      order({ type: "train", buildingSlot: home, unitId: "civilian" });
  }
  const available = sites().sort((i, j) => dist(s.tileX[i], s.tileY[i]) - dist(s.tileX[j], s.tileY[j])),
    busy = Array.from(s.gatherers.subarray(0, s.count));
  for (const [n, i] of civs.entries()) {
    if (builders.includes(i) || e.orderType[i] !== 0) continue;
    const r = jobs[n];
    const v = available.find(
      (j) =>
        s.resourceIndex[j] === r &&
        busy[j] < Math.min(r === 2 ? 4 : 100, siteCivilianCap(eco, j)) &&
        (eco.siteOwnerFarm[j] < 0 || eco.buildingComplete[eco.siteOwnerFarm[j]]),
    );
    if (v !== undefined) {
      busy[v]++;
      order({ type: "gather", siteId: v, entityIds: [i] });
    }
  }
}
for (let n = 0; n < 300000 && w.match.winner < 0; n++) {
  // The player acts no more often than once per four simulation seconds.
  if (n % 80 === 0) play();
  stepDawnRuntime(rt, "none");
}

const header = {
  seed,
  playerCount: 2,
  mapTypeId: lobby.mapTypeId,
  mapSizeId: lobby.mapSizeId,
  popCap: w.match.lobbyPopCap,
  durationTicks: w.tick,
  lobby,
};
const bytes = encodeReplay({ header, commands: orders });
writeFileSync(out + ".lmrp", new Uint8Array(bytes));
const result = {
  logs,
  saveTick,
  commands: orders.length,
  bytes: bytes.byteLength,
  tick: w.tick,
  winner: w.match.winner,
  hash: duelFingerprint(w),
  stocks: stock(),
};
writeFileSync(out + ".json", JSON.stringify(result, null, 2));
assert.equal(restored, true);
assert.equal(w.match.winner, 0);
assert.equal(w.players.age[0], 18);
assert.equal(count("wonder_singularity_core"), 1);
assert.deepEqual(
  [...new Set(logs.map((l) => l.age))],
  Array.from({ length: 18 }, (_, i) => i + 1),
);
console.log("Playing the original orders from tick zero", result.tick, result.hash);
const direct = playReplay(registry, decodeReplay(bytes));
assert.equal(direct.ticks, result.tick);
assert.equal(direct.world.match.winner, result.winner);
assert.equal(direct.hash.toString(), result.hash);
console.log("Verified", result.tick, result.winner, result.hash, bytes.byteLength + " bytes");
