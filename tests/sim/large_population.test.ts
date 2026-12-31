import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { decodeCommandBatch, encodeCommandBatch } from "../../src/sim/net/codec";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { decodeReplay, encodeReplay } from "../../src/sim/serialization/replay";
import { restoreWorldFromJson, saveWorldJson } from "../../src/sim/serialization/saveLoad";
import { createDawnRuntime, encodeLmr1Snapshot, restoreDawnGame, saveHistory } from "../../src/sim/simWorker";
import { applyQueuedCommands } from "../../src/sim/systems/attackMove";
import { enqueueTrain, stepProduction } from "../../src/sim/systems/production";
import { attachAntiquity } from "../../src/sim/systems/morale";
import { getFutureEra } from "../../src/sim/systems/futureTech";
import { bindModernSim } from "../../src/sim/systems/powerGrid";
import {
  computeSimStateHash64, createSimWorld, deserializeSimWorld, despawnEntity, enqueueCommand,
  MAX_PLAYERS, MAX_UNIT_SLOTS, serializeSimWorld, SIM_WORLD_CAPACITY, spawnEntity, unitCapacity,
} from "../../src/sim/worldState";
import { decodeRenderSnapshot, encodeDecodedSnapshot } from "../../src/render/snapshot";
import { fxFromInt as fx } from "../../src/sim/math/fixed";

const registry = DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name => [
  name.slice(0, -5), JSON.parse(readFileSync("data/" + name, "utf8")),
])) as unknown as DataBundleInput);
const max = Math.max(...registry.modes.population_per_player_options);

function largeMatch() {
  const lobby = defaultSkirmishLobbyConfig(registry, 1974);
  lobby.mapSizeId = "huge";
  lobby.populationCap = max;
  for (const slot of lobby.slots) {
    slot.occupied = true;
    slot.kind = slot.slot ? "ai" : "human";
  }
  return createDawnRuntime(registry, lobby.seed, MAX_PLAYERS, { lobby });
}

