import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../sim/data/registry";
import { generateRiverValleyMap } from "../../sim/world/riverValley";
import { Terrain } from "../../sim/world/tileMap";
import { buildAge1EnvironmentLayout, layoutCounts } from "./envLayout";
import { buildSplatMaps, sampleSplatChannel } from "./splatMap";
import type { TerrainMapView } from "./types";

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

describe("Age 1 terrain splat and environment layout", () => {
  it("blends grass, river mud, and water from the river-valley tile map", () => {
    const view = viewFromGenerated();
    const maps = buildSplatMaps(view);
    expect(maps.width).toBe(view.width * 4);
    expect(maps.splat0.length).toBe(maps.width * maps.height * 4);

    let waterTiles = 0;
    let waterWeight = 0;
    let bankMud = 0;
    let grassWeight = 0;
    for (let y = 0; y < view.height; y++) {
      for (let x = 0; x < view.width; x++) {
        const terrain = view.tiles[y * view.width + x] ?? Terrain.Grass;
        if (terrain === Terrain.Water) {
          waterTiles += 1;
          waterWeight += sampleSplatChannel(maps, x + 0.5, y + 0.5, 2, 1);
        } else if (terrain === Terrain.Riverbank) {
          bankMud += sampleSplatChannel(maps, x + 0.5, y + 0.5, 1, 1);
        } else if (terrain === Terrain.Grass) {
          grassWeight += sampleSplatChannel(maps, x + 0.5, y + 0.5, 0, 0) + sampleSplatChannel(maps, x + 0.5, y + 0.5, 1, 0);
        }
      }
    }
    expect(waterTiles).toBeGreaterThan(10);
    expect(waterWeight / waterTiles).toBeGreaterThan(0.8);
    expect(bankMud).toBeGreaterThan(1);
    expect(grassWeight).toBeGreaterThan(10);
  });

  it("stamps worn paths around buildings without changing sim tiles", () => {
    const view = viewFromGenerated();
    const before = view.tiles.slice();
    const start = { tileX: 12, tileY: 12, footprintW: 4, footprintH: 4 };
    const maps = buildSplatMaps(view, [start, { tileX: 20, tileY: 14, footprintW: 2, footprintH: 2 }]);
    const path = sampleSplatChannel(maps, 14, 14, 3, 0);
    const far = sampleSplatChannel(maps, 40, 40, 3, 0);
    expect(path).toBeGreaterThan(far);
    expect(Array.from(view.tiles)).toEqual(Array.from(before));
  });

  it("places forest trees, river reeds, and scatter from the generated map", () => {
    const view = viewFromGenerated();
    const layout = buildAge1EnvironmentLayout(view);
    const counts = layoutCounts(layout);
    expect((counts.leafyTrees ?? 0) + (counts.oakTrees ?? 0) + (counts.pineTrees ?? 0)).toBeGreaterThan(12);
    expect(counts.reeds ?? 0).toBeGreaterThan(5);
    expect(counts.grassClumps ?? 0).toBeGreaterThan(10);
    expect(counts.rocks ?? 0).toBeGreaterThan(0);
  });

  it("softens river water away from a hard tile grid", () => {
    const view = viewFromGenerated();
    const maps = buildSplatMaps(view);
    let edgeSamples = 0;
    let partial = 0;
    for (let y = 1; y < view.height - 1; y++) {
      for (let x = 1; x < view.width - 1; x++) {
        const terrain = view.tiles[y * view.width + x] ?? Terrain.Grass;
        const right = view.tiles[y * view.width + (x + 1)] ?? Terrain.Grass;
        if (terrain === Terrain.Water && right !== Terrain.Water) {
          edgeSamples += 1;
          const water = sampleSplatChannel(maps, x + 0.85, y + 0.5, 2, 1);
          if (water > 0.12 && water < 0.92) partial += 1;
        }
      }
    }
    expect(edgeSamples).toBeGreaterThan(4);
    expect(partial).toBeGreaterThan(0);
  });

  it("places stumps on depleted wood sites without mutating tiles", () => {
    const view = viewFromGenerated();
    const before = view.tiles.slice();
    let forestX = 8;
    let forestY = 8;
    outer: for (let y = 0; y < view.height; y++) {
      for (let x = 0; x < view.width; x++) {
        if ((view.tiles[y * view.width + x] ?? 0) === Terrain.Forest) {
          forestX = x;
          forestY = y;
          break outer;
        }
      }
    }
    const layout = buildAge1EnvironmentLayout(view, [], [{ tileX: forestX, tileY: forestY }]);
    expect(layout.stumps.length).toBeGreaterThan(0);
    expect(Array.from(view.tiles)).toEqual(Array.from(before));
  });
});
