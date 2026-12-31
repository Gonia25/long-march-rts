import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { openingFor } from "../../src/sim/ai/hearthPace";
import { stepAIOpponent } from "../../src/sim/ai/stepAIOpponent";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromInt as fx } from "../../src/sim/math/fixed";
import { spawnCatalogBuilding, spawnCatalogUnit } from "../../src/sim/pathing";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { createDawnRuntime } from "../../src/sim/simWorker";
import { issueAiCommands } from "../../src/sim/step";
import { killBuilding } from "../../src/sim/systems/casualties";
import { stepAttackMove } from "../../src/sim/systems/attackMove";
import { SIM_TICK_HZ } from "../../src/sim/world/clock";
import { enqueueCommand, setPlayerStock, spawnResourceSite } from "../../src/sim/worldState";

const registry = DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name => [
  name.slice(0, -5), JSON.parse(readFileSync("data/" + name, "utf8")),
])) as unknown as DataBundleInput);

function camp(civ = "civ_valen", mode = "standard") {
  const lobby = defaultSkirmishLobbyConfig(registry, 1);
  lobby.mapSizeId = "tiny";
  lobby.mapTypeId = "river_valley";
  lobby.slots[1]!.civId = civ;
  lobby.endAge = 1;
  lobby.gameModeId = mode;
  const { world, session, ai } = createDawnRuntime(registry, 1, 2, { lobby });
  const x = world.buildings.tileX[1]!, y = world.buildings.tileY[1]!;
  const fog = ai.fogByPlayer[1]!;
  fog.cells.fill(0);
  const reveal = (tx: number, ty: number) => { fog.cells[ty * fog.width + tx] = 2; };
  const troop = (contentId: string, owner: number, tx: number, ty: number) =>
    spawnCatalogUnit(session, { owner, contentId, x: fx(tx), y: fx(ty) });
  const building = (contentId: string, tx: number, ty: number) => {
    const id = spawnCatalogBuilding(session, { owner: 1, contentId, tileX: tx, tileY: ty });
    world.match.buildingComplete[id] = 1;
    return id;
  };
  function orders(seconds: number, phase = 3) {
    world.tick = seconds * SIM_TICK_HZ + phase;
    return stepAIOpponent(world, 1, "hard");
  }
  return { world, session, x, y, troop, building, fog, reveal, orders };
}

