/**
 * Age 1 building material: atlas albedo, team-color mask, and the same
 * graphic rim lighting used by Wave 1 InstancedMesh batches.
 */

import * as THREE from "three";
import { stitchedStandards } from "./emblems";
import { AGE1_ATLAS_URL } from "./atlas";

const VERT = /* glsl */ `
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <shadowmap_pars_vertex>
uniform float uTime;
attribute float teamMask;
// RGB is the team dye. The optional fourth component indexes the banner
// atlas (a normal vec3 attribute supplies w=1, the Riverfolk crest).
attribute vec4 instanceTeamColor;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vTeamColor;
varying float vEmblem;
varying float vDamage;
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
  vTeamColor = instanceTeamColor.rgb;
  vEmblem = clamp(floor(instanceTeamColor.w)-1.,0.,15.);
  vDamage = min(1.,fract(instanceTeamColor.w)*2.);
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
  vec3 transformedNormal = (viewMatrix * vec4(vWorldNormal,0.)).xyz;
  vec4 worldPosition = worldPos;
  #include <shadowmap_vertex>
}
`;

const FRAG = /* glsl */ `
#include <common>
#include <color_pars_fragment>
uniform bool receiveShadow;
#include <packing>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
uniform float uTime;
uniform float uOpacity;
uniform float uHasAtlas;
uniform float uHasNatural;
uniform sampler2D uAtlas;
uniform sampler2D uNatural;
uniform sampler2D uFlags;
uniform float uHasFlags;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying vec3 vTeamColor;
varying float vEmblem;
varying float vDamage;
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
    // Bleached reeds over the darker, humid lower courses. A second
    // sampling frequency hides the seams without a second texture.
    vec2 a = t;
    a.x += t.x*(1.-t.x)*(.075*sin(4.*t.y+vGrain*31.)+.18*(vGrain-.94));
    vec3 straw=craft(a,vec4(0.,0.,1024.,512.));
    vec3 worn=craft(vec2(.26+a.x*.59+.10*t.y,.15+.81*t.y),vec4(0.,0.,1024.,512.));
    albedo=mix(straw,worn,.19)*vec3(.98,.995,1.04);
    albedo*=mix(.49,1.,smoothstep(.03,.24,t.y));
    albedo*=mix(1.,.37,smoothstep(.68,1.,t.y));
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
    if(uHasFlags>.5) {
      float seal=floor(vEmblem+.5);
      vec2 uv=vec2(t.x,(1.-t.y-.4)*1.61+.5);
      float edge=min(t.x,1.-t.x);
      float trim=1.-smoothstep(.008,.028,abs(edge-.06));
      vec2 cell=vec2(mod(seal,4.),floor(seal*.25));
      vec2 st=(cell+clamp(uv,.012,.988))*.25;
      float motif=texture2D(uFlags,st,-.32).a;
      float fold=.82+.17*cos(t.x*12.+t.y+uTime*1.48);
      albedo=mix(dye*1.35,vec3(1.,.823,.457),max(trim,motif))*fold;
    } else {
      albedo=mix(icon,dye*(.37+icon.b*1.6),smoothstep(.04,.18,icon.b-icon.r));
    }
  } else if(id==15) {
    albedo=craft(t,vec4(256.,768.,256.,256.));
  } else {
    if(uHasAtlas>.5) albedo=texture2D(uAtlas,vAtlasUv).rgb;
  }
  if(id!=5 && id!=14) albedo=mix(albedo,dye*(.64+.50*albedo.g),vTeamMask);
  // Upper left light, cool skylight, ambient occlusion under every overhang.
  float shadow=getShadowMask();
  float sun=max(dot(N,normalize(vec3(-.74,.66,.38))),0.)*shadow;
  float hemi=clamp(N.y*.5+.5,0.,1.);
  float ao=mix(.47,1.,smoothstep(-.04,.52,vWorldPos.y));
  vec3 light=mix(vec3(.22,.18,.135),vec3(.53,.58,.67),hemi)
    *mix(.76,1.,shadow)+vec3(1.42,1.29,1.01)*sun;
  if(id==0){
    // Weathering varies with local exposure, without shimmer on camera pans.
    float reed=sin(vLocal.z*7.7+vLocal.x*9.+vGrain*81.)*sin(vLocal.y*5.2+vLocal.z*.91);
    albedo*=1.+.118*reed;
  }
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
    if(id==9 && vColor.r>.99 && vColor.g>.86) {
      // Carved bone and shell catch the sky even under the gable.
      rgb = vec3(.79,.655,.423)*(.49+.53*sun+.17*N.y);
    } else if(id==9 && vColor.r>.99 && vColor.b<.36) {
      rgb = vec3(.81,.344,.082)*(.52+.53*sun+.13*N.y);
    } else if(id==3 && vColor.r<.025 && vColor.b>.98) {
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
  float spill = max(0.,1.-length(rel*vec3(.66,.68,1.06)));
  rgb += vec3(1.,.25,.025)*heat*heat*flicker*(.095+albedo.r*2.1);
  rgb += vec3(1.,.26,.04)*spill*flicker*(.037+albedo.r*.91);
  if(id==6)rgb=vec3(1.,.20,.005)*flicker;
  // A spreading char line and the glowing ridges underneath it. Lock the
  // pattern to the mesh so a zoom, pan or repair never swims across the roof.
  if(vDamage>.12 && vLocal.y>.08 && id!=6 && id!=14) {
    vec3 lp=vLocal;
    float grain=sin(9.7*lp.x-6.3*lp.z+lp.y*3.1)*sin(7.6*lp.y+2.7*lp.x+11.5*lp.z);
    float warp=sin(2.4*lp.z+2.15*lp.x+.41*lp.y)+.4*sin(lp.z*5.-3.*lp.y);
    float front=vDamage-.51+.07*grain+.18*warp-.078*lp.x;
    float charring=smoothstep(-.16,.19,front);
    float rough=clamp(dot(albedo,vec3(.43,.58,.21)),0.,1.);
    rgb=mix(rgb,rgb*vec3(.19,.109,.081)+.007,charring);
    float hot=(1.-smoothstep(.01,.11,abs(front)))*smoothstep(.45,.77,vDamage);
    float glow=smoothstep(.57,.98,vDamage)*max(0.,grain-.42);
    rgb+=vec3(.97,.172,.008)*flicker*(hot*.49+glow*.32)*(.25+.75*rough);
  }
  // The linear post-pass lifts the darkest values only slightly. Preserve
  // detail in rope, stone and charcoal below a deep eave.
  gl_FragColor = vec4(rgb+vec3(.036,.0345,.0315),uOpacity);
  #include <colorspace_fragment>
}
`;

export function createAge1BuildingMaterial(): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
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
      uFlags: { value: null },
      uHasFlags: { value: 0 },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    lights: true,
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
  const flags=stitchedStandards(document);
  if(flags){
    const sheet=new THREE.CanvasTexture(flags);
    sheet.flipY=false;
    material.uniforms.uFlags!.value=sheet;
    material.uniforms.uHasFlags!.value=1;
    material.addEventListener("dispose",()=>sheet.dispose());
  }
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
