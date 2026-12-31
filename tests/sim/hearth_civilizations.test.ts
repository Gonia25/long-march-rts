import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { hearthBonusIds, hearthBuildingStats, hearthTraining, hearthUnitStats } from "../../src/sim/data/hearthBonuses";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromInt as fx, fxFromJsonNumber, SCALE } from "../../src/sim/math/fixed";
import { spawnCatalogBuilding, spawnCatalogUnit } from "../../src/sim/pathing";
import { defaultSkirmishLobbyConfig } from "../../src/sim/serialization/lobbySettings";
import { createDawnRuntime, restoreDawnGame, stepDawnRuntime } from "../../src/sim/simWorker";
import { computeDamage } from "../../src/sim/systems/combat";
import { assignGather, stepGather } from "../../src/sim/systems/gather";
import { applyCivilization, stepHeroes } from "../../src/sim/systems/heroes";
import { assignBuild, enqueueTrain, stepProduction } from "../../src/sim/systems/production";
import { SIM_TICK_HZ } from "../../src/sim/world/clock";
import { placeBuildingFoundation } from "../../src/sim/world/placement";
import { playerReport } from "../../src/sim/world/playerLedger";
import { enqueueCommand, getPlayerStock, serializeSimWorld } from "../../src/sim/worldState";

const registry = DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name => [
  name.slice(0, -5), JSON.parse(readFileSync("data/" + name, "utf8")),
])) as unknown as DataBundleInput);

function village(civ: string, opponent = "civ_dunes", endAge = 1) {
  const lobby = defaultSkirmishLobbyConfig(registry, 1);
  lobby.mapSizeId = "tiny";
  lobby.mapTypeId = "river_valley";
  lobby.slots[0]!.civId = civ;
  lobby.slots[1]!.civId = opponent;
  lobby.endAge = endAge;
  return createDawnRuntime(registry, 1, 2, { lobby });
}

function startDwelling({ world, economy }: ReturnType<typeof village>) {
  for (let y = 16; y < 36; y++) {
    for (let x = 16; x < 36; x++) {
      const { slot } = placeBuildingFoundation(economy, 0, "dwelling", x, y);
      if (slot === undefined) continue;
      expect(assignBuild(economy, 0, slot)).toBe(true);
      world.entities.posX[0] = world.entities.orderX[0]!;
      world.entities.posY[0] = world.entities.orderY[0]!;
      return slot;
    }
  }
  throw new Error("Missing test site for a dwelling");
}

