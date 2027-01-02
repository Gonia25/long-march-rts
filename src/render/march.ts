import {createDeathTable,DEATH_TABLE_BYTES} from "./eraUnits/deathAdditionalMotion";
import { ORNAMENT_LIGHT } from "./eraUnits/ornamentMotion";
import * as THREE from "three";
export { MarchPoses, type MarchActionStyle } from "./marchPoses";
export { marchRig, type MarchRig } from "./marchRig";
import { MARCH_LIFT, MARCH_VERTEX, MARCH_HELPERS } from "./eraUnits/motion";
import { SWATCH_BYTES, swatches } from "./eraUnits/surfaces";
import { sunFilter } from "./lighting/sunFilter";
import { STEALTH_ALPHA } from "./teamColors";
import { SIGNATURE_VERTEX } from "./motionSignatures";

// The same directional shadows and linear daylight as the Hearth. Work out
// sky fill, edge light and owner dye at the vertices of the coloured rings.
// One small shared surface sample over the colour pass, no separate pose draw.
// All native actors stand on the same ground plane. Send just the two
// varying matrix coefficients and the translation. A second transform in
// Three's default depth chunk would leave the shadow behind at the origin.
const placement = /* glsl */ `
  vec4 t = instancePlanar;
  mat2 yaw = mat2(t.x,-t.y,t.y,t.x);
  vec3 placed = transformed;
  placed.xz = yaw*transformed.xz+t.zw;
  placed.y += ${MARCH_LIFT};
  vec4 localPosition = vec4(placed,1.);
  vec4 mvPosition = modelViewMatrix * localPosition;
  gl_Position = projectionMatrix * mvPosition;
`;

