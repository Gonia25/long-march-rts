import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { stepAIOpponent } from "../../src/sim/ai/stepAIOpponent";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromInt as fx } from "../../src/sim/math/fixed";
import { spawnCatalogBuilding, spawnCatalogUnit } from "../../src/sim/pathing";
import { regionAt } from "../../src/sim/pathing/regions";
import { ORDER_ATTACK_MOVE, ORDER_HOLD, ORDER_MOVE, ORDER_NONE, STANCE_HOLD } from "../../src/sim/pathing/session";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { getLobbyMatch, stepLobbyMatchRules } from "../../src/sim/serialization/matchRules";
import { createDawnRuntime, restoreDawnGame, saveHistory, stepDawnRuntime } from "../../src/sim/simWorker";
import { SIM_TICK_HZ } from "../../src/sim/world/clock";
import { inControlZone, type HearthTarget } from "../../src/sim/world/hearthObjectives";
import { playerReport } from "../../src/sim/world/playerLedger";
import { Terrain } from "../../src/sim/world/tileMap";
import { computeSimStateHash64, serializeSimWorld } from "../../src/sim/worldState";

const registry = DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name => [
  name.slice(0, -5), JSON.parse(readFileSync("data/" + name, "utf8")),
])) as unknown as DataBundleInput);

interface Opening {
  mapSizeId: string;
  players: number;
  seed: number;
  startingUnits?: string;
}

function* openings(): Generator<Opening> {
  if (process.env.HEARTH_ALL_ROUTES !== "1") {
    yield { mapSizeId: "tiny", players: 2, seed: 1 };
    return;
  }
  for (let seed = 1; seed <= 10; seed++) yield { mapSizeId: "tiny", players: 2, seed };
  yield { mapSizeId: "medium", players: 4, seed: 1 };
  yield { mapSizeId: "gigantic", players: 8, seed: 1 };
  for (const size of registry.maps.sizes) {
    for (let seed = 21; seed <= (size.id === "tiny" ? 24 : 22); seed++) {
      yield { mapSizeId: size.id, players: size.max_players, seed,
        startingUnits: seed % 2 ? "Nomad (6 Civilians only)" : "Skirmish Army (Base + 6 Civs + 8 Soldiers)" };
    }
  }
}

function create(gameModeId: string, mapTypeId = "river_valley", seed = 1, endAge = 1, opening?: Opening) {
  const lobby = defaultSkirmishLobbyConfig(registry, seed);
  Object.assign(lobby, { mapTypeId, mapSizeId: opening?.mapSizeId ?? "tiny", gameModeId, endAge });
  if (opening?.startingUnits) lobby.startingUnits = opening.startingUnits;
  const players = opening?.players ?? 2;
  for (let i = 1; i < players; i++) Object.assign(lobby.slots[i]!, { team: i + 1, occupied: true, kind: "ai" });
  return createDawnRuntime(registry, seed, players, { lobby });
}

function setup(mode: string, map = "river_valley", seed = 1, opening?: Opening) {
  const game = create(mode, map, seed, 1, opening);
  const { world, session, economy } = game;
  const rules = getLobbyMatch(world)!;
  const field = rules.objective!;
  const e = world.entities;
  const post = (t: HearthTarget, owner: number, x = 1, y = 0, contentId = "clubman") =>
    spawnCatalogUnit(session, { owner, contentId, x: fx(t.x + x), y: fx(t.y + y) });
  const tick = () => stepLobbyMatchRules(economy);
  return { game, world, session, economy, rules, field, e, post, tick };
}

