import { rigCrew } from "./ramCrew";
import { fitCrew } from "./ramOperatorLod";
import * as THREE from "three";
import { compileHearth, makeDistanceMeshes } from "./hearth";
import type { LoadedAge1Kit } from "./gltfKits";

type P = [number, number, number];
type Rect = [number, number, number, number];
const oak: Rect = [0,512,256,512], rawhide: Rect = [512,768,256,256];
const lash: Rect = [768,768,128,128], crest: Rect=[768,896,128,128];
const rock: Rect = [256,512,256,256], planks: Rect=[512,512,256,256];
const xAxis = new THREE.Vector3(1,0,0), up = new THREE.Vector3(0,1,0);
const { PI, sin, cos } = Math;

/** Rigid assemblies, not skinned vertices. Four rolling wheels, an advancing
 * ram and a collapsing frame are baked into the same animation format as
 * the walking units. Forward is local +Z, the axle axis is +X. */
export function cartAssembly(texture: THREE.Texture) {
  const root = new THREE.Group();
  const body = new THREE.Group(), ram = new THREE.Group(), hood = new THREE.Group();
  root.add(body);body.add(ram,hood);body.name="Chassis";ram.name="Piston";hood.name="Shelter";
  function part(parent: THREE.Group, g: THREE.BufferGeometry, rect: Rect | null, color=0xffffff) {
    const m = new THREE.MeshBasicMaterial({ color, map: rect ? texture : null });
    if(!rect) m.name="team_color";
    if (parent===ram && rect===rock) m.name="ram_flint";
    if(rect) {
      const uv = g.getAttribute("uv");
      for(let i=0;i<uv.count;i++){
        uv.setXY(i,(rect[0]+5+(rect[2]-10)*uv.getX(i))/1024,(rect[1]+5+(rect[3]-10)*(1-uv.getY(i)))/1024);
      }
    }
    const mesh = new THREE.Mesh(g,m);
    parent.add(mesh);
    return mesh;
  }
  function rod(parent:THREE.Group,p:P,q:P,base:number,end:number,surface:Rect|null=oak,c=0xffefda,sides=6){
    const dir = new THREE.Vector3(q[0]-p[0],q[1]-p[1],q[2]-p[2]);
    // Buried ends at the braces, axles and bindings need no caps.
    const buried = surface === lash || (parent === body && base <= .065) || (parent === hood && base < .05);
    // The points taper fully into single tips. Their roots are socketed
    // inside the existing collar, with no exposed flat caps.
    const tip=end<.01 && surface===rock;
    const g = new THREE.CylinderGeometry(tip?0:end,base,dir.length(),sides,1,buried || tip);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up,dir.normalize()));
    g.translate((p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2);
    return part(parent,g,surface,c);
  }
  function plank(parent:THREE.Group,p:P,d:P,rect:Rect|null,c=0xffffff) {
    const mesh=part(parent,new THREE.BoxGeometry(...d),rect,c); mesh.position.set(...p);return mesh;
  }
  // Two solid-wood axles with pegged plank wheels, splayed braces and lashing.
  const wheels: THREE.Group[]=[];
  for(const z of [-.51,.49]) {
    rod(body,[-.69,.251,z],[.69,.251,z],.065,.065,oak,0x966d50);
    for(const s of [-1,1]) {
      const wheel = new THREE.Group(); wheel.name="Wheel"+wheels.length;
      wheel.position.set(.563*s,.25,z);root.add(wheel); wheels.push(wheel);
      rod(wheel,[-.065,0,0],[.065,0,0],.25,.25,planks,0xcdbb95,12);
      // A shaped outside lip needs no inside/back faces hidden in the
      // wheel. Keep a bright bevel and a dark inner shadow as it rolls.
      const rim = new THREE.RingGeometry(.184,.249,12);
      const edge = rim.getAttribute("position");
      for (let i=0;i<edge.count;i++) {
        if (Math.hypot(edge.getX(i),edge.getY(i))<.21) edge.setZ(i,.021);
      }
      rim.computeVertexNormals();
      rim.rotateY(s*PI/2);rim.translate(s*.069,0,0);
      part(wheel,rim,oak,0xffdda3);
      rod(wheel,[s*.065,0,0],[s*.09,0,0],.184,.184,lash,0x856342,12);
      for(const a of [-.69,.88])plank(wheel,[s*.084,0,0],[.044,.406,.041],oak,0xffefd7).rotation.x=a;
      rod(wheel,[s*.07,0,0],[s*.145,0,0],.073,.056,rock,0xb3a38e);
      rod(body,[.454*s,.347,z],[.379*s,.896,z],.041,.051,oak);
      rod(body,[.403*s,.703,z],[.39*s,.793,z],.064,.064,lash);
    }
  }
  plank(body,[0,.345,0],[.91,.132,1.58],planks,0xdfc7a6);
  for(const s of [-1,1]) {
    rod(body,[.428*s,.4,-.926],[.428*s,.4,.807],.074,.078);
    plank(body,[.442*s,.558,0],[.067,.268,1.42],planks,0xffdb9c);
    plank(body,[.483*s,.592,0],[.025,.084,1.348],null);
    rod(body,[.466*s,.442,-.576],[.41*s,.863,.54],.035,.035,oak,0x865235);
    rod(body,[.402*s,.785,-.75],[.397*s,.788,.798],.046,.048,oak,0x7f492f);
    // Stitched hide splinter shield folds away from the beam on impact.
    const leather=plank(hood,[.199*s,.967,-.073],[.537,.064,1.466],rawhide,0xe2b482);
    leather.rotation.z=-s*.63;
    for(const z of [-.681,.255,.61]) {
      rod(hood,[0,1.164,z],[.458*s,.833,z],.048,.058,oak,0xf4d8b0,6);
      rod(hood,[.342*s,.922,z],[.425*s,.861,z],.054,.056,lash);
    }
    const cloth=plank(hood,[.23*s,.999,-.196],[.434,.023,.541],crest);
    cloth.name="RamMantle";
    const flap=new THREE.Group();
    flap.name=s>0?"RightBinding":"LeftBinding";
    flap.position.set(.23*s,.999,-.46);
    hood.add(flap);
    flap.add(cloth);
    cloth.position.sub(flap.position);
    // Keep the side bindings. The top has its own civilization emblem.
    const uv = cloth.geometry.getAttribute("uv");
    const points = cloth.geometry.getAttribute("position");
    for (let i=0; i<uv.count; i++) {
      if (cloth.geometry.getAttribute("normal").getY(i) > .95) {
        uv.setXY(i, .5 - s * points.getZ(i) / .541, .5 - s * points.getX(i) / .434);
      }
    }
    cloth.rotation.z=-s*.63;
  }
  rod(hood,[0,1.137,-.952],[0,1.137,.769],.046,.048);
  // A folded painted hide over the ridge. Its brow projects beyond the
  // moving beam but stays fastened to the roof during recoil.
  const brow=new THREE.Group();
  brow.name="Brow";
  brow.position.set(0,1.139,.658);
  hood.add(brow);
  const relief=new THREE.BufferGeometry(), points:number[]=[], uv:number[]=[], indices:number[]=[];
  for(let row=0;row<3;row++)for(let col=0;col<5;col++) {
    const t=(col-2)*.5, edge=Math.abs(t);
    const i=points.length/3, h=row*.5;
    points.push(t*(.301+.081*h),-.236+.314*h-.103*edge*h,.316-.108*edge-.278*h);
    uv.push(col*.25,h);
    if(row>0 && col<4)indices.push(i-5,i-4,i,i,i-4,i+1);
  }
  relief.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
  relief.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  relief.setIndex(indices); relief.computeVertexNormals();
  part(brow,relief,[0,0,320,256],0xfff6df).name="RamBrow";
  for(const s of [-1,1]){
    rod(brow,[s*.243,-.064,.083],[s*.373,.051,.157],.058,.044,oak,0x8b542f,5);
    rod(brow,[s*.364,.038,.151],[s*.465,.179,.104],.052,0,rock,0xffdca2,5);
  }
  rod(ram,[0,.655,-.873],[0,.655,.923],.145,.174,oak,0xf6d3ac,9);
  rod(ram,[0,.655,.84],[0,.655,1.037],.195,.191,rock,0xbab7a2,9);
  for(const z of [.74,.95,-.71])rod(ram,[0,.655,z],[0,.655,z+.068],.21,.207,z===.95?null:lash);
  rod(ram,[0,.655,1.036],[0,.655,1.428],.16,.009,rock,0xffe6c6,7);
  for(let i=0;i<6;i++) {
    const a=PI*i/3;
    rod(ram,[.153*cos(a),.655+.153*sin(a),.923],[.324*cos(a),.655+.324*sin(a),1.236],.057,.001,rock,0xfff9ea,5);
  }
  const bar = new THREE.Group();
  body.add(bar);
  bar.name = "Handle";
  rod(bar,[-.641,.724,-.968],[.641,.724,-.968],.043,.043,oak,0xa9794e);
  const frames = [0,.25,.5,.75,1];
  function channel(key:string, values:number[]) {return new THREE.NumberKeyframeTrack(key,frames,values);}
  const spin = (wheel: THREE.Group) => {
    const values=Array.from({length:13},(_,i)=>new THREE.Quaternion().setFromAxisAngle(xAxis,2*PI*i/12).toArray());
    return new THREE.QuaternionKeyframeTrack(wheel.name+".quaternion",values.map((_,i)=>i/12),values.flat());
  };
  const strike = [0,.18,.31,.375,.4375,.5,.5625,.625,.75,.875,1];
  const drive = [0,-.123,-.295,-.32,-.122,.455,.345,.115,-.015,.029,0];
  const moving = (name: string, values: number[]) => new THREE.NumberKeyframeTrack(name,strike,values);
  const clips = [
    new THREE.AnimationClip("idle",1,[channel("Piston.position[z]",[0,.01,0,-.01,0])]),
    new THREE.AnimationClip("walk",1,[...wheels.map(spin),channel("Chassis.position[y]",[0,.017,0,.017,0]),
      channel("Brow.rotation[x]",[0,-.041,.014,-.044,0]),
      channel("RightBinding.rotation[x]",[0,-.026,0,-.019,0]),
      channel("LeftBinding.rotation[x]",[0,-.017,0,-.027,0])]),
    new THREE.AnimationClip("attack",1,[
      moving("Piston.position[z]",drive),
      moving("Handle.position[z]",drive.map(value => value*.5)),
      moving("Chassis.position[z]",[0,.012,.026,.031,.018,-.044,-.109,-.071,.016,-.008,0]),
      moving("Chassis.position[y]",[0,-.004,-.01,-.012,0,.027,-.019,.012,-.004,.004,0]),
      moving("Shelter.rotation[x]",[0,.011,.016,.02,.002,-.048,.037,-.019,.008,-.002,0]),
      moving("Brow.rotation[x]",[0,.024,.035,.041,.002,-.128,.074,-.052,.024,-.009,0]),
      moving("RightBinding.rotation[x]",[0,0,-.008,-.029,-.044,-.026,-.163,-.043,-.102,-.012,0]),
      moving("LeftBinding.rotation[x]",[0,0,-.01,-.023,-.026,-.087,-.131,-.03,-.112,-.04,0]),
    ]),
    new THREE.AnimationClip("hit",1,[channel("Chassis.position[z]",[0,-.114,-.065,.019,0])]),
    new THREE.AnimationClip("death",1,[
      channel("Shelter.position[y]",[0,.074,-.162,-.389,-.484]),
      channel("Shelter.position[x]",[0,.16,.41,.69,.851]),
      channel("Shelter.rotation[z]",[0,-.066,-.21,-.24,-.32]),
      channel("Piston.position[z]",[0,.284,.426,.47,.563]),
      channel("Piston.position[y]",[0,.038,-.18,-.286,-.399]),
      channel("Chassis.position[y]",[0,0,-.046,-.074,-.083]),
      ...wheels.map((wheel,i)=>channel(wheel.name+".position[x]",[.563,.588,.68,.77,.84].map(v=>i%2?v:-v))),
    ]),
  ];
  rigCrew(root, clips);
  return {root,clips};
}

export async function makeRamCart(): Promise<LoadedAge1Kit> {
  const texture=await new THREE.TextureLoader().loadAsync(import.meta.env.BASE_URL+"assets/age1/buildings/craft.webp");
  const {root,clips}=cartAssembly(texture);
  try {
    const {geo,vat}=compileHearth(root,clips,1.18);
    const distance=await makeDistanceMeshes(geo,vat).catch(()=>({combat:geo,strategic:geo.clone()}));
    fitCrew(root,distance);
    return {kit:{id:"spiked_ram_cart",rig:"cart",close:geo,...distance,impostorW:1.75,impostorH:1.18},vat};
  } finally {
    texture.dispose();
    root.traverse(obj=>{if(obj instanceof THREE.Mesh){obj.geometry.dispose();obj.material.dispose();}});
  }
}
