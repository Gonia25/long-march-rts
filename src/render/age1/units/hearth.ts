/** Compile a character into a single instanced draw. Adjacent triangles can
 * share animation samples even when their texture coordinates differ. */
import * as THREE from "three";
import { Age1Clip, AGE1_CLIP_COUNT } from "./clips";
import type { BakedVat } from "./bake";

export interface HearthFrames {
  atlas: THREE.CanvasTexture;
  clips: readonly { start: number; frames: number }[];
}

export const HEARTH_ASSETS: Readonly<Record<string, string>> = {
  clubman: "hearth_clubman.glb", civilian: "hearth_civilian.glb",
  civilian_f: "hearth_civilian_f.glb", rock_slinger: "hearth_slinger.glb",
  trail_scout: "hearth_scout.glb", hearth_shaman: "hearth_shaman.glb", hero_a1: "hearth_scorpion.glb",
};

const candidates: Record<Age1Clip, string[]> = {
  [Age1Clip.Idle]: ["idle"], [Age1Clip.Walk]: ["walk"], [Age1Clip.Run]: ["run", "walk"],
  [Age1Clip.Chop]: ["chop", "gather", "attack"], [Age1Clip.Gather]: ["gather", "chop"],
  [Age1Clip.Carry]: ["carry", "walk"], [Age1Clip.Mine]: ["mine", "chop", "gather"],
  [Age1Clip.Build]: ["build", "chop", "gather"], [Age1Clip.AttackMelee]: ["attack", "chop"],
  [Age1Clip.AttackThrow]: ["throw", "attack"], [Age1Clip.Hit]: ["hit", "idle"],
  [Age1Clip.Death]: ["death"],
};

export function motionRows(animations: readonly THREE.AnimationClip[]) {
  const sources = new Map(animations.map(a => [a.name.toLowerCase(), a]));
  const idle = sources.get("idle");
  if (!idle || !sources.has("walk") || !sources.has("death")) throw new Error("Missing required Hearth animation");
  const unique = new Map<THREE.AnimationClip, { start: number; frames: number }>();
  let rows = 0;
  const clips = Array.from({ length: AGE1_CLIP_COUNT }, (_, i) => {
    const source = candidates[i as Age1Clip].map(k => sources.get(k)).find(Boolean) ?? idle;
    const existing = unique.get(source);
    if (existing) return existing;
    const frames = /attack|throw|death/i.test(source.name) ? 17 : source === idle ? 9 : 13;
    const range = { start: rows, frames };
    rows += frames;
    unique.set(source, range);
    return range;
  });
  return { unique, clips, rows };
}

type Surface = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
type Rect = { x: number; y: number; span: number };
const SIZE = 1024;
function makeAtlas(parts: Surface[]) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D atlas context unavailable");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, SIZE, SIZE);
  const maps = new Map<THREE.Texture, Rect>();
  const images = [...new Set(parts.map(p => p.material.map).filter((t): t is THREE.Texture => !!t))]
    .sort((a, b) => (b.image as ImageBitmap).width - (a.image as ImageBitmap).width);
  if (images.length > 8) throw new Error("Hearth atlas capacity exceeded");
  const side = images.length > 5 ? 140 : 244;
  images.forEach((tex, i) => {
    const x = i === 0 ? 2 : 776;
    const y = i === 0 ? 2 : 2 + (i - 1) * (side + 4);
    const span = i === 0 ? (images.length === 1 ? 980 : 768) : side;
    ctx.drawImage(tex.image as CanvasImageSource, x, y, span, span);
    maps.set(tex, {x, y, span});
  });
  const atlas = new THREE.CanvasTexture(canvas);
  atlas.flipY = false;
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = 2;
  const white = { x: 1005, y: 1018, span: 0 };
  return { atlas, maps, white };
}

type Sample = { part: Surface; index: number };
function sampleKey(g: THREE.BufferGeometry, i: number): string {
  let key = "";
  for (const kind of ["position", "normal", "skinIndex", "skinWeight"]) {
    const a = g.getAttribute(kind);
    if (!a) continue;
    for (let k = 0; k < a.itemSize; k++) key += a.getComponent(i, k) + ",";
  }
  return key;
}

