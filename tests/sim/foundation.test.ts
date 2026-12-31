import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../src/sim/data/registry";
import {
  DeterministicRng,
  SCALE,
  computeSimStateHash64,
  createSimWorld,
  enqueueCommand,
  formatSimStateHash64,
  fxAtan2,
  fxDistSq,
  fxDiv,
  fxFromInt,
  fxFromJsonNumber,
  fxMul,
  spawnEntity,
} from "../../src/sim";
import { FX_HALF_PI, FX_PI } from "../../src/sim/math/fixed";

const DATA_DIR = path.resolve(process.cwd(), "data");

function loadBundleFromDisk(): DataBundleInput {
  const bundle = {} as Record<string, unknown>;
  for (const fileName of DATA_FILE_NAMES) {
    const key = fileName.slice(0, -".json".length);
    bundle[key] = JSON.parse(readFileSync(path.join(DATA_DIR, fileName), "utf8")) as unknown;
  }
  return bundle as unknown as DataBundleInput;
}

function runDeterministicScenario(seed: number): {
  hash: bigint;
  rngTrace: number[];
  mathTrace: number[];
} {
  const registry = DataRegistry.fromBundle(loadBundleFromDisk());
  const world = createSimWorld({ seed, playerCount: 2, registry });
  const rng = world.rng;
  const rngTrace: number[] = [];
  for (let i = 0; i < 32; i++) rngTrace.push(rng.nextU32());

  const mathTrace: number[] = [];
  const a = fxFromJsonNumber(3.4);
  const b = fxFromJsonNumber(1.45);
  mathTrace.push(fxMul(a, b), fxDiv(a, b), fxAtan2(fxFromInt(3), fxFromInt(4)));
  mathTrace.push(Number(fxDistSq(fxFromInt(0), fxFromInt(0), a, b) & 0xffffffffn));

  const hero = registry.warriorHeroes()[0];
  if (hero === undefined) throw new Error("expected a warrior hero");
  spawnEntity(world, {
    owner: 0,
    typeIndex: 0,
    kind: 0,
    x: fxFromInt(12),
    y: fxFromInt(8),
    facing: fxAtan2(fxFromInt(1), fxFromInt(1)),
    hp: hero.hp,
  });
  enqueueCommand(world, {
    type: "move",
    tick: 1,
    playerId: 0,
    entityIds: [0],
    x: fxFromInt(20),
    y: fxFromInt(10),
  });
  world.tick = 20;
  return { hash: computeSimStateHash64(world), rngTrace, mathTrace };
}

describe("DataRegistry", () => {
  it("loads all 13 /data/*.json files with 0 errors and exact expected counts", () => {
    const registry = DataRegistry.fromBundle(loadBundleFromDisk());
    const counts = registry.counts();

    expect(DATA_FILE_NAMES).toHaveLength(13);
    expect(counts.ages).toBe(18);
    expect(counts.resources).toBe(6);
    expect(counts.buildings).toBe(49);
    expect(counts.units).toBe(153);
    expect(counts.warriorHeroes).toBe(18);
    expect(counts.mercenaries).toBe(15);
    expect(counts.technologies).toBe(64);
    expect(counts.civilizations).toBe(15);
    expect(counts.mapTypesExcludingRandom).toBe(10);
    expect(counts.mapTypes).toBe(11);
    expect(counts.modes).toBe(6);
    expect(counts.tutorialMissions).toBe(4);
    expect(counts.storyMissions).toBe(6);

    expect(registry.units.every((u) => u.min_range_tiles === 0)).toBe(true);
    expect(registry.mercenaries.every((m) => m.min_range_tiles === 0)).toBe(true);
    expect(registry.units.every((u) => u.hard_cap === 0)).toBe(true);
    expect(registry.buildings.every((b) => b.max_per_player === 0)).toBe(true);
  });

  it("rejects a bundle that is missing a required file", () => {
    const bundle = loadBundleFromDisk();
    const broken = { ...bundle, units: undefined };
    expect(() => DataRegistry.fromBundle(broken as unknown as DataBundleInput)).toThrow(/validation failed/);
  });
});

describe("Fixed16.16 and DeterministicRng", () => {
  it("matches exact integer rounding at ties, sign changes and saturation boundaries", () => {
    function rounded(num: bigint, den: bigint): number {
      const n = num < 0n ? -num : num, d = den < 0n ? -den : den;
      const magnitude = (n + d / 2n) / d;
      const signed = (num < 0n) !== (den < 0n) ? -magnitude : magnitude;
      return Math.max(-2147483648, Math.min(2147483647, Number(signed)));
    }
    const values = [0, 1, 2, 32767, 32768, 32769, 65535, 65536, 65537, 131072, 2147483647, -2147483648]
      .flatMap(v => [v, -v | 0]);
    for (const x of values) for (const y of values) {
      expect(fxMul(x, y)).toBe(rounded(BigInt(x) * BigInt(y), 65536n));
      if (y) expect(fxDiv(x, y)).toBe(rounded(BigInt(x) * 65536n, BigInt(y)));
    }
    expect(() => fxDiv(123, 0)).toThrow(RangeError);
  });

  it("uses SCALE 65536 and produces stable arithmetic", () => {
    expect(SCALE).toBe(65536);
    expect(fxFromInt(1)).toBe(65536);
    expect(fxFromInt(-2)).toBe(-131072);
    expect(fxMul(fxFromInt(3), fxFromInt(4))).toBe(fxFromInt(12));
    expect(fxDiv(fxFromInt(12), fxFromInt(4))).toBe(fxFromInt(3));
    expect(fxMul(fxFromJsonNumber(1.5), fxFromJsonNumber(2.5))).toBe(fxFromJsonNumber(3.75));
    expect(fxDistSq(fxFromInt(0), fxFromInt(0), fxFromInt(3), fxFromInt(4))).toBe(
      BigInt(fxFromInt(5)) * BigInt(fxFromInt(5)),
    );
  });

  it("computes atan2 on the axes without floating-point trig", () => {
    expect(fxAtan2(0, fxFromInt(1))).toBe(0);
    expect(fxAtan2(fxFromInt(1), 0)).toBe(FX_HALF_PI);
    expect(fxAtan2(-fxFromInt(1), 0)).toBe(-FX_HALF_PI);
    const left = fxAtan2(0, -fxFromInt(1));
    expect(Math.abs(left - FX_PI) <= 2 || Math.abs(left + FX_PI) <= 2).toBe(true);
    const diag = fxAtan2(fxFromInt(1), fxFromInt(1));
    expect(diag).toBeGreaterThan(0);
    expect(diag).toBeLessThan(FX_HALF_PI);
  });

  it("replays DeterministicRng sequences bit-identically from the same seed", () => {
    const a = new DeterministicRng(0xc0ffee);
    const b = new DeterministicRng(0xc0ffee);
    const seqA = Array.from({ length: 64 }, () => a.nextU32());
    const seqB = Array.from({ length: 64 }, () => b.nextU32());
    expect(seqA).toEqual(seqB);
    expect(seqA[0]).not.toBe(seqA[1]);
  });

  it("produces bit-identical math, RNG, and SimStateHash across repeated runs", () => {
    const first = runDeterministicScenario(0x51a7e);
    const second = runDeterministicScenario(0x51a7e);
    expect(second.rngTrace).toEqual(first.rngTrace);
    expect(second.mathTrace).toEqual(first.mathTrace);
    expect(second.hash).toBe(first.hash);
    expect(formatSimStateHash64(first.hash)).toMatch(/^[0-9a-f]{16}$/);
  });
});
