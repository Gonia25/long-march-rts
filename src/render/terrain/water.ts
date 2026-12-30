/** Stream / river water plane with scrolling normals, fresnel, and bank foam. */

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

void main() {
  vec2 splatUv = vec2(vWorldPos.x / max(uMapSize.x, 1.0), vWorldPos.z / max(uMapSize.y, 1.0));
  vec4 splat = texture2D(uSplat1, splatUv);
  float water = splat.b;
  float mud = splat.g;
  if (water < 0.18 && mud < 0.55) discard;
  float bank = smoothstep(0.18, 0.55, water) * (1.0 - smoothstep(0.55, 0.95, water));
  vec2 flow = vWorldPos.xz * 0.35 + vec2(uTime * 0.04, uTime * 0.11);
  float n = hash(floor(flow * 8.0)) * 0.15 + sin(flow.x * 6.0 + uTime) * 0.04 + cos(flow.y * 5.0 - uTime * 0.8) * 0.04;
  vec3 N = normalize(vec3(n, 1.0, n * 0.7));
  vec3 V = normalize(cameraPosition - vWorldPos);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 2.4);
  float spec = pow(max(dot(reflect(-normalize(uSunDir), N), V), 0.0), 48.0);
  vec3 color = mix(uDeep, uShallow, 0.35 + n);
  color = mix(color, uSky, fres * 0.55);
  color += vec3(1.0, 0.95, 0.82) * spec * 0.65;
  float foam = bank * (0.45 + 0.55 * sin(vWorldPos.x * 3.2 + vWorldPos.z * 2.4 + uTime * 1.6));
  color = mix(color, vec3(0.82, 0.88, 0.84), foam * 0.55);
  float alpha = mix(0.72, 0.92, water) + foam * 0.1;
  if (water < 0.18) alpha *= mud * 0.35;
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
      uDeep: { value: new THREE.Color(0x2a6d78) },
      uShallow: { value: new THREE.Color(0x5aa8a0) },
      uSky: { value: new THREE.Color(0xd5e0d0) },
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
