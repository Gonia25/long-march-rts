/**
 * Age 1 painted materials. Atlas colour also supplies fibre relief and
 * roughness, so all regional kits share one small set of textures.
 */

import * as THREE from "three";
import { BUILDING_WEAR } from "../buildingWear";
import { hearthSun } from "../lighting/lightingRig";
import { sunFilter } from "../lighting/sunFilter";
import { stitchedStandards } from "./emblems";
import { AGE1_ATLAS_URL } from "./atlas";

// Each triangle belongs to one cut of the sheet. Source and fallback
// coordinates travel together, so a missing texture never changes the kit.
const VERT = /* glsl */ `
#include <common>
#ifdef USE_COLOR
  flat varying vec3 vColor;
#endif
#include <shadowmap_pars_vertex>
uniform float uTime;
uniform float uHasNatural;
uniform vec3 uSunDir;
attribute float teamMask;
attribute vec2 craftUv;
attribute vec2 finish;
attribute vec4 instanceTeamColor;
varying vec4 vSheet;
flat varying vec4 vFinish;
flat varying vec4 vInk;
varying vec4 vLocal;
#ifdef HEARTH_LIGHT
  varying vec3 vLight;
#else
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
#endif
void main() {
  vLocal = vec4(position,finish.y*(1./255.));
  vec2 p = vec2(uv.x,1.-uv.y)*4.;
  float tile = finish.x;
  vec2 t = (fract(p)-.048)/.904;
  #ifdef MASONRY_PAINT
    // Masonry uses one shared set of sheet coordinates.
    vSheet = vec4(uv,t);
  #else
    vSheet = vec4(uHasNatural>.5 ? craftUv : uv, t);
  #endif
  vec3 N = normal;
  float grain = 1.;
  vec4 local = vec4(position, 1.);
  // MASONRY_MOTION
  #ifndef MASONRY_PAINT
    // The stalks and pinned cloth bow to the breeze. A suspended target's
    // two faces and all its rim points share a rigid side-to-side swing.
    if (tile==18. || (teamMask>0. && teamMask<.01)) {
      float phase=0.;
      #ifdef USE_INSTANCING
        phase=dot(instanceMatrix[3].xz,vec2(.72,.54));
      #endif
      if(teamMask>.005 && teamMask<.01) {
        float shift=sin(uTime*1.95+phase);
        local.xy+=vec2(.039*shift,.009*shift*shift);
      }else{
        float loose=tile==18.?smoothstep(.187,.691,position.y):t.y;
        float bend=sin(uTime*2.35+phase-3.63*position.z+1.79*position.x);
        local.x+=loose*.041*bend;
        local.z+=loose*.028*sin(uTime*1.7+phase-position.x);
      }
    }
  #endif
  if (tile==14.) {
    // The sheet counts downwards. Pin the rail and move the hem.
    float loose=clamp(t.y,0.,1.);
    float phase=position.x*7.4+position.z*2.7;
    #ifdef USE_INSTANCING
      phase+=dot(instanceMatrix[3].xz,vec2(.72,.54));
    #endif
    float ripple=sin(uTime*3.1+phase+loose*4.6);
    float gust=sin(uTime*1.17+phase*.47);
    local.z += loose*(.037*ripple+.027*gust+.015);
    local.x += .032*loose*loose*gust;
    local.y += .017*loose*ripple*gust;
  }
  #ifdef USE_INSTANCING
    grain = .84 + .237*fract(dot(instanceMatrix[3].xz, vec2(.352,.754)));
    local = instanceMatrix * local;
    N = mat3(instanceMatrix) * N;
  #endif
  // These are constant over each face. Flat interpolation avoids
  // interpolating owner, dye, grain and sheet identity at every fragment.
  // RGB-only instance batches supply w=1, hence no damage.
  vFinish = vec4(tile, grain, min(1.,fract(instanceTeamColor.w)*2.),
                 max(0.,floor(instanceTeamColor.w)-1.));
  #ifdef USE_COLOR
    vColor = color.rgb;
    if (tile==0.) {
      vColor *= mix(vec3(.714,.619,.585),vec3(.992,.966,1.031),smoothstep(.862,1.04,grain));
    }
  #endif
  #ifdef MASONRY_PAINT
    vInk = vec4(0.,0.,0.,teamMask);
  #else
    vInk = vec4(0.,0.,0.,step(.5,teamMask));
  #endif
  if (teamMask>.5) {
    vec3 team = instanceTeamColor.rgb;
    vInk.rgb = team.b>max(team.r,team.g) || dot(team,team)<.01 ?
      vec3(.029,.067,.182) : pow(team,vec3(2.2))*.71+vec3(.016,.006,.003);
  }
  vec4 worldPosition = modelMatrix * local;
  vec4 mvPosition = viewMatrix * worldPosition;
  gl_Position = projectionMatrix * mvPosition;
  vec3 facing = normalize(mat3(modelMatrix) * N);
  #ifdef HEARTH_LIGHT
    // Broad lighting coefficients travel with the vertices. Keep shadow
    // visibility per fragment so a moving shade still follows the roof.
    float ground = mix(.454,1.,smoothstep(-.04,.42,position.y));
    vLight = vec3(facing.y,max(dot(facing,uSunDir),0.),ground);
  #else
    vWorldPos = worldPosition.xyz;
    vWorldNormal = facing;
  #endif
  vec3 transformedNormal = mat3(viewMatrix) * facing;
  #include <shadowmap_vertex>
}
`;

