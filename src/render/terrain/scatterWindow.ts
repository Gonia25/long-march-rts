import * as THREE from "three";

type Item = { readonly x: number; readonly z: number; readonly scale: number };
type Cell<T> = { x: number; z: number; scale: number; items: T[] };
const SIDE = 12;

/**
 * An InstancedMesh's one bounding sphere otherwise covers the entire map.
 * Retain the immutable placement list while uploading only visible instances.
 * A second bound includes off-camera trees that cast shadows onto visible turf.
 */
export class ScatterWindow<T extends Item> {
  private all: readonly T[] = [];
  private cells: Cell<T>[] = [];
  private readonly visible: T[] = [];
  private readonly last = new THREE.Matrix4();
  private readonly next = new THREE.Matrix4();
  private readonly frustum = new THREE.Frustum();
  private readonly bound = new THREE.Sphere();
  private dirty = true;
  private unculled = false;
  private shadows = false;

  set(items: readonly T[]): void {
    // The woodland lists stay immutable until a tree is felled.
    if (this.all === items) return;
    this.all = items;
    this.dirty = true;
    this.cells.length = 0;
    if (items.length < 512) return;
    // Large maps can carry thousands of trees. Reject entire stands
    // before visiting individual crowns when the camera moves.
    const grid = new Map<number, Cell<T>>();
    for (const item of items) {
      const col = Math.floor(item.x / SIDE), row = Math.floor(item.z / SIDE);
      const key = col + row * 65536;
      let cell = grid.get(key);
      if (!cell) {
        cell = {x:(col+.5)*SIDE, z:(row+.5)*SIDE, scale:0, items:[]};
        grid.set(key,cell);
        this.cells.push(cell);
      }
      cell.items.push(item);
      cell.scale = Math.max(cell.scale,item.scale);
    }
  }

  update(camera: THREE.Camera | undefined, radius: number, height: number, shadows: boolean): readonly T[] | undefined {
    if (!camera) {
      if (!this.dirty && this.unculled) return;
      this.unculled = true;
      this.dirty = false;
      return this.all;
    }
    this.next.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const rebuild = this.dirty || this.unculled || shadows !== this.shadows;
    if (!rebuild && this.last.equals(this.next)) return undefined;
    this.unculled = false;
    this.shadows = shadows;
    this.last.copy(this.next);
    this.frustum.setFromProjectionMatrix(this.next);
    let count = 0;
    let changed = rebuild;
    this.dirty = false;
    // At ground level the furthest extent is a projected shadow plus
    // its bounding radius. Never clip a lit edge at a cell boundary.
    const reach = radius + height * (shadows ? 1.28 : .5);
    for (let k=0; k<Math.max(1,this.cells.length); k++) {
      const cell = this.cells[k];
      if (cell) {
        this.bound.center.set(cell.x,0,cell.z);
        this.bound.radius = SIDE*Math.SQRT1_2 + .25 + reach*cell.scale;
        if (!this.frustum.intersectsSphere(this.bound)) continue;
      }
      for (const item of cell?.items ?? this.all) {
        const h = height * item.scale;
        this.bound.radius = radius * item.scale + .25;
        this.bound.center.set(item.x, h * .5, item.z);
        if (!this.frustum.intersectsSphere(this.bound)) {
          if (!shadows) continue;
          // LightingRig projects away from (-.74,.66,.38).
          this.bound.center.set(item.x + .561 * h, 0, item.z - .288 * h);
          this.bound.radius += .64 * h;
          if (!this.frustum.intersectsSphere(this.bound)) continue;
        }
        changed ||= this.visible[count] !== item;
        this.visible[count++] = item;
      }
    }
    changed ||= count !== this.visible.length;
    this.visible.length = count;
    return changed ? this.visible : undefined;
  }
}
