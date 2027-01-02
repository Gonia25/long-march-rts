import * as THREE from "three";
import { hash2, valueNoise } from "./noise";
import { environmentFog } from "./environmentFog";
import type { TerrainTextureSet } from "./textures";
import type { TerrainThemeId } from "../../terrainThemes";
import { registerGroundTerrainTheme, styleLightGroundShader } from "./groundThemes";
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
      const ripples=valueNoise((x+bend*2.3)*.95,(z-x*.16)*.19,23);
      rgba[pos*4]=Math.min(255,230*ripples+noise*52);
      rgba[pos*4+2]=Math.min(255,250*water);
    }
    rgba[pos*4+3]=240;
  }
  return rgba;
}

/** One two-triangle surface for the low preset. Reuse the grass, relief,
 * gravel and shared noise maps for a readable bank, ford and moving water. */
export function createLightMaterial(textures: TerrainTextureSet, width: number, height: number,
  mask: THREE.IUniform<THREE.Texture | null>, clock: THREE.IUniform<number>, theme:TerrainThemeId="original"): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({map:textures.grain});
  const groundTheme=registerGroundTerrainTheme(material,textures.groundDetail,theme);
  material.customProgramCacheKey=()=>groundTheme.id==="original"?"age1-light-ground-original-v1":"age1-light-ground-themed-v1";
  material.onBeforeCompile = shader => {
    shader.uniforms.uGround = mask;
    shader.uniforms.uClock = clock;
    shader.uniforms.uMapSize = {value:new THREE.Vector2(width,height)};
    shader.uniforms.uField = {value:textures.field};
    shader.uniforms.uGroundDetail = groundTheme.detail;
    shader.fragmentShader = `
      uniform sampler2D uGround;
      uniform sampler2D uField;
      uniform sampler2D uGroundDetail;
      uniform vec2 uMapSize;
      uniform float uClock;
    ` + environmentFog(shader.fragmentShader).replace("#include <map_fragment>", `
      vec2 p = vec2(vMapUv.x, 1.-vMapUv.y)*uMapSize;
      vec2 q = mat2(.81,.59,-.59,.81)*p;
      vec4 field = texture2D(uField, q*(.236/128.))-.5;
      vec4 noise = texture2D(uField, p*(1.59/128.))-.5;
      vec2 grain = p + field.xy*.69 + noise.zw*.063;
      vec4 relief = texture2D(uGroundDetail, grain*.088, -.19) - vec4(.502,.502,.502,.553);
      vec4 ground = texture2D(uGround, (p+noise.rg*.143+field.xy*.096+relief.a*.19)/uMapSize);
      vec3 scan = texture2D(map,grain*.089,-.18).rgb - .502;
      vec3 gravel = vec3(.171,.154,.133) * max(.21,1.+3.16*scan.g);
      float hollow = relief.a + field.r*.55 + noise.a*.24;
      float detail = clamp(scan.r*1.63 + noise.z*.25 + scan.g*.23, -.57,.76);
      float green = smoothstep(-.25,.25,hollow + detail*.36 + .066 - ground.g*.54);
      vec3 grass = mix(vec3(.174,.132,.057),vec3(.071,.099,.028),green);
      grass *= (1.+detail)*(.36 + .77*ground.r + field.b*.32);
      float wear = smoothstep(.081,.82,ground.g + noise.w*.24 + relief.a*.42 - detail*.18 + scan.b*.24);
      vec3 soil = mix(vec3(.164,.113,.067),vec3(.283,.201,.117),smoothstep(.14,.96,ground.g));
      soil *= 1. + scan.b*1.31 + noise.g*.23 + scan.g*.46 + field.b*.25;
      vec3 land = mix(grass,soil,wear);
      float tufts = smoothstep(-.12,.23,field.a*.6 + noise.r*.45 - .38*relief.a);
      float stem = relief.r*(1.-wear)*(.55+1.58*tufts);
      float stubble = relief.b*(.95-.46*green);
      float chips = relief.g*(.46+.76*wear);
      float shade = min(stem,0.) + min(stubble,0.) + min(chips,0.);
      land *= max(.36,1.+1.48*shade);
      land += max(0.,stem)*mix(vec3(.69,.51,.165),vec3(.357,.352,.114),green);
      land += max(0.,chips)*vec3(.54,.51,.47) + max(0.,stubble)*vec3(.416,.316,.155);
      if (ground.b>.052) {
        // Keep the slate channel, olive shelf and silver crests on the
        // two-triangle fallback. Red is static turbulence, blue is depth.
        float depth = smoothstep(.27,.89,ground.b);
        float gravelLine = smoothstep(.059,.28,ground.b) * clamp(.84 + noise.r*.27 + detail*.39,.56,1.);
        land = mix(land,max(vec3(.01),gravel*.72+relief.g*.28),gravelLine);
        vec2 braid = p + field.xy*.47 + noise.xy*.16;
        vec4 wave = texture2D(uField,(braid - vec2(0.,.53)*uClock)*vec2(11.2,4.6)/128.);
        vec3 deep = mix(vec3(.024,.046,.059),vec3(.078,.121,.151),ground.r);
        vec3 stream = mix(vec3(.086,.125,.087),deep,depth);
        stream *= 1. + (wave.g-.5)*.65 + noise.z*.32 + field.g*.36;
        float fringe = 1.-smoothstep(.047,.28,abs(ground.b-.44));
        float chop = smoothstep(-.22,.19,field.b + .42*noise.g);
        float surge = smoothstep(.79,.989,wave.r*.82 + wave.g*.18 + .17*noise.b);
        float breaks = wave.b*.73 + wave.r*.19 + .22*noise.w + .97*(gravel.r-.122) + .29*relief.g;
        float foam = (fringe+.026)*smoothstep(.59,.97,breaks);
        stream += vec3(.71,.84,.94)*(surge*(.097+.46*chop) + foam*.86);
        land = mix(land,stream,.55*depth + .43*smoothstep(.058,.31,ground.b));
      }
      diffuseColor.rgb = land*mix(vec3(.20,.218,.242),vec3(1.108,1.061,1.025),smoothstep(.098,.97,ground.a));
    `);
    styleLightGroundShader(shader,groundTheme);
  };
  return material;
}
