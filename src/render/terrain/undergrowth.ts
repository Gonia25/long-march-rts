/**
 * Three habitats, four variants each. The shared atlas bakes folded blades,
 * flower heads, fern fronds and cattails with tools/woodland.mjs. Only one
 * rooted card per tuft is needed for animation, lighting and cast shadows.
 */
import * as THREE from "three";
import { sunFilter } from "../lighting/sunFilter";
import { environmentFog } from "./environmentFog";
import type { FoliageKit } from "./foliage";

export type GroundPlant = "grassClumps" | "ferns" | "reeds";
export interface PlantTrails {
  tracks: THREE.IUniform<THREE.Texture | null>;
  extent: THREE.IUniform<THREE.Vector2>;
}

// Reeds are the envelope of the combined batch. The vertex shader crops
// each of the three rows inside it before rasterization.
export function plantKit(kind: GroundPlant): FoliageKit {
  const width = kind === "grassClumps" ? 1.34 : 1.46;
  const height = kind === "reeds" ? 1.48 : kind === "ferns" ? 1.18 : 1.08;
  const card = new THREE.PlaneGeometry(width,height).translate(0, height*.352, 0);
  const normals = card.getAttribute("normal");
  for (let i = 0; i < normals.count; i++) normals.setXYZ(i, 0, 1, 0);
  return {close: card, combat: card.clone(), strategic: card.clone()};
}

