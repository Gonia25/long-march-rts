/**
 * Bake a posed glTF scene (skinned + rigid meshes) into the Age 1 VAT layout.
 * Visual-only; sampling uses AnimationMixer and never touches the sim.
 */

import * as THREE from "three";
import { AGE1_CLIP_COUNT, AGE1_FRAMES_PER_CLIP, Age1Clip } from "./clips";
import { vatLayout, type BakedVat } from "./bake";

export interface ClipSourceMap {
  readonly [clip: number]: readonly string[];
}

const _pos = new THREE.Vector3();
const _nrm = new THREE.Vector3();
const _tmp = new THREE.Vector3();
const _origin = new THREE.Vector3();
const _normalMatrix = new THREE.Matrix3();

function findClip(animations: THREE.AnimationClip[], names: readonly string[]): THREE.AnimationClip | undefined {
  for (const want of names) {
    const hit = animations.find((clip) => clip.name === want || clip.name.endsWith(want) || clip.name.includes(want));
    if (hit !== undefined) return hit;
  }
  return animations[0];
}

function collectMeshes(root: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh === true) meshes.push(obj as THREE.Mesh);
  });
  return meshes;
}

function vertexCountOf(mesh: THREE.Mesh): number {
  const geo = mesh.geometry;
  if (geo.index !== null) return geo.index.count;
  return geo.getAttribute("position").count;
}

function readIndex(mesh: THREE.Mesh, i: number): number {
  const index = mesh.geometry.index;
  return index === null ? i : index.getX(i);
}

function skinPoint(mesh: THREE.Mesh, vertex: number, target: THREE.Vector3): void {
  const pos = mesh.geometry.getAttribute("position");
  target.fromBufferAttribute(pos, vertex);
  const skinned = mesh as THREE.SkinnedMesh;
  if (skinned.isSkinnedMesh === true) {
    skinned.applyBoneTransform(vertex, target);
  }
  target.applyMatrix4(mesh.matrixWorld);
}

function skinNormal(mesh: THREE.Mesh, vertex: number, target: THREE.Vector3): void {
  const nrm = mesh.geometry.getAttribute("normal");
  if (nrm === undefined) {
    target.set(0, 1, 0);
    return;
  }
  target.fromBufferAttribute(nrm, vertex);
  const skinned = mesh as THREE.SkinnedMesh;
  if (skinned.isSkinnedMesh === true) {
    _tmp.copy(target);
    // applyBoneTransform treats the vector as a point; subtract origin transform.
    const origin = _origin.set(0, 0, 0);
    skinned.applyBoneTransform(vertex, target);
    skinned.applyBoneTransform(vertex, origin);
    target.sub(origin);
    if (target.lengthSq() < 1e-8) target.copy(_tmp);
  }
  target.applyNormalMatrix(_normalMatrix.getNormalMatrix(mesh.matrixWorld));
}

export function mergedVertexCount(root: THREE.Object3D): number {
  let n = 0;
  for (const mesh of collectMeshes(root)) n += vertexCountOf(mesh);
  return n;
}

