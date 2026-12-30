import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../src/sim/data/registry";
import {
  aiDifficultyIncomeMultiplierFx,
  chooseCounterUnit,
  completeBuildingNearHome,
  createHeadlessMatch,
  HEADLESS_TICKS_PER_SECOND,
  perceiveWorld,
  runHeadlessSeconds,
  spawnEnemyUnit,
  spawnFriendlyUnit,
  stepAIOpponent,
  stepHeadlessMatch,
} from "../../src/sim/ai";
import { parseDetectorRadiusTiles, parseDifficultyTable } from "../../src/sim/ai/parseData";
import { fxFromJsonNumber } from "../../src/sim/math/fixed";
import { EntityFlag } from "../../src/sim/worldState";

const DATA_DIR = path.resolve(process.cwd(), "data");

function loadRegistry(): DataRegistry {
  const bundle = {} as Record<string, unknown>;
  for (const fileName of DATA_FILE_NAMES) {
    const key = fileName.slice(0, -".json".length);
    bundle[key] = JSON.parse(readFileSync(path.join(DATA_DIR, fileName), "utf8")) as unknown;
  }
  return DataRegistry.fromBundle(bundle as unknown as DataBundleInput);
}

function collectTrainedUnitIds(commands: { type: string; unitId?: string }[]): string[] {
  const ids: string[] = [];
  for (const command of commands) {
    if (command.type === "train" && command.unitId !== undefined && command.unitId !== "civilian") {
      ids.push(command.unitId);
    }
  }
  return ids;
}

