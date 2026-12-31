import * as THREE from "three";
import { hearthSun } from "../lighting/lightingRig";
import { environmentFog } from "./environmentFog";
import type { FoliageKit } from "./foliage";

/**
 * Six orthographic bakes of detailed, procedural hardwoods and evergreens.
 * The view has fixed pitch. Keep a rooted upright quad aligned to yaw so that
 * units can walk behind it, and project the same alpha-tested shadow in depth.
 */
export async function loadCanopyAtlas(asset: "hearth_canopy" | "hearth_berries" | "hearth_flora" = "hearth_canopy"): Promise<THREE.Texture | undefined> {
  try {
    const texture = await new THREE.TextureLoader().loadAsync(import.meta.env.BASE_URL + "assets/age1/env/" + asset + ".webp?v=5");
    texture.colorSpace = THREE.SRGBColorSpace;
    // Tree and meadow cards face the lens even when the camera turns.
    // Their orthographic bakes project nearly square texels at 45°.
    texture.anisotropy = asset === "hearth_berries" ? 2 : 1;
    return texture;
  } catch {
    return undefined;
  }
}

const crownWidth = 3.84;

export function canopyKit(width = crownWidth, center = 1.65): FoliageKit {
  // 3.84 is the ortho bake width; center was 1.65 tiles above the roots.
  const quad = new THREE.PlaneGeometry(width, width * Math.SQRT2);
  quad.translate(0, center, 0);
  return { close: quad, combat: quad.clone(), strategic: quad.clone() };
}

// Four supporting lines around each hearth_canopy silhouette (alpha > 4
// of 255, plus ~7 texels for mip filtering). Each row stores left and
// right UVs along the lower and upper edges of the same two triangles.
// Both passes trim the transparent corners. UV and world offsets follow
// the same affine transform, preserving individual leaves and roots.
const crownEdges = [
  [[.237,.068,.855,.199], [.092,.981,.776,.945]],
  [[.042,.185,.767,.030], [.254,.977,.960,.940]],
  [[.214,.285,.553,.090], [.287,.976,.831,.947]],
  [[.028,.352,.570,.039], [.268,.977,.971,.940]],
  [[.111,.026,.901,.237], [.417,.967,.576,.967]],
  [[.330,.024,.903,.355], [.031,.944,.627,.975]],
].map(([bottom,top]) => `mix(vec4(${bottom}),vec4(${top}),uv.y)`);
// The six trunks have slightly different flared bases in the bake.
// Lift their heels in tile units, keeping the crown height unchanged,
// until just the last few texels of each root disappear into the soil.
const rootLift = [.21,.35,.15,.27,.22,.19];

