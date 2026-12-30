/**
 * Procedural geometry helpers for Era III–IV archetypes.
 * Vertex colors + teamMask match the Wave 1 GraphicRimOutline contract.
 */

import * as THREE from "three";
import type { MeshKit } from "../meshes";
import type { LodTier } from "../types";

export interface MeshPart {
  geometry: THREE.BufferGeometry;
  color: number;
  team?: boolean;
}

function hexToRgb(hex: number): [number, number, number] {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

export function paintGeometry(geometry: THREE.BufferGeometry, color: number, team: boolean): THREE.BufferGeometry {
  const geo = geometry.index !== null ? geometry.toNonIndexed() : geometry;
  const count = geo.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  const masks = new Float32Array(count);
  const [r, g, b] = hexToRgb(color);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;
    masks[i] = team ? 1 : 0;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("teamMask", new THREE.BufferAttribute(masks, 1));
  if (geo.getAttribute("normal") === undefined) geo.computeVertexNormals();
  if (geo.getAttribute("uv") === undefined) {
    geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  return geo;
}

export function mergeParts(parts: readonly MeshPart[]): THREE.BufferGeometry {
  const painted = parts.map((part) => paintGeometry(part.geometry, part.color, part.team === true));
  let vertexCount = 0;
  for (const geo of painted) vertexCount += geo.getAttribute("position").count;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const masks = new Float32Array(vertexCount);
  let offset = 0;
  for (const geo of painted) {
    const pos = geo.getAttribute("position");
    const nrm = geo.getAttribute("normal");
    const col = geo.getAttribute("color");
    const uv = geo.getAttribute("uv");
    const mask = geo.getAttribute("teamMask");
    for (let i = 0; i < pos.count; i++) {
      const v = offset + i;
      positions[v * 3] = pos.getX(i);
      positions[v * 3 + 1] = pos.getY(i);
      positions[v * 3 + 2] = pos.getZ(i);
      normals[v * 3] = nrm.getX(i);
      normals[v * 3 + 1] = nrm.getY(i);
      normals[v * 3 + 2] = nrm.getZ(i);
      colors[v * 3] = col.getX(i);
      colors[v * 3 + 1] = col.getY(i);
      colors[v * 3 + 2] = col.getZ(i);
      uvs[v * 2] = uv.getX(i);
      uvs[v * 2 + 1] = uv.getY(i);
      masks[v] = mask.getX(i);
    }
    offset += pos.count;
    geo.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  merged.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  merged.setAttribute("teamMask", new THREE.BufferAttribute(masks, 1));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

export function box(w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

export function cyl(
  rt: number,
  rb: number,
  h: number,
  x: number,
  y: number,
  z: number,
  seg = 8,
): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.translate(x, y, z);
  return g;
}

export function cone(r: number, h: number, x: number, y: number, z: number, seg = 7): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(r, h, seg);
  g.translate(x, y, z);
  return g;
}

export function sphere(r: number, x: number, y: number, z: number, seg = 8): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2));
  g.translate(x, y, z);
  return g;
}

export function torus(r: number, tube: number, x: number, y: number, z: number, seg = 10): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(r, tube, 6, seg);
  g.rotateX(Math.PI / 2);
  g.translate(x, y, z);
  return g;
}

export function impostorQuad(width: number, height: number, color: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(width, height);
  g.translate(0, height * 0.5, 0);
  return paintGeometry(g, color, true);
}

export function geometryTriangleCount(geometry: THREE.BufferGeometry): number {
  const index = geometry.getIndex();
  if (index !== null) return index.count / 3;
  return geometry.getAttribute("position").count / 3;
}

export function kitFromLod(
  close: THREE.BufferGeometry,
  combat: THREE.BufferGeometry,
  impostorW: number,
  impostorH: number,
  color: number,
): MeshKit {
  return {
    close,
    combat,
    strategic: impostorQuad(impostorW, impostorH, color),
  };
}

export function geometryForTier(kit: MeshKit, tier: LodTier): THREE.BufferGeometry {
  if (tier === "close") return kit.close;
  if (tier === "combat") return kit.combat;
  return kit.strategic;
}

export const PALETTE = {
  skin: 0xc4a07a,
  leather: 0x6b4423,
  wood: 0x7a5230,
  iron: 0x6a7078,
  steel: 0x8e949e,
  brass: 0xc4a05a,
  powder: 0x3a342c,
  navy: 0x2a3a48,
  canvas: 0xc4b19a,
  olive: 0x4a5a32,
  khaki: 0x8a7a52,
  rust: 0x8a4030,
  concrete: 0x8a8680,
  soot: 0x2a2420,
  foam: 0xd8e8f0,
  glass: 0x7aa0b8,
  flame: 0xd46a34,
  copper: 0xd46a34,
} as const;