function assemble(parts: Surface[], maps: Map<THREE.Texture, Rect>, white: Rect) {
  const positions: number[] = [], normals: number[] = [], paint: number[] = [];
  const uvs: number[] = [], teams: number[] = [], indices: number[] = [], ids: number[] = [];
  const samples: Sample[] = [];
  for (const part of parts) {
    const g = part.geometry, mat = part.material;
    const p = g.getAttribute("position"), n = g.getAttribute("normal");
    const uv = g.getAttribute("uv"), colors = g.getAttribute("color");
    const rect = mat.map ? maps.get(mat.map)! : white;
    const start = ids.length;
    const seen = new Map<string, number>();
    for (let i = 0; i < p.count; i++) {
      const key = sampleKey(g, i);
      let id = seen.get(key);
      if (id === undefined) {
        id = samples.length;
        samples.push({part, index: i});
        seen.set(key, id);
      }
      ids.push(id);
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(n?.getX(i) ?? 0, n?.getY(i) ?? 1, n?.getZ(i) ?? 0);
      const u = THREE.MathUtils.clamp(uv?.getX(i) ?? 0, 0, 1);
      const v = THREE.MathUtils.clamp(uv?.getY(i) ?? 0, 0, 1);
      uvs.push((rect.x + rect.span * u) / SIZE, (rect.y + rect.span * v) / SIZE);
      paint.push(mat.color.r * (colors?.getX(i) ?? 1), mat.color.g * (colors?.getY(i) ?? 1),
        mat.color.b * (colors?.getZ(i) ?? 1));
      teams.push(!mat.map && /^team[_ -]?colou?r/i.test(mat.name) ? 1 : 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) indices.push(start + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) indices.push(start + i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(paint, 3));
  geo.setAttribute("teamMask", new THREE.Float32BufferAttribute(teams, 1));
  geo.setAttribute("vertexIndex", new THREE.Float32BufferAttribute(ids, 1));
  return { geo, samples };
}

const half = THREE.DataUtils.toHalfFloat;
const byte = (n: number) => Math.round(127.5 * (1 + THREE.MathUtils.clamp(n, -1, 1)));
function dataTexture(data: Uint16Array | Uint8Array, width: number, height: number, type: THREE.TextureDataType) {
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, type);
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

/**
 * A palette maps bind-space points directly to world space. Compute each
 * joint matrix once per frame, then use its linear part for the normal too.
 * The Hearth assets have fixed bind vertices and no morph targets.
 */
function poseSampler(samples: Sample[]) {
  const rigs = new Map<THREE.SkinnedMesh, THREE.Matrix4[]>();
  const entries = samples.map(({ part, index }) => {
    const g = part.geometry;
    const position = new THREE.Vector3().fromBufferAttribute(g.getAttribute("position"), index);
    const normal = new THREE.Vector3(0, 1, 0);
    if (g.hasAttribute("normal")) normal.fromBufferAttribute(g.getAttribute("normal"), index);
    const links: { transform: THREE.Matrix4; weight: number }[] = [];
    if (part instanceof THREE.SkinnedMesh) {
      let rig = rigs.get(part);
      if (!rig) {
        rig = part.skeleton.bones.map(() => new THREE.Matrix4());
        rigs.set(part, rig);
      }
      const weights = g.getAttribute("skinWeight"), joints = g.getAttribute("skinIndex");
      for (let k = 0; k < weights.itemSize; k++) {
        const weight = weights.getComponent(index, k);
        if (weight) links.push({ transform: rig[joints.getComponent(index, k)]!, weight });
      }
    }
    return { position, normal, links, world: part.matrixWorld };
  });
  const matrix = new THREE.Matrix4(), p = new THREE.Vector3(), n = new THREE.Vector3();
  const linear = new THREE.Matrix3();
  return {
    update() {
      for (const [part, rig] of rigs) {
        matrix.multiplyMatrices(part.matrixWorld, part.bindMatrixInverse);
        const { bones, boneInverses } = part.skeleton;
        for (let i = 0; i < rig.length; i++) {
          rig[i]!.multiplyMatrices(matrix, bones[i]!.matrixWorld).multiply(boneInverses[i]!).multiply(part.bindMatrix);
        }
      }
    },
    read(v: number, position: THREE.Vector3, normal: THREE.Vector3) {
      const entry = entries[v]!;
      if (!entry.links.length) {
        position.copy(entry.position).applyMatrix4(entry.world);
        normal.copy(entry.normal).transformDirection(entry.world);
        return false;
      }
      position.set(0, 0, 0);
      normal.set(0, 0, 0);
      for (const { transform, weight } of entry.links) {
        position.addScaledVector(p.copy(entry.position).applyMatrix4(transform), weight);
        normal.addScaledVector(n.copy(entry.normal).applyMatrix3(linear.setFromMatrix4(transform)), weight);
      }
      normal.normalize();
      return true;
    },
  };
}

export function compileHearth(root: THREE.Object3D, animations: THREE.AnimationClip[], targetHeight: number) {
  const parts: Surface[] = [];
  root.traverse(obj => { if (obj instanceof THREE.Mesh && obj.visible) parts.push(obj as Surface); });
  if (!parts.length) throw new Error("Empty Hearth character");
  const { unique, clips, rows } = motionRows(animations);
  const { atlas, maps, white } = makeAtlas(parts);
  const { geo, samples } = assemble(parts, maps, white);
  const layers = Math.ceil(samples.length / 4096);
  const width = Math.ceil(samples.length / layers), height = rows * layers;
  const pos = new Uint16Array(width * height * 4);
  const normals = new Uint8Array(pos.length);
  const point = new THREE.Vector3(), normal = new THREE.Vector3();
  const sampler = poseSampler(samples);
  const bounds = new THREE.Box3();
  root.updateMatrixWorld(true);
  for (const part of parts) if (part instanceof THREE.SkinnedMesh) bounds.expandByObject(part, true);
  if (bounds.isEmpty()) bounds.setFromObject(root, true);
  const scale = targetHeight / Math.max(0.01, bounds.max.y - bounds.min.y);
  const mixer = new THREE.AnimationMixer(root);
  for (const [source, range] of unique) {
    mixer.stopAllAction();
    const action = mixer.clipAction(source);
    action.clampWhenFinished = true;
    action.reset().setLoop(THREE.LoopOnce, 1).play();
    const first = Math.max(0, Math.min(...source.tracks.map(track => track.times[0] ?? 0)));
    for (let frame = 0; frame < range.frames; frame++) {
      mixer.setTime(first + (source.duration - first) * frame / (range.frames - 1));
      root.updateMatrixWorld(true);
      const base = (range.start + frame) * width * layers * 4;
      sampler.update();
      let minY = Infinity;
      for (let v = 0; v < samples.length; v++) {
        const onRig = sampler.read(v, point, normal);
        point.multiplyScalar(scale);
        if (onRig) minY = Math.min(minY, point.y);
        const k = base + v * 4;
        pos[k] = half(point.x); pos[k + 1] = half(point.y); pos[k + 2] = half(point.z); pos[k + 3] = 0x3c00;
        normals[k] = byte(normal.x); normals[k + 1] = byte(normal.y); normals[k + 2] = byte(normal.z); normals[k + 3] = 255;
      }
      // Plant the lower foot throughout the stride. Rigid tool tips must not
      // raise the actor during a strike. The grounded death clip is authored.
      if (Number.isFinite(minY) && !/death/i.test(source.name)) {
        for (let v = 0; v < samples.length; v++) {
          const k = base + v * 4 + 1;
          pos[k] = half(THREE.DataUtils.fromHalfFloat(pos[k]!) - minY);
        }
      }
    }
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(root);
  const vat: BakedVat = {
    texture: dataTexture(pos, width, height, THREE.HalfFloatType),
    normalTexture: dataTexture(normals, width, height, THREE.UnsignedByteType),
    width, height, vertexCount: samples.length, hearth: { atlas, clips },
  };
  return { geo, vat };
}

/**
 * A small animated mesh replaces the old solid-colored strategic rectangle.
 * Preserve the vertex lookup so transitions require no second animation bake.
 * Sample the atlas before collapse so merged UV islands cannot stretch across
 * a torso. Only the small triangle index list is different between poses.
 */
export async function makeDistanceMeshes(geo: THREE.BufferGeometry, vat: BakedVat) {
  const { MeshoptSimplifier } = await import("meshoptimizer/simplifier");
  await MeshoptSimplifier.ready;
  const atlas = vat.hearth!.atlas.image as HTMLCanvasElement;
  const pixels = atlas.getContext("2d")!.getImageData(0, 0, SIZE, SIZE).data;
  const result = geo.clone();
  const color = result.getAttribute("color"), uv = result.getAttribute("uv");
  const point = result.getAttribute("position"), mask = result.getAttribute("teamMask");
  const shade = new THREE.Color();
  for (let i = 0; i < color.count; i++) {
    const x = Math.floor(uv.getX(i) * SIZE), y = Math.floor(uv.getY(i) * SIZE);
    const offset = 4 * (y * SIZE + x);
    shade.setRGB(pixels[offset]! / 255, pixels[offset + 1]! / 255, pixels[offset + 2]! / 255, THREE.SRGBColorSpace);
    color.setXYZ(i, shade.r * color.getX(i), shade.g * color.getY(i), shade.b * color.getZ(i));
    if (shade.b > Math.max(shade.r, shade.g) + .065) mask.setX(i, 1);
    uv.setXY(i, 1005 / SIZE, 1018 / SIZE);
  }
  const [reduced] = MeshoptSimplifier.simplify(
    new Uint32Array(geo.index!.array), new Float32Array(point.array), 3,
    420 * 3, 0.12, ["Permissive", "RegularizeLight"],
  );
  if (reduced.length < 60) throw new Error("Empty strategic geometry");
  result.setIndex(new THREE.BufferAttribute(new Uint16Array(reduced), 1));
  // Preserve the silhouette and team/skin boundaries when a larger formation
  // is in view. This intermediate mesh shares every vertex and animation
  // lookup with the far mesh. Only one extra index buffer is needed.
  const [mid] = MeshoptSimplifier.simplifyWithAttributes(
    new Uint32Array(geo.index!.array),new Float32Array(point.array),3,
    new Float32Array(color.array),3,[.052,.065,.082],null,
    820*3,.115,["Permissive","RegularizeLight"],
  );
  const combat=new THREE.BufferGeometry();
  for(const name of Object.keys(result.attributes)) combat.setAttribute(name,result.getAttribute(name));
  combat.setIndex(new THREE.BufferAttribute(new Uint16Array(mid.length>reduced.length ? mid : reduced),1));
  return {strategic:result,combat};
}