export function canopyMaterials(atlas: THREE.Texture, kind: string, wind: number) {
  const options = { map: atlas, alphaTest: .39, side: THREE.DoubleSide };
  const color = new THREE.MeshBasicMaterial({ ...options, toneMapped: false });
  const berries = kind === "berryBushes";
  color.transparent = !berries;
  color.forceSinglePass = true;
  const depth = new THREE.MeshDepthMaterial({ ...options, depthPacking: THREE.RGBADepthPacking });
  const time = { value: 0 };
  const right = { value: new THREE.Vector3(1, 0, 0) };
  // Keep the same alpha cut, gust and root in both passes, but face
  // the depth card toward the light. A camera-facing depth card would
  // rotate the shadow with the player and disappear edge-on to the sun.
  const sun = hearthSun();
  const shadowRight = { value: new THREE.Vector3(sun.z, 0, -sun.x).normalize() };
  color.userData.uTime = time;
  color.userData.right = right;
  color.userData.rootedCard = !berries;
  // The atlas packs 4 deciduous varieties, then two pines in row-major order.
  const mixed = kind === "mixedTrees";
  const species = mixed ? "species" : kind === "pineTrees" ? "1." : kind === "oakTrees" ? "2." : "0.";
  // The different species share an atlas and sunlight. Cooler evergreens
  // and warmer, drier oak crowns help break up long banks of timber.
  const tint = "(pine ? vec3(.72,.91,.98) : oak ? vec3(1.04,.92,.81) : vec3(.94,.98,.87))";
  const profiles = crownEdges.map((edges, i) =>
    `${i === 0 ? "" : "else "}if (cell < ${i}.5) { edge = ${edges}; lift = ${rootLift[i]}; }`
  ).join("\n");
  for (const mat of [color, depth]) {
    mat.customProgramCacheKey = () => "hearth-canopy-" + kind + "-" + wind;
    mat.onBeforeCompile = shader => {
      // The bakes carry occlusion and light between individual leaves.
      // Keep that detail through the mip chain and vary the tint, rather
      // than mirroring the image and reversing its cast shadows.
      if (mat === color) {
        shader.fragmentShader = environmentFog(shader.fragmentShader);
        const palette = berries ? "" : "varying vec3 vPigment;\n";
        shader.vertexShader = palette + "varying vec3 vCrownLight;\n" +
          shader.vertexShader.replace("#include <uv_vertex>", `
            #include <uv_vertex>
            float sun = dot(uRight,vec3(-.89,0.,.46)) * (panel.x-.5);
            float seed = fract(dot(root.xz, vec2(.413, .277)));
            vCrownLight = vec3(sun, panel.y, seed);
            ${berries ? "" : `
              // Neighbouring crowns share a flush of copper or green.
              // Lower trees get more cool skylight under the taller boughs.
              float standHue = .5 + .5*sin(root.x*.74 + root.z*.42 + sin(root.z*.69));
              float age = smoothstep(.62,1.12,length(instanceMatrix[1].xyz));
              float flush = .57*standHue + .43*seed;
              vec3 hue = mix(vec3(.53,.85,.40),vec3(1.11,.82,.24),flush);
              vPigment = hue * ${tint} * (.69 + .24*age + .09*seed);
              vCrownLight.z = age;
            `}
          `);
        shader.fragmentShader = palette + "varying vec3 vCrownLight;\n" +
          shader.fragmentShader.replace("#include <alphatest_fragment>", "").replace("#include <map_fragment>", `
            diffuseColor *= texture2D(map, vMapUv, ${berries ? "-.52" : "-.39"});
            #include <alphatest_fragment>
            vec3 source = diffuseColor.rgb;
            float bark = smoothstep(.005,.047,source.r - source.g);
            float luma = dot(source,vec3(.26,.62,.12));
            ${berries ? `
              float top = smoothstep(.19,.91, vCrownLight.y + .45*vCrownLight.x);
              float seed = vCrownLight.z;
              float fill = .49 + .21*top + .19*seed;
              float hue = smoothstep(.59,1.25,source.r / max(.004,source.g) + seed*.31);
              vec3 leaf = mix(vec3(.63,.91,.43),vec3(1.11,.88,.33),hue) * luma;
              leaf = mix(leaf,source,.24) * fill;
              leaf *= mix(vec3(.72,.79,.95), vec3(1.14,1.02,.82),top);
              float edge = smoothstep(.56,.98, vCrownLight.y + .54*vCrownLight.x);
              leaf += vec3(.24,.17,.075) * edge * smoothstep(.25,.77,luma);
              diffuseColor.rgb = mix(leaf*vec3(.89,.98,.97), source*.87, bark);
            ` : `
              // Soften the outside leaf fringe on non-MSAA displays.
              diffuseColor.a *= smoothstep(.29,.62,diffuseColor.a);
              bark *= 1. - smoothstep(.26,.57,vCrownLight.y);
              float sunward = vCrownLight.y + .68*vCrownLight.x + .13*vCrownLight.z;
              float top = smoothstep(.36,1.02,sunward);
              vec3 leaf = mix(vPigment*luma,source,.28);
              leaf *= mix(vec3(.31,.37,.48),vec3(.76,.64,.45),top);
              // Reserve a warm edge for the brightest leaves facing the sun.
              leaf += vec3(.12,.081,.033)*smoothstep(.74,1.06,sunward)*smoothstep(.32,.85,luma);
              diffuseColor.rgb = mix(leaf,source*vec3(.89,.81,.73),bark);
            `}
          `);
      }
      if (mat === color && !berries) {
        shader.vertexShader = "attribute float cover; varying float vCover;\n" +
          shader.vertexShader.replace("void main() {", "void main() { vCover = cover;");
        shader.fragmentShader = "varying float vCover;\n" +
          shader.fragmentShader.replace("#include <opaque_fragment>",
            "#include <opaque_fragment>\n gl_FragColor.a *= mix(1.,.12,vCover);");
      }
      shader.uniforms.uTime = time;
      shader.uniforms.uRight = mat === depth ? shadowRight : right;
      shader.vertexShader = `
        uniform float uTime;
        uniform vec3 uRight;
        ${mixed ? "attribute float species;" : ""}
      ` + shader.vertexShader.replace("#include <uv_vertex>", `
        #include <uv_vertex>
        vec3 root = instanceMatrix[3].xyz;
        float variant = fract(dot(root.xz, vec2(.75488,.56984)));
        ${berries ? "float cell = floor(variant * 6.);" : `
          bool pine = ${species} == 1.;
          bool oak = ${species} == 2.;
          float cell = (pine ? 4. : oak ? 1. : 0.) + step(.5,variant)*(pine ? 1. : 2.);
        `}
        vec2 tile = vec2(mod(cell,3.0), 1.0-floor(cell/3.0));
        vec2 panel = vMapUv;
        vec2 offset = vec2(0.);
        ${berries ? "" : `
          vec4 edge = vec4(0.);
          float lift = 0.;
          ${profiles}
          panel = mix(edge.xy,edge.zw,uv.x);
          offset = (panel-uv)*vec2(${crownWidth},${crownWidth*Math.SQRT2});
        `}
        vMapUv = (tile + panel) / vec2(3.,2.);
      `).replace("#include <begin_vertex>", `
        #include <begin_vertex>
        float gust = sin(uTime * 1.15 + root.x*.35 + root.z*.27);
        float sway = (gust + .28*sin(uTime*2.7 + variant*9.3 + gust)) * ${wind.toFixed(4)};
        vec3 axis = uRight * mat3(instanceMatrix);
        // Keep the crown cross-section perpendicular to a tipping trunk.
        axis = normalize(vec3(axis.x, 0., axis.z));
        ${berries ? `
          float height = position.y * .78 + .17;
          float crown = smoothstep(.1,.52,position.y);
        ` : `
          ${mixed ? "sway *= pine ? .63636 : oak ? .90909 : 1.;" : ""}
          float height = position.y + offset.y + lift*(1.-panel.y);
          float crown = .235*height;
        `}
        float breadth = ${berries ? ".88 + .21" : ".84 + .31"} * fract(variant * 4.81);
        float lean = ${berries ? "0." : "(fract(variant*7.94)-.5)*.29"};
        transformed = vec3(0., height, 0.) + axis * ((position.x+offset.x) * breadth + crown*(sway+lean));
      `);
    };
  }
  return {color, depth};
}

