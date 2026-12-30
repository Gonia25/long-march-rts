import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DataRegistry, DATA_FILE_NAMES, type DataBundleInput } from "../../sim/data/registry";
import { IPAD_PERF_BUDGET } from "../perfBudget";
import { teamMaskCoverage } from "../meshes";
import { catalogFromRegistry } from "../renderConfig";
import { lodTierForZoom } from "../lod";
import { buildCombinedEra34Battle } from "./battle";
import { ERA34_PROMPT_ALIASES, powerGridFromRegistry, siloFromRegistry } from "./data";
import { Era34RenderLayer } from "./layer";
import { Era34ArchetypeRegistry, registerEra34Archetypes, resolveEra34Id } from "./registry";
import { powerSiloViewFromState } from "../../ui/powerSiloHud";

/** Playwright iPad Pro 11 landscape viewport used by the existing e2e project. */
const IPAD_LANDSCAPE = { width: 1366, height: 1024 } as const;

function loadRegistry(): DataRegistry {
  const bundle = {} as Record<string, unknown>;
  for (const fileName of DATA_FILE_NAMES) {
    const key = fileName.slice(0, -".json".length);
    bundle[key] = JSON.parse(readFileSync(path.resolve(process.cwd(), "data", fileName), "utf8")) as unknown;
  }
  return DataRegistry.fromBundle(bundle as unknown as DataBundleInput);
}

const REQUIRED_PROMPT_IDS = [
  "musketeers",
  "cannons",
  "ironclads",
  "tanks",
  "airfields",
  "jets",
  "helicopters",
  "radar",
  "power_plant",
  "strategic_silo",
  "shadow_duelist",
  "trench_stalker",
] as const;

describe("Era III–IV archetype registration", () => {
  it("registers every Age 7–12 unit, building, and overlapping mercenary from data", () => {
    const registry = loadRegistry();
    const { catalog, sink } = registerEra34Archetypes(registry);
    const eraUnits = registry.units.filter((unit) => unit.age >= catalog.ageMin && unit.age <= catalog.ageMax);
    const eraBuildings = registry.buildings.filter((building) => building.age >= catalog.ageMin && building.age <= catalog.ageMax);
    expect(catalog.units).toHaveLength(eraUnits.length);
    expect(new Set(catalog.buildings.map((building) => building.id)).size).toBe(eraBuildings.length);
    expect(catalog.mercenaries.length).toBeGreaterThan(0);
    expect(sink).toBeInstanceOf(Era34ArchetypeRegistry);

    for (const unit of catalog.units) {
      expect(unit.kit.close.getAttribute("position").count).toBeGreaterThan(0);
      expect(unit.kit.combat.getAttribute("position").count).toBeGreaterThan(0);
      expect(unit.kit.strategic.getAttribute("position").count).toBeGreaterThan(0);
      expect(teamMaskCoverage(unit.kit.close)).toBeGreaterThan(0);
    }
  });

  it("resolves the Wave 3B prompt nicknames onto canonical data ids", () => {
    const registry = loadRegistry();
    const { catalog } = registerEra34Archetypes(registry);
    const unitIds = new Set(catalog.units.map((unit) => unit.id));
    const buildingIds = new Set(catalog.buildings.map((building) => building.id));
    for (const alias of REQUIRED_PROMPT_IDS) {
      const resolved = resolveEra34Id(alias);
      expect(ERA34_PROMPT_ALIASES[alias]).toBe(resolved);
      expect(unitIds.has(resolved) || buildingIds.has(resolved)).toBe(true);
    }
    expect(resolveEra34Id("shadow_duelist")).toBe("hero_a8");
    expect(resolveEra34Id("trench_stalker")).toBe("hero_a10");
    expect(registry.unitsById.get("hero_a8")?.name).toContain("Napoleon");
    expect(registry.unitsById.get("hero_a10")?.name).toContain("Kemal");
  });
});

