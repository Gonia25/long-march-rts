/** Species-specific fur, facial markings and distant silhouettes for the
 * existing skinned wildlife. All edits happen on the private kit clone. */
import * as THREE from "three";
import { MeshoptSimplifier } from "meshoptimizer/simplifier";

const smooth = THREE.MathUtils.smoothstep;

function dye(hex: number): THREE.Color {
  return new THREE.Color(hex);
}

function coat(species: string, part: string, x: number, y: number, z: number) {
  const side = Math.abs(x);
  const salt = Math.sin(764 * side + 214 * y + 1083 * z) * 5413.72;
  const variation = salt - Math.floor(salt);
  const hair = .77 + .46 * variation;
  if (part.includes("white")) return dye(0xfff8d3);
  if (part.includes("black")) return dye(0x171311);
  if (species === "deer") {
    if (part === "hooves") return dye(0x33231e);
    if (part === "eye_lighter") return dye(0x673d1e);
    if (part === "main_dark") return dye(0x77482a);
    if (part === "main_light") return dye(0xe4c898).multiplyScalar(hair);
    const c = dye(0x845126);
    // Fawn flanks, a darker back and a buff rump. The markings follow
    // bind-pose vertices and move with their original skin weights.
    const back = (1 - smooth(side, .05, .57)) * smooth(y, .57, .72);
    c.lerp(dye(0x432d20), back * .91);
    c.lerp(dye(0xedd7b1), (1 - smooth(z, .05, .159)) * smooth(y, .36, .57));
    c.lerp(dye(0xd7b685), (1 - smooth(y, .41, .47)) * smooth(y, .3, .39) * smooth(z, .2, .37));
    c.lerp(dye(0x39211a), 1 - smooth(y, .18, .39));
    const flank = smooth(side, .42, .84) * smooth(y, .43, .6) * (1 - smooth(z, .57, .72));
    c.lerp(dye(0xf6d29a), flank * smooth(variation, .79, .98) * .79);
    return c.multiplyScalar(hair);
  }
  if (species === "wolf") {
    if (part === "nose") return dye(0x201e1c);
    if (part === "main_light") return dye(0xd0c2a9).multiplyScalar(hair);
    const c = dye(0x877b69);
    const saddle = smooth(y, .48, .81) * (1 - smooth(side, .24, .93));
    c.lerp(dye(0x494848), saddle * .94);
    c.lerp(dye(0xd9cfaf), .70 * (1 - smooth(y, .14, .29)));
    if (z < .091) c.lerp(dye(0x413b32), 1 - smooth(z, .03, .091));
    return c.multiplyScalar(.81 + .35 * variation);
  }
  if (part === "material") return dye(0x34281c);
  const c = dye(0x6a4328);
  c.lerp(dye(0x432d24), (1 - smooth(side, .32, .94)) * smooth(y, .64, .93));
  c.lerp(dye(0xb89367), .47 * smooth(y, .52, .97) * smooth(side, .26, .72));
  c.lerp(dye(0x362c26), 1 - smooth(y, .12, .33));
  c.lerp(dye(0x4a2d21), smooth(z, .927, .97));
  return c.multiplyScalar(.79 + .42 * variation);
}

/** Features are placed in the source model's bind coordinates and attached
 * to the animated skull before baking the same instanced texture. */
function headFeatures(root: THREE.Object3D, species: "deer" | "boar") {
  const head = root.getObjectByName("Head");
  if (!head) return;
  const add = (g: THREE.BufferGeometry, tint: number) => {
    const color = dye(tint);
    const count = g.getAttribute("position").count;
    const c = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    for (let i = 0; i < count; i++) c.setXYZ(i, color.r, color.g, color.b);
    g.setAttribute("color", c);
    g.setAttribute("teamMask", new THREE.BufferAttribute(new Float32Array(count), 1));
    head.attach(new THREE.Mesh(g));
  };
  if (species === "deer") {
    const up = new THREE.Vector3(0, 1, 0);
    for (const sign of [-1, 1]) {
      const beam = (x: number, y: number, z: number) => new THREE.Vector3(-.06 + sign * x, y, z);
      const twig = (a: THREE.Vector3, b: THREE.Vector3, r: number, tip: number, tint: number) => {
        const axis = b.clone().sub(a);
        const length = axis.length();
        const piece = new THREE.CylinderGeometry(tip, r, length + .014, 5, 1, true);
        piece.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, axis.normalize()));
        piece.translate((a.x + b.x) * .5, (a.y + b.y) * .5, (a.z + b.z) * .5);
        add(piece, tint);
      };
      // Short paired beams taper to two lighter tines. Both silhouette
      // and the glint on the tips remain legible at normal match scale.
      const base = beam(.138, 4.015, 1.92);
      const fork = beam(.253, 4.424, 1.877);
      const bend = beam(.47, 4.636, 1.674);
      const crown = beam(.575, 4.846, 1.585);
      twig(base, fork, .076, .067, 0x624125);
      twig(fork, bend, .07, .054, 0x986941);
      twig(bend, crown, .055, .043, 0x9d764d);
      twig(crown, beam(.57, 5.185, 1.56), .046, .004, 0xe4c89d);
      twig(fork, beam(.22, 4.71, 2.04), .041, .004, 0xc49961);
      twig(bend, beam(.455, 5.018, 1.86), .042, .004, 0xcda873);
    }
    return;
  }
  for (const sign of [-1, 1]) {
    const eye = new THREE.IcosahedronGeometry(.15, 0);
    eye.scale(.75, .83, 1.15).translate(.739 * sign, 2.98, 3.64);
    add(eye, 0x170e08);
    add(new THREE.OctahedronGeometry(.054).translate(.829 * sign, 3.02, 3.69), 0xf6c482);
    const fang = new THREE.ConeGeometry(.163,.714,6);
    fang.rotateZ(-.58 * sign).translate(sign * .713, 2.34, 4.46);
    add(fang, 0xf7deab);
    add(new THREE.IcosahedronGeometry(.081, 0).translate(.19 * sign, 2.42, 5.12), 0x211c18);
  }
}

