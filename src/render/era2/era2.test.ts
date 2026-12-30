import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../sim/data/registry";
import { IPAD_PERF_BUDGET } from "../perfBudget";
import { STEALTH_ALPHA } from "../teamColors";
import { Era2ArmyBatcher, type SceneBuilding, type SceneResource, type SceneUnit } from "./batcher";
import { buildEra2BuildingMesh, ERA2_BUILDING_MESH_IDS } from "./buildingMeshes";
import { teamMaskCoverage, triangleCount } from "./geometry";
import { moralePipOffsets } from "./overlays";
import { createEra2ArchetypeRegistry, registerEra2Archetypes } from "./registry";
import { buildEra2UnitMesh, ERA2_UNIT_MESH_IDS } from "./unitMeshes";
import { detectionRadiusTiles, loadEra2VisualData } from "./visualData";

function loadRegistry(): DataRegistry {
  const bundle = {} as Record<string, unknown>;
  for (const fileName of DATA_FILE_NAMES) {
    const key = fileName.slice(0, -".json".length);
    bundle[key] = JSON.parse(readFileSync(path.resolve(process.cwd(), "data", fileName), "utf8")) as unknown;
  }
  return DataRegistry.fromBundle(bundle as unknown as DataBundleInput);
}

describe("Era II visual data", () => {
  it("loads morale, detection, and stealth opacity from /data JSON", () => {
    const registry = loadRegistry();
    const visual = loadEra2VisualData(registry);
    expect(visual.ageIds).toEqual([4, 5, 6]);
    expect(visual.moraleMax).toBeGreaterThan(0);
    expect(visual.moraleAuraRadiusTiles).toBeGreaterThan(0);
    expect(visual.watchtowerDetectionTiles).toBeGreaterThan(0);
    expect(visual.keenWatchBonusTiles).toBeGreaterThan(0);
    expect(visual.stealthAlpha).toBe(STEALTH_ALPHA);
    expect(detectionRadiusTiles(visual, "watchtower", false)).toBe(visual.watchtowerDetectionTiles);
    expect(detectionRadiusTiles(visual, "watchtower", true)).toBe(
      visual.watchtowerDetectionTiles + visual.keenWatchBonusTiles,
    );
    expect(visual.units.length).toBeGreaterThan(0);
    expect(visual.mercenaries.some((merc) => merc.id === "merc_veiled_blade")).toBe(true);
    expect(visual.buildings.some((building) => building.id === "mercenary_guild")).toBe(true);
  });
});

describe("Era II archetypes", () => {
  it("registers every Era II unit, mercenary, hero, and building kit", () => {
    const registry = loadRegistry();
    const sink = createEra2ArchetypeRegistry();
    const visual = registerEra2Archetypes(sink, registry);
    for (const unit of visual.units) {
      expect(sink.units.has(unit.id)).toBe(true);
    }
    for (const merc of visual.mercenaries) {
      expect(sink.units.has(merc.id)).toBe(true);
    }
    for (const building of visual.buildings) {
      for (const architecture of registry.civilizations.map((civ) => civ.architecture_set)) {
        expect(sink.buildings.has(`${building.id}::${architecture}`)).toBe(true);
      }
    }
    expect(sink.units.get("merc_veiled_blade")?.stealthCapable).toBe(true);
    expect(sink.units.get("hero_a4")?.kind).toBe("hero");
  });

  it("builds glTF-ready Era II meshes with team masks and 3-tier LOD", () => {
    const registry = loadRegistry();
    for (const id of ERA2_UNIT_MESH_IDS) {
      const kit = buildEra2UnitMesh(id);
      expect(kit.close.getAttribute("position").count).toBeGreaterThan(0);
      expect(kit.combat.getAttribute("position").count).toBeGreaterThan(0);
      expect(kit.strategic.getAttribute("position").count).toBeGreaterThan(0);
      expect(kit.close.getAttribute("teamMask")).toBeDefined();
      expect(kit.close.getAttribute("color")).toBeDefined();
      expect(teamMaskCoverage(kit.close)).toBeGreaterThan(0.12);
      expect(teamMaskCoverage(kit.close)).toBeLessThan(0.28);
      expect(triangleCount(kit.combat)).toBeLessThanOrEqual(triangleCount(kit.close));
      expect(triangleCount(kit.strategic)).toBeLessThan(triangleCount(kit.combat));
    }
    const guild = registry.buildingsById.get("mercenary_guild");
    expect(guild).toBeDefined();
    if (guild === undefined) return;
    for (const id of ERA2_BUILDING_MESH_IDS) {
      const building = registry.buildingsById.get(id);
      expect(building).toBeDefined();
      if (building === undefined) continue;
      const match = /^(\d+)x(\d+)$/.exec(building.footprint);
      expect(match).not.toBeNull();
      const kit = buildEra2BuildingMesh(id, Number(match?.[1] ?? 1), Number(match?.[2] ?? 1), "Ashlar-Imperial");
      expect(kit.close.getAttribute("normal")).toBeDefined();
      expect(teamMaskCoverage(kit.close)).toBeGreaterThan(0);
    }
  });
});

