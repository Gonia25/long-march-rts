import * as THREE from "three";
import { hash2, valueNoise } from "./noise";
import { environmentFog } from "./environmentFog";
import type { TerrainTextureSet } from "./textures";
import { sampleWaterField, SPLAT_SCALE as S } from "./splatMap";
import { TerrainId, type TerrainMapView } from "./types";

/**
 * Low preset. Bake tint, dirt, water and occlusion into one filtered texel.
 * This replaces the old tile mask without adding geometry or texture lookups.
 */
export function lightGround(view: TerrainMapView): Uint8Array {
  const width=view.width*S, height=view.height*S;
  const rgba=new Uint8Array(width*height*4);
  for(let z=0;z<height;z++) for(let x=0;x<width;x++) {
    const pos=z*width+x, tile=view.tiles[Math.floor(z/S)*view.width+Math.floor(x/S)];
    const noise=hash2(x,z,38);
    const wet=tile===TerrainId.Water, ford=tile===TerrainId.Ford, bank=tile===TerrainId.Riverbank;
    rgba[pos*4]=(tile===TerrainId.Forest?119:183)+noise*71;
    rgba[pos*4+1]=bank ? 255*(.43+.33*noise) : 0;
    if(wet || ford || bank) {
      // The centre of a ford remains shallow even where the bank bends.
      const offset=(noise-.5)*.11;
      const bend=(valueNoise(x*.16,z*.16,44)-.5)*(ford ? .24 : .74);
      const water=sampleWaterField(view,(x+.5)/S-.5+offset+bend,(z+.5)/S-.5-offset+bend*.36);
      const ripples=valueNoise((x+z)*.34,(z-x)*.91,23);
      rgba[pos*4]=Math.min(255,230*ripples+noise*52);
      rgba[pos*4+2]=Math.min(255,250*water);
    }
    rgba[pos*4+3]=240;
  }
  return rgba;
}

/** One two-triangle surface for the low preset. Reuse the grass, path,
 * gravel and shared noise maps for a readable bank, ford and moving water. */
export function createLightMaterial(textures: TerrainTextureSet, width: number, height: number,
  mask: THREE.IUniform<THREE.Texture | null>, clock: THREE.IUniform<number>): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({map:textures.grassDiff});
  material.onBeforeCompile = shader => {
    shader.uniforms.uGround = mask;
    shader.uniforms.uClock = clock;
    shader.uniforms.uMapSize = {value:new THREE.Vector2(width,height)};
    shader.uniforms.uField = {value:textures.field};
    shader.uniforms.uDust = {value:textures.pathDiff};
    shader.uniforms.uPebbles = {value:textures.rockDiff};
    shader.fragmentShader = `
      uniform sampler2D uGround;
      uniform sampler2D uField;
      uniform sampler2D uDust;
      uniform sampler2D uPebbles;
      uniform vec2 uMapSize;
      uniform float uClock;
    ` + environmentFog(shader.fragmentShader).replace("#include <map_fragment>", `
      vec2 p = vec2(vMapUv.x, 1.-vMapUv.y)*uMapSize;
      vec4 field = texture2D(uField,p*(.43/128.))-.5;
      vec4 noise = texture2D(uField,p*(2.37/128.))-.5;
      vec4 ground = texture2D(uGround, (p+noise.rg*.236+field.xy*.22)/uMapSize);
      vec2 q = mat2(.81,.59,-.59,.81)*p+field.zw*.54;
      vec3 meadow = texture2D(map, (p+field.xy*.41)*.08,-.42).rgb;
      vec3 dust = texture2D(uDust,q*.17,-.28).rgb;
      vec3 gravel = texture2D(uPebbles,p*.135,-.48).rgb;
      float detail = clamp((meadow.g-.107)*7.1 + (dust.g-.25)*1.24 + noise.z*.36,-.49,.72);
      float green = smoothstep(-.4,.42,field.z + noise.g*.31);
      vec3 grass = mix(vec3(.173,.15,.057),vec3(.079,.134,.034),green);
      grass *= (1.+detail)*(.32+.82*ground.r+field.x*.41);
      float wear = smoothstep(.031,.88,ground.g + (dust.r-.33)*1.33 + noise.w*.27);
      vec3 soil = dust*vec3(1.05,.86,.61)*(1.+detail*.37);
      vec3 land = mix(grass,soil,wear);
      float depth = smoothstep(.22,.91,ground.b);
      if (ground.b>.062) {
        land = mix(land,gravel*.69,smoothstep(.04,.31,ground.b));
        vec2 flow = mat2(.707,.707,.707,-.707)*p*vec2(13.7,3.8);
        vec4 wave = texture2D(uField,(flow + field.xy*2.7 + vec2(.37,-.73)*uClock)/128.);
        vec3 deep = mix(vec3(.012,.068,.103),vec3(.072,.177,.239),ground.r);
        vec3 stream = mix(vec3(.084,.201,.177),deep,depth);
        float fringe = 1.-smoothstep(.018,.19,abs(ground.b-.54));
        float surge = smoothstep(.716,.932,wave.r*.77 + wave.g*.23 + .16*noise.b);
        float foam = (fringe+.105)*smoothstep(.52,.84,wave.b + .21*noise.w);
        stream += vec3(.52,.71,.79) * (surge*.75 + foam*.61);
        land = mix(land,stream,.81*depth + .18*smoothstep(.03,.24,ground.b));
      }
      diffuseColor.rgb = land*mix(.17,1.12,smoothstep(.10,.99,ground.a));
    `);
  };
  return material;
}
