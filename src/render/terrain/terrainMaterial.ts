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
    uTracks: THREE.IUniform<THREE.Texture | null>;
    uMapSize: THREE.IUniform<THREE.Vector2>;
  };
}

export function createTerrainMaterial(textures: TerrainTextureSet, mapWidth: number, mapHeight: number): TerrainMaterialHandles {
  const uniforms: TerrainMaterialHandles["uniforms"] = {
    uSplat0: { value: null },
    uSplat1: { value: null },
    uHeight: { value: null },
    uTracks: { value: null },
    uMapSize: { value: new THREE.Vector2(mapWidth, mapHeight) },
  };

  const material = new THREE.MeshLambertMaterial({
    color: 0xffffff,
  });
  material.customProgramCacheKey = () => "age1-terrain-splat-lambert-v10";
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = environmentFog(shader.fragmentShader);
    shader.uniforms.uSplat0 = uniforms.uSplat0;
    shader.uniforms.uSplat1 = uniforms.uSplat1;
    shader.uniforms.uHeight = uniforms.uHeight;
    shader.uniforms.uTracks = uniforms.uTracks;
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
      // Keep worker feet and dock boards above the sloping bank.
      transformed.y += clamp((h - .495) * .265, -.098, .032);`,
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
      uniform sampler2D uTracks;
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
      float traffic = texture2D(uTracks, uvWorld).r;
      vec3 meadow = texture2D(uGrassDiff, p * .073, -.48).rgb;
      vec3 blades = texture2D(uLushDiff, q * .103, -.39).rgb;
      vec3 mottling = texture2D(uDirtDiff, q * .026).rgb;
      vec3 earth = texture2D(uDirtDiff, p * .112, -.22).rgb;
      vec3 soil = texture2D(uForestDiff, q * .103, -.32).rgb;
      vec3 gravel = texture2D(uRockDiff, p * .14, -.48).rgb;
      vec3 silt = texture2D(uMudDiff, q * .133, -.25).rgb;
      vec3 dust = texture2D(uPathDiff, q * .175).rgb;
      vec2 rockN = texture2D(uRockNor, p * .14).xy - .5;
      vec2 leafN = texture2D(uGrassNor, p * .073).xy - .5;
      float sunRock = dot(rockN, vec2(.74,-.38));
      float sunLeaf = dot(leafN, vec2(.74,-.38));
      float coarse = clamp((mottling.g-.292)*2.34 + (earth.g-.30)*.52 + field.g*.78 + noise.z*.37, -.58, .48);
      float meadowDetail = clamp((blades.g-.155)*3.44 + (meadow.g-.110)*5.8 + sunLeaf*2.2, -.51, .91);
      float earthDetail = clamp((earth.r-.319)*1.48 + (soil.r-.145)*3.31 + (dust.r-.34)*4.2, -.55, .81);
      float woodland = smoothstep(.32, .78, mask.g);
      float green = smoothstep(-.30, .30, coarse + woodland*.28);
      vec3 grass = mix(vec3(.165,.157,.052),vec3(.070,.132,.029),green);
      grass *= (1.0 + meadowDetail) * (1.02 + coarse*.14 + field.r*.37 + noise.a*.28 - woodland*.14);
      // Old dead grass, leaf litter and small breaks in the meadow.
      float dry = 1. - smoothstep(-.67,-.29,coarse+(meadow.g-.105)*1.18+(blades.g-.16)*.78);
      grass = mix(grass, vec3(.214,.163,.077) * (.92 + earthDetail), dry*.75);
      // The short highlights on bent straw and spring leaves catch the same
      // oblique key as the stones. Both are sampled from mip-filtered textures.
      float straw = smoothstep(.20,.33,blades.g + sunLeaf*.51 - noise.g*.08);
      grass += vec3(.088,.077,.037)*straw*(1.-woodland*.57);
      vec3 path = mix(soil*vec3(1.47,1.33,1.14), dust*vec3(.97,.80,.62), .77);
      float beaten = smoothstep(.053,.56,traffic) * .67;
      float wear = clamp(max(mask.a*1.47,beaten) + mask.b*.43, 0., 1.);
      float erode = clamp((soil.g-.10)*.71 + (earth.g-.30)*1.15 + (gravel.r-.17)*.72 - (blades.g-.16)*.75,-.38,.38);
      float footprint = smoothstep(.088, .66, wear + erode*1.28 + noise.b*.24);
      vec3 road = path * (.95 + .19*wear + .86*earthDetail + .64*sunRock);
      road *= 1. - .18 * smoothstep(.3,.85,traffic);
      vec3 albedo = mix(grass, road, footprint);
      // A broken fringe of dry pebbles gives way to moist silt below
      // the waterline. Ford tiles keep their submerged shingle visible.
      float beach = smoothstep(.295,.68,bank.g + bank.b*.76 + erode*.61 + field.y*.15);
      float wet = smoothstep(.105,.395,bank.b + (silt.g - .075)*1.1 + noise.g*.12);
      vec3 damp = mix(vec3(.186,.146,.094), vec3(.064,.062,.032),wet);
      damp *= clamp(.43 + 4.7*silt.g + 1.18*soil.r, .45, 1.83);
      albedo = mix(albedo, damp, beach);
      float shingle = smoothstep(.098,.206,bank.b + .087*noise.g + .29*gravel.g);
      float gritWeight = clamp(bank.r + beach*(.135+.44*shingle) + footprint*.046,0.,1.);
      vec3 rock = gravel * vec3(1.06,1.,.94) * (1.0+sunRock) * (1.-.39*wet);
      albedo = mix(albedo, rock, gritWeight);
      float chips = smoothstep(.253,.45,gravel.r+(soil.g-.095)*.56 + sunRock*.13);
      albedo += chips * vec3(.246,.245,.201) * (.105 + footprint*.43 + beach*.47);
      // Let fine stems, grit and small hollows interrupt the penumbra
      // without changing the map-space location of the casting object.
      float occlusion = smoothstep(.085, .975, bank.a + (meadow.g-.112)*.84 + noise.w*.047);
      vec3 tint = mix(vec3(.113,.14,.167),vec3(1.092,1.082,1.056),occlusion);
      diffuseColor.rgb = albedo * tint;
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
