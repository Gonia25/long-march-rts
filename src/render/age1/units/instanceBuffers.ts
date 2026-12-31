import * as THREE from "three";
import { MAX_UNIT_SLOTS } from "../../../sim/world/capacity";

// Most unit/visibility/LOD combinations aren't drawn in a given match.
// Reserve a small squad per mesh. Grow only the ones the player actually sees.
export const INITIAL_INSTANCES = 16;
export const MAX_INSTANCES = MAX_UNIT_SLOTS;

/** Give each pass independent WebGL attribute lifetimes. All static
 * vertex arrays are immutable after baking, so avoid cloning the CPU data. */
export function instanceGeometry(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(source.attributes)) {
    if (attr instanceof THREE.InterleavedBufferAttribute) {
      geo.setAttribute(name,attr.clone());
    } else {
      geo.setAttribute(name,new THREE.BufferAttribute(attr.array,attr.itemSize,attr.normalized));
    }
  }
  if (source.index) geo.setIndex(new THREE.BufferAttribute(source.index.array,1));
  geo.setDrawRange(source.drawRange.start,source.drawRange.count);
  return geo;
}

export function instanceData(size: number, capacity = INITIAL_INSTANCES) {
  return new THREE.InstancedBufferAttribute(new Float32Array(size * capacity), size)
    .setUsage(THREE.DynamicDrawUsage);
}

export function instanceAnim(mesh: THREE.InstancedMesh) {
  return mesh.geometry.getAttribute("instanceAnim") as THREE.InstancedBufferAttribute;
}

/** WebGL can't resize an uploaded attribute in place. Release the old
 * allocation while its attributes are still attached, then repopulate the
 * data and keep the same scene object, material and geometry. */
export function reserveInstance(mesh: THREE.InstancedMesh): boolean {
  if (mesh.count < mesh.instanceMatrix.count) return true;
  if (mesh.count >= MAX_INSTANCES) return false;
  const capacity = Math.min(MAX_INSTANCES, mesh.instanceMatrix.count * 2);
  function grow(old: THREE.InstancedBufferAttribute) {
    const next = instanceData(old.itemSize, capacity);
    next.array.set(old.array);
    return next;
  }
  mesh.geometry.dispose();
  mesh.dispose();
  mesh.instanceMatrix = grow(mesh.instanceMatrix);
  for (const [name, attr] of Object.entries(mesh.geometry.attributes)) {
    if (attr instanceof THREE.InstancedBufferAttribute) mesh.geometry.setAttribute(name, grow(attr));
  }
  return true;
}
