/**
 * Era V–VI archetype contracts. Mesh kits match Wave 1 `MeshKit` so the
 * integrator can drop them into the existing InstancedMesh + 3-tier LOD path.
 */

import type * as THREE from "three";
import type { ArchitectureSetId, LodTier } from "../types";

export type Era56LodTier = LodTier;

/** Three LOD geometries with vertex colors + `teamMask` for GraphicRimOutline. */
export interface ArchetypeKit {
  close: THREE.BufferGeometry;
  combat: THREE.BufferGeometry;
  strategic: THREE.BufferGeometry;
}

export type ArchetypeKind = "unit" | "building" | "buildingSkin";

export interface RegisteredArchetype {
  id: string;
  kind: ArchetypeKind;
  eraIndex: number;
  kit: ArchetypeKit;
  architecture?: ArchitectureSetId;
}

/**
 * Collector the integrator (or a later wave) passes into
 * {@link registerEra56Archetypes}. Lookups are by data JSON ids.
 */
export interface ArchetypeRegistry {
  registerUnit(id: string, kit: ArchetypeKit, eraIndex: number): void;
  registerBuilding(id: string, kit: ArchetypeKit, eraIndex: number): void;
  registerBuildingSkin(
    id: string,
    eraIndex: number,
    kit: ArchetypeKit,
    architecture?: ArchitectureSetId,
  ): void;
  getUnit(id: string): ArchetypeKit | undefined;
  getBuilding(id: string): ArchetypeKit | undefined;
  getBuildingSkin(id: string, eraIndex: number): ArchetypeKit | undefined;
  list(): readonly RegisteredArchetype[];
}

/** Minimal DataRegistry slice used to decide which Era V–VI ids to register. */
export interface Era56DataSource {
  ages: readonly { id: number; era_index: number }[];
  units: readonly {
    id: string;
    age: number;
    era: number;
    pop: number;
    role: string;
    upgrade_line: string;
    armor_class: string;
  }[];
  buildings: readonly {
    id: string;
    age: number;
    footprint: string;
    category: string;
    function: string;
  }[];
  mercenaries: readonly {
    id: string;
    unlock_age: number;
    pop: number;
    upgrade_line: string;
    line: string;
    armor_class: string;
  }[];
}

export interface Era56UnitVisual {
  id: string;
  era: number;
  pop: number;
  role: string;
  upgradeLine: string;
  armorClass: string;
}

export interface Era56BuildingVisual {
  id: string;
  age: number;
  eraIndex: number;
  footprintW: number;
  footprintH: number;
  category: string;
}
