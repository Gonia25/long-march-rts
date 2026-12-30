/**
 * Era III–IV render contracts. Gameplay ids, ages, footprints, and timers
 * are loaded from DataRegistry (`/data/*.json`); these types only describe
 * the mesh / layer / HUD surface the integrator can call.
 */

import type { MeshKit } from "../meshes";
import type { ArchitectureSetId, LodTier } from "../types";

export type Era34Domain = "ground" | "naval" | "air";

export interface Era34UnitArchetype {
  id: string;
  name: string;
  age: number;
  era: number;
  role: string;
  upgradeLine: string;
  armorClass: string;
  domain: Era34Domain;
  stealth: boolean;
  speedTilesS: number;
  visionTiles: number;
  pop: number;
  kit: MeshKit;
}

export interface Era34BuildingArchetype {
  id: string;
  name: string;
  age: number;
  category: string;
  footprintW: number;
  footprintH: number;
  architecture: ArchitectureSetId;
  kit: MeshKit;
}

export interface Era34MercenaryArchetype {
  id: string;
  name: string;
  unlockAge: number;
  obsoleteAge: number;
  line: string;
  armorClass: string;
  stealth: boolean;
  speedTilesS: number;
  kit: MeshKit;
}

export interface Era34PowerGridDef {
  unlockAge: number;
  plantId: string;
  plantOutput: number;
  fusionOutput: number;
  antimatterOutput: number;
  radarPower: number;
  siloPower: number;
}

export interface Era34SiloDef {
  buildingId: string;
  unlockAge: number;
  cooldownS: number;
  warningS: number;
  powerRequired: number;
}

export interface Era34Catalog {
  eraMin: number;
  eraMax: number;
  ageMin: number;
  ageMax: number;
  units: readonly Era34UnitArchetype[];
  buildings: readonly Era34BuildingArchetype[];
  mercenaries: readonly Era34MercenaryArchetype[];
  power: Era34PowerGridDef;
  silo: Era34SiloDef;
  promptAliases: Readonly<Record<string, string>>;
}

export interface Era34ArchetypeSink {
  registerUnit(archetype: Era34UnitArchetype): void;
  registerBuilding(archetype: Era34BuildingArchetype): void;
  registerMercenary(archetype: Era34MercenaryArchetype): void;
}

export interface Era34InstancePose {
  id: string;
  owner: number;
  x: number;
  z: number;
  facingRad: number;
  stealthed: boolean;
}

export interface Era34BuildingPose {
  id: string;
  owner: number;
  tileX: number;
  tileY: number;
  architecture: ArchitectureSetId;
}

export interface Era34BattleFrame {
  units: readonly Era34InstancePose[];
  buildings: readonly Era34BuildingPose[];
  lodTier: LodTier;
  viewportWidth: number;
  viewportHeight: number;
}

export interface Era34DrawStats {
  drawCalls: number;
  visibleTriangles: number;
  instanceCount: number;
  lodTier: LodTier;
  viewportWidth: number;
  viewportHeight: number;
}
