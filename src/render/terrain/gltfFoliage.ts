/**
 * Loads restyled Quaternius CC0 tree/stump GLBs into instanced foliage kits.
 * Falls back to procedural kits when fetch/parse fails (tests, missing files).
 */

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { SimplifyModifier } from "three/examples/jsm/modifiers/SimplifyModifier.js";
import {
  buildLeafyTreeKit,
  buildPineTreeKit,
  type FoliageKit,
} from "./foliage";
import { loadPipelineGeometry } from "../age1/pipelineGeom";

const WOOD = new THREE.Color(0x7a5230);
const LIGHT_WOOD = new THREE.Color(0xa07848);
const LEAF = new THREE.Color(0x7dcc52);
const LEAF_DARK = new THREE.Color(0x4a9a38);
const PINE = new THREE.Color(0x4a9a4c);
const PINE_DARK = new THREE.Color(0x347838);

function assetUrl(fileName: string): string {
  const base = typeof import.meta !== "undefined" && import.meta.env?.BASE_URL ? import.meta.env.BASE_URL : "/";
  return `${base}assets/age1/env/nature/${fileName}`;
}

function restyleColor(materialName: string, pine: boolean): THREE.Color {
  const name = materialName.toLowerCase();
  if (name.includes("lightwood") || name.includes("light")) return LIGHT_WOOD;
  if (name.includes("wood") || name.includes("bark")) return WOOD;
  if (name.includes("dark")) return pine ? PINE_DARK : LEAF_DARK;
  return pine ? PINE : LEAF;
}

function paintGeometry(geometry: THREE.BufferGeometry, color: THREE.Color): THREE.BufferGeometry {
  const geo = geometry.index !== null ? geometry.toNonIndexed() : geometry;
  const count = geo.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  if (geo.getAttribute("normal") === undefined) geo.computeVertexNormals();
  if (geo.getAttribute("uv") === undefined) {
    geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  return geo;
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vertexCount = 0;
  for (const geo of parts) vertexCount += geo.getAttribute("position").count;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  let offset = 0;
  for (const geo of parts) {
    const pos = geo.getAttribute("position");
    const nrm = geo.getAttribute("normal");
    const col = geo.getAttribute("color");
    const uv = geo.getAttribute("uv");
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
      if (col !== undefined) {
        colors[v * 3] = col.getX(i);
        colors[v * 3 + 1] = col.getY(i);
        colors[v * 3 + 2] = col.getZ(i);
      } else {
        colors[v * 3] = LEAF.r;
        colors[v * 3 + 1] = LEAF.g;
        colors[v * 3 + 2] = LEAF.b;
      }
      if (uv !== undefined) {
        uvs[v * 2] = uv.getX(i);
        uvs[v * 2 + 1] = uv.getY(i);
      }
    }
    offset += pos.count;
    geo.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  merged.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function extractGeometry(root: THREE.Object3D, pine: boolean): THREE.BufferGeometry {
  root.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || mesh.geometry === undefined) return;
    const cloned = mesh.geometry.clone();
    cloned.applyMatrix4(mesh.matrixWorld);
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const name = material?.name ?? "";
    parts.push(paintGeometry(cloned, restyleColor(name, pine)));
  });
  if (parts.length === 0) {
    const fallback = new THREE.SphereGeometry(0.4, 6, 4);
    return paintGeometry(fallback, pine ? PINE : LEAF);
  }
  return merge(parts);
}

function shadeCanopy(geometry: THREE.BufferGeometry, pine: boolean): THREE.BufferGeometry {
  const pos = geometry.getAttribute("position");
  const col = geometry.getAttribute("color");
  if (pos === undefined || col === undefined) return geometry;
  geometry.computeBoundingBox();
  const minY = geometry.boundingBox?.min.y ?? 0;
  const maxY = geometry.boundingBox?.max.y ?? 1;
  const span = Math.max(0.001, maxY - minY);
  const dark = pine ? PINE_DARK : LEAF_DARK;
  const lit = pine ? new THREE.Color(0x6bb85a) : new THREE.Color(0x9ad45e);
  for (let i = 0; i < pos.count; i++) {
    const yn = (pos.getY(i) - minY) / span;
    if (yn < 0.28) continue;
    const t = Math.min(1, (yn - 0.28) / 0.72);
    const src = t > 0.62 ? lit : dark;
    const mix = 0.35 + t * 0.4;
    col.setXYZ(
      i,
      col.getX(i) * (1 - mix) + src.r * mix,
      col.getY(i) * (1 - mix) + src.g * mix,
      col.getZ(i) * (1 - mix) + src.b * mix,
    );
  }
  col.needsUpdate = true;
  return geometry;
}

