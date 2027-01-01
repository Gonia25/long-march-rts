import { encodeLmr1Snapshot } from "../../src/sim/serialization/renderSnapshot";
import { ANIM_BIT_DELAY } from "../../src/sim/world/siteDisplay";
import { decodeRenderSnapshot } from "../../src/render/snapshot";
import { swings } from "../../src/render/vfx/detect";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromJsonNumber as fx } from "../../src/sim/math/fixed";
import { attachCombatPathing, spawnCatalogBuilding, spawnCatalogUnit } from "../../src/sim/pathing";
import { ORDER_ATTACK, ORDER_HOLD, TARGET_BUILDING, TARGET_UNIT } from "../../src/sim/pathing/session";
import { computeDamage, stepCombat } from "../../src/sim/systems/combat";
import { heroSpeedFactorFx, stepHeroes } from "../../src/sim/systems/heroes";
import { getAntiquity, grantTech, stepMorale } from "../../src/sim/systems/morale";
import { SIM_TICK_HZ } from "../../src/sim/world/clock";
import { createSimWorld } from "../../src/sim/worldState";

const registry = DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name => [
  name.slice(0, -5), JSON.parse(readFileSync("data/" + name, "utf8")),
])) as unknown as DataBundleInput);
const docs = {
  gameDesignDocument: readFileSync("docs/GAME_DESIGN_DOCUMENT.md", "utf8"),
  buildPlan: readFileSync("docs/BUILD_PLAN.md", "utf8"),
};

function arena() {
  const world = createSimWorld({ registry, seed: 734, playerCount: 2 });
  const session = attachCombatPathing(world, registry, { width: 40, height: 40, docs });
  const { entities: e, buildings: b } = world;
  world.players.age.fill(18);
  const unit = (contentId: string, owner: number, x: number, y = 10) =>
    spawnCatalogUnit(session, { contentId, owner, x: fx(x), y: fx(y) });
  const fire = (slot: number, target: number, building = false) => {
    e.orderType[slot] = ORDER_ATTACK;
    e.orderTarget[slot] = target;
    session.targetKind[slot] = building ? TARGET_BUILDING : TARGET_UNIT;
    e.cooldown[slot] = 0;
    const table = building ? b : e;
    const before = table.hp[target]!;
    stepCombat(world);
    e.orderType[slot] = 0;
    e.orderTarget[slot] = -1;
    session.targetKind[slot] = 0;
    return before - table.hp[target]!;
  };
  const hit = (slot: number) => e.hpMax[slot]! - e.hp[slot]!;
  return { world, session, e, b, unit, fire, hit, a: getAntiquity(world) };
}

