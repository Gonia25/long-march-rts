/** A single sheet of moving water over the terrain's water and shore masks. */
import * as THREE from "three";
import { surfaceNoise } from "./surfaceNoise";

export interface WaterLayer {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  setMaps(splat1: THREE.Texture, mapWidth: number, mapHeight: number): void;
  update(timeSec: number): void;
  dispose(): void;
}

const WATER_VERT = /* glsl */ `
varying vec3 vWorldPos;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorldPos = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const WATER_FRAG = /* glsl */ `
uniform sampler2D uSplat1;
uniform sampler2D uField;
uniform vec2 uMapSize;
uniform float uTime;
varying vec3 vWorldPos;

void main() {
  vec2 p = vWorldPos.xz;
  vec4 field = texture2D(uSplat1, p / uMapSize);
  if (field.b < .09) discard;

  // Anchor the current to the world. The anisotropic chop and reflections
  // move at different speeds, keeping ripples out of lockstep.
  vec2 drift = vec2(.036, -.062) * uTime;
  vec2 basis = mat2(.7071, .7071, .7071, -.7071) * p;
  vec4 shelf = texture2D(uField, p * (3.77 / 128.));
  vec4 tide = texture2D(uField, (basis * .49 + drift) / 128.);
  vec4 eddy = texture2D(uField, (basis * vec2(3.1, 1.4) + drift * 2.4 + tide.xy * 1.9) / 128.);
  vec4 wave = texture2D(uField, (basis * vec2(15., 3.7) + eddy.xy * 2.4 + drift * 9.3) / 128.);
  vec4 fleck = texture2D(uField, (basis * vec2(31., 11.6) + wave.rg * 1.57 + drift * 14.7) / 128.);
  float channel = field.b + (shelf.g - .5) * .19 + (wave.r - .5) * .046;
  float depth = smoothstep(.16, .94, channel);
  float surge = smoothstep(.24, .45, channel) * (1. - smoothstep(.47, .81, channel));
  float wake = 1. - smoothstep(.49, .72, field.a);

  // Cool reflected sky in the channel, dark shallows at the bank and
  // refracted sunlight along the ford. Leave the existing stones visible.
  float reflection = tide.g * .45 + eddy.a * .27 + wave.g * .18 + fleck.r * .1;
  vec3 deep = mix(vec3(.011, .028, .037), vec3(.146, .219, .269), reflection);
  vec3 shallow = mix(vec3(.053, .071, .052), vec3(.128, .163, .139), reflection);
  vec3 rgb = mix(shallow, deep, depth);
  rgb *= (.66 + wave.b * .49 + eddy.b * .25) * (1. - .58 * wake);
  float cusp = smoothstep(.665, .897, wave.x * .71 + fleck.z * .29);
  float glint = smoothstep(.19,.62,channel) * cusp * smoothstep(.32, .78, eddy.z + tide.r*.38 - .16);
  rgb += vec3(.61,.71,.83) * (.68*glint + .17*cusp + .024*fleck.y);

  // Water curls around the AO footprints of actual rocks. The shoreline
  // wave fades out at both edges of its mask, avoiding a continuous rim.
  float fringe = 1. - smoothstep(.008,.127,abs(channel - .44 + .084*sin(uTime*1.6 + eddy.g*4.3)));
  // A tree's broader cast shadow may colour the water, but only
  // the darker contact region around the stones breaks the current.
  float stone = 1. - smoothstep(.023,.126,abs(field.a - .321 + (wave.z-.5)*.074));
  float bubbles = smoothstep(.43,.74, fleck.a*.54 + wave.w*.46);
  float rip = smoothstep(.49,.81, eddy.g*.46 + wave.w*.54);
  float foam = (fringe*.51 + surge*rip*.62 + stone*.68) * bubbles;
  rgb = mix(rgb, vec3(.73,.83,.85), min(.96, foam));
  float opacity = smoothstep(.14,.46,channel) * mix(.43,.97,depth);
  gl_FragColor = vec4(rgb, min(1.,opacity + foam*.79 + glint*.28));
}
`;

export function createWaterLayer(mapWidth: number, mapHeight: number, field?: THREE.Texture): WaterLayer {
  const geometry = new THREE.PlaneGeometry(mapWidth, mapHeight, 1, 1);
  geometry.rotateX(-Math.PI / 2);
  const surface = field ?? surfaceNoise();
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uSplat1: { value: null },
      uField: { value: surface },
      uMapSize: { value: new THREE.Vector2(mapWidth, mapHeight) },
      uTime: { value: 0 },
    },
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(mapWidth * 0.5, 0.03, mapHeight * 0.5);
  mesh.renderOrder = 2;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;

  return {
    mesh,
    material,
    setMaps(splat1, width, height) {
      const splatUniform = material.uniforms.uSplat1;
      const sizeUniform = material.uniforms.uMapSize;
      if (splatUniform !== undefined) splatUniform.value = splat1;
      if (sizeUniform !== undefined) (sizeUniform.value as THREE.Vector2).set(width, height);
    },
    update(timeSec) {
      const timeUniform = material.uniforms.uTime;
      if (timeUniform !== undefined) timeUniform.value = timeSec;
    },
    dispose() {
      if (!field) surface.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
