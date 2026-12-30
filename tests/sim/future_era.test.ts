import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../src/sim/data/registry";
import { fxFromInt, fxFromJsonNumber } from "../../src/sim/math/fixed";
import { createSimWorld } from "../../src/sim/worldState";
import {
  attachCombatPathing,
  spawnCatalogBuilding,
  spawnCatalogUnit,
  isStealthed,
  type CombatPathingSession,
} from "../../src/sim/pathing/session";
import { createEconomySession, wrapEconomySession } from "../../src/sim/world/session";
import { secondsFxToTicks } from "../../src/sim/pathing/fxUtil";
import { bindModernSim, launchStrategicSilo, parseBuildingGuns, stepPowerGrid } from "../../src/sim/systems/powerGrid";
import { wonderCountdownSeconds } from "../../src/sim/systems/wonders";
import {
  PHASE_REAVER_ALIAS,
  OPTICAL_GHOST_ALIAS,
  LATTICE_WAR_CONSTRUCT_ID,
  attachFutureEra,
  canPlaceFutureBuilding,
  canResearchFutureTech,
  canTrainFutureUnit,
  computeFutureAssassinDamage,
  listFutureContent,
  loadFutureEraRules,
  resolveAssassinAttackMode,
  resolveFutureAssassinId,
  applyFutureAssassinAttack,
  stepFutureEra,
  type FutureEraDocs,
} from "../../src/sim/systems/futureTech";
import {
  absorbDomeDamage,
  launchStrategicWarhead,
  loadFutureDefenseRules,
  shieldDomeHp,
  shieldInterceptReady,
  shieldRechargeRemaining,
  singularityHoldTicks,
  singularityHoldTicksRequired,
  stepShieldAnchors,
  stepSingularityVictory,
} from "../../src/sim/systems/shieldAnchor";

const ROOT = process.cwd();
const DATA_DIR = path.resolve(ROOT, "data");

function loadBundleFromDisk(): DataBundleInput {
  const bundle = {} as Record<string, unknown>;
  for (const fileName of DATA_FILE_NAMES) {
    const key = fileName.slice(0, -".json".length);
    bundle[key] = JSON.parse(readFileSync(path.join(DATA_DIR, fileName), "utf8")) as unknown;
  }
  return bundle as unknown as DataBundleInput;
}

function loadDocs(): FutureEraDocs {
  return {
    gameDesignDocument: readFileSync(path.join(ROOT, "docs/GAME_DESIGN_DOCUMENT.md"), "utf8"),
    buildPlan: readFileSync(path.join(ROOT, "docs/BUILD_PLAN.md"), "utf8"),
  };
}

function makeWorld(seed = 1): {
  registry: DataRegistry;
  world: ReturnType<typeof createSimWorld>;
  session: CombatPathingSession;
  docs: FutureEraDocs;
} {
  const registry = DataRegistry.fromBundle(loadBundleFromDisk());
  const world = createSimWorld({ seed, playerCount: 2, registry });
  const tiny = registry.maps.sizes.find((s) => s.id === "tiny");
  if (tiny === undefined) throw new Error("maps.json missing tiny size");
  const docs = loadDocs();
  const session = attachCombatPathing(world, registry, {
    width: tiny.width_tiles,
    height: tiny.height_tiles,
    docs,
  });
  attachFutureEra(world, registry, docs);
  world.players.age[0] = 18;
  world.players.age[1] = 18;
  return { registry, world, session, docs };
}

