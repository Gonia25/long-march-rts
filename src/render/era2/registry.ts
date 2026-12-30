/**
 * Era II archetype registry sink.
 * Wave 1 has no shared registry yet; the integrator can implement this sink
 * or use {@link createEra2ArchetypeRegistry} until a later wave lands one.
 */

import type { DataRegistry } from "../../sim/data/registry";
import { catalogFromRegistry, parseFootprint } from "../renderConfig";
import type { MeshKit } from "../meshes";
import type { ArchitectureSetId } from "../types";
import { buildEra2BuildingMesh } from "./buildingMeshes";
import { buildEra2UnitMesh } from "./unitMeshes";
import { loadEra2VisualData, type Era2VisualData } from "./visualData";

export interface Era2UnitArchetype {
  id: string;
  kind: "unit" | "mercenary" | "hero";
  kit: MeshKit;
  stealthCapable: boolean;
}

export interface Era2BuildingArchetype {
  id: string;
  architecture: ArchitectureSetId;
  kit: MeshKit;
  footprintW: number;
  footprintH: number;
}

export interface Era2ArchetypeSink {
  registerUnitArchetype(archetype: Era2UnitArchetype): void;
  registerBuildingArchetype(archetype: Era2BuildingArchetype): void;
}

export class Era2ArchetypeRegistry implements Era2ArchetypeSink {
  readonly units = new Map<string, Era2UnitArchetype>();
  readonly buildings = new Map<string, Era2BuildingArchetype>();

  registerUnitArchetype(archetype: Era2UnitArchetype): void {
    this.units.set(archetype.id, archetype);
  }

  registerBuildingArchetype(archetype: Era2BuildingArchetype): void {
    this.buildings.set(`${archetype.id}::${archetype.architecture}`, archetype);
  }
}

export function createEra2ArchetypeRegistry(): Era2ArchetypeRegistry {
  return new Era2ArchetypeRegistry();
}

function unitKind(upgradeLine: string): Era2UnitArchetype["kind"] {
  if (upgradeLine === "hero_warrior") return "hero";
  return "unit";
}

/**
 * Registers every Era II InstancedMesh archetype (units, mercenaries, heroes,
 * buildings × architecture sets) into `sink`. Gameplay ids and footprints are
 * read from `data` (`/data/*.json` via DataRegistry).
 */
export function registerEra2Archetypes(sink: Era2ArchetypeSink, data: DataRegistry): Era2VisualData {
  const visual = loadEra2VisualData(data);
  const catalog = catalogFromRegistry(data);
  const architectures =
    catalog.architectureSets.length > 0 ? catalog.architectureSets : (["Hearth-Timber"] as const);

  for (const unit of visual.units) {
    sink.registerUnitArchetype({
      id: unit.id,
      kind: unitKind(unit.upgrade_line),
      kit: buildEra2UnitMesh(unit.id),
      stealthCapable: unit.armor_class === "stealth_bio",
    });
  }
  for (const merc of visual.mercenaries) {
    sink.registerUnitArchetype({
      id: merc.id,
      kind: "mercenary",
      kit: buildEra2UnitMesh(merc.id),
      stealthCapable: merc.armor_class === "stealth_bio",
    });
  }
  for (const building of visual.buildings) {
    const footprint = parseFootprint(building.footprint);
    for (const architecture of architectures) {
      sink.registerBuildingArchetype({
        id: building.id,
        architecture,
        kit: buildEra2BuildingMesh(building.id, footprint.w, footprint.h, architecture),
        footprintW: footprint.w,
        footprintH: footprint.h,
      });
    }
  }
  return visual;
}