/** Screen-space cover at the fixed 45 degree camera pitch. A tree in
 * front of a visible actor can obscure the actor from several tiles away.
 * Bucket the subjects across the screen so nearby trees alone test them.
 */
export class CanopyCover {
  private readonly columns = new Map<number, { points: number[]; used: number }>();
  private sin = 0;
  private cos = 1;

  reset(yaw: number): void {
    // Keep storage for each four-tile strip. A moving army shouldn't
    // allocate another set of coordinate arrays on every render frame.
    for (const column of this.columns.values()) column.used = 0;
    this.sin = Math.sin(yaw);
    this.cos = Math.cos(yaw);
  }
  add(x: number, z: number): void {
    const u = this.cos * x - this.sin * z, d = this.sin * x + this.cos * z;
    const key = Math.floor(u / 4);
    let list = this.columns.get(key);
    if (!list) this.columns.set(key, list = {points:[], used:0});
    list.points[list.used++] = u;
    list.points[list.used++] = d;
  }
  overlaps(x: number, z: number, scale: number): boolean {
    const u = this.cos * x - this.sin * z, d = this.sin * x + this.cos * z;
    const pad = 1.17 * scale + .28;
    for (let k = Math.floor((u - pad) / 4); k <= Math.floor((u + pad) / 4); k++) {
      const col = this.columns.get(k);
      if (!col) continue;
      for (let i = 0; i < col.used; i += 2) {
        const delta = d - col.points[i+1]!;
        if (delta > -.2 && delta < 3.75 * scale && Math.abs(col.points[i]! - u) < pad) return true;
      }
    }
    return false;
  }
  update(mesh: THREE.InstancedMesh, changed: boolean, dt: number): void {
    let a = mesh.geometry.getAttribute("cover") as THREE.InstancedBufferAttribute | undefined;
    if (!a) {
      a = new THREE.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count), 1);
      mesh.geometry.setAttribute("cover", a);
      changed = true;
    }
    const m = mesh.instanceMatrix.array;
    let dirty = false;
    for (let i = 0; i < mesh.count; i++) {
      const off = i * 16;
      const hidden = this.overlaps(m[off+12]!, m[off+14]!, m[off+5]!);
      const old = a.getX(i), target = hidden ? 1 : 0;
      const next = changed ? target : old + THREE.MathUtils.clamp(target - old, -dt*4, dt*10);
      if (old !== next) {
        a.setX(i, next);
        dirty = true;
      }
    }
    if (dirty) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, mesh.count);
      a.needsUpdate = true;
    }
  }
}