describe("AI difficulty table", () => {
  it("loads Easy/Normal/Hard/Brutal multipliers from modes.json", () => {
    const registry = loadRegistry();
    const labels = registry.modes.lobby_settings.ai_difficulties;
    expect(Array.isArray(labels)).toBe(true);
    const table = parseDifficultyTable(labels as string[]);
    const parsed = (labels as string[]).map((label) => {
      const match = /\((\d+(?:\.\d+)?)x/.exec(label);
      return match?.[1] === undefined ? undefined : fxFromJsonNumber(Number.parseFloat(match[1]));
    });
    expect(table.easy).toBe(parsed[0]);
    expect(table.normal).toBe(parsed[1]);
    expect(table.hard).toBe(parsed[2]);
    expect(table.brutal).toBe(parsed[3]);
  });
});

describe("Normal AI Age 2 pacing and counter composition", () => {
  it("reaches Age 2 by ~5:00 and trains counters matching scouted enemies", () => {
    const registry = loadRegistry();
    const match = createHeadlessMatch(registry, 0xa12e);
    const trained: string[] = [];
    const deadlineTicks = 5 * 60 * HEADLESS_TICKS_PER_SECOND;
    for (let i = 0; i < deadlineTicks; i++) {
      const commands = stepHeadlessMatch(match, "normal");
      trained.push(...collectTrainedUnitIds(commands));
      if ((match.world.players.age[0] ?? 1) >= 2) break;
    }

    expect(match.world.players.age[0]).toBeGreaterThanOrEqual(2);
    expect(match.world.tick).toBeLessThanOrEqual(deadlineTicks);

    completeBuildingNearHome(match, "war_camp", 16, 10);
    completeBuildingNearHome(match, "sling_grounds", 16, 14);
    completeBuildingNearHome(match, "cartwright_pit", 6, 10);

    const slinger = registry.unitsById.get("rock_slinger");
    if (slinger === undefined) throw new Error("rock_slinger missing");
    for (let i = 0; i < 4; i++) {
      spawnEnemyUnit(match, "rock_slinger", 14, 18 + i, false);
    }

    const counterTrains: string[] = [];
    for (let i = 0; i < 8 * HEADLESS_TICKS_PER_SECOND; i++) {
      const commands = stepHeadlessMatch(match, "normal");
      counterTrains.push(...collectTrainedUnitIds(commands));
    }

    expect(counterTrains.length).toBeGreaterThan(0);
    const perception = perceiveWorld(match.world, 0);
    expect(perception.scoutedEnemies.length).toBeGreaterThan(0);
    const chosen = chooseCounterUnit({
      world: match.world,
      runtime: match.runtime,
      playerId: 0,
      difficulty: "normal",
      perception,
      commands: [],
    });
    expect(chosen).toBeDefined();
    const scoutedArmor = slinger.armor_class;
    const clubman = registry.unitsById.get("clubman");
    if (clubman === undefined) throw new Error("clubman missing");
    const clubmanMul = registry.damageMultiplierFx(clubman.damage_class, scoutedArmor);
    expect(registry.damageMultiplierFx(chosen!.damage_class, scoutedArmor)).toBeGreaterThanOrEqual(clubmanMul);
    expect(
      counterTrains.some((id) => {
        const unit = registry.unitsById.get(id);
        if (unit === undefined) return false;
        return (
          unit.counters.includes(slinger.name) ||
          registry.damageMultiplierFx(unit.damage_class, scoutedArmor) >= clubmanMul
        );
      }),
    ).toBe(true);

    const first = createHeadlessMatch(registry, 0xa12e);
    const second = createHeadlessMatch(registry, 0xa12e);
    runHeadlessSeconds(first, 30, "normal");
    runHeadlessSeconds(second, 30, "normal");
    expect(first.world.players.age[0]).toBe(second.world.players.age[0]);
    expect(Array.from(first.world.players.stock)).toEqual(Array.from(second.world.players.stock));
  }, 120_000);
});

describe("Fog of War cloak fairness", () => {
  it("never targets or reacts to an enemy cloaked unit outside detector radius", () => {
    const registry = loadRegistry();
    const match = createHeadlessMatch(registry, 0xc10a);
    completeBuildingNearHome(match, "war_camp", 16, 10);
    completeBuildingNearHome(match, "sling_grounds", 16, 14);

    const scout = registry.unitsById.get("trail_scout");
    if (scout === undefined) throw new Error("trail_scout missing");
    const detectorAbility = scout.special_abilities.find((text) => parseDetectorRadiusTiles(text) !== undefined);
    if (detectorAbility === undefined) throw new Error("trail_scout detector radius missing from data");
    const detectorRadius = parseDetectorRadiusTiles(detectorAbility);
    if (detectorRadius === undefined) throw new Error("trail_scout detector radius missing from data");

    const cloakedSlot = spawnEnemyUnit(match, "clubman", 14, 16, true);
    expect(((match.world.entities.stateFlags[cloakedSlot] ?? 0) & EntityFlag.Stealthed) !== 0).toBe(true);

    const seenWithoutDetector = perceiveWorld(match.world, 0).scoutedEnemies.map((e) => e.slot);
    expect(seenWithoutDetector).not.toContain(cloakedSlot);

    const reacted: number[] = [];
    for (let i = 0; i < 4 * HEADLESS_TICKS_PER_SECOND; i++) {
      const commands = stepAIOpponent(match.world, 0, "normal");
      match.world.tick += 1;
      for (const command of commands) {
        if (command.type === "attack" && command.targetId === cloakedSlot) {
          reacted.push(command.targetId);
        }
        if (command.type === "attackMove" || command.type === "move") {
          const perception = perceiveWorld(match.world, 0);
          expect(perception.scoutedEnemies.some((e) => e.slot === cloakedSlot)).toBe(false);
        }
      }
    }
    expect(reacted).toEqual([]);

    spawnFriendlyUnit(match, "trail_scout", 14, 16);
    const seenWithDetector = perceiveWorld(match.world, 0).scoutedEnemies.map((e) => e.slot);
    expect(seenWithDetector).toContain(cloakedSlot);

    match.world.entities.posX[cloakedSlot] = (14 + detectorRadius + 3) << 16;
    match.world.entities.posY[cloakedSlot] = 16 << 16;
    const stillHiddenFar = perceiveWorld(match.world, 0).scoutedEnemies.map((e) => e.slot);
    expect(stillHiddenFar).not.toContain(cloakedSlot);

    const farCommands: number[] = [];
    for (let i = 0; i < HEADLESS_TICKS_PER_SECOND; i++) {
      match.world.tick = 3 + i * 4;
      const commands = stepAIOpponent(match.world, 0, "normal");
      for (const command of commands) {
        if (command.type === "attack") farCommands.push(command.targetId);
      }
    }
    expect(farCommands).not.toContain(cloakedSlot);

    const multiplier = aiDifficultyIncomeMultiplierFx(match.world, "normal");
    expect(multiplier).toBe(fxFromJsonNumber(1));
  });
});
