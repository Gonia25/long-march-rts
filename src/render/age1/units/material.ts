/**
 * Instanced VAT shader: samples baked clip frames, keeps GraphicRimOutline
 * lighting, team-color bands, and per-instance opacity for corpse fade.
 */

import * as THREE from "three";
import { STEALTH_ALPHA } from "../../teamColors";

const VERT = /* glsl */ `
#include <common>
#include <color_pars_vertex>
attribute float teamMask;
attribute float vertexIndex;
attribute vec3 instanceTeamColor;
attribute vec4 instanceAnim;
uniform sampler2D uVat;
uniform sampler2D uVatNrm;
uniform vec2 uVatSize;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vTeamColor;
varying float vTeamMask;
varying float vOpacity;
void main() {
  vTeamMask = teamMask;
  vTeamColor = instanceTeamColor;
  vOpacity = instanceAnim.z;
  #include <color_vertex>
  float frame = instanceAnim.y;
  float row0 = instanceAnim.x + floor(frame);
  float row1 = instanceAnim.x + min(floor(frame) + 1.0, instanceAnim.w);
  float blend = fract(frame);
  vec2 uv0 = vec2((vertexIndex + 0.5) / uVatSize.x, (row0 + 0.5) / uVatSize.y);
  vec2 uv1 = vec2((vertexIndex + 0.5) / uVatSize.x, (row1 + 0.5) / uVatSize.y);
  vec3 p0 = texture2D(uVat, uv0).xyz;
  vec3 p1 = texture2D(uVat, uv1).xyz;
  vec3 n0 = texture2D(uVatNrm, uv0).xyz;
  vec3 n1 = texture2D(uVatNrm, uv1).xyz;
  vec3 transformed = mix(p0, p1, blend);
  vec3 objectNormal = normalize(mix(n0, n1, blend));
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
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vTeamColor;
varying float vTeamMask;
varying float vOpacity;
void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float ndotl = max(dot(N, normalize(uSunDir)), 0.0);
  float band = ndotl > 0.72 ? 1.0 : (ndotl > 0.38 ? 0.78 : 0.55);
  vec3 albedo = vec3(1.0);
  #ifdef USE_COLOR
    albedo = vColor.rgb;
  #endif
  vec3 lit = albedo * (uAmbient + uSunColor * band);
  float rim = pow(1.0 - max(dot(N, V), 0.0), uRimPower);
  float outline = smoothstep(uOutlineWidth, 0.0, max(dot(N, V), 0.0));
  vec3 team = mix(lit, vTeamColor, clamp(vTeamMask, 0.0, 1.0));
  vec3 rgb = mix(team, vec3(0.04, 0.03, 0.03), outline * 0.92);
  rgb += vTeamColor * rim * 0.28;
  float alpha = uOpacity * vOpacity;
  if (alpha < 0.04) discard;
  gl_FragColor = vec4(rgb, alpha);
}
`;

export function createAge1VatMaterial(vat: THREE.DataTexture, vatNrm: THREE.DataTexture, width: number, height: number, stealth: boolean): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0.45, 0.82, 0.35).normalize() },
      uSunColor: { value: new THREE.Color(1.05, 1.0, 0.9) },
      uAmbient: { value: new THREE.Color(0.66, 0.62, 0.52) },
      uOpacity: { value: stealth ? STEALTH_ALPHA : 1 },
      uRimPower: { value: 2.4 },
      uOutlineWidth: { value: 0.22 },
      uVat: { value: vat },
      uVatNrm: { value: vatNrm },
      uVatSize: { value: new THREE.Vector2(width, height) },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    lights: false,
    fog: false,
    vertexColors: true,
    transparent: true,
    depthWrite: !stealth,
  });
  material.toneMapped = false;
  return material;
}

export function createAge1ImpostorMaterial(stealth: boolean): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0.45, 0.82, 0.35).normalize() },
      uSunColor: { value: new THREE.Color(1.05, 1.0, 0.9) },
      uAmbient: { value: new THREE.Color(0.66, 0.62, 0.52) },
      uOpacity: { value: stealth ? STEALTH_ALPHA : 1 },
      uRimPower: { value: 2.4 },
      uOutlineWidth: { value: 0.22 },
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <color_pars_vertex>
      attribute float teamMask;
      attribute vec3 instanceTeamColor;
      attribute vec4 instanceAnim;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vTeamColor;
      varying float vTeamMask;
      varying float vOpacity;
      void main() {
        vTeamMask = teamMask;
        vTeamColor = instanceTeamColor;
        vOpacity = instanceAnim.z;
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
    `,
    fragmentShader: FRAG,
    lights: false,
    fog: false,
    vertexColors: true,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: !stealth,
  });
  material.toneMapped = false;
  return material;
}
