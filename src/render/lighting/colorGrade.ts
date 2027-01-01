import { skyFragment,skyTile,type LightPreset } from "./skylight";
/**
 * Shape the linear scene before display conversion. The same fullscreen
 * pass handles edge filtering, clouds, aerial perspective and colour.
 */

import * as THREE from "three";

const VERT = /* glsl */ `
varying vec2 vUv;
varying vec2 vOvercast;
varying float vSpan;
uniform vec2 uOrigin,uAcross,uDown;
uniform float uTime;
void main() {
  vUv = uv;
  // Orthographic motion is affine. Compute sunlight coordinates on
  // the corners so translating the camera keeps clouds on the land.
  vec2 plane=uOrigin+uAcross*uv.x+uDown*(1.-uv.y);
  vOvercast=(plane-vec2(.21,-.105)*uTime)/82.;
  vSpan=mix(.26,1.,smoothstep(13.,65.,length(uAcross)));
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uVignette;
varying vec2 vUv;
${skyFragment}
void main() {
  // This pass runs at the drawing buffer's native dimensions. Sample
  // the centre exactly. Diagonal edge taps retain bilinear filtering.
  vec4 src = texelFetch(tDiffuse, ivec2(gl_FragCoord.xy), 0);
  vec3 c = src.rgb;
  #if !defined(PLAIN) && defined(FILTER_EDGES)
    c=antialias(c);
  #endif
  // Preserve dark fibres and weapon silhouettes through the cloud pass.
  // The original grade cut off every channel below a fixed black level.
  vec3 linear = max(vec3(0.),c-.036);
  float lum = lightness(linear);
  float green = smoothstep(.007,.086,linear.g-max(linear.r*.91,linear.b));
  float sun = smoothstep(.038,.39,lum);
  float shade = 1.-smoothstep(.006,.082,lum);
  float strength = .925 - .122*green;
  c = mix(vec3(lum),linear,strength);
  // A cool reflected sky in open shade, straw and clay in direct light.
  // Keep the reference point achromatic for the player's team colours.
  c *= mix(vec3(.99,.977,1.017),vec3(1.11,1.008,.887),sun);
  c *= mix(.923,1.115,smoothstep(.004,.178,lum));
  c += vec3(.0023,.0026,.0033)*shade;
  c += green * vec3(.022,-.003,.0);
  #ifndef PLAIN
    c=cloudLight(max(c,vec3(0.)));
  #endif
  // Ease bright metal, pale hides and sunlit reeds into the display
  // range. The existing fire can still reach full luminance.
  vec3 hot = max(vec3(0.), c-.431);
  c -= hot*hot/(hot+.83);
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
        uVignette: { value: 0.149 },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    // Overscan one triangle. A quad runs the edge filter twice along
    // the diagonal on GPUs shading pixels in 2-by-2 groups.
    const screen=new THREE.BufferGeometry();
    screen.setAttribute("position",new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
    screen.setAttribute("uv",new THREE.Float32BufferAttribute([0,0,2,0,0,2],2));
    const pass=new THREE.Mesh(screen,this.material);
    pass.frustumCulled=false;
    this.scene.add(pass);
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
    // Only colour survives this pass. Tile renderers may discard the
    // transient depth buffer without storing it to device memory.
    const gl=renderer.getContext();
    if("invalidateFramebuffer" in gl) gl.invalidateFramebuffer(gl.FRAMEBUFFER,[gl.DEPTH_ATTACHMENT]);
    renderer.setRenderTarget(prev);
    // The full-screen pass replaces every pixel with depth testing off.
    const clear=renderer.autoClear;
    renderer.autoClear=false;
    try {
      renderer.render(this.scene, this.camera);
    } finally {
      renderer.autoClear=clear;
    }
    renderer.info.render.calls = sceneCalls + 1;
    renderer.info.render.triangles = sceneTris;
  }

  dispose(): void {
    this.sky.dispose();
    this.target.dispose();
    this.material.dispose();
    const pass=this.scene.children[0];
    if(pass instanceof THREE.Mesh)pass.geometry.dispose();
  }
}
