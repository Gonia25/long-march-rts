import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../src/sim/data/registry";
import { formatSimStateHash64 } from "../../src/sim/math/hash";
import { runHeadlessDawnMatch, SIM_TICK_HZ } from "../../src/sim/simWorker";

const DATA_DIR = path.resolve(process.cwd(), "data");
const MATCH_SECONDS = 10 * 60;
const MATCH_SEED = 0x51a7e;

function loadRegistry(): DataRegistry {
  const bundle = {} as Record<string, unknown>;
  for (const fileName of DATA_FILE_NAMES) {
    const key = fileName.slice(0, -".json".length);
    bundle[key] = JSON.parse(readFileSync(path.join(DATA_DIR, fileName), "utf8")) as unknown;
  }
  return DataRegistry.fromBundle(bundle as unknown as DataBundleInput);
}

test("two 10-minute AI-vs-AI Dawn Era matches yield bit-identical SimStateHash", () => {
  test.setTimeout(240_000);
  const registry = loadRegistry();
  const first = runHeadlessDawnMatch(registry, MATCH_SEED, MATCH_SECONDS);
  const second = runHeadlessDawnMatch(registry, MATCH_SEED, MATCH_SECONDS);
  expect(first.ticks).toBe(MATCH_SECONDS * SIM_TICK_HZ);
  expect(second.ticks).toBe(first.ticks);
  expect(formatSimStateHash64(second.hash)).toBe(formatSimStateHash64(first.hash));
  expect(second.hash).toBe(first.hash);
});
