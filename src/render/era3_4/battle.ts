/**
 * Combined ground + naval + air battle fixture for the iPad draw-call test.
 * Army size comes from `modes.json` default population; map span from `tiny`.
 */

import type { DataRegistry } from "../../sim/data/registry";
import { lodTierForZoom } from "../lod";
import { catalogFromRegistry } from "../renderConfig";
import type { ArchitectureSetId, LodTier } from "../types";
import { architectureSetsFromRegistry, defaultPopulation, tinyMapSize } from "./data";
import type { Era34Catalog, Era34BattleFrame, Era34BuildingPose, Era34InstancePose } from "./types";

export interface CombinedBattleOptions {
  viewportWidth: number;
  viewportHeight: number;
  lodTier?: LodTier;
}

function architectureForOwner(sets: readonly ArchitectureSetId[], owner: number): ArchitectureSetId {
  return sets[owner % Math.max(sets.length, 1)] ?? "Obsidian-Industrial";
}

export function buildCombinedEra34Battle(
  registry: DataRegistry,
  catalog: Era34Catalog,
  options: CombinedBattleOptions,
): Era34BattleFrame {
  const pop = defaultPopulation(registry);
  const map = tinyMapSize(registry);
  const renderCatalog = catalogFromRegistry(registry);
  const lodTier = options.lodTier ?? lodTierForZoom(renderCatalog.camera.zoomDefaultTiles, renderCatalog.lod);
  const architectures = architectureSetsFromRegistry(registry);
  const units: Era34InstancePose[] = [];
  const buildings: Era34BuildingPose[] = [];

  const ground = catalog.units.filter((unit) => unit.domain === "ground");
  const naval = catalog.units.filter((unit) => unit.domain === "naval");
  const air = catalog.units.filter((unit) => unit.domain === "air");
  const mercs = catalog.mercenaries;

  const perPlayer = pop;
  const owners = [0, 1] as const;
  for (const owner of owners) {
    const army: Era34InstancePose[] = [];
    const pushCycle = (ids: readonly { id: string; stealth: boolean }[], share: number): void => {
      if (ids.length === 0) return;
      for (let i = 0; i < share; i++) {
        const def = ids[i % ids.length];
        if (def === undefined) continue;
        army.push({
          id: def.id,
          owner,
          x: 8 + (i % 24) + owner * 28,
          z: 8 + Math.floor(i / 24) + owner * 10,
          facingRad: owner === 0 ? 0 : Math.PI,
          stealthed: def.stealth,
        });
      }
    };
    const groundShare = Math.floor(perPlayer * 0.62);
    const navalShare = Math.floor(perPlayer * 0.2);
    const airShare = perPlayer - groundShare - navalShare;
    pushCycle(ground, groundShare);
    pushCycle(naval, navalShare);
    pushCycle(air, airShare);
    for (const merc of mercs) {
      army.push({
        id: merc.id,
        owner,
        x: 12 + owner * 20,
        z: 40 + merc.unlockAge,
        facingRad: 0,
        stealthed: merc.stealth,
      });
    }
    units.push(...army);

    const architecture = architectureForOwner(architectures, owner);
    const uniqueBuildings = [...new Set(catalog.buildings.map((building) => building.id))];
    uniqueBuildings.forEach((id, index) => {
      buildings.push({
        id,
        owner,
        tileX: 4 + index * 6,
        tileY: 4 + owner * (map.height * 0.5),
        architecture,
      });
    });
  }

  return {
    units,
    buildings,
    lodTier,
    viewportWidth: options.viewportWidth,
    viewportHeight: options.viewportHeight,
  };
}
