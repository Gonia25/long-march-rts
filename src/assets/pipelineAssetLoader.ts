/**
 * Runtime loader for bulk pipeline glTF assets (manifest-driven).
 * Keeps placement logic out of era render layers so builders can drop props in-scene.
 */

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";

export type PipelineLod = "close" | "combat" | "strategic";

export interface PipelineAssetPlacement {
  groundOffset: number;
  defaultScale: number;
  castShadow: boolean;
}

export interface PipelineAssetRecord {
  id: string;
  category: string;
  tags: string[];
  license: string;
  sourceUrl: string;
  lods: Record<PipelineLod, string>;
  triangles: Record<PipelineLod, number>;
  placement: PipelineAssetPlacement;
}

export interface PipelineManifest {
  schema: number;
  era: string;
  generatedAt: string;
  styleRef: string;
  preview?: string;
  assets: PipelineAssetRecord[];
}

export interface PlacedPipelineAsset {
  id: string;
  lod: PipelineLod;
  root: THREE.Group;
  record: PipelineAssetRecord;
}

const loader = new GLTFLoader();
const gltfCache = new Map<string, Promise<GLTF>>();

function loadGltf(url: string): Promise<GLTF> {
  const hit = gltfCache.get(url);
  if (hit) return hit;
  const pending = loader.loadAsync(url);
  gltfCache.set(url, pending);
  return pending;
}

/** Fetches `manifest.json` for an era under `/assets/<era>/pipeline/`. */
export async function loadPipelineManifest(baseUrl: string, eraFolder = "age1"): Promise<PipelineManifest> {
  const url = `${baseUrl}assets/${eraFolder}/pipeline/manifest.json`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Pipeline manifest missing: ${url} (${res.status})`);
  }
  return (await res.json()) as PipelineManifest;
}

export function findPipelineAsset(manifest: PipelineManifest, id: string): PipelineAssetRecord | undefined {
  return manifest.assets.find((a) => a.id === id);
}

function applyTeamMaskAttribute(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const geo = obj.geometry as THREE.BufferGeometry;
    const src = geo.getAttribute("_TEAMMASK") as THREE.BufferAttribute | undefined;
    if (!src) return;
    geo.setAttribute("teamMask", new THREE.BufferAttribute(src.array.slice(0), 1));
  });
}

/** Loads one manifest entry at the requested LOD and returns a cloned scene root. */
export async function loadPipelineAsset(
  baseUrl: string,
  record: PipelineAssetRecord,
  lod: PipelineLod = "close",
): Promise<THREE.Group> {
  const rel = record.lods[lod];
  const gltf = await loadGltf(`${baseUrl}${rel}`);
  const root = gltf.scene.clone(true);
  applyTeamMaskAttribute(root);
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = record.placement.castShadow;
    obj.receiveShadow = true;
    const mat = obj.material;
    if (mat instanceof THREE.MeshStandardMaterial) {
      mat.vertexColors = true;
      mat.metalness = 0;
      mat.roughness = 0.88;
    }
  });
  return root;
}

export interface PlacePipelineAssetOptions {
  lod?: PipelineLod;
  position?: THREE.Vector3Like;
  rotationY?: number;
  scale?: number;
  teamColor?: THREE.ColorRepresentation;
}

/** Loads and parents a pipeline asset for quick scene composition (editor / scenarios). */
export async function placePipelineAsset(
  baseUrl: string,
  manifest: PipelineManifest,
  id: string,
  parent: THREE.Object3D,
  options: PlacePipelineAssetOptions = {},
): Promise<PlacedPipelineAsset | null> {
  const record = findPipelineAsset(manifest, id);
  if (!record) return null;
  const lod = options.lod ?? "close";
  const root = await loadPipelineAsset(baseUrl, record, lod);
  const scale = (options.scale ?? 1) * record.placement.defaultScale;
  root.position.set(
    options.position?.x ?? 0,
    (options.position?.y ?? 0) + record.placement.groundOffset,
    options.position?.z ?? 0,
  );
  if (options.rotationY !== undefined) root.rotation.y = options.rotationY;
  root.scale.setScalar(scale);
  if (options.teamColor !== undefined) {
    const color = new THREE.Color(options.teamColor);
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const geo = obj.geometry as THREE.BufferGeometry;
      const teamMask = geo.getAttribute("teamMask") as THREE.BufferAttribute | undefined;
      const col = geo.getAttribute("color") as THREE.BufferAttribute | undefined;
      if (!teamMask || !col) return;
      for (let i = 0; i < teamMask.count; i++) {
        if (teamMask.getX(i) < 0.5) continue;
        col.setXYZ(i, color.r, color.g, color.b);
      }
      col.needsUpdate = true;
    });
  }
  parent.add(root);
  return { id, lod, root, record };
}