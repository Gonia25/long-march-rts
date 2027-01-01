/**
 * Bake rigid-bone clip poses into a vertex-animation texture.
 * Each row contains one pose, with columns indexed by vertex.
 */

import * as THREE from "three";
import { BASE_CLIP_COUNT, AGE1_FRAMES_PER_CLIP, AGE1_VAT_ROWS, Age1Clip, clipRowStart } from "./clips";
import { computeBindWorld, computeSkinMatrices, transformDir, transformPoint, type RigKind } from "./rig";

export interface BakedVat {
  hearth?: import("./hearth").HearthFrames;
  wildlife?: boolean;
  texture: THREE.DataTexture;
  normalTexture: THREE.DataTexture;
  width: number;
  height: number;
  vertexCount: number;
}

// Split each logical frame into equal-width rows, including on mobile GPUs.
export function vatLayout(count: number, frames = AGE1_VAT_ROWS) {
  const vertices = Math.max(1, count);
  const rows = Math.ceil(vertices / 4096);
  const width = Math.ceil(vertices / rows);
  return { width, height: frames * rows, stride: width * rows };
}

// A wild animal never needs mining, building or throwing animations.
// Reserve only its five active clips, including the last pose of a fall.
const animalTakes = [Age1Clip.Idle, Age1Clip.Walk, Age1Clip.Run, Age1Clip.Gather, Age1Clip.Death];
const allTakes = Array.from({length: BASE_CLIP_COUNT}, (_, i) => i as Age1Clip);
const animalStarts = allTakes.map(clip => Math.max(0, animalTakes.indexOf(clip)) * AGE1_FRAMES_PER_CLIP);

export function poseStart(vat: BakedVat, clip: Age1Clip): number {
  return vat.wildlife ? (animalStarts[clip] ?? 0) : (vat.hearth?.clips[clip]?.start ?? clipRowStart(clip));
}

export function dataTexture(data: Uint16Array | Uint8Array, width: number, height: number, type: THREE.TextureDataType, format:THREE.PixelFormat=THREE.RGBAFormat) {
  const texture = new THREE.DataTexture(data, width, height, format, type);
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

export const normalByte = (n: number) => Math.round(127.5 * (1 + THREE.MathUtils.clamp(n, -1, 1)));

export function poseStorage(vertexCount: number, wildlife: boolean) {
  const clips = wildlife ? animalTakes : allTakes;
  const { width, height, stride } = vatLayout(vertexCount, clips.length * AGE1_FRAMES_PER_CLIP);
  const posData = new Uint16Array(width * height * 4);
  const nrmData = new Uint8Array(width * height * 4);
  const vat: BakedVat = {
    wildlife, vertexCount, width, height,
    texture: dataTexture(posData, width, height, THREE.HalfFloatType),
    normalTexture: dataTexture(nrmData, width, height, THREE.UnsignedByteType),
  };
  return {clips, vat, posData, nrmData, stride};
}

/** Fit a fallen animal to the grass. Use the lowest two percent of the
 * coat as support so a single long antler cannot lift the whole body. */
export function settleAnimal(vat: BakedVat): void {
  if (!vat.wildlife || !vat.vertexCount) return;
  const positions = vat.texture.image.data as Uint16Array;
  const ys = new Float32Array(vat.vertexCount);
  const stride = Math.ceil(vat.vertexCount / vat.width) * vat.width;
  const start = poseStart(vat, Age1Clip.Death);
  for (let frame=0; frame<AGE1_FRAMES_PER_CLIP; ++frame) {
    const base = (start + frame) * stride * 4 + 1;
    for (let i=0; i<ys.length; ++i) ys[i] = THREE.DataUtils.fromHalfFloat(positions[base + i * 4]!);
    ys.sort();
    const lift = -ys[Math.floor(ys.length * .02)]! - .012;
    if (lift <= 0) continue;
    for (let i=0; i<ys.length; ++i) {
      const index = base + i * 4;
      positions[index] = THREE.DataUtils.toHalfFloat(THREE.DataUtils.fromHalfFloat(positions[index]!) + lift);
    }
  }
}

export function bakeVat(geometry: THREE.BufferGeometry, rig: RigKind): BakedVat {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const boneIndex = geometry.getAttribute("boneIndex");
  const vertexCount = position.count;
  const { clips, vat, posData, nrmData, stride } = poseStorage(vertexCount, rig === "quadruped");
  const bindWorld = computeBindWorld(rig);

  for (const clip of clips) {
    for (let frame = 0; frame < AGE1_FRAMES_PER_CLIP; frame++) {
      const skin = computeSkinMatrices(rig, clip as Age1Clip, frame, bindWorld);
      const row = poseStart(vat, clip) + frame;
      for (let v = 0; v < vertexCount; v++) {
        const bone = Math.max(0, Math.min(9, Math.round(boneIndex.getX(v))));
        const px = position.getX(v);
        const py = position.getY(v);
        const pz = position.getZ(v);
        const [x, y, z] = transformPoint(skin, bone * 16, px, py, pz);
        const [nx, ny, nz] = transformDir(skin, bone * 16, normal.getX(v), normal.getY(v), normal.getZ(v));
        const i = (row * stride + v) * 4;
        posData[i] = THREE.DataUtils.toHalfFloat(x);
        posData[i + 1] = THREE.DataUtils.toHalfFloat(y);
        posData[i + 2] = THREE.DataUtils.toHalfFloat(z);
        posData[i + 3] = 0x3c00;
        nrmData[i] = normalByte(nx);
        nrmData[i + 1] = normalByte(ny);
        nrmData[i + 2] = normalByte(nz);
        nrmData[i + 3] = 255;
      }
    }
  }
  settleAnimal(vat);
  return vat;
}

export function sampleVatPosition(vat: BakedVat, clip: Age1Clip, frame: number, vertex: number): [number, number, number] {
  const data = vat.texture.image.data as Float32Array | Uint16Array;
  const start = poseStart(vat, clip);
  const stride = Math.ceil(vat.vertexCount / vat.width) * vat.width;
  const i = ((start + frame) * stride + vertex) * 4;
  const read = (offset: number) => {
    const value = data[i + offset] ?? 0;
    return vat.texture.type === THREE.HalfFloatType ? THREE.DataUtils.fromHalfFloat(value) : value;
  };
  return [read(0), read(1), read(2)];
}
