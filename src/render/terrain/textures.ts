/** Loads compressed Age 1 CC0 PBR maps from `/assets/age1/env/`. */

import * as THREE from "three";
import { surfaceNoise } from "./surfaceNoise";

export interface TerrainTextureSet {
  field: THREE.DataTexture;
  grassDiff: THREE.Texture;
  grassNor: THREE.Texture;
  lushDiff: THREE.Texture;
  dirtDiff: THREE.Texture;
  pathDiff: THREE.Texture;
  rockDiff: THREE.Texture;
  rockNor: THREE.Texture;
  mudDiff: THREE.Texture;
  forestDiff: THREE.Texture;
  rockMeshDiff: THREE.Texture;
}

function assetUrl(fileName: string): string {
  const base = typeof import.meta !== "undefined" && import.meta.env?.BASE_URL ? import.meta.env.BASE_URL : "/";
  return `${base}assets/age1/env/${fileName}`;
}

function configure(texture: THREE.Texture, srgb: boolean): THREE.Texture {
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function fallback(color: number, srgb: boolean): THREE.DataTexture {
  // Encode the supplied bytes directly. Normal-map fallbacks are linear data.
  const data = new Uint8Array([color >>> 16, (color >>> 8) & 255, color & 255, 255]);
  const texture = new THREE.DataTexture(data, 1, 1);
  return configure(texture, srgb) as THREE.DataTexture;
}

async function loadOne(loader: THREE.TextureLoader, fileName: string, srgb: boolean, fallbackColor: number): Promise<THREE.Texture> {
  try {
    const texture = await loader.loadAsync(assetUrl(fileName));
    return configure(texture, srgb);
  } catch {
    return fallback(fallbackColor, srgb);
  }
}

export async function loadTerrainTextures(light = false): Promise<TerrainTextureSet> {
  const loader = new THREE.TextureLoader();
  // Skip downloads and decoding for textures unused by the single-pass
  // fallback. The tiny defaults also keep the texture set safe to dispose.
  const detailed = (file: string, srgb: boolean, color: number) =>
    light ? fallback(color, srgb) : loadOne(loader, file, srgb, color);
  const [
    grassDiff,
    grassNor,
    lushDiff,
    dirtDiff,
    pathDiff,
    rockDiff,
    rockNor,
    mudDiff,
    forestDiff,
    rockMeshDiff,
  ] = await Promise.all([
    loadOne(loader, "grass_diff.jpg", true, 0x4f7a38),
    detailed("grass_nor.jpg", false, 0x8080ff),
    detailed("lush_diff.jpg", true, 0x3f6b32),
    detailed("dirt_diff.jpg", true, 0x7a6244),
    loadOne(loader, "path_diff.jpg", true, 0xb08958),
    loadOne(loader, "rock_diff.jpg", true, 0x8a8680),
    detailed("rock_nor.jpg", false, 0x8080ff),
    detailed("mud_diff.jpg", true, 0x5a4634),
    detailed("forest_diff.jpg", true, 0x5a4a32),
    loadOne(loader, "rock_mesh_diff.jpg", true, 0x8d8a84),
  ]);
  return {
    field: surfaceNoise(),
    grassDiff,
    grassNor,
    lushDiff,
    dirtDiff,
    pathDiff,
    rockDiff,
    rockNor,
    mudDiff,
    forestDiff,
    rockMeshDiff,
  };
}

export function makeDataTexture(data: Uint8Array, width: number, height: number, channels: 1 | 4): THREE.DataTexture {
  const format = channels === 1 ? THREE.RedFormat : THREE.RGBAFormat;
  const texture = new THREE.DataTexture(data, width, height, format);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  texture.flipY = false;
  return texture;
}

export function disposeTextureSet(set: TerrainTextureSet): void {
  for (const texture of Object.values(set)) texture.dispose();
}