describe("Hearth control modes", () => {
  it.each(["king_of_the_hill", "territory_river"])("puts every %s marker in reach of every starting unit", async mode => {
    for (const map of registry.maps.types) for (const opening of openings()) {
      if (map.id === "random") continue;
      const label = [map.id, opening.mapSizeId, opening.seed].join("/");
      const { field, world, session: { grid }, e, tick } = setup(mode, map.id, opening.seed, opening);
      expect(world.players.count, label).toBe(opening.players);
      expect(field.targets.length, label).toBeGreaterThan(0);
      expect(field.targets.length).toBeLessThanOrEqual(7);
      const region = regionAt(grid, 0, e.posX[0]! >> 16, e.posY[0]! >> 16)!;
      expect(region, label).toBeDefined();
      for (let i = 0; i < e.count; i++) {
        expect(regionAt(grid, e.owner[i]!, e.posX[i]! >> 16, e.posY[i]! >> 16), label).toBe(region);
      }
      for (const marker of field.targets) {
        let accessible = 0;
        for (let x = marker.x - field.radius; x <= marker.x + field.radius; x++) {
          for (let y = marker.y - field.radius; y <= marker.y + field.radius; y++) {
            if (inControlZone(marker, x, y, field.radius) && regionAt(grid, 0, x, y) === region) accessible++;
          }
        }
        expect(accessible, label).toBeGreaterThan(0);
      }
      tick();
      expect(field.leader, label).toBeUndefined();
      // The optional 520-opening sweep can outlast Vitest's worker heartbeat.
      if (process.env.HEARTH_ALL_ROUTES === "1") await new Promise<void>(resolve => setImmediate(resolve));
    }
  });

  it("only opens a sea crossing for a single-age hill match", () => {
    const standard = create("standard", "inland_sea");
    const hill = create("king_of_the_hill", "inland_sea");
    const later = create("king_of_the_hill", "inland_sea", 1, 2);
    const center = 48 * 96 + 48;
    expect(standard.world.match.tiles[center]).toBe(Terrain.Water);
    expect(hill.world.match.tiles[center]).toBe(Terrain.Ford);
    expect(later.world.match.tiles).toEqual(standard.world.match.tiles);
    expect(playerReport(standard.economy).objective).toBeUndefined();
    expect(playerReport(later.economy).objective).toBeUndefined();
    expect(hill.world.match.occupied).toEqual(standard.world.match.occupied);
  });

  it("counts a worker at the edge, breaks a tie and restarts the full eight minutes", () => {
    const { field, economy, e, post, tick } = setup("king_of_the_hill", "inland_sea");
    const t = field.targets[0]!;
    expect(field.neededTicks).toBe(480 * SIM_TICK_HZ);
    post(t, 0, field.radius, 0, "civilian");
    const rival = post(t, 1, field.radius, 1);
    tick();
    const before = playerReport(economy).objective!;
    expect(before).toMatchObject({ required: 1, leader: 0, progressTicks: 1 });
    e.posX[rival] = fx(t.x);
    tick();
    expect(field.targets[0]!.owner).toBeUndefined();
    expect(field.progressTicks).toBe(0);
    expect(before.targets[0]!.owner).toBe(0);
    post(t, 1, -2);
    for (let i = 1; i < field.neededTicks; i++) tick();
    expect(economy.winner).toBe(-1);
    expect(field.progressTicks).toBe(field.neededTicks - 1);
    tick();
    expect(economy.winner).toBe(1);
  });

  it("requires a local majority at enough hubs and excludes unfinished outposts and walls", () => {
    const { field, economy, session, world, rules, post, tick } = setup("territory_river");
    expect(field.targets).toHaveLength(7);
    expect(field.required).toBe(5);
    for (const t of field.targets.slice(0, 4)) post(t, 0);
    const last = field.targets[4]!;
    const build = (contentId: string, dx: number) => spawnCatalogBuilding(session, {
      owner: 0, contentId, tileX: last.x + dx, tileY: last.y - 1,
    });
    const nearby = build("supply_outpost", 3);
    world.match.buildingComplete[build("palisade_wall", 1)] = 1;
    world.match.buildingComplete[build("supply_outpost", -7)] = 1;
    tick();
    expect(last.owner).toBeUndefined();
    expect(field.leader).toBeUndefined();
    world.match.buildingComplete[nearby] = 1;
    tick();
    expect(field).toMatchObject({ leader: 0, progressTicks: 1 });
    post(last, 1);
    tick();
    expect(last.owner).toBeUndefined();
    expect(rules.holdTicks[0]).toBe(0);
    post(last, 0, -1);
    rules.holdTicks[0] = field.neededTicks - 1;
    tick();
    expect(economy.winner).toBe(0);
  });

  it("does not start the river clock at exactly sixty percent", () => {
    const { field, post, tick, e } = setup("territory_river", "archipelago", 7);
    expect(field.targets).toHaveLength(5);
    for (let i = 0; i < e.count; i++) {
      const t = field.targets[e.owner[i] ? 4 : 0]!;
      e.posX[i] = fx(t.x - 1);
      e.posY[i] = fx(t.y);
    }
    post(field.targets[1]!, 0);
    post(field.targets[2]!, 0);
    tick();
    expect(field.leader).toBeUndefined();
    post(field.targets[3]!, 0);
    tick();
    expect(field.leader).toBe(0);
  });

  it.each(["king_of_the_hill", "territory_river"])("restores %s ownership and continues the same clock", mode => {
    const { game, field, post, tick } = setup(mode);
    for (const t of field.targets.slice(0, field.required)) post(t, 0);
    for (let n = 0; n < 20; n++) tick();
    const next = create(mode);
    restoreDawnGame(next, serializeSimWorld(game.world), saveHistory(game));
    expect(playerReport(next.economy).objective).toEqual(field);
    expect(field.progressTicks).toBe(20);
    for (let n = 0; n < 5; n++) {
      stepDawnRuntime(game, "none");
      stepDawnRuntime(next, "none");
    }
    expect(playerReport(next.economy).objective).toEqual(field);
    expect(computeSimStateHash64(game.world)).toBe(computeSimStateHash64(next.world));
  });

  it("opens the submerged center when continuing a pre-crossing save", () => {
    const previous = create("standard", "inland_sea");
    const game = create("king_of_the_hill", "inland_sea");
    restoreDawnGame(game, serializeSimWorld(previous.world), saveHistory(previous));
    expect(game.world.match.tiles[48 * 96 + 48]).toBe(Terrain.Ford);
    expect(game.session.grid.isWalkable(48, 48, 1)).toBe(true);
  });

  it.each(["king_of_the_hill", "territory_river"])("sends a patrol to public %s flags with no enemy vision", mode => {
    const { game, world, session, field } = setup(mode, "archipelago", 10);
    const b = world.buildings;
    for (let i = 0; i < 9; i++) spawnCatalogUnit(session, {
      owner: 1, contentId: "clubman", x: fx(b.tileX[1]! + 5), y: fx(b.tileY[1]! + i),
    });
    game.ai.fogByPlayer[1]!.cells.fill(0);
    world.tick = 320 * SIM_TICK_HZ + 3;
    const commands = stepAIOpponent(world, 1, "hard");
    const patrols = commands.filter(c => c.type === "attackMove");
    expect(patrols.length).toBeGreaterThan(0);
    expect(commands.some(c => c.type === "attack")).toBe(false);
    for (const c of patrols) expect(field.targets.some(t => fx(t.x) === c.x && fx(t.y) === c.y)).toBe(true);
  });

  it("keeps local river sentries separate from a new patrol", () => {
    const { game, field, world, rules, e, post, tick } = setup("territory_river", "great_plains");
    const x = world.buildings.tileX[1]! + 2, y = world.buildings.tileY[1]! + 2;
    const flag = field.targets.find(t => inControlZone(t, x, y, 14))!;
    const guards = [post(flag, 1, -1), post(flag, 1, -2)];
    for (const id of guards) {
      e.orderType[id] = ORDER_HOLD;
      e.stance[id] = STANCE_HOLD;
    }
    const recruit = (dy: number) => post({ x, y, kind: "hill" }, 1, 4, dy);
    recruit(0);
    recruit(1);
    game.ai.fogByPlayer[1]!.cells.fill(0);
    world.tick = 320 * SIM_TICK_HZ + 3;
    tick();
    const orders = () => stepAIOpponent(world, 1, "hard").filter(c => c.type === "attackMove");
    expect(flag.owner).toBe(1);
    expect(orders()).toHaveLength(0);
    recruit(2);
    recruit(3);
    const patrol = orders().flatMap(c => c.entityIds);
    expect(patrol).toHaveLength(4);
    expect(patrol.some(id => guards.includes(id))).toBe(false);
    // A long stalemate can call for a raid past the defended hubs.
    world.tick = 600 * SIM_TICK_HZ + 3;
    expect(stepAIOpponent(world, 1, "hard").find(c => c.type === "move")?.entityIds).toEqual(patrol);
    // An approaching enemy victory sends that same squad back to the flags.
    for (const t of field.targets.filter(t => t !== flag)) post(t, 0);
    rules.holdTicks[0] = field.neededTicks / 2;
    tick();
    expect(field.leader).toBe(0);
    expect(orders().flatMap(c => c.entityIds)).toEqual(patrol);
  });

  it("lets an aggressive patrol finish its march to a deposit before taking up posts", () => {
    const { game, field, world, e, post, tick } = setup("territory_river");
    const target = field.targets[2]!;
    const id = post(target, 1, -3);
    e.orderType[id] = ORDER_ATTACK_MOVE;
    e.orderX[id] = fx(target.x);
    e.orderY[id] = fx(target.y);
    game.ai.fogByPlayer[1]!.cells.fill(0);
    world.tick = 600 * SIM_TICK_HZ + 3;
    tick();
    const stations = (level: string) => stepAIOpponent(world, 1, level)
      .some(c => c.type === "holdPosition" && c.entityIds.includes(id));
    expect(stations("normal")).toBe(true);
    expect(stations("hard")).toBe(false);
    e.orderType[id] = ORDER_NONE;
    expect(stations("hard")).toBe(true);
  });

  it("only focuses a late raid on a visible Hearth and leaves retreats alone", () => {
    const { game, world, session, e } = setup("territory_river");
    const b = world.buildings;
    const id = spawnCatalogUnit(session, {
      owner: 1, contentId: "clubman", x: fx(b.tileX[0]! + 5), y: fx(b.tileY[0]! + 1),
    });
    e.orderType[id] = ORDER_MOVE;
    e.orderX[id] = fx(b.tileX[0]! - 2);
    e.orderY[id] = fx(b.tileY[0]!);
    world.tick = 1200 * SIM_TICK_HZ + 3;
    const attack = () => stepAIOpponent(world, 1, "hard").find(c => c.type === "attack");
    const view = game.ai.fogByPlayer[1]!.cells;
    view.fill(0);
    expect(attack()).toBeUndefined();
    view.fill(2);
    expect(attack()).toMatchObject({ entityIds: [id], targetKind: "building", targetId: 0 });
    e.orderX[id] = fx(b.tileX[1]!);
    e.orderY[id] = fx(b.tileY[1]!);
    expect(attack()).toBeUndefined();
  });
});
