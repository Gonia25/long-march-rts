import { ORNAMENT_LIGHT } from "./eraUnits/ornamentMotion";
import * as THREE from "three";
export { MarchPoses, type MarchActionStyle } from "./marchPoses";
export { marchRig, type MarchRig } from "./marchRig";
import { MARCH_LIFT, MARCH_VERTEX, MARCH_HELPERS } from "./eraUnits/motion";
import { SWATCH_BYTES, swatches } from "./eraUnits/surfaces";
import { sunFilter } from "./lighting/sunFilter";
import { STEALTH_ALPHA } from "./teamColors";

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
attribute vec3 marchMotion;
attribute float teamMask;
uniform float uMarchTime;
uniform vec3 uSunDir;
varying vec3 vSky;
varying vec3 vSun;
varying vec2 vDetail;
${MARCH_HELPERS}
void main(){
  vDetail=uv;
  vec3 transformed = position;
  vec3 posedNormal = normal;
  ${MARCH_VERTEX}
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
  vec3 base = mix(paint,dye*(.31+value*.69),mask*mask);
  // A soft key on the camera side of the face keeps the eyes legible
  // under a brim. Cool satin on plate and a warm, narrower polished edge
  // help distinguish a lapel from a pauldron at ordinary camera distance.
  float ao = .51+.49*smoothstep(.01,.56,transformed.y);
  float polished = step(1.5,finish);
  float face = float(finish==1.);
  float brass = step(2.5,finish);
  float front = clamp(dot(n,viewDir),0.,1.);
  float rim = 1.-front;
  vec3 sky = mix(vec3(.20,.149,.108),vec3(.47,.537,.664),n.y*.5+.5);
  sky += (.14+.31*face)*front*vec3(1.14,1.,.91);
  float spec = max(0.,dot(n,normalize(uSunDir+viewDir)));
  spec *= spec; spec *= spec; spec *= spec;
  float light = max(0.,.135+.865*dot(n,uSunDir));
  vec3 edge=mix(vec3(.039,.045,.066),vec3(.135,.16,.198),polished);
  edge+=vec3(.113,.029,-.094)*brass;
  vSky = (base*sky+edge*rim*rim)*ao;
  float highlight=spec*spec;
  highlight=mix(highlight,highlight*highlight,brass);
  vSun = (base*light + (.018+value*.09+polished*.28+brass*.16)*highlight)*vec3(1.29,1.116,.864)*ao;
  if (marchMotion.z==-78.) vSky+=base*(.89+.44*max(0.,instanceMarch.z))+vec3(.132,.088,.054);
  ${ORNAMENT_LIGHT}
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
  float value = .048 + 2.21*grain*grain;
  // The top of the single-channel swatch is reserved for metal thread.
  // Its specular return stays distinct from ordinary ivory stripes.
  float gilt = clamp((grain-.915)*14.,0.,1.);
  vec3 lit = (vSky*(.82+.18*shade)+vSun*shade)*value;
  gl_FragColor = vec4(lit+vec3(.43,.235,.061)*gilt+uShadowLift, uOpacity);
  #include <colorspace_fragment>
}
`;

// Opaque and concealed batches belong to the same renderer. Their first
// visible draw creates one sheet. In a Hearth-only match it never exists.
interface Livery {
  value: THREE.DataTexture | null;
  users: number;
}
const sheets = new WeakMap<THREE.ShaderMaterial,Livery>();

export function marchSheetBytes(material:THREE.ShaderMaterial):number {
  return material.uniforms.uSurface?.value ? SWATCH_BYTES : 0;
}

export function marchMaterial(hearth: THREE.ShaderMaterial, stealth: boolean, foot = false): THREE.ShaderMaterial {
  const sheet = sheets.get(hearth) ?? {value:null, users:0};
  sheet.users++;
  sheets.set(hearth,sheet);
  const material = new THREE.ShaderMaterial({
    defines: foot ? { MARCH_FOOT: 1 } : {},
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      uMarchTime: {value: 0},
      uSurface: sheet,
      uSunDir: hearth.uniforms.uSunDir!,
      uShadowLift: hearth.uniforms.uShadowLift!,
      uOpacity: {value: stealth ? STEALTH_ALPHA : 1},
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
      sheet.value=null;
      sheets.delete(hearth);
    }
  };
  material.addEventListener("dispose",release);
  material.name = stealth ? "March · concealed" : foot ? "March · infantry" : "March · daylight";
  return material;
}

/** Three's shared depth pass otherwise leaves a standing bind-pose
 * silhouette on the terrain. Use identical motion, including the final
 * fall, with the same per-frame uniform and no additional shadow pass. */
export function marchDepthMaterial(daylight:THREE.ShaderMaterial):THREE.MeshDepthMaterial {
  const depth=new THREE.MeshDepthMaterial({colorWrite:false});
  const foot=!!daylight.defines.MARCH_FOOT;
  depth.name=foot?"March · infantry depth":"March · depth";
  depth.customProgramCacheKey=()=>depth.name;
  depth.onBeforeCompile=shader=>{
    shader.uniforms.uMarchTime=daylight.uniforms.uMarchTime!;
    if(foot)shader.vertexShader="#define MARCH_FOOT 1\n"+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace("#include <common>",`
      #include <common>
      attribute vec3 marchMotion;
      attribute vec4 instanceMarch;
      attribute vec4 instancePlanar;
      uniform float uMarchTime;
      ${MARCH_HELPERS}
    `).replace("#include <begin_vertex>",`
      #include <begin_vertex>
      vec3 posedNormal = normal;
      ${MARCH_VERTEX}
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
