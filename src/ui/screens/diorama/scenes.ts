/**
 * Procedural era dioramas for the main-menu backdrop.
 * Built from Three.js primitives, canvas textures, and InstancedMesh batches.
 */

import * as THREE from "three";
import type { ThemeEraId } from "../../theme/types";
import { addMesh, hash01, instanced, lambert, standard } from "./shared";
import {
  bannerTexture,
  brickTexture,
  facadeTexture,
  leafTexture,
  sailTexture,
  slateTexture,
  smokeSprite,
  stoneTexture,
  thatchTexture,
  woodTexture,
} from "./textures";

export interface EraScene {
  group: THREE.Group;
  tick(time: number): void;
}

const box = new THREE.BoxGeometry(1, 1, 1);
const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
const cone = new THREE.ConeGeometry(0.5, 1, 10);
const plane = new THREE.PlaneGeometry(1, 1);
const shadowDisc = new THREE.CircleGeometry(0.5, 16);
const gable = makeGable();
const pineTree = makePineTree();
const oakTree = makeOakTree();
const thatchRoof = makeThatchRoof();
const hipRoof = new THREE.ConeGeometry(0.72, 1, 4);
const rockGeo = new THREE.IcosahedronGeometry(0.42, 1);
const stakeTip = new THREE.ConeGeometry(0.5, 1, 6);
const bushGeo = makeOakCrown();
const villagerBody = new THREE.CylinderGeometry(0.11, 0.15, 0.52, 7);
const villagerHead = new THREE.SphereGeometry(0.12, 8, 6);
for (const geo of [box, cyl, cone, plane, shadowDisc, gable, pineTree, oakTree, thatchRoof, hipRoof, rockGeo, stakeTip, bushGeo, villagerBody, villagerHead]) {
  geo.userData.shared = true;
}

const sceneMats = new Map<string, THREE.Material>();
let sceneLights = 0;

function cachedMat<T extends THREE.Material>(key: string, make: () => T): T {
  const hit = sceneMats.get(key);
  if (hit !== undefined) return hit as T;
  const mat = make();
  sceneMats.set(key, mat);
  return mat;
}

function makeGable(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const hw = 0.78;
  const hd = 0.92;
  const h = 0.95;
  const positions = new Float32Array([
    // left slope, outward
    -hw, 0, hd, -hw, 0, -hd, 0, h, -hd,
    -hw, 0, hd, 0, h, -hd, 0, h, hd,
    // right slope, outward
    hw, 0, -hd, hw, 0, hd, 0, h, hd,
    hw, 0, -hd, 0, h, hd, 0, h, -hd,
    // front gable
    -hw, 0, hd, 0, h, hd, hw, 0, hd,
    // back gable
    hw, 0, -hd, 0, h, -hd, -hw, 0, -hd,
    // underside
    -hw, 0, -hd, hw, 0, -hd, hw, 0, hd,
    -hw, 0, -hd, hw, 0, hd, -hw, 0, hd,
  ]);
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const uvs = new Float32Array((positions.length / 3) * 2);
  for (let i = 0; i < positions.length / 3; i++) {
    uvs[i * 2] = positions[i * 3]! * 0.6 + 0.5;
    uvs[i * 2 + 1] = positions[i * 3 + 1]! * 0.7 + 0.1;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function makeThatchRoof(): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(0.5, 1, 18, 3);
  const pos = geo.attributes.position;
  if (pos !== undefined) {
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const wobble = 1 + Math.sin(i * 1.9 + y * 5) * 0.045;
      pos.setX(i, pos.getX(i) * wobble);
      pos.setZ(i, pos.getZ(i) * wobble);
      if (y < -0.35) pos.setY(i, y - 0.04);
    }
    geo.computeVertexNormals();
  }
  return geo;
}

function makeOakCrown(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(0.52, 2);
  const pos = geo.attributes.position;
  if (pos !== undefined) {
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const k = 0.84 + (Math.sin(x * 11 + y * 7 + z * 5) * 0.5 + 0.5) * 0.28;
      pos.setXYZ(i, x * k, y * (0.82 + k * 0.14), z * k);
    }
    geo.computeVertexNormals();
  }
  return geo;
}

function appendMesh(
  geo: THREE.BufferGeometry,
  positions: number[],
  colors: number[],
  color: THREE.Color,
  matrix: THREE.Matrix4,
): void {
  const pos = geo.attributes.position;
  if (pos === undefined) return;
  const index = geo.index;
  const vertex = new THREE.Vector3();
  const emit = (i: number): void => {
    vertex.fromBufferAttribute(pos, i).applyMatrix4(matrix);
    positions.push(vertex.x, vertex.y, vertex.z);
    colors.push(color.r, color.g, color.b);
  };
  if (index !== null) {
    for (let i = 0; i < index.count; i++) emit(index.getX(i));
  } else {
    for (let i = 0; i < pos.count; i++) emit(i);
  }
}

function finishTree(positions: number[], colors: number[]): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function makePineTree(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const matrix = new THREE.Matrix4();
  const trunk = new THREE.CylinderGeometry(0.08, 0.12, 0.7, 7);
  matrix.makeTranslation(0, 0.35, 0);
  appendMesh(trunk, positions, colors, new THREE.Color(0x6a4424), matrix);
  trunk.dispose();
  const tiers: Array<[number, number, number, number]> = [
    [0.32, 1.05, 0.62, 0x163820],
    [0.7, 0.86, 0.56, 0x1f4e2a],
    [1.08, 0.66, 0.5, 0x2a6434],
    [1.44, 0.46, 0.44, 0x367844],
    [1.76, 0.26, 0.38, 0x4a9454],
  ];
  for (const [baseY, radius, height, hex] of tiers) {
    const skirt = new THREE.ConeGeometry(radius, height, 12, 2);
    const pos = skirt.attributes.position;
    if (pos !== undefined) {
      for (let i = 0; i < pos.count; i++) {
        const wobble = 1 + Math.sin(i * 1.9 + baseY * 5) * 0.16;
        pos.setX(i, pos.getX(i) * wobble);
        pos.setZ(i, pos.getZ(i) * (1.08 - Math.cos(i * 1.4) * 0.1));
        if (pos.getY(i) < 0) pos.setY(i, pos.getY(i) - 0.08);
      }
    }
    matrix.makeTranslation(0, baseY + height * 0.38, 0);
    appendMesh(skirt, positions, colors, new THREE.Color(hex), matrix);
    skirt.dispose();
  }
  return finishTree(positions, colors);
}