const vertexShader = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
attribute vec3 instanceTeamColor;
attribute vec4 instanceMarch;
attribute vec4 instancePlanar;
#ifdef MARCH_SIGNATURE
attribute vec4 instanceSignature;
#endif
#ifdef MARCH_PRESENCE
#ifdef MARCH_PRESENCE_UNIFORM
uniform vec4 uPresenceIdle;
uniform vec4 uPresenceGait;
uniform vec4 uPresenceAction;
#else
attribute vec4 instancePresence;
#endif
#endif
attribute vec3 marchMotion;
attribute float teamMask;
uniform float uMarchTime;
uniform vec3 uSunDir;
varying vec3 vSky;
varying vec3 vSun;
varying vec2 vDetail;
${MARCH_HELPERS}
void main(){
  // The packed coordinate names a texel, not its lower-left edge.
  vDetail=(uv*255.+.5)/256.;
  vec3 transformed = position;
  vec3 posedNormal = normal;
  ${MARCH_VERTEX}
  ${SIGNATURE_VERTEX}
  ${placement}
  vec3 n = posedNormal;
  n.xz = yaw*posedNormal.xz;
  n = normalize(n);
  vec4 worldPosition = modelMatrix * localPosition;
  vec3 transformedNormal = mat3(viewMatrix)*n;
  #include <shadowmap_vertex>
  vec3 viewDir = vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z);
  vec3 dye = instanceTeamColor * instanceTeamColor;
  vec3 paint = color * color;
  if (instanceMarch.w<0.) {
    float fall=mod(-instanceMarch.w-1.,2.);
    paint*=1.-.59*smoothstep(.04,.65,fall);
    dye*=1.-.87*smoothstep(.04,.49,fall);
  }
  float value = dot(paint, vec3(.28,.56,.16));
  float finish = mod(floor(teamMask*255.+.5),4.);
  float mask = teamMask - finish*(1./255.);
  // The top six bits are the authored faction panel: don't dilute
  // twice (coverage is already selected by the artist). The bottom
  // two bits encode surface finish, never owner pigment.
  float ownerCoverage = smoothstep(.10,.64,mask);
  vec3 base = mix(paint,dye*(.58+value*.42),ownerCoverage);
  // A soft key on the camera side of the face keeps the eyes legible
  // under a brim. Cool satin on plate and a warm, narrower polished edge
  // help distinguish a lapel from a pauldron at ordinary camera distance.
  float ao = .58+.42*smoothstep(.01,.48,transformed.y);
  float polished = step(1.5,finish);
  float face = float(finish==1.);
  float brass = step(2.5,finish);
  float front = clamp(dot(n,viewDir),0.,1.);
  float rim = 1.-front;
  vec3 sky = mix(vec3(.204,.148,.105),vec3(.48,.531,.657),n.y*.5+.5);
  sky += (.14+.332*face)*front*vec3(1.116,1.,.947);
  float spec = max(0.,dot(n,normalize(uSunDir+viewDir)));
  spec *= spec; spec *= spec; spec *= spec;
  float light = max(0.,.135+.865*dot(n,uSunDir));
  // The polished surfaces carry the cool sky above a low band of
  // reflected earth, like the Hearth regalia. Orthographic view gives
  // one common horizon, evaluated only on the existing vertex rings.
  float height = 2.*front*n.y-viewDir.y;
  float line = max(0.,1.-abs(3.8*height-.41));
  vec3 metal = mix(vec3(.152,.186,.245),vec3(.345,.174,.057),brass);
  vec3 edge = mix(vec3(.038,.044,.067),metal,polished);
  float shine = rim*rim+polished*line*line;
  float finishSettle=confirmedMachineFinish(instanceMarch.w,marchMotion.z,true);
  vSky = (base*sky+edge*shine*finishSettle+dye*ownerCoverage*.11)*ao;
  float highlight=spec*spec;
  highlight=mix(highlight,highlight*highlight,brass);
  vSun = (base*light + (.014+value*.056+polished*.25+brass*.147)*highlight*finishSettle)*vec3(1.29,1.116,.884)*ao;
  if (marchMotion.z==-78.) vSky+=(base*(.89+.44*max(0.,instanceMarch.z))+vec3(.132,.088,.054))*finishSettle;
  vec3 beforeOrnamentLight=vSky;
  ${ORNAMENT_LIGHT}
  if (instanceMarch.w<0.) vSky=mix(beforeOrnamentLight,vSky,confirmedMachineFinish(instanceMarch.w,marchMotion.z,false));
}
`;
const fragmentShader = /* glsl */ `
#include <common>
#include <packing>
uniform bool receiveShadow;
${sunFilter}
#include <shadowmask_pars_fragment>
uniform float uOpacity;
uniform float uShadowLift;
uniform sampler2D uSurface;
varying vec3 vSky;
varying vec3 vSun;
varying vec2 vDetail;
void main() {
  float shade = getShadowMask();
  float grain = texture2D(uSurface,vDetail).r;
  // In the bottom strip the same channel stores distance to a gold
  // thread. The filtered distance gives a smoother line than binary
  // strokes and leaves broad folds in the tinted fabric between them.
  float crest=step(.875,vDetail.y);
  // Let the raised selvage catch a fine glint. The gold inside
  // each device recedes with the cloth in the shadow of the rider.
  float gilt=crest*clamp((grain-.467)*8.,0.,1.)*(1.28-.45*grain)*(.59+.41*shade);
  grain=mix(grain,.519+.325*grain,crest);
  float value = .048 + 2.21*grain*grain;
  vec3 lit = (vSky*(.82+.18*shade)+vSun*shade)*value;
  gl_FragColor = vec4(lit+vec3(.424,.224,.061)*gilt+.82*uShadowLift, uOpacity);
  #include <colorspace_fragment>
}
`;

// Opaque and concealed batches belong to the same renderer. Their first
// visible draw creates one sheet. In a Hearth-only match it never exists.
interface Livery {
  value: THREE.DataTexture | null;
  deathTable:{value:THREE.DataTexture|null};
  users: number;
}
const sheets = new WeakMap<THREE.ShaderMaterial,Livery>();

export function marchSheetBytes(material:THREE.ShaderMaterial):number {
  return (material.uniforms.uSurface?.value ? SWATCH_BYTES : 0)+(material.uniforms.uDeathTable?.value?DEATH_TABLE_BYTES:0);
}

export type PresenceUniforms=readonly [THREE.Vector4,THREE.Vector4,THREE.Vector4];
export function marchMaterial(hearth: THREE.ShaderMaterial, stealth: boolean, foot = false, signature = false, avatar = false, presence = false, presenceUniforms?:PresenceUniforms): THREE.ShaderMaterial {
  const sheet = sheets.get(hearth) ?? {value:null,deathTable:{value:null},users:0};
  sheet.deathTable.value??=createDeathTable();
  sheet.users++;
  sheets.set(hearth,sheet);
  const material = new THREE.ShaderMaterial({
    defines: {...(foot?{MARCH_FOOT:1}:{}),...(signature?{MARCH_SIGNATURE:1}:{}),...(avatar?{MARCH_AVATAR_RHYTHM:1}:{}),...(presence?{MARCH_PRESENCE:1}:{}),...(presenceUniforms?{MARCH_PRESENCE_UNIFORM:1}:{})},
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      uMarchTime: {value: 0},
      uDeathTable:sheet.deathTable,
      uSurface: sheet,
      uSunDir: hearth.uniforms.uSunDir!,
      uShadowLift: hearth.uniforms.uShadowLift!,
      uOpacity: {value: stealth ? STEALTH_ALPHA : 1},
      ...(presenceUniforms?{uPresenceIdle:{value:presenceUniforms[0]},uPresenceGait:{value:presenceUniforms[1]},uPresenceAction:{value:presenceUniforms[2]}}:{}),
    },
    vertexShader, fragmentShader, lights: true, vertexColors: true,
    transparent: stealth, depthWrite: !stealth, toneMapped: false,
  });
  const ready=material.onBeforeRender;
  material.onBeforeRender=()=>{
    sheet.value ??= swatches();
    material.onBeforeRender=ready;
  };
  const release=()=>{
    material.removeEventListener("dispose",release);
    if (--sheet.users===0) {
      sheet.value?.dispose();
      sheet.deathTable.value?.dispose();
      sheet.deathTable.value=null;
      sheet.value=null;
      sheets.delete(hearth);
    }
  };
  material.addEventListener("dispose",release);
  material.name = (stealth ? "March · concealed" : foot ? "March · infantry" : "March · daylight")+(signature?" · signature":"")+(avatar?" · avatar":"")+(presence?" · character presence":"")+(presenceUniforms?" · uniform":"");
  return material;
}

/** Three's shared depth pass otherwise leaves a standing bind-pose
 * silhouette on the terrain. Use identical motion, including the final
 * fall, with the same per-frame uniform and no additional shadow pass. */
export function marchDepthMaterial(daylight:THREE.ShaderMaterial):THREE.MeshDepthMaterial {
  const depth=new THREE.MeshDepthMaterial({colorWrite:false});
  const foot=!!daylight.defines.MARCH_FOOT,signature=!!daylight.defines.MARCH_SIGNATURE,avatar=!!daylight.defines.MARCH_AVATAR_RHYTHM,presence=!!daylight.defines.MARCH_PRESENCE,presenceUniforms=!!daylight.defines.MARCH_PRESENCE_UNIFORM;
  depth.name=(foot?"March · infantry depth":"March · depth")+(signature?" · signature":"")+(avatar?" · avatar":"")+(presence?" · character presence":"")+(presenceUniforms?" · uniform":"");
  depth.customProgramCacheKey=()=>depth.name;
  depth.onBeforeCompile=shader=>{
    shader.uniforms.uMarchTime=daylight.uniforms.uMarchTime!;
    shader.uniforms.uDeathTable=daylight.uniforms.uDeathTable!;
    if(foot)shader.vertexShader="#define MARCH_FOOT 1\n"+shader.vertexShader;
    if(signature)shader.vertexShader="#define MARCH_SIGNATURE 1\n"+shader.vertexShader;
    if(avatar)shader.vertexShader="#define MARCH_AVATAR_RHYTHM 1\n"+shader.vertexShader;
    if(presence)shader.vertexShader="#define MARCH_PRESENCE 1\n"+shader.vertexShader;
    if(presenceUniforms){
      shader.vertexShader="#define MARCH_PRESENCE_UNIFORM 1\n"+shader.vertexShader;
      for(const key of ["uPresenceIdle","uPresenceGait","uPresenceAction"])shader.uniforms[key]=daylight.uniforms[key]!;
    }
    shader.vertexShader=shader.vertexShader.replace("#include <common>",`
      #include <common>
      attribute vec3 marchMotion;
      attribute vec4 instanceMarch;
      attribute vec4 instancePlanar;
      #ifdef MARCH_SIGNATURE
      attribute vec4 instanceSignature;
      #endif
      #ifdef MARCH_PRESENCE
      #ifdef MARCH_PRESENCE_UNIFORM