const FRAG = /* glsl */ `
#include <common>
#ifdef USE_COLOR
  flat varying vec3 vColor;
#endif
uniform bool receiveShadow;
#include <packing>
${sunFilter}
#include <shadowmask_pars_fragment>
uniform float uTime;
uniform float uPulse;
uniform float uOpacity;
uniform float uShadowLift;
uniform vec3 uSunDir;
uniform float uHasAtlas;
uniform sampler2D uAtlas;
uniform sampler2D uFlags;
uniform float uHasFlags;
varying vec4 vSheet;
flat varying vec4 vFinish;
flat varying vec4 vInk;
varying vec4 vLocal;
#ifdef HEARTH_LIGHT
  varying vec3 vLight;
#else
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
#endif
${BUILDING_WEAR}
void main() {
  float vTeamMask = vInk.w;
  vec3 vDye = vInk.rgb;
  float vGrain = vFinish.y;
  float vDamage = vFinish.z;
  int id = int(vFinish.x);
  vec2 t = vSheet.zw;
  // One filtered tap for the whole village, including roof courses.
  // The original sheet remains the fallback on a failed offline decode.
  vec3 albedo = vec3(.30,.18,.088);
  if (uHasAtlas>.5) albedo = texture2D(uAtlas,vSheet.xy,-.21).rgb;
  float shadow = getShadowMask();
  #ifdef HEARTH_LIGHT
    float up = vLight.x;
    float sun = vLight.y*shadow;
    float ao = vLight.z;
  #else
    vec3 N = normalize(vWorldNormal);
    // Reuse the same tap for a bounded surface gradient on close High
    // views. Retire it when the relief is smaller than a screen pixel.
    float relief = albedo.g * (id==3 ? .043 : id==0 ? .018 : .025);
    vec3 dpdx = dFdx(vWorldPos), dpdy = dFdy(vWorldPos);
    vec3 tx = cross(dpdy,N), ty = cross(N,dpdx);
    float det = dot(dpdx,tx);
    vec3 slope = (tx*dFdx(relief)+ty*dFdy(relief))*sign(det) / max(abs(det),.000001);
    float detail = 1. - smoothstep(.001,.0064,min(dot(dpdx,dpdx),dot(dpdy,dpdy)));
    N = normalize(N-detail*slope*inversesqrt(1.+3.8*dot(slope,slope)));
    float up = N.y;
    float sun = max(dot(N,uSunDir),0.) * shadow;
    float ao = mix(.36,1.,smoothstep(-.04,.48,vLocal.y));
  #endif
  ao *= vLocal.w;
  vec3 sky = mix(vec3(.21,.16,.13),vec3(.455,.53,.64),up*.5+.5);
  vec3 light = sky*mix(.76,1.,shadow)+vec3(1.68,1.425,1.043)*sun;
  if (id == 0) {
    // A shadow under the preceding course, bright broken ends towards
    // the hem. The straw texture itself provides the bundle variation.
    float fibre = smoothstep(.185,.65,albedo.r);
    float hem = t.y-.13*(fibre-.4);
    float ridge = smoothstep(.0,.32,hem);
    float end = smoothstep(.82,1.026,hem);
    ao *= (.76 + .24*ridge) * (1.-.33*end);
    albedo *= (.839 + .212*fibre) * vec3(.924,.874,.912);
  } else if (id == 2) {
    float cut = smoothstep(.72,1.,up);
    albedo *= mix(vec3(.746,.816,.864),vec3(.959,.942,.91),cut);
    ao *= .71 + .29*smoothstep(.012,.48,vLocal.y);
  } else if (id == 3) {
    albedo = clamp((albedo-.26)*1.56+.235,.057,.79);
    ao *= .51+.49*smoothstep(.035,.34,vLocal.y+.21*albedo.r);
  } else if (id == 4) {
    albedo = vec3(.175,.110,.061)*(.65+1.6*albedo.g);
  } else if (id == 5) {
    float border = 1.-smoothstep(.023,.072,abs(t.y-.83));
    vec3 wool = mix(vec3(.33,.21,.13),vDye*.86+vec3(.012,.01,.009),vTeamMask);
    albedo *= mix(wool,vec3(.36,.217,.097),border*.68);
    ao *= .48+.52*smoothstep(.02,.33,t.y);
  } else if (id == 8) {
    albedo *= .20;
  } else if (id == 10) {
    // Pale backlit grain catches the sky between the dense rows.
    float ripe = 1.-smoothstep(.17,.663,t.y);
    albedo = (.311+.66*albedo.g) * mix(vec3(.46,.56,.275),vec3(1.19,1.013,.654),ripe);
    light += vec3(.205,.181,.117)*(1.-sun);
  } else if (id == 18) {
    light += vec3(.147,.122,.076)*(1.-sun);
  } else if (id == 14) {
    if (uHasFlags>.5) {
      float seal=mod(vFinish.w,16.);
      // Canvas and the folded cloth both count down from the top.
      // Leave the corners free of ink. The sewn motif sits above the split.
      vec2 uv=(t-vec2(.5,.425))*vec2(1.265,1.72)+.5;
      float trim=1.-smoothstep(.003,.019,abs(min(t.x,1.-t.x)-.047));
      vec2 cell=vec2(mod(seal,4.),floor(seal*.25));
      vec2 st=(cell+clamp(uv,.012,.988))*.25;
      float motif=texture2D(uFlags,st,-.32).a;
      float folds=.611+.646*albedo.g;
      albedo=mix(vDye*1.18,vec3(.81,.703,.49),max(.39*trim,motif));
      albedo*=folds*(.931+.095*cos(t.x*14.+t.y*1.8+uTime*1.48));
    } else {
      albedo=vDye*(.459+1.37*albedo.g);
    }
  } else if (id==1 || id==9 || id==15) {
    ao *= .54+.37*smoothstep(.03,.34,vLocal.y);
    if(id!=15) ao *= .28+.72*smoothstep(.04,.40,t.y);
  }
  if(id!=5 && id!=14) albedo=mix(albedo,vDye*(.64+.50*albedo.g),vTeamMask);
  vec3 rgb=albedo*light*ao*vGrain;
  #ifdef HEARTH_UNGRADED
    // Low has no post grade. Retain its warm sun but mute the orange
    // cast of exposed timber and reeds, lifting the cool side of posts.
    float grey = dot(rgb,vec3(.29,.59,.12));
    rgb = mix(rgb,vec3(grey),.138)*vec3(.88,.926,.969);
  #endif
  #ifdef USE_COLOR
    rgb *= vColor.rgb;
    if(id==9 && vColor.r>.99 && vColor.g>.86) {
      // Carved bone and shell catch the sky even under the gable.
      float worn=.766+.519*albedo.r;
      rgb = vec3(.793,.67,.509)*(.338+.654*sun+.20*up)*worn;
    } else if(id==9 && vColor.r>.99 && vColor.b<.36) {
      rgb = vec3(.81,.344,.082)*(.52+.53*sun+.13*up);
    } else if(id==8 && vColor.r>.99 && vColor.b<.23) {
      // The doorway screen is lit through two rows of pierced wicker.
      vec2 bars=abs(fract(t*vec2(4.,2.))-.5);
      float pane=1.-smoothstep(.281,.448,max(bars.x,bars.y));
      rgb=vec3(.069,.026,.008)+vec3(.636,.279,.066)*pane*(.76+.18*uPulse);
    } else if(id==15 && vColor.r>.98 && vColor.g<.158) {
      // Burned-in guardian beneath the wicker binding on marked stakes.
      vec2 q=vec2(abs(t.x-.5),t.y);
      float brow=1.-smoothstep(.052,.093,abs(q.x*.497+q.y-.361));
      float eyes=1.-smoothstep(.037,.096,length(q-vec2(.197,.371)));
      float bill=1.-smoothstep(.017,.062,abs(1.724*q.x+q.y-.856));
      rgb=mix(vec3(.109,.041,.018),vec3(.831,.528,.261),max(max(brow,bill),eyes))*light*ao;
    } else if(id==10 && vColor.r>.995 && vColor.b<.09) {
      float straw=fract(t.y*13.-uTime*2.85+.29*sin(t.x*26.));
      rgb=vec3(.663,.334,.064)*light*(.67+.33*straw+.17*albedo.g);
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
      rgb *= vec3(2.17,1.72,1.04);
      #ifdef HEARTH_LIGHT
        float facet = .74*up+.29*sun;
      #else
        float facet = dot(N,normalize(vec3(-.26,.9,.42)));
      #endif
      rgb+=vec3(.39,.295,.148)*pow(max(0.,facet),9.);
    }
  #endif
  #ifndef HEARTH_LIGHT
    if(id==0 || id==2 || id==5 || id==7 || id==13) {
      vec3 V = vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z);
      vec3 H = normalize(V+uSunDir);
      float nh = max(dot(H,N),0.);
      float fourth = nh*nh*nh*nh;
      float glint = fourth*fourth;
      glint *= glint;
      float rough = id==0 ? .011+.048*albedo.g : .025+.074*albedo.g;
      float edge = max(0.,1.-abs(dot(V,N)));
      float grazing = edge*edge*edge;
      rgb += vec3(1.,.801,.517) * (rough*glint+.064*grazing)*sun*ao;
    }
  #endif
  // Reuse the hearth pulse on the two entrances with an actual fire.
  // Other timber, including unfinished scaffolds, stays in natural light.
  float lights = mod(vFinish.w,64.);
  if (lights>=16. && vLocal.z>.58 && vLocal.y<1.97 && abs(vLocal.x)<1.52) {
    vec3 rel = lights<32. ? vLocal.xyz-vec3(0.,.49,2.14) :
                              (vLocal.xyz-vec3(0.,.255,1.20))*1.76;
    float heat = max(0.,1.-length(rel*vec3(.83,.89,1.30)));
    float spill = max(0.,1.-length(rel*vec3(.66,.68,1.06)));
    rgb += vec3(1.,.25,.025)*heat*heat*uPulse*(.095+albedo.r*2.1);
    rgb += vec3(1.,.26,.04)*spill*uPulse*(.037+albedo.r*.91);
  }
  if(id==6)rgb=vec3(1.,.20,.005)*uPulse;
  // A spreading char line and the glowing ridges underneath it. Lock the
  // pattern to the mesh so a zoom, pan or repair never swims across the roof.
  if(vDamage>.04 && vLocal.y>.046 && id!=6 && id!=14) {
    rgb = weatherShell(rgb,vLocal.xyz,vFinish,albedo.g,false,vInk.w>.5);
  }
  if(vDamage>.12 && vLocal.y>.08 && id!=6 && id!=14 && mod(floor(vFinish.w/64.),8.)<=1.) {
    vec3 lp=vLocal.xyz;
    float grain=sin(9.7*lp.x-6.3*lp.z+lp.y*3.1)*sin(7.6*lp.y+2.7*lp.x+11.5*lp.z);
    float warp=sin(2.4*lp.z+2.15*lp.x+.41*lp.y)+.4*sin(lp.z*5.-3.*lp.y);
    float front=vDamage-.51+.07*grain+.18*warp-.078*lp.x;
    float charring=smoothstep(-.16,.19,front);
    float rough=clamp(dot(albedo,vec3(.43,.58,.21)),0.,1.);
    rgb=mix(rgb,rgb*vec3(.19,.109,.081)+.007,charring);
    float hot=(1.-smoothstep(.01,.11,abs(front)))*smoothstep(.45,.77,vDamage);
    float glow=smoothstep(.57,.98,vDamage)*max(0.,grain-.42);
    rgb+=vec3(.97,.172,.008)*uPulse*(hot*.49+glow*.32)*(.25+.75*rough);
  }
  // The linear post-pass lifts the darkest values only slightly. Preserve
  // detail in rope, stone and charcoal below a deep eave.
  gl_FragColor = vec4(rgb+uShadowLift,uOpacity);
  #include <colorspace_fragment>
}
`;