describe("Warrior Heroes, Ages 7 to 18", () => {
  it("alternates the matchlock salvo on siege targets and handles close range", () => {
    const { unit, fire } = arena();
    const hero = unit("hero_a7", 0, 10);
    const cannon = unit("rocket_artillery", 1, 13);
    const first = fire(hero, cannon);
    const second = fire(hero, cannon);
    expect(first).toBeGreaterThan(second);
    expect(Math.abs(first - second * 1.4)).toBeLessThan(2);
    expect(fire(hero, unit("line_musketeer", 1, 10.1))).toBeGreaterThan(0);
  });

  it("counters only the first musket round in the recovery window and shortens hero cooldowns through research", () => {
    const { world, unit, fire, hit, e, a } = arena();
    const hero = unit("hero_a8", 0, 10);
    const enemy = unit("line_musketeer", 1, 14);
    expect(fire(enemy, hero)).toBe(0);
    expect(hit(enemy)).toBeGreaterThan(0);
    expect(a.commanderReady[hero]).toBe(6 * SIM_TICK_HZ);
    expect(fire(enemy, hero)).toBeGreaterThan(0);
    world.tick = 6 * SIM_TICK_HZ;
    grantTech(world, 0, "tech_a8_util");
    expect(fire(enemy, hero)).toBe(0);
    expect(a.commanderReady[hero]! - world.tick).toBe(96);
    fire(hero, unit("main_battle_tank", 1, 13));
    expect(e.cooldown[hero]).toBe(20);
  });

  it("vents only when encircled and the steam slow expires after one weapon cycle", () => {
    const { world, unit, fire, e, hit } = arena();
    const hero = unit("hero_a9", 0, 10);
    const target = unit("main_battle_tank", 1, 11);
    const side = unit("main_battle_tank", 1, 12);
    unit("main_battle_tank", 1, 13);
    fire(hero, target);
    expect(hit(side)).toBe(0);
    unit("main_battle_tank", 1, 8);
    fire(hero, target);
    expect(hit(side)).toBeGreaterThan(0);
    expect(heroSpeedFactorFx(world, side)).toBe(fx(1) - fx(0.4));
    for (let i = 0; i < e.cooldown[hero]!; i++) stepHeroes(world);
    expect(heroSpeedFactorFx(world, side)).toBe(fx(1));
  });

  it("resists MG suppression and opens an entrenched line to the squad", () => {
    const { world, session, unit, fire, e } = arena();
    const hero = unit("hero_a10", 0, 10);
    const ally = unit("assault_marine", 0, 11);
    const mg = unit("heavy_mg", 1, 16);
    const rifle = unit("trench_rifleman", 1, 14);
    e.orderType[rifle] = ORDER_HOLD;
    fire(mg, ally);
    fire(mg, hero);
    expect(heroSpeedFactorFx(world, ally)).toBe(fx(0.75));
    expect(heroSpeedFactorFx(world, hero)).toBe(fx(1));
    const covered = computeDamage(session, ally, rifle, false);
    fire(hero, mg);
    expect(computeDamage(session, ally, rifle, false)).toBeGreaterThan(covered);
  });

  it("deflects one in four frontal anti-armor strikes and grants allied tank focus", () => {
    const { session, unit, fire, e } = arena();
    const hero = unit("hero_a11", 0, 10);
    const tank = unit("main_battle_tank", 1, 15);
    const ally = unit("main_battle_tank", 0, 9);
    for (let i = 0; i < 3; i++) expect(fire(tank, hero)).toBeGreaterThan(0);
    e.posX[tank] = fx(6);
    expect(fire(tank, hero)).toBeGreaterThan(0);
    e.posX[tank] = fx(15);
    expect(fire(tank, hero)).toBe(0);
    const normal = computeDamage(session, ally, tank, false);
    fire(hero, tank);
    expect(Math.abs(computeDamage(session, ally, tank, false) - normal * 1.2)).toBeLessThan(2);
  });

  it("intercepts an aircraft during the same volley as an armored duel", () => {
    const { unit, fire, hit } = arena();
    const hero = unit("hero_a12", 0, 10);
    const tank = unit("main_battle_tank", 1, 16);
    const enemy = unit("attack_heli", 1, 17);
    const friendly = unit("attack_heli", 0, 11);
    expect(fire(hero, tank)).toBeGreaterThan(0);
    expect(hit(enemy)).toBeGreaterThan(0);
    expect(hit(friendly)).toBe(0);
  });

  it("intercepts artillery and extends an infantry movement aura with the command technology", () => {
    const { unit, fire, world, a } = arena();
    const hero = unit("hero_a13", 0, 10);
    const gun = unit("rocket_artillery", 1, 18);
    const near = unit("assault_marine", 0, 15);
    const far = unit("assault_marine", 0, 22);
    expect(fire(gun, hero)).toBe(0);
    expect(a.commanderReady[hero]).toBe(8 * SIM_TICK_HZ);
    expect(fire(gun, hero)).toBeGreaterThan(0);
    stepHeroes(world);
    expect(heroSpeedFactorFx(world, near)).toBe(fx(1.15));
    expect(heroSpeedFactorFx(world, far)).toBe(fx(1));
    grantTech(world, 0, "tech_a8_util");
    stepHeroes(world);
    expect(heroSpeedFactorFx(world, far)).toBe(fx(1.15));
  });

  it("arcs to the nearest two hostile vehicles once each and delays return fire", () => {
    const { unit, fire, hit, e, world, session } = arena();
    const tied = unit("main_battle_tank", 1, 14);
    const hero = unit("hero_a14", 0, 10);
    const primary = unit("main_battle_tank", 1, 15);
    const far = unit("main_battle_tank", 1, 18);
    const near = unit("main_battle_tank", 1, 16);
    const guard = unit("assault_marine", 1, 15.5);
    // This tank already fired earlier in the very same step.
    e.orderType[tied] = ORDER_ATTACK;
    e.orderTarget[tied] = hero;
    session.targetKind[tied] = TARGET_UNIT;
    const before = decodeRenderSnapshot(encodeLmr1Snapshot(world));
    fire(hero, primary);
    world.tick++;
    const after = decodeRenderSnapshot(encodeLmr1Snapshot(world));
    expect(after.entities.filter(r=>(r.animBits??0)&ANIM_BIT_DELAY).map(r=>r.slot)).toEqual([near]);
    expect(swings(before,after,[]).map(s=>s.source.slot)).toEqual([tied,hero]);
    expect(hit(near)).toBeGreaterThan(0);
    expect(hit(near)).toBe(hit(tied));
    expect(hit(far)).toBe(0);
    expect(hit(guard)).toBe(0);
    expect(e.cooldown[near]).toBeGreaterThan(0);
  });

  it("discharges nearby hostile shields on a kill and leaves allied and distant shields intact", () => {
    const { unit, world, fire, e, a } = arena();
    const hero = unit("hero_a15", 0, 10);
    const victim = unit("civilian", 1, 11);
    const near = unit("hover_dreadnought", 1, 13);
    const far = unit("hover_dreadnought", 1, 15);
    const friend = unit("hover_dreadnought", 0, 12);
    stepMorale(world);
    expect(a.heroShieldHp[near]).toBe(600);
    e.hp[victim] = 1;
    fire(hero, victim);
    expect(a.heroShieldHp[near]).toBe(0);
    expect(a.heroShieldHp[far]).toBe(600);
    expect(a.heroShieldHp[friend]).toBe(600);
    stepMorale(world);
    expect(a.heroShieldHp[near]).toBe(0);
  });

  it("times kinetic strikes on a shield anchor, leaving ordinary intervening rounds unchanged", () => {
    const { unit, world, session, fire, a, b } = arena();
    const hero = unit("hero_a16", 0, 10);
    const target = spawnCatalogBuilding(session, { owner: 1, contentId: "shield_anchor", tileX: 15, tileY: 11 });
    b.hp[target] = 10000;
    const opening = fire(hero, target, true);
    expect(opening).toBeGreaterThan(0);
    expect(a.commanderReady[hero]).toBe(15 * SIM_TICK_HZ);
    expect(fire(hero, target, true) * 2).toBe(opening);
    world.tick = 15 * SIM_TICK_HZ;
    expect(fire(hero, target, true)).toBe(opening);
  });

  it("pierces up to four enemies on the lance line and leaves flankers untouched", () => {
    const { unit, fire, hit } = arena();
    const hero = unit("hero_a17", 0, 10);
    const line = [12, 13, 14, 15, 16].map(x => unit("main_battle_tank", 1, x));
    const flank = unit("main_battle_tank", 1, 13, 11);
    fire(hero, line[0]!);
    expect(line.map(id => hit(id) > 0)).toEqual([true, true, true, true, false]);
    expect(hit(flank)).toBe(0);
  });

  it("phases a lethal round once and pierces a Dreadnought shield without removing its charge", () => {
    const { unit, fire, world, a, e } = arena();
    const hero = unit("hero_a18", 0, 10);
    const tank = unit("hover_dreadnought", 1, 18);
    stepMorale(world);
    expect(fire(hero, tank)).toBeGreaterThan(0);
    expect(a.heroShieldHp[tank]).toBe(600);
    e.hp[hero] = 1;
    expect(fire(tank, hero)).toBe(0);
    expect(a.commanderReady[hero]).toBe(12 * SIM_TICK_HZ);
    expect(fire(tank, hero)).toBe(1);
    expect(e.alive[hero]).toBe(0);
  });
});

