/** Tile terrain for generated maps. Values are identifiers, not gameplay stats. */

export const enum Terrain {
  Grass = 0,
  Water = 1,
  Ford = 2,
  Forest = 3,
  Riverbank = 4,
}

/** Solid for navigation. A normal foundation can replace the village hut. */
export const HUT_BLOCKER = 2;

export interface TileMap {
  readonly width: number;
  readonly height: number;
  readonly tiles: Uint8Array;
  readonly elevation: Uint8Array;
  readonly occupied: Uint8Array;
}

export function tileIndex(map: TileMap, x: number, y: number): number {
  return y * map.width + x;
}

export function inBounds(map: TileMap, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < map.width && y < map.height;
}

export function terrainAt(map: TileMap, x: number, y: number): number {
  if (!inBounds(map, x, y)) return Terrain.Water;
  return map.tiles[tileIndex(map, x, y)] ?? Terrain.Water;
}

export function isWaterTerrain(terrain: number): boolean {
  return terrain === Terrain.Water;
}

export function isWalkableTerrain(terrain: number): boolean {
  return terrain !== Terrain.Water;
}

export function isLandTerrain(terrain: number): boolean {
  return terrain === Terrain.Grass || terrain === Terrain.Forest || terrain === Terrain.Riverbank || terrain === Terrain.Ford;
}

export function createEmptyTileMap(width: number, height: number): TileMap {
  const size = width * height;
  return {
    width,
    height,
    tiles: new Uint8Array(size),
    elevation: new Uint8Array(size),
    occupied: new Uint8Array(size),
  };
}

export function setTerrain(map: TileMap, x: number, y: number, terrain: number): void {
  if (!inBounds(map, x, y)) return;
  map.tiles[tileIndex(map, x, y)] = terrain;
}

export function markOccupiedRect(map: TileMap, x: number, y: number, w: number, h: number, value: number): void {
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const tx = x + dx;
      const ty = y + dy;
      if (!inBounds(map, tx, ty)) continue;
      map.occupied[tileIndex(map, tx, ty)] = value;
    }
  }
}

export function rectOccupied(
  map: TileMap, x: number, y: number, w: number, h: number, replaceable = 0,
): boolean {
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const tx = x + dx;
      const ty = y + dy;
      if (!inBounds(map, tx, ty)) return true;
      const value = map.occupied[tileIndex(map, tx, ty)];
      if (value && value !== replaceable) return true;
    }
  }
  return false;
}
