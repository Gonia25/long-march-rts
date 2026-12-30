/**
 * Air altitude layer and instanced ground shadows.
 * Flight height is a render-only offset derived from each air unit's
 * data vision/speed so jets sit above bombers and balloons without
 * inventing gameplay altitude stats.
 */

import * as THREE from "three";
import type { Era34Domain } from "./types";

export interface AirPose {
  x: number;
  z: number;
  altitude: number;
  shadowScale: number;
}

export function airAltitudeForUnit(domain: Era34Domain, visionTiles: number, speedTilesS: number): number {
  if (domain !== "air") return 0;
  const vision = Math.max(visionTiles, 1);
  const speed = Math.max(speedTilesS, 1);
  return 1.15 + vision * 0.08 + speed * 0.06;
}

export function airShadowScale(altitude: number): number {
  return Math.max(0.45, 1.15 - altitude * 0.08);
}

export function createAirShadowMesh(maxInstances: number): THREE.InstancedMesh {
  const geometry = new THREE.CircleGeometry(0.55, 10);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    color: 0x101410,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, maxInstances);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

export function writeAirShadowMatrices(
  mesh: THREE.InstancedMesh,
  poses: readonly AirPose[],
  dummy: THREE.Object3D,
): void {
  const count = Math.min(poses.length, mesh.instanceMatrix.count);
  for (let i = 0; i < count; i++) {
    const pose = poses[i];
    if (pose === undefined) continue;
    dummy.position.set(pose.x, 0.03, pose.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(pose.shadowScale, 1, pose.shadowScale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.visible = count > 0;
}
