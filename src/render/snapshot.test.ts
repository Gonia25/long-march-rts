import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../sim/data/registry";
import { createSimWorld, spawnBuilding, spawnEntity, spawnResourceSite } from "../sim/worldState";
import { fxFromInt } from "../sim/math/fixed";
import { catalogFromRegistry } from "./renderConfig";
import { decodeRenderSnapshot, encodeRenderSnapshot } from "./snapshot";
import { buildBuildingMesh, buildResourceMesh, buildUnitMesh, teamMaskCoverage } from "./meshes";
import { GRAPHIC_RIM_FRAGMENT_SHADER, GRAPHIC_RIM_VERTEX_SHADER } from "./shaders";
import { STEALTH_ALPHA, TEAM_COLOR_COUNT } from "./teamColors";

function loadRegistry(): DataRegistry {
  const bundle = {} as Record<string, unknown>;
  for (const fileName of DATA_FILE_NAMES) {
    const key = fileName.slice(0, -".json".length);
    bundle[key] = JSON.parse(readFileSync(path.resolve(process.cwd(), "data", fileName), "utf8")) as unknown;
  }
  return DataRegistry.fromBundle(bundle as unknown as DataBundleInput);
}

describe("render catalog, meshes, and snapshot codec", () => {
  it("builds Age 1–3 unit, building, resource, and architecture meshes from data", () => {
    const registry = loadRegistry();
    const catalog = catalogFromRegistry(registry);
    expect(catalog.camera.pitchDeg).toBe(45);
    expect(catalog.lod.closeMinTiles).toBe(catalog.camera.zoomMinTiles);
    expect(catalog.lod.strategicMaxTiles).toBe(catalog.camera.zoomMaxTiles);
    expect(catalog.architectureSets).toHaveLength(6);
    expect(catalog.resources).toHaveLength(6);

    const civilian = buildUnitMesh("civilian");
    expect(civilian.close.getAttribute("position").count).toBeGreaterThan(0);
    expect(civilian.strategic.getAttribute("position").count).toBeGreaterThan(0);
    expect(teamMaskCoverage(civilian.close)).toBeGreaterThan(0);

    const home = catalog.buildings.find((b) => b.id === "home_base");
    expect(home).toBeDefined();
    if (home === undefined) return;
    for (const architecture of catalog.architectureSets) {
      const mesh = buildBuildingMesh(home.id, home.footprintW, home.footprintH, architecture);
      expect(mesh.close.getAttribute("teamMask")).toBeDefined();
    }
    for (const resource of catalog.resources) {
      const mesh = buildResourceMesh(resource.id, resource.colorHex);
      expect(mesh.close.getAttribute("color")).toBeDefined();
    }
  });

  it("round-trips a SimWorld snapshot through the render ArrayBuffer codec", () => {
    const registry = loadRegistry();
    const world = createSimWorld({ seed: 7, playerCount: 2, registry });
    const clubman = registry.unitsById.get("clubman");
    const home = registry.buildingsById.get("home_base");
    if (clubman === undefined || home === undefined) throw new Error("missing Age 1 data");
    spawnEntity(world, {
      owner: 0,
      typeIndex: registry.units.findIndex((u) => u.id === "clubman"),
      kind: 0,
      x: fxFromInt(8),
      y: fxFromInt(11),
      facing: 0,
      hp: clubman.hp,
    });
    spawnBuilding(world, {
      owner: 1,
      typeIndex: registry.buildings.findIndex((b) => b.id === "home_base"),
      tileX: 4,
      tileY: 6,
      hp: home.hp,
    });
    spawnResourceSite(world, {
      resourceIndex: 2,
      tileX: 9,
      tileY: 3,
      remaining: registry.resources.types[2]?.site_capacity ?? 0,
    });
    const decoded = decodeRenderSnapshot(encodeRenderSnapshot(world));
    expect(decoded.entities).toHaveLength(1);
    expect(decoded.buildings).toHaveLength(1);
    expect(decoded.resources).toHaveLength(1);
    expect(decoded.entities[0]?.posX).toBe(fxFromInt(8));
    expect(decoded.entities[0]?.posY).toBe(fxFromInt(11));
  });

  it("keeps packed entity records aligned across many units", () => {
    const registry = loadRegistry();
    const world = createSimWorld({ seed: 3, playerCount: 2, registry });
    const clubman = registry.unitsById.get("clubman");
    if (clubman === undefined) throw new Error("missing clubman");
    const typeIndex = registry.units.findIndex((u) => u.id === "clubman");
    for (let i = 0; i < 12; i++) {
      spawnEntity(world, {
        owner: i % 2,
        typeIndex,
        kind: 0,
        x: fxFromInt(10 + i),
        y: fxFromInt(20 + i),
        facing: 0,
        hp: clubman.hp,
      });
    }
    const decoded = decodeRenderSnapshot(encodeRenderSnapshot(world));
    expect(decoded.entities).toHaveLength(12);
    for (let i = 0; i < 12; i++) {
      expect(decoded.entities[i]?.posX).toBe(fxFromInt(10 + i));
      expect(decoded.entities[i]?.posY).toBe(fxFromInt(20 + i));
      expect(decoded.entities[i]?.typeIndex).toBe(typeIndex);
    }
  });

  it("exports GraphicRimOutline and 45% stealth shader constants", () => {
    expect(TEAM_COLOR_COUNT).toBe(8);
    expect(STEALTH_ALPHA).toBe(0.45);
    expect(GRAPHIC_RIM_VERTEX_SHADER).toContain("teamMask");
    expect(GRAPHIC_RIM_FRAGMENT_SHADER).toContain("uOpacity");
  });
});
