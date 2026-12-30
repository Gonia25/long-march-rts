/**
 * Shared procedural geometry helpers for Era II meshes.
 * Vertex colors + teamMask keep kits glTF-ready and compatible with
 * GraphicRimOutline / StealthTranslucent instancing.
 */

import * as THREE from "three";
import type { MeshKit } from "../meshes";
import type { LodTier } from "../types";

export interface MeshPart {
  geometry: THREE.BufferGeometry;
  color: number;
  team?: boolean;
}

export type MeshDetail = "close" | "combat";

export function hexToRgb(hex: number): [number, number, number] {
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
  seg = 7,
): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.translate(x, y, z);
  return g;
}

export function cone(r: number, h: number, x: number, y: number, z: number, seg = 6): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(r, h, seg);
  g.translate(x, y, z);
  return g;
}

export function sphere(r: number, x: number, y: number, z: number, seg = 7): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2));
  g.translate(x, y, z);
  return g;
}

export function torus(
  radius: number,
  tube: number,
  x: number,
  y: number,
  z: number,
  radial = 8,
  tubular = 12,
): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(radius, tube, radial, tubular);
  g.rotateX(Math.PI / 2);
  g.translate(x, y, z);
  return g;
}

export function ringBand(inner: number, outer: number, y: number, segments = 24): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(inner, outer, segments);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return g;
}

export function segs(detail: MeshDetail, close: number, combat: number): number {
  return detail === "close" ? close : combat;
}

export function impostorQuad(width: number, height: number, color: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(width, height);
  g.translate(0, height * 0.5, 0);
  return paintGeometry(g, color, true);
}

export function kitFromBuilders(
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

export function geometryForLod(kit: MeshKit, tier: LodTier): THREE.BufferGeometry {
  if (tier === "close") return kit.close;
  if (tier === "combat") return kit.combat;
  return kit.strategic;
}

export function triangleCount(geometry: THREE.BufferGeometry): number {
  const index = geometry.getIndex();
  if (index !== null) return index.count / 3;
  return geometry.getAttribute("position").count / 3;
}

export function teamMaskCoverage(geometry: THREE.BufferGeometry): number {
  const mask = geometry.getAttribute("teamMask");
  if (mask === undefined) return 0;
  let painted = 0;
  for (let i = 0; i < mask.count; i++) {
    if (mask.getX(i) >= 0.5) painted += 1;
  }
  return mask.count === 0 ? 0 : painted / mask.count;
}