function makeOakTree(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const matrix = new THREE.Matrix4();
  const trunk = new THREE.CylinderGeometry(0.09, 0.14, 1.05, 7);
  matrix.makeTranslation(0, 0.5, 0);
  appendMesh(trunk, positions, colors, new THREE.Color(0x5a3818), matrix);
  trunk.dispose();
  const lobes: Array<[number, number, number, number, number]> = [
    [0, 1.28, 0, 0.78, 0x244e28],
    [0.38, 1.12, -0.16, 0.56, 0x2f6230],
    [-0.36, 1.16, 0.18, 0.54, 0x356c38],
    [0.12, 1.58, 0.14, 0.5, 0x3f7c44],
    [-0.16, 1.48, -0.24, 0.46, 0x2a582c],
    [0.22, 1.34, 0.26, 0.4, 0x3a7440],
    [-0.08, 1.72, -0.06, 0.34, 0x4a8a4c],
  ];
  for (const [x, y, z, scale, hex] of lobes) {
    const crown = makeOakCrown();
    matrix.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(scale / 0.52, (scale / 0.52) * 0.86, scale / 0.52));
    appendMesh(crown, positions, colors, new THREE.Color(hex), matrix);
  }
  return finishTree(positions, colors);
}

export function buildEraScene(era: ThemeEraId): EraScene {
  const group = new THREE.Group();
  group.name = `era-${era}`;
  const movers: Array<(time: number) => void> = [];
  sceneMats.clear();
  sceneLights = 0;
  if (era === "ancient") buildAncient(group, movers);
  else if (era === "medieval") buildMedieval(group, movers);
  else if (era === "gunpowder") buildGunpowder(group, movers);
  else if (era === "industrial") buildIndustrial(group, movers);
  else if (era === "modern") buildModern(group, movers);
  else buildFuture(group, movers);
  return {
    group,
    tick(time: number) {
      for (const move of movers) move(time);
    },
  };
}

function stoneMat(tint = 0xd8d0c4): THREE.MeshStandardMaterial {
  return cachedMat(`stone-${tint}`, () => standard(tint, { map: stoneTexture(), roughness: 0.88, metalness: 0.04 }));
}

function woodMat(tint = 0xc4a070): THREE.MeshStandardMaterial {
  return cachedMat(`wood-${tint}`, () => standard(tint, { map: woodTexture(), roughness: 0.86 }));
}

function thatchMat(tint = 0xd0a060): THREE.MeshStandardMaterial {
  return cachedMat(`thatch-${tint}`, () => standard(tint, { map: thatchTexture(), roughness: 0.92 }));
}

function hut(parent: THREE.Object3D, x: number, z: number, scale: number, wall: number, roof: number): void {
  addMesh(parent, box, stoneMat(0xb0a090), x, 0.1 * scale, z, 1.86 * scale, 0.2 * scale, 1.6 * scale);
  addMesh(parent, box, woodMat(wall), x, 0.58 * scale, z, 1.7 * scale, 0.96 * scale, 1.45 * scale);
  addMesh(parent, box, woodMat(0x6a4424), x, 1.08 * scale, z, 1.92 * scale, 0.08 * scale, 1.66 * scale);
  addMesh(parent, gable, thatchMat(roof), x, 1.12 * scale, z, 1.2 * scale, 1.05 * scale, 1.05 * scale);
  addMesh(parent, box, woodMat(0x5a3818), x, 2.08 * scale, z, 0.08 * scale, 0.06 * scale, 1.85 * scale);
  addMesh(parent, box, lambert(0x2a180c), x, 0.4 * scale, z + 0.74 * scale, 0.36 * scale, 0.68 * scale, 0.08 * scale);
  addMesh(parent, box, woodMat(0x4a2c14), x, 0.4 * scale, z + 0.78 * scale, 0.46 * scale, 0.78 * scale, 0.05 * scale);
  addMesh(parent, box, new THREE.MeshBasicMaterial({ color: 0xffcc66 }), x + 0.46 * scale, 0.66 * scale, z + 0.74 * scale, 0.24 * scale, 0.24 * scale, 0.06 * scale);
  addMesh(parent, box, stoneMat(0x8a8074), x - 0.52 * scale, 1.28 * scale, z - 0.28 * scale, 0.22 * scale, 0.7 * scale, 0.22 * scale);
  contactShadow(parent, x, z, 1.5 * scale);
}

function roundHut(parent: THREE.Object3D, x: number, z: number, scale: number, wall: number, roof: number, band = 0x2a4a78): void {
  const r = 0.98 * scale;
  addMesh(parent, cyl, stoneMat(0xb0a090), x, 0.14 * scale, z, r * 2.2, 0.28 * scale, r * 2.2);
  addMesh(parent, cyl, woodMat(wall), x, 0.62 * scale, z, r * 2.02, 0.78 * scale, r * 2.02);
  addMesh(parent, cyl, standard(band, { roughness: 0.7 }), x, 0.98 * scale, z, r * 2.08, 0.12 * scale, r * 2.08);
  addMesh(parent, thatchRoof, thatchMat(roof), x, 1.18 * scale, z, r * 2.55, 1.22 * scale, r * 2.55);
  addMesh(parent, cyl, woodMat(0x5a3818), x, 1.82 * scale, z, 0.12 * scale, 0.18 * scale, 0.12 * scale);
  addMesh(parent, box, lambert(0x2a180c), x, 0.42 * scale, z + r * 0.98, 0.34 * scale, 0.7 * scale, 0.08 * scale);
  addMesh(parent, box, woodMat(0x4a2c14), x, 0.42 * scale, z + r * 1.02, 0.44 * scale, 0.8 * scale, 0.05 * scale);
  addMesh(parent, box, new THREE.MeshBasicMaterial({ color: 0xffcc66 }), x + r * 0.62, 0.68 * scale, z + r * 0.78, 0.2 * scale, 0.2 * scale, 0.06 * scale);
  addMesh(parent, box, stoneMat(0x8a8074), x - r * 0.42, 1.42 * scale, z - r * 0.22, 0.2 * scale, 0.62 * scale, 0.2 * scale);
  contactShadow(parent, x, z, 1.55 * scale);
}

function watchtower(parent: THREE.Object3D, x: number, z: number): void {
  addMesh(parent, cyl, woodMat(0x8a6238), x, 1.35, z, 0.22, 2.7, 0.22);
  addMesh(parent, box, woodMat(0xa07040), x, 2.55, z, 1.35, 0.12, 1.35);
  addMesh(parent, thatchRoof, thatchMat(0xc09050), x, 2.72, z, 1.7, 1.05, 1.7);
  addMesh(parent, box, woodMat(0x6a4424), x, 1.7, z + 0.42, 0.08, 1.5, 0.08);
  contactShadow(parent, x, z, 1.1);
}

