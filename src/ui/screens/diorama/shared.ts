/**
 * Shared Three.js helpers for the menu diorama.
 * Presentation-only geometry — no gameplay values.
 */

import * as THREE from "three";
import type { ThemeEraId } from "../../theme/types";

export const DRAW_CALL_BUDGET = 120;
export const MAX_DPR = 1.5;

export interface EraLook {
  skyTop: number;
  skyHorizon: number;
  fog: number;
  fogDensity: number;
  sun: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  ground: number;
  water: number;
  night: boolean;
}

export const ERA_LOOK: Record<ThemeEraId, EraLook> = {
  ancient: {
    skyTop: 0x4a78b8,
    skyHorizon: 0xffb060,
    fog: 0xd09858,
    fogDensity: 0.006,
    sun: 0xffc878,
    sunIntensity: 1.62,
    hemiSky: 0xffd8a8,
    hemiGround: 0x4a3420,
    ground: 0x6a7a38,
    water: 0x2a7080,
    night: false,
  },
  medieval: {
    skyTop: 0x3d628c,
    skyHorizon: 0xf0b46a,
    fog: 0xc89860,
    fogDensity: 0.0054,
    sun: 0xffd090,
    sunIntensity: 1.74,
    hemiSky: 0xffe0b4,
    hemiGround: 0x3a3020,
    ground: 0x5c6c36,
    water: 0x2a6c7c,
    night: false,
  },
  gunpowder: {
    skyTop: 0x5a84b0,
    skyHorizon: 0xe8b070,
    fog: 0xb89870,
    fogDensity: 0.006,
    sun: 0xffd8a0,
    sunIntensity: 1.4,
    hemiSky: 0xd0c0a0,
    hemiGround: 0x2a2818,
    ground: 0x546038,
    water: 0x2a5c6c,
    night: false,
  },
  industrial: {
    skyTop: 0x6a5a4c,
    skyHorizon: 0xd89858,
    fog: 0x8a7864,
    fogDensity: 0.009,
    sun: 0xffc070,
    sunIntensity: 1.22,
    hemiSky: 0xc0b0a0,
    hemiGround: 0x2a2418,
    ground: 0x445038,
    water: 0x2e4c54,
    night: false,
  },
  modern: {
    skyTop: 0x0c1824,
    skyHorizon: 0x3a6878,
    fog: 0x1c3848,
    fogDensity: 0.007,
    sun: 0xc8ecf8,
    sunIntensity: 1.38,
    hemiSky: 0x6aa0b0,
    hemiGround: 0x10181c,
    ground: 0x2e4034,
    water: 0x184858,
    night: true,
  },
  future: {
    skyTop: 0x080614,
    skyHorizon: 0x2a2060,
    fog: 0x181430,
    fogDensity: 0.011,
    sun: 0xc4a0ff,
    sunIntensity: 1.22,
    hemiSky: 0x8a7cff,
    hemiGround: 0x141028,
    ground: 0x242044,
    water: 0x243868,
    night: true,
  },
};

export function lambert(color: number, extras: THREE.MeshLambertMaterialParameters = {}): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color, ...extras });
}

export function standard(
  color: number,
  extras: THREE.MeshStandardMaterialParameters = {},
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.08, ...extras });
}

export function addMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 1,
  sz = 1,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = Math.max(sx, sy, sz) >= 0.7;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function instanced(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  transforms: Array<{ x: number; y: number; z: number; sx?: number; sy?: number; sz?: number; rx?: number; ry?: number }>,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, transforms.length);
  const dummy = new THREE.Object3D();
  transforms.forEach((t, i) => {
    dummy.position.set(t.x, t.y, t.z);
    dummy.scale.set(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1);
    dummy.rotation.set(t.rx ?? 0, t.ry ?? 0, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function hash01(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

export function setGroupOpacity(root: THREE.Object3D, opacity: number): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.material === undefined) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      mat.transparent = opacity < 0.999;
      mat.opacity = opacity;
      mat.depthWrite = opacity > 0.85;
    }
  });
}

export function disposeObject(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry !== undefined && mesh.geometry.userData.shared !== true) mesh.geometry.dispose();
    if (mesh.material !== undefined) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) mat.dispose();
    }
  });
}
