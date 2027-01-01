/**
 * Procedural geometry helpers for Age 1 Hearth buildings.
 * Parts keep atlas UVs, vertex colors, and a teamMask for shader tinting.
 */

import * as THREE from "three";
import type { MeshKit } from "../meshes";
import { shelter } from "./shelter";
import { atlasRect, craftRect, type Age1AtlasTile } from "./atlas";

export interface Age1Part {
  geometry: THREE.BufferGeometry;
  tile: Age1AtlasTile;
  color?: number;
  team?: boolean;
  hanging?: "pinned" | "free";
}

export type Age1Detail = "close" | "combat";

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

/** Keep the rings, posts and folded cloth indexed all the way to instancing.
 * All parts use the same layout. Copy each source vertex once, preserving
 * flat-shaded edges and UV seams, without a temporary expanded mesh. */
export function mergeAge1Parts(parts: readonly Age1Part[], structure = false): THREE.BufferGeometry {
  let vertices = 0, indices = 0;
  for (const {geometry} of parts) {
    const count = geometry.getAttribute("position").count;
    vertices += count;
    indices += geometry.index?.count ?? count;
  }
  const positions = new Float32Array(vertices * 3);
  const normals = new Int16Array(vertices * 3);
  const colors = new Uint8Array(vertices * 3);
  const masks = new Uint8Array(vertices);
  const finish = new Uint8Array(vertices * 2);
  const fallback = new Uint16Array(vertices * 2);
  const natural = new Uint16Array(vertices * 2);
  const faces = vertices < 65535 ? new Uint16Array(indices) : new Uint32Array(indices);
  let offset = 0, cursor = 0;
  for (const {geometry, tile, team, hanging, color = 0xffffff} of parts) {
    if (!geometry.hasAttribute("normal")) geometry.computeVertexNormals();
    const pos = geometry.getAttribute("position"), nrm = geometry.getAttribute("normal");
    const uv = geometry.getAttribute("uv");
    const a = atlasRect(tile), c = craftRect(tile,structure);
    const r = (color >> 16) & 255, g = (color >> 8) & 255, b = color & 255;
    const index = geometry.index;
    if (index) {
      for (let i = 0; i < index.count; i++) faces[cursor++] = offset + index.getX(i);
    } else {
      for (let i = 0; i < pos.count; i++) faces[cursor++] = offset + i;
    }
    for (let i = 0; i < pos.count; i++) {
      const j = offset + i;
      const u = uv ? Math.min(1, Math.max(0, uv.getX(i))) : 0;
      const v = uv ? Math.min(1, Math.max(0, uv.getY(i))) : 0;
      positions[j*3] = pos.getX(i);
      positions[j*3+1] = pos.getY(i);
      positions[j*3+2] = pos.getZ(i);
      normals[j*3] = Math.round(nrm.getX(i)*32767);
      normals[j*3+1] = Math.round(nrm.getY(i)*32767);
      normals[j*3+2] = Math.round(nrm.getZ(i)*32767);
      colors[j*3] = r;
      colors[j*3+1] = g;
      colors[j*3+2] = b;
      // Zero and full dye are the only original Hearth mask values.
      // The first two unused codes mark small, undyed hanging props.
      masks[j] = team ? 255 : hanging==="pinned" ? 1 : hanging==="free" ? 2 : 0;
      finish[j*2] = tile;
      finish[j*2+1] = 255;
      fallback[j*2] = Math.round((a.u0 + u*(a.u1-a.u0))*65535);
      fallback[j*2+1] = Math.round((a.v0 + v*(a.v1-a.v0))*65535);
      natural[j*2] = Math.round((c.u0 + u*(c.u1-c.u0))*65535);
      natural[j*2+1] = Math.round((c.v0 + v*(c.v1-c.v0))*65535);
    }
    offset += pos.count;
    geometry.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setIndex(new THREE.BufferAttribute(faces, 1));
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3, true));
  merged.setAttribute("color", new THREE.BufferAttribute(colors, 3, true));
  merged.setAttribute("uv", new THREE.BufferAttribute(fallback, 2, true));
  merged.setAttribute("craftUv", new THREE.BufferAttribute(natural, 2, true));
  merged.setAttribute("finish", new THREE.BufferAttribute(finish,2));
  merged.setAttribute("teamMask", new THREE.BufferAttribute(masks, 1, true));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  if (structure) shelter(merged,finish);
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

/** End grain on an open beam. CylinderGeometry starts at +Z, whereas
 * CircleGeometry starts at +X. Match the exact rim even on three- and
 * five-sided timbers, without an extra centre vertex or hidden inner cap. */
export function cutFace(radius: number, sides: number): THREE.BufferGeometry {
  const points: number[] = [], uv: number[] = [], faces: number[] = [];
  for(let i=0;i<sides;i++) {
    const a=i*2*Math.PI/sides, x=Math.sin(a), z=Math.cos(a);
    points.push(x*radius,0,z*radius);
    uv.push(.5+x*.5,.5+z*.5);
    if(i>1) faces.push(0,i-1,i);
  }
  const face=new THREE.BufferGeometry();
  face.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
  face.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  face.setIndex(faces);
  face.computeVertexNormals();
  return face;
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
  structure = false,
): MeshKit {
  return {
    close: mergeAge1Parts(build("close"),structure),
    combat: mergeAge1Parts(build("combat"),structure),
    strategic: impostorQuad(impostorW, impostorH, impostorTile),
  };
}

/** Only structures use the deeply hewn posts and coarse rawhide knots. */
export function structureKit(
  build: (detail: Age1Detail) => Age1Part[], w:number, h:number, tile:Age1AtlasTile,
): MeshKit {
  return kitFromBuilders(build,w,h,tile,true);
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
