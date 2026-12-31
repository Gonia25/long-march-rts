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
  material.customProgramCacheKey = () => "age1-terrain-splat-lambert-v11";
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
    shader.uniforms.uGroundDetail = { value: textures.groundDetail };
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
      uniform sampler2D uGroundDetail;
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
      // Erode the painted edges, with less than a splat texel of movement
      // at the shore, doorways and baked shadow anchors.
      vec2 world = vAge1WorldPos.xz;
      vec2 across = mat2(.81,.59,-.59,.81) * world;
      vec4 field = texture2D(uField, across * (.236 / 128.)) - .5;
      vec4 noise = texture2D(uField, world * (1.59 / 128.)) - .5;
      vec2 p = world + field.xy * .69 + noise.zw * .063;
      vec2 q = across + field.zw * .53 + noise.yx * .057;
      vec4 relief = texture2D(uGroundDetail, p * .088, -.19) - vec4(.502,.502,.502,.553);
      vec4 hill = texture2D(uGroundDetail, q * .031) - vec4(.502,.502,.502,.553);
      float slope = hill.a;
      vec2 warp = field.xy * .096 + noise.rg * .143 + vec2(relief.a, slope) * .19;
      vec2 uvWorld = (world + warp) / uMapSize;
      vec4 mask = texture2D(uSplat0, uvWorld);
      vec4 bank = texture2D(uSplat1, uvWorld);
      float traffic = texture2D(uTracks, uvWorld).r;

      // Each physical material has a different grain and period. Fine
      // features are prefiltered with distance rather than sharpened.
      float meadow = texture2D(uGrassDiff, p * .082, -.32).g - .108;
      float blades = texture2D(uLushDiff, q * .113, -.33).g - .159;
      vec3 soil = texture2D(uForestDiff, q * .132, -.28).rgb;
      vec3 gravel = texture2D(uRockDiff, p * .108, -.24).rgb;
      vec3 silt = texture2D(uMudDiff, q * .105, -.11).rgb;
      vec3 dust = texture2D(uPathDiff, q * .185, -.12).rgb;
      vec2 rockN = texture2D(uRockNor, p * .108, -.24).xy - .5;
      vec2 leafN = texture2D(uGrassNor, p * .082, -.32).xy - .5;
      float woodland = smoothstep(.33, .68, mask.g);
      float meadowGrain = clamp(blades*3.36 + meadow*5.4, -.48, .79);
      float earthGrain = clamp((soil.r-.149)*3.44 + (silt.g-.072)*1.76, -.47, .63);
      float fissures = (soil.g-.106)*1.24 + (gravel.r-.171)*.43 - meadowGrain*.19;
      float hollow = relief.a*.89 + slope*.72 + field.r*.42 + noise.a*.22;
      float clearing = smoothstep(.063,.217,mask.b)*(1.-woodland);
      float moisture = .023 + hollow + woodland*.32 + bank.g*.21 - clearing*.42;
      float shelter = smoothstep(-.23,.21,moisture + meadowGrain*.24);
      float growth = smoothstep(-.47,-.16, moisture + meadowGrain*.58 - fissures*.56);
      // Copper grasses bleach at the edge of the glade. Beneath tree
      // cover the meadow thins and last season's leaves show through.
      vec3 grass = mix(vec3(.183,.145,.061),vec3(.062,.113,.031),shelter);
      grass *= (1. + meadowGrain) * (1.02 + field.b*.38 + noise.z*.35 - woodland*.18);
      vec3 roots = mix(vec3(.181,.128,.076), vec3(.075,.062,.035), shelter);
      roots *= (1. + earthGrain);
      vec3 land = mix(roots, grass, growth*(1.-woodland*.26));

      // Compressed dust in the centre of a track, rough exposed soil on
      // the shoulders. Existing traffic accumulates only under seen feet.
      float track = smoothstep(.041,.59,traffic);
      float wear = clamp(max(mask.a*1.76, track*.82) + min(mask.b,.17)*.30, 0., 1.);
      float erosion = fissures + noise.b*.15 + relief.a*.34 + hill.b*.28;
      float lane = smoothstep(.016,.641,wear + erosion*1.33)*smoothstep(.015,.18,wear);
      float yard = .79*clearing*smoothstep(-.11,.28,.134 - hollow*.79 + erosion + clearing*.22);
      float path = max(lane, yard);
      float rut = smoothstep(.155,.58, mask.b + .078*noise.r + .057*earthGrain);
      float pressed = smoothstep(.28,.99,wear + erosion*.88);
      vec3 clay = mix(vec3(.176,.109,.062)*(1.+earthGrain*.72), dust*vec3(1.07,.99,.84), pressed);
      clay *= 1. + .79*earthGrain + .41*slope + .34*noise.g - .102*traffic - .32*rut + hill.g*.38;
      land = mix(land, clay, path);

      // Shingle runs out in fingers through the wet silt. At the ford
      // the irregular shelf remains legible below the moving water sheet.
      float beach = smoothstep(.19,.665,bank.g + bank.b*.73 + erosion*.72);
      float wet = smoothstep(.067,.323, bank.b + (silt.r-.092)*.86 + noise.y*.11);
      vec3 damp = mix(vec3(.165,.117,.067), vec3(.063,.051,.034),wet);
      damp *= clamp(.5 + 4.51*silt.g + 1.19*soil.r, .46, 1.79);
      land = mix(land,damp,beach);
      float shingle = smoothstep(.063,.264,bank.b + .14*noise.g + .33*gravel.g);
      float ledge = smoothstep(.127,.65,bank.r + fissures*1.18 - relief.a*.24 + noise.r*.229 + hill.g*.43);
      float grit = clamp(ledge + beach*(.16+.76*shingle) + path*(.116-.086*pressed),0.,1.);
      vec3 rock = gravel * vec3(1.04,1.,.97) * (1.-.29*wet);
      land = mix(land, rock, grit);

      // Grounded tufts, broken stems and fragments of shale. A hollow
      // keeps shoots alive, heavy traffic leaves little except small chips.
      float cover = growth*(1.-.77*path-.23*pressed)*(1.-beach)*(1.-grit);
      float tufts = smoothstep(-.12,.23,field.a*.6 + noise.r*.45 - .38*relief.a + .29*slope);
      float stem = relief.r * cover * (.32+1.26*tufts);
      float stubble = relief.b*(1.04+woodland*.56-.57*pressed-.49*cover);
      float chips = relief.g*(1.12+.92*beach+.53*path-.63*cover-.47*pressed);
      float shade = min(stem,0.) + min(stubble,0.) + min(chips,0.);
      land *= max(.32,1.+1.38*shade);
      land += max(0.,stem)*mix(vec3(.61,.485,.155),vec3(.272,.321,.098),shelter);
      land += max(0.,stubble)*vec3(.526,.349,.125) + max(0.,chips)*vec3(.591,.567,.518);

      // Flatten normal detail on compacted earth and keep the brightest
      // mineral edges on exposed surfaces. Shade in the actual sun below.
      vec2 terrainSlope = leafN*(.79+1.07*cover) + rockN*(1.49*grit + .21-.12*cover);
      float occlusion = smoothstep(.118, .975, bank.a + meadow*.69 + noise.w*.036);
      vec3 tint = mix(vec3(.25,.286,.33),vec3(1.092,1.082,1.056),occlusion);
      diffuseColor.rgb = land*tint;
      `,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_maps>",
      `#include <normal_fragment_maps>
      normal = normalize(mat3(viewMatrix) * vec3(terrainSlope.x, 1., terrainSlope.y));`,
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
