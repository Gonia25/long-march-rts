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
uniform float uHasNatural;
uniform sampler2D uAtlas;
uniform sampler2D uNatural;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vTeamColor;
varying float vTeamMask;
varying vec2 vAtlasUv;
void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float ndotl = max(dot(N, normalize(uSunDir)), 0.0);

  vec2 p = vec2(vAtlasUv.x, 1.-vAtlasUv.y)*4.;
  float id = floor(p.x)+4.*floor(p.y);
  vec2 t = clamp((fract(p)-.048)/.904,0.,1.);
  vec3 albedo = vec3(1.);
  #ifdef USE_COLOR
    albedo = vColor.rgb;
  #endif
  if (uHasAtlas > .5) albedo = texture2D(uAtlas, vAtlasUv).rgb;
  vec3 mask = vec3(1.);
  if (uHasNatural > .5 && id < 3.5) {
    if(id<.5) { t.x=fract(t.x*4.); mask=vec3(.80,.89,1.11); }
    else if(id<1.5) { t.x=fract(t.x*4.); mask=vec3(.59,.59,.63); }
    else if(id<2.5) {mask=vec3(.8,.76,.72);}
    else {t.x=fract(t.x*5.);mask=vec3(.67,.69,.72);}
    vec2 grid = vec2(mod(id,2.),floor(id/2.));
    vec2 coord = (grid+.02+.96*t)*.5;
    albedo = texture2D(uNatural, vec2(coord.x,1.-coord.y),-0.65).rgb*mask;
  }
  float occlusion = mix(.36, 1.,smoothstep(.0,.8,vWorldPos.y));
  float facing = .35+.75*ndotl;
  float grain=fract(52.982*fract(dot(floor(vWorldPos.xz*53.+vWorldPos.y*21.),vec2(.06711056,.00583715))));
  albedo *= mix(.86,1.09,grain);
  vec3 teamCol = dot(vTeamColor,vTeamColor)<.01 ? vec3(.018,.04,.24) : vTeamColor;
  teamCol = mix(teamCol,vec3(.015,.034,.26),step(teamCol.r,teamCol.b)*.8);
  albedo=mix(albedo,teamCol*(.6+.6*grain),vTeamMask);
  vec3 rgb=albedo*facing*occlusion;
  if(abs(id-8.)<.1) rgb=vec3(.035,.015,.006);
  if(abs(id-6.)<.1) rgb=mix(vec3(1.,.17,.012),vec3(1.,.84,.18),clamp(grain*1.1+.57-vWorldPos.y,0.,1.));
  gl_FragColor=vec4(rgb,uOpacity);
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
      uNatural: { value: null },
      uHasNatural: { value: 0 },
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
  // Use the existing atlas while the larger material sheet is in flight.
  const natural = loader.load(baseUrl + "assets/age1/buildings/materials.png", () => {
    material.uniforms.uHasNatural = { value: 1 };
  });
  natural.colorSpace = THREE.SRGBColorSpace;
  natural.anisotropy = 4;
  material.uniforms.uNatural = { value: natural };
  material.addEventListener("dispose", () => natural.dispose());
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
