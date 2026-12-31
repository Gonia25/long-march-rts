import * as THREE from "three";
import { hash2 } from "./noise";

/**
 * One seamless spectrum, sampled downstream and across the shoals. The
 * first two channels carry signed slopes. Swell and shorter crest heights
 * share the same phases, keeping highlights attached to their ridges.
 * Integer wave counts wrap at the edge, so no seam or normal-map download.
 */
export function ripples(): THREE.DataTexture {
  const size = 128, mask = size - 1;
  const phase = Float32Array.from({ length: size }, (_,i) => Math.sin(i*Math.PI*2/size));
  const waves = Array.from({ length: 24 }, (_,i) => {
    const radius = 4 + 22*hash2(i,0,291);
    const angle = (i/24 - .5) * 2.89;
    const x = Math.round(radius*Math.cos(angle)), z = Math.round(radius*Math.sin(angle));
    return { x, z, start: Math.floor(size*hash2(i,2,291)), strength: .072 - .00165*radius };
  });
  const pixels = new Uint8ClampedArray(size*size*4);
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      let dx = 0, dz = 0, swell = 0, crest = 0;
      for (const w of waves) {
        const t = w.start + x*w.x + z*w.z;
        const slope = phase[(t+size/4)&mask]! * w.strength;
        dx += slope*w.x;
        dz += slope*w.z;
        const amplitude = phase[t&mask]! * w.strength;
        if (Math.abs(w.z) + w.x < 18) swell += amplitude;
        else crest += amplitude;
      }
      const i = 4*(z*size+x);
      pixels[i] = 128 + dx*23;
      pixels[i+1] = 128 + dz*27;
      pixels[i+2] = 128 + swell*318;
      pixels[i+3] = 128 + crest*436;
    }
  }
  const t = new THREE.DataTexture(new Uint8Array(pixels.buffer), size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
