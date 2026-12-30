import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../src/sim/data/registry";
import { DeterministicRng } from "../../src/sim/math/rng";
import { computeSimStateHash64, deserializeSimWorld, serializeSimWorld } from "../../src/sim/worldState";
import { createDawnRuntime, runHeadlessDawnMatch, stepDawnRuntime } from "../../src/sim/simWorker";
import { startingCivilianCount } from "../../src/sim/world/dataAccess";
import { generateRiverValleyMap } from "../../src/sim/world/riverValley";
import { RESOURCE_SITE_CAPACITY } from "../../src/sim/world/matchState";

const DATA_DIR = path.resolve(process.cwd(), "data");

function loadRegistry(): DataRegistry {
  const bundle = {} as Record<string, unknown>;
  for (const fileName of DATA_FILE_NAMES) {
    const key = fileName.slice(0, -".json".length);
    bundle[key] = JSON.parse(readFileSync(path.join(DATA_DIR, fileName), "utf8")) as unknown;
  }
  return DataRegistry.fromBundle(bundle as unknown as DataBundleInput);
}

describe("DeterministicRng.nextInt", () => {
  it("returns promptly for power-of-two bounds", () => {
    const rng = new DeterministicRng(0x51a7e);
    for (const bound of [1, 2, 4, 8, 16, 32, 64, 128, 256, 1024, 4096]) {
      const value = rng.nextInt(bound);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(bound);
    }
  });
});

describe("Milestone 1 integration", () => {
  it("reads Standard starting civilians from the lobby_settings array", () => {
    const registry = loadRegistry();
    expect(Array.isArray(registry.modes.lobby_settings.starting_units)).toBe(true);
    expect(startingCivilianCount(registry)).toBe(6);
  });

  it("clusters wood so Huge maps stay within resource-site capacity", () => {
    const registry = loadRegistry();
    const generated = generateRiverValleyMap(0x51a7e, registry, {
      sizeId: "huge",
      playerCount: 2,
      typeId: "deep_timberlands",
    });
    expect(generated.sites.length).toBeLessThanOrEqual(RESOURCE_SITE_CAPACITY);
    expect(generated.sites.some((site) => site.kind === "wood")).toBe(true);
    expect(generated.woodRemaining.some((wood) => wood > 0)).toBe(true);
  });

  it("hashes and serializes folded match state", () => {
    const registry = loadRegistry();
    const runtime = createDawnRuntime(registry, 0x51a7e, 2, { mapSize: "tiny" });
    for (let i = 0; i < 40; i++) stepDawnRuntime(runtime, "all");
    const hash = computeSimStateHash64(runtime.world);
    const saved = serializeSimWorld(runtime.world);
    const restored = createDawnRuntime(registry, 1, 2, { mapSize: "tiny" });
    deserializeSimWorld(saved, restored.world);
    expect(computeSimStateHash64(restored.world)).toBe(hash);
  });

  it("runs two 10-minute AI-vs-AI matches to the same hash", async () => {
    const registry = loadRegistry();
    const first = runHeadlessDawnMatch(registry, 0x51a7e, 10 * 60);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const second = runHeadlessDawnMatch(registry, 0x51a7e, 10 * 60);
    expect(second.hash).toBe(first.hash);
    expect(first.ticks).toBe(10 * 60 * 20);
  }, 480_000);
});