describe("Wave 4A future-era data", () => {
  it("loads Ages 13-18 units, buildings, techs, and sidearm rules from /data and BUILD_PLAN", () => {
    const registry = DataRegistry.fromBundle(loadBundleFromDisk());
    const docs = loadDocs();
    const rules = loadFutureEraRules(registry, docs);
    const catalog = listFutureContent(registry, rules);
    expect(rules.minAge).toBe(registry.ages.find((age) => age.era_index === 5)?.id);
    expect(catalog.units.some((unit) => unit.id === "combat_walker")).toBe(true);
    expect(catalog.units.some((unit) => unit.id === LATTICE_WAR_CONSTRUCT_ID)).toBe(true);
    expect(catalog.units.some((unit) => unit.id === "swarm_titan")).toBe(true);
    expect(catalog.units.some((unit) => unit.id === "grav_skimmer")).toBe(true);
    expect(catalog.units.some((unit) => unit.id === "orbital_gunship")).toBe(true);
    expect(catalog.units.some((unit) => unit.id === "hover_dreadnought")).toBe(true);
    expect(catalog.units.some((unit) => unit.id === "singularity_avatar")).toBe(true);
    expect(catalog.buildings.some((building) => building.id === "cyber_foundry")).toBe(true);
    expect(catalog.buildings.some((building) => building.id === "shield_anchor")).toBe(true);
    expect(catalog.buildings.some((building) => building.id === "wonder_singularity_core")).toBe(true);
    expect(catalog.buildings.some((building) => building.id === "energy_wall")).toBe(true);
    expect(catalog.buildings.some((building) => building.id === "laser_point_defense")).toBe(true);
    expect(catalog.buildings.some((building) => building.id === "laser_tower")).toBe(true);
    const pd = registry.buildingsById.get("laser_point_defense");
    if (pd === undefined) throw new Error("missing laser_point_defense");
    const guns = parseBuildingGuns(pd);
    expect(guns.aaAttack).toBe(155);
    expect(guns.attack).toBe(90);
    expect(guns.aaRangeFx).toBe(fxFromJsonNumber(14));
    expect(registry.buildingsById.get("energy_wall")?.function).toMatch(/block air/i);
    expect(catalog.technologies.some((tech) => tech.id === "tech_a16_util")).toBe(true);
    expect(catalog.mercenaries.some((merc) => merc.tier === rules.sidearm.minTier)).toBe(true);
    expect(rules.sidearm.rangeFx).toBe(fxFromJsonNumber(3));
    expect(rules.sidearm.damageFactorFx).toBe(fxFromJsonNumber(0.6));
    expect(registry.damageMultiplierFx("assassin_blade", "light_machine")).toBe(fxFromJsonNumber(0.15));
    const defense = loadFutureDefenseRules(registry);
    expect(defense.shield.domeRadiusFx).toBe(fxFromJsonNumber(12));
    expect(defense.shield.domeHp).toBe(1800);
    expect(defense.shield.interceptsPerCharge).toBe(1);
    expect(secondsFxToTicks(defense.shield.rechargeSecondsFx, defense.ticksPerSecond)).toBe(45 * defense.ticksPerSecond);
    expect(singularityHoldTicksRequired(defense)).toBe(5 * 60 * defense.ticksPerSecond);
  });

  it("resolves BUILD_PLAN Optical Ghost / Phase Reaver aliases onto live melee assassin ids", () => {
    const { registry, world } = makeWorld(2);
    const rules = loadFutureEraRules(registry, loadDocs());
    const ghost = resolveFutureAssassinId(registry, rules, OPTICAL_GHOST_ALIAS);
    const reaver = resolveFutureAssassinId(registry, rules, PHASE_REAVER_ALIAS);
    expect(registry.mercenariesById.get(ghost)?.tier).toBe(rules.sidearm.minTier);
    expect(registry.mercenariesById.get(reaver)?.tier).toBe(rules.sidearm.maxTier);
    expect(registry.mercenariesById.get(ghost)?.rangeTilesFx).toBeLessThan(rules.sidearm.rangeFx);
    expect(registry.mercenariesById.get(reaver)?.rangeTilesFx).toBeLessThan(rules.sidearm.rangeFx);
    expect(world.players.age[0]).toBe(18);
  });
});

