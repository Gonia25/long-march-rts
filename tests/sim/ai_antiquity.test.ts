import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../src/sim/data/registry";
import {
  completeBuildingNearHome,
  createHeadlessMatch,
  spawnEnemyUnit,
  spawnFriendlyUnit,
} from "../../src/sim/ai";
import {
  ASSASSIN_KILLS_BEFORE_DETECTORS,
  heroUnlockAge,
  observedAssassinKillCount,
  parseMoraleAuraSpec,
  stepAntiquityAI,
} from "../../src/sim/ai/antiquityTactics";
import { perceiveWorld } from "../../src/sim/ai/perception";
import { fxFromInt } from "../../src/sim/math/fixed";
import { despawnEntity, setPlayerStock } from "../../src/sim/worldState";
import type { PlayerCommand } from "../../src/sim/types";
import type { HeadlessMatch } from "../../src/sim/ai/headlessSim";

const DATA_DIR = path.resolve(process.cwd(), "data");

function loadRegistry(): DataRegistry {
  const bundle = {} as Record<string, unknown>;
  for (const fileName of DATA_FILE_NAMES) {
    const key = fileName.slice(0, -".json".length);
    bundle[key] = JSON.parse(readFileSync(path.join(DATA_DIR, fileName), "utf8")) as unknown;
  }
  return DataRegistry.fromBundle(bundle as unknown as DataBundleInput);
}

function grantStock(match: HeadlessMatch, playerId: number): void {
  const mode = match.registry.modes.game_modes.find((entry) => entry.id === "deathmatch");
  const stock = mode?.starting_resources;
  if (stock === undefined) throw new Error("modes.json deathmatch starting_resources missing");
  for (let i = 0; i < match.registry.resources.types.length; i++) {
    const id = match.registry.resources.types[i]?.id;
    if (id === undefined) continue;
    const amount = stock[id as keyof typeof stock];
    if (typeof amount !== "number") throw new Error(`deathmatch stock missing ${id}`);
    setPlayerStock(match.world, playerId, i, amount);
  }
}

function homeTile(match: HeadlessMatch, playerId: number): { x: number; y: number } {
  for (let slot = 0; slot < match.world.buildings.count; slot++) {
    if (match.world.buildings.alive[slot] !== 1) continue;
    if ((match.world.buildings.owner[slot] ?? 0) !== playerId) continue;
    const def = match.registry.buildings[match.world.buildings.typeIndex[slot] ?? 0];
    if (def?.id === "home_base") {
      return {
        x: match.world.buildings.tileX[slot] ?? 0,
        y: match.world.buildings.tileY[slot] ?? 0,
      };
    }
  }
  throw new Error("home_base missing");
}

function collectDetectorCommands(commands: readonly PlayerCommand[]): PlayerCommand[] {
  return commands.filter((command) => {
    if (command.type === "build" && command.buildingId === "watchtower") return true;
    if (command.type === "train" && (command.unitId === "scout_hound" || command.unitId === "trail_scout")) return true;
    if (command.type === "research" && command.techId === "tech_crucible_keen_watch") return true;
    return false;
  });
}

function applyIssuedCommands(match: HeadlessMatch, commands: readonly PlayerCommand[]): void {
  for (const command of commands) {
    if (command.type === "build") {
      completeBuildingNearHome(match, command.buildingId, command.x >> 16, command.y >> 16);
    } else if (command.type === "train") {
      const home = homeTile(match, 0);
      spawnFriendlyUnit(match, command.unitId, home.x + 5, home.y + 3);
    } else if (command.type === "research") {
      match.runtime.researchedTechs[0]?.add(command.techId);
    }
  }
}

function runAntiquityTicks(match: HeadlessMatch, ticks: number, apply = false): PlayerCommand[] {
  const all: PlayerCommand[] = [];
  for (let i = 0; i < ticks; i++) {
    const commands = stepAntiquityAI(match.world, 0, "normal");
    all.push(...commands);
    if (apply) applyIssuedCommands(match, commands);
    match.world.tick += 1;
  }
  return all;
}