describe("Hearth civilization effects", () => {
  it("only lists effects the seven Hearth roles can use", () => {
    for (const [i, civ] of registry.civilizations.entries()) {
      const bonuses = hearthBonusIds(registry, i);
      expect(bonuses.length).toBeGreaterThan(0);
      expect(bonuses.every(id => civ.bonuses.includes(id))).toBe(true);
      expect(bonuses.some(id => /navy|merc|cav|air|mech|ageup/.test(id))).toBe(false);
    }
    const slinger = registry.unitsById.get("rock_slinger")!;
    expect(hearthUnitStats(registry, -1, slinger)).toEqual({ hp: slinger.hp, attack: slinger.attack, range: slinger.range_tiles });
    const multipleAges = village("civ_valen", "civ_dunes", 3);
    const id = spawnCatalogUnit(multipleAges.session, { contentId: slinger.id, owner: 0, x: fx(20), y: fx(30) });
    expect(multipleAges.session.statsForSlot(id)!.rangeFx).toBe(slinger.rangeTilesFx);
  });

  it.each([
    ["civ_valen", 0], ["civ_valen", 1], ["civ_alder", 2],
    ["civ_khorvath", 3], ["civ_solari", 4], ["civ_khorvath", 5],
  ] as const)("applies the gather bonus for %s to resource %i", (civ, resource) => {
    const { world, economy } = village(civ);
    const { entities: e, resourceSites: sites } = world;
    const site = sites.resourceIndex.findIndex((r, i) => r === resource && !!sites.alive[i] && assignGather(economy, 0, i).ok);
    expect(site).toBeGreaterThanOrEqual(0);
    e.posX[0] = e.orderX[0]!;
    e.posY[0] = e.orderY[0]!;
    stepGather(economy);
    const expected = registry.resources.types[resource]!.baseGatherRatePerSecFx * 1.2 / SIM_TICK_HZ;
    expect(Math.abs(economy.gatherProgressFx[0]! - expected)).toBeLessThan(2);
  });

  it("charges, displays and refunds the identical discounted unit price across a load", () => {
    const rt = village("civ_redmarch");
    const { session, economy, world } = rt;
    const camp = spawnCatalogBuilding(session, { owner: 0, contentId: "war_camp", tileX: 16, tileY: 16 });
    world.match.buildingComplete[camp] = 1;
    world.players.popCap[0] = 100;
    const before = world.players.stock.slice();
    const quote = hearthTraining(registry, world.players.civIndex[0]!, registry.unitsById.get("clubman")!);
    expect(quote).toEqual({ cost: { food: 34, water: 13, wood: 9, stone: 0, copper: 0, gold: 0 }, ticks: 255 });
    expect(enqueueTrain(economy, 0, camp, "clubman").ok).toBe(true);
    stepProduction(economy);
    expect(getPlayerStock(world, 0, 0)).toBe(before[0]! - 34);
    expect(playerReport(economy).workshops[camp]!.queue[0]!.seconds).toBe(12.75);

    const other = village("civ_valen");
    restoreDawnGame(other, serializeSimWorld(world));
    enqueueCommand(other.world, { type: "cancelLast", tick: 0, playerId: 0, buildingSlot: camp, expectedLength: 1 });
    stepProduction(other.economy);
    expect(other.world.players.stock).toEqual(before);
    expect(enqueueTrain(other.economy, 0, camp, "clubman").ok).toBe(true);
    for (let i = 0; i < quote.ticks; i++) stepProduction(other.economy);
    const recruit = other.world.entities.count - 1;
    expect(other.world.entities.hp[recruit]).toBe(108);
    stepDawnRuntime(other, "none");
    expect(other.world.entities.hpMax[recruit]).toBe(108);
  });

  it("keeps hero and infantry bonuses separate and applies the actual attack multiplier", () => {
    const { world, session } = village("civ_redmarch", "civ_vargos");
    const hero = registry.unitsById.get("hero_a1")!;
    expect(hearthTraining(registry, world.players.civIndex[1]!, hero).ticks).toBe(32 * SIM_TICK_HZ);
    const add = (contentId: string, owner: number) => spawnCatalogUnit(session, { owner, contentId, x: fx(32), y: fx(30) });
    expect(world.entities.hp[add(hero.id, 1)]).toBe(575);
    const club = add("clubman", 0), other = add("clubman", 1), slinger = add("rock_slinger", 0);
    expect(world.entities.hpMax[club]).toBe(108);
    expect(world.entities.hpMax[other]).toBe(90);
    expect(world.entities.hpMax[slinger]).toBe(65);
    expect(computeDamage(session, club, slinger, false)).toBeGreaterThan(computeDamage(session, other, slinger, false));
    expect(computeDamage(session, add("rock_slinger", 1), club, false)).toBeGreaterThan(computeDamage(session, slinger, club, false));
  });

  it("applies the lobby health bonus once, including when a scenario also names the same civilization", () => {
    const rt = village("civ_redmarch");
    const { world, session } = rt;
    applyCivilization(world, 0, "civ_redmarch");
    const add = (contentId: string) => spawnCatalogUnit(session, { owner: 0, contentId, x: fx(35), y: fx(15) });
    const club = add("clubman"), sling = add("rock_slinger"), ram = add("spiked_ram_cart");
    stepDawnRuntime(rt, "none");
    expect([club, sling, ram].map(id => world.entities.hpMax[id])).toEqual([108, 65, 160]);
  });

  it("applies ram attack and ram reach independently, including against structures", () => {
    const { world, session } = village("civ_khorvath", "civ_bastion");
    const add = (owner: number) => spawnCatalogUnit(session, { owner, contentId: "spiked_ram_cart", x: fx(27), y: fx(32) });
    const stronger = add(0), longer = add(1);
    expect(session.statsForSlot(stronger)!.rangeFx).toBe(fxFromJsonNumber(.9));
    expect(session.statsForSlot(longer)!.rangeFx).toBe(fxFromJsonNumber(1.035));
    world.match.firstHitReady.fill(0);
    const hit = computeDamage(session, stronger, 1, true), base = computeDamage(session, longer, 0, true);
    expect(Math.abs(hit - base * 1.25)).toBeLessThanOrEqual(1);
  });

  it("uses extended range for ranged combat and real healing without changing the catalog", () => {
    const { session, world } = village("civ_solari", "civ_alder");
    const add = (owner: number, x: number, y: number, contentId: string) =>
      spawnCatalogUnit(session, { owner, x: fx(x), y: fx(y), contentId });
    const far = add(1, 16, 20, "rock_slinger"), base = add(0, 32, 20, "rock_slinger");
    expect(session.statsForSlot(far)!.rangeFx).toBe(fxFromJsonNumber(6.325));
    expect(session.statsForSlot(base)!.rangeFx).toBe(fxFromJsonNumber(5.5));
    add(0, 20, 32, "hearth_shaman");
    add(1, 20, 40, "hearth_shaman");
    const inReach = add(0, 27, 32, "clubman"), beyond = add(1, 27, 40, "clubman");
    world.entities.hp[inReach] = world.entities.hp[beyond] = 25;
    for (let i = 0; i < SIM_TICK_HZ; i++) stepHeroes(world);
    expect(world.entities.hp[inReach]).toBeGreaterThan(25);
    expect(world.entities.hp[beyond]).toBe(25);
  });

  it.each(["civ_kemet", "civ_solari"])("uses a 7.5 tile inclusive healing limit for %s", civ => {
    const { world, session } = village(civ);
    const add = (x: number, contentId: string) =>
      spawnCatalogUnit(session, { owner: 0, x: fxFromJsonNumber(x), y: fx(35), contentId });
    add(20, "hearth_shaman");
    const edge = add(27.5, "clubman"), further = add(12.49, "clubman");
    world.entities.hp[edge] = world.entities.hp[further] = 20;
    for (let t = 0; t < SIM_TICK_HZ; t++) stepHeroes(world);
    expect(world.entities.hp[edge]).toBe(30);
    world.entities.hp[edge] = world.entities.hpMax[edge]!;
    for (let t = 0; t < SIM_TICK_HZ; t++) stepHeroes(world);
    expect(world.entities.hp[further]).toBe(20);
  });

  it("leaves later-age oracle healing unchanged", () => {
    const { world, session } = village("civ_kemet", "civ_valen", 4);
    world.players.age[0] = 4;
    const add = (x: number, contentId: string) =>
      spawnCatalogUnit(session, { owner: 0, x: fx(x), y: fx(35), contentId });
    add(20, "temple_oracle");
    const left = add(18, "clubman"), right = add(22, "clubman");
    world.entities.hp[left] = world.entities.hp[right] = 20;
    for (let t = 0; t < SIM_TICK_HZ; t++) stepHeroes(world);
    expect(world.entities.hp[left]).toBe(34);
    expect(world.entities.hp[right]).toBe(34);
  });

  it("shortens Valen dwelling construction by 20% in a Hearth match only", () => {
    const ticks = (endAge: number) => {
      const rt = village("civ_valen", "civ_dunes", endAge);
      const slot = startDwelling(rt);
      let n = 0;
      while (n < 20 * SIM_TICK_HZ && !rt.world.match.buildingComplete[slot]) {
        stepProduction(rt.economy);
        n++;
      }
      return n;
    };
    const baseTicks = registry.buildingsById.get("dwelling")!.build_time_s * SIM_TICK_HZ;
    expect(ticks(1)).toBe(baseTicks * 0.8);
    expect(Math.abs(ticks(3) - baseTicks)).toBeLessThanOrEqual(1);
  });

  it("boosts the starting Hearth and every foundation without erasing construction damage", () => {
    const rt = village("civ_bastion");
    const { world, economy } = rt;
    const { buildings: b } = world;
    const dwelling = registry.buildingsById.get("dwelling")!;
    const civ = world.players.civIndex[0]!;
    expect(b.hpMax[0]).toBe(registry.buildingsById.get("home_base")!.hp * 1.25);
    const id = startDwelling(rt), max = hearthBuildingStats(registry, civ, dwelling).hp;
    expect(b.hpMax[id]).toBe(max);
    b.buildProgress[id] = SCALE >> 1;
    b.hp[id] = Math.floor(max / 2) - 25;
    for (let i = 0; i < dwelling.build_time_s * SIM_TICK_HZ && !world.match.buildingComplete[id]; i++) stepProduction(economy);
    expect(world.match.buildingComplete[id]).toBe(1);
    expect(b.hp[id]).toBe(max - 25);
    expect(b.hpMax[id]).toBe(max);
  });
});