function normalizeTree(geometry: THREE.BufferGeometry, targetHeight: number): THREE.BufferGeometry {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (box === null) return geometry;
  const height = Math.max(0.001, box.max.y - box.min.y);
  const scale = targetHeight / height;
  geometry.translate(0, -box.min.y, 0);
  geometry.scale(scale, scale, scale);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function billboard(width: number, height: number, color: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(width, height);
  g.translate(0, height * 0.5, 0);
  return paintGeometry(g, new THREE.Color(color));
}

async function simplifyCombat(geometry: THREE.BufferGeometry, keepRatio: number): Promise<THREE.BufferGeometry> {
  const verts = geometry.getAttribute("position").count;
  const remove = Math.max(0, Math.floor(verts * (1 - keepRatio)));
  if (remove < 8) return geometry.clone();
  try {
    const modifier = new SimplifyModifier();
    const simplified = await modifier.modify(geometry.clone(), remove);
    if (simplified.getAttribute("color") === undefined) {
      const src = geometry.getAttribute("color");
      const dstCount = simplified.getAttribute("position").count;
      const colors = new Float32Array(dstCount * 3);
      for (let i = 0; i < dstCount; i++) {
        const s = Math.min(src.count - 1, Math.floor((i / Math.max(1, dstCount - 1)) * (src.count - 1)));
        colors[i * 3] = src.getX(s);
        colors[i * 3 + 1] = src.getY(s);
        colors[i * 3 + 2] = src.getZ(s);
      }
      simplified.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    }
    if (simplified.getAttribute("normal") === undefined) simplified.computeVertexNormals();
    simplified.computeBoundingBox();
    simplified.computeBoundingSphere();
    return simplified;
  } catch {
    return geometry.clone();
  }
}

async function loadGeometry(loader: GLTFLoader, fileName: string, pine: boolean, height: number): Promise<THREE.BufferGeometry> {
  const gltf = await loader.loadAsync(assetUrl(fileName));
  return shadeCanopy(normalizeTree(extractGeometry(gltf.scene, pine), height), pine);
}

export async function loadLeafyTreeKit(): Promise<FoliageKit> {
  try {
    const loader = new GLTFLoader();
    let close: THREE.BufferGeometry;
    try {
      close = await loadGeometry(loader, "CommonTree_3.glb", false, 3.05);
    } catch {
      close = await loadPipelineGeometry("tree_oak", "close", 3.05, 0x3f7a30);
    }
    const combat = await simplifyCombat(close, 0.28);
    return { close, combat, strategic: billboard(1.95, 2.75, 0x3f7a30) };
  } catch {
    try {
      const close = await loadPipelineGeometry("tree_oak", "close", 3.05, 0x3f7a30);
      return { close, combat: close.clone(), strategic: billboard(1.95, 2.75, 0x3f7a30) };
    } catch {
      return buildLeafyTreeKit();
    }
  }
}

export async function loadOakTreeKit(): Promise<FoliageKit> {
  const kit = buildLeafyTreeKit();
  return kit;
}

export async function loadPineTreeKit(): Promise<FoliageKit> {
  try {
    const loader = new GLTFLoader();
    let close: THREE.BufferGeometry;
    try {
      close = await loadGeometry(loader, "PineTree_1.glb", true, 3.35);
    } catch {
      close = await loadPipelineGeometry("tree_conifer_quaternius", "close", 3.05, 0x2f6234);
    }
    const combat = await simplifyCombat(close, 0.26);
    return { close, combat, strategic: billboard(1.55, 3.05, 0x244e2c) };
  } catch {
    try {
      const close = await loadPipelineGeometry("tree_pine", "close", 3.05, 0x2f6234);
      return { close, combat: close.clone(), strategic: billboard(1.55, 3.05, 0x244e2c) };
    } catch {
      return buildPineTreeKit();
    }
  }
}

export function buildStumpKit(): FoliageKit {
  const close = merge([
    paintGeometry(new THREE.CylinderGeometry(0.16, 0.2, 0.28, 7).translate(0, 0.14, 0), WOOD),
    paintGeometry(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 7).translate(0, 0.29, 0), LIGHT_WOOD),
  ]);
  return { close, combat: close.clone(), strategic: billboard(0.4, 0.32, 0x7a5230) };
}

export async function loadStumpKit(): Promise<FoliageKit> {
  try {
    const loader = new GLTFLoader();
    const close = await loadGeometry(loader, "TreeStump.glb", false, 0.38);
    return { close, combat: close.clone(), strategic: billboard(0.42, 0.34, 0x7a5230) };
  } catch {
    try {
      const close = await loadPipelineGeometry("stump_round", "close", 0.38, 0x7a5230);
      return { close, combat: close.clone(), strategic: billboard(0.42, 0.34, 0x7a5230) };
    } catch {
      return buildStumpKit();
    }
  }
}
