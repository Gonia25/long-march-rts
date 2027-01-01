import * as THREE from "three";
import { merge, paint } from "../props/geom";
import { triangleIndices } from "../../modelBuffers";
import { INITIAL_INSTANCES } from "./instanceBuffers";

export const LOADS = ["food", "water", "log", "stone", "gold", "copper"] as const;
export type Load = typeof LOADS[number] | "emptyPail" | "meat";

type Point=[number,number,number];
type Course=[Point,number,number,number];

/** Indexed bundles share their rings. No UV stream or material slot is
 * needed for a stake, a mineral face or a fruit's change of colour. */
class Bundle {
  private xyz:number[]=[];
  private rgb:number[]=[];
  private indices:number[]=[];
  private colour=new THREE.Color();

  vertex(x:number,y:number,z:number,ink:number,light=1):number {
    const i=this.xyz.length/3, c=this.colour.setHex(ink);
    this.xyz.push(x,y,z);
    this.rgb.push(Math.min(255,Math.round(c.r*255*light)),Math.min(255,Math.round(c.g*255*light)),
      Math.min(255,Math.round(c.b*255*light)));
    return i;
  }

  strip(a:number,b:number,n:number,open=false):void {
    for(let i=0;i<n-(open?1:0);i++){
      const j=(i+1)%n;
      this.indices.push(a+i,a+j,b+i,b+i,a+j,b+j);
    }
  }

  // A zero-radius course closes to a single tip. For timber the rings
  // lie along X, with a separate flat normal on each fresh cut.
  form(rows:Course[],n:number,angle=0,timber=false):void {
    let last=-1, prevTip=false;
    for(const [[x,y,z],width,depth,ink] of rows){
      const start=this.xyz.length/3;
      const tip=width===0 && depth===0;
      if(tip)this.vertex(x,y,z,ink);
      else for(let i=0;i<n;i++) {
        const a=i*2*Math.PI/n+angle;
        const u=Math.sin(a)*width,v=Math.cos(a)*depth;
        const shade=[1.11,.66,.97,.85,1.08,.72,.92,.81][i]!;
        if(timber)this.vertex(x,y+v,z+u,ink,shade);
        else this.vertex(x+u,y,z+v,ink,shade);
      }
      if(last>=0) {
        if(!tip && !prevTip)this.strip(last,start,n);
        else for(let i=0;i<n;i++){
          const j=(i+1)%n;
          if(tip)this.indices.push(last+i,last+j,start);
          else this.indices.push(last,start+j,start+i);
        }
      }
      last=start;
      prevTip=tip;
    }
  }

  wood(x:number,y:number,z:number,r:number,side:number):void {
    const heart=this.vertex(x,y,z,0x985732);
    for(let i=0;i<6;i++) {
      const t=i*Math.PI/3;
      this.vertex(x,y+Math.cos(t)*r,z+Math.sin(t)*r,0xffcf88,i%2?.87:1);
    }
    for(let i=0;i<6;i++) {
      const a=heart+i+1,b=heart+(i+1)%6+1;
      this.indices.push(heart,side>0?a:b,side>0?b:a);
    }
  }

