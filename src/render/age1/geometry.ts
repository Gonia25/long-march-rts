/**
 * Procedural geometry helpers for Age 1 Hearth buildings.
 * Parts keep atlas UVs, vertex colors, and a teamMask for shader tinting.
 */

import * as THREE from "three";
import type { MeshKit } from "../meshes";
import { atlasRect, type Age1AtlasTile } from "./atlas";

export interface Age1Part {
  geometry: THREE.BufferGeometry;
  tile: Age1AtlasTile;
  color?: number;
  team?: boolean;
}

export type Age1Detail = "close" | "combat";

function hexToRgb(hex: number): [number, number, number] {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

export function segs(detail: Age1Detail, close: number, combat: number): number {
  return detail === "close" ? close : combat;
}

export function remapUvToAtlas(geometry: THREE.BufferGeometry, tile: Age1AtlasTile): void {
  const uv = geometry.getAttribute("uv");
  if (uv === undefined) return;
  const rect = atlasRect(tile);
  const du = rect.u1 - rect.u0;
  const dv = rect.v1 - rect.v0;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, rect.u0 + Math.max(0, Math.min(1,u)) * du, rect.v0 + Math.max(0, Math.min(1,v)) * dv);
  }
  uv.needsUpdate = true;
}

function paintPart(part: Age1Part): THREE.BufferGeometry {
  const source = part.geometry;
  const geo = source.index !== null ? source.toNonIndexed() : source;
  if (geo.getAttribute("uv") === undefined) {
    const count = geo.getAttribute("position").count;
    geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  remapUvToAtlas(geo, part.tile);
  const count = geo.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  const masks = new Float32Array(count);
  const [r, g, b] = hexToRgb(part.color ?? 0xffffff);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;
    masks[i] = part.team === true ? 1 : 0;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("teamMask", new THREE.BufferAttribute(masks, 1));
  if (geo.getAttribute("normal") === undefined) geo.computeVertexNormals();
  return geo;
}

export function mergeAge1Parts(parts: readonly Age1Part[]): THREE.BufferGeometry {
  const painted = parts.map(paintPart);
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

export function box(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx !== 0 || ry !== 0 || rz !== 0) g.rotateX(rx).rotateY(ry).rotateZ(rz);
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
  seg: number,
  rx = 0,
  rz = 0,
): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rt, rb, h, Math.max(3, seg));
  if (rx !== 0) g.rotateX(rx);
  if (rz !== 0) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

export function cone(
  r: number,
  h: number,
  x: number,
  y: number,
  z: number,
  seg: number,
): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(r, h, Math.max(3, seg));
  g.translate(x, y, z);
  return g;
}

export function sphere(r: number, x: number, y: number, z: number, seg: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, Math.max(4, seg), Math.max(3, seg - 2));
  g.translate(x, y, z);
  return g;
}

export function torus(
  radius: number,
  tube: number,
  x: number,
  y: number,
  z: number,
  radial: number,
  tubular: number,
): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(radius, tube, Math.max(4, radial), Math.max(6, tubular));
  g.rotateX(Math.PI / 2);
  g.translate(x, y, z);
  return g;
}

function impostorQuad(width: number, height: number, tile: Age1AtlasTile): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(width, height);
  g.translate(0, height * 0.5, 0);
  return mergeAge1Parts([{ geometry: g, tile, team: true }]);
}

export function kitFromBuilders(
  build: (detail: Age1Detail) => Age1Part[],
  impostorW: number,
  impostorH: number,
  impostorTile: Age1AtlasTile,
): MeshKit {
  return {
    close: mergeAge1Parts(build("close")),
    combat: mergeAge1Parts(build("combat")),
    strategic: impostorQuad(impostorW, impostorH, impostorTile),
  };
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
