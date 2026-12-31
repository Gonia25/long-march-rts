import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../../sim/data/registry";
import { generateRiverValleyMap } from "../../../sim/world/riverValley";
import { catalogFromRegistry } from "../../renderConfig";
import type { RenderSnapshot } from "../../types";
import type { TerrainMapView } from "../../terrain/types";
import { hearthCountFromSnapshot } from "../hearthFire";
import { Age1PropsLayer } from "./layer";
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

function viewFromGenerated(registry = loadRegistry()): TerrainMapView {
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

  it("keeps the approach to deposits and timber stacks clear of the whole fence", () => {
    const view = viewFromGenerated();
    const home = {id:"home_base",tileX:27,tileY:48,footprintW:4,footprintH:4,owner:0};
    const sites = [
      {tileX:28,tileY:40,resourceIndex:5}, {tileX:37,tileY:45,resourceIndex:3},
      {tileX:34,tileY:60,resourceIndex:4}, {tileX:31,tileY:57,resourceIndex:0},
    ];
    const layout = buildAge1PropLayout(view,[home],sites);
    expect(layout.palisades.length).toBeGreaterThan(4);
    expect(layout).toEqual(buildAge1PropLayout(view,[home],sites));
    for (const p of layout.palisades) {
      for (let i=-12;i<=12;i++) {
        const x=p.x+Math.cos(p.yaw)*p.scale*1.17*i/12;
        const z=p.z-Math.sin(p.yaw)*p.scale*1.17*i/12;
        expect(sites.every(s=>Math.hypot(s.tileX+.5-x,s.tileY+.5-z)>1.44)).toBe(true);
        expect(layout.logPiles.every(s=>Math.hypot(s.x-x,s.z-z)>.94)).toBe(true);
      }
    }
  });

  it("shows red fruit only for live visible forage and ignores newly observed wood", () => {
    const layer = new Age1PropsLayer("auto_ipad");
    const registry = loadRegistry(), catalog = catalogFromRegistry(registry);
    const patch = {slot:3,tileX:31,tileY:57,resourceIndex:0,siteKind:6,remaining:50};
    const snapshot: RenderSnapshot = {tick:1,buildings:[],entities:[],playerCivIndex:[0],resources:[patch]};
    const view = viewFromGenerated(registry);
    layer.setMapView(view);
    layer.applySnapshot(snapshot,catalog);
    const first = layer.bakedLayout();
    expect(first?.berryBushes.length).toBeGreaterThan(1);
    layer.updateTiles([0,view.tiles[0]!,view.occupied[0]!]);
    layer.applySnapshot({...snapshot,tick:2,resources:[{...patch,remaining:19},
      {...patch,slot:4,siteKind:7,resourceIndex:2}]},catalog);
    expect(layer.bakedLayout()).toBe(first);
    layer.applySnapshot({...snapshot,tick:3,resources:[{...patch,remaining:0},
      {...patch,slot:5,siteKind:8},{...patch,slot:6,siteKind:11}]},catalog);
    expect(layer.bakedLayout()?.berryBushes).toHaveLength(0);
    expect(patch.remaining).toBe(50);
    layer.dispose();
    expect(layer.group.children).toHaveLength(0);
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
