import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../../sim/data/registry";
import { generateRiverValleyMap } from "../../../sim/world/riverValley";
import type { TerrainMapView } from "../../terrain/types";
import { hearthCountFromSnapshot } from "../hearthFire";
import { buildAge1PropLayout, propLayoutCounts } from "./layout";
import {
  buildBerryBushKit,
  buildHideRackKit,
  buildLogPileKit,
  buildPalisadeKit,
  buildStonePileKit,
} from "./meshes";

function loadRegistry(): DataRegistry {
  const bundle = {} as Record<string, unknown>;
  for (const fileName of DATA_FILE_NAMES) {
    const key = fileName.slice(0, -".json".length);
    bundle[key] = JSON.parse(readFileSync(path.resolve(process.cwd(), "data", fileName), "utf8")) as unknown;
  }
  return DataRegistry.fromBundle(bundle as unknown as DataBundleInput);
}

function viewFromGenerated(): TerrainMapView {
  const registry = loadRegistry();
  const generated = generateRiverValleyMap(1, registry, { sizeId: "tiny", playerCount: 2, typeId: "river_valley" });
  return {
    width: generated.width,
    height: generated.height,
    tiles: generated.map.tiles,
    elevation: generated.map.elevation,
    occupied: generated.map.occupied,
  };
}

describe("Age 1 settlement props and hearth fire", () => {
  it("builds readable palisade, pile, berry, and hide-rack kits", () => {
    for (const kit of [buildPalisadeKit(), buildLogPileKit(), buildStonePileKit(), buildBerryBushKit(), buildHideRackKit()]) {
      expect(kit.close.getAttribute("position").count).toBeGreaterThan(24);
      expect(kit.close.getAttribute("color")).toBeDefined();
      expect(kit.strategic.getAttribute("position").count).toBeGreaterThan(0);
    }
  });

  it("places lodge props, berry bushes, and village scatter without mutating tiles", () => {
    const view = viewFromGenerated();
    const before = view.tiles.slice();
    const layout = buildAge1PropLayout(
      view,
      [{ id: "home_base", tileX: 12, tileY: 12, footprintW: 4, footprintH: 4, owner: 0 }],
      [{ resourceIndex: 0, tileX: 18, tileY: 16 }],
    );
    const counts = propLayoutCounts(layout);
    expect(counts.palisades ?? 0).toBeGreaterThan(4);
    expect(counts.logPiles ?? 0).toBeGreaterThan(0);
    expect(counts.stonePiles ?? 0).toBeGreaterThan(0);
    expect(counts.hideRacks ?? 0).toBeGreaterThan(0);
    expect(counts.berryBushes ?? 0).toBeGreaterThan(1);
    expect(counts.grassTufts ?? 0).toBeGreaterThan(10);
    expect(Array.from(view.tiles)).toEqual(Array.from(before));
  });

  it("counts home_base hearths from a render snapshot catalog", () => {
    const catalog = {
      buildingIdByTypeIndex: ["home_base", "dwelling"],
      buildings: [
        { id: "home_base", age: 1, footprintW: 4, footprintH: 4, category: "civic" },
        { id: "dwelling", age: 1, footprintW: 2, footprintH: 2, category: "civic" },
      ],
    };
    const snapshot = {
      tick: 1,
      entities: [],
      buildings: [
        { slot: 1, owner: 0, typeIndex: 0, flags: 0, tileX: 10, tileY: 10, hp: 10, hpMax: 10, buildProgress: 1 },
        { slot: 2, owner: 0, typeIndex: 1, flags: 0, tileX: 16, tileY: 10, hp: 10, hpMax: 10, buildProgress: 1 },
      ],
      resources: [],
      playerCivIndex: [0],
    };
    expect(hearthCountFromSnapshot(snapshot, catalog as never)).toBe(1);
  });
});
