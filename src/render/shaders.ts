/**
 * Custom GLSL: GraphicRimOutline (crisp silhouettes + team-color panels)
 * and StealthTranslucent (45% alpha). Written for Three.js ShaderMaterial
 * with InstancedMesh (`USE_INSTANCING` + `instanceMatrix`).
 */

import * as THREE from "three";
import { STEALTH_ALPHA, TEAM_COLOR_COUNT, teamColorRgb } from "./teamColors";

// Team colours are immutable. Compare in the same precision as the
// destination so a stationary cohort does not dirty its tint every frame.
const ink=Array.from({length:TEAM_COLOR_COUNT},(_,i)=>{
  const {r,g,b}=teamColorRgb(i);
  return {r:Math.fround(r),g:Math.fround(g),b:Math.fround(b)};
});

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
void main() {
  vTeamMask = teamMask;
  vTeamColor = instanceTeamColor;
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
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vTeamColor;
varying float vTeamMask;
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
  gl_FragColor = vec4(rgb, uOpacity);
}
`;

export interface GraphicRimUniforms {
  uSunDir: THREE.IUniform<THREE.Vector3>;
  uSunColor: THREE.IUniform<THREE.Color>;
  uAmbient: THREE.IUniform<THREE.Color>;
  uOpacity: THREE.IUniform<number>;
  uRimPower: THREE.IUniform<number>;
  uOutlineWidth: THREE.IUniform<number>;
}

export function createGraphicRimOutlineMaterial(_playerId = 0): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0.46, 0.78, 0.32).normalize() },
      uSunColor: { value: new THREE.Color(1.0, 0.86, 0.66) },
      uAmbient: { value: new THREE.Color(0.42, 0.36, 0.28) },
      uOpacity: { value: 1 },
      uRimPower: { value: 2.4 },
      uOutlineWidth: { value: 0.22 },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    lights: false,
    fog: false,
    vertexColors: true,
  });
  material.toneMapped = true;
  return material;
}

export function createStealthTranslucentMaterial(playerId = 0): THREE.ShaderMaterial {
  const material = createGraphicRimOutlineMaterial(playerId);
  material.transparent = true;
  material.depthWrite = false;
  material.uniforms.uOpacity = { value: STEALTH_ALPHA };
  return material;
}

export function writeInstanceTeamColors(
  attribute: THREE.InstancedBufferAttribute,
  owners: readonly number[],
  trackChanges=false,
): void {
  // A fourth component can contain independently animated wear or trim.
  const compare=trackChanges && attribute.itemSize===3;
  const a=attribute.array;
  let end=0;
  for (let i = 0; i < owners.length; i++) {
    const owner=owners[i] ?? 0;
    const rgb=ink[owner] ?? teamColorRgb(owner);
    const j=i*3;
    if(compare && a[j]===rgb.r && a[j+1]===rgb.g && a[j+2]===rgb.b)continue;
    attribute.setXYZ(i, rgb.r, rgb.g, rgb.b);
    end=j+3;
  }
  if(compare){
    if(!end)return;
    // Preserve writes queued by another snapshot before the next draw.
    end=Math.max(end,attribute.updateRanges[0]?.count??0);
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0,end);
  }
  attribute.needsUpdate = true;
}

export const GRAPHIC_RIM_VERTEX_SHADER = VERT;
export const GRAPHIC_RIM_FRAGMENT_SHADER = FRAG;