describe("required acceptance tests", () => {
  it("Phase Reaver deals 0.15x to Lattice War-Constructs and uses 3.0t sidearm only when melee-blocked", () => {
    const { registry, world, session } = makeWorld(21);
    const rules = loadFutureEraRules(registry, loadDocs());
    const reaverId = resolveFutureAssassinId(registry, rules, PHASE_REAVER_ALIAS);
    const reaverDef = registry.mercenariesById.get(reaverId);
    const constructDef = registry.unitsById.get(LATTICE_WAR_CONSTRUCT_ID);
    if (reaverDef === undefined || constructDef === undefined) throw new Error("missing future content");
    expect(constructDef.armor_class).toBe("light_machine");

    const reaver = spawnCatalogUnit(session, {
      owner: 0,
      contentId: reaverId,
      x: fxFromJsonNumber(20.2),
      y: fxFromJsonNumber(20.2),
    });
    const construct = spawnCatalogUnit(session, {
      owner: 1,
      contentId: LATTICE_WAR_CONSTRUCT_ID,
      x: fxFromJsonNumber(21.0),
      y: fxFromJsonNumber(20.2),
    });
    expect(resolveAssassinAttackMode(world, reaver, construct)).toBe("melee");
    const melee = computeFutureAssassinDamage(world, reaver, construct, "melee");
    const expectedMelee = Math.round(reaverDef.attack * 0.15);
    expect(melee).toBe(expectedMelee);
    const hpBefore = world.entities.hp[construct] ?? 0;
    const meleeHit = applyFutureAssassinAttack(world, reaver, construct);
    expect(meleeHit.mode).toBe("melee");
    expect(meleeHit.damage).toBe(expectedMelee);
    expect(meleeHit.usedBackstab).toBe(false);
    expect(world.entities.hp[construct]).toBe(hpBefore - expectedMelee);
    expect(isStealthed(session, reaver)).toBe(false);

    const blocked = makeWorld(22);
    const blockedReaver = spawnCatalogUnit(blocked.session, {
      owner: 0,
      contentId: reaverId,
      x: fxFromJsonNumber(23.2),
      y: fxFromJsonNumber(20.5),
    });
    const blockedConstruct = spawnCatalogUnit(blocked.session, {
      owner: 1,
      contentId: LATTICE_WAR_CONSTRUCT_ID,
      x: fxFromJsonNumber(20.5),
      y: fxFromJsonNumber(20.5),
    });
    spawnCatalogBuilding(blocked.session, {
      owner: 1,
      contentId: "stone_wall",
      tileX: 22,
      tileY: 20,
    });
    expect(resolveAssassinAttackMode(blocked.world, blockedReaver, blockedConstruct)).toBe("sidearm");
    const sidearm = computeFutureAssassinDamage(blocked.world, blockedReaver, blockedConstruct, "sidearm");
    const expectedSidearm = Math.round(reaverDef.attack * 0.15 * 0.6);
    expect(sidearm).toBe(expectedSidearm);
    expect(isStealthed(blocked.session, blockedReaver)).toBe(true);
    const shot = applyFutureAssassinAttack(blocked.world, blockedReaver, blockedConstruct);
    expect(shot.mode).toBe("sidearm");
    expect(shot.damage).toBe(expectedSidearm);
    expect(shot.brokeStealth).toBe(true);
    expect(isStealthed(blocked.session, blockedReaver)).toBe(false);

    const openFar = makeWorld(23);
    const farReaver = spawnCatalogUnit(openFar.session, {
      owner: 0,
      contentId: reaverId,
      x: fxFromJsonNumber(23.0),
      y: fxFromJsonNumber(20.5),
    });
    const farConstruct = spawnCatalogUnit(openFar.session, {
      owner: 1,
      contentId: LATTICE_WAR_CONSTRUCT_ID,
      x: fxFromJsonNumber(20.5),
      y: fxFromJsonNumber(20.5),
    });
    expect(resolveAssassinAttackMode(openFar.world, farReaver, farConstruct)).toBe("none");
  });

  it("Orbital Shield Anchor intercepts 1 Strategic Warhead and enters 45s recharge; Singularity Core wins after 5:00", () => {
    const registry = DataRegistry.fromBundle(loadBundleFromDisk());
    const docs = loadDocs();
    const economy = createEconomySession({
      seed: 31,
      playerCount: 2,
      registry,
      generateMap: false,
      sizeId: "tiny",
    });
    const tiny = registry.maps.sizes.find((s) => s.id === "tiny");
    if (tiny === undefined) throw new Error("maps.json missing tiny size");
    const combat = attachCombatPathing(economy.world, registry, {
      width: tiny.width_tiles,
      height: tiny.height_tiles,
      docs,
    });
    attachFutureEra(economy.world, registry, docs, economy);
    bindModernSim(economy);
    economy.world.players.age[0] = 18;
    economy.world.players.age[1] = 16;

    const plant = spawnCatalogBuilding(combat, { owner: 1, contentId: "power_plant", tileX: 10, tileY: 10 });
    const anchor = spawnCatalogBuilding(combat, { owner: 1, contentId: "shield_anchor", tileX: 16, tileY: 16 });
    economy.buildingComplete[plant] = 1;
    economy.buildingComplete[anchor] = 1;
    stepPowerGrid(economy);
    stepShieldAnchors(economy.world, registry, economy);

    const defense = loadFutureDefenseRules(registry);
    expect(shieldDomeHp(economy.world, anchor)).toBe(defense.shield.domeHp);
    expect(shieldInterceptReady(economy.world, anchor)).toBe(defense.shield.interceptsPerCharge);

    const first = launchStrategicWarhead(economy.world, registry, economy, 0, 1, 17, 17);
    expect(first.intercepted).toBe(true);
    expect(first.interceptorSlot).toBe(anchor);
    expect(shieldInterceptReady(economy.world, anchor)).toBe(0);
    const rechargeTicks = secondsFxToTicks(defense.shield.rechargeSecondsFx, defense.ticksPerSecond);
    expect(shieldRechargeRemaining(economy.world, anchor)).toBe(rechargeTicks);

    const second = launchStrategicWarhead(economy.world, registry, economy, 0, 1, 17, 17);
    expect(second.intercepted).toBe(false);

    for (let i = 0; i < rechargeTicks; i++) stepShieldAnchors(economy.world, registry, economy);
    expect(shieldRechargeRemaining(economy.world, anchor)).toBe(0);
    expect(shieldInterceptReady(economy.world, anchor)).toBe(defense.shield.interceptsPerCharge);
    expect(shieldDomeHp(economy.world, anchor)).toBe(defense.shield.domeHp);

    const leftover = absorbDomeDamage(economy.world, registry, economy, 1, 17, 17, 200);
    expect(leftover).toBe(0);
    expect(shieldDomeHp(economy.world, anchor)).toBe(defense.shield.domeHp - 200);

    const wonder = spawnCatalogBuilding(combat, {
      owner: 0,
      contentId: "wonder_singularity_core",
      tileX: 40,
      tileY: 40,
    });
    economy.buildingComplete[wonder] = 1;
    const need = singularityHoldTicksRequired(defense);
    for (let i = 0; i < need - 1; i++) {
      expect(stepFutureEra(economy)).toBe(-1);
    }
    expect(singularityHoldTicks(economy.world, wonder)).toBe(need - 1);
    expect(stepFutureEra(economy)).toBe(0);
    expect(economy.winner).toBe(0);
    expect(stepSingularityVictory(economy.world, registry, economy)).toBe(0);
    expect(wonderCountdownSeconds(economy, "wonder_singularity_core")).toBe(5 * 60);
  });

  it("Wave 3 silo launches are intercepted by a powered Shield Anchor", () => {
    const registry = DataRegistry.fromBundle(loadBundleFromDisk());
    const docs = loadDocs();
    const economy = createEconomySession({
      seed: 51,
      playerCount: 2,
      registry,
      generateMap: false,
      sizeId: "tiny",
    });
    const tiny = registry.maps.sizes.find((s) => s.id === "tiny");
    if (tiny === undefined) throw new Error("maps.json missing tiny size");
    const combat = attachCombatPathing(economy.world, registry, {
      width: tiny.width_tiles,
      height: tiny.height_tiles,
      docs,
    });
    attachFutureEra(economy.world, registry, docs, economy);
    bindModernSim(economy);
    economy.world.players.age[0] = 16;
    economy.world.players.age[1] = 16;
    const atkPlant = spawnCatalogBuilding(combat, { owner: 0, contentId: "power_plant", tileX: 6, tileY: 6 });
    const silo = spawnCatalogBuilding(combat, { owner: 0, contentId: "strategic_silo", tileX: 10, tileY: 6 });
    const defPlant = spawnCatalogBuilding(combat, { owner: 1, contentId: "power_plant", tileX: 20, tileY: 20 });
    const anchor = spawnCatalogBuilding(combat, { owner: 1, contentId: "shield_anchor", tileX: 24, tileY: 24 });
    const victim = spawnCatalogUnit(combat, {
      owner: 1,
      contentId: "hover_dreadnought",
      x: fxFromInt(25),
      y: fxFromInt(25),
    });
    for (const slot of [atkPlant, silo, defPlant, anchor]) economy.buildingComplete[slot] = 1;
    stepPowerGrid(economy);
    stepShieldAnchors(economy.world, registry, economy);
    const hpBefore = economy.world.entities.hp[victim] ?? 0;
    expect(launchStrategicSilo(economy, silo, fxFromInt(25), fxFromInt(25)).ok).toBe(true);
    const warning = registry.buildingsById.get("strategic_silo");
    if (warning === undefined) throw new Error("missing silo");
    const warnS = Number(/(\d+)s\s+visible warning/i.exec(warning.function)?.[1]);
    for (let i = 0; i < warnS * 20 + 2; i++) stepPowerGrid(economy);
    expect(economy.world.entities.alive[victim]).toBe(1);
    expect(economy.world.entities.hp[victim]).toBe(hpBefore);
    expect(shieldInterceptReady(economy.world, anchor)).toBe(0);
  });

  it("Harmonic Shielding raises dome capacity and shortens recharge from tech text", () => {
    const registry = DataRegistry.fromBundle(loadBundleFromDisk());
    const docs = loadDocs();
    const economy = createEconomySession({
      seed: 61,
      playerCount: 2,
      registry,
      generateMap: false,
      sizeId: "tiny",
    });
    const tiny = registry.maps.sizes.find((s) => s.id === "tiny");
    if (tiny === undefined) throw new Error("maps.json missing tiny size");
    const combat = attachCombatPathing(economy.world, registry, {
      width: tiny.width_tiles,
      height: tiny.height_tiles,
      docs,
    });
    attachFutureEra(economy.world, registry, docs, economy);
    bindModernSim(economy);
    economy.world.players.age[1] = 16;
    economy.researched[1]?.add("tech_a16_util");
    const plant = spawnCatalogBuilding(combat, { owner: 1, contentId: "power_plant", tileX: 8, tileY: 8 });
    const anchor = spawnCatalogBuilding(combat, { owner: 1, contentId: "shield_anchor", tileX: 14, tileY: 14 });
    economy.buildingComplete[plant] = 1;
    economy.buildingComplete[anchor] = 1;
    stepPowerGrid(economy);
    stepShieldAnchors(economy.world, registry, economy);
    const defense = loadFutureDefenseRules(registry);
    expect(shieldDomeHp(economy.world, anchor)).toBe(Math.round(defense.shield.domeHp * 1.3));
    launchStrategicWarhead(economy.world, registry, economy, 0, 1, 15, 15);
    const base = secondsFxToTicks(defense.shield.rechargeSecondsFx, defense.ticksPerSecond);
    const shortened = secondsFxToTicks(
      defense.shield.rechargeSecondsFx - defense.shield.harmonicRechargeDeltaSecondsFx,
      defense.ticksPerSecond,
    );
    expect(shieldRechargeRemaining(economy.world, anchor)).toBe(shortened);
    expect(shortened).toBeLessThan(base);
  });
});

