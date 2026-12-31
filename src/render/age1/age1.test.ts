import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../sim/data/registry";
import { catalogFromRegistry } from "../renderConfig";
import {
  AGE1_BUILDING_IDS,
  AGE1_HEARTH_SKIN_IDS,
  buildAge1BuildingKit,
  isAge1BuildingId,
} from "./index";
import { teamMaskCoverage, triangleCount } from "./geometry";
import { AGE1_BUILDING_FRAGMENT_SHADER } from "./material";

function loadRegistry(): DataRegistry {
  const bundle = {} as Record<string, unknown>;
  for (const fileName of DATA_FILE_NAMES) {
    const key = fileName.slice(0, -".json".length);
    bundle[key] = JSON.parse(readFileSync(path.resolve(process.cwd(), "data", fileName), "utf8")) as unknown;
  }
  return DataRegistry.fromBundle(bundle as unknown as DataBundleInput);
}

describe("Age 1 Hearth building kits", () => {
  it("covers every Age 1 buildings.json entry with textured LOD kits", () => {
    const registry = loadRegistry();
    const catalog = catalogFromRegistry(registry);
    const age1 = catalog.buildings.filter((building) => building.age === 1);
    expect(age1.map((building) => building.id).sort()).toEqual([...AGE1_BUILDING_IDS].sort());
    for (const building of age1) {
      expect(isAge1BuildingId(building.id)).toBe(true);
      for (const state of ["complete", "damaged", "foundation", "scaffold"] as const) {
        const kit = buildAge1BuildingKit(building.id, building.footprintW, building.footprintH, state);
        expect(kit.close.getAttribute("uv")).toBeDefined();
        expect(kit.close.getAttribute("teamMask")).toBeDefined();
        expect(kit.close.getAttribute("color")).toBeDefined();
        expect(triangleCount(kit.close)).toBeGreaterThan(triangleCount(kit.strategic));
        expect(triangleCount(kit.combat)).toBeGreaterThan(0);
        expect(kit.close.boundingBox).not.toBeNull();
        const box = kit.close.boundingBox;
        if (box === null) continue;
        expect(box.max.x - box.min.x).toBeLessThanOrEqual(building.footprintW + 1.15);
        expect(box.max.z - box.min.z).toBeLessThanOrEqual(building.footprintH + 1.15);
      }
    }
  });

  it("keeps team-color coverage readable on complete Age 1 buildings", () => {
    const registry = loadRegistry();
    for (const id of AGE1_BUILDING_IDS) {
      const def = registry.buildingsById.get(id);
      if (def === undefined) throw new Error(`missing ${id}`);
      const [w, h] = def.footprint.split("x").map(Number);
      const kit = buildAge1BuildingKit(id, w ?? 2, h ?? 2, "complete");
      const coverage = teamMaskCoverage(kit.close);
      expect(coverage).toBeGreaterThan(0.03);
      expect(coverage).toBeLessThan(0.55);
    }
  });

  it("builds Hearth palisade, gate, and watchtower skins", () => {
    const registry = loadRegistry();
    for (const id of AGE1_HEARTH_SKIN_IDS) {
      const def = registry.buildingsById.get(id);
      if (def === undefined) throw new Error(`missing ${id}`);
      const [w, h] = def.footprint.split("x").map(Number);
      const kit = buildAge1BuildingKit(id, w ?? 1, h ?? 1, "complete");
      expect(triangleCount(kit.close)).toBeGreaterThan(20);
      expect(teamMaskCoverage(kit.close)).toBeGreaterThan(0.02);
    }
  });

  it("samples the Age 1 atlas in the building fragment shader", () => {
    expect(AGE1_BUILDING_FRAGMENT_SHADER).toContain("uAtlas");
    expect(AGE1_BUILDING_FRAGMENT_SHADER).toContain("vTeamMask");
    const atlas = path.resolve(process.cwd(), "public/assets/age1/buildings/atlas.png");
    const bytes = readFileSync(atlas);
    expect(bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(true);
    expect(bytes.byteLength).toBeGreaterThan(10_000);
    expect(bytes.byteLength).toBeLessThan(2_500_000);
  });
});

describe("Construction",()=>{
  it("raises all eleven sites in distinct passes with finite geometry on two zoom tiers",()=>{
    const registry=loadRegistry();
    for(const def of catalogFromRegistry(registry).buildings.filter(b=>b.age===1)) {
      const counts=[];
      for(const stage of ["foundation","scaffold","frame","roof","complete"] as const){
        const kit=buildAge1BuildingKit(def.id,def.footprintW,def.footprintH,stage);
        for(const g of [kit.combat,kit.close]){
          const bounds=g.boundingBox!;
          expect(Number.isFinite(bounds.max.y)).toBe(true);
          expect(bounds.max.y).toBeGreaterThan(.1);
          expect(bounds.max.x-bounds.min.x).toBeLessThan(def.footprintW+1.15);
          expect(bounds.max.z-bounds.min.z).toBeLessThan(def.footprintH+1.15);
        }
        counts.push(triangleCount(kit.combat));
        kit.close.dispose();kit.combat.dispose();kit.strategic.dispose();
      }
      expect(new Set(counts).size,def.id).toBeGreaterThanOrEqual(4);
    }
  });
});
