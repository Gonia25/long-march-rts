/**
 * Opt-in simulation, serialization and snapshot workload. From the repo
 * root after npm ci, run node tools/verify-population.mjs 1200 30.
 *
 * This intentionally stages forces and housing. It does not represent an
 * organic build-up, rendering performance, AI cost or a device benchmark.
 * Use a separate process per size to avoid sharing warmed code and caches.
 */
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { createServer } from "vite";

const cap = Number(process.argv[2] ?? 1200);
const ticks = Number(process.argv[3] ?? 30);
assert.ok([200, 600, 1200].includes(cap), "Choose 200, 600 or 1200 population per seat");
assert.ok(Number.isInteger(ticks) && ticks > 5, "More than five ticks are required");

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
});
const load = path => vite.ssrLoadModule("/src/" + path + ".ts");

try {
  const { DATA_FILE_NAMES, DataRegistry } = await load("sim/data/registry");
  const { createDawnRuntime, encodeLmr1Snapshot, stepDawnRuntime, saveHistory, restoreDawnGame } = await load("sim/simWorker");
  const { computeSimStateHash64, serializeSimWorld, spawnEntity, spawnBuilding, enqueueCommand } = await load("sim/worldState");
  const { defaultSkirmishLobbyConfig } = await load("sim/serialization/lobbySettings");
  const { completeBuilding } = await load("sim/world/placement");
  const { markOccupiedRect, Terrain } = await load("sim/world/tileMap");
  const { eraColumns } = await load("sim/world/eraColumns");
  const { decodeRenderSnapshot } = await load("render/snapshot");
  const registry = DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name => [
    name.slice(0, -5), JSON.parse(readFileSync("data/" + name, "utf8")),
  ])));
  const seed = 12345, seats = 8;
  const lobby = defaultSkirmishLobbyConfig(registry, seed);
  Object.assign(lobby, {
    populationCap: cap, mapTypeId: "river_valley", mapSizeId: "huge",
    gameModeId: "deathmatch", startAge: 1, endAge: 18,
  });
  for (const seat of lobby.slots) {
    seat.occupied = true;
    seat.kind = seat.slot === 0 ? "human" : "ai";
    seat.team = 1 + seat.slot % 2;
    seat.stance = seat.slot % 2 ? "Enemy" : "Ally";
  }
  const fresh = () => createDawnRuntime(registry, seed, seats, { lobby });
  const game = fresh();
  const { world: w, mapWidth: width, mapHeight: height } = game;
  const { entities: e, match, players } = w;
  const reserved = new Uint8Array(width * height);
  const land = (x, y) => x >= 0 && y >= 0 && x < width && y < height &&
    match.tiles[y * width + x] === Terrain.Grass && !match.occupied[y * width + x] && !reserved[y * width + x];
  const alive = table => table.alive.reduce((sum, n) => sum + n, 0);
  for (let i = 0; i < e.count; i++) {
    if (e.alive[i]) reserved[(e.posY[i] >> 16) * width + (e.posX[i] >> 16)] = 1;
  }

  // Build complete dwellings on open 2x2 patches, with the same spread at
  // every run. Neither popCap nor the entity pool is changed by the tool.
  const house = registry.buildings.findIndex(def => def.id === "dwelling");
  let cell = 0;
  for (let owner = 0; owner < seats; owner++) {
    while (players.popCap[owner] < cap) {
      let built = false;
      for (let j = 0; j < reserved.length; j++) {
        cell = (cell + 1093) % reserved.length;
        const x = cell % width, y = Math.floor(cell / width);
        if (!land(x, y) || !land(x + 1, y) || !land(x, y + 1) || !land(x + 1, y + 1)) continue;
        const id = spawnBuilding(w, {
          owner, typeIndex: house, tileX: x, tileY: y, hp: registry.buildings[house].hp,
        });
        assert.ok(id >= 0, "No building slot for housing");
        completeBuilding(game.economy, id);
        markOccupiedRect(game.economy.map, x, y, 2, 2, 1);
        built = true;
        break;
      }
      assert.ok(built, "No space for housing");
    }
  }

  // Alternate dense placements around the center with a spread across the
  // entire map. Every unit uses one population and a unique open cell.
  const kind = ["clubman", "rock_slinger", "clubman", "civilian", "trail_scout", "clubman", "civilian"]
    .map(name => registry.units.findIndex(def => def.id === name));
  const cells = [];
  for (let y = 6; y < height - 6; y++) {
    for (let x = 6; x < width - 6; x++) {
      if (land(x, y)) cells.push({ x, y, d: (x - width / 2) ** 2 + (y - height / 2) ** 2 });
    }
  }
  cells.sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x);
  let dense = 0, spread = 0;
  const added = [];
  const fx = n => Math.round(n * 65536);
  for (let turn = 0; turn < cap; turn++) {
    for (let owner = 0; owner < seats; owner++) {
      if (players.pop[owner] >= cap) continue;
      let chosen;
      for (let j = 0; j < cells.length; j++) {
        const point = cells[turn % 2 ? (spread++ * 173) % cells.length : dense++];
        if (!point) break;
        if (land(point.x, point.y)) { chosen = point; break; }
      }
      assert.ok(chosen, "No open cells remaining");
      const { x, y } = chosen;
      reserved[y * width + x] = 1;
      const typeIndex = kind[(owner + turn) % kind.length], unit = registry.units[typeIndex];
      assert.equal(unit.pop, 1);
      const id = spawnEntity(w, {
        owner, typeIndex, x: fx(x + 0.5), y: fx(y + 0.5), kind: 0, hp: unit.hp, facing: fx(owner % 2 ? Math.PI : 0),
      });
      assert.ok(id >= 0, "Slot exhaustion at " + e.count);
      players.pop[owner] += unit.pop;
      added.push({ id, owner, x, y });
    }
  }
  game.session.grid.syncFromTileMap(game.economy.map);
  game.lastHp.set(e.hp);
  let orders = 0;
  for (let i = 0; i < added.length; i += 17) {
    const a = added[i];
    for (let k = 1; k <= 40; k++) {
      const b = added[i + k];
      if (!b || a.owner % 2 === b.owner % 2 || Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 6) continue;
      assert.ok(enqueueCommand(w, {
        tick: 0, playerId: a.owner, type: "attack", targetKind: "unit", targetId: b.id, entityIds: [a.id],
      }).ok);
      orders++;
      break;
    }
  }

  const save = serializeSimWorld(w), history = saveHistory(game), render = encodeLmr1Snapshot(w, 0);
  const hash = world => String(computeSimStateHash64(world));
  const bytes = groups => groups.flatMap(table => Object.values(table))
    .reduce((total, col) => total + (ArrayBuffer.isView(col) ? col.byteLength : 0), 0);
  const summary = {
    seed, cap, age: 1, teams: 2, ai: "none", map: [width, height], orders, players: Array.from(players.pop),
    slots: e.capacity, alive: alive(e), buildings: alive(w.buildings), resources: alive(w.resourceSites),
    columnBytes: bytes([e, w.buildings, w.resourceSites, players, match]),
    initialDetachedBytes: bytes(Object.values(eraColumns(w))),
    binaryBytes: save.byteLength, snapshotBytes: render.byteLength,
    decoded: decodeRenderSnapshot(render).entities.length, firstHash: hash(w),
  };
  console.log(JSON.stringify(summary));
  assert.equal(summary.alive, cap * seats);
  assert.equal(summary.decoded, summary.alive);
  const sim = [], encode = [], decode = [], checkpoints = new Map();
  for (let i = 1; i <= ticks; i++) {
    const start = performance.now();
    stepDawnRuntime(game, "none");
    const stepped = performance.now();
    const view = encodeLmr1Snapshot(w, 0);
    const encoded = performance.now();
    const result = decodeRenderSnapshot(view);
    const end = performance.now();
    assert.equal(result.entities.length, alive(e));
    sim.push(stepped - start);
    encode.push(encoded - stepped);
    decode.push(end - encoded);
    if (i % 10 === 0 || i === ticks) {
      checkpoints.set(i, hash(w));
      console.log(JSON.stringify({ tick: i, entities: result.entities.length, hash: checkpoints.get(i) }));
    }
  }
  const stats = samples => {
    const x = samples.slice().sort((a, b) => a - b);
    const percentile = p => x[Math.ceil(x.length * p) - 1];
    return { n: x.length, mean: x.reduce((a, b) => a + b, 0) / x.length, p50: percentile(0.5), p95: percentile(0.95) };
  };
  console.log(JSON.stringify({
    detachedEraBytes: bytes(Object.values(eraColumns(w))),
    tickMs: stats(sim), warmedTickMs: stats(sim.slice(5)), initialTick: sim[0],
    encodeMs: stats(encode), decodeMs: stats(decode),
  }));
  const restored = fresh();
  restoreDawnGame(restored, save, history);
  assert.equal(hash(restored.world), summary.firstHash);
  for (let i = 1; i <= ticks; i++) {
    stepDawnRuntime(restored, "none");
    if (checkpoints.has(i)) assert.equal(hash(restored.world), checkpoints.get(i), "Reload drift at tick " + i);
  }
  console.log("All reload fingerprints match.");
} finally {
  await vite.close();
}
