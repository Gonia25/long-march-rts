/** Loads compressed Age 1 CC0 PBR maps from `/assets/age1/env/`. */

import * as THREE from "three";

export interface TerrainTextureSet {
  grassDiff: THREE.Texture;
  grassNor: THREE.Texture;
  lushDiff: THREE.Texture;
  lushNor: THREE.Texture;
  dirtDiff: THREE.Texture;
  dirtNor: THREE.Texture;
  pathDiff: THREE.Texture;
  pathNor: THREE.Texture;
  rockDiff: THREE.Texture;
  rockNor: THREE.Texture;
  mudDiff: THREE.Texture;
  mudNor: THREE.Texture;
  forestDiff: THREE.Texture;
  barkDiff: THREE.Texture;
  pineBarkDiff: THREE.Texture;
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
  const c = new THREE.Color(color);
  const data = new Uint8Array([Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255), 255]);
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

export async function loadTerrainTextures(): Promise<TerrainTextureSet> {
  const loader = new THREE.TextureLoader();
  const [
    grassDiff,
    grassNor,
    lushDiff,
    lushNor,
    dirtDiff,
    dirtNor,
    pathDiff,
    pathNor,
    rockDiff,
    rockNor,
    mudDiff,
    mudNor,
    forestDiff,
    barkDiff,
    pineBarkDiff,
    rockMeshDiff,
  ] = await Promise.all([
    loadOne(loader, "grass_diff.jpg", true, 0x4f7a38),
    loadOne(loader, "grass_nor.jpg", false, 0x8080ff),
    loadOne(loader, "lush_diff.jpg", true, 0x3f6b32),
    loadOne(loader, "lush_nor.jpg", false, 0x8080ff),
    loadOne(loader, "dirt_diff.jpg", true, 0x7a6244),
    loadOne(loader, "dirt_nor.jpg", false, 0x8080ff),
    loadOne(loader, "path_diff.jpg", true, 0xb08958),
    loadOne(loader, "path_nor.jpg", false, 0x8080ff),
    loadOne(loader, "rock_diff.jpg", true, 0x8a8680),
    loadOne(loader, "rock_nor.jpg", false, 0x8080ff),
    loadOne(loader, "mud_diff.jpg", true, 0x5a4634),
    loadOne(loader, "mud_nor.jpg", false, 0x8080ff),
    loadOne(loader, "forest_diff.jpg", true, 0x5a4a32),
    loadOne(loader, "bark_diff.jpg", true, 0x6b5340),
    loadOne(loader, "pine_bark_diff.jpg", true, 0x5a3a28),
    loadOne(loader, "rock_mesh_diff.jpg", true, 0x8d8a84),
  ]);
  return {
    grassDiff,
    grassNor,
    lushDiff,
    lushNor,
    dirtDiff,
    dirtNor,
    pathDiff,
    pathNor,
    rockDiff,
    rockNor,
    mudDiff,
    mudNor,
    forestDiff,
    barkDiff,
    pineBarkDiff,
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
