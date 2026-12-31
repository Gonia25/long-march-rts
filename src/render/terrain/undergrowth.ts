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
  const width = kind === "reeds" ? 1.15 : kind === "ferns" ? 1.33 : 1.04;
  const height = kind === "reeds" ? 1.72 : kind === "ferns" ? 1.43 : 1.03;
  const card = new THREE.PlaneGeometry(width, height);
  card.translate(0, height * .307, 0);
  const normals = card.getAttribute("normal");
  for (let i = 0; i < normals.count; i++) normals.setXYZ(i, 0, 1, 0);
  return {close: card, combat: card.clone(), strategic: card.clone()};
}

export function plantMaterial(kind: GroundPlant, atlas: THREE.Texture, trails?: PlantTrails): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({map: atlas, alphaTest: .27});
  const right = {value: new THREE.Vector3(1, 0, 0)};
  const time = {value: 0};
  mat.userData.right = right;
  mat.userData.uTime = time;
  const row = kind === "grassClumps" ? 2 : kind === "ferns" ? 1 : 0;
  mat.customProgramCacheKey = () => "hearth-understory-" + kind + "-" + !!trails;
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = environmentFog(shader.fragmentShader).replace("#include <map_fragment>", `
      diffuseColor *= texture2D(map, vMapUv, -.38);
      diffuseColor.rgb *= vec3(.79, .84, .83);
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
      ${trails ? "uniform sampler2D uTracks; uniform vec2 uExtent;" : ""}
    ` + shader.vertexShader
      .replace("#include <uv_vertex>", `
        #include <uv_vertex>
        vec3 root = instanceMatrix[3].xyz;
        float seed = fract(dot(root.xz,vec2(.34,.576)));
        float index = floor(seed * 4.);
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
        float wind = sin(root.x*.73 + root.z*.4 + uTime*2.1)*.059 +
                     sin(root.z*1.52 + uTime*1.37 + seed*3.)*.03;
        vec3 axis = normalize(uRight * mat3(instanceMatrix));
        float tall = 1.;
        ${trails ? `
          // One vertex lookup per corner. Repeated foot traffic flattens
          // tall tufts at the same positions where the soil wears through.
          float wear = texture2D(uTracks, root.xz / uExtent).r;
          tall -= .91 * smoothstep(.057,.48,wear);
        ` : ""}
        transformed = vec3(0.,position.y*tall,0.) +
                      axis*(position.x*(.72+.28*tall) + wind*max(0.,position.y));
      `);
  };
  return mat;
}
