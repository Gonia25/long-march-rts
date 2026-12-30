/**
 * Real placement validation against the live map view sent by the worker.
 */

import type { DataRegistry } from "../sim/data/registry";
import { parseFootprint } from "../sim/world/dataAccess";
import { Terrain } from "../sim/world/tileMap";
import { traceWallSegment as simTraceWallSegment } from "../sim/world/placement";
import type { InputWorldView, PlacementValidator, TilePoint } from "./types";

export interface MapPlacementView {
  mapWidth: number;
  mapHeight: number;
  tiles: Uint8Array;
  occupied: Uint8Array;
  aquiferNodes: Array<{ tileX: number; tileY: number }>;
}

export class MapPlacementValidator implements PlacementValidator {
  constructor(
    private readonly registry: DataRegistry,
    private readonly getMap: () => MapPlacementView | undefined,
  ) {}

  validateBuildingPlacement(
    buildingId: string,
    tileX: number,
    tileY: number,
    world: InputWorldView,
  ): boolean {
    const def = this.registry.buildingsById.get(buildingId);
    if (def === undefined) return false;
    if (def.age > world.age) return false;
    const fp = parseFootprint(def.footprint);
    const map = this.getMap();
    if (tileX < 0 || tileY < 0 || tileX + fp.w > world.mapWidth || tileY + fp.h > world.mapHeight) {
      return false;
    }
    if (map !== undefined) {
      let sawWater = false;
      let sawLand = false;
      for (let dy = 0; dy < fp.h; dy++) {
        for (let dx = 0; dx < fp.w; dx++) {
          const x = tileX + dx;
          const y = tileY + dy;
          const idx = y * map.mapWidth + x;
          const terrain = map.tiles[idx] ?? Terrain.Water;
          if (terrain === Terrain.Water) sawWater = true;
          if (terrain !== Terrain.Water && terrain !== Terrain.Ford) sawLand = true;
          if (buildingId !== "dockyard" && (terrain === Terrain.Water || terrain === Terrain.Ford)) {
            return false;
          }
          if ((map.occupied[idx] ?? 0) !== 0) return false;
        }
      }
      if (buildingId === "dockyard" && !(sawWater && sawLand)) return false;
      if (buildingId === "water_well") {
        const hit = map.aquiferNodes.some(
          (node) =>
            node.tileX >= tileX &&
            node.tileX < tileX + fp.w &&
            node.tileY >= tileY &&
            node.tileY < tileY + fp.h,
        );
        if (!hit) return false;
      }
    }
    for (const building of world.buildings) {
      if (!building.alive) continue;
      const other = this.registry.buildingsById.get(building.typeId);
      const ofp = parseFootprint(other?.footprint ?? "1x1");
      const overlap =
        tileX < building.tileX + ofp.w &&
        tileX + fp.w > building.tileX &&
        tileY < building.tileY + ofp.h &&
        tileY + fp.h > building.tileY;
      if (overlap) return false;
    }
    return true;
  }

  traceWallSegment(start: TilePoint, end: TilePoint): TilePoint[] {
    return simTraceWallSegment({ x: start.tileX, y: start.tileY }, { x: end.tileX, y: end.tileY }).map(
      (tile) => ({ tileX: tile.x, tileY: tile.y }),
    );
  }
}
