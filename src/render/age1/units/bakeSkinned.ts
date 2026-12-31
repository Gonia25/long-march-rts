/**
 * Bake a posed glTF scene (skinned + rigid meshes) into the Age 1 VAT layout.
 * Visual-only; sampling uses AnimationMixer and never touches the sim.
 */

import * as THREE from "three";
import { AGE1_FRAMES_PER_CLIP, Age1Clip } from "./clips";
import { poseSampler, type Sample } from "./skin";
import { normalByte, poseStart, poseStorage, settleAnimal, type BakedVat } from "./bake";

export interface ClipSourceMap {
  readonly [clip: number]: readonly string[];
}

function findClip(animations: THREE.AnimationClip[], names: readonly string[]): THREE.AnimationClip | undefined {
  for (const want of names) {
    const hit = animations.find((clip) => clip.name === want || clip.name.endsWith(want) || clip.name.includes(want));
    if (hit !== undefined) return hit;
  }
  return animations[0];
}

/**
 * A deer can use the same point in six or more triangles. Store each active
 * source vertex once instead of paying for every corner of every triangle in
 * all poses. Do not merge different bones or cross material seams.
 */
function skinLayout(root: THREE.Object3D) {
  const samples: Sample[] = [];
  const indices: number[] = [];
  root.traverse(part => {
    if (!(part instanceof THREE.Mesh)) return;
    const geo = part.geometry;
    const count = geo.getAttribute("position").count;
    const remap = new Int32Array(count).fill(-1);
    const total = geo.index?.count ?? count;
    for (let i = 0; i < total; i++) {
      const index = geo.index ? geo.index.getX(i) : i;
      if (remap[index] === -1) {
        remap[index] = samples.length;
        samples.push({part, index});
      }
      indices.push(remap[index]!);
    }
  });
  return {samples,indices};
}

export function mergedVertexCount(root: THREE.Object3D): number {
  return skinLayout(root).samples.length;
}

export function buildVatGeometry(root: THREE.Object3D): THREE.BufferGeometry {
  root.updateMatrixWorld(true);
  const {samples, indices} = skinLayout(root);
  const sampler = poseSampler(samples);
  const total = samples.length;
  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  const masks = new Float32Array(total);
  const ids = new Float32Array(total);
  const point = new THREE.Vector3(), normal = new THREE.Vector3();
  sampler.update();
  for (let i = 0; i < total; i++) {
    const {part,index} = samples[i]!;
    sampler.read(i,point,normal);
    point.toArray(positions,i*3);
    normal.toArray(normals,i*3);
    const color = part.geometry.getAttribute("color");
    colors[i*3] = color?.getX(index) ?? .55;
    colors[i*3+1] = color?.getY(index) ?? .4;
    colors[i*3+2] = color?.getZ(index) ?? .28;
    masks[i] = part.geometry.getAttribute("teamMask")?.getX(index) ?? 0;
    ids[i] = i;
  }
  const merged = new THREE.BufferGeometry();
  merged.setIndex(indices);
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
  const {samples} = skinLayout(root);
  const sampler = poseSampler(samples);
  const vertexCount = samples.length;
  const point = new THREE.Vector3(), normal = new THREE.Vector3();
  const { clips, vat, stride, posData, nrmData } = poseStorage(vertexCount, clipMap === ANIMAL_CLIP_MAP);
  for (const clip of clips) {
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
      const row = poseStart(vat, clip) + frame;
      sampler.update();
      for (let v = 0; v < vertexCount; v++) {
        sampler.read(v,point,normal);
        const p = (row * stride + v) * 4;
        posData[p] = THREE.DataUtils.toHalfFloat(point.x);
        posData[p + 1] = THREE.DataUtils.toHalfFloat(point.y);
        posData[p + 2] = THREE.DataUtils.toHalfFloat(point.z);
        posData[p + 3] = 0x3c00;
        nrmData[p] = normalByte(normal.x);
        nrmData[p + 1] = normalByte(normal.y);
        nrmData[p + 2] = normalByte(normal.z);
        nrmData[p + 3] = 255;
      }
    }
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(root);

  settleAnimal(vat);
  return vat;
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
