/**
 * Instanced naval wake ribbons. One draw call covers every Era III–IV hull.
 * Wake length scales with the ship's `/data/units.json` speed.
 */

import * as THREE from "three";

const WAKE_VERT = /* glsl */ `
#include <common>
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 world = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    world = instanceMatrix * world;
  #endif
  gl_Position = projectionMatrix * modelViewMatrix * world;
}
`;

const WAKE_FRAG = /* glsl */ `
varying vec2 vUv;
uniform float uTime;
void main() {
  float along = vUv.y;
  float across = abs(vUv.x - 0.5) * 2.0;
  float foam = smoothstep(1.0, 0.15, across) * smoothstep(0.0, 0.2, along) * (1.0 - along);
  float ripple = 0.55 + 0.45 * sin((along * 18.0) - uTime * 3.0);
  float alpha = foam * ripple * 0.72;
  if (alpha < 0.04) discard;
  gl_FragColor = vec4(0.78, 0.88, 0.94, alpha);
}
`;

export function createNavalWakeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: WAKE_VERT,
    fragmentShader: WAKE_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createNavalWakeMesh(maxInstances: number): THREE.InstancedMesh {
  const geometry = new THREE.PlaneGeometry(0.7, 1.8, 1, 1);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0.04, -0.9);
  const mesh = new THREE.InstancedMesh(geometry, createNavalWakeMaterial(), maxInstances);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

export interface WakePose {
  x: number;
  z: number;
  facingRad: number;
  speedTilesS: number;
}

export function wakeLengthForSpeed(speedTilesS: number): number {
  return Math.max(0.6, speedTilesS * 0.28);
}

export function writeWakeMatrices(
  mesh: THREE.InstancedMesh,
  poses: readonly WakePose[],
  dummy: THREE.Object3D,
): void {
  const count = Math.min(poses.length, mesh.instanceMatrix.count);
  for (let i = 0; i < count; i++) {
    const pose = poses[i];
    if (pose === undefined) continue;
    dummy.position.set(pose.x, 0, pose.z);
    dummy.rotation.set(0, pose.facingRad, 0);
    const length = wakeLengthForSpeed(pose.speedTilesS);
    dummy.scale.set(1, 1, length);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.count = count;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.visible = count > 0;
}

export function tickWakeMaterial(mesh: THREE.InstancedMesh, timeS: number): void {
  const material = mesh.material;
  if (material instanceof THREE.ShaderMaterial) {
    const uniform = material.uniforms.uTime;
    if (uniform !== undefined) uniform.value = timeS;
  }
}
