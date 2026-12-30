/**
 * Cheap fullscreen warm grade for Age 1: late-afternoon tint, mild contrast,
 * and a soft vignette. One extra pass; skipped on low quality.
 */

import * as THREE from "three";

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uWarm;
uniform float uContrast;
uniform float uVignette;
varying vec2 vUv;
void main() {
  vec4 src = texture2D(tDiffuse, vUv);
  vec3 c = src.rgb;
  c = (c - 0.5) * uContrast + 0.5;
  c.r *= 1.0 + uWarm * 0.06;
  c.g *= 1.0 + uWarm * 0.02;
  c.b *= 1.0 - uWarm * 0.04;
  float vig = 1.0 - smoothstep(0.42, 0.98, length(vUv - 0.5));
  c *= mix(1.0, vig, uVignette);
  gl_FragColor = vec4(c, src.a);
  #include <colorspace_fragment>
}
`;

export class ColorGrade {
  private readonly target: THREE.WebGLRenderTarget;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: THREE.ShaderMaterial;
  private width: number;
  private height: number;

  constructor(width: number, height: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.target = new THREE.WebGLRenderTarget(this.width, this.height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      colorSpace: THREE.SRGBColorSpace,
    });
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.target.texture },
        uWarm: { value: 0.1 },
        uContrast: { value: 1.08 },
        uVignette: { value: 0.02 },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.scene.add(quad);
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    this.width = Math.max(1, Math.floor(width * pixelRatio));
    this.height = Math.max(1, Math.floor(height * pixelRatio));
    this.target.setSize(this.width, this.height);
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    const sceneCalls = renderer.info.render.calls;
    const sceneTris = renderer.info.render.triangles;
    renderer.setRenderTarget(prev);
    const diffuse = this.material.uniforms.tDiffuse;
    if (diffuse !== undefined) diffuse.value = this.target.texture;
    renderer.render(this.scene, this.camera);
    renderer.info.render.calls = sceneCalls + 1;
    renderer.info.render.triangles = sceneTris;
  }

  dispose(): void {
    this.target.dispose();
    this.material.dispose();
    const quad = this.scene.children[0];
    if (quad instanceof THREE.Mesh) quad.geometry.dispose();
  }
}
