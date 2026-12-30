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
uniform float uTime;
attribute float teamMask;
attribute vec3 instanceTeamColor;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vTeamColor;
varying float vTeamMask;
varying vec2 vAtlasUv;
varying vec3 vLocal;
varying float vGrain;
void main() {
  vLocal=position;
  vGrain=1.;
  #ifdef USE_INSTANCING
    vGrain=.88+.16*fract(dot(instanceMatrix[3].xz, vec2(.352,.754)));
  #endif
  vTeamMask = teamMask;
  vTeamColor = instanceTeamColor;
  vAtlasUv = uv;
  #include <color_vertex>
  #include <beginnormal_vertex>
  #include <begin_vertex>
  // Banner hems catch the breeze, the top rail remains pinned.
  if(uv.x>.5 && uv.x<.75 && uv.y<.25) {
    float loose=1.-clamp((uv.y-.012)/.226,0.,1.);
    transformed.z += loose*.034*sin(uTime*3.1+position.x*11.+loose*4.6);
  }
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
uniform float uTime;
uniform float uOpacity;
uniform float uHasAtlas;
uniform float uHasNatural;
uniform sampler2D uAtlas;
uniform sampler2D uNatural;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vTeamColor;
varying float vTeamMask;
varying vec2 vAtlasUv;
varying vec3 vLocal;
varying float vGrain;

// Texture coordinates are authored per segment. Leave a gutter for mipmaps.
vec3 craft(vec2 uv, vec4 bounds) {
  vec2 texel = bounds.xy + 4.0 + uv * (bounds.zw - 8.0);
  return texture2D(uNatural, vec2(texel.x, 1024.0 - texel.y) / 1024.0, -.45).rgb;
}
void main() {
  vec3 N = normalize(vWorldNormal);
  vec2 p = vec2(vAtlasUv.x, 1.-vAtlasUv.y)*4.;
  int id = int(floor(p.x)+4.*floor(p.y));
  vec2 t = clamp((fract(p)-.048)/.904,0.,1.);
  vec3 team = dot(vTeamColor,vTeamColor)<.01 ? vec3(.14,.29,.88) : vTeamColor;
  vec3 dye = pow(team,vec3(2.2));
  if(team.b>team.r && team.b>team.g) dye = mix(dye,vec3(.022,.038,.36),.94);
  vec3 albedo = vec3(.30,.18,.088);
  if(uHasNatural<.5) {
    if(uHasAtlas>.5) albedo=texture2D(uAtlas, vAtlasUv).rgb;
    albedo=mix(albedo,dye,vTeamMask);
  } else if(id==0) {
    albedo=craft(t,vec4(0.,0.,1024.,512.))*vec3(.90,.90,.94);
    albedo*=mix(.39,1.,smoothstep(.02,.27,t.y));
    albedo*=mix(1.,.45,smoothstep(.73,1.,t.y));
  } else if(id==1 || id==13) {
    albedo=craft(t,vec4(512.,768.,256.,256.));
  } else if(id==2) {
    albedo=craft(t,vec4(0.,512.,256.,512.));
  } else if(id==3) {
    albedo=craft(t,vec4(256.,512.,256.,256.));
  } else if(id==5) {
    albedo=craft(t,vec4(768.,512.,256.,256.)) * mix(vec3(.33,.21,.13),dye,vTeamMask);
  } else if(id==7) {
    albedo=craft(t,vec4(768.,768.,128.,128.));
  } else if(id==8) {
    albedo=craft(t,vec4(896.,896.,128.,128.))*.20;
  } else if(id==9) {
    albedo=craft(t,vec4(512.,512.,256.,256.));
  } else if(id==12) {
    albedo=craft(t,vec4(896.,768.,128.,128.));
  } else if(id==14) {
    vec3 icon=craft(t,vec4(768.,896.,128.,128.));
    albedo=mix(icon,dye*(.37+icon.b*1.6),smoothstep(.04,.18,icon.b-icon.r));
  } else if(id==15) {
    albedo=craft(t,vec4(256.,768.,256.,256.));
  } else {
    if(uHasAtlas>.5) albedo=texture2D(uAtlas,vAtlasUv).rgb;
  }
  if(id!=5 && id!=14) albedo=mix(albedo,dye*(.64+.50*albedo.g),vTeamMask);
  // Upper left light, cool skylight, ambient occlusion under every overhang.
  float sun=max(dot(N,normalize(vec3(-.63,.8,.42))),0.);
  float hemi=clamp(N.y*.5+.5,0.,1.);
  float ao=mix(.47,1.,smoothstep(-.04,.52,vWorldPos.y));
  vec3 light=mix(vec3(.25,.19,.15),vec3(.59,.62,.75),hemi)+vec3(1.29,1.14,.91)*sun;
  if(id==1 || id==9 || id==5) {
    // Occlusion from the projecting eave and the raised sill.
    ao *= .28 + .72*smoothstep(.04,.40,t.y);
  }
  if(id==2)ao*=.76;
  // The walls and eaves of a roundhouse shelter the earth and timber even in
  // broad sunlight. Avoid extra draw calls or a second light in the doorway.
  if(id==1 || id==9 || id==15) {
    float base=smoothstep(.03,.34,vLocal.y);
    ao*=mix(.54,.91,base);
  }
  vec3 rgb=albedo*light*ao*vGrain;
  #ifdef USE_COLOR
    rgb *= vColor.rgb;
    if(id==3 && vColor.r<.025 && vColor.b>.98) {
      rgb = mix(vec3(.011,.074,.112),vec3(.093,.191,.21),smoothstep(.15,.43,length(t-.5)));
      float ripple=abs(sin(t.y*13.+t.x*3.+sin(t.x*7.+uTime*1.4)+uTime*1.6));
      rgb+=vec3(.37,.49,.5)*pow(ripple,36.)*(.51+.46*sin(t.x*12.));
    } else if(id==3 && vColor.r>.86 && vColor.b<.2) {
      rgb *= vec3(1.95,1.53,.92);
      float facet = dot(N,normalize(vec3(-.26,.9,.42)));
      rgb+=vec3(.54,.42,.23)*pow(max(0.,facet),9.);
    }
  #endif
  // Local firelight covers only the doorway and front beams of the great hall.
  vec3 rel = vLocal-vec3(0.,.49,2.14);
  float heat = max(0.,1.-length(rel*vec3(.83,.89,1.30)));
  float flicker = 1.+.11*sin(uTime*9.3)+.066*sin(uTime*16.1);
  rgb += vec3(1.,.285,.035)*heat*heat*flicker*(.17+albedo.r*2.35);
  if(id==6)rgb=vec3(1.,.20,.005)*flicker;
  gl_FragColor = vec4(rgb+vec3(.033,.032,.030),uOpacity);
  #include <colorspace_fragment>
}
`;

export function createAge1BuildingMaterial(): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: {value: 0},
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
  // The original atlas also covers materials outside the craft sheet.
  const natural = loader.load(baseUrl + "assets/age1/buildings/craft.webp", () => {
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
