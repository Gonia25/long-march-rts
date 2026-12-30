/**
 * Instanced VAT shader: samples baked clip frames, keeps GraphicRimOutline
 * lighting, team-color bands, and per-instance opacity for corpse fade.
 */

import { AGE1_VAT_ROWS } from "./clips";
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
uniform float uRowsPerFrame;
#if defined(HEARTH) || defined(FAUNA)
  attribute vec2 instancePoseMix;
#endif
#ifdef HEARTH
  varying vec2 vHearthUv;
#endif
#ifdef FAUNA
  varying vec3 vCoat;
#endif
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vTeamColor;
varying float vTeamMask;
varying float vOpacity;
void main() {
  #ifdef HEARTH
    vHearthUv = uv;
  #endif
  #ifdef FAUNA
    vCoat = position;
  #endif
  vTeamMask = teamMask;
  vTeamColor = instanceTeamColor;
  vOpacity = instanceAnim.z;
  #include <color_vertex>
  float frame = instanceAnim.y;
  float row0 = instanceAnim.x + floor(frame);
  float row1 = instanceAnim.x + min(floor(frame) + 1.0, instanceAnim.w);
  float blend = fract(frame);
  float bandRow = floor(vertexIndex / uVatSize.x);
  float column = vertexIndex - bandRow * uVatSize.x;
  vec2 texel = vec2(column, bandRow) + 0.5;
  vec2 uv0 = (texel + vec2(0.0, row0 * uRowsPerFrame)) / uVatSize;
  vec2 uv1 = (texel + vec2(0.0, row1 * uRowsPerFrame)) / uVatSize;
  vec3 p0 = texture2D(uVat, uv0).xyz;
  vec3 p1 = texture2D(uVat, uv1).xyz;
  vec3 n0 = texture2D(uVatNrm, uv0).xyz;
  vec3 n1 = texture2D(uVatNrm, uv1).xyz;
  vec3 transformed = mix(p0, p1, blend);
  vec3 n = mix(n0, n1, blend);
  #if defined(HEARTH) || defined(FAUNA)
    if (instancePoseMix.y > .001) {
      vec2 oldUv = (texel + vec2(0., instancePoseMix.x * uRowsPerFrame)) / uVatSize;
      transformed = mix(transformed, texture2D(uVat, oldUv).xyz, instancePoseMix.y);
      n = mix(n, texture2D(uVatNrm, oldUv).xyz, instancePoseMix.y);
    }
  #endif
  #ifdef HEARTH
    vec3 objectNormal = normalize(n * 2.0 - 1.0);
  #else
    vec3 objectNormal = normalize(n);
  #endif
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
#ifdef HEARTH
  varying vec2 vHearthUv;
  uniform sampler2D uHearthAtlas;
#endif
uniform float uOpacity;
uniform float uRimPower;
uniform float uOutlineWidth;
#ifdef FAUNA
  varying vec3 vCoat;
#endif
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
  #ifdef HEARTH
    // Color-key only the painted indigo straps. Neutral blue-grey flint
    // and the tan cloth panel sharing the material remain independent.
    vec3 dyed = texture2D(uHearthAtlas, vHearthUv).rgb * albedo;
    float strap = max(vTeamMask, smoothstep(.028,.14, dyed.b - max(dyed.r,dyed.g)));
    vec3 teamDye = pow(vTeamColor, vec3(2.2)) * clamp(.57 + dyed.b * 1.15, .55, 1.28);
    vec3 base = mix(dyed, teamDye, strap);
    float up = clamp(N.y * .5 + .5, 0., 1.);
    vec3 sky = mix(vec3(.37,.32,.28), vec3(.90,.95,1.), up);
    float sun = max(dot(N, normalize(vec3(-.44,.81,.40))), 0.);
    float edge = pow(1.0 - abs(dot(N,V)), 3.);
    vec3 warm = vec3(1.,.79,.52) * (.02+.15*up) * edge;
    vec3 lit = pow(max(base, vec3(0.)), vec3(.90)) * (sky + vec3(1.22,1.10,.88) * sun) + warm;
    lit *= mix(.70,1.0,smoothstep(.03,.46,vWorldPos.y));
    float alpha = uOpacity * vOpacity;
    if (alpha < .04) discard;
    gl_FragColor = vec4(lit, alpha);
    #include <colorspace_fragment>
  #elif defined(FAUNA)
    // Keep fine coat markings attached to the skin during animation.
    // Fade their contrast as they shrink below one pixel.
    vec3 fiber = vCoat * vec3(21., 32., 25.);
    float detail = 1. - smoothstep(.58, 1.48, length(fwidth(fiber)));
    vec3 p = fract(floor(fiber) * vec3(.1031,.11369,.13787));
    p += dot(p,p.yzx+19.19);
    float fleck = fract((p.x+p.y)*p.z) - .5;
    float up = clamp(N.y * .5 + .5, 0., 1.);
    float sun = max(dot(N, normalize(vec3(-.44,.81,.40))), 0.);
    float edge = pow(1.0 - abs(dot(N,V)), 3.);
    vec3 sky = mix(vec3(.29,.25,.19), vec3(.76,.80,.88), up);
    vec3 lit = max(albedo, vec3(0.)) * (sky + vec3(1.,.89,.71) * sun) * (1. + (.4 * fleck) * detail);
    lit += vec3(1.,.79,.52) * (.02+.13*up) * edge;
    lit *= mix(.58,1.,smoothstep(.06,.54,vWorldPos.y));
    // Keep black stockings legible in shade and avoid white clipping on fleece.
    lit = mix(lit, vec3(dot(lit, vec3(.21,.72,.07))), .10) + vec3(.006,.004,.003);
    lit /= 1. + max(lit.r - .48, 0.) * .62;
    gl_FragColor = vec4(lit, uOpacity * vOpacity);
    #include <colorspace_fragment>
  #else
  vec3 lit = pow(albedo,vec3(1.28)) * (.49*uAmbient + uSunColor * (ndotl*.79+.12));
  float rim = pow(1.0 - max(dot(N, V), 0.0), uRimPower);
  float outline = 1.0 - smoothstep(0.0, uOutlineWidth, max(dot(N, V), 0.0));
  vec3 team = mix(lit, vTeamColor, clamp(vTeamMask, 0.0, 1.0));
  vec3 rgb = mix(team, vec3(0.04, 0.03, 0.03), outline * 0.92);
  rgb += vTeamColor * rim * 0.09;
  float alpha = uOpacity * vOpacity;
  if (alpha < 0.04) discard;
  gl_FragColor = vec4(rgb, alpha);
  #endif
}
`;

export function createAge1VatMaterial(vat: THREE.DataTexture, vatNrm: THREE.DataTexture, width: number, height: number, stealth: boolean, atlas?: THREE.Texture, layers = 1, fauna = false): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    defines: atlas ? { HEARTH: 1 } : fauna ? { FAUNA: 1 } : {},
    uniforms: {
      uHearthAtlas: { value: atlas ?? null },
      uSunDir: { value: new THREE.Vector3(0.45, 0.82, 0.35).normalize() },
      uSunColor: { value: new THREE.Color(1.05, 1.0, 0.9) },
      uAmbient: { value: new THREE.Color(0.66, 0.62, 0.52) },
      uOpacity: { value: stealth ? STEALTH_ALPHA : 1 },
      uRimPower: { value: 2.4 },
      uOutlineWidth: { value: 0.22 },
      uVat: { value: vat },
      uVatNrm: { value: vatNrm },
      uVatSize: { value: new THREE.Vector2(width, height) },
      uRowsPerFrame: { value: atlas ? layers : height / AGE1_VAT_ROWS },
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

export function createAge1ImpostorMaterial(stealth: boolean, fauna = false): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    defines: fauna ? { FAUNA: 1 } : {},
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
      #ifdef FAUNA
        varying vec3 vCoat;
      #endif
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      varying vec3 vTeamColor;
      varying float vTeamMask;
      varying float vOpacity;
      void main() {
        #ifdef FAUNA
          vCoat = position;
        #endif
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