describe("future content gates", () => {
  it("enables Age 13-18 training, research, and placement from JSON ages", () => {
    const registry = DataRegistry.fromBundle(loadBundleFromDisk());
    const economy = createEconomySession({
      seed: 41,
      playerCount: 2,
      registry,
      generateMap: false,
    });
    wrapEconomySession(economy.world, registry);
    const docs = loadDocs();
    const tiny = registry.maps.sizes.find((s) => s.id === "tiny");
    if (tiny === undefined) throw new Error("maps.json missing tiny size");
    const combat = attachCombatPathing(economy.world, registry, {
      width: tiny.width_tiles,
      height: tiny.height_tiles,
      docs,
    });
    attachFutureEra(economy.world, registry, docs, economy);

    economy.world.players.age[0] = 13;
    expect(canPlaceFutureBuilding(economy, 0, "cyber_foundry").ok).toBe(false);
    expect(canResearchFutureTech(economy, 0, "tech_a14_mil").ok).toBe(false);

    economy.world.players.age[0] = 14;
    expect(canPlaceFutureBuilding(economy, 0, "cyber_foundry").ok).toBe(true);
    const plant = spawnCatalogBuilding(combat, { owner: 0, contentId: "power_plant", tileX: 8, tileY: 8 });
    const foundry = spawnCatalogBuilding(combat, { owner: 0, contentId: "cyber_foundry", tileX: 14, tileY: 8 });
    economy.buildingComplete[plant] = 1;
    economy.buildingComplete[foundry] = 1;
    expect(canTrainFutureUnit(economy, 0, foundry, "combat_walker").ok).toBe(true);
    expect(canResearchFutureTech(economy, 0, "tech_a14_mil").ok).toBe(true);

    economy.world.players.age[0] = 18;
    const camp = spawnCatalogBuilding(combat, { owner: 0, contentId: "war_camp", tileX: 20, tileY: 8 });
    economy.buildingComplete[camp] = 1;
    expect(canTrainFutureUnit(economy, 0, camp, LATTICE_WAR_CONSTRUCT_ID).ok).toBe(true);
    expect(canPlaceFutureBuilding(economy, 0, "wonder_singularity_core").ok).toBe(true);
    expect(fxFromInt(1)).toBeGreaterThan(0);
  });
});