function torch(parent: THREE.Object3D, x: number, z: number, movers: Array<(t: number) => void>): void {
  addMesh(parent, cyl, woodMat(0x8a6238), x, 0.72, z, 0.1, 1.44, 0.1);
  const flame = addMesh(parent, cone, new THREE.MeshBasicMaterial({ color: 0xffb040 }), x, 1.58, z, 0.22, 0.48, 0.22);
  flame.castShadow = false;
  const glow = addMesh(
    parent,
    plane,
    new THREE.MeshBasicMaterial({
      color: 0xffb060,
      map: smokeSprite(),
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
    x,
    1.62,
    z,
    1.15,
    1.15,
    1,
  );
  glow.castShadow = false;
  let light: THREE.PointLight | null = null;
  if (sceneLights < 2) {
    sceneLights += 1;
    light = new THREE.PointLight(0xff9940, 1.6, 8, 2);
    light.position.set(x, 1.6, z);
    parent.add(light);
  }
  movers.push((t) => {
    const flicker = 0.86 + Math.sin(t * 11 + x) * 0.16;
    flame.scale.set(0.22 * flicker, 0.48 * flicker, 0.22 * flicker);
    glow.scale.set(1.15 * flicker, 1.15 * flicker, 1);
    if (light !== null) light.intensity = 1.2 + flicker * 0.55;
  });
}

function smokeColumn(parent: THREE.Object3D, x: number, z: number, movers: Array<(t: number) => void>, tint = 0xc8c0b4): void {
  const count = 14;
  const pos = new Float32Array(count * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    map: smokeSprite(),
    color: tint,
    size: 0.85,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  parent.add(points);
  movers.push((t) => {
    const attr = geo.getAttribute("position");
    if (!(attr instanceof THREE.BufferAttribute)) return;
    for (let i = 0; i < count; i++) {
      const u = (t * 0.22 + i / count) % 1;
      attr.setXYZ(
        i,
        x + Math.sin(t * 0.7 + i) * (0.12 + u * 0.45),
        1.55 + u * 4.2,
        z + Math.cos(t * 0.55 + i * 0.7) * (0.1 + u * 0.3),
      );
    }
    attr.needsUpdate = true;
    mat.size = 0.52 + Math.sin(t) * 0.06;
  });
}

function banner(parent: THREE.Object3D, x: number, y: number, z: number, color: number, movers: Array<(t: number) => void>): void {
  addMesh(parent, cyl, standard(0xc4a46a, { metalness: 0.45, roughness: 0.4 }), x, y, z, 0.07, 2.6, 0.07);
  const cloth = addMesh(
    parent,
    plane,
    standard(0xffffff, { map: bannerTexture(color), side: THREE.DoubleSide, roughness: 0.78, transparent: true, alphaTest: 0.35 }),
    x + 0.52,
    y + 0.7,
    z,
    0.95,
    1.35,
    1,
  );
  cloth.castShadow = false;
  movers.push((t) => {
    cloth.rotation.y = Math.sin(t * 2.2 + x) * 0.38;
    cloth.position.x = x + 0.58 + Math.sin(t * 2.2 + x) * 0.08;
  });
}

function boat(parent: THREE.Object3D, z: number, movers: Array<(t: number) => void>, sail = false): void {
  const g = new THREE.Group();
  addMesh(g, box, woodMat(0xb88858), 0, 0.16, 0, 2.3, 0.28, 0.72);
  addMesh(g, box, woodMat(0x8a5a30), 0, 0.34, 0, 1.9, 0.1, 0.55);
  if (sail) {
    addMesh(g, cyl, woodMat(0x8a6238), 0, 1.35, 0, 0.07, 2.2, 0.07);
    const sail = addMesh(g, plane, standard(0xf4ead4, { map: sailTexture(), side: THREE.DoubleSide, roughness: 0.7 }), 0.06, 1.42, 0, 1.22, 1.62, 1);
    sail.rotation.y = Math.PI / 2;
    sail.rotation.z = 0.06;
  }
  parent.add(g);
  movers.push((t) => {
    g.position.set(2.2 + Math.sin(t * 0.16 + z) * 6.4, 0.1 + Math.sin(t * 1.5) * 0.05, z);
    g.rotation.y = Math.cos(t * 0.16 + z) * 0.35;
    g.rotation.z = Math.sin(t * 1.3) * 0.04;
  });
}

function trees(parent: THREE.Object3D, count: number, seed: number, pine = true): void {
  const placed: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number }> = [];
  const shade = new THREE.MeshBasicMaterial({ color: 0x0c1408, transparent: true, opacity: 0.28, depthWrite: false });
  const shadows: Array<{ x: number; y: number; z: number; sx: number; sz: number }> = [];
  for (let i = 0; i < count; i++) {
    const x = (hash01(seed + i * 3) - 0.42) * 30;
    const z = (hash01(seed + i * 7) - 0.38) * 20 - 3;
    if (z > 1.6 && z < 5.4) continue;
    if (x > -1 && x < 8 && z > -5 && z < 1.5) continue;
    const near = z > 6 ? 0.72 : 1;
    const h = (2.85 + hash01(seed + i) * 2.05) * near;
    const wide = (1.42 + hash01(i + 2) * 0.7) * near;
    placed.push({ x, y: 0, z, sx: wide, sy: h / 2.05, sz: wide, ry: hash01(seed + i) * Math.PI * 2 });
    shadows.push({ x, y: 0.03, z, sx: wide * 1.45, sz: wide * 1.45 });
  }
  if (placed.length === 0) return;
  const mesh = instanced(
    parent,
    pine ? pineTree : oakTree,
    standard(0xffffff, { vertexColors: true, map: leafTexture(), roughness: 0.9, metalness: 0.02 }),
    placed,
  );
  const tint = new THREE.Color();
  placed.forEach((_, i) => {
    const shadeAmt = 0.88 + hash01(seed + i * 5) * 0.18;
    tint.setRGB(shadeAmt, shadeAmt * 1.02, shadeAmt * 0.94);
    mesh.setColorAt(i, tint);
  });
  if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true;
  if (!pine) {
    const bushes = placed.slice(0, Math.min(8, placed.length)).map((item, i) => ({
      x: item.x + 0.7,
      y: 0.28,
      z: item.z + 0.45,
      sx: 0.7 + (i % 3) * 0.12,
      sy: 0.42,
      sz: 0.7 + (i % 2) * 0.1,
    }));
    if (bushes.length > 0) instanced(parent, bushGeo, standard(0x2f6230, { map: leafTexture(), roughness: 0.92 }), bushes);
  }
  const shadowMesh = new THREE.InstancedMesh(shadowDisc, shade, shadows.length);
  const dummy = new THREE.Object3D();
  shadows.forEach((s, i) => {
    dummy.position.set(s.x, s.y, s.z);
    dummy.scale.set(s.sx, s.sz, 1);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    shadowMesh.setMatrixAt(i, dummy.matrix);
  });
  shadowMesh.instanceMatrix.needsUpdate = true;
  parent.add(shadowMesh);
}

function contactShadow(parent: THREE.Object3D, x: number, z: number, radius: number): void {
  const mesh = addMesh(
    parent,
    shadowDisc,
    new THREE.MeshBasicMaterial({ color: 0x0a1008, transparent: true, opacity: 0.32, depthWrite: false }),
    x,
    0.025,
    z,
    radius * 2,
    radius * 2,
    1,
    -Math.PI / 2,
  );
  mesh.castShadow = false;
}

function palisade(parent: THREE.Object3D, x0: number, z: number, n: number): void {
  const posts = [];
  const tips = [];
  for (let i = 0; i < n; i++) {
    const x = x0 + i * 0.32;
    const h = 1.86 + (i % 4) * 0.07;
    posts.push({ x, y: h * 0.5, z, sy: h, sx: 0.26, sz: 0.22 });
    tips.push({ x, y: h + 0.14, z, sx: 0.26, sy: 0.34, sz: 0.22 });
  }
  instanced(parent, cyl, woodMat(0xa07040), posts);
  instanced(parent, stakeTip, woodMat(0x8a6238), tips);
  const span = (n - 1) * 0.32;
  addMesh(parent, box, woodMat(0x7a5430), x0 + span * 0.5, 0.72, z + 0.08, span + 0.2, 0.1, 0.08);
  addMesh(parent, box, woodMat(0x6a4424), x0 + span * 0.5, 1.28, z + 0.08, span + 0.2, 0.08, 0.07);
}

function treeline(parent: THREE.Object3D, count: number, seed: number): void {
  const placed = [];
  for (let i = 0; i < count; i++) {
    const x = -16 + i * (34 / Math.max(1, count - 1)) + (hash01(seed + i) - 0.5) * 1.4;
    const z = -11.5 - hash01(seed + i * 3) * 3.4;
    const h = 2.6 + hash01(seed + i * 5) * 1.8;
    placed.push({ x, y: 0, z, sx: 1.15 + hash01(i) * 0.4, sy: h / 2.05, sz: 1.15, ry: hash01(seed + i) * Math.PI });
  }
  instanced(
    parent,
    pineTree,
    cachedMat("treeline", () => standard(0xffffff, { vertexColors: true, map: leafTexture(), roughness: 0.92 })),
    placed,
  );
}

function rocks(parent: THREE.Object3D, seed: number, count: number): void {
  const bits = [];
  for (let i = 0; i < count; i++) {
    const x = (hash01(seed + i * 5) - 0.4) * 28;
    const z = 2.15 + hash01(seed + i * 9) * 2.9;
    const s = 0.45 + hash01(seed + i) * 0.7;
    bits.push({ x, y: 0.12 * s, z, sx: s, sy: s * 0.7, sz: s * 0.85, ry: hash01(i + 3) });
  }
  instanced(parent, rockGeo, stoneMat(0x9a9488), bits);
}

function merlonsAlong(parent: THREE.Object3D, x0: number, z: number, n: number, y: number, axis: "x" | "z", stone: THREE.Material): void {
  const bits = [];
  for (let i = 0; i < n; i++) {
    bits.push({
      x: axis === "x" ? x0 + i * 0.55 : x0,
      y,
      z: axis === "z" ? z + i * 0.55 : z,
      sx: 0.28,
      sy: 0.42,
      sz: 0.28,
    });
  }
  instanced(parent, box, stone, bits);
}

function castleKeep(parent: THREE.Object3D, x: number, z: number, roof: number): void {
  const stone = stoneMat();
  contactShadow(parent, x, z, 4.2);
  addMesh(parent, box, stone, x, 2.15, z, 4.4, 4.3, 3.8);
  addMesh(parent, box, stone, x, 4.45, z, 4.7, 0.35, 4.1);
  addMesh(
    parent,
    gable,
    standard(0xc45a48, { map: slateTexture(), roughness: 0.58, side: THREE.DoubleSide }),
    x,
    4.62,
    z,
    3.05,
    1.85,
    2.55,
  );
  const towers: Array<[number, number]> = [
    [x - 2.55, z + 1.55],
    [x + 2.55, z + 1.55],
    [x - 2.55, z - 1.55],
    [x + 2.55, z - 1.55],
  ];
  for (const [tx, tz] of towers) {
    addMesh(parent, cyl, stone, tx, 2.95, tz, 1.42, 5.9, 1.42);
    addMesh(parent, cyl, stone, tx, 5.95, tz, 1.62, 0.28, 1.62);
    addMesh(parent, cone, standard(roof, { map: slateTexture(), roughness: 0.58 }), tx, 6.72, tz, 1.55, 2.15, 1.55);
    merlonsAlong(parent, tx - 0.55, tz + 0.72, 3, 6.18, "x", stone);
  }
  merlonsAlong(parent, x - 1.9, z + 1.95, 8, 4.85, "x", stone);
  merlonsAlong(parent, x - 1.9, z - 1.95, 8, 4.85, "x", stone);
  const windows = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      windows.push({ x: x - 1.15 + col * 1.15, y: 1.15 + row * 1.1, z: z + 1.92, sx: 0.26, sy: 0.46, sz: 0.08 });
    }
  }
  instanced(parent, box, new THREE.MeshBasicMaterial({ color: 0xffcc66 }), windows);
  addMesh(parent, box, lambert(0x1a120c), x, 0.85, z + 1.94, 0.9, 1.7, 0.12);
  addMesh(parent, box, stone, x, 1.85, z + 2.15, 1.3, 0.22, 0.5);
}

