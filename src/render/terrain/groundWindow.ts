import * as THREE from "three";

type Corner = { x: number; y: number };

/**
 * Keep the original elevation grid and UVs fixed during a pan. Only
 * submit the cells the camera can see. PlaneGeometry is row-major, with
 * six indices per cell, so each visible row is one contiguous copy.
 */
export class GroundWindow {
  private readonly all: THREE.TypedArray;
  private readonly indices: THREE.BufferAttribute;
  private last: readonly Corner[] | undefined;
  private left = 0;
  private top = 0;
  private right: number;
  private bottom: number;

  constructor(private readonly plane: THREE.PlaneGeometry) {
    this.indices = plane.index!.setUsage(THREE.DynamicDrawUsage);
    this.all = this.indices.array.slice();
    this.right = plane.parameters.widthSegments;
    this.bottom = plane.parameters.heightSegments;
  }

  update(corners?: readonly Corner[]): void {
    if (this.last === corners) return;
    this.last = corners;
    const {width, height, widthSegments: cols, heightSegments: rows} = this.plane.parameters;
    let left = 0, right = cols, top = 0, bottom = rows;
    if (corners?.length === 4) {
      left = cols;
      right = 0;
      top = rows;
      bottom = 0;
      // Even at the map's lowest elevation (-.098), the displacement
      // along a 45-degree camera ray is under a tenth of a world tile.
      for (const p of corners) {
        left = Math.min(left, Math.max(0, Math.floor((p.x-.25)*cols/width)));
        right = Math.max(right, Math.min(cols, Math.ceil((p.x+.25)*cols/width)));
        top = Math.min(top, Math.max(0, Math.floor((p.y-.25)*rows/height)));
        bottom = Math.max(bottom, Math.min(rows, Math.ceil((p.y+.25)*rows/height)));
      }
    }
    if (left === this.left && right === this.right && top === this.top && bottom === this.bottom) return;
    this.left = left;
    this.right = right;
    this.top = top;
    this.bottom = bottom;
    let offset = 0;
    const stride = 6*(right-left);
    for (let y=top; y<bottom; y++) {
      const start = 6*(y*cols + left);
      this.indices.array.set(this.all.subarray(start,start+stride), offset);
      offset += stride;
    }
    this.plane.setDrawRange(0,offset);
    this.indices.clearUpdateRanges();
    this.indices.addUpdateRange(0,offset);
    this.indices.needsUpdate = true;
  }
}
