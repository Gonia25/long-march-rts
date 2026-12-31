/**
 * Age 1 painted materials. Atlas colour also supplies fibre relief and
 * roughness, so all regional kits share one small set of textures.
 */

import * as THREE from "three";
import { hearthSun } from "../lighting/lightingRig";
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
uniform float uShadowLift;
uniform vec3 uSunDir;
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
  vec3 V = normalize(cameraPosition-vWorldPos);
  vec3 L = uSunDir;
  float relief = 0.;
  float fibre = 0.;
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
    float wave = a.x*31.416 + .28*sin(t.y*5.+vGrain*80.);
    float bundles = cos(wave) * .68 + cos(wave*2.+.78)*.32;
    fibre = smoothstep(.20,.55,straw.r);
    // The binder draws the upper reed ends together. Let the lower
    // ends stand proud, with broader grooves between tied bundles.
    relief = .022*straw.g + bundles*mix(.023,.008,t.y);
    albedo=mix(straw,worn,.205)*vec3(1.118,1.037,.947);
    albedo *= (.995+.118*bundles)*mix(.89,1.15,fibre);
    // Burnished stems catch light at the loose ends. A variable
    // rain-line breaks up the repeated rings in each course.
    float edge=t.y-.13*(fibre-.38)-.068*bundles;
    albedo*=mix(.48,1.,smoothstep(.0,.197,edge));
    albedo*=mix(1.,.37,smoothstep(.645,1.,edge));
    albedo*=mix(vec3(.923,.842,.761),vec3(1.16,1.18,1.14),smoothstep(.875,1.026,vGrain));
  } else if(id==1 || id==13) {
    albedo=craft(t,vec4(512.,768.,256.,256.));
    // Uneven tension in the stretched hide between supporting poles.
    float tension=sin(6.283*t.x)*sin(3.142*t.y);
    relief=.028*albedo.r+.046*tension;
  } else if(id==2) {
    albedo=craft(t,vec4(0.,512.,256.,512.));
    relief=albedo.r*.031;
    fibre=smoothstep(.10,.46,albedo.g);
    // The end grain bleaches in the sun. Splashed soil collects on
    // uprights and lashings near the sill.
    float cap=smoothstep(.78,.995,N.y);
    albedo*=mix(vec3(.891,.935,.984),vec3(1.19,1.16,1.12),cap+.15*fibre);
    albedo*=mix(.68,1.,smoothstep(.02,.54,vLocal.y+.12*fibre));
    albedo=mix(albedo,vec3(dot(albedo,vec3(.34,.52,.14))),.13);
  } else if(id==3) {
    albedo=craft(t,vec4(256.,512.,256.,256.));
    relief=albedo.g*.043;
    // A subdued damp line with irregular rising stains at stone bases.
    float wet=1.-smoothstep(.035,.34,vLocal.y+.21*albedo.r);
    albedo*=mix(vec3(1.),vec3(.56,.62,.54),wet);
  } else if(id==4) {
    // Clay floors take a little of the surrounding soil. Break up the
    // edge of a work yard so the training rack sits on the earth.
    vec2 yard = vLocal.xz;
    vec3 grit=craft(fract(yard*.37),vec4(256.,512.,256.,256.));
    albedo = vec3(.175,.110,.061)*(.65+1.6*grit.g);
    if(abs(vLocal.y-.021)<.0005 && length(2.*t-1.)>.75+grit.g*.41+.06*sin(12.*yard.x+4.*yard.y)) discard;
  } else if(id==5) {
    vec3 linen=craft(t,vec4(768.,512.,256.,256.));
    float selvage=1.-smoothstep(.023,.072,abs(t.y-.83));
    float fringe=1.-smoothstep(.12,.38,t.y);
    vec3 wool=mix(vec3(.33,.21,.13),dye*.78+vec3(.018,.013,.009),vTeamMask);
    wool=mix(wool,vec3(.36,.217,.097),selvage*.73+fringe*.41);
    float crease=cos(37.7*t.x+.66*sin(t.y*4.6+vGrain*36.));
    wool*=.945+.15*crease;
    albedo=linen*wool;
    relief=linen.g*.027+.009*crease;
    fibre=.29*linen.g;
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
    relief=.019*albedo.g;
  } else {
    if(uHasAtlas>.5) albedo=texture2D(uAtlas,vAtlasUv).rgb;
  }
  if(id!=5 && id!=14) albedo=mix(albedo,dye*(.64+.50*albedo.g),vTeamMask);
  // Screen derivatives give a world-space surface gradient. Limit
  // steep strokes, and retire sub-pixel relief in the distant view.
  vec3 dpdx = dFdx(vWorldPos), dpdy = dFdy(vWorldPos);
  vec3 tx = cross(dpdy,N), ty = cross(N,dpdx);
  float det = dot(dpdx,tx);
  vec3 slope = (tx*dFdx(relief)+ty*dFdy(relief))*sign(det) / max(abs(det),.000001);
  float detail = 1.-smoothstep(.032,.080,min(length(dpdx),length(dpdy)));
  N = normalize(N-detail*slope*inversesqrt(1.+3.8*dot(slope,slope)));
  float shadow=getShadowMask();
  float sun=max(dot(N,L),0.)*shadow;
  float hemi=clamp(N.y*.5+.5,0.,1.);
  float ao=mix(.36,1.,smoothstep(-.04,.48,vWorldPos.y));
  vec3 sky=mix(vec3(.21,.16,.13),vec3(.455,.53,.64),hemi);
  vec3 light=sky*mix(.76,1.,shadow)+vec3(1.68,1.425,1.043)*sun;
  if(id==0){
    // Weathering varies with local exposure, without shimmer on camera pans.
    float reed=sin(vLocal.z*7.7+vLocal.x*9.+vGrain*81.)*sin(vLocal.y*5.2+vLocal.z*.91);
    albedo*=1.+.166*reed;
    // Drier reed ends take a warm sheen where they turn toward the sun.
    albedo*=mix(vec3(.904,.86,.825),vec3(1.11,1.06,.984),smoothstep(.25,.87,sun));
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
      // Small spring or pail. Broken sky reflections, a gravel shelf
      // and a dark wet meniscus inside the ring of stones.
      vec2 pool=t-.5;
      float radius=length(pool);
      vec2 waves=vec2(pool.x*24.+pool.y*17.,pool.y*49.-pool.x*7.);
      float drift=sin(waves.x+uTime*.79)+.48*sin(pool.y*37.-uTime*.62);
      float glint=sin(waves.y+1.5*drift+uTime*1.2);
      float sky=smoothstep(-.15,.58,pool.y-pool.x*.3+.12*drift);
      rgb=mix(vec3(.012,.067,.077),vec3(.099,.181,.214),sky);
      rgb=mix(rgb,vec3(.13,.17,.115),smoothstep(.23,.52,radius+.05*drift)*.67);
      rgb+=vec3(.22,.24,.225)*smoothstep(.78,1.,glint)*smoothstep(.1,1.2,drift);
      rgb*=mix(.73,1.,shadow)*(1.-.69*smoothstep(.30,.465,radius));
    } else if(id==3 && vColor.r>.86 && vColor.b<.2) {
      rgb *= vec3(1.95,1.53,.92);
      float facet = dot(N,normalize(vec3(-.26,.9,.42)));
      rgb+=vec3(.54,.42,.23)*pow(max(0.,facet),9.);
    }
  #endif
  if(id==0 || id==2 || id==5 || id==7 || id==13) {
    vec3 H=normalize(V+L);
    float glint=pow(max(dot(H,N),0.),id==0 ? 12. : 18.);
    float rough=(id==0 ? .044+.158*fibre : .035+.068*fibre);
    float grazing=pow(1.-abs(dot(V,N)),3.);
    rgb+=vec3(1.,.801,.517) * (rough*glint+.071*grazing)*sun*ao;
  }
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
  gl_FragColor = vec4(rgb+uShadowLift,uOpacity);
  #include <colorspace_fragment>
}
`;

export function createAge1BuildingMaterial(graded = true): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      uTime: {value: 0},
      uSunDir: { value: hearthSun() },
      uShadowLift: { value: graded ? .036 : 0 },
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