function curtain(parent: THREE.Object3D, x: number, z: number, w: number, d: number): void {
  const stone = stoneMat(0xc8c0b4);
  addMesh(parent, box, stone, x, 1.15, z, w, 2.3, d);
  merlonsAlong(parent, x - w * 0.42, z + d * 0.45, Math.max(4, Math.floor(w / 0.55)), 2.5, "x", stone);
}

function cannon(parent: THREE.Object3D, x: number, z: number, ry: number): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  addMesh(g, box, woodMat(0x8a6238), 0, 0.34, 0, 1.55, 0.22, 0.78);
  addMesh(g, box, woodMat(0x6a4a28), 0, 0.52, 0, 1.2, 0.16, 0.42);
  addMesh(g, cyl, woodMat(0x5a3818), -0.42, 0.28, 0.46, 0.42, 0.14, 0.42, Math.PI / 2, 0, 0);
  addMesh(g, cyl, woodMat(0x5a3818), 0.42, 0.28, 0.46, 0.42, 0.14, 0.42, Math.PI / 2, 0, 0);
  addMesh(g, cyl, woodMat(0x5a3818), -0.42, 0.28, -0.46, 0.42, 0.14, 0.42, Math.PI / 2, 0, 0);
  addMesh(g, cyl, woodMat(0x5a3818), 0.42, 0.28, -0.46, 0.42, 0.14, 0.42, Math.PI / 2, 0, 0);
  addMesh(g, cyl, standard(0x6a6a66, { metalness: 0.72, roughness: 0.28 }), 0.15, 0.72, 0, 0.26, 1.9, 0.26, 0, 0, Math.PI / 2);
  addMesh(g, cyl, standard(0x3a3a38, { metalness: 0.7, roughness: 0.3 }), 1.12, 0.72, 0, 0.32, 0.16, 0.32, 0, 0, Math.PI / 2);
  parent.add(g);
  contactShadow(parent, x, z, 1.15);
}

