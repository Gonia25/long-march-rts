/** Regenerate and verify from the repo root with node_modules/.bin/vite-node --script tests/sim/battle_example.ts */
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { ORDER_HOLD } from "../../src/sim/pathing/session";
import { DuelCapture, DuelReader, duelFingerprint, readDuel } from "../../src/sim/serialization/duelTape";
import { compactLobby } from "../../src/sim/serialization/lobbySettings";
import { getLobbyMatch } from "../../src/sim/serialization/matchRules";
import {
  AudioEventCode, createDawnRuntime, encodeFogPlane, restoreDawnGame, saveHistory, stepDawnRuntime,
} from "../../src/sim/simWorker";
import { SIM_TICK_HZ } from "../../src/sim/world/clock";
import type { MatchHistory } from "../../src/sim/world/playerLedger";
import { ObservedTiles } from "../../src/sim/world/siteDisplay";
import { enqueueCommand, serializeSimWorld } from "../../src/sim/worldState";
import { hearthDuel } from "../../src/ui/screens/hearthDuel";

const registry = DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name => [
  name.slice(0, -5), JSON.parse(readFileSync("data/" + name, "utf8")),
])) as unknown as DataBundleInput);
const lobby = compactLobby(hearthDuel(registry, {
  player: "civ_valen", opponent: "civ_khorvath", seed: 1, difficulty: "Normal (1.0x Fair)", map: "river_valley",
}));
const start = () => createDawnRuntime(registry, 1, 2, { lobby });
const base64 = (bytes: ArrayBuffer) => Buffer.from(bytes).toString("base64");
const decode = (text: string) => Uint8Array.from(Buffer.from(text, "base64")).buffer;
const game = start(), w = game.world, observed = new ObservedTiles(w.match);
const capture = DuelCapture.begin(getLobbyMatch(w)?.config, 0)!;
const at = 273 * SIM_TICK_HZ;
const expected = "11729040168175928882";

function snapshot() {
  const all: number[] = [], slingers: number[] = [], melee: number[] = [];
  const e = w.entities;
  for (let id = 0; id < e.count; id++) {
    if (!e.alive[id] || e.owner[id] !== 0) continue;
    const unit = registry.units[e.typeIndex[id]!]!;
    if (unit.id === "civilian" || !unit.attack) continue;
    const dx = (e.posX[id]! >> 16) - 69, dy = (e.posY[id]! >> 16) - 60;
    if (dx * dx + dy * dy > 12 ** 2) continue;
    all.push(id);
    (unit.id === "rock_slinger" ? slingers : melee).push(id);
  }
  const history = saveHistory(game, observed);
  assert(!history.recording && history.populationHistory?.every(row => row.length === 273));
  const frame = { binary: base64(serializeSimWorld(w)),
    history: { ...history, tiles: Array.from(history.tiles!), occupied: Array.from(history.occupied!) },
    groups: [all, slingers, melee] };
  return gzipSync(JSON.stringify(frame), { level: 9 }).toString("base64");
}

let checkpoint = "";
while (w.match.winner < 0 && w.tick < 600 * SIM_TICK_HZ) {
  stepDawnRuntime(game, "all", "normal", capture.capture);
  if (!capture.firstClash && game.pendingEvents.includes(AudioEventCode.AlertPing)) capture.firstClash = w.tick;
  if (w.tick % 4 === 0) observed.changes(w.match, new Uint8Array(encodeFogPlane(game, 0)));
  if (w.tick === at) {
    assert.equal(duelFingerprint(w), expected);
    checkpoint = snapshot();
  }
}
const finalState = duelFingerprint(w);
assert.equal(finalState, "14879139127015413077");
const tape = capture.serialize(w.tick, finalState)!;
const example = { format: tape.format, bytes: base64(tape.bytes), firstClash: capture.firstClash,
  late: tape.late, finalState, checkpoint, at };

// Verify the compressed payload in a cold session, including its fog memory.
const frame = JSON.parse(gunzipSync(Buffer.from(checkpoint, "base64")).toString()) as {
  binary: string; history: Omit<MatchHistory, "tiles" | "occupied"> & { tiles: number[]; occupied: number[] };
  groups: number[][];
};
function resume() {
  const restored = start();
  const memory = { tiles: Uint8Array.from(frame.history.tiles), occupied: Uint8Array.from(frame.history.occupied) };
  const history = { ...frame.history, ...memory };
  restoreDawnGame(restored, decode(frame.binary), history);
  assert.equal(duelFingerprint(restored.world), expected);
  assert.deepEqual(saveHistory(restored, new ObservedTiles(memory)), history);
  return restored;
}

const replay = readDuel({ ...example, bytes: decode(example.bytes) });
const reader = new DuelReader(replay, example.late);
let view = start();
for (let t = 0; t < replay.header.durationTicks; t++) {
  if (t === at) {
    assert.equal(duelFingerprint(view.world), expected);
    view = resume();
  }
  reader.enqueue(view.world);
  stepDawnRuntime(view, "none");
}
assert.equal(duelFingerprint(view.world), finalState);
assert.equal(view.world.match.winner, 0);

// A human takes over Valen. Only Khorvath should issue autonomous orders.
const live = resume(), ids = frame.groups[0]!;
const hold = { type: "holdPosition" as const, playerId: 0, tick: at, entityIds: ids };
assert(enqueueCommand(live.world, hold).ok);
let responses = 0;
for (let i = 0; i < 30 * SIM_TICK_HZ; i++) {
  stepDawnRuntime(live, "opponent", "normal", world => {
    for (const command of world.commandQueue.commands) {
      if (command.playerId === 1) responses++;
      else assert.equal(command, hold);
    }
  });
  if (!i) assert(ids.every(id => live.world.entities.orderType[id] === ORDER_HOLD));
}
assert(responses > 0);
writeFileSync("src/ui/riverBattle.json", JSON.stringify(example) + "\n");
console.log({ at, expected, finalState, duration: w.tick, groups: frame.groups, responses });
