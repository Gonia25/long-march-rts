/**
 * Build only the Scorpion II files. The tactical GLB contains the entire
 * production skeleton, action takes, texture, and three distance cuts.
 * A separate close sculpt uses those same joint and texture addresses.
 * No second skeleton, animation set, texture sheet or matching pass in game.
 */
import { Document, NodeIO, Logger } from "@gltf-transform/core";
import { prune } from "@gltf-transform/functions";
import { MeshoptSimplifier } from "meshoptimizer/simplifier";
import { join,resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mkdir } from "node:fs/promises";
import { garment, headdress, scepter } from "./scorpion-regalia.mjs";
import { limbs, grip } from "./scorpion-limbs.mjs";
import { face } from "./scorpion-face.mjs";
import { weaveSheet, uvFor } from "./scorpion-textiles.mjs";
import { courtBearing } from "./scorpion-bearing.mjs";
import { burnish } from "./scorpion-occlusion.mjs";
import { shade } from "./hearth-surfaces.mjs";

const byte=n=>Math.max(0,Math.min(255,Math.round(n*255)));
const ushort=n=>Math.max(0,Math.min(65535,Math.round(n*65535)));
const q=(n)=>Math.min(1,Math.max(0,n));
const io=new NodeIO();
const plain=uvFor("plain");
function packed() {
  return {p:[],n:[],color:[],uv:[],surface:[],dye:[],flex:[],index:[],weights:[],joints:[],rig:[]};
}
function append(out,geo,bone,detail) {
  const a=geo.attributes,offset=out.p.length/3;
  for(let i=0;i<a.position.count;i++) {
    const j=i*3;
    const v=a.position.array,normal=a.normal.array,colour=a.color.array;
    out.p.push(v[j],v[j+1],v[j+2]);
    out.n.push(normal[j],normal[j+1],normal[j+2]);
    out.color.push(byte(colour[j]),byte(colour[j+1]),byte(colour[j+2]));
    const uv=a.uv;
    out.uv.push(ushort(uv?.getX(i)??plain[0]),ushort(uv?.getY(i)??plain[1]));
    const s=a._surface;
    out.surface.push(byte(s.getX(i)),byte(s.getY(i)),byte(s.getZ(i)),byte(s.getW(i)));
    out.dye.push(a._dye?.getX(i)??0);
    const flex=a._flex?.getX(i)??0;
    out.flex.push(flex);
    if(detail) {
      // One-based palette addresses. Zero identifies a tactical vertex.
      const pair=a.skinIndex;
      out.rig.push(1+(pair?.getX(i)??bone),1+(pair?.getY(i)??bone),
        byte(a.skinWeight?.getY(i)??0),128+Math.round(Math.max(-1,Math.min(1,flex))*127));
    } else if(a.skinIndex) {
      const w=byte(q(a.skinWeight.getY(i)));
      out.weights.push(255-w,w,0,0);
      out.joints.push(w<255?a.skinIndex.getX(i):0,w>0?a.skinIndex.getY(i):0,0,0);
    }
  }
  return Array.from(geo.index.array,i=>i+offset);
}
function mesh(doc,name,data,material) {
  const buffer=doc.getRoot().listBuffers()[0];
  const attr=(n,vs,norm=false)=>doc.createAccessor().setBuffer(buffer)
    .setType(n===1?"SCALAR":"VEC"+n).setArray(vs).setNormalized(norm);
  if(data.p.length/3>=65535 || data.index.length%3 || !data.index.length)throw Error("Invalid index list "+name);
  for(const [key,values] of Object.entries(data))if(values.some(v=>!Number.isFinite(v)))throw Error(name+"."+key+" contains a nonfinite value");
  const prim=doc.createPrimitive().setMaterial(material)
    .setIndices(attr(1,new Uint16Array(data.index)))
    .setAttribute("POSITION",attr(3,new Float32Array(data.p)))
    .setAttribute("NORMAL",attr(3,new Float32Array(data.n)))
    .setAttribute("TEXCOORD_0",attr(2,new Uint16Array(data.uv),true))
    .setAttribute("COLOR_0",attr(3,new Uint8Array(data.color),true))
    .setAttribute("_SURFACE",attr(4,new Uint8Array(data.surface),true))
    .setAttribute("_DYE",attr(1,new Float32Array(data.dye)));
  if(data.rig.length)prim.setAttribute("_REGALIA",attr(4,new Uint8Array(data.rig)));
  else prim.setAttribute("_FLEX",attr(1,new Float32Array(data.flex)));
  if(data.weights.length) {
    prim.setAttribute("WEIGHTS_0",attr(4,new Uint8Array(data.weights),true));
    prim.setAttribute("JOINTS_0",attr(4,new Uint8Array(data.joints)));
  }
  return doc.createMesh(name).addPrimitive(prim);
}
// The player's usual close zoom needs the same profile and creases at a
// fraction of the portrait density. Keep material and binding seams intact.
// Separate rigid pieces in the simplifier's scratch space so the two local
// coordinate frames never meet. Only an index list ships with the sculpt.
function nearCut(d) {
  const p=Float32Array.from(d.p), attr=new Float32Array(p.length/3*10);
  for(let i=0;i<p.length/3;i++){
    const a=d.rig[i*4],b=d.rig[i*4+1],weight=d.rig[i*4+2]/255;
    if(a>=20)p[i*3]+=a===20?1.75:-1.75;
    attr.set([d.n[i*3],d.n[i*3+1],d.n[i*3+2],d.uv[i*2]/65535,d.uv[i*2+1]/65535,
      d.color[i*3]/255,d.color[i*3+1]/255,d.color[i*3+2]/255,
      a*(1-weight)+b*weight,d.rig[i*4+3]/255],10*i);
  }
  const [indices]=MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(d.index),p,3,
    attr,10,[.005,.005,.005,.19,.19,.017,.017,.017,.015,.09],null,7850*3,.03,
    ["Permissive","RegularizeLight","Prune"]);
  console.log("Scorpion II near cut",indices.length/3);
  return encode(indices);
}
function encode(list) {
  const buf=Buffer.alloc(list.length*2);
  list.forEach((id,i)=>buf.writeUInt16LE(id,2*i));
  return buf.toString("base64");
}