describe("Antiquity morale and Age data", () => {
  it("reads Morale aura radius and dwelling cap from buildings.json", () => {
    const registry = loadRegistry();
    const dwelling = registry.buildingsById.get("dwelling");
    const home = registry.buildingsById.get("home_base");
    if (dwelling === undefined || home === undefined) throw new Error("civic buildings missing");
    const morale = parseMoraleAuraSpec(dwelling, home);
    expect(dwelling.function).toContain(`${morale.radiusTiles}-tile Morale aura`);
    expect(morale.dwellingCap).toBeGreaterThan(0);
    expect(home.function).toContain(`${morale.dwellingCap} Dwellings`);
  });
});

describe("Era II dwellings, Mercenary Guild, and Age 6 Heroes", () => {
  it("builds Dwellings inside the Home Base Morale aura and a Mercenary Guild in Age 4", () => {
    const registry = loadRegistry();
    const match = createHeadlessMatch(registry, 0xa471);
    const guild = registry.buildingsById.get("mercenary_guild");
    const dwelling = registry.buildingsById.get("dwelling");
    const homeDef = registry.buildingsById.get("home_base");
    if (guild === undefined || dwelling === undefined || homeDef === undefined) {
      throw new Error("antiquity buildings missing");
    }
    match.world.players.age[0] = guild.age;
    match.world.players.popCap[0] = match.world.match.lobbyPopCap;
    grantStock(match, 0);

    const morale = parseMoraleAuraSpec(dwelling, homeDef);
    const home = homeTile(match, 0);
    const commands = runAntiquityTicks(match, morale.dwellingCap + guild.age, true);
    const dwellingBuilds = commands.filter((command) => command.type === "build" && command.buildingId === "dwelling");
    expect(dwellingBuilds.length).toBeGreaterThan(0);
    for (const command of dwellingBuilds) {
      if (command.type !== "build") continue;
      const tileX = command.x >> 16;
      const tileY = command.y >> 16;
      const dx = tileX - home.x;
      const dy = tileY - home.y;
      expect(dx * dx + dy * dy).toBeLessThanOrEqual(morale.radiusTiles * morale.radiusTiles);
    }
    expect(commands.some((command) => command.type === "build" && command.buildingId === "mercenary_guild")).toBe(true);
  });

  it("trains the current Warrior Hero at the Age named by ages.json, never before", () => {
    const registry = loadRegistry();
    const match = createHeadlessMatch(registry, 0xa472);
    const homeDef = registry.buildingsById.get("home_base");
    if (homeDef === undefined) throw new Error("home_base missing");
    match.world.players.popCap[0] = match.world.match.lobbyPopCap;
    grantStock(match, 0);

    const perception = perceiveWorld(match.world, 0);
    const unlock = heroUnlockAge({
      world: match.world,
      runtime: match.runtime,
      playerId: 0,
      difficulty: "normal",
      perception,
      commands: [],
    });
    const unlockAge = registry.agesById.get(unlock);
    if (unlockAge === undefined) throw new Error("hero unlock age missing");
    expect(unlockAge.summary).toMatch(/Hero/i);

    match.world.players.age[0] = unlock - 1;
    const before = runAntiquityTicks(match, unlock);
    expect(before.some((command) => command.type === "train" && command.unitId.startsWith("hero_"))).toBe(false);

    match.world.players.age[0] = unlock;
    const hero = registry.units.find((unit) => unit.upgrade_line === "hero_warrior" && unit.age === unlock);
    if (hero === undefined) throw new Error(`hero for age ${unlock} missing`);
    const after = runAntiquityTicks(match, hero.train_time_s);
    expect(after.some((command) => command.type === "train" && command.unitId === hero.id)).toBe(true);
  });
});

