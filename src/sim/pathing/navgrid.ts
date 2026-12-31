/**
 * 1×1 tile navigation grid with elevation, blockers, and 3-tile friendly gates.
 */

import { parseFootprint } from "./parse";
import { Terrain, type TileMap } from "../world/tileMap";

export const TILE_OPEN = 0;
export const TILE_BLOCKED = 1;
export const TILE_GATE = 2;

export interface GateRecord {
  slot: number;
  owner: number;
  tiles: number[];
  open: boolean;
}

export class NavGrid {
  readonly width: number;
  readonly height: number;
  readonly walk: Uint8Array;
  readonly elevation: Int8Array;
  readonly gateOwner: Int16Array;
  readonly manualBlocked: Uint8Array;
  readonly gates: GateRecord[] = [];
  costVersion = 1;
  gateAccessVersion = 1;
  private readonly gateAccess = Uint8Array.from({ length: 8 }, (_, owner) => 1 << owner);

  constructor(width: number, height: number) {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
      throw new RangeError("NavGrid dimensions must be positive integers");
    }
    this.width = width;
    this.height = height;
    const n = width * height;
    this.walk = new Uint8Array(n);
    this.elevation = new Int8Array(n);
    this.gateOwner = new Int16Array(n);
    this.manualBlocked = new Uint8Array(n);
    this.gateOwner.fill(-1);
  }

  index(tx: number, ty: number): number {
    return ty * this.width + tx;
  }

  inBounds(tx: number, ty: number): boolean {
    return tx >= 0 && ty >= 0 && tx < this.width && ty < this.height;
  }

  setElevation(tx: number, ty: number, elevation: number): void {
    if (!this.inBounds(tx, ty)) return;
    this.elevation[this.index(tx, ty)] = elevation;
  }

  elevationAt(tx: number, ty: number): number {
    if (!this.inBounds(tx, ty)) return 0;
    return this.elevation[this.index(tx, ty)] ?? 0;
  }

  blockRect(tx: number, ty: number, w: number, h: number): void {
    let changed = false;
    for (let y = ty; y < ty + h; y++) {
      for (let x = tx; x < tx + w; x++) {
        if (!this.inBounds(x, y)) continue;
        const idx = this.index(x, y);
        // A temporary obstacle may already block this tile. Still record
        // the persistent blocker so the next map sync cannot reopen it.
        if (this.walk[idx] !== TILE_BLOCKED) changed = true;
        this.walk[idx] = TILE_BLOCKED;
        this.manualBlocked[idx] = 1;
      }
    }
    if (changed) this.costVersion += 1;
  }

  addGate(slot: number, owner: number, tx: number, ty: number, footprint: string): void {
    const size = parseFootprint(footprint);
    const tiles: number[] = [];
    for (let y = ty; y < ty + size.h; y++) {
      for (let x = tx; x < tx + size.w; x++) {
        if (!this.inBounds(x, y)) continue;
        const idx = this.index(x, y);
        this.walk[idx] = TILE_GATE;
        this.gateOwner[idx] = owner;
        tiles.push(idx);
      }
    }
    this.gates.push({ slot, owner, tiles, open: false });
    this.costVersion += 1;
  }

  setGateOpen(slot: number, open: boolean): void {
    const gate = this.gates.find((g) => g.slot === slot);
    if (gate === undefined || gate.open === open) return;
    // The animation state does not change passage: friendly units can
    // always use it, hostile ones cannot. Keep the route cache warm.
    gate.open = open;
  }

  /** Alliance permissions apply to physical gates, not separate aircraft
   * or water grids. Standalone grids default to owner-only passage. */
  setGateAlliances(playerCount: number, allied: (a:number,b:number)=>boolean): void {
    let changed = false;
    for (let owner=0;owner<this.gateAccess.length;owner++) {
      let mask=1<<owner;
      if(owner<playerCount)for(let gateOwner=0;gateOwner<Math.min(playerCount,8);gateOwner++) {
        if(allied(owner,gateOwner))mask|=1<<gateOwner;
      }
      if(this.gateAccess[owner]!==mask){this.gateAccess[owner]=mask;changed=true;}
    }
    if(changed){this.gateAccessVersion++;if(this.gates.length)this.costVersion++;}
  }

  canPassGate(owner: number, gateOwner: number): boolean {
    return owner>=0 && gateOwner>=0 && (owner===gateOwner ||
      (gateOwner<8 && !!((this.gateAccess[owner]??0)&(1<<gateOwner))));
  }

  /**
   * Walkable for `owner`. Friendly gates auto-open; hostile and neutral gates stay blocked.
   * `owner < 0` treats every gate as closed.
   */
  isWalkable(tx: number, ty: number, owner: number): boolean {
    if (!this.inBounds(tx, ty)) return false;
    const idx = this.index(tx, ty);
    const kind = this.walk[idx] ?? TILE_BLOCKED;
    if (kind === TILE_OPEN) return true;
    if (kind === TILE_BLOCKED) return false;
    return this.canPassGate(owner, this.gateOwner[idx] ?? -1);
  }

  /** Rebuild walk/elevation from the match tile map, keeping gate records. */
  syncFromTileMap(map: TileMap): void {
    if (map.width !== this.width || map.height !== this.height) {
      throw new Error("NavGrid dimensions must match the tile map");
    }
    let changed = false;
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const idx = this.index(x, y);
        const terrain = map.tiles[idx] ?? Terrain.Water;
        const elevation = map.elevation[idx] ?? 0;
        if ((this.elevation[idx] ?? 0) !== elevation) {
          this.elevation[idx] = elevation;
          changed = true;
        }
        let next = TILE_OPEN;
        if (terrain === Terrain.Water) next = TILE_BLOCKED;
        else if ((this.gateOwner[idx] ?? -1) >= 0) next = TILE_GATE;
        else if ((map.occupied[idx] ?? 0) !== 0 || (this.manualBlocked[idx] ?? 0) !== 0) next = TILE_BLOCKED;
        if ((this.walk[idx] ?? TILE_OPEN) !== next) {
          this.walk[idx] = next;
          changed = true;
        }
      }
    }
    if (changed) this.costVersion += 1;
  }

  nearestWalkable(tx: number, ty: number, owner: number): { x: number; y: number } {
    if (this.isWalkable(tx, ty, owner)) return { x: tx, y: ty };
    const maxR = this.width + this.height;
    for (let r = 1; r <= maxR; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (dx !== r && dx !== -r && dy !== r && dy !== -r) continue;
          const x = tx + dx;
          const y = ty + dy;
          if (this.isWalkable(x, y, owner)) return { x, y };
        }
      }
    }
    return { x: tx, y: ty };
  }
}
