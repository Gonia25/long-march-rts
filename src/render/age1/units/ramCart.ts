import { rigCrew } from "./ramCrew";
import { fitCrew } from "./ramOperatorLod";
import * as THREE from "three";
import { compileHearth, makeDistanceMeshes } from "./hearth";
import type { LoadedAge1Kit } from "./gltfKits";

type P = [number, number, number];
type Rect = [number, number, number, number];
const oak: Rect = [0,512,256,512], rawhide: Rect = [512,768,256,256];
const inlay:Rect=[352,334,612,82];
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
    const buried = surface === lash || (parent===ram && base===.21) || (parent === body && base <= .065) || (parent === hood && base < .05);
    // The points taper fully into single tips. Their roots are socketed
    // inside the existing collar, with no exposed flat caps.
    const tip=end<.01 && surface===rock;
    const g = new THREE.CylinderGeometry(tip?0:end,base,dir.length(),sides,1,buried || tip);
    // The socket and the beam share an internal cross section. Keep
    // the external nose and rear cap, dropping only the buried ends.
    if(parent===ram && (base===.145 || base===.195)) {
      const skip=base===.145 ? 1 : 2;
      const section=g.groups[skip]!;
      const index=Array.from(g.index!.array);
      index.splice(section.start,section.count);
      g.clearGroups();
      g.setIndex(index);
    }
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
      // Shaped elm disks. The darker chamfer, pulled-in centre and
      // planked face share the outline. No hidden cylinder, crossed box
      // battens or duplicated end caps below the socket.
      const disk=new THREE.BufferGeometry();
      const coords:number[]=[], chart:number[]=[], faces:number[]=[], paint:number[]=[];
      const site=(depth:number,r:number,a:number,k:number)=>{
        const y=r*cos(a), t=r*sin(a);
        coords.push(s*depth,y,t);
        chart.push(.5+s*t*1.96,.5+y*1.96);
        paint.push(k,k,k);
        return chart.length/2-1;
      };
      const facet=(a:number,b:number,c:number)=>s>0 ? faces.push(a,b,c) : faces.push(a,c,b);
      const rear=site(-.062,0,0,.62);
      const hub=site(.053,0,0,.8);
      const count=13;
      for(let i=0;i<count;i++){
        const a=i*2*PI/count;
        site(-.066,.242,a,.65);
        site(.057,.25,a,.83);
        site(.08,.212,a,1.21);
      }
      for(let i=0;i<count;i++){
        const a=2+3*i,b=2+3*((i+1)%count);
        facet(rear,b,a);
        for(let j=0;j<2;j++){
          facet(a+j,b+j,a+j+1);
          facet(b+j,b+j+1,a+j+1);
        }
        facet(hub,a+2,b+2);
      }
      disk.setIndex(faces);
      disk.setAttribute("position",new THREE.Float32BufferAttribute(coords,3));
      disk.setAttribute("uv",new THREE.Float32BufferAttribute(chart,2));
      disk.setAttribute("color",new THREE.Float32BufferAttribute(paint,3));
      disk.computeVertexNormals();
      part(wheel,disk,[348,0,312,312],0xffe6c2);
      rod(wheel,[s*.057,0,0],[s*.132,0,0],.079,.047,oak,0xc99965);
      rod(body,[.454*s,.347,z],[.379*s,.896,z],.041,.051,oak);
      rod(body,[.403*s,.703,z],[.39*s,.793,z],.064,.064,lash,0xf2bb73);
    }
  }
  plank(body,[0,.345,0],[.91,.132,1.58],planks,0xdfc7a6);
  for(const s of [-1,1]) {
    rod(body,[.428*s,.4,-.926],[.428*s,.4,.807],.074,.078);
    plank(body,[.442*s,.558,0],[.067,.268,1.42],planks,0xffdb9c);
    const border=plank(body,[.483*s,.592,0],[.025,.097,1.348],inlay);
    border.material.name="ram_braid";
    rod(body,[.466*s,.442,-.576],[.41*s,.863,.54],.035,.035,oak,0x865235);
    rod(body,[.402*s,.785,-.75],[.397*s,.788,.798],.046,.048,oak,0x7f492f);
    // Stitched hide splinter shield folds away from the beam on impact.
    // The weighted eaves fall in broad scallops between the ribs.
    // Only the front layer is seen from above, with a turned end at
    // the edge to catch the sun. Keep the original rocking hood joint.
    const hide=new THREE.BufferGeometry(),skin:number[]=[],map:number[]=[],seams:number[]=[],tone:number[]=[];
    const seam=(a:number,b:number,c:number)=>s>0 ? seams.push(a,b,c) : seams.push(a,c,b);
    for(let j=0;j<7;j++){
      const t=[0,.086,.323,.561,.727,.913,1][j]!;
      const dip=[.018,0,.023,.036,0,0,.012][j]!;
      const tip=j%2===0?.026:0;
      for(let k=0;k<4;k++){
        const reach=[.006,.282,.455,.477][k]!;
        const h=[1.152,.978,.862,.771][k]!;
        const shade=[.71,1.15,.93,.62][k]!*(j===0?.74:1);
        skin.push(s*reach,h-dip-(k===3?tip:0),-.831+t*1.505);
        tone.push(shade,shade,shade);
        map.push([.02,.52,.889,.989][k]!,1-t);
        const n=j*4+k;
        if(j && k) {
          seam(n-5,n-1,n-4);
          seam(n-4,n-1,n);
        }
      }
    }
    hide.setIndex(seams);
    hide.setAttribute("position",new THREE.Float32BufferAttribute(skin,3));
    hide.setAttribute("uv",new THREE.Float32BufferAttribute(map,2));
    hide.setAttribute("color",new THREE.Float32BufferAttribute(tone,3));
    hide.computeVertexNormals();
    const leather=part(hood,hide,rawhide,0xffe4ce);
    leather.material.name="ram_canopy";
    for(const z of [-.681,.255,.61]) {
      rod(hood,[0,1.151,z],[.476*s,.836,z],.048,.053,oak,0xe3aa69,6);
      rod(hood,[.342*s,.922,z],[.425*s,.861,z],.054,.056,lash);
    }
    const cloth=plank(hood,[.23*s,1.032,-.196],[.434,.023,.541],crest);
    cloth.name="RamMantle";
    const flap=new THREE.Group();
    flap.name=s>0?"RightBinding":"LeftBinding";
    flap.position.set(.23*s,1.032,-.46);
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
    points.push(t*(.208+.216*h),-.264+.335*h-.206*edge*h+.057*edge*edge,
      .294-.121*edge-.263*h+.036*(1-edge)*sin(h*PI));
    uv.push(col*.25,h);
    if(row>0 && col<4)indices.push(i-5,i-4,i,i,i-4,i+1);
  }
  relief.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
  relief.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  relief.setIndex(indices); relief.computeVertexNormals();
  part(brow,relief,[0,0,320,256],0xfff6df).name="RamBrow";
  for(const s of [-1,1]){
    rod(brow,[s*.215,-.065,.089],[s*.402,.061,.171],.066,.049,oak,0x9f5f38,5);
    rod(brow,[s*.368,.032,.152],[s*.444,.101,.165],.059,.051,lash,0xd19956,5);
    rod(brow,[s*.406,.073,.16],[s*.477,.229,.033],.051,0,rock,0xffda96,5);
  }
  rod(ram,[0,.655,-.873],[0,.655,.923],.145,.174,oak,0xf6d3ac,9);
  rod(ram,[0,.655,.84],[0,.655,1.037],.195,.191,rock,0x9f8b66,9);
  for(const z of [.74,.95,-.71])rod(ram,[0,.655,z],[0,.655,z+.068],.21,.207,z===.95?null:lash);
  rod(ram,[0,.655,1.036],[0,.655,1.428],.16,.009,rock,0xbba991,7);
  for(let i=0;i<6;i++) {
    const a=PI*i/3;
    rod(ram,[.153*cos(a),.655+.153*sin(a),.923],[.324*cos(a),.655+.324*sin(a),1.236],.057,.001,rock,0xd9c6af,5);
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
    const {geo,vat}=compileHearth(root,clips,1.18,undefined,"spiked_ram_cart");
    const distance=await makeDistanceMeshes(geo,vat).catch(()=>({combat:geo,strategic:geo.clone()}));
    fitCrew(root,distance);
    return {kit:{id:"spiked_ram_cart",rig:"cart",close:geo,...distance,impostorW:1.75,impostorH:1.18},vat};
  } finally {
    texture.dispose();
    root.traverse(obj=>{if(obj instanceof THREE.Mesh){obj.geometry.dispose();obj.material.dispose();}});
  }
}
