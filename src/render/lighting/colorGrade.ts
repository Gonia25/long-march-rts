import { skyFragment,skyTile,type LightPreset } from "./skylight";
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
${skyFragment}
void main() {
  vec4 src = texture2D(tDiffuse, vUv);
  vec3 c = src.rgb;
  #if !defined(PLAIN) && defined(FILTER_EDGES)
    c=antialias(c);
  #endif
  c = (c - 0.5) * uContrast + 0.5;
  c.r *= 1.0 + uWarm * 0.06;
  c.g *= 1.0 + uWarm * 0.02;
  c.b *= 1.0 - uWarm * 0.04;
  #ifndef PLAIN
    c=cloudLight(max(c,vec3(0.)));
  #endif
  float vig = 1.0 - smoothstep(0.37, 0.77, length(vUv - 0.5));
  c *= mix(1.0, vig, uVignette+uLens*.19);
  gl_FragColor = vec4(c, src.a);
  #include <colorspace_fragment>
}
`;

export class ColorGrade {
  private readonly sky=skyTile();
  private readonly texel=new THREE.Vector2();
  private readonly origin=new THREE.Vector2();
  private readonly across=new THREE.Vector2();
  private readonly down=new THREE.Vector2();
  private readonly time={value:0};
  private readonly mood={value:0};
  private readonly lens={value:0};
  private readonly target: THREE.WebGLRenderTarget;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: THREE.ShaderMaterial;
  private width: number;
  private height: number;

  constructor(width: number, height: number, smooth=true) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.target = new THREE.WebGLRenderTarget(this.width, this.height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      colorSpace: THREE.SRGBColorSpace,
    });
    this.material = new THREE.ShaderMaterial({
      defines:smooth?{FILTER_EDGES:1}:{},
      uniforms: {
        uClouds:{value:this.sky},uTime:this.time,uSky:this.mood,uLens:this.lens,
        uTexel:{value:this.texel},
        uOrigin:{value:this.origin},uAcross:{value:this.across},uDown:{value:this.down},
        tDiffuse: { value: this.target.texture },
        uWarm: { value: 0.1 },
        uContrast: { value: 1.08 },
        uVignette: { value: 0.105 },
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
    this.texel.set(1/this.width,1/this.height);
    this.target.setSize(this.width, this.height);
  }

  project(corners:readonly {x:number;y:number}[],time:number):void{
    const [a,b,,d]=corners;
    if(!a||!b||!d)return;
    this.origin.set(a.x,a.y);
    this.across.set(b.x-a.x,b.y-a.y);
    this.down.set(d.x-a.x,d.y-a.y);
    this.time.value=time;
  }

  light(preset:LightPreset,lens=0):void{
    this.mood.value=preset==="amber"?1:preset==="blue"?-1:0;
    this.lens.value=lens;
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
    this.sky.dispose();
    this.target.dispose();
    this.material.dispose();
    const quad = this.scene.children[0];
    if (quad instanceof THREE.Mesh) quad.geometry.dispose();
  }
}