uniform vec4 uPresenceIdle;
uniform vec4 uPresenceGait;
uniform vec4 uPresenceAction;
#else
attribute vec4 instancePresence;
#endif
      #endif
      uniform float uMarchTime;
      ${MARCH_HELPERS}
    `).replace("#include <begin_vertex>",`
      #include <begin_vertex>
      vec3 posedNormal = normal;
      ${MARCH_VERTEX}
      ${SIGNATURE_VERTEX}
    `).replace("#include <project_vertex>",placement);
  };
  return depth;
}

// Formations frequently reuse headings. Cache the exact quaternion result,
// never a rounded display direction. Two nearby headings in the same bin just
// replace one another. Only 1.5 KiB, independent of army size or match length.
const orientations=new Float64Array(64*3).fill(NaN);

/** Yaw-only specialization of Three's Euler → quaternion → Matrix4.compose.
 * Keep Three's CPU matrix for bounds and picking. Both rendering passes
 * read the same four coefficients directly from the placement stream. */
export function writeMarchTransform(mesh: THREE.InstancedMesh, i:number, x:number, z:number, facing:number): boolean {
  const entry=3*(Math.floor(facing*(32/Math.PI))&63);
  let xx:number,xz:number;
  if(orientations[entry]===facing) {
    xx=orientations[entry+1]!;
    xz=orientations[entry+2]!;
  } else {
    const half = (Math.PI/2-facing)*.5;
    const s = Math.sin(half), c = Math.cos(half);
    orientations[entry]=facing;
    orientations[entry+1]=xx=1-s*(s+s);
    orientations[entry+2]=xz=c*(s+s);
  }
  const a = mesh.instanceMatrix.array, k = 16*i;
  // Vary the joint stream on every paint, including while a unit is
  // planted. The corresponding root often remains bit-for-bit stationary.
  // Compare the actual float32 placement, not the identity of the occupant.
  if (a[k+12]===Math.fround(x) && a[k+14]===Math.fround(z) &&
      a[k]===Math.fround(xx) && a[k+8]===Math.fround(xz) &&
      a[k+13]===Math.fround(MARCH_LIFT)) return false;
  a[k] = xx;    a[k+1] = 0; a[k+2] = -xz; a[k+3] = 0;
  a[k+4] = 0;   a[k+5] = 1; a[k+6] = 0;   a[k+7] = 0;
  a[k+8] = xz;  a[k+9] = 0; a[k+10] = xx; a[k+11] = 0;
  a[k+12] = x;  a[k+13] = MARCH_LIFT; a[k+14] = z; a[k+15] = 1;
  mesh.geometry.getAttribute("instancePlanar")?.setXYZW(i,xx,xz,x,z);
  return true;
}