function villagers(parent: THREE.Object3D, seed: number, count: number, cloth: number): void {
  const bodies = [];
  const heads = [];
  for (let i = 0; i < count; i++) {
    const x = 0.6 + hash01(seed + i * 4) * 7.2;
    const z = -3.6 + hash01(seed + i * 7) * 3.4;
    if (z > 0.6) continue;
    bodies.push({ x, y: 0.32, z, sx: 1, sy: 1, sz: 1, ry: hash01(seed + i) * Math.PI });
    heads.push({ x, y: 0.68, z, sx: 1, sy: 1, sz: 1 });
  }
  if (bodies.length === 0) return;
  instanced(parent, villagerBody, standard(cloth, { roughness: 0.78 }), bodies);
  instanced(parent, villagerHead, standard(0xc4a078, { roughness: 0.7 }), heads);
}

function factory(parent: THREE.Object3D, x: number, z: number, w: number, h: number, movers: Array<(t: number) => void>): void {
  const brick = standard(0xe0c8b0, { map: brickTexture(), roughness: 0.78, metalness: 0.08 });
  addMesh(parent, box, brick, x, h * 0.5, z, w, h, w * 0.72);
  addMesh(parent, box, standard(0x3a342c, { metalness: 0.42, roughness: 0.42 }), x, h + 0.08, z, w * 1.08, 0.16, w * 0.8);
  addMesh(parent, box, standard(0x5a3028, { roughness: 0.7 }), x - w * 0.18, h + 0.48, z, w * 0.42, 0.62, w * 0.34, 0.48, 0, 0);
  addMesh(parent, box, standard(0x4a2820, { roughness: 0.7 }), x + w * 0.22, h + 0.48, z, w * 0.42, 0.62, w * 0.34, -0.48, 0, 0);
  addMesh(parent, cyl, standard(0x4a4038, { metalness: 0.5, roughness: 0.36 }), x + w * 0.32, h + 1.7, z, 0.38, 3.5, 0.38);
  addMesh(parent, cyl, standard(0x3a342c, { metalness: 0.45 }), x - w * 0.28, h + 1.35, z - 0.2, 0.28, 2.8, 0.28);
  addMesh(parent, cyl, standard(0x2e2a26, { metalness: 0.4 }), x + w * 0.08, h + 1.05, z + 0.15, 0.18, 2.1, 0.18);
  addMesh(parent, box, standard(0x3a342c, { metalness: 0.35 }), x, h * 0.38, z + w * 0.4, w * 0.32, 0.82, 0.16);
  addMesh(parent, box, standard(0x6a5a40, { metalness: 0.28 }), x + w * 0.52, h * 0.55, z, 0.12, 0.12, w * 0.7);
  smokeColumn(parent, x + w * 0.32, z, movers, 0x8a8480);
  const windows = [];
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 6; i++) {
      windows.push({ x: x - w * 0.38 + i * (w * 0.15), y: 0.55 + row * 0.72, z: z + w * 0.37, sx: 0.22, sy: 0.34, sz: 0.06 });
    }
  }
  instanced(parent, box, new THREE.MeshBasicMaterial({ color: 0xffc060 }), windows);
  contactShadow(parent, x, z, w * 0.72);
}

function tower(parent: THREE.Object3D, x: number, z: number, w: number, h: number, neon = false): void {
  const mat = standard(0xffffff, {
    map: facadeTexture(neon ? "neon" : "glass", Math.round(x * 10 + z)),
    metalness: 0.42,
    roughness: 0.28,
  });
  const trim = standard(neon ? 0x6ef0ff : 0x8aa0b0, { metalness: 0.62, roughness: 0.24 });
  addMesh(parent, box, standard(neon ? 0x1a1830 : 0x2a343c, { metalness: 0.35, roughness: 0.45 }), x, 0.28, z, w * 1.28, 0.56, w * 1.28);
  addMesh(parent, box, mat, x, h * 0.5, z, w, h, w * 0.86);
  addMesh(parent, box, mat, x, h * 0.72, z, w * 0.72, h * 0.42, w * 0.64);
  addMesh(parent, box, trim, x, h + 0.1, z, w * 0.78, 0.18, w * 0.7);
  addMesh(parent, cyl, trim, x, h + 0.7, z, 0.08, 1.15, 0.08);
  addMesh(parent, box, new THREE.MeshBasicMaterial({ color: neon ? 0x6ef0ff : 0x9ad8e8 }), x, h * 0.5, z + w * 0.44, w * 0.06, h * 0.78, 0.04);
  contactShadow(parent, x, z, w * 0.9);
}

function tank(parent: THREE.Object3D, x: number, z: number, movers: Array<(t: number) => void>): void {
  const g = new THREE.Group();
  g.scale.setScalar(1.7);
  addMesh(g, box, standard(0x6a7a48, { metalness: 0.28, roughness: 0.5 }), 0, 0.36, 0, 1.7, 0.38, 0.95);
  addMesh(g, box, standard(0x5a6a40, { metalness: 0.22 }), 0.15, 0.52, 0, 1.35, 0.12, 0.88);
  addMesh(g, box, standard(0x4a5a38, { metalness: 0.25 }), 0, 0.7, 0, 0.95, 0.32, 0.72);
  addMesh(g, cyl, standard(0x3a4a30, { metalness: 0.4 }), 0.95, 0.72, 0, 0.08, 1.45, 0.08, 0, 0, Math.PI / 2);
  addMesh(g, box, new THREE.MeshBasicMaterial({ color: 0xffe0a0 }), 0.88, 0.42, 0.28, 0.08, 0.08, 0.12);
  addMesh(g, box, standard(0x1a2218), 0, 0.18, 0.5, 1.62, 0.2, 0.16);
  addMesh(g, box, standard(0x1a2218), 0, 0.18, -0.5, 1.62, 0.2, 0.16);
  addMesh(g, cyl, standard(0x2a3220, { metalness: 0.3 }), -0.45, 0.22, 0.5, 0.22, 0.12, 0.22, Math.PI / 2, 0, 0);
  addMesh(g, cyl, standard(0x2a3220, { metalness: 0.3 }), 0.45, 0.22, 0.5, 0.22, 0.12, 0.22, Math.PI / 2, 0, 0);
  parent.add(g);
  movers.push((t) => {
    g.position.set(x + Math.sin(t * 0.22) * 1.5, 0, z);
    g.rotation.y = Math.sin(t * 0.22) * 0.28;
  });
}

