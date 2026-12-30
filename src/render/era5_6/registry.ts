/**
 * Era V–VI archetype registry. Ages, pops, footprints, and unlock ages are
 * read from `/data/*.json` via DataRegistry — never hardcoded gameplay tables.
 */

import type { ArchitectureSetId } from "../types";
import { buildEra56BuildingKit } from "./buildings";
import { parseFootprint } from "./geometry";
import type {
  ArchetypeKit,
  ArchetypeRegistry,
  Era56BuildingVisual,
  Era56DataSource,
  Era56UnitVisual,
  RegisteredArchetype,
} from "./types";
import { buildEra56MercenaryKit, buildEra56UnitKit } from "./units";

const CYBER_ARCHITECTURE: ArchitectureSetId = "Luminous-Cyber";

export function createArchetypeRegistry(): ArchetypeRegistry {
  const units = new Map<string, ArchetypeKit>();
  const buildings = new Map<string, ArchetypeKit>();
  const skins = new Map<string, ArchetypeKit>();
  const entries: RegisteredArchetype[] = [];

  const skinKey = (id: string, eraIndex: number): string => `${id}::era${eraIndex}`;

  return {
    registerUnit(id, kit, eraIndex) {
      units.set(id, kit);
      entries.push({ id, kind: "unit", eraIndex, kit });
    },
    registerBuilding(id, kit, eraIndex) {
      buildings.set(id, kit);
      entries.push({ id, kind: "building", eraIndex, kit });
    },
    registerBuildingSkin(id, eraIndex, kit, architecture) {
      skins.set(skinKey(id, eraIndex), kit);
      entries.push({
        id,
        kind: "buildingSkin",
        eraIndex,
        kit,
        architecture: architecture ?? CYBER_ARCHITECTURE,
      });
    },
    getUnit(id) {
      return units.get(id);
    },
    getBuilding(id) {
      return buildings.get(id);
    },
    getBuildingSkin(id, eraIndex) {
      return skins.get(skinKey(id, eraIndex));
    },
    list() {
      return entries;
    },
  };
}

export function futureEraIndexes(data: Era56DataSource): { eraV: number; eraVI: number } {
  const indexes = [...new Set(data.ages.map((age) => age.era_index))].sort((a, b) => a - b);
  const eraVI = indexes[indexes.length - 1];
  const eraV = indexes[indexes.length - 2];
  if (eraV === undefined || eraVI === undefined) {
    throw new Error("ages.json must define at least two era_index values for Era V–VI registration");
  }
  return { eraV, eraVI };
}

function eraIndexForAge(data: Era56DataSource, ageId: number): number | undefined {
  return data.ages.find((age) => age.id === ageId)?.era_index;
}

function isFutureEra(eraIndex: number | undefined, eraV: number, eraVI: number): eraIndex is number {
  return eraIndex === eraV || eraIndex === eraVI;
}

function unitVisualFromDef(unit: Era56DataSource["units"][number]): Era56UnitVisual {
  return {
    id: unit.id,
    era: unit.era,
    pop: unit.pop,
    role: unit.role,
    upgradeLine: unit.upgrade_line,
    armorClass: unit.armor_class,
  };
}

function buildingVisual(
  building: Era56DataSource["buildings"][number],
  eraIndex: number,
): Era56BuildingVisual {
  const footprint = parseFootprint(building.footprint);
  return {
    id: building.id,
    age: building.age,
    eraIndex,
    footprintW: footprint.w,
    footprintH: footprint.h,
    category: building.category,
  };
}

/**
 * Register every Era V–VI unit, mercenary, newly unlocked building, and
 * Luminous-Cyber evolution skin. Call from the integrator after DataRegistry
 * load; this folder does not edit `src/main.ts`.
 */
export function registerEra56Archetypes(registry: ArchetypeRegistry, data: Era56DataSource): void {
  const { eraV, eraVI } = futureEraIndexes(data);

  for (const unit of data.units) {
    const eraFromAge = eraIndexForAge(data, unit.age);
    if (!isFutureEra(unit.era, eraV, eraVI) && !isFutureEra(eraFromAge, eraV, eraVI)) continue;
    const eraIndex = isFutureEra(unit.era, eraV, eraVI) ? unit.era : (eraFromAge ?? eraV);
    registry.registerUnit(unit.id, buildEra56UnitKit(unitVisualFromDef(unit)), eraIndex);
  }

  for (const merc of data.mercenaries) {
    const eraIndex = eraIndexForAge(data, merc.unlock_age);
    if (!isFutureEra(eraIndex, eraV, eraVI)) continue;
    registry.registerUnit(
      merc.id,
      buildEra56MercenaryKit({
        id: merc.id,
        era: eraIndex,
        pop: merc.pop,
        role: merc.line,
        upgradeLine: merc.upgrade_line,
        armorClass: merc.armor_class,
      }),
      eraIndex,
    );
  }

  for (const building of data.buildings) {
    const eraIndex = eraIndexForAge(data, building.age);
    if (isFutureEra(eraIndex, eraV, eraVI)) {
      registry.registerBuilding(building.id, buildEra56BuildingKit(buildingVisual(building, eraIndex)), eraIndex);
      continue;
    }
    for (const skinEra of [eraV, eraVI]) {
      registry.registerBuildingSkin(
        building.id,
        skinEra,
        buildEra56BuildingKit(buildingVisual(building, skinEra)),
        CYBER_ARCHITECTURE,
      );
    }
  }
}

export function era56UnitIds(data: Era56DataSource): string[] {
  const { eraV, eraVI } = futureEraIndexes(data);
  return data.units
    .filter((unit) => isFutureEra(unit.era, eraV, eraVI) || isFutureEra(eraIndexForAge(data, unit.age), eraV, eraVI))
    .map((unit) => unit.id);
}

export function era56MercenaryIds(data: Era56DataSource): string[] {
  const { eraV, eraVI } = futureEraIndexes(data);
  return data.mercenaries
    .filter((merc) => isFutureEra(eraIndexForAge(data, merc.unlock_age), eraV, eraVI))
    .map((merc) => merc.id);
}

export function era56BuildingIds(data: Era56DataSource): string[] {
  const { eraV, eraVI } = futureEraIndexes(data);
  return data.buildings
    .filter((building) => isFutureEra(eraIndexForAge(data, building.age), eraV, eraVI))
    .map((building) => building.id);
}