  finish():THREE.BufferGeometry {
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(this.xyz,3));
    g.setAttribute("color",new THREE.Uint8BufferAttribute(this.rgb,3,true));
    g.setIndex(triangleIndices(this.indices,this.xyz.length/3));
    g.computeVertexNormals();
    const normals=g.getAttribute("normal").array;
    g.setAttribute("normal",new THREE.Int8BufferAttribute(Int8Array.from(normals,x=>Math.round(x*127)),3,true));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

function boundTimber(b:Bundle):void {
  const sticks:Array<[number,number,number,number,number]>=[
    [.069,.83,-.026,-.048,0x825127],[.066,.72,-.026,.075,0x673b1a],[.063,.91,.073,.014,0x94613a],
  ];
  for(const [r,length,y,z,bark] of sticks) {
    b.form([[[-length/2,y,z],r,r,bark],[[length/2,y,z],r*.92,r*.92,bark]],6,0,true);
    b.wood(-length/2,y,z,r,-1);
    b.wood(length/2,y,z,r*.92,1);
  }
  for(const s of [-1,1]){
    const x=s*.175;
    b.form([[[x-.026,.011,.014],.14,.137,0x43241c],
      [[x,.011,.014],.142,.143,0xe3b970],[[x+.026,.011,.014],.14,.137,0x533223]],7,0,true);
    b.form([[[x,.126,.041],0,0,0x7d482c],[[x,.154,.041],.04,.036,0xe2be7e],
      [[x+s*.031,.186,.041],0,0,0xac7546]],3);
  }
}

function liquid(b:Bundle):void {
  // An upward-facing surface shaded from the centre to the stave edge.
  b.form([[[0,.068,0],.21,.21,0x2883a8],[[0,.071,0],0,0,0x6abbd3]],8);
  for(const s of [-1,1]){
    let start=0;
    for(let i=0;i<=4;i++) {
      const t=.24+i*.52;
      const r=.148+.016*s;
      const a=b.vertex(s*r*Math.sin(t),.075,s*r*Math.cos(t),0xbdecf7);
      b.vertex(s*(r-.031)*Math.sin(t),.075,s*(r-.031)*Math.cos(t),0x6bc3df);
      if(i)b.strip(a,start,2,true);
      start=a;
    }
  }
}

function bundleFood(b:Bundle):void {
  for(let i=0;i<4;i++) {
    const t=i*Math.PI/2, x=Math.cos(t)*.104,z=Math.sin(t)*.104,y=.102+(i%2)*.027;
    const red=i!==1 && i!==2;
    b.form([[[x,y-.087,z],0,0,0x773319],[[x,y-.027,z],.086,.092,red?0xb82d11:0xe79535],
      [[x+.012,y+.038,z],.069,.068,red?0xed5138:0xffc241],
      [[x+.022,y+.071,z],0,0,red?0xffbe41:0xffe094]],4,t+.71);
  }
  for(const s of [-1,1]) {
    b.form([[[0,.145,.041],0,0,0x28431b],[[s*.064,.187,.043],.077,.041,0x57861f],
      [[s*.163,.23,.015],0,0,0xa7cd54]],3);
  }
}

function ore(b:Bundle,kind:"stone"|"gold"|"copper"):void {
  const colours=kind==="gold"?[0x925720,0xe49322,0xffdf67,0xfff1b1]:
    kind==="copper"?[0x703119,0xd66a32,0xfb9751,0x52b796]:[0x585451,0x8a8180,0xb0aaa2,0xe2d6c6];
  for(let i=0;i<5;i++){
    const t=i*1.52;
    const x=i===4?0:.108*Math.cos(t), z=i===4?0:.108*Math.sin(t);
    const y=i===4?.138:.075+(i%2)*.025;
    const lift=kind==="gold"?.128:kind==="copper"?.112:.083;
    b.form([[[x,y-.065,z],0,0,colours[0]!],[[x,y,z],.113,.081,colours[i%2]!],
      [[x-.027,y+lift*.653,z+.008],.068,.064,colours[2]!],
      [[x+.019,y+lift,z-.009],0,0,colours[i===4||i===2?3:2]!]],i===4?4:3,t);
  }
}

// Keep the local origin midway between the palms of either worker.
function carryGeometry(kind: Load): THREE.BufferGeometry {
  const b=new Bundle();
  if(kind==="log"){
    boundTimber(b);
    return b.finish();
  }
  const empty=kind==="emptyPail", hoop=kind==="water" || empty ? 0x9dbaa7 :
    kind==="food"?0xd4a551:kind==="copper"?0x76ad97:0xe6bc68;
  b.form([[[0,-.116,0],0,0,0x5a321d],[[0,-.116,0],.158,.158,0x875328],
    [[0,-.053,0],.182,.182,0x56301c],[[0,.039,0],.219,.219,0xb87836],
    [[0,.068,0],.227,.227,hoop]],8);
  if(empty)return b.finish();
  if(kind==="water"){
    liquid(b);
    return b.finish();
  }
  b.form([[[0,.039,0],.213,.213,0x68401c],[[0,.048,0],0,0,0x462513]],8);
  if(kind==="food")bundleFood(b);
  else if(kind==="meat"){
    for(const s of [-1,1]){
      const z=s*.084;
      b.form([[[0,.006,z],0,0,0x5d291d],[[0,.088,z],.153,.103,0xb44a29],
        [[s*.035,.163,z],.094,.071,0xd5633d],[[s*.062,.204,z],0,0,0xf5a474]],5,.37);
      const bone:Course[]=[[[-.081*s,.118,z],.037,.041,0xd49d72],[[-.204*s,.155,z],.024,.029,0xe9c69a],
        [[-.226*s,.163,z],.043,.044,0xfdebca]];
      b.form(s>0?bone.reverse():bone,4,0,true);
    }
  } else ore(b,kind);
  return b.finish();
}

// The same hand socket works at every distance. Reserve twelve triangles
// for the timber ends or a colored load in the top of a basket.
function reducedGeometry(kind: Load): THREE.BufferGeometry {
  if (kind === "log") {
    const logs = paint(new THREE.CylinderGeometry(.171,.171,.87,3).rotateZ(Math.PI / 2), 0x874624);
    const color = logs.getAttribute("color"), normal = logs.getAttribute("normal");
    const wood = new THREE.Color(0xe9aa5f);
    for (let i=0; i<normal.count; ++i) {
      if (Math.abs(normal.getX(i)) > .95) color.setXYZ(i,wood.r,wood.g,wood.b);
    }
    return logs;
  }
  const tone = {
    meat: 0xb44726, food: 0xd95321, stone: 0xaaa19b, gold: 0xf3bd35, copper: 0xce6d3b,
    water: 0x4da2c6, emptyPail: 0x452a17,
  }[kind];
  const y = kind === "water" || kind === "emptyPail" ? .069 : .145;
  const staves = paint(new THREE.CylinderGeometry(.239,.178,.187,4,1,true).translate(0,-.024,0), 0x905330);
  const cap = new THREE.CircleGeometry(.239,4).rotateX(-Math.PI/2).translate(0,.069,0);
  cap.getAttribute("position").setY(0,y);
  cap.computeVertexNormals();
  return merge([staves,paint(cap,tone)]);
}

export class LoadMesh extends THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshLambertMaterial> {
  private readonly close: THREE.BufferGeometry;
  private readonly reduced: THREE.BufferGeometry;

  constructor(kind: Load) {
    super(carryGeometry(kind), new THREE.MeshLambertMaterial({vertexColors:true}), INITIAL_INSTANCES);
    this.close = this.geometry;
    this.reduced = reducedGeometry(kind);
    if (kind === "emptyPail") this.material.side = THREE.DoubleSide;
    this.name = "Age1/Load/" + kind;
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.count = 0;
    this.frustumCulled = false;
    this.castShadow = true;
    this.visible = false;
  }

  show(reduced: boolean): void {
    this.geometry = reduced ? this.reduced : this.close;
    this.castShadow = !reduced;
    this.visible = true;
    this.instanceMatrix.clearUpdateRanges();
    this.instanceMatrix.addUpdateRange(0, this.count * 16);
    this.instanceMatrix.needsUpdate = true;
  }

  release(): void {
    this.removeFromParent();
    this.dispose();
    this.close.dispose();
    this.reduced.dispose();
    this.material.dispose();
  }
}
