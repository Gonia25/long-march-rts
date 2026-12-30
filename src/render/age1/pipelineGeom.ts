/**
 * Load bulk-pipeline GLBs into vertex-colored BufferGeometry for instanced layers.
 * Pipeline COLOR_0 may arrive as 0–255 bytes; this normalizes to 0–1.
 */

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const loader = new GLTFLoader();

function baseUrl(): string {
  return typeof import.meta !== "undefined" && import.meta.env?.BASE_URL ? import.meta.env.BASE_URL : "/";
}

function paintFallback(geo: THREE.BufferGeometry, hex: number): void {
  const count = geo.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color(hex);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
}

function normalizeColors(geo: THREE.BufferGeometry, fallback: number): void {
  const attr = geo.getAttribute("color");
  if (attr === undefined) {
    paintFallback(geo, fallback);
    return;
  }
  let max = 0;
  for (let i = 0; i < attr.count; i++) {
    max = Math.max(max, attr.getX(i), attr.getY(i), attr.getZ(i));
  }
  const scale = max > 1.01 ? 1 / 255 : 1;
  const colors = new Float32Array(attr.count * 3);
  let lum = 0;
  for (let i = 0; i < attr.count; i++) {
    const r = attr.getX(i) * scale;
    const g = attr.getY(i) * scale;
    const b = attr.getZ(i) * scale;
    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;
    lum += (r + g + b) / 3;
  }
  if (attr.count === 0 || lum / attr.count > 0.92) {
    paintFallback(geo, fallback);
    return;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
}

function mergeColored(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vertexCount = 0;
  for (const geo of parts) vertexCount += geo.getAttribute("position").count;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  let offset = 0;
  for (const geo of parts) {
    const pos = geo.getAttribute("position");
    const nrm = geo.getAttribute("normal");
    const col = geo.getAttribute("color");
    for (let i = 0; i < pos.count; i++) {
      const v = offset + i;
      positions[v * 3] = pos.getX(i);
      positions[v * 3 + 1] = pos.getY(i);
      positions[v * 3 + 2] = pos.getZ(i);
      if (nrm !== undefined) {
        normals[v * 3] = nrm.getX(i);
        normals[v * 3 + 1] = nrm.getY(i);
        normals[v * 3 + 2] = nrm.getZ(i);
      } else {
        normals[v * 3 + 1] = 1;
      }
      colors[v * 3] = col.getX(i);
      colors[v * 3 + 1] = col.getY(i);
      colors[v * 3 + 2] = col.getZ(i);
    }
    offset += pos.count;
    geo.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  merged.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(vertexCount * 2), 2));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

export async function loadPipelineGeometry(
  assetId: string,
  lod: "close" | "combat" | "strategic",
  targetHeight: number,
  fallbackColor: number,
): Promise<THREE.BufferGeometry> {
  const url = `${baseUrl()}assets/age1/pipeline/glb/${assetId}_${lod}.glb`;
  const gltf = await loader.loadAsync(url);
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || mesh.geometry === undefined) return;
    const cloned = mesh.geometry.index !== null ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    cloned.applyMatrix4(mesh.matrixWorld);
    normalizeColors(cloned, fallbackColor);
    if (cloned.getAttribute("normal") === undefined) cloned.computeVertexNormals();
    parts.push(cloned);
  });
  if (parts.length === 0) {
    throw new Error(`Pipeline asset ${assetId} has no meshes`);
  }
  const merged = mergeColored(parts);
  merged.computeBoundingBox();
  const box = merged.boundingBox;
  if (box !== null) {
    const height = Math.max(0.001, box.max.y - box.min.y);
    const scale = targetHeight / height;
    merged.translate(0, -box.min.y, 0);
    merged.scale(scale, scale, scale);
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
  }
  if (assetId.startsWith("rock")) {
    const col = merged.getAttribute("color");
    const stone = new THREE.Color(0x7a756c);
    for (let i = 0; i < col.count; i++) {
      col.setXYZ(
        i,
        stone.r * (0.82 + col.getX(i) * 0.28),
        stone.g * (0.82 + col.getY(i) * 0.28),
        stone.b * (0.82 + col.getZ(i) * 0.28),
      );
    }
    col.needsUpdate = true;
  }
  return merged;
}
