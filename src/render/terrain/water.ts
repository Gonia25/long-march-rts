/** A single sheet of moving water over the terrain's water and shore masks. */
import * as THREE from "three";
import { sunFilter } from "../lighting/sunFilter";
import { ripples } from "./ripples";
import { riverProfile } from "./riverProfile";
import type { TerrainMapView } from "./types";
import { surfaceNoise } from "./surfaceNoise";

export interface WaterLayer {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  setMaps(splat1: THREE.Texture, mapWidth: number, mapHeight: number, terrain?: TerrainMapView): void;
  disturb(x: number, z: number): void;
  update(timeSec: number): void;
  dispose(): void;
}

const WATER_VERT = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
varying vec3 vWorldPos;
void main() {
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vec3 transformedNormal = normalMatrix * normal;
  vec4 mvPosition = viewMatrix * worldPosition;
  vWorldPos = worldPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
  #include <shadowmap_vertex>
}
`;

const WATER_FRAG = /* glsl */ `
#include <common>
uniform bool receiveShadow;
#include <packing>
${sunFilter}
#include <shadowmask_pars_fragment>
uniform sampler2D uSplat1;
uniform sampler2D uField;
uniform sampler2D uProfile;
uniform sampler2D uRipples;
uniform vec2 uMapSize;
uniform float uTime;
uniform vec3 uWakes[4];
uniform bool uWading;
varying vec3 vWorldPos;

