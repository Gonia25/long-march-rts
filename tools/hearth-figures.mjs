/**
 * Package the game-ready figures. Keep the masters intact, including
 * their original skins. Bake contact shade against the fitted garments
 * and retain the animated grips, tools, baskets, bones and motion takes.
 * Node 22.18+ can run these TypeScript geometry recipes directly.
 */
import { NodeIO, Logger } from "@gltf-transform/core";
import sharp from "sharp";
import { prune, weldPrimitive } from "@gltf-transform/functions";
import { join } from "node:path";
import { mkdir } from "node:fs/promises";
import { figure } from "../src/render/age1/units/figure.ts";
import { portrait } from "../src/render/age1/units/portrait.ts";
import { staffOfDawn, clubWrap, creelContents, inlay } from "./hearth-insignia.mjs";
import { bakeCuts } from "./hearth-cuts.mjs";
import { shade } from "./hearth-surfaces.mjs";

const source = process.argv[2] ?? "tools/hearth-masters";
const output = process.argv[3] ?? "public/assets/age1/units";
const roles = {
  civilian: "civilian", civilian_f: "civilian_f", clubman: "clubman", slinger: "rock_slinger",
  scout: "trail_scout", shaman: "hearth_shaman", scorpion: "hero_a1",
};

function addMesh(doc, name, geometry) {
  const buffer = doc.getRoot().listBuffers()[0];
  const attribute = (type, data, normalized = false) => doc.createAccessor().setType(type)
    .setArray(data).setBuffer(buffer).setNormalized(normalized);
  const prim = doc.createPrimitive().setIndices(attribute("SCALAR",geometry.index.array));
  const semantics = {
    color:"COLOR_0", skinWeight:"WEIGHTS_0", skinIndex:"JOINTS_0", uv:"TEXCOORD_0",
    position:"POSITION", normal:"NORMAL", _profile:"_PROFILE", _surface:"_SURFACE", _dye:"_DYE",
  };
  for(const [key, {array,itemSize}] of Object.entries(geometry.attributes)) {
    const color = key === "color", surface = key === "_surface";
    const values = surface || color ? Uint8Array.from(array, v=>Math.round(255*Math.max(0,Math.min(v,1)))) : array;
    prim.setAttribute(semantics[key], attribute(itemSize===1?"SCALAR":"VEC"+itemSize,values,surface||color));
  }
  prim.setMaterial(doc.createMaterial(name).setMetallicFactor(0));
  return doc.createMesh(name).addPrimitive(prim);
}

const io = new NodeIO();
await mkdir(output,{recursive:true});
for (const [asset,role] of Object.entries(roles)) {
  const file = "hearth_"+asset+".glb";
  const doc = await io.read(join(source,file));
  doc.setLogger(new Logger(Logger.Verbosity.WARN));
  const root = doc.getRoot();
  const [body,...other] = root.listNodes().filter(n=>n.getSkin());
  const head = root.listNodes().find(n=>n.getName()==="Head");
  const bones = body.getSkin().listJoints().map(j=>({name:j.getName()}));
  if(role.startsWith("civilian")){
    const basket=root.listNodes().find(n=>n.getName()==="Creel");
    basket.addChild(doc.createNode("CreelContents").setMesh(addMesh(doc,"CreelContents",creelContents(role==="civilian_f"))));
  } else if(role==="hearth_shaman") {
    root.listNodes().find(n=>n.getName()==="Weapon").setMesh(addMesh(doc,"Weapon",staffOfDawn()));
  } else if(role==="clubman") {
    const club=root.listNodes().find(n=>n.getName()==="WarClub");
    club.addChild(doc.createNode("ClubMark").setMesh(addMesh(doc,"ClubMark",clubWrap())));
    inlay(root.listMeshes().find(m=>m.getName()==="WarClub_Flint").listPrimitives()[0],false);
  } else if(role==="hero_a1") {
    inlay(root.listNodes().find(n=>n.getName()==="Weapon").getMesh().listPrimitives()[0],true);
  }
  const form = figure({bones},role);
  body.setName("Fitted").setMesh(addMesh(doc,"Fitted",form));
  for(const n of other) n.dispose();
  const face = portrait(role);
  if (role!=="hero_a1") {
    const second = portrait(role,true);
    if (face.attributes.position.count!==second.attributes.position.count ||
        !face.index.array.every((id,i)=>id===second.index.array[i])) throw Error("Mismatched portrait topology");
    face.setAttribute("_profile",second.attributes.position);
  }
  head.addChild(doc.createNode("Portrait").setMesh(addMesh(doc,"Portrait",face)));
  await doc.transform(prune({keepAttributes:true, keepLeaves:true}));
  // The remaining scout, elder and hero map covers the weapon only.
  // Its old 824² sheet also contained their now unused coat and face.
  for (const texture of root.listTextures()) {
    if (texture.getSize()[0] > 384) {
      texture.setImage(await sharp(texture.getImage()).resize(384,384)
        .jpeg({ quality: 92, chromaSubsampling: "4:4:4" }).toBuffer());
    }
  }
  // Rigid props sometimes use a triangle soup. Exact welding preserves
  // hard corners, handed UVs and the source paint. The fitted garment
  // and portrait retain their semantic ring indices for the distance cuts.
  for(const mesh of root.listMeshes()) {
    if(mesh.getName()==="Fitted" || mesh.getName()==="Portrait")continue;
    for(const part of mesh.listPrimitives())weldPrimitive(part);
  }
  const count = shade(doc);
  const triangles=await bakeCuts(root,form.userData.sections);
  await io.write(join(output,file),doc);
  console.log(file,count,"surface points",triangles,"distance faces");
}
