import * as THREE from "three";
import { fade, hash2, lerp } from "./noise";

// Four seamless layers the size of one of the 512px ground maps. The first
// three are signed, with half grey denoting an undisturbed surface. Keeping
// tiny silhouettes and their shadows together makes them fade naturally in
// the mip chain instead of flashing as the player moves the camera.
const SIZE = 512;
const MASK = SIZE - 1;

// A continuous low-frequency field of hummocks and hollows. A separate
// period per octave avoids alignment with tile boundaries and wear stamps.
const OCTAVES = [[3, 156], [7, 99], [17, 61], [39, 37], [88, 23], [193, 12]] as const;

function hillRow(row: Float32Array, z: number, cells: number, amplitude: number): void {
  for (let i = 0; i < cells; i++) {
    const lo = (hash2(z*cells+i, cells, 174) - .5) * amplitude;
    const hi = (hash2(z*cells+(i+1)%cells, cells, 174) - .5) * amplitude;
    const start = Math.ceil(i*SIZE/cells), end = Math.ceil((i+1)*SIZE/cells);
    for (let x = start; x < end; x++) row[x] = lerp(lo, hi, fade(x*cells/SIZE-i));
  }
}

function blendHill(data: Uint8ClampedArray, a: Float32Array, b: Float32Array, z: number, v: number): void {
  for (let x = 0, k = z*SIZE*4+3; x < SIZE; x++, k+=4) {
    data[k] = data[k]! + lerp(a[x]!, b[x]!, v);
  }
}

// Reuse two interpolated rows over all octaves. This only needs 4 KiB of
// scratch space, and visits each lattice point a constant number of times.
function hollows(data: Uint8ClampedArray): void {
  let a = new Float32Array(SIZE), b = new Float32Array(SIZE);
  for (const [cells, amplitude] of OCTAVES) {
    hillRow(a, 0, cells, amplitude);
    for (let i = 0; i < cells; i++) {
      hillRow(b, (i+1)%cells, cells, amplitude);
      const start = Math.ceil(i*SIZE/cells), end = Math.ceil((i+1)*SIZE/cells);
      for (let z = start; z < end; z++) blendHill(data, a, b, z, fade(z*cells/SIZE-i));
      const swap = a;
      a = b;
      b = swap;
    }
  }
}

