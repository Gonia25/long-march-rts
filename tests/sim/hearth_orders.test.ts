import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { stepAIOpponent } from "../../src/sim/ai/stepAIOpponent";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromInt as fx, fxFromJsonNumber } from "../../src/sim/math/fixed";
import { attachCombatPathing, spawnCatalogBuilding, spawnCatalogUnit, stepPathing } from "../../src/sim/pathing";
import { buildFlowField, FlowFieldCache, sampleFlow } from "../../src/sim/pathing/flowField";
import { NavGrid } from "../../src/sim/pathing/navgrid";
import { ORDER_ATTACK_MOVE, ORDER_HOLD, ORDER_MOVE, ORDER_NONE } from "../../src/sim/pathing/session";
import { decodeReplay, encodeReplay } from "../../src/sim/serialization/replay";
import { createDawnRuntime, restoreDawnGame, stepDawnRuntime } from "../../src/sim/simWorker";
import { stepMatch } from "../../src/sim/step";
import { stepVictory } from "../../src/sim/systems/victory";
import { beginAgeUp } from "../../src/sim/systems/ageUp";
import { stepAttackMove } from "../../src/sim/systems/attackMove";
import { stepFog } from "../../src/sim/systems/fog";
import { assignGather, stepGather } from "../../src/sim/systems/gather";
import { killBuilding, killUnit } from "../../src/sim/systems/casualties";
import { computeDamage, SLING_FLIGHT_TICKS, stepCombat } from "../../src/sim/systems/combat";
import { noteHeroStrike, stepHeroes } from "../../src/sim/systems/heroes";
import { getAntiquity, grantTech, playerHasTech } from "../../src/sim/systems/morale";
import { enqueueTrain, stepProduction } from "../../src/sim/systems/production";
import { beginResearch } from "../../src/sim/systems/tech";
import { SIM_TICK_HZ } from "../../src/sim/world/clock";
import { QUEUE_SLOT_CAP } from "../../src/sim/world/matchState";
import { restoreProduction } from "../../src/sim/world/playerLedger";
import { OrderKind, SiteKind, wrapEconomySession } from "../../src/sim/world/session";
import {
  createSimWorld, deserializeSimWorld, enqueueCommand, serializeSimWorld, computeSimStateHash64, spawnResourceSite,
} from "../../src/sim/worldState";

const registry = DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name => [
  name.slice(0, -5), JSON.parse(readFileSync("data/" + name, "utf8")) as unknown,
])) as unknown as DataBundleInput);
const docs = {
  gameDesignDocument: readFileSync("docs/GAME_DESIGN_DOCUMENT.md", "utf8"),
  buildPlan: readFileSync("docs/BUILD_PLAN.md", "utf8"),
};

function arena() {
  const world = createSimWorld({ registry, seed: 33, playerCount: 2 });
  const session = attachCombatPathing(world, registry, { width: 40, height: 40, docs });
  const economy = wrapEconomySession(world, registry);
  world.players.stock.fill(2000);
  world.players.popCap.fill(25);
  function unit(contentId: string, owner: number, x: number, y: number) {
    return spawnCatalogUnit(session, { contentId, owner, x: fxFromJsonNumber(x), y: fxFromJsonNumber(y) });
  }
  function building(contentId: string, owner: number, tileX: number, tileY: number) {
    const id = spawnCatalogBuilding(session, { contentId, owner, tileX, tileY });
    world.match.buildingComplete[id] = 1;
    world.buildings.buildProgress[id] = fx(1);
    return id;
  }
  return { world, session, army: world.entities, economy, unit, building };
}