export function createAge1BuildingMaterial(graded = true, lightweight = !graded): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    defines: { ...(lightweight ? { HEARTH_LIGHT: 1 } : {}), ...(!graded ? { HEARTH_UNGRADED: 1 } : {}) },
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      uTime: {value: 0},
      uSunDir: { value: hearthSun() },
      uShadowLift: { value: graded ? .036 : 0 },
      uSunColor: { value: new THREE.Color(1.0, 0.96, 0.88) },
      uAmbient: { value: new THREE.Color(0.4, 0.36, 0.3) },
      uPulse: { value: 1 },
      uOpacity: { value: 1 },
      uRimPower: { value: 2.2 },
      uOutlineWidth: { value: 0.18 },
      uHasAtlas: { value: 0 },
      uAtlas: { value: null },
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
  const flags=stitchedStandards(document,64);
  if(flags){
    const sheet=new THREE.CanvasTexture(flags);
    sheet.flipY=false;
    material.uniforms.uFlags!.value=sheet;
    material.uniforms.uHasFlags!.value=1;
    material.addEventListener("dispose",()=>sheet.dispose());
  }
  const url = `${baseUrl}${AGE1_ATLAS_URL}`;
  const loader = new THREE.TextureLoader();
  const anisotropy = material.defines.HEARTH_LIGHT ? 1 : 2;
  // Only one of the two layouts is resident. Fall back to the original
  // painted sheet on decode or network failure, including on older Safari.
  let disposed = false;
  const ready = (texture: THREE.Texture, natural: boolean) => {
    if (disposed) { texture.dispose(); return; }
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = anisotropy;
    texture.needsUpdate = true;
    material.uniforms.uAtlas!.value = texture;
    material.uniforms.uHasAtlas!.value = 1;
    material.uniforms.uHasNatural!.value = natural ? 1 : 0;
    material.addEventListener("dispose", () => texture.dispose());
    onLoaded?.(texture);
  };
  material.addEventListener("dispose", () => { disposed = true; });
  loader.load(baseUrl + "assets/age1/buildings/timberwork.webp", t => ready(t,true), undefined, () => {
    if (!disposed) loader.load(url, t => ready(t,false));
  });
}

export const AGE1_BUILDING_VERTEX_SHADER = VERT;
export const AGE1_BUILDING_FRAGMENT_SHADER = FRAG;