describe("medical progression", () => {
  it("uses the declared healing rates, patient classes, cleansing and shield recharge", () => {
    const { world, unit, e, a } = arena();
    unit("field_medic", 0, 3);
    const flesh = unit("assault_marine", 0, 5);
    const noRepair = unit("main_battle_tank", 0, 4);
    unit("trauma_team", 0, 13);
    const poisoned = unit("assault_marine", 0, 14);
    unit("nano_medic", 0, 23);
    const repair = unit("main_battle_tank", 0, 24);
    unit("bio_restorer", 0, 34);
    const shield = unit("hover_dreadnought", 0, 35);
    const group = unit("assault_marine", 0, 36);
    stepMorale(world);
    for (const id of [flesh, noRepair, poisoned, repair, group]) e.hp[id] = 30;
    a.poisonStacks[poisoned] = 1;
    a.poisonTicksLeft[poisoned] = 20;
    a.heroShieldHp[shield] = 300;
    for (let t = 0; t < SIM_TICK_HZ; t++) stepHeroes(world);
    expect(e.hp[flesh]).toBe(48);
    expect(e.hp[noRepair]).toBe(30);
    expect(e.hp[poisoned]).toBe(60);
    expect(a.poisonStacks[poisoned]).toBe(0);
    expect(a.poisonTicksLeft[poisoned]).toBe(0);
    expect(e.hp[repair]).toBe(75);
    expect(e.hp[group]).toBe(75);
    expect(a.heroShieldHp[shield]).toBe(345);
  });
});