function jet(parent: THREE.Object3D, movers: Array<(t: number) => void>, seed: number): void {
  const g = new THREE.Group();
  g.scale.setScalar(2.15);
  addMesh(g, cone, standard(0xe4eef4, { metalness: 0.55, roughness: 0.28 }), 0, 0, 0, 0.42, 2.4, 0.42, Math.PI / 2, 0, 0);
  addMesh(g, box, standard(0xa8c0cc, { metalness: 0.45 }), 0, 0, 0, 3.1, 0.08, 0.72);
  addMesh(g, box, standard(0x8aa4b4, { metalness: 0.45 }), -0.4, 0.16, 0, 0.2, 0.38, 0.12);
  addMesh(g, box, new THREE.MeshBasicMaterial({ color: 0xff6a4a }), -1.15, 0, 0, 0.16, 0.1, 0.1);
  addMesh(g, box, new THREE.MeshBasicMaterial({ color: 0x9ad8ff }), 0.2, 0.08, 0, 0.28, 0.06, 0.18);
  parent.add(g);
  movers.push((t) => {
    const u = (t * 0.1 + seed) % 1;
    g.position.set(-12 + u * 28, 6.4 + Math.sin(t + seed) * 0.28, -4.4 + seed * 1.4);
    g.rotation.y = 0.08;
  });
}

function fields(parent: THREE.Object3D, x: number, z: number): void {
  const rows = [];
  for (let i = 0; i < 8; i++) {
    rows.push({ x: x + (i % 4) * 0.7, y: 0.08, z: z + Math.floor(i / 4) * 0.85, sx: 0.55, sy: 0.12, sz: 0.7 });
  }
  instanced(parent, box, standard(0x6a8a30, { roughness: 0.95 }), rows);
}

function buildAncient(group: THREE.Group, movers: Array<(t: number) => void>): void {
  roundHut(group, 0.4, -1.4, 1.12, 0xc4a070, 0xd0a060);
  roundHut(group, 3.1, -2.5, 0.98, 0xb89060, 0xc09050, 0x3a5a88);
  roundHut(group, 5.6, -1.5, 1.22, 0xc8a878, 0xd4a868);
  roundHut(group, 7.4, -2.9, 0.9, 0xb08050, 0xb88848, 0x2a4a78);
  roundHut(group, 2.2, -4.2, 0.84, 0xa87848, 0xb08040);
  palisade(group, -1.4, 1.15, 22);
  watchtower(group, 8.8, 0.55);
  fields(group, 8.4, -0.4);
  trees(group, 14, 11, true);
  trees(group, 22, 17, false);
  treeline(group, 18, 61);
  rocks(group, 4, 14);
  torch(group, 1.6, 0.15, movers);
  torch(group, 5.0, 0.05, movers);
  torch(group, 3.4, -0.55, movers);
  smokeColumn(group, 0.4, -1.4, movers, 0xd0c8b8);
  smokeColumn(group, 5.6, -1.5, movers, 0xd0c8b8);
  villagers(group, 21, 8, 0x3a5a88);
  boat(group, 3.5, movers, false);
  addMesh(group, cyl, stoneMat(0xb0a090), 3.6, 0.16, 0.55, 1.15, 0.22, 1.15);
  const fire = addMesh(group, cone, new THREE.MeshBasicMaterial({ color: 0xff9020 }), 3.6, 0.55, 0.55, 0.38, 0.7, 0.38);
  fire.castShadow = false;
  const fireLight = new THREE.PointLight(0xff8020, 1.8, 7, 2);
  fireLight.position.set(3.6, 0.7, 0.55);
  if (sceneLights < 2) {
    sceneLights += 1;
    group.add(fireLight);
  }
  movers.push((t) => {
    fire.scale.y = 0.62 + Math.sin(t * 9) * 0.14;
    fireLight.intensity = 1.5 + Math.sin(t * 8) * 0.4;
  });
}

function buildMedieval(group: THREE.Group, movers: Array<(t: number) => void>): void {
  castleKeep(group, 2.4, -2.4, 0x5a2030);
  curtain(group, 7.2, -1.2, 5.2, 1.05);
  curtain(group, -2.2, -0.8, 4.4, 1.05);
  addMesh(group, box, stoneMat(), 2.4, 1.2, 0.55, 1.6, 2.4, 1.3);
  addMesh(group, box, lambert(0x1a120c), 2.4, 0.85, 1.22, 0.85, 1.6, 0.1);
  banner(group, -0.4, 5.1, 0.4, 0x8b3a2a, movers);
  banner(group, 5.2, 5.1, 0.4, 0xd4af37, movers);
  villagers(group, 27, 6, 0x6a3a28);
  hut(group, 8.6, -3.6, 0.8, 0xb89060, 0x6a3a18);
  hut(group, 10.2, -2.6, 0.72, 0xa87848, 0x5a3014);
  trees(group, 18, 29, true);
  trees(group, 10, 33, false);
  treeline(group, 20, 71);
  rocks(group, 8, 10);
  torch(group, -0.6, 0.7, movers);
  torch(group, 5.4, 0.75, movers);
  boat(group, 3.6, movers, true);
  boat(group, 4.9, movers, true);
  smokeColumn(group, 2.4, -2.4, movers, 0xb0a898);
  addMesh(group, box, woodMat(0xa07040), 2.4, 0.22, 3.55, 1.4, 0.16, 2.4);
}