export async function dressKing(source="tools/hearth-masters",out="public/assets/age1/units") {
  await mkdir(out,{recursive:true});
  const doc=await io.read(join(source,"hearth_scorpion.glb"));
  doc.setLogger(new Logger(Logger.Verbosity.WARN));
  const root=doc.getRoot();
  courtBearing(root);
  const [body,...other]=root.listNodes().filter(n=>n.getSkin());
  const bones=body.getSkin().listJoints().map(j=>({name:j.getName()}));
  if(bones.length!==19)throw Error("Unexpected skeleton");
  const head=root.listNodes().find(n=>n.getName()==="Head");
  const portrait=doc.createNode("Portrait");
  head.addChild(portrait);
  const tool=root.listNodes().find(n=>n.getName()==="Weapon");
  for(const node of other)node.dispose();
  // Remove the empty identity wrapper around the skinned body only.
  root.listScenes()[0].addChild(body);
  body.setName("Fitted");
  const map=doc.createTexture("Woven river").setImage(await weaveSheet()).setMimeType("image/jpeg");
  const mat=doc.createMaterial("RoyalLoom").setBaseColorTexture(map).setMetallicFactor(0);
  const detail=packed(),totals=[0,0,0,0,0];
  await MeshoptSimplifier.ready;
  for(const [node,local,make] of [
    [body,0,i=>[garment(i,bones),limbs(i,bones)]],
    [portrait,19,i=>[face(i),headdress(i,bones)]],
    [tool,20,i=>[grip(i),scepter(i,bones)]],
  ]) {
    const data=packed(),lists=[];
    for(const level of [0,1,2,3]){
      const target=level===0?detail:data;
      const ids=make(level).flatMap(geo=>append(target,geo,local,level===0));
      if(level<=1)target.index.push(...ids);
      else lists.push(ids);
      totals[level]+=ids.length/3;
    }
    const [far]=MeshoptSimplifier.simplify(Uint32Array.from(lists[1]),Float32Array.from(data.p),3,
      Math.floor(lists[1].length*.80/3)*3,.17,["Permissive","RegularizeLight"]);
    lists.push(Array.from(far));
    totals[4]+=far.length/3;
    node.setMesh(mesh(doc,node.getName(),data,mat));
    node.setExtras({...node.getExtras(),distanceIndices:lists.map(encode)});
  }
  await doc.transform(prune({keepAttributes:true,keepLeaves:true}));
  // Contact shadow is baked in the bind pose, outside the game loop.
  shade(doc);
  if(totals[1]>2000)throw Error("Over tactical limit: "+totals);
  await io.write(join(out,"hearth_scorpion.glb"),doc);

  burnish(detail,head,tool);
  const close=new Document();
  close.createBuffer();
  const material=close.createMaterial("RoyalLoom").setMetallicFactor(0);
  const figure=close.createNode("Court").setMesh(mesh(close,"Court",detail,material));
  figure.setExtras({nearIndices:nearCut(detail)});
  close.createScene().addChild(figure);
  await io.write(join(out,"hearth_scorpion_court.glb"),close);
  console.log("Scorpion II faces (sculpt, tactical, field, combat, strategic)",totals,
    "sculpt vertices",detail.p.length/3);
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url)await dressKing(process.argv[2],process.argv[3]);