export async function dressFauna(root: THREE.Object3D, meshes: THREE.Mesh[], species: string) {
  await MeshoptSimplifier.ready;
  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3();
  const point = new THREE.Vector3();
  const shared = new Map<string, THREE.Mesh | null>();
  const key = (v: THREE.Vector3) => [v.x,v.y,v.z].map(n => Math.round(n * 1e5)).join("/");
  for (const mesh of meshes) {
    const pos = mesh.geometry.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
      bounds.expandByPoint(point);
      const k = key(point);
      if (!shared.has(k)) shared.set(k, mesh);
      else if (shared.get(k) !== mesh) shared.set(k, null);
    }
  }
  const span = bounds.getSize(new THREE.Vector3());
  for (const mesh of meshes) {
    const g = mesh.geometry = mesh.geometry.clone();
    const part = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material)?.name.toLowerCase() ?? "";
    const pos = g.getAttribute("position");
    const color = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
    const packed = new Float32Array(pos.count * 3);
    const pinned = new Uint8Array(pos.count);
    const detail = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
      if (shared.get(key(point)) === null) pinned[i] = 1;
      point.toArray(packed, i * 3);
      point.sub(bounds.min).divide(span);
      const c = coat(species, part, point.x * 2 - 1, point.y, point.z);
      color.setXYZ(i,c.r,c.g,c.b);
      detail[i] = c.r;
    }
    g.setAttribute("color", color);
    g.setAttribute("teamMask", new THREE.BufferAttribute(new Float32Array(pos.count),1));
    if (!g.index) continue;
    // Weld the duplicated facets before smoothing. Shared material edges
    // stay pinned when reducing the large coats to prevent splits.
    const remap = MeshoptSimplifier.generatePositionRemap(packed, 3);
    const indices = Uint32Array.from(g.index.array, i => remap[i]!);
    let result: Uint32Array = indices;
    if (part === "main" || part === "main_light") {
      const target = Math.floor(indices.length * .67 / 3) * 3;
      [result] = MeshoptSimplifier.simplifyWithAttributes(
        indices, packed, 3, detail, 1, [.025], pinned, target, .03, ["Permissive","RegularizeLight"],
      );
    }
    g.setIndex(new THREE.BufferAttribute(result,1));
    g.deleteAttribute("normal");
    g.computeVertexNormals();
    if (mesh instanceof THREE.SkinnedMesh && (part === "main" || part === "material.003")) {
      furTips(mesh,species,bounds);
    }
  }
  if (species === "boar" || species === "deer") headFeatures(root, species);
  root.updateMatrixWorld(true);
}

/** The reduced outline samples the same animated skin as the near mesh. */
export function faunaSilhouette(close: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = close.getAttribute("position");
  const points = new Float32Array(p.array);
  const weld = MeshoptSimplifier.generatePositionRemap(points, 3);
  const ids = close.index ? Uint32Array.from(close.index.array, i => weld[i]!) : weld;
  const [compact] = MeshoptSimplifier.simplify(ids, points, 3, 210 * 3, .13, ["Permissive","RegularizeLight"]);
  const geometry = close.clone();
  geometry.setIndex(new THREE.BufferAttribute(compact, 1));
  return geometry;
}

/** One tapered paint stroke per selected skin anchor. Reuse its exact
 * four bone weights, so highlights stay in place during a gallop. */
