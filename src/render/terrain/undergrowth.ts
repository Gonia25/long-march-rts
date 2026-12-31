/**
 * Three habitats, four variants each. The shared atlas bakes folded blades,
 * flower heads, fern fronds and cattails with tools/woodland.mjs. Only one
 * rooted card per tuft is needed for animation, lighting and cast shadows.
 */
import * as THREE from "three";
import { environmentFog } from "./environmentFog";
import type { FoliageKit } from "./foliage";

export type GroundPlant = "grassClumps" | "ferns" | "reeds";
export interface PlantTrails {
  tracks: THREE.IUniform<THREE.Texture | null>;
  extent: THREE.IUniform<THREE.Vector2>;
}

export function plantKit(kind: GroundPlant): FoliageKit {
  const width = kind === "grassClumps" ? 1.34 : 1.46;
  const height = kind === "reeds" ? 1.48 : kind === "ferns" ? 1.18 : .97;
  const card = new THREE.PlaneGeometry(width, height);
  card.translate(0, height * .352, 0);
  const normals = card.getAttribute("normal");
  for (let i = 0; i < normals.count; i++) normals.setXYZ(i, 0, 1, 0);
  return {close: card, combat: card.clone(), strategic: card.clone()};
}

export function plantMaterial(kind: GroundPlant, atlas: THREE.Texture, trails?: PlantTrails): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({map: atlas, alphaTest: .34});
  const right = {value: new THREE.Vector3(1, 0, 0)};
  const time = {value: 0};
  mat.userData.right = right;
  mat.userData.uTime = time;
  const row = kind === "grassClumps" ? 2 : kind === "ferns" ? 1 : 0;
  mat.customProgramCacheKey = () => "hearth-understory-" + kind + "-" + !!trails;
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = "varying vec3 vBlade;\n" + environmentFog(shader.fragmentShader)
      .replace("#include <map_fragment>", `
        vec4 samplePlant = texture2D(map, vMapUv, -.34);
        // Break the straight cut where the upright card meets the earth.
        // Leave stalks at the centre anchored, taper the low outer blades.
        float skirt = abs(vBlade.x) + vBlade.x*(vBlade.z-.5)*.53;
        samplePlant.a *= smoothstep(.043,.155,vBlade.y - skirt*skirt*.96);
        // The low leaves are shaded by the same clump. Pale tips of
        // bent grass and seed heads catch the sun above their neighbours.
        float tip = smoothstep(.12,.84,vBlade.y + vBlade.x*.13);
        float seed = vBlade.z;
        vec3 albedo = samplePlant.rgb;
        float luma = dot(albedo,vec3(.29,.60,.11));
        vec3 straw = mix(vec3(.57,.82,.35), vec3(1.12,.87,.42),seed);
        vec3 blade = mix(straw*luma,albedo,.29);
        blade *= mix(vec3(.53,.58,.57),vec3(1.25,1.14,.92),tip);
        // Retain red/brown cattails and the hues of occasional flowers.
        float flower = smoothstep(.09,.32, max(albedo.r-albedo.g,albedo.b-albedo.g));
        diffuseColor *= vec4(mix(blade,albedo*.91,flower), samplePlant.a);
      `);
    shader.uniforms.uRight = right;
    shader.uniforms.uTime = time;
    if (trails) {
      shader.uniforms.uTracks = trails.tracks;
      shader.uniforms.uExtent = trails.extent;
    }
    shader.vertexShader = `
      uniform vec3 uRight;
      uniform float uTime;
      varying vec3 vBlade;
      ${trails ? "uniform sampler2D uTracks; uniform vec2 uExtent;" : ""}
    ` + shader.vertexShader
      .replace("#include <uv_vertex>", `
        #include <uv_vertex>
        vec3 root = instanceMatrix[3].xyz;
        float seed = fract(dot(root.xz,vec2(.34,.576)));
        float index = floor(seed * 4.);
        float clump = .5 + .5*sin(root.x*.73 + sin(root.z*.57)*1.83 + root.z*.56);
        vBlade = vec3(.5-uv.x, uv.y, clump*.61 + seed*.39);
        ${row === 2 ? `
          // Concentrate the blooms in loose patches. Most of the meadow is plain grass.
          float cluster = sin(root.x*.81) * sin(root.z*.53 + root.x*.32);
          float bloom = .76 + .21*cluster;
          index = seed < bloom ? step(bloom*.47,seed) : 2. + step(.86+.15*cluster,seed);
        ` : row === 0 ? "index = min(2.,index) + step(.914,seed);" : `
          // A few of the ferns shelter taller woodland flowers.
          float cluster = sin(root.z*.63 - root.x*.23);
          index = floor(seed*3.) + step(.91+.069*cluster,seed);
        `}
        vMapUv = (vec2(index, ${row}.0) + vMapUv) / vec2(4.,3.);
      `)
      .replace("#include <begin_vertex>", `
        #include <begin_vertex>
        float wind = sin(root.x*.61 + root.z*.32 + uTime*1.48)*.074 +
                     sin(root.z*1.52 + uTime*2.37 + seed*3.)*.024;
        vec3 axis = normalize(uRight * mat3(instanceMatrix));
        float tall = 1.;
        ${trails ? `
          // One vertex lookup per corner. Repeated foot traffic flattens
          // tall tufts at the same positions where the soil wears through.
          float wear = texture2D(uTracks, root.xz / uExtent).r;
          tall -= .91 * smoothstep(.057,.48,wear);
        ` : ""}
        float spread = .86 + .34 * fract(seed*3.49);
        float lean = wind + .22*(seed-.5);
        transformed = vec3(0.,position.y*tall*(1.015-.20*seed),0.) +
                      axis*(position.x*(.72+.28*tall)*spread + lean*max(0.,position.y));
      `);
  };
  return mat;
}
