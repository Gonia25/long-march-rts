/**
 * Splat-blended Age 1 terrain on MeshLambertMaterial so lights, shadows, fog,
 * and tone mapping stay on Three.js's well-tested path.
 */

import * as THREE from "three";
import { environmentFog } from "./environmentFog";
import type { TerrainTextureSet } from "./textures";

export interface TerrainMaterialHandles {
  material: THREE.MeshLambertMaterial;
  uniforms: {
    uSplat0: THREE.IUniform<THREE.Texture | null>;
    uSplat1: THREE.IUniform<THREE.Texture | null>;
    uHeight: THREE.IUniform<THREE.Texture | null>;
    uMapSize: THREE.IUniform<THREE.Vector2>;
  };
}

export function createTerrainMaterial(textures: TerrainTextureSet, mapWidth: number, mapHeight: number): TerrainMaterialHandles {
  const uniforms: TerrainMaterialHandles["uniforms"] = {
    uSplat0: { value: null },
    uSplat1: { value: null },
    uHeight: { value: null },
    uMapSize: { value: new THREE.Vector2(mapWidth, mapHeight) },
  };

  const material = new THREE.MeshLambertMaterial({
    color: 0xffffff,
  });
  material.customProgramCacheKey = () => "age1-terrain-splat-lambert-v9";
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = environmentFog(shader.fragmentShader);
    shader.uniforms.uSplat0 = uniforms.uSplat0;
    shader.uniforms.uSplat1 = uniforms.uSplat1;
    shader.uniforms.uHeight = uniforms.uHeight;
    shader.uniforms.uMapSize = uniforms.uMapSize;
    shader.uniforms.uField = { value: textures.field };
    shader.uniforms.uGrassDiff = { value: textures.grassDiff };
    shader.uniforms.uLushDiff = { value: textures.lushDiff };
    shader.uniforms.uDirtDiff = { value: textures.dirtDiff };
    shader.uniforms.uPathDiff = { value: textures.pathDiff };
    shader.uniforms.uRockDiff = { value: textures.rockDiff };
    shader.uniforms.uMudDiff = { value: textures.mudDiff };
    shader.uniforms.uGrassNor = { value: textures.grassNor };
    shader.uniforms.uRockNor = { value: textures.rockNor };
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
      uniform sampler2D uField;
      uniform sampler2D uGrassDiff;
      uniform sampler2D uLushDiff;
      uniform sampler2D uDirtDiff;
      uniform sampler2D uPathDiff;
      uniform sampler2D uRockDiff;
      uniform sampler2D uMudDiff;
      uniform sampler2D uForestDiff;
      uniform sampler2D uGrassNor;
      uniform sampler2D uRockNor;
      uniform vec2 uMapSize;
      varying vec3 vAge1WorldPos;`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
      // At map scale the vegetation and wear masks form large, readable
      // masses. Detail maps rotate independently so grass and gravel do
      // not repeat on a common grid. All coordinates remain world-locked.
      vec2 p = vAge1WorldPos.xz;
      vec2 q = mat2(.81,.59,-.59,.81) * p;
      vec4 field = texture2D(uField, q * (.305 / 128.)) - .5;
      vec4 noise = texture2D(uField, p * (1.76 / 128.)) - .5;
      vec2 uvWorld = (p + noise.rg * .257 + field.xy * .211) / uMapSize;
      q += field.zw * .67;
      p += field.xy * .46;
      vec4 mask = texture2D(uSplat0, uvWorld);
      vec4 bank = texture2D(uSplat1, uvWorld);
      vec3 meadow = texture2D(uGrassDiff, p * .082, -.35).rgb;
      vec3 blades = texture2D(uLushDiff, q * .111, -.28).rgb;
      vec3 mottling = texture2D(uDirtDiff, q * .026).rgb;
      vec3 earth = texture2D(uDirtDiff, p * .112, -.22).rgb;
      vec3 soil = texture2D(uForestDiff, q * .103, -.32).rgb;
      vec3 gravel = texture2D(uRockDiff, p * .117, -.27).rgb;
      vec3 silt = texture2D(uMudDiff, q * .133, -.25).rgb;
      vec3 dust = texture2D(uPathDiff, q * .175).rgb;
      vec2 rockN = texture2D(uRockNor, p * .117).xy - .5;
      vec2 leafN = texture2D(uGrassNor, p * .082).xy - .5;
      float sunRock = dot(rockN, vec2(.74,-.38));
      float sunLeaf = dot(leafN, vec2(.74,-.38));
      float coarse = clamp((mottling.g-.292)*2.34 + (earth.g-.30)*.52 + field.g*.78 + noise.z*.37, -.58, .48);
      float meadowDetail = clamp((blades.g-.155)*3.25 + (meadow.g-.110)*5.6 + sunLeaf*1.6, -.51, .8);
      float earthDetail = clamp((earth.r-.319)*1.48 + (soil.r-.145)*3.31 + (dust.r-.34)*4.2, -.55, .81);
      float woodland = smoothstep(.32, .78, mask.g);
      float green = smoothstep(-.30, .30, coarse + woodland*.28);
      vec3 grass = mix(vec3(.152,.159,.048),vec3(.062,.126,.024),green);
      grass *= (1.0 + meadowDetail) * (1.02 + coarse*.14 + field.r*.37 + noise.a*.28 - woodland*.14);
      // Old dead grass, leaf litter and small breaks in the meadow.
      float dry = 1. - smoothstep(-.67,-.29,coarse+(meadow.g-.105)*1.18+(blades.g-.16)*.78);
      grass = mix(grass, vec3(.209,.149,.061) * (.92 + earthDetail), dry*.74);
      vec3 path = mix(soil*vec3(1.47,1.33,1.14), dust*vec3(.99,.74,.54), .77);
      float wear = clamp(mask.a*1.63 + mask.b*.48, 0., 1.);
      float erode = clamp((soil.g-.10)*.71 + (earth.g-.30)*1.15 + (gravel.r-.17)*.72 - (blades.g-.16)*.75,-.38,.38);
      float footprint = smoothstep(.13, .61, wear + erode*1.08 + noise.b*.19);
      vec3 road = path * (.91 + .23*wear + .78*earthDetail + .58*sunRock);
      vec3 albedo = mix(grass, road, footprint);
      // A broken fringe of dry pebbles gives way to moist silt below
      // the waterline. Ford tiles keep their submerged shingle visible.
      float beach = smoothstep(.24,.63, bank.g + bank.b*.56 + erode*.54);
      vec3 damp = mix(vec3(.163,.122,.079), vec3(.078,.06,.03),bank.b);
      damp *= clamp(.56 + 2.8*silt.g + 1.1*soil.r, .53, 1.7);
      albedo = mix(albedo, damp, beach);
      float gritWeight = clamp(bank.r+beach*.37+footprint*.06,0.,1.);
      albedo = mix(albedo, gravel * vec3(1.05,1.,.96) * (1.0+sunRock), gritWeight);
      float chips = smoothstep(.28,.44,gravel.r+(soil.g-.095)*.56);
      albedo += chips * vec3(.265,.247,.186) * (.13 + footprint*.58 + beach*.62);
      float occlusion = smoothstep(.12, .98, bank.a);
      diffuseColor.rgb = albedo * mix(.122,1.08,occlusion);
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
