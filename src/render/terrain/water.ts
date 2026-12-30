/** Stream / river water plane with scrolling flow, depth tint, fresnel, and bank foam. */

import * as THREE from "three";

export interface WaterLayer {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  setMaps(splat1: THREE.Texture, mapWidth: number, mapHeight: number): void;
  update(timeSec: number): void;
  dispose(): void;
}

const WATER_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorldPos = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const WATER_FRAG = /* glsl */ `
uniform sampler2D uSplat1;
uniform vec2 uMapSize;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uSky;
varying vec3 vWorldPos;
varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  vec2 splatUv = vec2(vWorldPos.x / max(uMapSize.x, 1.0), vWorldPos.z / max(uMapSize.y, 1.0));
  vec4 splat = texture2D(uSplat1, splatUv);
  float shingle = noise( vWorldPos.xz * 6.5 );
  float water = splat.b + (shingle-.5)*.11;
  float mud = splat.g;
  if (water < 0.155) discard;

  float depth = smoothstep(0.16, 0.9, water);
  float bank = smoothstep(0.08, 0.38, water) * (1.0 - smoothstep(0.42, 0.86, water));

  vec2 flowUv = vWorldPos.xz * 0.42 + vec2(uTime * 0.035, uTime * 0.12);
  float n = noise(flowUv * 3.4) * 0.55 + noise(flowUv * 7.1 + 4.0) * 0.25;
  float streak = sin((vWorldPos.x * 0.55 + vWorldPos.z * 1.35) * 2.4 + uTime * 1.7 + n * 4.0);
  vec3 N = normalize(vec3(n * 0.35 + streak * 0.04, 1.0, n * 0.28));
  vec3 V = normalize(cameraPosition - vWorldPos);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 2.2);
  float spec = pow(max(dot(reflect(-normalize(uSunDir), N), V), 0.0), 56.0);

  vec3 color = mix(uShallow, uDeep, depth)*vec3(.64,.68,.67);
  vec2 eddies = vec2(vWorldPos.x+vWorldPos.z,vWorldPos.z-vWorldPos.x);
  float smallWaves = noise(eddies*vec2(10.2,3.2)+vec2(.6*uTime,.4*uTime+4.0*n));
  float glint = smoothstep(.70,.92,smallWaves) * smoothstep(.36,.79,noise(vWorldPos.xz*1.4+uTime*.13));
  color = mix(color, uSky, fres * 0.095);
  color += vec3(.51,.52,.52)*glint*(.48+bank*.6);
  color *= .78 + smallWaves*.28 + n*.25;
  color += vec3(0.72, 0.78, 0.74) * spec * 0.28;
  color += vec3(0.12, 0.16, 0.14) * streak * 0.08 * depth;

  float foamNoise = noise(vWorldPos.xz * 1.8 + vec2(uTime * 0.2, -uTime * 0.15));
  float foam = bank * (0.35 + 0.65 * foamNoise) * (0.55 + 0.45 * sin(vWorldPos.x * 2.6 + vWorldPos.z * 2.1 + uTime * 1.4));
  color = mix(color, vec3(0.62, 0.74, 0.72), foam * .11);

  float alpha = smoothstep(.15,.43,water)*mix(.65,.97,depth) + foam*.08;
  if (water < 0.12) alpha *= mud * 0.28;
  gl_FragColor = vec4(color, alpha);
}
`;

export function createWaterLayer(mapWidth: number, mapHeight: number): WaterLayer {
  const geometry = new THREE.PlaneGeometry(mapWidth, mapHeight, 1, 1);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uSplat1: { value: null },
      uMapSize: { value: new THREE.Vector2(mapWidth, mapHeight) },
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.42, 0.82, 0.28).normalize() },
      uDeep: { value: new THREE.Color(0x718991) },
      uShallow: { value: new THREE.Color(0xaaac9b) },
      uSky: { value: new THREE.Color(0xe4ead8) },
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
      geometry.dispose();
      material.dispose();
    },
  };
}