describe("Hearth commanders", () => {
  it("varies the opening by public setup and keeps the selected personality stable", () => {
    const seeds = Array.from({ length: 12 }, (_, i) => openingFor(i + 1, 1, 0));
    expect(new Set(seeds)).toEqual(new Set(["raiders", "settlers", "vanguard"]));
    expect(openingFor(1, 1, 0)).toBe("raiders");
    expect(openingFor(1, 1, 1)).toBe("settlers");
    expect(openingFor(1, 1, 2)).toBe("vanguard");
  });

  it.each([["clubman", "rock_slinger"], ["rock_slinger", "clubman"], ["spiked_ram_cart", "clubman"]])(
    "trains a response to %s only after actually seeing it", (enemy, counter) => {
      const { x, y, troop, building, fog, reveal, orders } = camp();
      building("war_camp", x + 5, y + 2);
      building("sling_grounds", x - 5, y + 2);
      troop(enemy, 0, x + 2, y + 8);
      const decision = () => orders(100, 2).find(c => c.type === "train")?.unitId;
      expect(decision()).toBe("civilian");
      reveal(x + 2, y + 8);
      expect(decision()).toBe(counter);
      fog.cells.fill(1);
      expect(decision()).toBe("civilian");
    },
  );

  it("only sends raiders after visible unguarded workers", () => {
    const { troop, reveal, orders } = camp();
    const raider = troop("rock_slinger", 1, 22, 23);
    const worker = troop("civilian", 0, 25, 23);
    troop("clubman", 0, 25, 25);
    const focus = () => orders(320).find(c => c.type === "attack");
    expect(focus()).toBeUndefined();
    reveal(25, 23);
    expect(focus()).toMatchObject({ entityIds: [raider], targetKind: "unit", targetId: worker });
    reveal(25, 25);
    expect(focus()).toBeUndefined();
  });

  it("uses real builders and stock to rush an escorted ram on Brutal", () => {
    const { world, x, y, troop, building, fog, orders } = camp("civ_khorvath");
    world.players.popCap[1] = 100;
    fog.cells.fill(2);
    building("war_camp", x - 5, y + 4);
    building("sling_grounds", x - 8, y + 4);
    const brutal = (phase: number) => {
      world.tick = 110 * SIM_TICK_HZ + phase;
      return stepAIOpponent(world, 1, "brutal");
    };
    const original = world.players.stock.slice();
    expect(orders(110, 1)[0]).toMatchObject({ type: "build", buildingId: "granary_silo" });
    const plan = brutal(1).find(c => c.type === "build");
    expect(plan?.buildingId).toBe("cartwright_pit");
    expect(plan?.entityIds).toHaveLength(2);
    const pit = building("cartwright_pit", x - 5, y - 5);
    for (let i = 0; i < 3; i++) troop("clubman", 1, x - 2, y + i);
    expect(brutal(2)[0]).toMatchObject({ type: "train", unitId: "spiked_ram_cart", buildingSlot: pit });
    expect(world.players.stock).toEqual(original);
    setPlayerStock(world, 1, 2, 0);
    expect(brutal(2).some(c => c.type === "train" && c.unitId === "spiked_ram_cart")).toBe(false);
    fog.cells.fill(0);
    const ram = troop("spiked_ram_cart", 1, x - 1, y + 6);
    for (let i = 0; i < 2; i++) troop("rock_slinger", 1, x - 2, y + 4 + i);
    const launch = () => brutal(3).find(c => c.type === "attackMove");
    expect(launch()).toBeUndefined();
    troop("clubman", 1, x - 1, y + 7);
    expect(launch()?.entityIds).toContain(ram);
    expect(launch()?.entityIds).toHaveLength(5);
  });

  it("falls back to a medic when wounded and locally outnumbered", () => {
    const { world, x, y, troop, reveal, orders } = camp();
    const hurt = troop("clubman", 1, 22, 23);
    troop("hearth_shaman", 1, x, y - 2);
    troop("clubman", 0, 24, 23);
    troop("clubman", 0, 24, 25);
    reveal(24, 23);
    reveal(24, 25);
    expect(orders(320).some(c => c.type === "move")).toBe(false);
    world.entities.hp[hurt] = 10;
    expect(orders(320).find(c => c.type === "move")).toMatchObject({ entityIds: [hurt], x: fx(x), y: fx(y - 2) });
  });

  it("only follows a visible retreat after a recent defence, keeping a reserve and the wounded home", () => {
    const { world, x, y, troop, fog, reveal } = camp();
    const soldiers = Array.from({ length: 5 }, (_, i) => troop(i % 2 ? "rock_slinger" : "clubman", 1, x - 2, y + i));
    troop("clubman", 0, x - 18, y + 1);
    const chase = () => stepAIOpponent(world, 1, "normal").find(c => c.type === "attackMove");
    world.tick = 250 * SIM_TICK_HZ + 3;
    reveal(x - 18, y + 1);
    expect(chase()).toBeUndefined();
    for (const id of soldiers.slice(0, 3)) world.match.lastCombatTick[id] = world.tick - 4 * SIM_TICK_HZ;
    world.entities.hp[soldiers[2]!] = 15;
    fog.cells.fill(1);
    expect(chase()).toBeUndefined();
    reveal(x - 18, y + 1);
    const response = chase();
    expect(response?.entityIds.slice().sort((a,b) => a - b)).toEqual(soldiers.slice(0, 2));
    expect(response).toMatchObject({ x: fx(x - 18), y: fx(y + 1) });
    world.tick += 10 * SIM_TICK_HZ;
    expect(chase()).toBeUndefined();
  });

  it("sends a relief squad to a distant attacked worker without abandoning the town or splitting the squad twice", () => {
    const { world, x, y, troop, reveal, orders } = camp();
    const workers = troop("civilian", 1, x - 23, y + 1);
    const defenders = Array.from({ length: 5 }, (_, i) => troop("clubman", 1, x - 3, y + i));
    troop("rock_slinger", 0, x - 25, y + 1);
    reveal(x - 25, y + 1);
    expect(orders(100)).toEqual([]);
    world.entities.hp[workers] = 30;
    world.match.lastCombatTick[workers] = 99 * SIM_TICK_HZ;
    const response = orders(100);
    expect(response.find(c => c.type === "move")?.entityIds).toEqual([workers]);
    const relief = response.find(c => c.type === "attackMove");
    expect(relief).toMatchObject({ x: fx(x - 25), y: fx(y + 1) });
    expect(relief?.entityIds).toHaveLength(3);
    expect(relief?.entityIds.every(id => defenders.includes(id))).toBe(true);
    for (const command of response) enqueueCommand(world, command);
    stepAttackMove(world);
    expect(orders(101)).toEqual([]);
  });

  it("repairs after a raid and can restart from an affordable outpost after losing the Hearth", () => {
    const { world, session, x, y, fog, building, orders } = camp();
    building("war_camp", x - 6, y + 2);
    world.buildings.hp[1] = 500;
    expect(orders(420, 1)[0]).toMatchObject({ type: "repair", buildingSlot: 1 });
    killBuilding(session, 1);
    fog.cells.fill(2);
    setPlayerStock(world, 1, 3, 125);
    expect(orders(420, 1)[0]).toMatchObject({ type: "build", buildingId: "supply_outpost" });
  });

  it("can still bank the last wood for an outpost if the timber yard survived", () => {
    const { world, session, x, y, fog, building, orders } = camp();
    building("war_camp", x - 6, y + 2);
    killBuilding(session, 1);
    const cost = registry.buildingsById.get("supply_outpost")!.cost;
    setPlayerStock(world, 1, 2, cost.wood - 5);
    setPlayerStock(world, 1, 3, cost.stone);
    setPlayerStock(world, 1, 5, cost.copper);
    fog.cells.fill(2);
    // Without a drop-off or enough stock the same survivors have to fight.
    expect(orders(100).some(c => c.type === "attackMove")).toBe(true);
    building("timber_yard", x + 5, y + 2);
    expect(orders(100).some(c => c.type === "attackMove")).toBe(false);
    const gather = orders(100, 0).find(c => c.type === "gather");
    expect(gather && world.resourceSites.resourceIndex[gather.siteId]).toBe(2);
  });

  it("places a settlers' outpost by a worked distant deposit", () => {
    const { world, x, y, fog, building, troop, orders } = camp("civ_khorvath");
    for (const [i, id] of ["war_camp", "sling_grounds", "granary_silo", "farm_plot"].entries()) {
      building(id, x - 8 + i * 4, y + 7);
    }
    const tx = x + 12, ty = y - 9;
    const site = spawnResourceSite(world, { resourceIndex: 2, tileX: tx, tileY: ty, remaining: 600 });
    for (let i = 0; i < 10; i++) {
      const id = troop("civilian", 1, tx - 1, ty + i % 2);
      world.match.assignedSite[id] = site;
    }
    fog.cells.fill(2);
    const outpost = orders(400, 1).find(c => c.type === "build");
    expect(outpost?.buildingId).toBe("supply_outpost");
    expect(Math.abs(outpost!.x / fx(1) - tx)).toBeLessThan(8);
    expect(Math.abs(outpost!.y / fx(1) - ty)).toBeLessThan(8);
  });

  it("contests the objective on King of the Hill instead of running past it", () => {
    const { x, y, troop, orders, world } = camp("civ_valen", "king_of_the_hill");
    for (let i = 0; i < 8; i++) troop("clubman", 1, x + 5, y + i);
    expect(orders(320).find(c => c.type === "attackMove")).toMatchObject({
      x: fx(world.match.mapWidth >> 1), y: fx(world.match.mapHeight >> 1),
    });
  });

  it("respects each opponent's difficulty in mixed skirmishes", () => {
    const lobby = defaultSkirmishLobbyConfig(registry, 1);
    lobby.mapSizeId = "small";
    lobby.endAge = 1;
    Object.assign(lobby.slots[1]!, { aiDifficulty: "Easy" });
    Object.assign(lobby.slots[2]!, { kind: "ai", occupied: true, aiDifficulty: "Brutal" });
    const { world, session } = createDawnRuntime(registry, 1, 3, { lobby });
    for (const owner of [1, 2]) for (let i = 0; i < 9; i++) spawnCatalogUnit(session, {
      owner, contentId: "clubman", x: fx(world.buildings.tileX[owner]! + 5), y: fx(world.buildings.tileY[owner]! + i),
    });
    world.tick = 150 * SIM_TICK_HZ + 3;
    issueAiCommands(world, "opponent", "normal");
    const players = world.commandQueue.commands.filter(c => c.type === "attackMove").map(c => c.playerId);
    expect(players).toEqual([2]);
  });
});
