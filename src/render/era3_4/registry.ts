/**
 * Registers Era III–IV InstancedMesh archetypes from DataRegistry.
 * Integrator entry point: `registerEra34Archetypes(registry)`.
 */

import type { DataRegistry } from "../../sim/data/registry";
import type { MeshKit } from "../meshes";
import {
  ERA34_PROMPT_ALIASES,
  architectureSetsFromRegistry,
  domainForArmor,
  era34AgeBounds,
  eraIndexForAge,
  isEra34Age,
  isStealthArmor,
  powerGridFromRegistry,
  siloFromRegistry,
} from "./data";
import { buildEra34BuildingKit, buildEra34MercKit, buildEra34UnitKit } from "./meshes";
import type {
  Era34ArchetypeSink,
  Era34BuildingArchetype,
  Era34Catalog,
  Era34MercenaryArchetype,
  Era34UnitArchetype,
} from "./types";
import { ERA3_INDEX, ERA4_INDEX } from "./data";

export class Era34ArchetypeRegistry implements Era34ArchetypeSink {
  readonly units = new Map<string, Era34UnitArchetype>();
  readonly buildings = new Map<string, Era34BuildingArchetype>();
  readonly mercenaries = new Map<string, Era34MercenaryArchetype>();

  registerUnit(archetype: Era34UnitArchetype): void {
    this.units.set(archetype.id, archetype);
  }

  registerBuilding(archetype: Era34BuildingArchetype): void {
    this.buildings.set(`${archetype.id}::${archetype.architecture}`, archetype);
  }

  registerMercenary(archetype: Era34MercenaryArchetype): void {
    this.mercenaries.set(archetype.id, archetype);
  }

  unitKit(id: string): MeshKit | undefined {
    const resolved = ERA34_PROMPT_ALIASES[id] ?? id;
    return this.units.get(resolved)?.kit ?? this.mercenaries.get(resolved)?.kit;
  }

  buildingKit(id: string, architecture: Era34BuildingArchetype["architecture"]): MeshKit | undefined {
    const resolved = ERA34_PROMPT_ALIASES[id] ?? id;
    return this.buildings.get(`${resolved}::${architecture}`)?.kit;
  }
}

function mercenaryActiveInEra34(registry: DataRegistry, unlockAge: number, obsoleteAge: number): boolean {
  const bounds = era34AgeBounds(registry);
  return unlockAge <= bounds.ageMax && obsoleteAge > bounds.ageMin;
}

export function buildEra34Catalog(registry: DataRegistry): Era34Catalog {
  const bounds = era34AgeBounds(registry);
  const architectures = architectureSetsFromRegistry(registry);
  const units: Era34UnitArchetype[] = [];
  for (const unit of registry.units) {
    if (!isEra34Age(registry, unit.age)) continue;
    units.push({
      id: unit.id,
      name: unit.name,
      age: unit.age,
      era: unit.era,
      role: unit.role,
      upgradeLine: unit.upgrade_line,
      armorClass: unit.armor_class,
      domain: domainForArmor(unit.armor_class),
      stealth: isStealthArmor(unit.armor_class),
      speedTilesS: unit.speed_tiles_s,
      visionTiles: unit.vision_tiles,
      pop: unit.pop,
      kit: buildEra34UnitKit(unit),
    });
  }
  const buildings: Era34BuildingArchetype[] = [];
  for (const building of registry.buildings) {
    if (!isEra34Age(registry, building.age)) continue;
    const footprint = building.footprint.split("x");
    const footprintW = Number(footprint[0] ?? 1);
    const footprintH = Number(footprint[1] ?? 1);
    for (const architecture of architectures) {
      buildings.push({
        id: building.id,
        name: building.name,
        age: building.age,
        category: building.category,
        footprintW,
        footprintH,
        architecture,
        kit: buildEra34BuildingKit(building, architecture),
      });
    }
  }
  const mercenaries: Era34MercenaryArchetype[] = [];
  for (const merc of registry.mercenaries) {
    if (!mercenaryActiveInEra34(registry, merc.unlock_age, merc.obsolete_age)) continue;
    mercenaries.push({
      id: merc.id,
      name: merc.name,
      unlockAge: merc.unlock_age,
      obsoleteAge: merc.obsolete_age,
      line: merc.line,
      armorClass: merc.armor_class,
      stealth: isStealthArmor(merc.armor_class),
      speedTilesS: merc.speed_tiles_s,
      kit: buildEra34MercKit(merc),
    });
  }
  return {
    eraMin: ERA3_INDEX,
    eraMax: ERA4_INDEX,
    ageMin: bounds.ageMin,
    ageMax: bounds.ageMax,
    units,
    buildings,
    mercenaries,
    power: powerGridFromRegistry(registry),
    silo: siloFromRegistry(registry),
    promptAliases: ERA34_PROMPT_ALIASES,
  };
}

/**
 * Build Era III–IV mesh kits from `/data/*.json` and register them on `sink`.
 * When `sink` is omitted, a fresh {@link Era34ArchetypeRegistry} is returned
 * together with the catalog so a later wave can adopt the kits.
 */
export function registerEra34Archetypes(
  registry: DataRegistry,
  sink?: Era34ArchetypeSink,
): { catalog: Era34Catalog; sink: Era34ArchetypeSink } {
  const catalog = buildEra34Catalog(registry);
  const target = sink ?? new Era34ArchetypeRegistry();
  for (const unit of catalog.units) target.registerUnit(unit);
  for (const building of catalog.buildings) target.registerBuilding(building);
  for (const merc of catalog.mercenaries) target.registerMercenary(merc);
  return { catalog, sink: target };
}

export function resolveEra34Id(id: string): string {
  return ERA34_PROMPT_ALIASES[id] ?? id;
}

export { eraIndexForAge };
