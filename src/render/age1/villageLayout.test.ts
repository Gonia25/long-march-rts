import { describe, expect, it } from "vitest";
import { TerrainId, type TerrainMapView } from "../terrain/types";
import { villageHutStamps, villageHutsForHomes } from "./villageLayout";

function grassMap(): TerrainMapView {
  const width = 32;
  const height = 32;
  return {
    width,
    height,
    tiles: new Uint8Array(width * height).fill(TerrainId.Grass),
    elevation: new Uint8Array(width * height),
    occupied: new Uint8Array(width * height),
  };
}

describe("Age 1 visual village hut cluster", () => {
  it("places dressing huts around a home base without covering the lodge footprint", () => {
    const home = { id: "home_base", tileX: 12, tileY: 12, footprintW: 4, footprintH: 4 };
    const huts = villageHutsForHomes([home], grassMap(), [home]);
    expect(huts.length).toBeGreaterThanOrEqual(4);
    for (const hut of huts) {
      const overlaps =
        hut.tileX + 2 > home.tileX &&
        hut.tileY + 2 > home.tileY &&
        hut.tileX < home.tileX + home.footprintW &&
        hut.tileY < home.tileY + home.footprintH;
      expect(overlaps).toBe(false);
    }
    expect(villageHutStamps(huts)[0]?.footprintW).toBe(2);
  });
});
