/**
 * Bake the seven Hearth outfits in bind pose. Run after hearth-actions.mjs
 * with "node tools/hearth-surfaces.mjs [source_dir] [output_dir]".
 * A custom normalized byte vector keeps the original albedos untouched:
 * ambient visibility, complexion, hair and cloth. No runtime ray casting.
 */
import { NodeIO } from "@gltf-transform/core";
import { Matrix4, Ray, Triangle, Vector3 } from "three";
import { Octree } from "three/addons/math/Octree.js";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { mkdir, writeFile } from "node:fs/promises";

const source = process.argv[2] ?? "tools/hearth-masters";
const output = process.argv[3] ?? source;
const io = new NodeIO();
const v = () => new Vector3();
const point = (a, i) => v().fromArray(a.getElement(i, []));
const nRays = 40;
const samples = Array.from({length: nRays}, (_, i) => {
  const phi = i * Math.PI * (3 - Math.sqrt(5));
  const r = Math.sqrt((i + .5) / nRays);
  return new Vector3(r * Math.cos(phi), r * Math.sin(phi), Math.sqrt(1 - r*r));
});

// Cosine-weighted hemisphere, restricted to short-range contact shadows.
// Only the first ~20 cm matter: silhouettes can move freely under the sun.
function visibility(tree, p, n) {
  const t = v().set(Math.abs(n.y) > .9 ? 1 : 0, Math.abs(n.y) > .9 ? 0 : 1, 0).cross(n).normalize();
  const b = v().crossVectors(n, t);
  const ray = new Ray(p.clone().addScaledVector(n, .0045));
  let blocked = 0;
  for (const dir of samples) {
    ray.direction.copy(n).multiplyScalar(dir.z).addScaledVector(t, dir.x).addScaledVector(b, dir.y);
    const hit = tree.rayIntersect(ray);
    if (hit && hit.distance < .205) blocked += 1 - hit.distance / .205;
  }
  return 1 - Math.min(1, blocked / nRays);
}

// The two sculpt families use different UV layouts. Keep eyes, flint,
// gold trim, bone, leather and the team insignia outside these dye masks.
function masks(role, name, p, [r,g,b], [u,v]) {
  const x = Math.abs(p.x), y = p.y;
  if (name === "Buckskin") return [0,0,1];
  if (name === "HideMantle") {
    const limb = (x > .236 && y > .84 && y < 1.37) || (y > .47 && y < .78);
    return limb ? [.95,0,0] : [0,0,y > 1 ? .75 : .38];
  }
  if (name === "FursAndHead" && y > 1.48) {
    // The eyes and their catchlights are separate faces baked into the
    // head. Preserve these even on the white-haired worker's darkest dye.
    if (p.z > .19 && x < .09 && y > 1.647 && y < 1.69) return [0,0,0];
    if (role === "slinger" && g >= r) return [0,0,1];
    if (role === "civilian" && g > r*.44 && b > r*.23) return [0,1,0];
    if (r > .51 && g < r*.53 && b > g*.28) return [1,0,0];
    if (r < .21 && g < .1) return [0,.5,0];
  }
  if (name === "Cast") {
    const face = u > .5 && u < .75 && v > .25 && v < .5;
    const skin = r > .23 && g > r*.205 && g < r*.48 && b > g*.24 && b < g*.63;
    if (face || skin) return [1,0,0];
    if (y > 1.5 && r < .17 && g < .09) return [0,.5,0];
    if (g > r || (role !== "scorpion" && y < 1.41 && r < .42)) return [0,0,1];
  }
  return [0,0,0];
}

/** Shade the assembled bind pose, preserving hand-painted material masks. */
export function shade(doc, role) {
  const tree = new Octree(), surfaces = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const transform = new Matrix4().fromArray(node.getWorldMatrix());
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute("POSITION"), normals = prim.getAttribute("NORMAL");
      const points = Array.from({length:pos.getCount()}, (_, i) => point(pos,i).applyMatrix4(transform));
      const ids = prim.getIndices()?.getArray() ?? points.map((_, i) => i);
      for (let i = 0; i < ids.length; i += 3) {
        tree.addTriangle(new Triangle(points[ids[i]], points[ids[i+1]], points[ids[i+2]]));
      }
      surfaces.push({name:mesh.getName(), prim, points, normals, transform});
    }
  }
  tree.build();
  const cache = new Map();
  for (const {name, prim, points, normals, transform} of surfaces) {
    const fitted = prim.getAttribute("_DYE") && prim.getAttribute("_SURFACE");
    if (!fitted && !role) continue;
    const values = new Uint8Array(points.length * 4);
    for (let i=0; i<points.length; i++) {
      const p = points[i], n = point(normals,i).transformDirection(transform);
      const key = [...p, ...n].map(f=>Math.round(f*1e4)).join(",");
      if (!cache.has(key)) cache.set(key, visibility(tree,p,n));
      if (fitted) {
        const [ambient,skin,hair,cloth] = fitted.getElement(i, []);
        values.set([ambient*cache.get(key),skin,hair,cloth].map(n=>Math.round(n*255)), i*4);
        continue;
      }
      const rgb = prim.getAttribute("COLOR_0").getElement(i, []);
      const uv = prim.getAttribute("TEXCOORD_0")?.getElement(i, []) ?? [0,0];
      const data = [cache.get(key), ...masks(role,name,p,rgb,uv)];
      values.set(data.map(component=>Math.round(component*255)), i*4);
    }
    const attr = prim.getAttribute("_SURFACE") ?? doc.createAccessor().setBuffer(doc.getRoot().listBuffers()[0]);
    prim.setAttribute("_SURFACE", attr.setType("VEC4").setArray(values).setNormalized(true));
  }
  return cache.size;
}

async function bake(role) {
  const file = 'hearth_' + role + '.glb';
  const doc = await io.read(join(source,file));
  const count = shade(doc,role);
  const bytes = await io.writeBinary(doc);
  await writeFile(join(output,file),bytes);
  console.log(file,count,"surface points,",bytes.byteLength,"bytes");
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await mkdir(output,{recursive:true});
  for (const role of ["civilian","civilian_f","clubman","slinger","scout","shaman","scorpion"]) await bake(role);
}
