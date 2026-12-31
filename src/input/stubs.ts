/**
 * Local stubs for Wave 1A camera/picking and Wave 1C placement.
 * Used until those slices merge; InputController talks only to the interfaces.
 */

import type { DataRegistry } from "../sim/data/registry";
import type {
  CameraAdapter,
  InputWorldView,
  PickAdapter,
  PickHit,
  PlacementValidator,
  ScreenPoint,
  TilePoint,
  WorldPoint,
} from "./types";

export interface OrthoStubOptions {
  viewportWidth: number;
  viewportHeight: number;
  /** Screen pixels per world tile at the current zoom. */
  pixelsPerTile: number;
  lookAt: WorldPoint;
}

/**
 * Axis-aligned orthographic pick/project stub.
 * Maps world tiles to screen pixels around `lookAt`.
 */
export class OrthoPickStub implements PickAdapter {
  viewportWidth: number;
  viewportHeight: number;
  pixelsPerTile: number;
  lookAt: WorldPoint;
  world: InputWorldView | null = null;

  constructor(options: OrthoStubOptions) {
    this.viewportWidth = options.viewportWidth;
    this.viewportHeight = options.viewportHeight;
    this.pixelsPerTile = options.pixelsPerTile;
    this.lookAt = { ...options.lookAt };
  }

  setWorld(world: InputWorldView): void {
    this.world = world;
  }

  viewport(): { width: number; height: number } {
    return { width: this.viewportWidth, height: this.viewportHeight };
  }

  project(worldX: number, worldY: number): ScreenPoint {
    return {
      x: this.viewportWidth / 2 + (worldX - this.lookAt.x) * this.pixelsPerTile,
      y: this.viewportHeight / 2 + (worldY - this.lookAt.y) * this.pixelsPerTile,
    };
  }

  isOnScreen(worldX: number, worldY: number): boolean {
    const p = this.project(worldX, worldY);
    return p.x >= 0 && p.y >= 0 && p.x <= this.viewportWidth && p.y <= this.viewportHeight;
  }

  ground(screenX: number, screenY: number): Extract<PickHit, { kind: "ground" }> {
    const x = this.lookAt.x + (screenX - this.viewportWidth / 2) / this.pixelsPerTile;
    const y = this.lookAt.y + (screenY - this.viewportHeight / 2) / this.pixelsPerTile;
    return { kind: "ground", x, y, tileX: Math.floor(x), tileY: Math.floor(y) };
  }

  pick(screenX: number, screenY: number): PickHit {
    const world = this.world;
    const ground = this.ground(screenX, screenY);
    if (world === null) return ground;
    const { x: worldX, y: worldY, tileX, tileY } = ground;

    const hitRadius = 0.6;
    let bestUnit: { slot: number; x: number; y: number; d: number } | null = null;
    for (const entity of world.entities) {
      if (!entity.alive) continue;
      const dx = entity.x - worldX;
      const dy = entity.y - worldY;
      const d = dx * dx + dy * dy;
      if (d <= hitRadius * hitRadius && (bestUnit === null || d < bestUnit.d)) {
        bestUnit = { slot: entity.slot, x: entity.x, y: entity.y, d };
      }
    }
    if (bestUnit !== null) {
      return { kind: "unit", slot: bestUnit.slot, x: bestUnit.x, y: bestUnit.y };
    }

    for (const building of world.buildings) {
      if (!building.alive) continue;
      if (tileX === building.tileX && tileY === building.tileY) {
        return { kind: "building", slot: building.slot, x: building.tileX + 0.5, y: building.tileY + 0.5 };
      }
    }

    for (const site of world.resources) {
      if (!site.alive) continue;
      if (tileX === site.tileX && tileY === site.tileY) {
        return { kind: "resource", slot: site.slot, x: site.tileX + 0.5, y: site.tileY + 0.5 };
      }
    }

    return ground;
  }
}

export class CameraStub implements CameraAdapter {
  lookAt: WorldPoint;
  zoomTiles: number;
  northRadians = 0;
  readonly pick: OrthoPickStub;
  readonly zoomMin: number;
  readonly zoomMax: number;

  constructor(pick: OrthoPickStub, zoomTiles: number, zoomMin: number, zoomMax: number) {
    this.pick = pick;
    this.lookAt = { ...pick.lookAt };
    this.zoomTiles = zoomTiles;
    this.zoomMin = zoomMin;
    this.zoomMax = zoomMax;
    this.applyZoom();
  }

  panByScreen(dx: number, dy: number): void {
    this.lookAt = {
      x: this.lookAt.x - dx / this.pick.pixelsPerTile,
      y: this.lookAt.y - dy / this.pick.pixelsPerTile,
    };
    this.pick.lookAt = { ...this.lookAt };
  }

  setZoomTiles(tiles: number): void {
    this.zoomTiles = Math.min(this.zoomMax, Math.max(this.zoomMin, tiles));
    this.applyZoom();
  }

  getZoomTiles(): number {
    return this.zoomTiles;
  }

  jumpToWorld(x: number, y: number): void {
    this.lookAt = { x, y };
    this.pick.lookAt = { x, y };
  }

  resetNorth(): void {
    this.northRadians = 0;
  }

  rotateBy(radians: number): void {
    this.northRadians += radians;
  }

  getLookAt(): WorldPoint {
    return { ...this.lookAt };
  }

  private applyZoom(): void {
    const tilesAcross = this.zoomTiles;
    this.pick.pixelsPerTile = this.pick.viewportWidth / tilesAcross;
  }
}

/** Bresenham tile line used until Agent-1C exports traceWallSegment. */
export function stubTraceWallSegment(start: TilePoint, end: TilePoint): TilePoint[] {
  const tiles: TilePoint[] = [];
  let x0 = start.tileX;
  let y0 = start.tileY;
  const x1 = end.tileX;
  const y1 = end.tileY;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  for (;;) {
    tiles.push({ tileX: x0, tileY: y0 });
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y0 += sy;
    }
  }
  return tiles;
}

export class PlacementStub implements PlacementValidator {
  constructor(private readonly registry: DataRegistry) {}

  validateBuildingPlacement(
    buildingId: string,
    tileX: number,
    tileY: number,
    world: InputWorldView,
  ): boolean {
    if (this.registry.buildingsById.get(buildingId) === undefined) return false;
    if (tileX < 0 || tileY < 0 || tileX >= world.mapWidth || tileY >= world.mapHeight) return false;
    for (const building of world.buildings) {
      if (building.alive && building.tileX === tileX && building.tileY === tileY) return false;
    }
    return true;
  }

  traceWallSegment(start: TilePoint, end: TilePoint): TilePoint[] {
    return stubTraceWallSegment(start, end);
  }
}

/** Build a world view snapshot from plain test fixtures. */
export function emptyWorldView(partial?: Partial<InputWorldView>): InputWorldView {
  return {
    tick: 0,
    playerId: 0,
    mapWidth: 96,
    mapHeight: 96,
    age: 1,
    pop: 0,
    popCap: 0,
    stocks: {},
    incomePerMin: {},
    powerGenerated: 0,
    powerUsed: 0,
    entities: [],
    buildings: [],
    resources: [],
    lastAlert: null,
    ...partial,
  };
}
