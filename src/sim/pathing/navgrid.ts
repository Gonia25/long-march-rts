/**
 * 1×1 tile navigation grid with elevation, blockers, and 3-tile friendly gates.
 */

import { parseFootprint } from "./parse";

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
  readonly gates: GateRecord[] = [];
  costVersion = 1;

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
    for (let y = ty; y < ty + h; y++) {
      for (let x = tx; x < tx + w; x++) {
        if (!this.inBounds(x, y)) continue;
        this.walk[this.index(x, y)] = TILE_BLOCKED;
      }
    }
    this.costVersion += 1;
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
    gate.open = open;
    this.costVersion += 1;
  }

  /**
   * Walkable for `owner`. Friendly gates auto-open; closed enemy gates stay blocked.
   * `owner < 0` treats every gate as closed.
   */
  isWalkable(tx: number, ty: number, owner: number): boolean {
    if (!this.inBounds(tx, ty)) return false;
    const idx = this.index(tx, ty);
    const kind = this.walk[idx] ?? TILE_BLOCKED;
    if (kind === TILE_OPEN) return true;
    if (kind === TILE_BLOCKED) return false;
    const gateOwner = this.gateOwner[idx] ?? -1;
    if (owner >= 0 && gateOwner === owner) return true;
    const gate = this.gates.find((g) => g.tiles.includes(idx));
    return gate?.open === true && owner >= 0 && gate.owner === owner;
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
