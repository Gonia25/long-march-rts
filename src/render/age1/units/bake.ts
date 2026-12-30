/**
 * Bake rigid-bone clip poses into a vertex-animation texture.
 * Rows are clip * frames + frame; columns are vertex indices.
 */

import * as THREE from "three";
import { AGE1_CLIP_COUNT, AGE1_FRAMES_PER_CLIP, AGE1_VAT_ROWS, Age1Clip } from "./clips";
import { computeBindWorld, computeSkinMatrices, transformDir, transformPoint, type RigKind } from "./rig";

export interface BakedVat {
  hearth?: import("./hearth").HearthFrames;
  texture: THREE.DataTexture;
  normalTexture: THREE.DataTexture;
  width: number;
  height: number;
  vertexCount: number;
}

// Split each logical frame into equal-width rows, including on mobile GPUs.
export function vatLayout(count: number) {
  const vertices = Math.max(1, count);
  const rows = Math.ceil(vertices / 4096);
  const width = Math.ceil(vertices / rows);
  return { width, height: AGE1_VAT_ROWS * rows, stride: width * rows };
}

export function bakeVat(geometry: THREE.BufferGeometry, rig: RigKind): BakedVat {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const boneIndex = geometry.getAttribute("boneIndex");
  const vertexCount = position.count;
  const { width, height, stride } = vatLayout(vertexCount);
  const posData = new Float32Array(width * height * 4);
  const nrmData = new Float32Array(width * height * 4);
  const bindWorld = computeBindWorld(rig);

  for (let clip = 0; clip < AGE1_CLIP_COUNT; clip++) {
    for (let frame = 0; frame < AGE1_FRAMES_PER_CLIP; frame++) {
      const skin = computeSkinMatrices(rig, clip as Age1Clip, frame, bindWorld);
      const row = clip * AGE1_FRAMES_PER_CLIP + frame;
      for (let v = 0; v < vertexCount; v++) {
        const bone = Math.max(0, Math.min(9, Math.round(boneIndex.getX(v))));
        const px = position.getX(v);
        const py = position.getY(v);
        const pz = position.getZ(v);
        const [x, y, z] = transformPoint(skin, bone * 16, px, py, pz);
        const [nx, ny, nz] = transformDir(skin, bone * 16, normal.getX(v), normal.getY(v), normal.getZ(v));
        const i = (row * stride + v) * 4;
        posData[i] = x;
        posData[i + 1] = y;
        posData[i + 2] = z;
        posData[i + 3] = 1;
        nrmData[i] = nx;
        nrmData[i + 1] = ny;
        nrmData[i + 2] = nz;
        nrmData[i + 3] = 1;
      }
    }
  }

  const texture = new THREE.DataTexture(posData, width, height, THREE.RGBAFormat, THREE.FloatType);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  texture.flipY = false;
  const normalTexture = new THREE.DataTexture(nrmData, width, height, THREE.RGBAFormat, THREE.FloatType);
  normalTexture.magFilter = THREE.NearestFilter;
  normalTexture.minFilter = THREE.NearestFilter;
  normalTexture.needsUpdate = true;
  normalTexture.flipY = false;
  return { texture, normalTexture, width, height, vertexCount };
}

export function sampleVatPosition(vat: BakedVat, clip: Age1Clip, frame: number, vertex: number): [number, number, number] {
  const data = vat.texture.image.data as Float32Array | Uint16Array;
  const start = vat.hearth?.clips[clip]?.start ?? clip * AGE1_FRAMES_PER_CLIP;
  const stride = Math.ceil(vat.vertexCount / vat.width) * vat.width;
  const i = ((start + frame) * stride + vertex) * 4;
  const read = (offset: number) => {
    const value = data[i + offset] ?? 0;
    return vat.texture.type === THREE.HalfFloatType ? THREE.DataUtils.fromHalfFloat(value) : value;
  };
  return [read(0), read(1), read(2)];
}