export function buildVatGeometry(root: THREE.Object3D): THREE.BufferGeometry {
  root.updateMatrixWorld(true);
  const meshes = collectMeshes(root);
  let total = 0;
  for (const mesh of meshes) total += vertexCountOf(mesh);
  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  const masks = new Float32Array(total);
  const ids = new Float32Array(total);
  let offset = 0;
  for (const mesh of meshes) {
    const geo = mesh.geometry;
    const colorAttr = geo.getAttribute("color");
    const maskAttr = geo.getAttribute("teamMask");
    const count = vertexCountOf(mesh);
    for (let i = 0; i < count; i++) {
      const src = readIndex(mesh, i);
      skinPoint(mesh, src, _pos);
      skinNormal(mesh, src, _nrm);
      const v = offset + i;
      positions[v * 3] = _pos.x;
      positions[v * 3 + 1] = _pos.y;
      positions[v * 3 + 2] = _pos.z;
      normals[v * 3] = _nrm.x;
      normals[v * 3 + 1] = _nrm.y;
      normals[v * 3 + 2] = _nrm.z;
      if (colorAttr !== undefined) {
        colors[v * 3] = colorAttr.getX(src);
        colors[v * 3 + 1] = colorAttr.getY(src);
        colors[v * 3 + 2] = colorAttr.getZ(src);
      } else {
        colors[v * 3] = 0.55;
        colors[v * 3 + 1] = 0.4;
        colors[v * 3 + 2] = 0.28;
      }
      masks[v] = maskAttr !== undefined ? maskAttr.getX(src) : 0;
      ids[v] = v;
    }
    offset += count;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  merged.setAttribute("teamMask", new THREE.BufferAttribute(masks, 1));
  merged.setAttribute("vertexIndex", new THREE.BufferAttribute(ids, 1));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

export function bakeSkinnedVat(
  root: THREE.Object3D,
  animations: THREE.AnimationClip[],
  clipMap: ClipSourceMap,
): BakedVat {
  const mixer = new THREE.AnimationMixer(root);
  const meshes = collectMeshes(root);
  let vertexCount = 0;
  for (const mesh of meshes) vertexCount += vertexCountOf(mesh);
  const { width, height, stride } = vatLayout(vertexCount);
  const posData = new Uint16Array(width * height * 4);
  const nrmData = new Uint16Array(width * height * 4);

  for (let clip = 0; clip < AGE1_CLIP_COUNT; clip++) {
    const source = findClip(animations, clipMap[clip] ?? ["Idle"]);
    mixer.stopAllAction();
    let duration = 1;
    if (source !== undefined) {
      const action = mixer.clipAction(source);
      action.reset();
      action.play();
      duration = Math.max(0.001, source.duration);
    }
    for (let frame = 0; frame < AGE1_FRAMES_PER_CLIP; frame++) {
      const t = (frame / Math.max(1, AGE1_FRAMES_PER_CLIP - 1)) * duration * 0.999;
      mixer.setTime(t);
      root.updateMatrixWorld(true);
      const row = clip * AGE1_FRAMES_PER_CLIP + frame;
      let offset = 0;
      for (const mesh of meshes) {
        const count = vertexCountOf(mesh);
        for (let i = 0; i < count; i++) {
          const src = readIndex(mesh, i);
          skinPoint(mesh, src, _pos);
          skinNormal(mesh, src, _nrm);
          const v = offset + i;
          const p = (row * stride + v) * 4;
          posData[p] = THREE.DataUtils.toHalfFloat(_pos.x);
          posData[p + 1] = THREE.DataUtils.toHalfFloat(_pos.y);
          posData[p + 2] = THREE.DataUtils.toHalfFloat(_pos.z);
          posData[p + 3] = THREE.DataUtils.toHalfFloat(1);
          nrmData[p] = THREE.DataUtils.toHalfFloat(_nrm.x);
          nrmData[p + 1] = THREE.DataUtils.toHalfFloat(_nrm.y);
          nrmData[p + 2] = THREE.DataUtils.toHalfFloat(_nrm.z);
          nrmData[p + 3] = THREE.DataUtils.toHalfFloat(1);
        }
        offset += count;
      }
    }
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(root);

  const texture = new THREE.DataTexture(posData, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  texture.flipY = false;
  const normalTexture = new THREE.DataTexture(nrmData, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  normalTexture.magFilter = THREE.NearestFilter;
  normalTexture.minFilter = THREE.NearestFilter;
  normalTexture.needsUpdate = true;
  normalTexture.flipY = false;
  return { texture, normalTexture, width, height, vertexCount };
}

export const HUMAN_CLIP_MAP: ClipSourceMap = {
  [Age1Clip.Idle]: ["Idle", "Man_Idle", "Female_Idle", "Man_Standing", "Female_Standing"],
  [Age1Clip.Walk]: ["Walk", "Man_Walk", "Female_Walk"],
  [Age1Clip.Run]: ["Run", "Man_Run", "Female_Run"],
  [Age1Clip.Chop]: ["Working", "Punch", "Man_Punch", "Female_Punch", "Man_SwordSlash"],
  [Age1Clip.Gather]: ["Working", "PickUp", "Female_Punch", "Man_Punch"],
  [Age1Clip.Carry]: ["Walk_Carry", "Walk", "Man_Walk", "Female_Walk"],
  [Age1Clip.Mine]: ["Working", "Punch", "Man_Punch", "Female_Punch"],
  [Age1Clip.Build]: ["Working", "Punch", "Man_Punch", "Female_Punch"],
  [Age1Clip.AttackMelee]: ["Punch", "Man_SwordSlash", "Female_SwordSlash", "Man_Punch"],
  [Age1Clip.AttackThrow]: ["Shoot_OneHanded", "Punch", "Man_Punch"],
  [Age1Clip.Hit]: ["RecieveHit", "Man_Idle", "Idle"],
  [Age1Clip.Death]: ["Death", "Defeat", "Man_Death", "Female_Death"],
};

export const ANIMAL_CLIP_MAP: ClipSourceMap = {
  [Age1Clip.Idle]: ["Idle", "Idle_2", "AnimalArmature|Idle"],
  [Age1Clip.Walk]: ["Walk", "WalkSlow", "AnimalArmature|Walk"],
  [Age1Clip.Run]: ["Gallop", "Run", "AnimalArmature|Gallop"],
  [Age1Clip.Chop]: ["Eating", "Idle_Headlow", "Bite_InPlace"],
  [Age1Clip.Gather]: ["Eating", "Idle_Headlow", "Bite_InPlace", "AnimalArmature|Eating"],
  [Age1Clip.Carry]: ["Walk", "AnimalArmature|Walk"],
  [Age1Clip.Mine]: ["Eating", "Idle"],
  [Age1Clip.Build]: ["Idle"],
  [Age1Clip.AttackMelee]: ["Attack_Headbutt", "Attack", "Bite_Front"],
  [Age1Clip.AttackThrow]: ["Attack_Kick", "Attack"],
  [Age1Clip.Hit]: ["Idle_HitReact_Left", "HitRecieve", "Idle"],
  [Age1Clip.Death]: ["Death", "AnimalArmature|Death"],
};
