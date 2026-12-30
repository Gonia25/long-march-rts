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
      // Habitat mottling, compressed footpaths and fine stone chips in world space.
      vec2 ground = vAge1WorldPos.xz;
      vec2 skew = mat2(.81,.59,-.59,.81)*ground;
      vec3 meadow = texture2D(uGrassDiff, ground*.090,-.85).rgb;
      vec3 leaf = texture2D(uLushDiff, skew*.142,-.85).rgb;
      vec3 grit = texture2D(uRockDiff, ground*.117,-.7).rgb;
      vec3 dry = texture2D(uDirtDiff, skew*.123,-.8).rgb;
      vec3 litter = texture2D(uForestDiff, ground*.155,-.75).rgb;
      float patches = texture2D(uLushDiff,ground*.017).r;
      float moss = smoothstep(.074,.17,patches + leaf.r*.23 - .026);
      float micro = clamp((leaf.g-.15)*4.35 + (meadow.g-.106)*6.0 + (litter.r-.145)*2.8,-.52,.98);
      vec3 muted = mix(vec3(.121,.144,.05),vec3(.066,.099,.034),moss);
      vec3 grass = muted*(.95 + micro + .12*s0.g);
      float wearLevel = clamp(s0.a*2.35 + s0.b*.36,0.,1.);
      float blend = smoothstep(.30,.74,wearLevel+(grit.r-.17)*1.20 + (dry.g-.29)*1.45 + (leaf.g-.16)*.76);
      float roadDetail = clamp((dry.r-.32)*2.3 + (grit.g-.16)*2.5,-.51,1.08);
      vec3 trail = mix(vec3(.185,.103,.057),vec3(.387,.247,.131),wearLevel) * (1.0+roadDetail);
      vec3 albedo = mix(grass,trail,blend);
      float bank = smoothstep(.09,.69,s1.g+s1.b*.6+(dry.g-.29)*.65);
      vec3 damp = mix(vec3(.100,.081,.054), vec3(.058,.046,.032),s1.b)*(1.+roadDetail);
      albedo=mix(albedo,damp,bank);
      albedo=mix(albedo,grit*vec3(.94,.88,.84),clamp(s1.r+bank*.28,0.,1.));
      float gravel = smoothstep(.25,.36,grit.r+(litter.g-.10)*.75);
      albedo += gravel*vec3(.174,.152,.108)*(.38+blend*.48+bank*.32);
      albedo *= mix(.10,1.07, smoothstep(.015,.96,s1.a));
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
