import * as THREE from "three";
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
    texture.anisotropy = 2;
    return texture;
  } catch {
    return undefined;
  }
}

export function canopyKit(width = 3.84, center = 1.65): FoliageKit {
  // 3.84 is the ortho bake width; center was 1.65 tiles above the roots.
  const quad = new THREE.PlaneGeometry(width, width * Math.SQRT2);
  quad.translate(0, center, 0);
  return { close: quad, combat: quad.clone(), strategic: quad.clone() };
}

export function canopyMaterials(atlas: THREE.Texture, kind: string, wind: number) {
  const options = { map: atlas, alphaTest: .39, side: THREE.DoubleSide };
  const color = new THREE.MeshBasicMaterial({ ...options, toneMapped: false });
  const berries = kind === "berryBushes";
  color.transparent = !berries;
  color.forceSinglePass = true;
  const depth = new THREE.MeshDepthMaterial({ ...options, depthPacking: THREE.RGBADepthPacking });
  const time = { value: 0 };
  const right = { value: new THREE.Vector3(1, 0, 0) };
  color.userData.uTime = time;
  color.userData.right = right;
  // The atlas packs 4 deciduous varieties, then two pines in row-major order.
  const first = kind === "pineTrees" ? 4 : kind === "oakTrees" ? 1 : 0;
  const stride = first === 4 ? 1 : 2;
  for (const mat of [color, depth]) {
    mat.customProgramCacheKey = () => "hearth-canopy-" + kind + "-" + wind;
    mat.onBeforeCompile = shader => {
      // The bakes carry occlusion and light between individual leaves.
      // Keep that detail through the mip chain and vary the tint, rather
      // than mirroring the image and reversing its cast shadows.
      if (mat === color) {
        shader.fragmentShader = environmentFog(shader.fragmentShader);
        shader.vertexShader = "varying vec3 vCrownLight;\n" +
          shader.vertexShader.replace("#include <uv_vertex>", `
            #include <uv_vertex>
            float sun = dot(uRight,vec3(-.89,0.,.46)) * (uv.x-.5);
            float seed = fract(dot(instanceMatrix[3].xz, vec2(.413, .277)));
            vCrownLight = vec3(sun, uv.y, seed);
          `);
        shader.fragmentShader = "varying vec3 vCrownLight;\n" +
          shader.fragmentShader.replace("#include <map_fragment>", `
            diffuseColor *= texture2D(map, vMapUv, -.52);
            float top = smoothstep(.16,.88, vCrownLight.y + .43*vCrownLight.x);
            float seed = vCrownLight.z;
            vec3 leaf = diffuseColor.rgb * mix(vec3(.58,.62,.65),vec3(.83,.82,.79),top);
            leaf *= 1. + (seed - .44) * vec3(.41,.19,-.22);
            float bark = smoothstep(.008,.04,diffuseColor.r - diffuseColor.g);
            ${berries ? "" : "bark *= 1. - smoothstep(.26,.57,vCrownLight.y);"}
            diffuseColor.rgb = mix(leaf, diffuseColor.rgb * ${berries ? "1.04" : "1.14"}, bark);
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
      shader.uniforms.uRight = right;
      shader.vertexShader = `
        uniform float uTime;
        uniform vec3 uRight;
      ` + shader.vertexShader.replace("#include <uv_vertex>", `
        #include <uv_vertex>
        vec3 root = instanceMatrix[3].xyz;
        float variant = fract(dot(root.xz, vec2(.75488,.56984)));
        float cell = ${berries ? "floor(variant * 6.)" : `${first}.0 + step(.5,variant) * ${stride}.0`};
        vec2 tile = vec2(mod(cell,3.0), 1.0-floor(cell/3.0));
        vMapUv = (tile + vMapUv) / vec2(3.,2.);
      `).replace("#include <begin_vertex>", `
        #include <begin_vertex>
        float gust = sin(uTime * 1.15 + root.x*.35 + root.z*.27);
        float sway = (gust + .28*sin(uTime*2.7 + variant*9.3 + gust)) * ${wind.toFixed(4)};
        float crown = smoothstep(${berries ? ".1,.52" : ".5,3.2"},position.y);
        vec3 axis = uRight * mat3(instanceMatrix);
        // Keep the crown cross-section perpendicular to a tipping trunk.
        axis = normalize(vec3(axis.x, 0., axis.z));
        float height = ${berries ? "position.y * .78 + .17" : "position.y"};
        float breadth = ${berries ? ".88 + .21" : ".84 + .31"} * fract(variant * 4.81);
        transformed = vec3(0., height, 0.) + axis * (position.x * breadth + crown*sway);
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