describe("chaplain, splicer and harmonizer", () => {
  it("inspires once within reach and keeps biological conversions off vehicles", () => {
    const { world, unit, e, a } = arena();
    const chaplain = unit("field_chaplain", 0, 10);
    unit("field_chaplain", 0, 11);
    const near = unit("line_musketeer", 0, 16);
    const far = unit("line_musketeer", 0, 23);
    const enemy = unit("main_battle_tank", 1, 14);
    stepMorale(world);
    expect(a.morale[near]).toBe(1);
    expect(a.morale[far]).toBe(0);
    expect(a.morale[enemy]).toBe(0);
    e.orderTarget[chaplain] = enemy;
    for (let i = 0; i < 150; i++) stepHeroes(world);
    expect(a.convertTicks[chaplain]).toBe(0);
    expect(e.owner[enemy]).toBe(1);
  });

  it.each([
    ["psi_splicer", "combat_walker", "line_musketeer"],
    ["singularity_harmonizer", "synth_construct", "combat_walker"],
    ["singularity_harmonizer", "hover_dreadnought", "modern_sniper"],
  ] as const)("%s heals and converts %s after a continuous channel, excluding %s", (priest, target, immune) => {
    const { world, unit, e, a, session } = arena();
    const caster = unit(priest, 0, 10);
    const enemy = unit(target, 1, 14);
    const other = unit(immune, 1, 15);
    const friend = unit("combat_walker", 0, 11);
    const pop = registry.unitsById.get(target)!.pop;
    world.players.popCap.fill(200);
    world.players.pop[1] = pop;
    e.hp[friend] = 12;
    e.orderType[caster] = ORDER_ATTACK;
    session.targetKind[caster] = TARGET_UNIT;
    e.orderTarget[caster] = other;
    e.orderType[enemy] = ORDER_ATTACK;
    e.orderTarget[enemy] = caster;
    session.targetKind[enemy] = TARGET_UNIT;
    for (let i = 0; i < 150; i++) stepHeroes(world);
    expect(e.owner[other]).toBe(1);
    expect(e.hp[friend]).toBeGreaterThan(12);
    e.orderTarget[caster] = enemy;
    for (let i = 0; i < 90; i++) stepHeroes(world);
    expect(a.convertTicks[caster]).toBe(90);
    e.posX[enemy] = fx(36);
    stepHeroes(world);
    expect(a.convertTicks[caster]).toBe(0);
    e.posX[enemy] = fx(14);
    for (let i = 0; i < 7 * SIM_TICK_HZ - 1; i++) stepHeroes(world);
    expect(e.owner[enemy]).toBe(1);
    stepHeroes(world);
    expect(e.owner[enemy]).toBe(0);
    expect(e.orderType[enemy]).toBe(0);
    expect(e.orderTarget[enemy]).toBe(-1);
    expect(world.players.pop[0]).toBe(pop);
    expect(world.players.pop[1]).toBe(0);
  });
});