export function groundDetail(): THREE.DataTexture {
  const data = new Uint8ClampedArray(SIZE * SIZE * 4);
  data.fill(128);
  function pixel(x: number, z: number, channel: number): number {
    return (((z & MASK) * SIZE + (x & MASK)) << 2) + channel;
  }

  hollows(data);

  // Draw in world X/Z. The sun is to the west and slightly south, so all
  // cast marks fall to the east and north, even after a map rotation.
  let seed = 0;
  const random = () => hash2(++seed, 127, 984);
  function dot(x: number, z: number, channel: number, ink: number): void {
    const i = Math.floor(x), j = Math.floor(z), u = x-i, v = z-j;
    const a = pixel(i, j, channel), b = pixel(i+1, j, channel);
    const c = pixel(i, j+1, channel), d = pixel(i+1, j+1, channel);
    data[a] = data[a]! + ink * (1-u) * (1-v);
    data[b] = data[b]! + ink * u * (1-v);
    data[c] = data[c]! + ink * (1-u) * v;
    data[d] = data[d]! + ink * u * v;
  }

  // Bent fescue. Individual leaves grow from a shaded crown and the long
  // seed stalks catch a sliver of light above their neighbours.
  for (let i = 0; i < 1370; i++) {
    const x = random()*SIZE, z = random()*SIZE;
    const angle = data[pixel(x,z,3)]!*.031 + random()*2.8, size = .44 + random()*.91;
    const leaves = 3 + Math.floor(random()*6);
    for (let j = 0; j < leaves; j++) {
      const a = angle + (random()-.5)*2.74;
      const len = Math.ceil(size*(3+random()*9));
      const dx = Math.cos(a), dz = Math.sin(a);
      const light = 37 + random()*80;
      const seedHead = len >= 8 && random() < .22;
      const bend = (random()-.5)*.65;
      for (let k = 0; k < len; k++) {
        const t = k / len, curve = bend * k * t;
        const u = x + k*dx - curve*dz, v = z + k*dz + curve*dx;
        dot(u + 1.38 + t*2, v - .65 - t, 0, -25);
        dot(u, v, 0, seedHead && t > .74 ? 180 : light*(1.51*t-.45));
      }
    }
  }

  // Loose shale. Clip a handful of facets off each tilted piece, with a
  // bright lip, a darker side and a short cast shadow on the ground.
  function flake(x: number, z: number, r: number): void {
    const a = random()*6.28, c = Math.cos(a)/r, s = Math.sin(a)/r;
    const aspect = 1+random()*.87, colour = random()*80-24;
    const reach = Math.ceil(r*1.68);
    for (let j = -reach; j <= reach; j++) {
      for (let i = -reach; i <= reach; i++) {
        const u = (i*c-j*s), v = (i*s+j*c)*aspect;
        const edge = Math.max(Math.abs(u),Math.abs(v),Math.abs(.63*u+.84*v),Math.abs(.84*u-.51*v));
        const sun = (-i+.51*j)/r;
        const shadow = Math.max(0, 1 - (edge + sun*.34)*.76);
        if (shadow === 0 && edge >= 1) continue;
        const k = pixel(x+i, z+j, 1);
        data[k] = data[k]! - shadow*184;
        if (edge < 1) {
          const face = Math.min(1, (1-edge)*r*1.7);
          const rim = edge > .57 ? 97*sun : 21*sun;
          data[k] = lerp(data[k]!, 148+colour+rim, face);
        }
      }
    }
  }
  for (let i = 0; i < 445; i++) {
    const x = random()*SIZE, z = random()*SIZE;
    const radius = 1.25 + random()**3*4.32;
    for (let j = 0; j < 6; j++) {
      flake(x+(random()-.5)*24, z+(random()-.5)*24, .68+random()*radius*.65);
    }
    flake(x,z,radius);
  }

  // Stubble and snapped stalks. More of these show at the edges of paths
  // and between trunks than on the smooth, regularly trampled centre.
  for (let i = 0; i < 1330; i++) {
    const x = random()*SIZE, z = random()*SIZE, a = random()*Math.PI;
    const pieces = 1+Math.floor(random()*4);
    for (let j = 0; j < pieces; j++) {
      const startX = x+random()*11, startZ = z+random()*11;
      const angle = a+random()*1.1, dx = Math.cos(angle), dz = Math.sin(angle);
      const ink = random()*152 - 37, len = 1+random()**2*11;
      for (let k = 0; k < len; k++) {
        dot(startX+k*dx+1, startZ+k*dz-.6, 2, -29);
        dot(startX+k*dx, startZ+k*dz, 2, ink);
      }
    }
  }

  // Low rosettes among the tall stems. The fold down the middle of
  // each leaf catches the sun as the broad base tapers to a point.
  for (let i = 0; i < 127; i++) {
    const x = random()*SIZE, z = random()*SIZE;
    const angle = random()*6.28, size = .56 + random()*.81;
    const leaves = 4 + Math.floor(random()*5);
    for (let j = 0; j < leaves; j++) {
      const a = angle + j*2.4 + random()*.4;
      const len = Math.ceil(size*(6+random()*6));
      const dx = Math.cos(a), dz = Math.sin(a);
      const side = dz*.89+dx*.46;
      const turn = random()-.5;
      for (let k = 0; k < len; k++) {
        const t = k / len;
        const rib = turn * k * t;
        const u = x + k*dx - rib*dz, v = z + k*dz + rib*dx;
        const width = Math.ceil(7.8*size*t*(1-t));
        for (let h = -width; h <= width; h++) {
          const px = u-h*dz, pz = v+h*dx;
          const edge = h === 0 ? 76*t : side*Math.sign(h)*42;
          dot(px+2,pz-1,0,-31);
          dot(px,pz,0,61*t - 27 + edge);
        }
      }
    }
  }

  const texture = new THREE.DataTexture(new Uint8Array(data.buffer), SIZE, SIZE);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 2;
  texture.needsUpdate = true;
  return texture;
}
