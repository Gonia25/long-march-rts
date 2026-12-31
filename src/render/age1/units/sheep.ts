/** Original dark-faced sheep. The geometry is indexed to keep a single
 * animated vertex per smooth seam. Color and fleece are baked once, not
 * generated per animal or during a render frame. */
import * as THREE from "three";
import { Age1Bone as Bone } from "./rig";

export function sheepGeometry(distant = false): THREE.BufferGeometry {
  const pos: number[] = [], normals: number[] = [], colors: number[] = [];
  const bones: number[] = [], indices: number[] = [];

  function part(geometry: THREE.BufferGeometry, bone: Bone, hex: number, fleece = false): void {
    const color = new THREE.Color(hex);
    const p = geometry.getAttribute("position"), n = geometry.getAttribute("normal");
    const start = bones.length;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
      const curls = fleece ? Math.sin(43 * x + 17 * z) * Math.cos(53 * y - 11 * x) * Math.sin(27 * z + 10 * y) : 0;
      const raised = curls * .049;
      pos.push(x + nx * raised, y + ny * raised, z + nz * raised);
      normals.push(nx + .13 * curls, ny - .21 * curls, nz + .15 * curls);
      const depth = Math.max(0, .54 - y);
      const shade = fleece ? .91 + curls * .61 + ny * .16 - depth * 1.39 : .96 + ny * .07;
      colors.push(color.r * shade, color.g * shade, color.b * shade);
      bones.push(bone);
    }
    const ids = geometry.index;
    for (let i = 0; i < (ids?.count ?? p.count); i++) indices.push(start + (ids?.getX(i) ?? i));
    geometry.dispose();
  }

  function oval(bone: Bone, hex: number, x: number, y: number, z: number,
                rx: number, ry: number, rz: number, lean = 0, fleece = false, detail = 6): void {
    const cuts = distant ? Math.max(4, Math.floor(detail * .5)) : detail;
    const g = new THREE.SphereGeometry(1, cuts, Math.max(3, Math.round(cuts * .64)));
    g.scale(rx, ry, rz).rotateZ(lean).translate(x, y, z);
    part(g, bone, hex, fleece);
  }

  const cream = 0xcbb184, straw = 0xa68054, skin = 0x5d4031, hoof = 0x30231c;
  oval(Bone.Pelvis, cream, -.038, .507, 0, .446, .285, .261, .02, true, 16);
  oval(Bone.Spine, straw, .292, .546, 0, .227, .204, .201, .32, true, 9);
  oval(Bone.Carry, straw, -.469, .486, 0, .068, .132, .074, -.22, true);
  oval(Bone.Head, skin, .493, .61, 0, .178, .134, .128, -.25, false, 9);
  oval(Bone.Head, 0x44332f, .622, .543, 0, .124, .091, .091, -.47);
  oval(Bone.Head, cream, .375, .70, 0, .148, .091, .134, -.12, true, 7);
  if (!distant) oval(Bone.Head, hoof, .71, .511, 0, .049, .051, .071, -.55);
  for (const sign of [-1, 1]) {
    const front = sign > 0 ? Bone.ArmL : Bone.ArmR;
    const rear = sign > 0 ? Bone.LegL : Bone.LegR;
    const side = sign * .137;
    for (const [bone, x, tilt] of [[front, .215, -.06], [rear, -.26, .12]] as const) {
      // Wool breeches and slim black stockings keep the gait legible.
      if (!distant) oval(bone, straw, x, .344, side, .117, .144, .106, tilt, true);
      const leg = new THREE.CylinderGeometry(.062, .034, .337, distant ? 4 : 6, 1, true);
      part(leg.rotateZ(tilt).translate(x, .203, side), bone, skin);
      if (!distant) oval(bone, hoof, x + .012 + tilt * .16, .046, side, .06, .048, .042, 0, false, 5);
      else part(new THREE.OctahedronGeometry(.053).translate(x + .012 + tilt * .16, .046, side), bone, hoof);
    }
    const ear = new THREE.SphereGeometry(1, distant ? 4 : 6, 3).scale(.047, .041, .125);
    part(ear.rotateY(-.33 * sign).rotateX(.26 * sign).translate(.446, .632, .18 * sign), Bone.Weapon, skin);
    if (!distant) {
      oval(Bone.Head, 0x171210, .576, .631, .108 * sign, .034, .032, .019, 0, false, 5);
      oval(Bone.Head, 0xffedc1, .582, .639, .124 * sign, .011, .009, .007, 0, false, 4);
      // A warm, swept horn with a narrow turned-in tip.
      const arc = new THREE.CatmullRomCurve3([
        new THREE.Vector3(.482, .714, .066 * sign), new THREE.Vector3(.405, .783, .151 * sign),
        new THREE.Vector3(.336, .706, .187 * sign), new THREE.Vector3(.38, .624, .18 * sign),
        new THREE.Vector3(.435, .633, .169 * sign),
      ]);
      const horn = new THREE.TubeGeometry(arc, 8, .044, 5);
      const p = horn.getAttribute("position");
      const vertex = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        const t = Math.floor(i / 6) / 8;
        vertex.fromBufferAttribute(p, i).lerp(arc.getPointAt(t), t * t * .91);
        p.setXYZ(i, vertex.x, vertex.y, vertex.z);
      }
      part(horn, Bone.Head, 0xa27e55);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("boneIndex", new THREE.Float32BufferAttribute(bones, 1));
  geometry.setAttribute("teamMask", new THREE.BufferAttribute(new Float32Array(bones.length), 1));
  geometry.setAttribute("vertexIndex", new THREE.Float32BufferAttribute(bones.map((_, i) => i), 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Reuse the moving sheep's VAT at strategic zoom. A reduced sphere has
 * fewer meridians, so map only to a nearby point on the very same joint. */
export function sheepSilhouette(close: THREE.BufferGeometry) {
  const far = sheepGeometry(true);
  const a = close.getAttribute("position"), b = far.getAttribute("position");
  const source = close.getAttribute("boneIndex"), target = far.getAttribute("boneIndex");
  const lookup = far.getAttribute("vertexIndex");
  const p = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i=0; i<b.count; i++) {
    p.fromBufferAttribute(b, i);
    let distance = Infinity;
    for (let j=0; j<a.count; j++) {
      if (source.getX(j) !== target.getX(i)) continue;
      const d = p.distanceToSquared(q.fromBufferAttribute(a,j));
      if (d >= distance) continue;
      distance = d;
      lookup.setX(i,j);
    }
  }
  return far;
}
