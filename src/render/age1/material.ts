/**
 * Age 1 building material: atlas albedo, team-color mask, and the same
 * graphic rim lighting used by Wave 1 InstancedMesh batches.
 */

import * as THREE from "three";
import { AGE1_ATLAS_URL } from "./atlas";

const VERT = /* glsl */ `
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
attribute float teamMask;
attribute vec3 instanceTeamColor;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vTeamColor;
varying float vTeamMask;
varying vec2 vAtlasUv;
void main() {
  vTeamMask = teamMask;
  vTeamColor = instanceTeamColor;
  vAtlasUv = uv;
  #include <color_vertex>
  #include <beginnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  vec4 worldPos = vec4(transformed, 1.0);
  vec3 worldN = objectNormal;
  #ifdef USE_INSTANCING
    worldPos = instanceMatrix * worldPos;
    worldN = mat3(instanceMatrix) * worldN;
  #endif
  worldPos = modelMatrix * worldPos;
  vWorldPos = worldPos.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * worldN);
}
`;

const FRAG = /* glsl */ `
#include <common>
#include <color_pars_fragment>
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
uniform float uOpacity;
uniform float uRimPower;
uniform float uOutlineWidth;
uniform float uHasAtlas;
uniform sampler2D uAtlas;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vTeamColor;
varying float vTeamMask;
varying vec2 vAtlasUv;
void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float ndotl = max(dot(N, normalize(uSunDir)), 0.0);
  float wrap = ndotl * 0.65 + 0.35;
  float band = wrap > 0.78 ? 1.0 : (wrap > 0.52 ? 0.82 : 0.62);
  vec3 albedo = vec3(1.0);
  #ifdef USE_COLOR
    albedo = vColor.rgb;
  #endif
  if (uHasAtlas > 0.5) {
    albedo *= texture2D(uAtlas, vAtlasUv).rgb;
  }
  vec3 lit = albedo * (uAmbient + uSunColor * band);
  float rim = pow(1.0 - max(dot(N, V), 0.0), uRimPower);
  float outline = smoothstep(uOutlineWidth, 0.0, max(dot(N, V), 0.0));
  vec3 team = mix(lit, vTeamColor * (0.55 + 0.45 * albedo), clamp(vTeamMask, 0.0, 1.0));
  vec3 rgb = mix(team, vec3(0.05, 0.04, 0.03), outline * 0.88);
  rgb += vTeamColor * rim * 0.22;
  gl_FragColor = vec4(rgb, uOpacity);
}
`;

export function createAge1BuildingMaterial(): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0.45, 0.82, 0.35).normalize() },
      uSunColor: { value: new THREE.Color(1.0, 0.96, 0.88) },
      uAmbient: { value: new THREE.Color(0.4, 0.36, 0.3) },
      uOpacity: { value: 1 },
      uRimPower: { value: 2.2 },
      uOutlineWidth: { value: 0.18 },
      uHasAtlas: { value: 0 },
      uAtlas: { value: null },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    lights: false,
    fog: false,
    vertexColors: true,
  });
  material.toneMapped = false;
  return material;
}

export function loadAge1BuildingAtlas(
  material: THREE.ShaderMaterial,
  baseUrl: string,
  onLoaded?: (texture: THREE.Texture) => void,
): void {
  if (typeof document === "undefined") return;
  const url = `${baseUrl}${AGE1_ATLAS_URL}`;
  const loader = new THREE.TextureLoader();
  loader.load(
    url,
    (texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = THREE.ClampToEdgeWrapping;
      texture.wrapT = THREE.ClampToEdgeWrapping;
      texture.anisotropy = 4;
      texture.needsUpdate = true;
      material.uniforms.uAtlas = { value: texture };
      material.uniforms.uHasAtlas = { value: 1 };
      onLoaded?.(texture);
    },
    undefined,
    () => {
      material.uniforms.uHasAtlas = { value: 0 };
    },
  );
}

export const AGE1_BUILDING_VERTEX_SHADER = VERT;
export const AGE1_BUILDING_FRAGMENT_SHADER = FRAG;
