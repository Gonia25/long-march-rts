/**
 * Real placement validation against the live map view sent by the worker.
 */

import type { DataRegistry } from "../sim/data/registry";
import { parseFootprint, farmsPerGranary } from "../sim/world/dataAccess";
import { Terrain, HUT_BLOCKER } from "../sim/world/tileMap";
import { traceWallSegment as simTraceWallSegment } from "../sim/world/placement";
import type { InputWorldView, PlacementValidator, TilePoint, QueuedFoundation } from "./types";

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
          const occupant=map.occupied[idx]??0;
          if (occupant!==0 && occupant!==HUT_BLOCKER) return false;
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

  private granary(f:QueuedFoundation,world:InputWorldView):number {
    let candidate=-1;
    let distance=this.registry.resources.dropoff_bonus_radius_tiles**2;
    for (const b of world.buildings) {
      if(!b.alive || b.owner!==world.playerId || b.typeId!=="granary_silo" ||
         !world.report?.workshops[b.slot]?.ready) continue;
      const d=(b.tileX-f.tileX)**2+(b.tileY-f.tileY)**2;
      if(d<distance || (d===distance && candidate<0)) {candidate=b.slot;distance=d;}
    }
    return candidate;
  }

  /** Match the worker's occupancy and granary checks, then reserve space and
   * resources for each earlier foundation the player has drawn but not sent. */
  problem(f:QueuedFoundation,previous:readonly QueuedFoundation[],world:InputWorldView):string {
    const {tileX,tileY,buildingId}=f;
    const def=this.registry.buildingsById.get(buildingId);
    if (!def || !this.validateBuildingPlacement(buildingId,tileX,tileY,world)) {
      return "Blocked · choose a clear site";
    }
    const fp=parseFootprint(def.footprint);
    const silo=buildingId==="farm_plot" ? this.granary(f,world) : -1;
    if(buildingId==="farm_plot" && silo<0) {
      return "Build within "+this.registry.resources.dropoff_bonus_radius_tiles+" tiles of a finished Granary";
    }
    let farms=silo<0?0:Object.values(world.report?.workshops??{}).filter(w=>w.granary===silo).length;
    const cost:Record<string,number>={...def.cost};
    for (const other of previous) {
      const earlier=this.registry.buildingsById.get(other.buildingId);
      if(!earlier) continue;
      const size=parseFootprint(earlier.footprint);
      if (tileX<other.tileX+size.w && tileX+fp.w>other.tileX && tileY<other.tileY+size.h && tileY+fp.h>other.tileY) {
        return "Already planned · choose a clear site";
      }
      for(const [key,n] of Object.entries(earlier.cost)) cost[key]=(cost[key]??0)+n;
      if(silo>=0 && other.buildingId==="farm_plot" && this.granary(other,world)===silo) farms++;
    }
    if(silo>=0 && farms>=farmsPerGranary(this.registry)) return "Granary full · choose another Granary";
    for(const [key,n] of Object.entries(cost)) {
      const short=n-(world.stocks[key]??0);
      if(short>0)return "Need "+short+" more "+key+" for this plan";
    }
    return "";
  }

  traceWallSegment(start: TilePoint, end: TilePoint): TilePoint[] {
    return simTraceWallSegment({ x: start.tileX, y: start.tileY }, { x: end.tileX, y: end.tileY }).map(
      (tile) => ({ tileX: tile.x, tileY: tile.y }),
    );
  }
}