describe("air altitude, shadows, and naval wakes", () => {
  it("lifts air units, drops ground shadows, and emits one wake batch for hulls", () => {
    const registry = loadRegistry();
    const { catalog, sink } = registerEra34Archetypes(registry);
    const layer = new Era34RenderLayer(sink as Era34ArchetypeRegistry);
    const jet = catalog.units.find((unit) => unit.id === "supersonic_jet");
    const heli = catalog.units.find((unit) => unit.id === "attack_heli");
    const ironclad = catalog.units.find((unit) => unit.id === "ironclad");
    const musketeer = catalog.units.find((unit) => unit.id === "line_musketeer");
    expect(jet).toBeDefined();
    expect(heli).toBeDefined();
    expect(ironclad).toBeDefined();
    expect(musketeer).toBeDefined();
    if (jet === undefined || heli === undefined || ironclad === undefined || musketeer === undefined) return;

    expect(layer.altitudeFor("supersonic_jet")).toBeGreaterThan(layer.altitudeFor("attack_heli"));
    expect(layer.altitudeFor("line_musketeer")).toBe(0);
    expect(layer.altitudeFor("ironclad")).toBe(0);

    const stats = layer.applyFrame({
      lodTier: "combat",
      viewportWidth: IPAD_LANDSCAPE.width,
      viewportHeight: IPAD_LANDSCAPE.height,
      buildings: [],
      units: [
        { id: jet.id, owner: 0, x: 10, z: 10, facingRad: 0, stealthed: false },
        { id: heli.id, owner: 0, x: 12, z: 10, facingRad: 0, stealthed: false },
        { id: ironclad.id, owner: 1, x: 20, z: 18, facingRad: 1.2, stealthed: false },
        { id: musketeer.id, owner: 0, x: 8, z: 8, facingRad: 0, stealthed: false },
      ],
    });
    expect(stats.drawCalls).toBeGreaterThan(3);
    layer.dispose();
  });
});

describe("Power Grid bar and Strategic Silo banner", () => {
  it("shows the power bar at the plant unlock age and the silo banner for the JSON warning window", () => {
    const registry = loadRegistry();
    const power = powerGridFromRegistry(registry);
    const silo = siloFromRegistry(registry);
    const plant = registry.buildingsById.get("power_plant");
    const siloBuilding = registry.buildingsById.get("strategic_silo");
    expect(plant).toBeDefined();
    expect(siloBuilding).toBeDefined();
    expect(power.unlockAge).toBe(plant?.age);
    expect(silo.warningS).toBeGreaterThan(0);
    expect(siloBuilding?.function.includes(`${silo.warningS}s visible warning`)).toBe(true);

    const before = powerSiloViewFromState(
      { age: power.unlockAge - 1, powerGenerated: power.plantOutput, powerUsed: 0, siloWarningRemainingS: null },
      power,
      silo,
    );
    expect(before.showPowerBar).toBe(false);

    const live = powerSiloViewFromState(
      {
        age: power.unlockAge,
        powerGenerated: power.plantOutput,
        powerUsed: power.plantOutput + power.radarPower,
        siloWarningRemainingS: silo.warningS,
      },
      power,
      silo,
    );
    expect(live.showPowerBar).toBe(true);
    expect(live.lowPower).toBe(true);
    expect(live.showSiloBanner).toBe(true);
    expect(live.siloWarningS).toBe(silo.warningS);

    const expired = powerSiloViewFromState(
      { age: silo.unlockAge, powerGenerated: power.plantOutput, powerUsed: 0, siloWarningRemainingS: 0 },
      power,
      silo,
    );
    expect(expired.showSiloBanner).toBe(false);
  });
});

describe("iPad combined-arms draw-call budget", () => {
  it("keeps draw calls <= 120 for a ground + naval + air battle on the iPad viewport", () => {
    const registry = loadRegistry();
    const { catalog, sink } = registerEra34Archetypes(registry);
    const layer = new Era34RenderLayer(sink as Era34ArchetypeRegistry);
    const renderCatalog = catalogFromRegistry(registry);
    const lodTier = lodTierForZoom(renderCatalog.camera.zoomDefaultTiles, renderCatalog.lod);
    const frame = buildCombinedEra34Battle(registry, catalog, {
      viewportWidth: IPAD_LANDSCAPE.width,
      viewportHeight: IPAD_LANDSCAPE.height,
      lodTier,
    });
    expect(frame.units.some((unit) => catalog.units.find((def) => def.id === unit.id)?.domain === "ground")).toBe(true);
    expect(frame.units.some((unit) => catalog.units.find((def) => def.id === unit.id)?.domain === "naval")).toBe(true);
    expect(frame.units.some((unit) => catalog.units.find((def) => def.id === unit.id)?.domain === "air")).toBe(true);
    expect(frame.viewportWidth).toBe(IPAD_LANDSCAPE.width);
    expect(frame.viewportHeight).toBe(IPAD_LANDSCAPE.height);

    const stats = layer.applyFrame(frame);
    expect(stats.drawCalls).toBeLessThanOrEqual(IPAD_PERF_BUDGET.maxDrawCalls);
    expect(stats.visibleTriangles).toBeLessThanOrEqual(IPAD_PERF_BUDGET.maxVisibleTriangles);
    expect(stats.instanceCount).toBeGreaterThan(registry.modes.population_per_player_default);
    layer.dispose();
  });
});
