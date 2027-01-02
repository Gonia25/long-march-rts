import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromInt as fx } from "../../src/sim/math/fixed";
import { spawnCatalogUnit } from "../../src/sim/pathing";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { decodeReplay, encodeReplay, playReplay, recordHeadlessMatch } from "../../src/sim/serialization/replay";
import { createDawnRuntime, restoreDawnGame, saveHistory, stepDawnRuntime } from "../../src/sim/simWorker";
import { computeSimStateHash64, enqueueCommand, serializeSimWorld } from "../../src/sim/worldState";

const registry = DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name => [
  name.slice(0, -5), JSON.parse(readFileSync("data/" + name, "utf8")),
])) as unknown as DataBundleInput);

function setup(seed: number) {
  const lobby = defaultSkirmishLobbyConfig(registry, seed);
  lobby.mapTypeId = "archipelago";
  lobby.mapSizeId = "tiny";
  lobby.endAge = 1;
  lobby.slots[0]!.civId = "civ_redmarch";
  lobby.slots[1]!.civId = "civ_kemet";
  return lobby;
}

describe("Hearth continuation", () => {
  it("rejects damaged saves before mutating any part of the current match", () => {
    const current = createDawnRuntime(registry, 1, 2, { lobby: setup(1) });
    const incoming = createDawnRuntime(registry, 2, 2, { lobby: setup(2) });
    for (let t = 0; t < 12; t++) stepDawnRuntime(current, "all");
    const saved = serializeSimWorld(incoming.world);
    const original = serializeSimWorld(current.world);
    const corrupt = (where: number) => {
      const bad = saved.slice(0);
      new DataView(bad).setUint32(where, 0x7fffffff, true);
      return bad;
    };
    const m = incoming.world.match;
    const supportBytes = [m.healFracFx, m.heroHitCount, m.heroFirstStrike,
      m.heroShieldHp, m.armorCrackTicks, m.hpBonusApplied].reduce((n, a) => n + a.byteLength, 0);
    const countOffset = saved.byteLength - supportBytes - 4;
    const history = saveHistory(incoming);
    expect(() => restoreDawnGame(current, saved, { ...history, timeline: [NaN] })).toThrow("Invalid match history");
    expect(Buffer.from(serializeSimWorld(current.world)).equals(Buffer.from(original))).toBe(true);
    m.slingImpacts.push({ due: 2, owner: 0, target: 9999, damage: 5, building: false });
    const badProjectile = serializeSimWorld(incoming.world);
    m.slingImpacts.length = 0;
    enqueueCommand(incoming.world, { type: "move", tick: 20, playerId: 0, entityIds: [9_999], x: 0, y: 0 });
    for (const bad of [saved.slice(0, 46), saved.slice(0, -1), saved.slice(0, 1234),
      corrupt(16), corrupt(20), corrupt(24), corrupt(48), corrupt(countOffset), badProjectile, serializeSimWorld(incoming.world)]) {
      expect(() => restoreDawnGame(current, bad)).toThrow();
      expect(Buffer.from(serializeSimWorld(current.world)).equals(Buffer.from(original))).toBe(true);
    }
    const clean = createDawnRuntime(registry, 1, 2, { lobby: setup(1) });
    restoreDawnGame(clean, original);
    for (let t = 0; t < 40; t++) for (const rt of [current, clean]) stepDawnRuntime(rt, "all");
    expect(computeSimStateHash64(current.world)).toBe(computeSimStateHash64(clean.world));
  });

  it("reads legacy LMS1 saves with either optional trailer missing", () => {
    const rt = createDawnRuntime(registry, 1, 2, { lobby: setup(1) });
    const { world: w } = rt, m = w.match;
    const supportBytes = [m.healFracFx, m.heroHitCount, m.heroFirstStrike,
      m.heroShieldHp, m.armorCrackTicks, m.hpBonusApplied].reduce((n, a) => n + a.byteLength, 0);
    const formationBytes = m.rallyX.byteLength + m.rallyY.byteLength + m.formationCell.byteLength;
    m.rallyX[0] = fx(24);
    m.heroShieldHp[0] = 15;
    m.slingImpacts.push({ due: 2, owner: 1, target: -1, damage: 5, building: false });
    const saved = serializeSimWorld(w);
    restoreDawnGame(rt, saved.slice(0, -supportBytes));
    expect(m.rallyX[0]).toBe(fx(24));
    expect(m.heroShieldHp[0]).toBe(0);
    expect(m.slingImpacts).toHaveLength(1);
    restoreDawnGame(rt, saved.slice(0, -supportBytes - formationBytes - 24));
    expect(m.rallyX[0]).toBe(-1);
    expect(m.slingImpacts).toHaveLength(0);
    expect(w.players.count).toBe(2);
  });

  it("resumes a battle with a flying stone, two healers and a future move on the same tick", () => {
    const make = () => createDawnRuntime(registry, 1, 2, { lobby: setup(1) });
    const live = make(), resumed = make();
    const { world: w, session } = live;
    const add = (contentId: string, owner: number, x: number, y: number) =>
      spawnCatalogUnit(session, { contentId, owner, x: fx(x), y: fx(y) });
    // Clear just the combat patch to avoid making this test depend on terrain generation.
    for (let y = 31; y <= 51; y++) for (let x = 28; x <= 56; x++) {
      const i = session.grid.index(x, y);
      w.match.tiles[i] = w.match.occupied[i] = w.match.elevation[i] = session.grid.manualBlocked[i] = 0;
    }
    const squad = [add("clubman", 0, 38, 40), add("clubman", 0, 38, 41), add("rock_slinger", 0, 36, 40)];
    add("hearth_shaman", 0, 34, 41);
    add("hearth_shaman", 0, 34, 40);
    for (const id of squad.slice(0, 2)) w.entities.hp[id] = 50;
    add("clubman", 1, 41, 40);
    add("rock_slinger", 1, 43, 41);
    add("hearth_shaman", 1, 48, 41);
    enqueueCommand(w, { type: "attackMove", playerId: 0, tick: 0, entityIds: squad, x: fx(50), y: fx(40) });
    enqueueCommand(w, { type: "move", playerId: 0, tick: 100, entityIds: squad, x: fx(30), y: fx(39) });
    stepDawnRuntime(live, "all");
    expect(w.match.slingImpacts.length).toBeGreaterThan(0);
    expect(w.match.healFracFx[squad[0]!]).not.toBe(0);
    expect(w.match.healFracFx[squad[1]!]).not.toBe(0);
    restoreDawnGame(resumed, serializeSimWorld(w), saveHistory(live));
    for (let t = 0; t < 220; t++) {
      stepDawnRuntime(live, "all");
      stepDawnRuntime(resumed, "all");
      if (t % 20 === 0) {
        expect(Buffer.from(serializeSimWorld(resumed.world)).equals(Buffer.from(serializeSimWorld(w)))).toBe(true);
      }
    }
    expect(computeSimStateHash64(resumed.world)).toBe(computeSimStateHash64(w));
    expect(saveHistory(resumed)).toEqual(saveHistory(live));
  });

  it("records the actual lobby and reconstructs its map crossings and faction stats on playback", () => {
    const lobby = setup(1);
    const recorded = recordHeadlessMatch(registry, 1, 18, { lobby });
    const decoded = decodeReplay(recorded.bytes);
    expect(decoded.header.lobby?.endAge).toBe(1);
    expect(decoded.header.lobby?.slots.map(slot => slot.civId)).toEqual(["civ_redmarch", "civ_kemet"]);
    const played = playReplay(registry, decoded);
    expect(played.hash).toBe(recorded.hash);
    expect(played.world.buildings.hpMax[1]).toBe(registry.buildingsById.get("home_base")!.hp * 1.25);
  });

  it.each([1, 2] as const)("counts occupied seats and preserves the layout %i in replay headers, including the original open-seat lobby", (layout) => {
    const lobby = setup(1);
    lobby.mapLayoutVersion = layout;
    delete lobby.gameplayRulesVersion;delete lobby.homeOrdersVersion; // Historical v2/v3 wire fixture.
    const header = { seed: 1, playerCount: 2, mapTypeId: "archipelago", mapSizeId: "tiny",
      popCap: lobby.populationCap, durationTicks: 1, lobby };
    expect(lobby.slots.length).toBeGreaterThan(header.playerCount);
    const replay = { header, commands: [] };
    const bytes = encodeReplay(replay);
    expect(new DataView(bytes).getUint16(4, true)).toBe(layout === 2 ? 3 : 2);
    expect(decodeReplay(bytes)).toEqual({ ...replay, header: {
      ...header, ...(layout === 2 ? { mapLayoutVersion: 2 } : {}),
    } });
    lobby.slots[1]!.occupied = false;
    expect(() => decodeReplay(encodeReplay(replay))).toThrow("Invalid replay lobby");
    lobby.slots[1]!.occupied = true;
    lobby.gameModeId = "é".repeat(33_000);
    expect(() => encodeReplay(replay)).toThrow("String too large");
  });

  it.each([255, 256, 600])("keeps all %i selected units in one replay order", size => {
    const header = { seed: 1, playerCount: 2, mapTypeId: "river_valley", mapSizeId: "tiny", popCap: 600, durationTicks: 1 };
    const entityIds = Array.from({ length: size }, (_, id) => id);
    const replay = { header, commands: [{ type: "move" as const, tick: 0, playerId: 0, entityIds, x: fx(55), y: fx(40) }] };
    const bytes = encodeReplay(replay);
    expect(new DataView(bytes).getUint16(4, true)).toBe(size > 255 ? 2 : 1);
    expect(decodeReplay(bytes)).toEqual(replay);
  });
});
