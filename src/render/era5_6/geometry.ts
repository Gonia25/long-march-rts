/**
 * Procedural Three.js geometry helpers for Era V–VI InstancedMesh kits.
 * Vertex colors + teamMask feed the Wave 1 GraphicRimOutline shader.
 */

import * as THREE from "three";
import {
  TEAM_COLOR_COVERAGE_MAX,
  TEAM_COLOR_COVERAGE_MIN,
  TEAM_COLOR_COVERAGE_TARGET,
} from "../teamColors";
import type { ArchetypeKit } from "./types";

export interface MeshPart {
  geometry: THREE.BufferGeometry;
  color: number;
  team?: boolean;
}

export type DetailLevel = "close" | "combat";

function hexToRgb(hex: number): [number, number, number] {
  return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

export function paintGeometry(
  geometry: THREE.BufferGeometry,
  color: number,
  team: boolean,
): THREE.BufferGeometry {
  const geo = geometry.index !== null ? geometry.toNonIndexed() : geometry;
  const position = geo.getAttribute("position");
  const count = position.count;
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
  rx = 0,
): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(r, h, Math.max(3, seg));
  if (rx !== 0) g.rotateX(rx);
  g.translate(x, y, z);
  return g;
}

export function sphere(
  r: number,
  x: number,
  y: number,
  z: number,
  seg: number,
): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, Math.max(4, seg), Math.max(3, seg - 2));
  g.translate(x, y, z);
  return g;
}

export function octa(r: number, x: number, y: number, z: number): THREE.BufferGeometry {
  const g = new THREE.OctahedronGeometry(r, 0);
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
  rx = Math.PI / 2,
): THREE.BufferGeometry {
  const g = new THREE.TorusGeometry(radius, tube, Math.max(4, radial), Math.max(6, tubular));
  g.rotateX(rx);
  g.translate(x, y, z);
  return g;
}

/** Angular sci-fi wedge / chisel, pointing +Z. */
export function wedge(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
): THREE.BufferGeometry {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const hd = d * 0.5;
  const positions = new Float32Array([
    -hw, -hh, -hd, hw, -hh, -hd, 0, -hh, hd,
    -hw, hh, -hd, 0, hh, hd, hw, hh, -hd,
    -hw, -hh, -hd, 0, -hh, hd, -hw, hh, -hd,
    -hw, hh, -hd, 0, -hh, hd, 0, hh, hd,
    hw, -hh, -hd, hw, hh, -hd, 0, -hh, hd,
    0, -hh, hd, hw, hh, -hd, 0, hh, hd,
    -hw, -hh, -hd, -hw, hh, -hd, hw, -hh, -hd,
    hw, -hh, -hd, -hw, hh, -hd, hw, hh, -hd,
  ]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  g.computeVertexNormals();
  g.translate(x, y, z);
  return g;
}

export function segs(detail: DetailLevel, close: number, combat: number): number {
  return detail === "close" ? close : combat;
}

export function lift(geometry: THREE.BufferGeometry, y: number): THREE.BufferGeometry {
  geometry.translate(0, y, 0);
  return geometry;
}

export function scaleMesh(geometry: THREE.BufferGeometry, s: number): THREE.BufferGeometry {
  geometry.scale(s, s, s);
  return geometry;
}

export function geometryTriangleCount(geometry: THREE.BufferGeometry): number {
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

/**
 * Nudge vertex teamMask so close/combat silhouettes land in the GDD 15–22%
 * team-color coverage band. Strategic impostors stay fully team-tinted.
 */
export function fitTeamCoverage(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const mask = geometry.getAttribute("teamMask");
  const position = geometry.getAttribute("position");
  if (mask === undefined || position.count === 0) return geometry;
  const coverage = teamMaskCoverage(geometry);
  if (coverage >= TEAM_COLOR_COVERAGE_MIN && coverage <= TEAM_COLOR_COVERAGE_MAX) {
    return geometry;
  }
  const targetCount = Math.round(position.count * TEAM_COLOR_COVERAGE_TARGET);
  const ranked: { i: number; score: number }[] = [];
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const x = position.getX(i);
    ranked.push({ i, score: y * 2 + Math.abs(x) });
  }
  ranked.sort((a, b) => b.score - a.score);
  for (let i = 0; i < mask.count; i++) mask.setX(i, 0);
  for (let n = 0; n < targetCount && n < ranked.length; n++) {
    const entry = ranked[n];
    if (entry !== undefined) mask.setX(entry.i, 1);
  }
  mask.needsUpdate = true;
  return geometry;
}

export function impostorQuad(width: number, height: number, color: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(width, height);
  g.translate(0, height * 0.5, 0);
  return paintGeometry(g, color, true);
}

export function kitFromGeometries(
  close: THREE.BufferGeometry,
  combat: THREE.BufferGeometry,
  impostorW: number,
  impostorH: number,
  color: number,
): ArchetypeKit {
  return {
    close: fitTeamCoverage(close),
    combat: fitTeamCoverage(combat),
    strategic: impostorQuad(impostorW, impostorH, color),
  };
}

export function kitFromBuilders(
  build: (detail: DetailLevel) => THREE.BufferGeometry,
  impostorW: number,
  impostorH: number,
  color: number,
): ArchetypeKit {
  return kitFromGeometries(build("close"), build("combat"), impostorW, impostorH, color);
}

export function hasInstancingAttributes(geometry: THREE.BufferGeometry): boolean {
  return (
    geometry.getAttribute("position") !== undefined &&
    geometry.getAttribute("normal") !== undefined &&
    geometry.getAttribute("color") !== undefined &&
    geometry.getAttribute("uv") !== undefined &&
    geometry.getAttribute("teamMask") !== undefined
  );
}

export function parseFootprint(footprint: string): { w: number; h: number } {
  const match = /^(\d+)x(\d+)$/.exec(footprint);
  if (match === null || match[1] === undefined || match[2] === undefined) {
    throw new Error(`Invalid building footprint: ${footprint}`);
  }
  return { w: Number(match[1]), h: Number(match[2]) };
}

/** Presentation scale from data `pop` so heavier chassis read larger on the map. */
export function visualScaleFromPop(pop: number): number {
  const clamped = Math.max(1, pop);
  return 0.78 + clamped * 0.11;
}
