import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { FX_HALF, fxFromInt as fx } from "../../src/sim/math/fixed";
import { DuelCapture } from "../../src/sim/serialization/duelTape";
import {
  createDawnRuntime, finalReport, localMatchEnded, restoreDawnGame, saveHistory, stepDawnRuntime, type DawnRuntime,
} from "../../src/sim/simWorker";
import { SIM_TICK_HZ } from "../../src/sim/world/clock";
import {
  HEARTH_PROLOGUE, PROLOGUE_DEADLINE, PROLOGUE_RAIDS, PROLOGUE_WALLS, PROLOGUE_WATER, prologueLobby,
} from "../../src/sim/world/hearthPrologue";
import { playerReport } from "../../src/sim/world/playerLedger";
import { computeSimStateHash64, enqueueCommand, serializeSimWorld } from "../../src/sim/worldState";

const registry = DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name => [
  name.slice(0, -5), JSON.parse(readFileSync("data/" + name, "utf8")),
])) as unknown as DataBundleInput);

function start() {
  const lobby = prologueLobby(registry);
  return createDawnRuntime(registry, lobby.seed, 2, { lobby });
}

type Plan = "idle" | "camp" | "honours";

/** Reproducible, ordinary player orders on the fixed River Valley opening.
 * Site 28 is forage, 27 is water and 200 is a nearby tree. */
function defend({ world }: DawnRuntime, plan: Plan) {
  if (plan === "idle" || world.tick % SIM_TICK_HZ) return;
  const t = world.tick / SIM_TICK_HZ;
  const common = { tick: world.tick, playerId: 0 };
  const build = (buildingId: string, x: number, y: number, ...entityIds: number[]) =>
    enqueueCommand(world, { ...common, type: "build", x: fx(x), y: fx(y), buildingId, entityIds });
  const gather = (siteId: number, ...entityIds: number[]) =>
    enqueueCommand(world, { ...common, type: "gather", siteId, entityIds });
  if (t === 0) {
    build("war_camp", 29, 45, 0, 1, 2, 3);
    gather(28, 4);
    gather(27, 5);
  }
  if (t === 12) {
    gather(28, 0, 1);
    gather(200, 2, 3);
    enqueueCommand(world, { ...common, type: "rally", buildingSlot: 2, x: fx(35) + FX_HALF, y: fx(49) + FX_HALF });
  }
  if (plan === "honours") {
    if (t === 32) build("cartwright_pit", 27, 52, 3);
    if ([40, 52, 64].includes(t)) build("palisade_wall", 34, 46 + (t - 40) / 12, 2);
  }
  if (t % 15 === 10 && t <= (plan === "camp" ? 85 : 145)) {
    enqueueCommand(world, { ...common, type: "train", buildingSlot: 2, unitId: "clubman" });
  }
  if (t === 55 && plan === "honours") {
    enqueueCommand(world, { ...common, type: "train", buildingSlot: 3, unitId: "spiked_ram_cart" });
  }
}

async function play(game: DawnRuntime, plan: Plan, end = PROLOGUE_DEADLINE) {
  while (game.world.tick < end && !localMatchEnded(game.world)) {
    defend(game, plan);
    stepDawnRuntime(game, "opponent");
    if (game.world.tick % 600 === 0) await new Promise<void>(resolve => setImmediate(resolve));
  }
}

const status = (game: DawnRuntime) => playerReport(game.economy).prologue!;