function buildGunpowder(group: THREE.Group, movers: Array<(t: number) => void>): void {
  const stone = stoneMat(0xd0c4a8);
  addMesh(group, box, stone, 2.6, 1.35, -2.5, 8.6, 2.7, 3.4);
  addMesh(group, box, stoneMat(0xc4b898), 2.6, 2.82, -2.5, 8.9, 0.22, 3.7);
  const fortWindows = [];
  for (let i = 0; i < 6; i++) fortWindows.push({ x: -0.4 + i * 1.15, y: 1.45, z: -0.76, sx: 0.28, sy: 0.42, sz: 0.08 });
  instanced(group, box, new THREE.MeshBasicMaterial({ color: 0xffd080 }), fortWindows);
  addMesh(group, box, stone, -1.8, 1.9, -0.5, 1.9, 3.8, 1.9);
  addMesh(group, box, stone, 7.0, 1.9, -0.5, 1.9, 3.8, 1.9);
  addMesh(group, hipRoof, standard(0x5a3020, { roughness: 0.7 }), -1.8, 4.25, -0.5, 1.7, 1.35, 1.7, 0, Math.PI / 4, 0);
  addMesh(group, hipRoof, standard(0x5a3020, { roughness: 0.7 }), 7.0, 4.25, -0.5, 1.7, 1.35, 1.7, 0, Math.PI / 4, 0);
  merlonsAlong(group, -1.2, -0.75, 14, 2.9, "x", stone);
  cannon(group, 0.2, -0.15, 0.18);
  cannon(group, 2.7, -0.05, 0.02);
  cannon(group, 5.3, -0.2, -0.14);
  banner(group, 2.6, 3.6, -0.55, 0x9c2f2f, movers);
  villagers(group, 44, 5, 0x4a3020);
  boat(group, 3.8, movers, true);
  boat(group, 5.3, movers, true);
  trees(group, 12, 41, false);
  treeline(group, 16, 81);
  rocks(group, 12, 8);
  smokeColumn(group, 0.4, 0.7, movers, 0x9a9488);
  torch(group, 2.6, 0.2, movers);
}

function buildIndustrial(group: THREE.Group, movers: Array<(t: number) => void>): void {
  factory(group, -0.6, -2.4, 3.3, 2.9, movers);
  factory(group, 3.4, -3.0, 3.9, 3.5, movers);
  factory(group, 7.6, -2.1, 2.9, 2.5, movers);
  addMesh(group, cyl, standard(0x5a5048, { metalness: 0.4, roughness: 0.45 }), 10.4, 2.4, -3.4, 1.15, 2.2, 1.15);
  addMesh(group, cyl, standard(0x3a342c, { metalness: 0.5 }), 10.4, 3.7, -3.4, 1.28, 0.28, 1.28);
  addMesh(group, cyl, standard(0x4a4038, { metalness: 0.45 }), 10.4, 1.15, -3.4, 0.22, 2.3, 0.22);
  addMesh(group, box, standard(0x6a5a48, { metalness: 0.35 }), 5.4, 2.55, -2.4, 4.6, 0.14, 0.14);
  const coal = [];
  for (let i = 0; i < 7; i++) {
    coal.push({ x: -2.4 + i * 0.42, y: 0.22, z: 0.35 + (i % 2) * 0.28, sx: 0.38, sy: 0.28, sz: 0.34 });
  }
  instanced(group, rockGeo, standard(0x2a2824, { roughness: 0.92 }), coal);
  addMesh(group, box, standard(0x3a3a38, { metalness: 0.45 }), 3.2, 0.12, 7.15, 26, 0.08, 0.16);
  addMesh(group, box, standard(0x3a3a38, { metalness: 0.45 }), 3.2, 0.12, 7.55, 26, 0.08, 0.16);
  const ties = [];
  for (let i = 0; i < 20; i++) ties.push({ x: -9 + i * 1.25, y: 0.07, z: 7.35, sx: 0.2, sy: 0.07, sz: 0.78 });
  instanced(group, box, woodMat(0x6a4a28), ties);
  const train = new THREE.Group();
  train.scale.setScalar(1.35);
  addMesh(train, box, standard(0x2c2c2a, { metalness: 0.55, roughness: 0.38 }), 0, 0.62, 0, 1.9, 0.95, 0.9);
  addMesh(train, box, standard(0x8a3020, { metalness: 0.25 }), 0.15, 0.95, 0, 1.1, 0.42, 0.82);
  addMesh(train, cyl, standard(0x3a3a38, { metalness: 0.5 }), 0.55, 1.35, 0, 0.22, 0.85, 0.22);
  addMesh(train, box, new THREE.MeshBasicMaterial({ color: 0xffe0a0 }), 0.98, 0.7, 0, 0.08, 0.16, 0.28);
  addMesh(train, box, standard(0x6a3824), -1.95, 0.55, 0, 1.55, 0.78, 0.84);
  addMesh(train, box, standard(0x5a3020), -3.6, 0.55, 0, 1.55, 0.78, 0.84);
  addMesh(train, box, standard(0x3a3020), -5.25, 0.5, 0, 1.55, 0.7, 0.84);
  const wheels = [];
  for (const wx of [0.55, -0.45, -1.55, -2.35, -3.2, -4.0, -4.85, -5.65]) {
    wheels.push({ x: wx, y: 0.22, z: 0.42, sx: 0.28, sy: 0.12, sz: 0.28, rx: Math.PI / 2 });
    wheels.push({ x: wx, y: 0.22, z: -0.42, sx: 0.28, sy: 0.12, sz: 0.28, rx: Math.PI / 2 });
  }
  instanced(train, cyl, standard(0x1a1a18, { metalness: 0.4 }), wheels);
  for (const car of [-1.95, -3.6, -5.25]) {
    addMesh(train, box, new THREE.MeshBasicMaterial({ color: 0xffd080 }), car, 0.62, 0.43, 0.7, 0.16, 0.04);
  }
  group.add(train);
  movers.push((t) => {
    train.position.set(((t * 1.35) % 20) - 2, 0, 7.35);
  });
  smokeColumn(group, 1.2, 7.35, movers, 0x8a8480);
  addMesh(group, box, standard(0x4a4038, { metalness: 0.3 }), 9.4, 1.6, 0.4, 0.18, 3.2, 0.18);
  addMesh(group, box, standard(0x6a5a40, { metalness: 0.25 }), 8.4, 3.1, 0.4, 2.2, 0.12, 0.12);
}

