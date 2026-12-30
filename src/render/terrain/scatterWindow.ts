import * as THREE from "three";

type Item = { readonly x: number; readonly z: number; readonly scale: number };

/**
 * An InstancedMesh's one bounding sphere otherwise covers the entire map.
 * Retain the immutable placement list while uploading only visible instances.
 * A second bound includes off-camera trees that cast shadows onto visible turf.
 */
export class ScatterWindow<T extends Item> {
  private all: readonly T[] = [];
  private readonly visible: T[] = [];
  private readonly last = new THREE.Matrix4();
  private readonly next = new THREE.Matrix4();
  private readonly frustum = new THREE.Frustum();
  private readonly bound = new THREE.Sphere();
  private dirty = true;

  set(items: readonly T[]): void {
    this.all = items;
    this.dirty = true;
  }

  update(camera: THREE.Camera, radius: number, height: number, shadows: boolean): readonly T[] | undefined {
    this.next.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (!this.dirty && this.last.equals(this.next)) return undefined;
    this.last.copy(this.next);
    this.frustum.setFromProjectionMatrix(this.next);
    let count = 0;
    let changed = this.dirty;
    this.dirty = false;
    for (const item of this.all) {
      const h = height * item.scale;
      this.bound.radius = radius * item.scale + .25;
      this.bound.center.set(item.x, h * .5, item.z);
      if (!this.frustum.intersectsSphere(this.bound)) {
        if (!shadows) continue;
        // LightingRig projects the shadow away from (-.74, .66, .38).
        // Enclose the entire ground segment, including off-screen casters.
        this.bound.center.set(item.x + .561 * h, 0, item.z - .288 * h);
        this.bound.radius += .64 * h;
        if (!this.frustum.intersectsSphere(this.bound)) continue;
      }
      changed ||= this.visible[count] !== item;
      this.visible[count++] = item;
    }
    changed ||= count !== this.visible.length;
    this.visible.length = count;
    return changed ? this.visible : undefined;
  }
}