function furTips(mesh: THREE.SkinnedMesh, species: string, bounds: THREE.Box3) {
  const g = mesh.geometry;
  if (!g.index) return;
  const pos = g.getAttribute("position"), normals = g.getAttribute("normal");
  const coatColor = g.getAttribute("color");
  const joints = g.getAttribute("skinIndex"), weights = g.getAttribute("skinWeight");
  const vertices: number[] = [], colors: number[] = [], dirs: number[] = [], bones: number[] = [], influence: number[] = [];
  const inv = mesh.matrixWorld.clone().invert();
  const span = bounds.getSize(new THREE.Vector3());
  const deer = species === "deer";
  const boar = species === "boar";
  const dyeLight = dye(deer ? 0xf6d8a6 : boar ? 0xad8964 : 0xe7dcbf);
  const dyeShadow = dye(deer ? 0x673318 : boar ? 0x352419 : 0x39362f);
  const outline = new THREE.Vector3();
  for (const i of new Set(g.index.array)) {
    const p = new THREE.Vector3().fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
    const local = p.clone().sub(bounds.min).divide(span);
    if (local.y < .38 || local.z < .06 || local.z > .83) continue;
    const n = new THREE.Vector3().fromBufferAttribute(normals,i).normalize();
    const out = n.clone().transformDirection(mesh.matrixWorld);
    if (out.y < -.34) continue;
    const v = Math.sin(i * 42.762) * 3771.2;
    const roll = v - Math.floor(v);
    if (deer && (roll < .43 || local.z > .66 || local.y > .78)) continue;
    const length = span.y * (deer ? .023 : boar ? .074 : .054) * (.78 + .48 * roll);
    const tangent = new THREE.Vector3(0, -.54 + roll * .36, -1).projectOnPlane(out).normalize();
    const width = outline.crossVectors(tangent, out).normalize().multiplyScalar(length * (deer ? .32 : .15));
    p.addScaledVector(out, span.y * .004);
    const end = p.clone().addScaledVector(tangent,length).addScaledVector(out, length * (deer ? .16 : .35));
    const accent = roll > (deer ? .6 : .53) ? dyeLight : dyeShadow;
    const c = new THREE.Color(coatColor.getX(i), coatColor.getY(i), coatColor.getZ(i));
    const shade = c.clone().lerp(accent, deer ? .53 : boar ? .29 : .23);
    const positions = [p.clone().sub(width), p.clone().add(width), end];
    for (const tip of positions) {
      tip.applyMatrix4(inv);
      vertices.push(tip.x, tip.y, tip.z);
      dirs.push(n.x,n.y,n.z);
      const pigment = tip === end ? c : shade;
      colors.push(pigment.r,pigment.g,pigment.b);
      bones.push(joints.getX(i), joints.getY(i), joints.getZ(i), joints.getW(i));
      influence.push(weights.getX(i), weights.getY(i), weights.getZ(i), weights.getW(i));
    }
    if (vertices.length >= 9 * 188) break;
  }
  if (!vertices.length) return;
  const fur = new THREE.BufferGeometry();
  fur.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  fur.setAttribute("normal",new THREE.Float32BufferAttribute(dirs,3));
  fur.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  fur.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(bones,4));
  fur.setAttribute("skinWeight",new THREE.Float32BufferAttribute(influence,4));
  const child = new THREE.SkinnedMesh(fur,mesh.material);
  child.bind(mesh.skeleton,mesh.bindMatrix);
  mesh.add(child);
}

/** The wild boar does not have an authored forage take. Layer rooting onto
 * a copy of the idle rig, leaving the feet planted and other takes intact.
 * The rig's local X points across the snout toward the animal's right. */
export function boarClips(animations: THREE.AnimationClip[]): THREE.AnimationClip[] {
  const idle = animations.find(a => a.name === "Idle");
  if (!idle) return animations;
  const rooting = idle.clone();
  rooting.name = "Eating";
  const q = new THREE.Quaternion(), pitch = new THREE.Quaternion();
  const axis = new THREE.Vector3(1,0,0);
  for (const track of rooting.tracks) {
    if (track.name !== "Neck.quaternion" && track.name !== "Head.quaternion") continue;
    const neck = track.name === "Neck.quaternion";
    for (let i=0; i<track.times.length; i++) {
      const t = track.times[i]! / idle.duration;
      const dip = smooth(t,0,.24) - smooth(t,.84,1);
      const nudge = Math.sin(6*Math.PI*t);
      const angle = neck ? -.46 : -.136 + .119*nudge;
      q.fromArray(track.values,i*4).premultiply(pitch.setFromAxisAngle(axis, dip * angle));
      q.toArray(track.values,i*4);
    }
  }
  // The supplied Walk holds its final pose for half its duration. WalkSlow
  // has a complete, continuous four-beat gait, appropriate for foraging.
  const pace = animations.find(a=>a.name === "WalkSlow")?.clone();
  if (pace) pace.name = "Walk";
  // The GLB lists a death clip first. Keep unmatched poses on idle.
  return [idle, rooting, ...(pace ? [pace] : []),
    ...animations.filter(a=>a !== idle && (!pace || a.name !== "Walk"))];
}
