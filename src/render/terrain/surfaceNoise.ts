import * as THREE from "three";
import { hash2 } from "./noise";

/**
 * Four independent smooth value fields from one repeatable, mip-filtered
 * data texture. Shared by ground and water, never by gameplay.
 */
export function surfaceNoise(): THREE.DataTexture {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const i = 4 * (z * size + x);
      for (let c = 0; c < 4; c++) pixels[i + c] = Math.floor(hash2(x, z, 785 + c) * 256);
    }
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}