describe("First Watch", () => {
  it("isolates the prologue from skirmishes, ordinary duel recordings and resignation results", () => {
    const lobby = prologueLobby(registry);
    expect(lobby).toMatchObject({
      mapTypeId: "river_valley", mapSizeId: "tiny", seed: 1, startAge: 1, endAge: 1, gameModeId: HEARTH_PROLOGUE,
      slots: [{ kind: "human", civId: "civ_valen" }, { kind: "ai", civId: "civ_khorvath" }],
    });
    expect(DuelCapture.begin(lobby, 0)).toBeUndefined();
    const game = start();
    const ordinary = createDawnRuntime(registry, 1, 2, { lobby: { ...lobby, gameModeId: "standard" } });
    expect(status(ordinary)).toBeUndefined();
    expect(saveHistory(ordinary).prologue).toBeUndefined();
    expect(computeSimStateHash64(ordinary.world)).toEqual(computeSimStateHash64(game.world));
    expect(status(game)).toMatchObject({ nextTick: 3000, deadline: 7200, launched: 0, repelled: 0 });
    expect(finalReport(game, true)).toMatchObject({
      outcome: "defeat", title: "Resigned", conclusion: "Resigned", prologue: status(game),
    });
    const bytes = serializeSimWorld(game.world);
    expect(() => restoreDawnGame(ordinary, bytes, saveHistory(game))).toThrow("Invalid First Watch history");
    expect(() => restoreDawnGame(game, bytes)).toThrow("Invalid First Watch history");
  });

  it("sends two bands from the east and defeats a passive player by destroying the Hearth", async () => {
    const game = start();
    for (const [index, tick] of PROLOGUE_RAIDS.entries()) {
      await play(game, "idle", tick - 1);
      expect(status(game)).toMatchObject({ launched: index, nextTick: tick });
      await play(game, "idle", tick);
      const band = game.economy.prologue!.bands[index]!;
      expect(band.length).toBe(index ? 7 : 4);
      expect(band.every(id => game.world.entities.posX[id]! > fx(94))).toBe(true);
    }
    await play(game, "idle");
    expect(game.world.tick).toBeLessThan(PROLOGUE_DEADLINE);
    expect(finalReport(game)).toMatchObject({
      outcome: "defeat", title: "Defeat", conclusion: "Your Hearth fell", prologue: { hearthHp: 0 },
    });
  });

  it("wins on the deadline with six clubmen even when the second raid is still attacking", async () => {
    const game = start();
    await play(game, "camp", PROLOGUE_DEADLINE - 1);
    expect(localMatchEnded(game.world)).toBe(false);
    await play(game, "camp");
    expect(status(game).remaining).toBeGreaterThan(0);
    expect(status(game).hearthHp).toBeGreaterThan(0);
    expect(finalReport(game)).toMatchObject({
      outcome: "victory", conclusion: "The Hearth held for six minutes", prologue: { repelled: 1, ram: false, walls: 0 },
    });
  });

  it("keeps all honours, raid membership and the early victory through a cold restore", async () => {
    const game = start();
    await play(game, "honours", PROLOGUE_RAIDS[1] + 1);
    const previous = status(game);
    expect(previous).toMatchObject({ repelled: 1, remaining: 7, ram: true, walls: PROLOGUE_WALLS });
    expect(previous.water).toBeGreaterThanOrEqual(PROLOGUE_WATER);
    const save = serializeSimWorld(game.world);
    const history = saveHistory(game);
    const damaged = structuredClone(history);
    damaged.prologue!.bands[1]![0] = -1;
    const restored = start();
    expect(() => restoreDawnGame(restored, save, damaged)).toThrow("Invalid First Watch history");
    expect(restored.world.tick).toBe(0);
    restoreDawnGame(restored, save, history);
    expect(status(restored)).toEqual(previous);
    await play(game, "honours");
    await play(restored, "honours");
    expect(history.prologue!.bands[1]).toHaveLength(7);
    expect(game.world.tick).toBeLessThan(PROLOGUE_DEADLINE);
    expect(finalReport(game)).toMatchObject({
      outcome: "victory", conclusion: "Both raids repelled", prologue: { repelled: 2, remaining: 0, ram: true },
    });
    expect(finalReport(restored)).toEqual(finalReport(game));
    expect(computeSimStateHash64(restored.world)).toEqual(computeSimStateHash64(game.world));
  });
});
