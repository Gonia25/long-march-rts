/**
 * Splat-blended Age 1 terrain on MeshLambertMaterial so lights, shadows, fog,
 * and tone mapping stay on Three.js's well-tested path.
 */

import * as THREE from "three";
import type { TerrainTextureSet } from "./textures";

export interface TerrainMaterialHandles {
  material: THREE.MeshLambertMaterial;
  uniforms: {
    uSplat0: THREE.IUniform<THREE.Texture | null>;
    uSplat1: THREE.IUniform<THREE.Texture | null>;
    uHeight: THREE.IUniform<THREE.Texture | null>;
    uMapSize: THREE.IUniform<THREE.Vector2>;
    uTime: THREE.IUniform<number>;
    uTileRepeat: THREE.IUniform<number>;
  };
}

export function createTerrainMaterial(textures: TerrainTextureSet, mapWidth: number, mapHeight: number): TerrainMaterialHandles {
  const uniforms: TerrainMaterialHandles["uniforms"] = {
    uSplat0: { value: null },
    uSplat1: { value: null },
    uHeight: { value: null },
    uMapSize: { value: new THREE.Vector2(mapWidth, mapHeight) },
    uTime: { value: 0 },
    uTileRepeat: { value: 0.42 },
  };

  const material = new THREE.MeshLambertMaterial({
    color: 0xffffff,
  });
  material.customProgramCacheKey = () => "age1-terrain-splat-lambert-v8";
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSplat0 = uniforms.uSplat0;
    shader.uniforms.uSplat1 = uniforms.uSplat1;
    shader.uniforms.uHeight = uniforms.uHeight;
    shader.uniforms.uMapSize = uniforms.uMapSize;
    shader.uniforms.uTileRepeat = uniforms.uTileRepeat;
    shader.uniforms.uGrassDiff = { value: textures.grassDiff };
    shader.uniforms.uLushDiff = { value: textures.lushDiff };
    shader.uniforms.uDirtDiff = { value: textures.dirtDiff };
    shader.uniforms.uPathDiff = { value: textures.pathDiff };
    shader.uniforms.uRockDiff = { value: textures.rockDiff };
    shader.uniforms.uMudDiff = { value: textures.mudDiff };
    shader.uniforms.uForestDiff = { value: textures.forestDiff };

    shader.vertexShader = shader.vertexShader.replace(
      "#include <common>",
      `#include <common>
      uniform sampler2D uHeight;
      uniform vec2 uMapSize;
      varying vec3 vAge1WorldPos;`,
    );
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      vec4 age1World = modelMatrix * vec4(transformed, 1.0);
      vec2 huv = vec2(age1World.x / max(uMapSize.x, 1.0), age1World.z / max(uMapSize.y, 1.0));
      float h = texture2D(uHeight, huv).r;
      transformed.y += (h - 0.42) * 0.55;`,
    );
    shader.vertexShader = shader.vertexShader.replace(
      "#include <project_vertex>",
      `#include <project_vertex>
      vAge1WorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <common>",
      `#include <common>
      uniform sampler2D uSplat0;
      uniform sampler2D uSplat1;
      uniform sampler2D uGrassDiff;
      uniform sampler2D uLushDiff;
      uniform sampler2D uDirtDiff;
      uniform sampler2D uPathDiff;
      uniform sampler2D uRockDiff;
      uniform sampler2D uMudDiff;
      uniform sampler2D uForestDiff;
      uniform vec2 uMapSize;
      uniform float uTileRepeat;
      varying vec3 vAge1WorldPos;`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
      vec2 splatUv = vec2(vAge1WorldPos.x / max(uMapSize.x, 1.0), vAge1WorldPos.z / max(uMapSize.y, 1.0));
      vec4 s0 = texture2D(uSplat0, splatUv);
      vec4 s1 = texture2D(uSplat1, splatUv);
      vec2 tiled = vAge1WorldPos.xz * uTileRepeat;
      float macro = texture2D(uGrassDiff, vAge1WorldPos.xz * 0.045).g;
      float tuft = texture2D(uLushDiff, vAge1WorldPos.xz * 0.31).r;
      vec3 grass = texture2D(uGrassDiff, tiled).rgb * vec3(1.05, 1.55, 0.62) + vec3(0.03, 0.07, 0.015);
      grass *= 0.86 + macro * 0.28 + tuft * 0.16;
      vec3 lush = texture2D(uLushDiff, tiled * 1.05).rgb * vec3(0.95, 1.48, 0.58) + vec3(0.02, 0.06, 0.01);
      vec3 forest = texture2D(uForestDiff, tiled * 0.92).rgb * vec3(0.78, 1.12, 0.62);
      lush = mix(lush, forest, 0.18);
      vec3 dirt = texture2D(uDirtDiff, tiled * 0.9).rgb * vec3(1.12, 1.02, 0.8);
      vec3 path = texture2D(uPathDiff, tiled * 0.82).rgb * vec3(1.28, 1.12, 0.78);
      vec3 rock = texture2D(uRockDiff, tiled * 0.7).rgb;
      vec3 mud = texture2D(uMudDiff, tiled * 0.78).rgb * vec3(1.08, 1.04, 0.88);
      vec3 albedo = grass * s0.r + lush * s0.g + dirt * s0.b + path * s0.a + rock * s1.r + mud * s1.g;
      albedo *= mix(0.92, 1.18, s1.a);
      diffuseColor.rgb = albedo;
      `,
    );
  };

  return { material, uniforms };
}

export function bindSplatTextures(
  handles: TerrainMaterialHandles,
  splat0: THREE.Texture,
  splat1: THREE.Texture,
  height: THREE.Texture,
  mapWidth: number,
  mapHeight: number,
): void {
  handles.uniforms.uSplat0.value = splat0;
  handles.uniforms.uSplat1.value = splat1;
  handles.uniforms.uHeight.value = height;
  handles.uniforms.uMapSize.value.set(mapWidth, mapHeight);
  handles.material.needsUpdate = true;
}