function buildModern(group: THREE.Group, movers: Array<(t: number) => void>): void {
  tower(group, -0.4, -2.7, 1.45, 5.4);
  tower(group, 1.6, -3.3, 1.15, 4.0);
  tower(group, 3.8, -2.5, 1.7, 6.8);
  tower(group, 6.2, -3.1, 1.25, 4.6);
  tower(group, 8.2, -2.3, 1.35, 5.2);
  const skyline = [];
  for (let i = 0; i < 9; i++) {
    const h = 2.4 + hash01(60 + i) * 3.4;
    skyline.push({ x: -6.5 + i * 2.15, y: h * 0.5, z: -8.4 - (i % 3) * 0.7, sx: 0.85 + (i % 2) * 0.25, sy: h, sz: 0.8 });
  }
  instanced(group, box, standard(0xffffff, { map: facadeTexture("glass", 17), metalness: 0.38, roughness: 0.32 }), skyline);
  addMesh(group, box, standard(0x3a444c, { metalness: 0.4, roughness: 0.4 }), 3.2, 1.15, 3.55, 1.1, 0.18, 5.4);
  addMesh(group, box, standard(0x8aa0b0, { metalness: 0.5 }), 2.55, 1.55, 3.55, 0.1, 0.7, 5.2);
  addMesh(group, box, standard(0x8aa0b0, { metalness: 0.5 }), 3.85, 1.55, 3.55, 0.1, 0.7, 5.2);
  tank(group, 0.2, 7.15, movers);
  tank(group, 6.1, 7.35, movers);
  jet(group, movers, 0.2);
  jet(group, movers, 0.65);
  addMesh(group, box, standard(0x2a3034, { roughness: 0.7 }), 3.4, 0.06, 7.25, 24, 0.08, 1.7);
  const lamps = [];
  for (let i = 0; i < 6; i++) lamps.push({ x: -2 + i * 2.4, y: 1.1, z: 6.35, sx: 0.08, sy: 2.2, sz: 0.08 });
  instanced(group, cyl, standard(0x8aa0b0, { metalness: 0.5 }), lamps);
  const lampGlow = [];
  for (let i = 0; i < 6; i++) lampGlow.push({ x: -2 + i * 2.4, y: 2.25, z: 6.35, sx: 0.16, sy: 0.1, sz: 0.16 });
  instanced(group, box, new THREE.MeshBasicMaterial({ color: 0xffe6b0 }), lampGlow);
  addMesh(group, box, standard(0xd8c878, { roughness: 0.6 }), 3.4, 0.09, 7.25, 24, 0.02, 0.08);
  const cars = [];
  for (let i = 0; i < 5; i++) cars.push({ x: -3 + i * 3.1, y: 0.28, z: 7.25, sx: 1.15, sy: 0.38, sz: 0.55 });
  instanced(group, box, standard(0x3a5870, { metalness: 0.45, roughness: 0.35 }), cars);
}

function buildFuture(group: THREE.Group, movers: Array<(t: number) => void>): void {
  addMesh(group, cyl, standard(0x2a2650, { metalness: 0.45, roughness: 0.35 }), 3.2, 0.08, -0.2, 7.4, 0.16, 5.2);
  addMesh(group, box, new THREE.MeshBasicMaterial({ color: 0x6ef0ff }), 3.2, 0.18, 2.1, 6.2, 0.04, 0.08);
  addMesh(group, box, standard(0x1a1630, { metalness: 0.4, roughness: 0.4 }), 3.2, 0.05, 7.2, 18, 0.08, 1.4);
  tower(group, 0.2, -2.4, 1.3, 7.2, true);
  tower(group, 3.4, -3.0, 1.1, 5.6, true);
  tower(group, 6.2, -2.2, 1.5, 8.0, true);
  tower(group, -2.4, -3.6, 0.95, 4.8, true);
  tower(group, 8.6, -3.4, 1.05, 6.1, true);
  const pylons = [];
  for (let i = 0; i < 8; i++) {
    pylons.push({ x: -4 + i * 2.1, y: 1.15, z: 6.55, sx: 0.12, sy: 2.3, sz: 0.12 });
  }
  instanced(group, cyl, standard(0x6ef0ff, { emissive: 0x123848, metalness: 0.5, roughness: 0.25 }), pylons);
  const pads = [];
  for (let i = 0; i < 4; i++) {
    pads.push({ x: -1.2 + i * 2.8, y: 2.4 + (i % 2) * 0.7, z: 0.8, sx: 1.6, sy: 0.08, sz: 1.1 });
  }
  instanced(group, box, standard(0x3a3470, { metalness: 0.55, roughness: 0.28, emissive: 0x181040 }), pads);
  addMesh(group, cyl, standard(0x2a2450, { metalness: 0.55, roughness: 0.28, map: facadeTexture("neon", 3) }), 2.0, 3.6, -1.2, 0.55, 7.2, 0.55);
  addMesh(group, cone, standard(0x6a5cff, { metalness: 0.4, emissive: 0x221848, roughness: 0.3 }), 2.0, 7.6, -1.2, 1.2, 1.5, 1.2);
  addMesh(group, box, standard(0x4a4480, { metalness: 0.5, map: facadeTexture("neon", 9) }), 3.6, 1.15, -0.6, 5.4, 2.3, 2.1);
  addMesh(group, box, new THREE.MeshBasicMaterial({ color: 0x6ef0ff }), 3.6, 2.35, 0.48, 5.1, 0.06, 0.06);
  const ring = addMesh(
    group,
    new THREE.TorusGeometry(5.2, 0.18, 10, 48),
    new THREE.MeshStandardMaterial({ color: 0x7a5cff, emissive: 0x3a2080, metalness: 0.65, roughness: 0.22 }),
    3.2,
    8.2,
    -1.4,
  );
  ring.rotation.x = Math.PI / 2.35;
  const ring2 = addMesh(
    group,
    new THREE.TorusGeometry(3.4, 0.08, 8, 36),
    new THREE.MeshStandardMaterial({ color: 0x6ef0ff, emissive: 0x123848, metalness: 0.5, roughness: 0.25 }),
    3.2,
    8.2,
    -1.4,
  );
  ring2.rotation.x = Math.PI / 2.1;
  movers.push((t) => {
    ring.rotation.z = t * 0.16;
    ring2.rotation.z = -t * 0.22;
  });
  addMesh(group, box, new THREE.MeshBasicMaterial({ color: 0x7a5cff }), 3.2, 0.2, -1.6, 8.4, 0.03, 0.08);
  const glow = new THREE.PointLight(0x6ef0ff, 3.2, 22, 2);
  glow.position.set(3.2, 4.6, 0);
  if (sceneLights < 2) {
    sceneLights += 1;
    group.add(glow);
  }
  const shards = [];
  for (let i = 0; i < 12; i++) {
    shards.push({
      x: 3.2 + (hash01(i + 3) - 0.5) * 16,
      y: 1.3 + hash01(i + 9) * 3.2,
      z: (hash01(i + 5) - 0.45) * 8,
      sx: 0.16,
      sy: 0.9 + hash01(i) * 1.3,
      sz: 0.16,
    });
  }
  instanced(group, box, new THREE.MeshStandardMaterial({ color: 0x6ef0ff, emissive: 0x123848, metalness: 0.45 }), shards);
  const craft = new THREE.Group();
  addMesh(craft, box, standard(0x8aa0d0, { metalness: 0.55, emissive: 0x102040 }), 0, 0, 0, 1.4, 0.18, 0.55);
  group.add(craft);
  movers.push((t) => {
    craft.position.set(3.2 + Math.sin(t * 0.3) * 5, 3.4 + Math.sin(t * 0.7) * 0.3, 1.2);
    craft.rotation.y = t * 0.2;
  });
}