void main() {
  vec2 p = vWorldPos.xz;
  vec4 field = texture2D(uSplat1, p / uMapSize);
  if (field.b < .05) discard;

  // Follow the valley with an unwrapped cross-stream coordinate. The
  // stationary pressure field bends the two moving ripple scales around
  // each other. Subtract elapsed time only along the downstream axis.
  vec4 section = texture2D(uProfile, vec2(.5, p.y / uMapSize.y));
  float river = step(.001, section.b);
  float drift = uTime * mix(.39, 1., river);
  vec2 q = vec2(p.x - dot(section.rg, vec2(255.,1.)), p.y);
  float shelf = river * (1. - smoothstep(.28, 3.8, section.b*127.5 - abs(q.x)));
  // Long primary ripples and a narrower, faster curl where the flow
  // passes the ford. Vary the phase across the channel instead of
  // letting a regular patch of white noise march down the river.
  vec4 pressure = texture2D(uField,q*vec2(.48,.235)/128.)-.5;
  vec2 braid = q + pressure.rg*.68;
  vec2 current = braid - vec2(.023,.58)*drift;
  float rapids = smoothstep(.16,1.,section.a*.92+shelf*.54+1.-smoothstep(.31,.67,field.a));
  float chop = max(rapids, smoothstep(-.14,.38,pressure.b+.44*pressure.a));
  vec4 swell = texture2D(uField,current*vec2(1.083,.82)/128.)-.5;
  vec2 stream = braid + swell.xy*(.34+.27*rapids);
  vec4 ribbon = texture2D(uRipples,(stream-vec2(.013,.51)*drift)/vec2(9.87,5.89),-.16)-.5;
  vec4 ripple = texture2D(uRipples,(stream.yx-vec2(.974,.054)*drift)/vec2(2.11,4.31),-.24).yxwz-.5;
  vec4 wave = mix(ribbon,ripple,.18+.23*chop);
  float channel = field.b + swell.g*.082 + wave.r*.061;
  float depth = smoothstep(.31,.97,channel)*(1.-shelf*.6);
  float shallows = 1.-smoothstep(.17,.86,channel);
  float exposure = smoothstep(.23,.714,field.a);
  float energy = .46+.55*chop+.39*rapids;
  vec2 slopes = pressure.xy*.134 + swell.xy*.107 + energy*(wave.xy*.382 + ripple.xy*.085);
  vec3 normal = normalize(vec3(slopes.x,1.,slopes.y));
  // A grazing face of a wave sees sky or a reflected bank. The other
  // face sees through to the stones. Use the live bank occlusion map
  // so reflections follow felling, camera rotation and the shoreline.
  vec3 eye = vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z);
  vec3 ray = reflect(-eye, normal);
  vec2 mirror = ray.xz/max(.31,ray.y);
  vec4 bank = texture2D(uSplat1,(p+mirror*1.87)/uMapSize);
  float fringe = (1.-smoothstep(.12,.64,bank.b))*(1.-smoothstep(.33,.9,bank.a));
  float sky = smoothstep(.19,.85,1.042-ray.y+.183*swell.z+.45*pressure.r);
  vec3 bottom = mix(vec3(.109,.113,.077),vec3(.044,.071,.085),depth);
  bottom *= .95 + .27*pressure.g + .24*swell.z + .18*wave.b;
  vec3 light = mix(vec3(.076,.109,.138),vec3(.35,.426,.534),sky);
  light = mix(light,vec3(.069,.083,.047),fringe);
  float fresnel = 1. - max(0.,dot(normal,eye));
  vec3 rgb = mix(bottom,light,clamp(.145+fresnel*fresnel*1.46,0.,1.));
  rgb *= mix(.49,1.,exposure);

  // Broken sky reflections form the short silver lines across the
  // current. Sun-facing facets also catch a warmer specular glint.
  // Broad ridges turn to broken silver on the windward slope. Group
  // crests into gusts, leaving dark stretches of still water between.
  float lip = smoothstep(.176,.308,wave.b*.63 + wave.a*.65 + ripple.a*.52 + .24*swell.x);
  float streak = smoothstep(.155,.317,ripple.b*.73 + ripple.x*.49 + wave.b*.31);
  float flash = smoothstep(.762,.985,dot(ray,vec3(-.698,.622,.358)));
  float glint = lip*(.166+.94*sky+.19*pressure.a)*energy*exposure*(.64+1.45*streak);
  rgb += vec3(.72,.843,.964)*glint*(.235+.235*rapids) + vec3(.99,.82,.58)*flash*(.084+.68*glint);

  // White water wraps the incoming faces of stones. A stretched
  // downstream sample puts the breaking crest in the lee of each one.
  vec2 offset = vec2(swell.g*.26+wave.x*.147, .62+.66*swell.z);
  float upstream = texture2D(uSplat1,(p-offset)/uMapSize).a;
  float lee = 1.-smoothstep(.19,.50,upstream);
  float stone = 1.-smoothstep(.015,.137,abs(field.a-.391+.137*wave.g));
  float edge = 1.-smoothstep(.008,.108,abs(channel-.457+.089*swell.g));
  float riffle = smoothstep(.06,.51,channel)*(1.-smoothstep(.47,.86,channel));
  float froth = smoothstep(.04,.321,.61*ripple.z+.51*wave.w+.29*swell.w);
  float bubbles = smoothstep(-.093,.37,.85*wave.b+.63*ripple.a+.43*swell.a);
  float curl = smoothstep(-.37,.31,swell.a+ribbon.z*.63+pressure.g*.41);
  float foam = (stone*.67+edge*.5+.47*lee+.17*riffle+.126*section.a)*froth;
  foam += (.45*stone+.33*edge+.3*lee)*bubbles*(.88+.6*ripple.b);
  foam *= (.286+.623*curl)*smoothstep(.115,.385,channel);
  // Four merged wakes keep group crossings legible without more geometry.
  if (uWading && channel < .84) {
    for (int i = 0; i < 4; i++) {
      float age = uTime - uWakes[i].z;
      if (age < 1.22 && age >= 0.) {
        vec2 d = p - uWakes[i].xy - vec2(.035, .27)*age;
        float dist = length(d) - .12 - .87*age + .082*wave.x;
        float arc = 1. - smoothstep(.005,.102,abs(dist));
        float echo = 1. - smoothstep(.0,.08,abs(dist + .245));
        foam += (arc + .43*echo)*(.31 + .68*bubbles)*(1.-smoothstep(.15,1.22,age));
      }
    }
  }
  rgb = mix(rgb, vec3(.72,.81,.88), min(.96, foam));
  // Use the same depth map as the land. A passing formation darkens
  // the spray as well as the gravel underneath the transparent sheet.
  rgb *= mix(vec3(.37,.43,.49),vec3(1.),getShadowMask());
  float opacity = smoothstep(.043,.376,channel)*mix(.655,.965,1.-shallows);
  gl_FragColor = vec4(rgb, min(1.,opacity + foam*.87 + glint*.39));
}
`;

/**
 * Trim empty space before rasterization. A fragment discard alone can
 * still run wave and shadow sampling on dry land, especially on tile GPUs.
 * The blue channel is static. One texel of overlap covers both sides of
 * bilinear filtering, including islands, isolated pools and the map rim.
 * Consecutive rows meet exactly, so the transparent surface never stacks.
 */
function waterSheet(width: number, height: number, mask?: THREE.Texture): THREE.BufferGeometry {
  const image = mask?.image as {width:number; height:number; data?:Uint8Array} | undefined;
  if (!image?.data || image.data.length !== 4*image.width*image.height) {
    return new THREE.PlaneGeometry(width, height).rotateX(-Math.PI/2);
  }
  const {width:w, height:h, data} = image;
  const rows = Math.max(1, Math.round(4*h/height));
  const vertices: number[] = [], indices: number[] = [];
  for (let j=0; j<h; j+=rows) {
    let left = w, right = -1;
    const end = Math.min(j+rows, h);
    for (let y=Math.max(j-1,0); y<Math.min(end+1,h); y++) {
      const k = 4*y*w+2;
      for (let x=0; x<w; x++) {
        if (data[k+4*x]! < 12) continue;
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
    }
    if (right < left) continue;
    const x0=(Math.max(0,left-1)/w-.5)*width, x1=(Math.min(w,right+2)/w-.5)*width;
    const z0=(j/h-.5)*height, z1=(end/h-.5)*height;
    const n=vertices.length/3;
    vertices.push(x0,0,z0, x0,0,z1, x1,0,z0, x1,0,z1);
    indices.push(n,n+1,n+2,n+2,n+1,n+3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(vertices,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function createWaterLayer(mapWidth: number, mapHeight: number, field?: THREE.Texture): WaterLayer {
  // Keep a complete one-quad surface while the asynchronous ground maps
  // load. The wet mask can narrow this same draw once it is available.
  const geometry = waterSheet(mapWidth, mapHeight);
  const surface = field ?? surfaceNoise();
  const crests = ripples();
  const profile = new THREE.DataTexture(riverProfile(mapWidth, mapHeight), 1, mapHeight);
  profile.magFilter = profile.minFilter = THREE.LinearFilter;
  profile.needsUpdate = true;
  const clock = { value: 0 };
  const wakes = Array.from({ length: 4 }, () => new THREE.Vector3(0, 0, -2));
  const wading = { value: false };
  let latest = -2;
  let next = 0;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      uSplat1: { value: null },
      uField: { value: surface },
      uProfile: { value: profile },
      uRipples: { value: crests },
      uMapSize: { value: new THREE.Vector2(mapWidth, mapHeight) },
      uTime: clock,
      uWakes: { value: wakes },
      uWading: wading,
    },
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    lights: true,
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(mapWidth * 0.5, 0.03, mapHeight * 0.5);
  // GroundContacts draws at -1. Render first to keep feet, their contact
  // shadows and team rings above water just as they are on the dry bank.
  mesh.renderOrder = -2;
  mesh.receiveShadow = true;
  mesh.frustumCulled = true;

  return {
    mesh,
    material,
    setMaps(splat1, width, height, terrain) {
      // The strip stays fixed between map loads. Repainting contact
      // shadows after felling or construction needs no extra uploads.
      mesh.geometry.dispose();
      mesh.geometry = waterSheet(width,height,splat1);
      mesh.position.set(width*.5, .03, height*.5);
      profile.image.data = riverProfile(width, height, terrain);
      profile.image.height = height;
      profile.needsUpdate = true;
      const splatUniform = material.uniforms.uSplat1;
      const sizeUniform = material.uniforms.uMapSize;
      if (splatUniform !== undefined) splatUniform.value = splat1;
      if (sizeUniform !== undefined) (sizeUniform.value as THREE.Vector2).set(width, height);
    },
    disturb(x, z) {
      // Merge nearby footsteps and let the oldest ring fade before its
      // slot is reused. Events arrive on sim ticks, not on render frames.
      for (const w of wakes) {
        if (clock.value - w.z < .39 && (w.x-x)**2 + (w.y-z)**2 < .42) return;
      }
      const oldest = wakes[next]!;
      if (clock.value - oldest.z < 1) return;
      latest = clock.value;
      oldest.set(x, z, latest);
      next = (next + 1) % wakes.length;
    },
    update(timeSec) {
      // A replay seek must not bring old wakes back into view or block
      // fresh footsteps until the previous playhead is reached.
      if (timeSec < clock.value) {
        latest = timeSec - 2;
        for (const w of wakes) w.z = latest;
        next = 0;
      }
      clock.value = timeSec;
      wading.value = timeSec - latest < 1.22;
    },
    dispose() {
      if (!field) surface.dispose();
      crests.dispose();
      profile.dispose();
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
