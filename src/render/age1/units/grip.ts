import * as THREE from "three";
import { Age1Clip } from "./clips";

/**
 * Compact, model-local sockets. Three coordinates for the center of the two
 * palms, three for the axis through them and three for the edge of the axe.
 * Sample them alongside the skinned mesh so loaded baskets, log bundles and
 * the impact particles follow the hand motion without a live skeleton.
 */
const STRIDE = 9;
export const WATER_FILLED = .62;

/** Tip the open vessel into the water and level it before lifting. */
export function scoopAngle(phase: number): number {
  return .72 * (THREE.MathUtils.smoothstep(phase,.26,.535) - THREE.MathUtils.smoothstep(phase,.55,.69));
}

export class GripTrack {
  readonly data: Float32Array;
  private readonly center = new THREE.Vector3();
  private readonly axis = new THREE.Vector3();
  private readonly orientation = new THREE.Quaternion();
  private readonly tip = new THREE.Quaternion();
  private readonly xAxis = new THREE.Vector3(1, 0, 0);
  private readonly mount = new THREE.Matrix4();

  constructor(rows: number) {
    this.data = new Float32Array(rows * STRIDE);
  }

  bake(row: number, left: THREE.Object3D, right: THREE.Object3D, axe: THREE.Object3D, scale: number, ground: number): void {
    const l = this.center.set(0, .057, 0).applyMatrix4(left.matrixWorld);
    const r = this.axis.set(0, .057, 0).applyMatrix4(right.matrixWorld);
    const offset = row * STRIDE;
    const dx = l.x - r.x, dy = l.y - r.y, dz = l.z - r.z;
    l.add(r).multiplyScalar(.5 * scale);
    l.y -= ground;
    l.toArray(this.data, offset);
    r.set(dx, dy, dz).normalize().toArray(this.data, offset + 3);
    r.set(.192, .393, 0).applyMatrix4(axe.matrixWorld).multiplyScalar(scale);
    r.y -= ground;
    r.toArray(this.data, offset + 6);
  }

  private value(row: number, channel: number): number {
    const first = Math.floor(row);
    const k = first * STRIDE + channel;
    const a = this.data[k]!;
    return a + ((this.data[k + STRIDE] ?? a) - a) * (row - first);
  }

  /** No allocations per actor. The returned transform is scratch storage. */
  carry(row: number, from: number, weight: number, scoop = 0): THREE.Matrix4 {
    for (let i = 0; i < 6; i++) {
      let value = this.value(row, i);
      if (from >= 0 && weight > 0) value += (this.value(from, i) - value) * weight;
      (i < 3 ? this.center : this.axis).setComponent(i % 3, value);
    }
    this.orientation.setFromUnitVectors(this.xAxis, this.axis.normalize());
    if (scoop) this.orientation.multiply(this.tip.setFromAxisAngle(this.xAxis, scoop));
    return this.mount.makeRotationFromQuaternion(this.orientation).setPosition(this.center);
  }

  contact(clip: Age1Clip, row: number): THREE.Vector3 {
    if (clip === Age1Clip.Water) {
      const vessel = this.carry(row, -1, 0, scoopAngle(9/16));
      return this.center.set(0,.061,.215).applyMatrix4(vessel);
    }
    const offset = 6;
    return this.center.set(this.value(row,offset), this.value(row,offset+1), this.value(row,offset+2));
  }
}
