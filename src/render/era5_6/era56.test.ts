import { readFileSync } from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../sim/data/registry";
import { IPAD_PERF_BUDGET } from "../perfBudget";
import { createGraphicRimOutlineMaterial } from "../shaders";
import { TEAM_COLOR_COVERAGE_MAX, TEAM_COLOR_COVERAGE_MIN } from "../teamColors";
import {
  createArchetypeRegistry,
  era56BuildingIds,
  era56MercenaryIds,
  era56UnitIds,
  futureEraIndexes,
  registerEra56Archetypes,
} from "./registry";
import { geometryTriangleCount, hasInstancingAttributes, teamMaskCoverage } from "./geometry";
import type { ArchetypeKit } from "./types";

function loadRegistry(): DataRegistry {
  const bundle = {} as Record<string, unknown>;
  for (const fileName of DATA_FILE_NAMES) {
    const key = fileName.slice(0, -".json".length);
    bundle[key] = JSON.parse(readFileSync(path.resolve(process.cwd(), "data", fileName), "utf8")) as unknown;
  }
  return DataRegistry.fromBundle(bundle as unknown as DataBundleInput);
}

function assertKit(kit: ArchetypeKit, label: string): void {
  for (const tier of ["close", "combat", "strategic"] as const) {
    const geo = kit[tier];
    expect(hasInstancingAttributes(geo), `${label} ${tier} attributes`).toBe(true);
    expect(geometryTriangleCount(geo), `${label} ${tier} tris`).toBeGreaterThan(0);
  }
  expect(geometryTriangleCount(kit.close)).toBeGreaterThan(geometryTriangleCount(kit.combat));
  expect(geometryTriangleCount(kit.combat)).toBeGreaterThan(geometryTriangleCount(kit.strategic));
  expect(geometryTriangleCount(kit.strategic)).toBe(2);
  const closeCoverage = teamMaskCoverage(kit.close);
  const combatCoverage = teamMaskCoverage(kit.combat);
  expect(closeCoverage).toBeGreaterThanOrEqual(TEAM_COLOR_COVERAGE_MIN);
  expect(closeCoverage).toBeLessThanOrEqual(TEAM_COLOR_COVERAGE_MAX);
  expect(combatCoverage).toBeGreaterThanOrEqual(TEAM_COLOR_COVERAGE_MIN);
  expect(combatCoverage).toBeLessThanOrEqual(TEAM_COLOR_COVERAGE_MAX);
}

describe("Era V–VI archetype registration", () => {
  const data = loadRegistry();
  const registry = createArchetypeRegistry();
  registerEra56Archetypes(registry, data);
  const { eraV, eraVI } = futureEraIndexes(data);

  it("derives Era V–VI indexes from ages.json", () => {
    expect(eraV).toBe(data.ages.find((age) => age.era.includes("Cybernetic"))?.era_index);
    expect(eraVI).toBe(data.ages.find((age) => age.era.includes("Transcendence"))?.era_index);
  });

  it("registers every Era V–VI unit id from units.json", () => {
    const ids = era56UnitIds(data);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      const kit = registry.getUnit(id);
      expect(kit, id).toBeDefined();
      if (kit !== undefined) assertKit(kit, id);
    }
    expect(ids).toEqual(expect.arrayContaining([
      "combat_walker",
      "swarm_titan",
      "grav_skimmer",
      "orbital_gunship",
      "hover_dreadnought",
      "singularity_colossus",
      "singularity_avatar",
    ]));
  });

  it("registers Era V–VI mercenaries from mercenaries.json unlock ages", () => {
    const ids = era56MercenaryIds(data);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      const kit = registry.getUnit(id);
      expect(kit, id).toBeDefined();
      if (kit !== undefined) assertKit(kit, id);
    }
  });

  it("registers Age 13–18 buildings including the Singularity Core", () => {
    const ids = era56BuildingIds(data);
    expect(ids).toEqual(expect.arrayContaining([
      "cyber_foundry",
      "shield_anchor",
      "wonder_orbital_elevator",
      "wonder_singularity_core",
    ]));
    for (const id of ids) {
      const kit = registry.getBuilding(id);
      expect(kit, id).toBeDefined();
      if (kit !== undefined) assertKit(kit, id);
    }
  });

  it("registers Luminous-Cyber skins for buildings that persist into Era V–VI", () => {
    const farm = data.buildings.find((building) => building.id === "farm_plot");
    expect(farm?.function.includes("Hydroponic Dome")).toBe(true);
    const hydro = registry.getBuildingSkin("farm_plot", eraV);
    expect(hydro).toBeDefined();
    if (hydro !== undefined) assertKit(hydro, "farm_plot era V");
    const wall = registry.getBuildingSkin("stone_wall", eraVI);
    expect(wall).toBeDefined();
    if (wall !== undefined) assertKit(wall, "stone_wall era VI");
    const turret = registry.getBuildingSkin("watchtower", eraV);
    expect(turret).toBeDefined();
    if (turret !== undefined) assertKit(turret, "watchtower era V");
  });

  it("builds InstancedMesh batches that fit the iPad draw-call budget", () => {
    const material = createGraphicRimOutlineMaterial();
    let drawCalls = 1;
    let closeTris = 0;
    for (const entry of registry.list()) {
      if (entry.kind === "buildingSkin") continue;
      const mesh = new THREE.InstancedMesh(entry.kit.close, material, 8);
      expect(mesh.count === 0 || mesh.instanceMatrix !== undefined).toBe(true);
      drawCalls += 1;
      closeTris += geometryTriangleCount(entry.kit.close);
      mesh.geometry.dispose();
    }
    material.dispose();
    expect(drawCalls).toBeLessThanOrEqual(IPAD_PERF_BUDGET.maxDrawCalls);
    expect(closeTris).toBeGreaterThan(0);
  });

  it("keeps a 600-unit strategic impostor army inside the iPad triangle budget", () => {
    const walker = registry.getUnit("combat_walker");
    expect(walker).toBeDefined();
    if (walker === undefined) return;
    const army = 600;
    const tris = geometryTriangleCount(walker.strategic) * army;
    expect(tris).toBeLessThanOrEqual(IPAD_PERF_BUDGET.maxVisibleTriangles);
  });
});
