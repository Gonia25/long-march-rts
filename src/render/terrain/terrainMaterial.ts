/**
 * Splat-blended Age 1 terrain on MeshLambertMaterial so lights, shadows, fog,
 * and tone mapping stay on Three.js's well-tested path.
 */

import * as THREE from "three";
import { sunFilter } from "../lighting/sunFilter";
import { environmentFog } from "./environmentFog";
import type { TerrainTextureSet } from "./textures";
import type { TerrainThemeId } from "../../terrainThemes";
import { registerGroundTerrainTheme, styleHighGroundShader } from "./groundThemes";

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

export function createTerrainMaterial(textures: TerrainTextureSet, mapWidth: number, mapHeight: number, theme:TerrainThemeId="original"): TerrainMaterialHandles {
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
  const groundTheme=registerGroundTerrainTheme(material,textures.groundDetail,theme);
  material.customProgramCacheKey = () => groundTheme.id==="original"?"age1-terrain-splat-lambert-v12":"age1-terrain-splat-themed-v1";
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = environmentFog(shader.fragmentShader).replace("#include <shadowmap_pars_fragment>", sunFilter);
    shader.uniforms.uSplat0 = uniforms.uSplat0;
    shader.uniforms.uSplat1 = uniforms.uSplat1;
    shader.uniforms.uHeight = uniforms.uHeight;
    shader.uniforms.uTracks = uniforms.uTracks;
    shader.uniforms.uMapSize = uniforms.uMapSize;
    shader.uniforms.uField = { value: textures.field };
    shader.uniforms.uGrassNor = { value: textures.grassNor };
    shader.uniforms.uGrain = { value: textures.grain };
    shader.uniforms.uGroundDetail = groundTheme.detail;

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
      uniform sampler2D uGrassNor;
      uniform sampler2D uGrain;
      uniform sampler2D uGroundDetail;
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

      // Two rotations of the pre-lit material grain. The permanent
      // grazing sun is in the scan, the moving shadows are still live.
      vec3 fine = texture2D(uGrain, p * .091, -.24).rgb - .502;
      vec3 acrossGrain = texture2D(uGrain, q * .134, -.19).rgb - .502;
      float woodland = smoothstep(.33,.68,mask.g);
      float meadowGrain = clamp(fine.r*1.37 + acrossGrain.r*.88, -.51,.72);
      float earthGrain = clamp(acrossGrain.b*1.06 + fine.b*.73, -.46,.59);
      float fissures = acrossGrain.b*.34 + fine.g*.24 - meadowGrain*.142;
      vec3 gravel = vec3(.174,.16,.139) * max(.18, 1.+3.21*fine.g);
      vec3 dust = vec3(.284,.202,.126) * (1.+.29*fine.b+.16*acrossGrain.g);
      float hollow = relief.a*.89 + slope*.72 + field.r*.42 + noise.a*.22;
      float clearing = smoothstep(.063,.217,mask.b)*(1.-woodland);
      float moisture = .023 + hollow + woodland*.32 + bank.g*.21 - clearing*.42;
      float shelter = smoothstep(-.23,.21,moisture + meadowGrain*.24);
      float growth = smoothstep(-.47,-.16, moisture + meadowGrain*.58 - fissures*.56);
      // Copper grasses bleach at the edge of the glade. Beneath tree
      // cover the meadow thins and last season's leaves show through.
      vec3 grass = mix(vec3(.177,.134,.061),vec3(.061,.092,.028),shelter);
      grass *= (1. + meadowGrain) * (1.031 + field.b*.47 + noise.z*.27 - woodland*.18);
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
      vec3 clay = mix(vec3(.208,.138,.084)*(1.+earthGrain*.66), dust*vec3(1.057,.998,.917), pressed);
      clay *= 1. + .70*earthGrain + .47*slope + .34*noise.g - .102*traffic - .32*rut + hill.g*.38;
      land = mix(land, clay, path);

      // Shingle runs out in fingers through the wet silt. At the ford
      // the irregular shelf remains legible below the moving water sheet.
      float beach = smoothstep(.19,.665,bank.g + bank.b*.73 + erosion*.72);
      float wet = smoothstep(.067,.323, bank.b + fine.b*.257 + noise.y*.11);
      vec3 damp = mix(vec3(.165,.117,.067), vec3(.063,.051,.034),wet);
      damp *= clamp(1. + fine.b*1.15 + acrossGrain.b*.78, .46, 1.79);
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
      float stem = relief.r * cover * (.57+1.59*tufts);
      float stubble = relief.b*(1.04+woodland*.56-.57*pressed-.49*cover);
      float chips = relief.g*(1.06+1.10*beach+.43*path-.67*cover-.54*pressed);
      float shade = min(stem,0.) + min(stubble,0.) + min(chips,0.);
      land *= max(.32,1.+1.38*shade);
      land += max(0.,stem)*mix(vec3(.691,.504,.161),vec3(.371,.36,.117),shelter);
      land += max(0.,stubble)*vec3(.526,.349,.125) + max(0.,chips)*vec3(.591,.567,.518);

      float occlusion = smoothstep(.118, .975, bank.a + fine.r*.117 + noise.w*.036);
      vec3 tint = mix(vec3(.228,.273,.32),vec3(1.092,1.082,1.056),occlusion);
      // Fine-scale surface normal is independent of the broad baked
      // scan. Flatten it on the smooth, well-worn centre of each lane.
      vec2 leaf = texture2D(uGrassNor, p * .113, -.25).rg-.5;
      vec2 terrainSlope = leaf*(.54+1.36*cover+.92*grit);
      diffuseColor.rgb = land*tint;
      `,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_maps>",
      `#include <normal_fragment_maps>
      normal = normalize(mat3(viewMatrix)*vec3(terrainSlope.x,1.,terrainSlope.y));`,
    );
    styleHighGroundShader(shader,groundTheme);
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
