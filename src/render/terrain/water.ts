/** A single sheet of moving water over the terrain's water and shore masks. */
import * as THREE from "three";
import { surfaceNoise } from "./surfaceNoise";

export interface WaterLayer {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  setMaps(splat1: THREE.Texture, mapWidth: number, mapHeight: number): void;
  disturb(x: number, z: number): void;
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
uniform vec3 uWakes[4];
uniform bool uWading;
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
  vec4 eddy = texture2D(uField, (basis * vec2(2.7, 1.4) + drift * 2.4 + tide.xy * 1.9) / 128.);
  vec4 wave = texture2D(uField, (basis * vec2(13.6, 3.9) + eddy.xy * 2.4 + drift * 9.3) / 128.);
  vec4 fleck = texture2D(uField, (basis * vec2(29., 11.6) + wave.rg * 1.57 + drift * 14.7) / 128.);
  float channel = field.b + (shelf.g - .5) * .19 + (wave.r - .5) * .046;
  float depth = smoothstep(.37, 1., channel);
  float surge = smoothstep(.24, .45, channel) * (1. - smoothstep(.47, .81, channel));
  float exposure = smoothstep(.26, .76, field.a);

  // The deep channel reflects cool sky, the shelf shows green light over
  // the gravel. Retain the scattered light below the surface in shadow.
  // Multiplying this part by AO clipped the troughs to black after grading.
  float reflection = smoothstep(.1, .9, tide.g * .41 + eddy.a * .35 + wave.g * .18 + fleck.r * .06);
  vec3 deep = mix(vec3(.005, .044, .056), vec3(.059, .132, .174), reflection);
  vec3 shallow = mix(vec3(.031, .092, .058), vec3(.097, .191, .143), reflection);
  vec3 rgb = mix(shallow, deep, depth * (.74 + .26 * tide.r));
  rgb = vec3(.043, .063, .070) + rgb * (.65 + wave.b * .41 + eddy.b * .27) * (.19 + .81 * exposure);
  float cusp = smoothstep(.672, .91, wave.x * .67 + fleck.z * .33);
  float glint = smoothstep(.15,.55,channel) * cusp * smoothstep(.32, .82, eddy.z + tide.r*.38 - .16);
  rgb += vec3(.82,.88,.92) * (.65*glint + .078*cusp + .008*fleck.y);

  // Water curls around the AO footprints of actual rocks. The shoreline
  // wave fades out at both edges of its mask, avoiding a continuous rim.
  float fringe = 1. - smoothstep(.008,.127,abs(channel - .44 + .084*sin(uTime*1.6 + eddy.g*4.3)));
  // A tree's broader cast shadow may colour the water, but only
  // the darker contact region around the stones breaks the current.
  float stone = 1. - smoothstep(.023,.126,abs(field.a - .321 + (wave.z-.5)*.074));
  float bubbles = smoothstep(.43,.74, fleck.a*.54 + wave.w*.46);
  float rip = smoothstep(.49,.81, eddy.g*.46 + wave.w*.54);
  float foam = (fringe*.35 + surge*rip*.53 + stone*.49) * bubbles;
  // Two broken arcs moving with the current. A crossing costs no extra
  // geometry, passes or textures, regardless of the size of the army.
  if (uWading && channel < .84) {
    for (int i = 0; i < 4; i++) {
      float age = uTime - uWakes[i].z;
      if (age < 1.22 && age >= 0.) {
        vec2 d = p - uWakes[i].xy - vec2(.09, .18)*age;
        float distanceFromFront = length(d) - .12 - .87*age + .082*(wave.x-.5);
        float arc = 1. - smoothstep(.005, .102, abs(distanceFromFront));
        float echo = 1. - smoothstep(.0,.08,abs(distanceFromFront + .245));
        foam += (arc + .43*echo)*(.31 + .68*bubbles)*(1.-smoothstep(.15,1.22,age));
      }
    }
  }
  rgb = mix(rgb, vec3(.73,.83,.85), min(.96, foam));
  float opacity = smoothstep(.1,.45,channel) * mix(.53,.97,depth);
  gl_FragColor = vec4(rgb, min(1.,opacity + foam*.79 + glint*.28));
}
`;

export function createWaterLayer(mapWidth: number, mapHeight: number, field?: THREE.Texture): WaterLayer {
  const geometry = new THREE.PlaneGeometry(mapWidth, mapHeight, 1, 1);
  geometry.rotateX(-Math.PI / 2);
  const surface = field ?? surfaceNoise();
  const clock = { value: 0 };
  const wakes = Array.from({ length: 4 }, () => new THREE.Vector3(0, 0, -2));
  const wading = { value: false };
  let latest = -2;
  let next = 0;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uSplat1: { value: null },
      uField: { value: surface },
      uMapSize: { value: new THREE.Vector2(mapWidth, mapHeight) },
      uTime: clock,
      uWakes: { value: wakes },
      uWading: wading,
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
      clock.value = timeSec;
      wading.value = timeSec - latest < 1.22;
    },
    dispose() {
      if (!field) surface.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
