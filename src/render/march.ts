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
const vertexShader = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
attribute vec3 instanceTeamColor;
attribute vec4 instanceMarch;
#ifdef MARCH_PLANAR
attribute vec4 instancePlanar;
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
  vDetail=uv;
  vec3 transformed = position;
  vec3 posedNormal = normal;
  ${MARCH_VERTEX}
  #ifdef MARCH_PLANAR
    vec4 t = instancePlanar;
    mat4 placement = mat4(vec4(t.x,0.,-t.y,0.),vec4(0.,1.,0.,0.),
                          vec4(t.y,0.,t.x,0.),vec4(t.z,${MARCH_LIFT},t.w,1.));
  #else
    mat4 placement = instanceMatrix;
  #endif
  vec4 worldPosition = modelMatrix * placement * vec4(transformed,1.);
  vec3 n = normalize(mat3(placement)*posedNormal);
  vec3 transformedNormal = mat3(viewMatrix)*n;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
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
  vec3 base = mix(paint, dye * (.27 + value*.61), teamMask*teamMask);
  float ao = .49 + .51*smoothstep(.01,.56,transformed.y);
  vec3 sky = mix(vec3(.23,.165,.119),vec3(.48,.55,.67),n.y*.5+.5);
  float rim = 1.-clamp(dot(n,viewDir),0.,1.);
  float spec = max(0.,dot(n,normalize(uSunDir+viewDir)));
  spec *= spec; spec *= spec; spec *= spec;
  float light = max(0.,.09+.91*dot(n,uSunDir));
  vSky = base*sky*ao + vec3(.018,.023,.033)*rim*rim;
  vSun = (base*light + (.023+value*.108)*spec*spec)*vec3(1.25,1.082,.834)*ao;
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
  float value = .052 + 2.11 * grain * grain;
  gl_FragColor = vec4((vSky*(.78+.22*shade)+vSun*shade)*value+uShadowLift, uOpacity);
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

export function marchMaterial(hearth: THREE.ShaderMaterial, stealth: boolean, planar = false): THREE.ShaderMaterial {
  const sheet = sheets.get(hearth) ?? {value:null, users:0};
  sheet.users++;
  sheets.set(hearth,sheet);
  const material = new THREE.ShaderMaterial({
    defines: planar ? { MARCH_PLANAR: 1 } : {},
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
  material.name = stealth ? "March · concealed" : "March · daylight";
  return material;
}

/** Three's shared depth pass otherwise leaves a standing bind-pose
 * silhouette on the terrain. Use identical motion, including the final
 * fall, with the same per-frame uniform and no additional shadow pass. */
export function marchDepthMaterial(daylight:THREE.ShaderMaterial):THREE.MeshDepthMaterial {
  const depth=new THREE.MeshDepthMaterial();
  depth.name="March · depth";
  depth.onBeforeCompile=shader=>{
    shader.uniforms.uMarchTime=daylight.uniforms.uMarchTime!;
    shader.vertexShader=shader.vertexShader.replace("#include <common>",`
      #include <common>
      attribute vec3 marchMotion;
      attribute vec4 instanceMarch;
      uniform float uMarchTime;
      ${MARCH_HELPERS}
    `).replace("#include <begin_vertex>",`
      #include <begin_vertex>
      vec3 posedNormal = normal;
      ${MARCH_VERTEX}
    `);
  };
  return depth;
}

/** Yaw-only specialization of Three's Euler → quaternion → Matrix4.compose.
 * Keep the CPU matrix (bounds, picking, shadow pass). In the absence of a
 * depth pass, the colour shader needs just four of its original floats. */
export function writeMarchTransform(mesh: THREE.InstancedMesh, i:number, x:number, z:number, facing:number): void {
  const half = (Math.PI/2-facing)*.5;
  const s = Math.sin(half), c = Math.cos(half);
  const xx = 1 - s*(s+s), xz = c*(s+s);
  const a = mesh.instanceMatrix.array, k = 16*i;
  a[k] = xx;    a[k+1] = 0; a[k+2] = -xz; a[k+3] = 0;
  a[k+4] = 0;   a[k+5] = 1; a[k+6] = 0;   a[k+7] = 0;
  a[k+8] = xz;  a[k+9] = 0; a[k+10] = xx; a[k+11] = 0;
  a[k+12] = x;  a[k+13] = MARCH_LIFT; a[k+14] = z; a[k+15] = 1;
  mesh.geometry.getAttribute("instancePlanar")?.setXYZW(i,xx,xz,x,z);
}