describe("full lobby unit pools", () => {
  it("reserves against occupied seats, preserving the separate building budget", () => {
    expect(MAX_UNIT_SLOTS).toBe(MAX_PLAYERS * max);
    expect(Math.min(...[...registry.units, ...registry.mercenaries].map(unit => unit.pop))).toBe(1);
    for (let players = 1; players <= MAX_PLAYERS; players++) {
      for (const cap of registry.modes.population_per_player_options) {
        expect(unitCapacity(players, cap)).toBe(Math.max(SIM_WORLD_CAPACITY, players * cap));
      }
    }
    expect(createSimWorld({ seed: 1, playerCount: 8, populationCap: 200 }).entities.capacity).toBe(4096);
    expect(createSimWorld({ seed: 1, playerCount: 8, populationCap: 600 }).entities.capacity).toBe(4800);
  });

  it("preserves the original LMS1 payload and fingerprint even with eight players", () => {
    const world = createSimWorld({ seed: 249, playerCount: 8 });
    const id = spawnEntity(world, { owner: 7, typeIndex: 2, kind: 0, x: 41, y: 43, facing: 0, hp: 90 });
    enqueueCommand(world, { type: "stop", tick: 51, playerId: 7, entityIds: [id] });
    const saved = serializeSimWorld(world);
    // Measured on production 22cbeb9.
    expect(computeSimStateHash64(world)).toBe(14624826153161875159n);
    expect(new DataView(saved).getUint32(0, true)).toBe(0x4c4d5331);
    expect(saved.byteLength).toBe(1176066);
    const raw = createSimWorld({ seed: 0, playerCount: 2 });
    deserializeSimWorld(saved, raw);
    expect(raw.entities.capacity).toBe(MAX_UNIT_SLOTS);
    expect(Buffer.from(serializeSimWorld(raw)).equals(Buffer.from(saved))).toBe(true);
  });

  it("finishes the last home queue at 8 × 1200, then saves, streams and reuses high slots", () => {
    const rt = largeMatch();
    const { world: w, session, economy } = rt;
    const tinySave = serializeSimWorld(w);
    const tinyHistory = saveHistory(rt);
    expect(w.entities.capacity).toBe(MAX_UNIT_SLOTS);
    expect(w.buildings.capacity).toBe(SIM_WORLD_CAPACITY);
    expect(w.match.rallyX.length).toBe(SIM_WORLD_CAPACITY);
    expect(session.entityContentId).toHaveLength(MAX_UNIT_SLOTS);
    expect(attachAntiquity(w, registry).morale).toHaveLength(MAX_UNIT_SLOTS);
    expect(bindModernSim(economy).airHome).toHaveLength(MAX_UNIT_SLOTS);
    expect(getFutureEra(w).empCooldown).toHaveLength(MAX_UNIT_SLOTS);

    const typeIndex = registry.units.findIndex(unit => unit.id === "civilian");
    const recruit = { typeIndex, kind: 0, x: fx(21), y: fx(47), facing: 0, hp: registry.units[typeIndex]!.hp };
    const last = MAX_UNIT_SLOTS - 1;
    const owner = MAX_PLAYERS - 1;
    // Controlled housing and starting population. The final unit must pass
    // the real training, affordability and perimeter exit checks.
    for (let p = 0; p < MAX_PLAYERS; p++) {
      w.players.popCap[p] = max;
      for (let i = w.players.pop[p]!; i < max - Number(p === owner); i++) {
        if (spawnEntity(w, { ...recruit, owner: p }) < 0) throw new Error("Premature exhaustion");
        w.players.pop[p] = i + 1;
      }
    }
    expect(w.entities.count).toBe(last);
    const home = w.buildings.owner.findIndex(p => p === owner);
    expect(enqueueTrain(economy, owner, home, "civilian").ok).toBe(true);
    for (let i = 0; i < 1200 && economy.queues[home]!.length; i++) stepProduction(economy);
    expect(w.entities.count).toBe(MAX_UNIT_SLOTS);
    expect(w.players.pop.every(n => n === max)).toBe(true);
    expect(enqueueTrain(economy, owner, home, "civilian").reason).toBe("pop cap");
    expect(spawnEntity(w, { ...recruit, owner })).toBe(-1);

    const ids = Array.from({ length: max }, (_, i) => last - i);
    const command = { type: "attack" as const, tick: 1300, playerId: owner,
      entityIds: ids, targetId: 7500, targetKind: "unit" as const };
    const replay = { header: { seed: w.seed, playerCount: MAX_PLAYERS, mapTypeId: "river_valley",
      mapSizeId: "huge", popCap: max, durationTicks: 1400 }, commands: [command] };
    expect(decodeReplay(encodeReplay(replay))).toEqual(replay);
    expect(decodeCommandBatch(encodeCommandBatch([command]))).toEqual([command]);
    enqueueCommand(w, command);
    w.match.slingImpacts.push({ due: 500, owner: 1, target: last, building: false, damage: 5 });
    w.match.formationCell[last] = 47;
    w.match.heroShieldHp[last] = 63;
    w.match.lastCombatTick[last] = 5;
    economy.carryAmount[last] = 9;
    const packet = encodeLmr1Snapshot(w);
    const snapshot = decodeRenderSnapshot(packet);
    expect(snapshot.entities).toHaveLength(MAX_UNIT_SLOTS);
    expect(snapshot.entities.at(-1)).toMatchObject({ slot: last, owner, carryAmount: 9 });
    expect(Buffer.from(encodeDecodedSnapshot(snapshot)).equals(Buffer.from(packet))).toBe(true);
    const saved = serializeSimWorld(w);
    const history = saveHistory(rt);
    const hash = computeSimStateHash64(w);
    expect(new DataView(saved).getUint32(0, true)).toBe(0x4c4d5332);
    const raw = restoreWorldFromJson(saveWorldJson(w), registry);
    expect(computeSimStateHash64(raw)).toBe(hash);
    expect(raw.commandQueue.commands).toEqual([command]);

    const resumed = largeMatch();
    restoreDawnGame(resumed, saved, history);
    expect(computeSimStateHash64(resumed.world)).toBe(hash);
    expect(resumed.economy.carryAmount[last]).toBe(9);
    expect(resumed.session.lastCombatTick[last]).toBe(5);
    expect(resumed.world.match.heroShieldHp[last]).toBe(63);
    expect(resumed.session.entityContentId[last]).toBe("civilian");
    expect(() => restoreDawnGame(resumed, saved.slice(0, -1), history)).toThrow();
    expect(computeSimStateHash64(resumed.world)).toBe(hash);
    despawnEntity(w, last);
    // The old pending attack still selects this exact dead slot. Do not
    // assign it to a recruit until that delayed command has been consumed.
    expect(spawnEntity(w, { ...recruit, owner })).toBe(-1);
    w.tick = command.tick;
    applyQueuedCommands(w);
    expect(w.commandQueue.count).toBe(0);
    expect(spawnEntity(w, { ...recruit, owner })).toBe(last);
    expect(w.match.slingImpacts[0]!.target).toBe(-1);
    expect(w.match.formationCell[last]).toBe(-1);
    expect(w.match.heroShieldHp[last]).toBe(0);
    expect(w.match.lastCombatTick[last]).toBe(-1);
    expect(economy.carryAmount[last]).toBe(0);

    restoreDawnGame(resumed, tinySave, tinyHistory);
    expect(resumed.world.entities.alive[last]).toBe(0);
    expect(resumed.session.lastCombatTick[last]).toBe(-1);
    expect(resumed.world.match.heroShieldHp[last]).toBe(0);
    expect(resumed.economy.carryAmount[last]).toBe(0);
    expect(Buffer.from(serializeSimWorld(resumed.world)).equals(Buffer.from(tinySave))).toBe(true);
  });
});
