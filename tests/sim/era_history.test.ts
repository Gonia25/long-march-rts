import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DATA_FILE_NAMES, DataRegistry, type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromInt as fx } from "../../src/sim/math/fixed";
import { spawnCatalogUnit } from "../../src/sim/pathing/session";
import { createDawnRuntime, restoreDawnGame, saveHistory, stepDawnRuntime } from "../../src/sim/simWorker";
import { killBuilding, killUnit } from "../../src/sim/systems/casualties";
import { getFutureEra } from "../../src/sim/systems/futureTech";
import { castCalamity } from "../../src/sim/systems/heroes";
import { getAntiquity } from "../../src/sim/systems/morale";
import { bindModernSim, launchStrategicSilo, stepPowerGrid } from "../../src/sim/systems/powerGrid";
import { getShieldRuntime, stepSingularityVictory } from "../../src/sim/systems/shieldAnchor";
import { stepWonders } from "../../src/sim/systems/wonders";
import { completeBuilding } from "../../src/sim/world/placement";
import { computeSimStateHash64, serializeSimWorld, spawnBuilding } from "../../src/sim/worldState";

const registry = DataRegistry.fromBundle(Object.fromEntries(DATA_FILE_NAMES.map(name => [
  name.slice(0, -5), JSON.parse(readFileSync("data/" + name, "utf8")),
])) as unknown as DataBundleInput);

function game() {
  return createDawnRuntime(registry, 194, 2, { lobby: {
    startAge: 18, endAge: 18, mapSizeId: "tiny", wonders: true, calamities: true,
  } });
}

function add(rt: ReturnType<typeof game>, id: string, x: number, y: number, owner = 0) {
  const typeIndex = registry.buildings.findIndex(b => b.id === id);
  const slot = spawnBuilding(rt.world, { owner, typeIndex, tileX: x, tileY: y, hp: registry.buildings[typeIndex]!.hp });
  completeBuilding(rt.economy, slot);
  return slot;
}