describe("Hearth orders and combat", () => {
  it("uses the full club cooldown in the combined air and ground simulation", () => {
    const { world, unit, economy, army } = arena();
    const id = unit("clubman", 0, 10, 10);
    const target = unit("civilian", 1, 10.75, 10);
    enqueueCommand(world, { type: "attack", playerId: 0, tick: 0, entityIds: [id], targetId: target, targetKind: "unit" });
    stepMatch(economy, { aiMode: "none" });
    const first = army.hp[target]!;
    expect(first).toBeLessThan(army.hpMax[target]!);
    const period = Math.round(registry.unitsById.get("clubman")!.attack_cooldown_s * SIM_TICK_HZ);
    for (let i = 1; i < period; i++) stepMatch(economy, { aiMode: "none" });
    expect(army.hp[target]).toBe(first);
    stepMatch(economy, { aiMode: "none" });
    expect(army.hp[target]).toBeLessThan(first);
  });

  it("saves a released stone, applies it at impact and never hits a replacement in the same slot", () => {
    const { world, session, army, unit } = arena();
    const from = unit("rock_slinger", 0, 10, 10);
    const target = unit("civilian", 1, 15, 10);
    const releases: number[][] = [];
    session.onSlingRelease = (id, to, building, due) => releases.push([id, to, Number(building), due]);
    enqueueCommand(world, { type: "attack", playerId: 0, tick: 0, entityIds: [from], targetId: target, targetKind: "unit" });
    stepAttackMove(world);
    const initial = army.hp[target]!;
    stepCombat(world);
    expect(army.hp[target]).toBe(initial);
    expect(releases).toEqual([[from, target, 0, SLING_FLIGHT_TICKS]]);
    const loaded = arena();
    deserializeSimWorld(serializeSimWorld(world), loaded.world);
    expect(computeSimStateHash64(loaded.world)).toBe(computeSimStateHash64(world));
    killUnit(session, target);
    const replacement = unit("civilian", 1, 15, 10);
    expect(replacement).toBe(target);
    killUnit(loaded.session, from);
    for (let t = 1; t <= SLING_FLIGHT_TICKS; t++) {
      world.tick = loaded.world.tick = t;
      stepCombat(world);
      stepCombat(loaded.world);
      if (t < SLING_FLIGHT_TICKS) expect(loaded.army.hp[target]).toBe(initial);
    }
    expect(loaded.army.hp[target]).toBeLessThan(initial);
    expect(army.hp[replacement]).toBe(initial);
  });

  it("attacks the near wall, destroys the blocker and frees population on casualties", () => {
    const { world, unit, building, session } = arena();
    const home = building("home_base", 1, 10, 10);
    const ram = unit("spiked_ram_cart", 0, 14.5, 12);
    world.players.pop[0] = 2;
    const base = computeDamage(session, ram, home, true);
    grantTech(world, 0, "tech_a1_mil");
    const upgraded = computeDamage(session, ram, home, true);
    expect(upgraded).toBeGreaterThan(base);
    expect(Math.abs(upgraded - base * 1.2)).toBeLessThan(1.5);
    world.buildings.hp[home] = upgraded;
    enqueueCommand(world, { type: "attackMove", playerId: 0, tick: 0, entityIds: [ram], x: fx(4), y: fx(12) });
    stepAttackMove(world);
    stepPathing(world);
    stepCombat(world);
    expect(world.buildings.alive[home]).toBe(0);
    stepPathing(world);
    expect(session.grid.isWalkable(12, 12, 0)).toBe(true);
    killUnit(session, ram);
    expect(world.players.pop[0]).toBe(0);
  });

  it("keeps ranks separate after marching around a wall and refuses hostile stop commands", () => {
    const { world, army, session, unit } = arena();
    const ids = ["clubman", "rock_slinger", "hearth_shaman", "clubman", "spiked_ram_cart", "trail_scout"]
      .map((type, i) => unit(type, 0, 7, 9 + i));
    session.grid.blockRect(11, 6, 2, 10);
    enqueueCommand(world, { type: "move", tick: 0, playerId: 0, entityIds: ids, x: fx(21), y: fx(10) });
    enqueueCommand(world, { type: "stop", tick: 0, playerId: 1, entityIds: ids });
    stepAttackMove(world);
    expect(ids.every(id => army.orderType[id] === ORDER_MOVE)).toBe(true);
    for (let i = 0; i < 250; i++) {
      stepPathing(world);
      world.tick++;
      for (const id of ids) {
        expect(session.grid.isWalkable(army.posX[id]! >> 16, army.posY[id]! >> 16, 0)).toBe(true);
      }
    }
    expect(ids.every(id => army.orderType[id] === ORDER_NONE && army.posX[id]! > fx(17))).toBe(true);
    const positions = ids.map(id => [army.posX[id]! >> 16, army.posY[id]! >> 16].join(","));
    expect(new Set(positions).size).toBe(ids.length);
    expect(army.posX[ids[0]!]).toBeGreaterThan(army.posX[ids[2]!]!);
  });

  it("keeps a focused squad spread around a target, even after losing sight during the approach", () => {
    const { world, army, unit } = arena();
    const target = unit("civilian", 1, 25, 16);
    const squad = Array.from({ length: 10 }, (_, i) => unit("clubman", 0, 7 - Math.floor(i / 5), 14 + i % 5));
    army.hp[target] = 30_000;
    enqueueCommand(world, { type: "attack", playerId: 0, tick: 0, entityIds: squad, targetId: target, targetKind: "unit" });
    for (let t = 0; t < 220; t++) {
      world.tick = t;
      stepAttackMove(world);
      stepPathing(world);
      stepCombat(world);
    }
    const fighters = squad.filter(id => army.cooldown[id]! > 0);
    expect(fighters.length).toBeGreaterThanOrEqual(5);
    expect(fighters.length).toBeLessThan(squad.length);
    for (const i of squad) for (const j of squad) {
      if (j >= i) continue;
      const dx = army.posX[i]! - army.posX[j]!, dy = army.posY[i]! - army.posY[j]!;
      expect(dx * dx + dy * dy).toBeGreaterThan(fxFromJsonNumber(0.35) ** 2);
    }
  });

  it("calls nearby idle defenders to a raided worker while preserving hold orders", () => {
    const { world, army, unit } = arena();
    const worker = unit("civilian", 0, 20, 10);
    const raider = unit("clubman", 1, 20.7, 10);
    const guard = unit("clubman", 0, 10, 10);
    const sentry = unit("rock_slinger", 0, 11, 11);
    const far = unit("clubman", 0, 4, 10);
    enqueueCommand(world, { type: "holdPosition", tick: 0, playerId: 0, entityIds: [sentry] });
    enqueueCommand(world, { type: "attack", tick: 0, playerId: 1, entityIds: [raider], targetId: worker, targetKind: "unit" });
    stepAttackMove(world);
    expect(army.orderType[guard]).toBe(ORDER_NONE);
    stepCombat(world);
    world.tick++;
    stepAttackMove(world);
    stepPathing(world);
    expect(army.orderType[guard]).toBe(ORDER_ATTACK_MOVE);
    expect(army.posX[guard]).toBeGreaterThan(fx(10));
    expect(army.orderType[sentry]).toBe(ORDER_HOLD);
    expect(army.orderType[far]).toBe(ORDER_NONE);
  });

  it("holds the line, heals nearby infantry and applies the warrior's third-hit armor crack", () => {
    const { world, army, unit, session } = arena();
    const hero = unit("hero_a1", 0, 10, 10);
    const target = unit("rock_slinger", 1, 10.9, 10);
    const shaman = unit("hearth_shaman", 0, 7, 10);
    const ram = unit("spiked_ram_cart", 0, 8, 10);
    const far = unit("civilian", 0, 25, 10);
    for (const id of [hero, ram, far]) army.hp[id] = army.hpMax[id]! - 20;
    enqueueCommand(world, { type: "attackMove", playerId: 0, tick: 0, entityIds: [shaman], x: fx(26), y: fx(10) });
    stepAttackMove(world);
    stepPathing(world);
    expect(army.posX[shaman]).toBe(fx(7));
    for (let t = 0; t < SIM_TICK_HZ; t++) {
      world.tick = t;
      stepHeroes(world);
    }
    expect(army.hp[hero]).toBe(army.hpMax[hero]! - 10);
    expect(army.hp[ram]).toBe(army.hpMax[ram]! - 20);
    expect(army.hp[far]).toBe(army.hpMax[far]! - 20);
    const normal = computeDamage(session, hero, target, false);
    expect(noteHeroStrike(world, hero, target, false)).toBe(false);
    expect(noteHeroStrike(world, hero, target, false)).toBe(false);
    expect(noteHeroStrike(world, hero, target, false)).toBe(true);
    expect(getAntiquity(world).armorCrackTicks[target]).toBe(4 * SIM_TICK_HZ);
    expect(computeDamage(session, hero, target, false)).toBeGreaterThan(normal);
    enqueueCommand(world, { type: "holdPosition", tick: world.tick, playerId: 0, entityIds: [hero] });
    stepAttackMove(world);
    stepPathing(world);
    expect(army.orderType[hero]).toBe(ORDER_HOLD);
    expect(army.posX[hero]).toBe(fx(10));
    enqueueCommand(world, { type: "move", tick: world.tick, playerId: 0, entityIds: [hero], x: fx(5), y: fx(8) });
    stepAttackMove(world);
    stepPathing(world);
    expect(army.posX[hero]).toBeLessThan(fx(10));
  });

  it("triages separate wounded allies without stacking, reviving, or healing self, enemies and distant units", () => {
    const { world, army, unit, session } = arena();
    const shaman = unit("hearth_shaman", 0, 10, 10);
    const full = unit("clubman", 0, 10.5, 10);
    const enemy = unit("rock_slinger", 1, 10, 11);
    const far = unit("clubman", 0, 16.25, 10);
    const fallen = unit("clubman", 0, 9.5, 10);
    const near = unit("clubman", 0, 12, 10);
    const second = unit("rock_slinger", 0, 8, 10);
    const waiting = unit("clubman", 0, 10, 14);
    for (const id of [shaman, enemy, far, near, second, waiting]) army.hp[id] = 15;
    killUnit(session, fallen);
    function heal() {
      for (let i = 0; i < SIM_TICK_HZ; i++) {
        stepHeroes(world);
        world.tick++;
      }
    }
    heal();
    expect(army.hp[shaman]).toBe(15);
    expect(army.hp[full]).toBe(army.hpMax[full]);
    expect(army.hp[enemy]).toBe(15);
    expect(army.hp[far]).toBe(15);
    expect(army.hp[fallen]).toBe(0);
    expect(army.hp[near]).toBe(25);
    expect(army.hp[second]).toBe(15);
    army.hp[shaman] = army.hpMax[shaman]!;
    unit("hearth_shaman", 0, 10.5, 10);
    heal();
    expect(army.hp[near]).toBe(35);
    expect(army.hp[second]).toBe(25);
    expect(army.hp[waiting]).toBe(15);
  });

  it("releases a healer's focus on a fallen enemy and lets an aggressive guard leave hold", () => {
    const { world, army, unit, session } = arena();
    const guard = unit("clubman", 0, 9, 10);
    const healer = unit("hearth_shaman", 0, 8, 10);
    const target = unit("civilian", 1, 13, 10);
    enqueueCommand(world, { type: "attack", tick: 0, playerId: 0, entityIds: [healer], targetId: target, targetKind: "unit" });
    enqueueCommand(world, { type: "holdPosition", tick: 0, playerId: 0, entityIds: [guard] });
    stepAttackMove(world);
    expect(army.orderTarget[healer]).toBe(target);
    expect(army.orderTarget[guard]).toBe(-1);
    enqueueCommand(world, { type: "stance", stance: "aggressive", tick: 0, playerId: 0, entityIds: [guard] });
    stepAttackMove(world);
    stepPathing(world);
    expect(army.posX[guard]).toBeGreaterThan(fx(9));
    killUnit(session, target);
    stepAttackMove(world);
    expect(army.orderType[healer]).toBe(ORDER_NONE);
    expect(army.orderTarget[healer]).toBe(-1);
  });

  it("resumes a hero combo and fractional healing on the same tick after a save", () => {
    const { world, army, unit } = arena();
    const hero = unit("hero_a1", 0, 10, 10);
    unit("hearth_shaman", 0, 8, 10);
    const target = unit("rock_slinger", 1, 10.9, 10);
    army.hp[hero] = army.hpMax[hero]! - 20;
    noteHeroStrike(world, hero, target, false);
    noteHeroStrike(world, hero, target, false);
    stepHeroes(world);
    expect(getAntiquity(world).healFracFx[hero]).not.toBe(0);
    const copy = arena();
    deserializeSimWorld(serializeSimWorld(world), copy.world);
    for (const w of [world, copy.world]) {
      expect(noteHeroStrike(w, hero, target, false)).toBe(true);
      stepHeroes(w);
      expect(w.entities.hp[hero]).toBe(w.entities.hpMax[hero]! - 19);
      expect(getAntiquity(w).armorCrackTicks[target]).toBe(4 * SIM_TICK_HZ - 1);
    }
    expect(computeSimStateHash64(copy.world)).toBe(computeSimStateHash64(world));
  });

  it("walks to a repair site, stays outside the footprint and returns to idle", () => {
    const { world, economy, army, unit, building } = arena();
    const base = building("home_base", 0, 10, 10);
    const worker = unit("civilian", 0, 20, 12);
    const full = world.buildings.hpMax[base]!;
    world.buildings.hp[base] = full - 48;
    enqueueCommand(world, { type: "repair", tick: 0, playerId: 0, entityIds: [worker], buildingSlot: base });
    stepProduction(economy);
    expect(world.buildings.hp[base]).toBe(full - 48);
    for (let i = 0; i < 120; i++) {
      world.tick++;
      stepProduction(economy);
      stepPathing(world);
      const x = army.posX[worker]! >> 16, y = army.posY[worker]! >> 16;
      expect(x < 10 || y < 10 || x >= 14 || y >= 14).toBe(true);
    }
    expect(world.buildings.hp[base]).toBe(full);
    expect(army.orderType[worker]).toBe(ORDER_NONE);
  });

  it("settles the same paths lazily as a full field, including after a new obstruction", () => {
    const grid = new NavGrid(24, 24);
    const cache = new FlowFieldCache();
    for (const length of [7, 12]) {
      grid.blockRect(12, 4, 1, length);
      const full = buildFlowField(grid, 16, 11, 0);
      for (const x of [17, 7, 20, 5]) {
        const partial = cache.get(grid, 16, 11, 0, grid.index(x, 11));
        expect(sampleFlow(grid, partial, x, 11)).toEqual(sampleFlow(grid, full, x, 11));
        expect(partial.integration[grid.index(x, 11)]).toBe(full.integration[grid.index(x, 11)]);
      }
    }
  });

  it("does not charge for duplicate technologies or overflow, and releases completed recruits to the rally", () => {
    const { economy, building, world, army } = arena();
    const home = building("home_base", 0, 10, 10);
    const silo = building("granary_silo", 0, 15, 10);
    const otherSilo = building("granary_silo", 0, 18, 10);
    expect(beginResearch(economy, 0, silo, "tech_a1_eco").ok).toBe(true);
    const after = world.players.stock.slice();
    expect(beginResearch(economy, 0, otherSilo, "tech_a1_eco").ok).toBe(false);
    expect(world.players.stock).toEqual(after);
    for (let i = 0; i < QUEUE_SLOT_CAP; i++) expect(enqueueTrain(economy, 0, home, "civilian").ok).toBe(true);
    const full = world.players.stock.slice();
    expect(enqueueTrain(economy, 0, home, "civilian").ok).toBe(false);
    expect(beginResearch(economy, 0, home, "tech_a1_util").ok).toBe(false);
    expect(beginAgeUp(economy, 0, home).ok).toBe(false);
    expect(world.players.stock).toEqual(full);
    enqueueCommand(world, { type: "rally", tick: 0, playerId: 0, buildingSlot: home, x: fx(23), y: fx(11) });
    economy.queues[home]![0]!.remainingFx = 1;
    world.players.popCap[0] = 0;
    stepProduction(economy);
    expect(army.count).toBe(0);
    expect(economy.queues[home]).toHaveLength(QUEUE_SLOT_CAP);
    world.players.popCap[0] = 1;
    stepProduction(economy);
    expect(army.orderType[0]).toBe(ORDER_MOVE);
    expect(army.orderX[0]).toBe(fx(23));
    expect(army.orderY[0]).toBe(fx(11));
    expect(economy.queues[home]).toHaveLength(QUEUE_SLOT_CAP - 1);
  });

  it("refunds only the visible last unit or research, including after a save, with no income credit", () => {
    const { world, economy, building } = arena();
    const home = building("home_base", 0, 10, 10);
    const original = world.players.stock.slice();
    expect(enqueueTrain(economy, 0, home, "civilian").ok).toBe(true);
    const afterUnit = world.players.stock.slice();
    expect(beginResearch(economy, 0, home, "tech_a1_util").ok).toBe(true);
    const paid = world.players.stock.slice();
    const cancel = { type: "cancelLast" as const, tick: 2, playerId: 0, buildingSlot: home, expectedLength: 2 };
    const replay = {
      header: { seed: 33, playerCount: 2, mapTypeId: "river_valley", mapSizeId: "tiny", popCap: 25, durationTicks: 10 },
      commands: [cancel],
    };
    expect(decodeReplay(encodeReplay(replay))).toEqual(replay);
    enqueueCommand(world, { ...cancel, playerId: 1, tick: 0 });
    enqueueCommand(world, { ...cancel, expectedLength: 1, tick: 0 });
    enqueueCommand(world, cancel);
    enqueueCommand(world, cancel);
    stepProduction(economy);
    expect(world.players.stock).toEqual(paid);
    const copy = arena();
    deserializeSimWorld(serializeSimWorld(world), copy.world);
    restoreProduction(copy.economy);
    const before = computeSimStateHash64(world);
    copy.world.commandQueue.commands[0] = { ...cancel, expectedLength: 3 };
    expect(computeSimStateHash64(copy.world)).not.toBe(before);
    copy.world.commandQueue.commands[0] = cancel;
    expect(computeSimStateHash64(copy.world)).toBe(before);
    let deliveries = 0;
    for (const session of [economy, copy.economy]) {
      const w = session.world;
      session.onDeposit = () => deliveries++;
      w.tick = 2;
      stepProduction(session);
      expect(w.players.stock).toEqual(afterUnit);
      expect(w.buildings.queueCount[home]).toBe(1);
      expect(session.queues[home]![0]!.id).toBe("civilian");
      enqueueCommand(w, { ...cancel, expectedLength: 1 });
      stepProduction(session);
      expect(w.buildings.queueCount[home]).toBe(0);
      expect(w.players.stock).toEqual(original);
      expect(w.entities.count).toBe(0);
    }
    expect(deliveries).toBe(0);
    expect(computeSimStateHash64(copy.world)).toBe(computeSimStateHash64(world));
  });

  it("does not cancel an age advance or a later-age unit", () => {
    const { world, economy, building } = arena();
    const home = building("home_base", 0, 10, 10);
    const camp = building("war_camp", 0, 16, 10);
    expect(beginAgeUp(economy, 0, home).ok).toBe(true);
    const afterAdvance = world.players.stock.slice();
    enqueueCommand(world, { type: "cancelLast", tick: 0, playerId: 0, buildingSlot: home, expectedLength: 1 });
    stepProduction(economy);
    expect(world.players.stock).toEqual(afterAdvance);
    expect(economy.queues[home]![0]!.kind).toBe("age");
    world.players.age[0] = 2;
    expect(enqueueTrain(economy, 0, camp, "flint_spearman").ok).toBe(true);
    const afterTraining = world.players.stock.slice();
    enqueueCommand(world, { type: "cancelLast", tick: 0, playerId: 0, buildingSlot: camp, expectedLength: 1 });
    stepProduction(economy);
    expect(world.players.stock).toEqual(afterTraining);
    expect(economy.queues[camp]![0]!.id).toBe("flint_spearman");
  });

  it("opens a prior LMS1 payload without inheriting state from the active battle", () => {
    const { world, unit } = arena();
    const hero = unit("hero_a1", 0, 10, 10);
    const m = world.match;
    const saved = serializeSimWorld(world);
    const trailerBytes = 4 + [m.rallyX, m.rallyY, m.formationCell, m.healFracFx, m.heroHitCount,
      m.heroFirstStrike, m.heroShieldHp, m.armorCrackTicks, m.hpBonusApplied].reduce((n, a) => n + a.byteLength, 0);
    const legacy = saved.slice(0, saved.byteLength - trailerBytes);
    m.rallyX[0] = fx(24);
    m.formationCell[hero] = 12;
    m.heroHitCount[hero] = 2;
    m.slingImpacts.push({ due: 4, target: hero, building: false, owner: 1, damage: 9 });
    deserializeSimWorld(legacy, world);
    expect(m.rallyX[0]).toBe(-1);
    expect(m.formationCell[hero]).toBe(-1);
    expect(m.heroHitCount[hero]).toBe(0);
    expect(m.slingImpacts).toHaveLength(0);
    expect(world.entities.alive[hero]).toBe(1);
  });

  it.each(["live", "depleted", "herd", "full", "unreachable", "ground"])(
    "dispatches a trained worker correctly for a %s rally", (kind) => {
      const { world, economy, army, building } = arena();
      const home = building("home_base", 0, 10, 10);
      const site = spawnResourceSite(world, { resourceIndex: 3, tileX: 18, tileY: 11, remaining: kind === "depleted" ? 0 : 500 });
      economy.siteKind[site] = kind === "herd" ? SiteKind.Deer : SiteKind.Stone;
      if (kind === "full") world.resourceSites.gatherers[site] = 6;
      if (kind === "unreachable") {
        for (let y = 0; y < world.match.mapHeight; y++) world.match.occupied[y * world.match.mapWidth + 16] = 1;
      }
      const x = fxFromJsonNumber(kind === "ground" ? 18.25 : 18.5), y = fxFromJsonNumber(11.5);
      enqueueCommand(world, { type: "rally", tick: 0, playerId: 0, buildingSlot: home, x, y });
      expect(enqueueTrain(economy, 0, home, "civilian").ok).toBe(true);
      economy.queues[home]![0]!.remainingFx = 1;
      stepProduction(economy);
      expect(army.orderType[0]).toBe(kind === "live" ? OrderKind.Gather : OrderKind.Move);
      expect(economy.assignedSite[0]).toBe(kind === "live" ? site : -1);
      if (kind === "live") {
        expect(world.resourceSites.gatherers[site]).toBe(1);
        expect(army.orderTarget[0]).toBe(site);
      } else {
        expect(army.orderX[0]).toBe(x);
        expect(army.orderY[0]).toBe(y);
      }
    },
  );

  it("banks a partial cart at the chosen silo exactly once, then resumes the same site after saving", () => {
    const { world, economy, army, building, unit } = arena();
    const home = building("home_base", 0, 21, 12);
    const silo = building("granary_silo", 0, 13, 12);
    economy.populated[silo] = 8;
    const site = spawnResourceSite(world, { resourceIndex: 0, tileX: 18, tileY: 12, remaining: 100 });
    const worker = unit("civilian", 0, 19.5, 12.5);
    expect(assignGather(economy, worker, site).ok).toBe(true);
    function tick(s: typeof economy) {
      stepGather(s);
      stepPathing(s.world);
      s.world.tick++;
    }
    while (economy.carryAmount[worker]! < 3 && world.tick < 160) tick(economy);
    expect(economy.carryAmount[worker]).toBe(3);
    const order = { type: "deliver" as const, tick: world.tick + 1, playerId: 0, entityIds: [worker, worker], buildingSlot: silo };
    const replay = {
      header: { seed: 33, playerCount: 2, mapTypeId: "river_valley", mapSizeId: "tiny", popCap: 25, durationTicks: 210 },
      commands: [order],
    };
    expect(decodeReplay(encodeReplay(replay))).toEqual(replay);
    enqueueCommand(world, order);
    const queued = arena();
    deserializeSimWorld(serializeSimWorld(world), queued.world);
    expect(computeSimStateHash64(queued.world)).toBe(computeSimStateHash64(world));
    queued.world.commandQueue.commands[0] = { ...order, buildingSlot: home };
    expect(computeSimStateHash64(queued.world)).not.toBe(computeSimStateHash64(world));
    tick(economy);
    expect(army.orderType[worker]).toBe(OrderKind.Gather);
    tick(economy);
    expect(army.orderType[worker]).toBe(OrderKind.Dropoff);
    expect(economy.dropoffSlot[worker]).toBe(silo);
    expect(world.players.stock[0]).toBe(2000);
    const copy = arena();
    deserializeSimWorld(serializeSimWorld(world), copy.world);
    const delivered: number[][] = [];
    economy.onDeposit = (player, resource, amount, hub) => delivered.push([player, resource, amount, hub!]);
    for (let i = 0; i < 80 && economy.carryAmount[worker]; i++) {
      tick(economy);
      tick(copy.economy);
    }
    expect(delivered).toEqual([[0, 0, 4, silo]]);
    expect(world.players.stock[0]).toBe(2004);
    expect(army.orderType[worker]).toBe(OrderKind.Gather);
    expect(army.orderTarget[worker]).toBe(site);
    expect(world.resourceSites.gatherers[site]).toBe(1);
    expect(computeSimStateHash64(copy.world)).toBe(computeSimStateHash64(world));
  });

  it("delivers only compatible loads from living friendly workers and returns unattached workers to idle", () => {
    const { world, economy, army, building, unit } = arena();
    const yard = building("timber_yard", 0, 10, 10);
    const carriers = Array.from({ length: 7 }, (_, i) =>
      unit(i === 3 ? "clubman" : "civilian", i === 4 ? 1 : 0, 17.5, 10.5 + i));
    economy.carryResource.set([2, 0, 2, 2, 2, 2, 2]);
    economy.carryAmount.set([7, 3, 0, 3, 4, 5, 30]);
    army.alive[5] = 0;
    enqueueCommand(world, { type: "deliver", tick: 0, playerId: 0, entityIds: carriers, buildingSlot: yard });
    for (let i = 0; i < 100; i++) {
      stepGather(economy);
      stepPathing(world);
      world.tick++;
    }
    expect(Array.from(economy.carryAmount.slice(0, 7))).toEqual([0, 3, 0, 3, 4, 5, 30]);
    expect(world.players.stock[2]).toBe(2007);
    expect(world.players.stock[0]).toBe(2000);
    expect(army.orderType[0]).toBe(ORDER_NONE);
    expect(army.orderTarget[0]).toBe(-1);
    expect(economy.assignedSite[0]).toBe(-1);
  });

  it("keeps cargo when a named drop-off disappears, even if its slot is reused", () => {
    const { world, session, economy, army, building, unit } = arena();
    const home = building("home_base", 0, 9, 10);
    const enemy = building("home_base", 1, 21, 10);
    const worker = unit("civilian", 0, 17.5, 10.5);
    economy.carryResource[worker] = 2;
    economy.carryAmount[worker] = 4;
    world.tick = 100;
    const order = { type: "deliver" as const, tick: 100, playerId: 0, entityIds: [worker], buildingSlot: home };
    enqueueCommand(world, { ...order, tick: 0 });
    enqueueCommand(world, { ...order, buildingSlot: enemy });
    enqueueCommand(world, { ...order, playerId: 1 });
    stepGather(economy);
    expect(army.orderType[worker]).toBe(ORDER_NONE);
    economy.buildingComplete[home] = 0;
    enqueueCommand(world, order);
    stepGather(economy);
    expect(army.orderType[worker]).toBe(ORDER_NONE);
    economy.buildingComplete[home] = 1;
    enqueueCommand(world, order);
    stepGather(economy);
    expect(army.orderType[worker]).toBe(OrderKind.Dropoff);
    killBuilding(session, home);
    expect(building("home_base", 0, 8, 8)).toBe(home);
    stepGather(economy);
    expect(army.orderType[worker]).toBe(ORDER_NONE);
    expect(economy.carryAmount[worker]).toBe(4);
    expect(world.players.stock[2]).toBe(2000);
  });

  it("deploys two marching columns across a fighting front without piling up", () => {
    const { world, army, unit } = arena();
    const sides: number[][] = [[], []];
    for (let i = 0; i < 20; i++) for (let p = 0; p < 2; p++) {
      sides[p]!.push(unit("clubman", p, 6 + p * 12 + i % 10, 16 + Math.floor(i / 10)));
    }
    for (let p = 0; p < 2; p++) enqueueCommand(world, {
      type: "attackMove", playerId: p, tick: 0, entityIds: sides[p]!, x: fx(p === 0 ? 21 : 12), y: fx(16),
    });
    for (let t = 0; t < 80; t++) {
      world.tick = t;
      stepAttackMove(world);
      stepPathing(world);
      stepCombat(world);
    }
    for (const side of sides) {
      expect(side.filter(i => army.cooldown[i]! > 0).length).toBeGreaterThan(3);
      expect(side.some(i => army.hp[i]! < army.hpMax[i]!)).toBe(true);
    }
    const living = sides.flat().filter(i => army.alive[i]);
    const front = living.map(i => army.posY[i]!);
    expect(Math.max(...front) - Math.min(...front)).toBeGreaterThan(fx(6));
    let overlaps = 0;
    for (const i of living) for (const j of living) {
      if (i <= j) continue;
      const dx = army.posX[i]! - army.posX[j]!, dy = army.posY[i]! - army.posY[j]!;
      if (dx * dx + dy * dy < fxFromJsonNumber(0.5) ** 2) overlaps++;
    }
    expect(overlaps).toBeLessThan(3);
  });

  it("files through a one-tile pass and opens out without stacking", () => {
    const { world, session, army, unit } = arena();
    const group = Array.from({ length: 16 }, (_, i) => unit("clubman", 0, 7 - Math.floor(i / 4), 17 + i % 4));
    session.grid.blockRect(19, 0, 1, 19);
    session.grid.blockRect(19, 20, 1, 20);
    enqueueCommand(world, { type: "move", tick: 0, playerId: 0, entityIds: group, x: fx(29), y: fx(19) });
    let worst = 0;
    for (let t = 0; t < 300; t++) {
      world.tick = t;
      stepAttackMove(world);
      stepPathing(world);
      let overlaps = 0;
      for (const i of group) for (const j of group) {
        if (j >= i) continue;
        const dx = army.posX[i]! - army.posX[j]!, dy = army.posY[i]! - army.posY[j]!;
        if (dx * dx + dy * dy < (fx(1) / 2) ** 2) overlaps++;
      }
      worst = Math.max(worst, overlaps);
      if (group.every(id => army.orderType[id] === ORDER_NONE)) break;
    }
    expect(worst).toBeLessThan(3);
    expect(group.every(id => army.posX[id]! > fx(26) && army.orderType[id] === ORDER_NONE)).toBe(true);
  });

  it("approaches a sealed bank, then uses a new opening on the next order", () => {
    const { world, session, army, unit } = arena();
    const group = Array.from({ length: 6 }, (_, i) => unit("clubman", 0, 7, 17 + i));
    session.grid.blockRect(19, 0, 1, 40);
    function march() {
      enqueueCommand(world, { type: "move", tick: world.tick, playerId: 0, entityIds: group, x: fx(28), y: fx(19) });
      for (let t = 0; t < 280; t++) {
        stepAttackMove(world);
        stepPathing(world);
        world.tick++;
        if (group.every(id => army.orderType[id] === ORDER_NONE)) break;
      }
    }
    march();
    expect(group.every(id => army.posX[id]! > fx(16) && army.posX[id]! < fx(19))).toBe(true);
    session.grid.manualBlocked[session.grid.index(19, 19)] = 0;
    march();
    expect(group.every(id => army.posX[id]! > fx(26) && army.orderType[id] === ORDER_NONE)).toBe(true);
  });

  it("waits for a spotter before acquiring units or buildings above a cliff", () => {
    const { world, army, session, unit, building } = arena();
    const slinger = unit("rock_slinger", 0, 9.5, 10.5);
    const enemy = unit("clubman", 1, 13.5, 10.5);
    building("dwelling", 1, 13, 12);
    for (let y = 9; y <= 14; y++) for (let x = 12; x <= 16; x++) {
      world.match.elevation[session.grid.index(x, y)] = 3;
    }
    enqueueCommand(world, { type: "attackMove", playerId: 0, tick: 0, entityIds: [slinger], x: fx(9), y: fx(25) });
    stepAttackMove(world);
    expect(army.orderTarget[slinger]).toBe(-1);
    stepFog(world);
    stepAttackMove(world);
    expect(army.orderTarget[slinger]).toBe(-1);
    unit("trail_scout", 0, 15.5, 10.5);
    stepFog(world);
    stepAttackMove(world);
    expect(army.orderTarget[slinger]).toBe(enemy);
  });

  it("keeps infantry on their bank while slingers fire, then permits a direct attack via the distant ford", () => {
    const { world, army, session, unit } = arena();
    const fighter = unit("clubman", 0, 9.5, 10.5);
    const ranged = unit("rock_slinger", 0, 9.5, 11.5);
    const enemy = unit("civilian", 1, 13.5, 10.5);
    session.grid.blockRect(11, 0, 1, 23);
    enqueueCommand(world, { type: "attackMove", playerId: 0, tick: 0, entityIds: [fighter, ranged], x: fx(9), y: fx(25) });
    stepAttackMove(world);
    expect(army.orderTarget[fighter]).toBe(-1);
    expect(army.orderTarget[ranged]).toBe(enemy);
    // A previous order may have expanded a full field to this tile.
    // The local reachability check must give exactly the same answer.
    session.flowCache.get(session.grid, 13, 10, 0);
    stepAttackMove(world);
    expect(army.orderTarget[fighter]).toBe(-1);
    enqueueCommand(world, { type: "attack", playerId: 0, tick: 0, entityIds: [fighter], targetId: enemy, targetKind: "unit" });
    for (let t = 0; t < 300; t++) {
      world.tick = t;
      stepAttackMove(world);
      stepPathing(world);
    }
    expect(army.posX[fighter]).toBeGreaterThan(fx(12));
    expect(army.orderTarget[fighter]).toBe(enemy);
  });

  it("lets a march answer an enemy around a short obstruction and drop it after the channel closes", () => {
    const { world, army, session, unit } = arena();
    const fighter = unit("clubman", 0, 9.5, 10.5);
    const enemy = unit("civilian", 1, 13.5, 10.5);
    session.grid.blockRect(11, 10, 1, 1);
    enqueueCommand(world, { type: "attackMove", playerId: 0, tick: 0, entityIds: [fighter], x: fx(9), y: fx(25) });
    stepAttackMove(world);
    expect(army.orderTarget[fighter]).toBe(enemy);
    session.grid.blockRect(11, 0, 1, 40);
    for (let t = 1; t < 200; t++) {
      world.tick = t;
      stepAttackMove(world);
      stepPathing(world);
    }
    expect(army.orderTarget[fighter]).toBe(-1);
    expect(army.posX[fighter]).toBeLessThan(fx(11));
    expect(army.posY[fighter]).toBeGreaterThan(fx(24));
  });

  it("keeps a healer behind a healthy combat line and steps slingers back only on attack-move", () => {
    const { world, army, unit } = arena();
    const ranged = unit("rock_slinger", 0, 10, 10);
    const guard = unit("clubman", 0, 11, 10);
    const healer = unit("hearth_shaman", 0, 6, 10);
    const target = unit("clubman", 1, 12.5, 10);
    army.cooldown[ranged] = 17;
    enqueueCommand(world, { type: "attackMove", tick: 0, playerId: 0, entityIds: [ranged, guard, healer], x: fx(24), y: fx(10) });
    stepAttackMove(world);
    stepPathing(world);
    expect(army.posX[ranged]).toBeLessThan(fx(10));
    expect(army.posX[healer]).toBe(fx(6));
    const before = army.posX[ranged];
    enqueueCommand(world, { type: "attack", tick: 1, playerId: 0, entityIds: [ranged], targetKind: "unit", targetId: target });
    enqueueCommand(world, { type: "move", tick: 1, playerId: 0, entityIds: [healer], x: fx(20), y: fx(14) });
    world.tick++;
    stepAttackMove(world);
    stepPathing(world);
    expect(army.posX[ranged]).toBe(before);
    expect(army.posX[healer]).toBeGreaterThan(fx(6));
  });

  it("sends a small opening patrol on Normal and keeps home defenders on Hard", () => {
    const { world, session } = createDawnRuntime(registry, 1, 2, {
      mapType: "river_valley", mapSize: "tiny", lobby: { startAge: 1, endAge: 1, mapTypeId: "river_valley", mapSizeId: "tiny", seed: 1 },
    });
    const x = world.buildings.tileX[1]!, y = world.buildings.tileY[1]!;
    for (let i = 0; i < 8; i++) spawnCatalogUnit(session, {
      contentId: i % 2 ? "rock_slinger" : "clubman", owner: 1, x: fx(x + 5), y: fx(y + i - 2),
    });
    const patrol = (seconds: number, difficulty: "easy" | "normal" | "hard") => {
      world.tick = seconds * SIM_TICK_HZ + 3;
      return stepAIOpponent(world, 1, difficulty).find(cmd => cmd.type === "attackMove");
    };
    expect(patrol(225, "normal")).toBeUndefined();
    expect(patrol(232, "normal")?.entityIds).toHaveLength(3);
    expect(patrol(233, "normal")).toBeUndefined();
    expect(patrol(232, "easy")).toBeUndefined();
    expect(patrol(322, "easy")?.entityIds).toHaveLength(2);
    const hard = patrol(135, "hard");
    expect(hard?.entityIds).toHaveLength(5);
    enqueueCommand(world, hard!);
    stepAttackMove(world);
    expect(patrol(136, "hard")).toBeUndefined();
  });

  it("prevents a spare sovereign from invalidating the victory condition",()=>{
    const match=createDawnRuntime(registry,1,2,{
      mapType:"river_valley",mapSize:"tiny",
      lobby:{startAge:1,endAge:1,gameModeId:"sovereign_hero",mapTypeId:"river_valley",mapSizeId:"tiny",seed:1},
    });
    const buildings=match.world.buildings;
    const home=buildings.owner.findIndex((owner,i)=>owner===0 && buildings.alive[i]===1 &&
      registry.buildings[buildings.typeIndex[i]!]!.id==="home_base");
    expect(enqueueTrain(match.economy,0,home,"hero_a1")).toEqual({ok:false,reason:"unique sovereign"});
    expect(enqueueTrain(match.economy,0,home,"civilian").ok).toBe(true);
  });

  it("posts the Sovereign at home during an army sortie, resists lures and recalls a displaced ruler", () => {
    const { world, session, unitIds } = createDawnRuntime(registry, 1, 2, {
      mapType: "river_valley", mapSize: "tiny",
      lobby: { startAge: 1, endAge: 1, gameModeId: "sovereign_hero", mapTypeId: "river_valley", mapSizeId: "tiny", seed: 1 },
    });
    const { entities: e, buildings: b } = world;
    const king = e.owner.findIndex((owner, i) => owner === 1 && unitIds[e.typeIndex[i]!] === "hero_a1");
    expect(king).toBeGreaterThanOrEqual(0);
    const x = e.posX[king]!, y = e.posY[king]!;
    for (let i = 0; i < 9; i++) spawnCatalogUnit(session, {
      contentId: "clubman", owner: 1, x: fx(b.tileX[1]! - 2), y: fx(b.tileY[1]! + i - 2),
    });
    function commandAt(seconds: number) {
      world.tick = seconds * SIM_TICK_HZ + 3;
      const commands = stepAIOpponent(world, 1, "hard");
      for (const command of commands) enqueueCommand(world, command);
      stepAttackMove(world);
      return commands;
    }
    const sortie = commandAt(425).find(c => c.type === "attackMove");
    expect(sortie?.entityIds).toHaveLength(9);
    expect(sortie?.entityIds).not.toContain(king);
    expect(e.orderType[king]).toBe(ORDER_HOLD);
    const lure = spawnCatalogUnit(session, { contentId: "clubman", owner: 0, x: x + fx(3), y });
    session.fog[1]!.fill(2);
    commandAt(426);
    stepPathing(world);
    expect(e.orderType[king]).toBe(ORDER_HOLD);
    expect([e.posX[king], e.posY[king]]).toEqual([x, y]);
    e.posX[lure] = x + (fx(1) >> 1);
    commandAt(427);
    stepCombat(world);
    expect(e.cooldown[king]).toBeGreaterThan(0);
    // Previous-version saves can already have a king marching into battle.
    e.posX[king] = x - fx(16);
    e.orderType[king] = ORDER_ATTACK_MOVE;
    commandAt(428);
    expect(e.orderType[king]).toBe(ORDER_MOVE);
    expect(Math.abs(e.orderX[king]! - fx(b.tileX[1]! + 2))).toBeLessThan(fx(5));
  });

  it("ends Hearth conquest when only stranded structures remain, without eliminating a usable camp", () => {
    for (const endAge of [1, 2]) {
      const { world, session, economy } = createDawnRuntime(registry, 1, 2, {
        mapType: "river_valley", mapSize: "tiny",
        lobby: { startAge: 1, endAge, gameModeId: "standard", mapTypeId: "river_valley", mapSizeId: "tiny", seed: 1 },
      });
      const { entities: e } = world;
      for (let i = 0; i < e.count; i++) if (e.owner[i] === 1) killUnit(session, i);
      world.buildings.alive[1] = 0;
      const farm = spawnCatalogBuilding(session, { owner: 1, contentId: "farm_plot", tileX: 60, tileY: 40 });
      const pit = spawnCatalogBuilding(session, { owner: 1, contentId: "cartwright_pit", tileX: 62, tileY: 40 });
      economy.buildingComplete[pit] = economy.buildingComplete[farm] = 1;
      world.players.popCap[1] = 20;
      expect(stepVictory(economy)).toBe(-1);
      world.players.popCap[1] = 0;
      expect(stepVictory(economy)).toBe(endAge === 1 ? 0 : -1);
    }
  });

  it("settles Nomad workers instead of marching them into combat", () => {
    const rt = createDawnRuntime(registry, 1, 2, {
      mapType: "river_valley", mapSize: "tiny", lobby: {
        startAge: 1, endAge: 1, mapTypeId: "river_valley", mapSizeId: "tiny", seed: 1,
        startingUnits: "Nomad (6 Civilians only)",
      },
    });
    expect(rt.world.buildings.alive.some(Boolean)).toBe(false);
    for (let i = 0; i < 40 * SIM_TICK_HZ; i++) stepDawnRuntime(rt, "all", "normal");
    const { world, buildingIds } = rt;
    for (let p = 0; p < 2; p++) {
      const home = world.buildings.owner.findIndex((owner, i) => owner === p && !!world.buildings.alive[i] &&
        buildingIds[world.buildings.typeIndex[i]!] === "home_base");
      expect(home).toBeGreaterThanOrEqual(0);
      expect(world.match.buildingComplete[home]).toBe(1);
      expect(world.players.pop[p]).toBeGreaterThan(6);
    }
  });

  it("grows a staffed economy and trains a fighting force without any higher-age reserve", () => {
    const runtime = createDawnRuntime(registry, 1, 2, {
      mapType: "river_valley", mapSize: "tiny", lobby: { startAge: 1, endAge: 1, mapTypeId: "river_valley", mapSizeId: "tiny", seed: 1 },
    });
    while (runtime.world.tick < 62 * SIM_TICK_HZ) stepDawnRuntime(runtime, "all", "normal");
    const save = serializeSimWorld(runtime.world);
    while (runtime.world.tick < 95 * SIM_TICK_HZ) stepDawnRuntime(runtime, "all", "normal");
    const expected = computeSimStateHash64(runtime.world);
    grantTech(runtime.world, 1, "tech_a1_mil");
    restoreDawnGame(runtime, save);
    while (runtime.world.tick < 95 * SIM_TICK_HZ) stepDawnRuntime(runtime, "all", "normal");
    expect(playerHasTech(runtime.world, 1, "tech_a1_mil")).toBe(false);
    expect(computeSimStateHash64(runtime.world)).toBe(expected);
    const { world, unitIds } = runtime;
    for (let player = 0; player <= 1; player++) {
      const owned: string[] = [];
      for (let i = 0; i < world.entities.count; i++) {
        if (world.entities.owner[i] === player && world.entities.alive[i]) owned.push(unitIds[world.entities.typeIndex[i]!]!);
      }
      expect(world.players.age[player]).toBe(1);
      expect(owned.filter(id => id === "civilian").length).toBeGreaterThan(6);
      expect(owned).toContain("clubman");
    }
  }, 60_000);
});