describe("Fair anti-Assassin detector reaction", () => {
  it("builds detectors after observing 2 Assassin kills, never before", () => {
    const registry = loadRegistry();
    const match = createHeadlessMatch(registry, 0xa473);
    const blade = registry.mercenariesById.get("merc_veiled_blade");
    const keen = registry.technologiesById.get("tech_crucible_keen_watch");
    const scout = registry.unitsById.get("scout_hound");
    const watchtower = registry.buildingsById.get("watchtower");
    if (blade === undefined || keen === undefined || scout === undefined || watchtower === undefined) {
      throw new Error("anti-assassin content missing");
    }

    match.world.players.age[0] = Math.max(blade.unlock_age, keen.age, scout.age, watchtower.age);
    match.world.players.popCap[0] = match.world.match.lobbyPopCap;
    grantStock(match, 0);
    const home = homeTile(match, 0);
    completeBuildingNearHome(match, "sling_grounds", home.x + 8, home.y);
    completeBuildingNearHome(match, "war_crucible", home.x, home.y + 8);
    const victimA = spawnFriendlyUnit(match, "clubman", home.x + 5, home.y + 1);
    const victimB = spawnFriendlyUnit(match, "clubman", home.x + 5, home.y + 2);
    const assassin = spawnEnemyUnit(match, "merc_veiled_blade", home.x + 6, home.y + 1, false);

    const seen = perceiveWorld(match.world, 0).scoutedEnemies.map((enemy) => enemy.slot);
    expect(seen).toContain(assassin);

    const beforeAnyKill = runAntiquityTicks(match, ASSASSIN_KILLS_BEFORE_DETECTORS);
    expect(observedAssassinKillCount(match.world, 0)).toBe(0);
    expect(collectDetectorCommands(beforeAnyKill)).toEqual([]);

    despawnEntity(match.world, victimA);
    const afterOneKill = runAntiquityTicks(match, ASSASSIN_KILLS_BEFORE_DETECTORS);
    expect(observedAssassinKillCount(match.world, 0)).toBe(1);
    expect(collectDetectorCommands(afterOneKill)).toEqual([]);

    despawnEntity(match.world, victimB);
    const afterTwoKills = runAntiquityTicks(match, keen.research_time_s, true);
    expect(observedAssassinKillCount(match.world, 0)).toBeGreaterThanOrEqual(ASSASSIN_KILLS_BEFORE_DETECTORS);
    const detectors = collectDetectorCommands(afterTwoKills);
    expect(detectors.length).toBeGreaterThan(0);
    expect(detectors.some((command) => command.type === "build" && command.buildingId === "watchtower")).toBe(true);
    expect(detectors.some((command) => command.type === "train" && command.unitId === scout.id)).toBe(true);
    expect(detectors.some((command) => command.type === "research" && command.techId === keen.id)).toBe(true);
  });

  it("does not count Assassin kills that happen outside the AI player's vision", () => {
    const registry = loadRegistry();
    const match = createHeadlessMatch(registry, 0xa474);
    const blade = registry.mercenariesById.get("merc_veiled_blade");
    if (blade === undefined) throw new Error("merc_veiled_blade missing");
    match.world.players.age[0] = blade.unlock_age;
    grantStock(match, 0);

    const home = homeTile(match, 0);
    const victim = spawnFriendlyUnit(match, "clubman", home.x + 5, home.y + 1);
    spawnEnemyUnit(match, "merc_veiled_blade", home.x + 6, home.y + 1, true);

    runAntiquityTicks(match, 1);
    match.world.entities.posX[victim] = fxFromInt(0);
    match.world.entities.posY[victim] = fxFromInt(0);
    runAntiquityTicks(match, 1);
    despawnEntity(match.world, victim);
    const commands = runAntiquityTicks(match, ASSASSIN_KILLS_BEFORE_DETECTORS + 1);
    expect(observedAssassinKillCount(match.world, 0)).toBe(0);
    expect(collectDetectorCommands(commands)).toEqual([]);
  });
});