describe("retaining active later-age systems in a local save", () => {
  it("continues a real warning, impact, cooldown, seer, wonder and ascendance clock", () => {
    const rt = game();
    const { world, economy } = rt;
    add(rt, "power_plant", 8, 8);
    const silo = add(rt, "strategic_silo", 12, 8);
    const target = add(rt, "power_plant", 70, 70, 1);
    const core = add(rt, "wonder_singularity_core", 12, 30);
    const wonder = add(rt, "wonder_grand_aqueduct", 26, 36);
    const seer = spawnCatalogUnit(rt.session, { owner: 0, contentId: "storm_caller", x: fx(20), y: fx(20) });
    expect(launchStrategicSilo(economy, silo, fx(71), fx(71)).ok).toBe(true);
    expect(castCalamity(world, seer, fx(22), fx(20)).ok).toBe(true);

    const state = bindModernSim(economy);
    const hp = world.buildings.hp[target]!;
    for (let i = 0; i < 4; i++) stepDawnRuntime(rt, "none");
    expect(state.wonderTicks[wonder]).toBeGreaterThan(0);
    expect(getShieldRuntime(world).singularityHoldTicks[core]).toBe(4);
    const saved = serializeSimWorld(world);
    const history = saveHistory(rt);
    const resumed = game();
    restoreDawnGame(resumed, saved, structuredClone(history));
    expect(saveHistory(resumed)).toEqual(history);
    expect(castCalamity(resumed.world, seer, fx(22), fx(20)).reason).toBe("cooldown");
    expect(launchStrategicSilo(resumed.economy, silo, fx(4), fx(4)).reason).toBe("already launching");
    for (let i = 0; i < 12; i++) {
      stepDawnRuntime(rt, "none");
      stepDawnRuntime(resumed, "none");
    }
    expect(computeSimStateHash64(resumed.world)).toBe(computeSimStateHash64(world));
    expect(saveHistory(resumed)).toEqual(saveHistory(rt));
    const remaining = state.siloWarning[silo]!;
    for (let i = 0; i < remaining; i++) for (const runtime of [rt, resumed]) {
      stepPowerGrid(runtime.economy);
      stepWonders(runtime.economy);
      stepSingularityVictory(runtime.world, registry, runtime.economy);
    }
    expect(world.buildings.hp[target]).toBeLessThan(hp);
    expect(computeSimStateHash64(resumed.world)).toBe(computeSimStateHash64(world));
    expect(saveHistory(resumed)).toEqual(saveHistory(rt));
    restoreDawnGame(rt, serializeSimWorld(resumed.world), saveHistory(resumed));
    expect(launchStrategicSilo(economy, silo, fx(4), fx(4)).reason).toBe("cooldown");
  });

  it("does not transfer clocks, air homes or planted explosives to a replacement", () => {
    const rt = game();
    const { world, economy, session } = rt;
    const modern = bindModernSim(economy);
    const a = getAntiquity(world);
    const future = getFutureEra(world);
    const shield = getShieldRuntime(world);
    const pilot = spawnCatalogUnit(session, { owner: 0, contentId: "dive_bomber", x: fx(15), y: fx(20) });
    const field = add(rt, "airfield", 30, 10);
    a.blightTicks[pilot] = a.burnTicks[pilot] = a.slowTicks[pilot] = 10;
    a.convertTarget[0] = pilot;
    a.convertTicks[0] = 20;
    a.fuseTarget[1] = field;
    a.fuseIsBuilding[1] = 1;
    a.fuseTicks[1] = 18;
    a.poisonStacks[pilot] = 1;
    future.empCooldown[pilot] = 55;
    modern.airHome[pilot] = field;
    modern.airSorties[pilot] = 3;
    modern.siloPending[field] = 1;
    modern.siloCooldown[field] = 95;
    shield.domeHp[field] = 900;
    shield.singularityHoldTicks[field] = 73;

    killBuilding(session, field);
    expect(add(rt, "dwelling", 33, 10)).toBe(field);
    expect(modern.airHome[pilot]).toBe(-1);
    expect(a.fuseTarget[1]).toBe(-1);
    expect(a.fuseTicks[1]).toBe(0);
    expect(modern.siloPending[field]).toBe(0);
    expect(modern.siloCooldown[field]).toBe(0);
    expect(shield.domeHp[field]).toBe(0);
    expect(shield.singularityHoldTicks[field]).toBe(0);
    expect(a.convertTarget[0]).toBe(pilot);
    killUnit(session, pilot);
    expect(spawnCatalogUnit(session, { owner: 1, contentId: "civilian", x: fx(21), y: fx(22) })).toBe(pilot);
    expect(a.convertTarget[0]).toBe(-1);
    for (const table of [a.blightTicks, a.burnTicks, a.slowTicks, a.poisonStacks, future.empCooldown, modern.airSorties]) {
      expect(table[pilot]).toBe(0);
    }
  });

  it("validates detached fields before rewind and clears later progress on an old save", () => {
    const rt = game();
    const { world, economy } = rt;
    const m = bindModernSim(economy);
    const old = serializeSimWorld(world);
    const shield = getShieldRuntime(world);
    const future = getFutureEra(world);
    const a = getAntiquity(world);
    m.airSorties[1] = 3;
    m.airHome[1] = 0;
    m.airRearmTicks[1] = 8;
    m.airReturning[1] = 1;
    shield.domeHp[0] = 400;
    shield.rechargeTicks[1] = 52;
    future.empCooldown[2] = 7;
    a.fuseTarget[2] = 0;
    a.poisonRemainDmg[0] = 25;
    a.commanderReady[0] = 320;
    a.frontalHits[1] = 75;
    a.focusTicks[2] = 8;
    a.focusOwner[2] = 1;
    a.breachTicks[3] = 6;
    a.suppressionTicks[1] = 5;
    a.pressureTicks[2] = 4;
    a.inspired[2] = 1;
    a.blightTicks[1] = 4;
    a.burnTicks[2] = 11;
    a.slowTicks[3] = 8;
    const saved = saveHistory(rt);
    const eras = saved.eras!;
    m.airRearmTicks[1] = 77;
    const before = saveHistory(rt);
    for (const bad of [
      { ...eras, tick: eras.tick + 1 },
      { ...eras, players: { powerUsed: [1, 2, 3] } },
      { ...eras, units: { airHome: [world.buildings.count] } },
      { ...eras, units: { airSorties: [256] } },
      { ...eras, units: { focusOwner: [world.players.count] } },
      { ...eras, units: { frontalHits: [100] } },
      { ...eras, buildings: { turretCooldown: [NaN] } },
      { ...eras, units: { foreign: [1] } },
    ]) {
      expect(() => restoreDawnGame(rt, old, { ...saved, eras: bad }), JSON.stringify(bad)).toThrow("Invalid era history");
      expect(saveHistory(rt)).toEqual(before);
    }
    restoreDawnGame(rt, old, saved);
    expect(m.airRearmTicks[1]).toBe(8);
    expect(saveHistory(rt)).toEqual(saved);
    restoreDawnGame(rt, old);
    expect(m.airRearmTicks[1]).toBe(0);
    expect(m.airHome[1]).toBe(-1);
    expect(shield.domeHp[0]).toBe(0);
    expect(future.empCooldown[2]).toBe(0);
    expect(a.fuseTarget[2]).toBe(-1);
    expect(a.poisonRemainDmg[0]).toBe(0);
    expect(a.blightTicks[1]).toBe(0);
    expect(a.burnTicks[2]).toBe(0);
    expect(a.slowTicks[3]).toBe(0);
    expect(a.commanderReady[0]).toBe(0);
    expect(a.frontalHits[1]).toBe(0);
    expect(a.focusTicks[2]).toBe(0);
    expect(a.focusOwner[2]).toBe(0);
    expect(a.breachTicks[3]).toBe(0);
    expect(a.suppressionTicks[1]).toBe(0);
    expect(a.pressureTicks[2]).toBe(0);
    expect(a.inspired[2]).toBe(0);
  });
});