export function plantMaterial(atlas: THREE.Texture, trails?: PlantTrails,
  canopy?: THREE.Texture): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({map: atlas, alphaTest: .32});
  const right = {value: new THREE.Vector3(1, 0, 0)};
  const time = {value: 0};
  mat.userData.right = right;
  mat.userData.uTime = time;
  mat.userData.rootedCard = true;
  // Reuse the two green broadleaf bakes for pockets of low coppice. Cut
  // above the trunks to keep these distinct from harvestable trees.
  const shrubs = !!canopy;
  mat.customProgramCacheKey = () => "hearth-understory-" + !!trails + "-" + shrubs;
  mat.onBeforeCompile = shader => {
    const fields = "varying vec4 vBlade; flat varying vec4 vStraw;\n";
    if (shrubs) shader.uniforms.uShrubs = {value: canopy};
    shader.fragmentShader = fields + (shrubs ? "uniform sampler2D uShrubs;\n" : "") + environmentFog(shader.fragmentShader)
      .replace("#include <shadowmap_pars_fragment>", sunFilter)
      .replace("#include <alphatest_fragment>", "")
      .replace("#include <map_fragment>", `
        ${shrubs ? `
          // Calculate derivatives outside the branch. Each card uses only
          // one sampler, including where adjacent quads share a screen tile.
          vec2 dx = dFdx(vMapUv)*.79, dy = dFdy(vMapUv)*.79;
          vec4 samplePlant = vBlade.w > .5 ? textureGrad(uShrubs,vMapUv,dx,dy) : textureGrad(map,vMapUv,dx,dy);
        ` : "vec4 samplePlant = texture2D(map, vMapUv, -.34);"}
        // Break the straight cut where the upright card meets the earth.
        // Leave stalks at the centre anchored, taper the low outer blades.
        float skirt = abs(vBlade.x) + vBlade.x*(vBlade.z-.5)*.53;
        float edge = vBlade.y - skirt*skirt*(1.1+.59*vBlade.w);
        edge += clamp((samplePlant.g-.07)*.46,-.023,.064);
        diffuseColor.a *= samplePlant.a * smoothstep(.083,.213,edge);
        if (diffuseColor.a < alphaTest - .05*vStraw.w) discard;
        // The low leaves are shaded by the same clump. Pale tips of
        // bent grass and seed heads catch the sun above their neighbours.
        float tip = smoothstep(.12,.84-.19*vStraw.w,vBlade.y + vBlade.x*.13);
        vec3 albedo = samplePlant.rgb;
        float luma = dot(albedo,vec3(.29,.60,.11));
        vec3 blade = mix(vStraw.rgb*luma,albedo*.88,.32);
        blade *= mix(vec3(.41,.48,.51),vec3(1.35,1.14,.87),tip);
        // Retain red/brown cattails and the hues of occasional flowers.
        float flower = smoothstep(.09,.32, max(albedo.r-albedo.g,albedo.b-albedo.g));
        vec3 plant = mix(blade,albedo*.85,flower);
        // Warm light reflected by the soil at the foot of each clump.
        diffuseColor.rgb *= mix(vec3(.049,.041,.019),plant,smoothstep(.11,.29,edge));
      `);
    shader.uniforms.uRight = right;
    shader.uniforms.uTime = time;
    if (trails) {
      shader.uniforms.uTracks = trails.tracks;
      shader.uniforms.uExtent = trails.extent;
    }
    shader.vertexShader = fields + `
      attribute float species;
      uniform vec3 uRight;
      uniform float uTime;
      ${trails ? "uniform sampler2D uTracks; uniform vec2 uExtent;" : ""}
    ` + shader.vertexShader
      .replace("#include <uv_vertex>", `
        #include <uv_vertex>
        vec3 root = instanceMatrix[3].xyz;
        float seed = fract(dot(root.xz,vec2(.34,.576)));
        float index = floor(seed * 4.);
        float clump = .5 + .5*sin(root.x*.73 + sin(root.z*.57)*1.83 + root.z*.56);
        bool grass = species == 2.;
        bool fern = species == 1.;
        vec4 box = grass ? vec4(.06,.02,.94,.80) : fern ? vec4(.08,.03,.95,.94) : vec4(.17,.07,.91,.97);
        vec2 panel = mix(box.xy,box.zw,uv);
        vec2 card = (panel-vec2(.5,.148)) * (grass ? vec2(1.34,1.08) : vec2(1.46,fern ? 1.18 : 1.48));
        vBlade = vec4(.5-panel.x,panel.y,clump*.61 + seed*.39,0.);
        vStraw = vec4(mix(vec3(.39,.67,.25),vec3(1.09,.79,.31),vBlade.z),grass ? 1. : 0.);
        if (grass) {
          // Concentrate the blooms in loose patches. Most of the meadow is plain grass.
          float cluster = sin(root.x*.81) * sin(root.z*.53 + root.x*.32);
          float bloom = .76 + .21*cluster;
          index = seed < bloom ? step(bloom*.47,seed) : 2. + step(.86+.15*cluster,seed);
        } else if (fern) {
          // A few of the ferns shelter taller woodland flowers.
          float cluster = sin(root.z*.63 - root.x*.23);
          index = floor(seed*3.) + step(.91+.069*cluster,seed);
        } else {
          index = min(2.,index) + step(.914,seed);
        }
        vMapUv = (vec2(index,species)+panel) / vec2(4.,3.);
        ${shrubs ? `
          if (fern && clump*.53 + fract(seed*3.7)*.47 > .57) {
            vBlade.w = 1.;
            vStraw.rgb = mix(vec3(.36,.65,.19),vec3(.93,.89,.25),seed);
            vec2 leaves = vec2(.5+(panel.x-.5)*.866,.286+.73*panel.y);
            vMapUv = (vec2(0.,step(.5,seed))+leaves)/vec2(3.,2.);
          }
        ` : ""}
        if (grass) {
          // Some of the plain tufts share the narrow grass from between
          // the cattails. Keep both flowering varieties in their patches.
          if (index < 2. && fract(seed*5.17+clump*.18) > .7) {
            vMapUv = vec2(1.5+(panel.x-.5)*.73,.044+panel.y*1.15)/vec2(4.,3.);
          }
        }
      `)
      .replace("#include <begin_vertex>", `
        #include <begin_vertex>
        float wind = sin(root.x*.61 + root.z*.32 + uTime*1.48)*.074 +
                     sin(root.z*1.52 + uTime*2.37 + seed*3.)*.024;
        float tall = 1.;
        ${trails ? `
          // One vertex lookup per corner. Repeated foot traffic flattens
          // tall tufts at the same positions where the soil wears through.
          float wear = texture2D(uTracks, root.xz / uExtent).r;
          tall -= .91 * smoothstep(.057,.48,wear);
        ` : ""}
        float spread = .83 + .36 * fract(seed*3.49);
        float lean = wind * (1.-.56*vBlade.w) + .22*(seed-.5);
        if (grass) {
          float stem = fract(seed*7.53 + clump*.68);
          lean += .57*(stem-.5);
          spread *= .70 + .44*stem;
          tall *= .83 + .36*fract(seed*4.91);
        }
        transformed = vec3(0.,card.y*tall*(1.015-.20*seed+.11*vBlade.w),0.) +
                      uRight*(card.x*(.72+.28*tall)*spread + lean*max(0.,card.y));
      `);
  };
  return mat;
}