describe("Era II overlays", () => {
  it("emits 1–N green morale pips capped by data", () => {
    const visual = loadEra2VisualData(loadRegistry());
    expect(moralePipOffsets(0, visual.moraleMax)).toHaveLength(0);
    expect(moralePipOffsets(1, visual.moraleMax)).toHaveLength(1);
    expect(moralePipOffsets(visual.moraleMax, visual.moraleMax)).toHaveLength(visual.moraleMax);
    expect(moralePipOffsets(visual.moraleMax + 3, visual.moraleMax)).toHaveLength(visual.moraleMax);
  });
});

describe("iPad draw-call budget", () => {
  it("stays <= 120 draw calls with mixed Era I-II armies of 400 units", () => {
    const registry = loadRegistry();
    const visual = loadEra2VisualData(registry);
    const batcher = new Era2ArmyBatcher(registry);
    batcher.setLodTier("combat");

    const era1Ids = registry.units.filter((unit) => unit.age <= 3).map((unit) => unit.id);
    const era2Ids = [
      ...visual.units.map((unit) => unit.id),
      ...visual.mercenaries.map((merc) => merc.id),
    ];
    const roster = [...era1Ids, ...era2Ids];
    expect(roster.length).toBeGreaterThan(8);

    const units: SceneUnit[] = [];
    for (let i = 0; i < 400; i++) {
      const id = roster[i % roster.length] ?? "clubman";
      const stealthed = id === "merc_veiled_blade" && i % 2 === 0;
      units.push({
        id,
        owner: i % 2,
        x: 8 + (i % 40) * 1.4,
        z: 8 + Math.floor(i / 40) * 1.4,
        facingRad: 0,
        stealthed,
        morale: (i % visual.moraleMax) + 1,
        hero: id.startsWith("hero_"),
      });
    }

    const architectures = ["Hearth-Timber", "Ashlar-Imperial"] as const;
    const buildings: SceneBuilding[] = [];
    const buildingIds = registry.buildings.filter((building) => building.age <= 6).map((building) => building.id);
    for (let i = 0; i < buildingIds.length; i++) {
      const id = buildingIds[i];
      if (id === undefined) continue;
      buildings.push({
        id,
        owner: i % 2,
        architecture: architectures[i % 2] ?? "Hearth-Timber",
        tileX: 2 + (i % 8) * 6,
        tileY: 70 + Math.floor(i / 8) * 6,
      });
    }

    const resources: SceneResource[] = registry.resources.types.map((resource, index) => ({
      id: resource.id,
      tileX: 4 + index * 3,
      tileY: 4,
    }));

    batcher.sync(units, buildings, resources);
    batcher.setWatchtowerPlacementPreview(20, 20, false);
    const report = batcher.report(units.length);

    expect(units).toHaveLength(400);
    expect(report.drawCalls).toBeLessThanOrEqual(IPAD_PERF_BUDGET.maxDrawCalls);
    expect(report.visibleTriangles).toBeLessThanOrEqual(IPAD_PERF_BUDGET.maxVisibleTriangles);
    expect(report.overlayDrawCalls).toBe(3);
    batcher.dispose();
  });
});
