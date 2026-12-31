import { stockade } from "./stockade";
import * as THREE from "three";
import { Age1AtlasTile as T } from "./atlas";
import { box, cutFace, cyl, kitFromBuilders, structureKit, type Age1Part } from "./geometry";
import type { MeshKit } from "../meshes";

function stone(i: number, x: number, y: number, z: number, r: number, color: number, detailed: boolean): Age1Part {
  const g = detailed ? new THREE.IcosahedronGeometry(r,0) : new THREE.OctahedronGeometry(r,0);
  g.rotateX(.41+i*2.7).rotateY(2.4*i).scale(1.13,.77+.18*Math.sin(i),1).translate(x,y,z);
  return {geometry:g, tile:T.Stone, color};
}

// A small spring, usable in the interior as well as on a bank. Keep the
// water above the terrain and reeds off the approach from the foreground.
function spring(near: boolean): Age1Part[] {
  const rim=near?15:9;
  const pool=new THREE.CircleGeometry(.584,rim).rotateX(-Math.PI/2);
  pool.scale(1.04,1,.88).translate(0,.098,0);
  const parts:Age1Part[]=[{geometry:pool,tile:T.Stone,color:0x038cff}];
  for(let i=0;i<rim;i++) {
    const a=2*Math.PI*i/rim;
    const r=(near?.189:.246)+.057*Math.cos(i*2.35);
    const x=.553*Math.sin(a),z=.473*Math.cos(a);
    parts.push(stone(i,x,.095+.04*Math.sin(i),z,r,i%3===0?0x878474:0xb8b8a6,near && i%3===0));
  }
  for(const [x,z] of [[-.397,-.313],[.376,-.322]] as const) {
    for(let i=0;i<(near?8:4);i++){
      const blade=new THREE.ConeGeometry(.045,.31+.19*Math.sin(i*1.912),3,1,true);
      blade.rotateZ(.61*Math.sin(i*2.2)).rotateY(i*2.4).translate(x+.115*Math.sin(i*2.21),.192,z+.108*Math.cos(i*3.4));
      parts.push({geometry:blade,tile:T.Grain,color:i%2?0x859e38:0xb6b648});
    }
  }
  return parts;
}

// Open river access, distinct from a ring of spring stones. Short poles
// and weathered planks sit at water level on the dry gatherer's bank.
function landing(near:boolean):Age1Part[] {
  const parts:Age1Part[]=[];
  const put=(geometry:THREE.BufferGeometry,tile=T.Timber,color=0xffffff)=>parts.push({geometry,tile,color});
  for(let i=0;i<5;i++){
    const length=.88+.085*Math.sin(1.33*i);
    put(box(length,.079,.161,.035*Math.cos(i),.082,(i-2)*.171,0,.022*Math.cos(i),.01),
      T.Timber,i%2?0xa78a6d:0xc9a37f);
  }
  // The long pair of runners and short approach reach back towards land.
  for(let j=0;j<4;j++)put(box(.86-j*.053,.065,.185,.021*j,.075,-.524-.181*j),T.Timber,j%2?0xa78a6d:0xc9a37f);
  for(const s of [-1,1]){
    put(cyl(.048,.059,1.76,s*.29,.051,-.32,5,Math.PI/2),T.Timber,0x8c653f);
    const x=s*.375,z=s*.39,h=s>0?.36:.74;
    put(cyl(.048,.069,h,x,h*.5,z,near?7:4),T.Timber,0xa28266);
    put(cyl(.061,.069,.059,x,h-.115,z,6),T.Rope);
    if(near){
      for(let j=0;j<3;j++)parts.push(stone(j,s*(.42+.063*Math.sin(j)),.053,(j-.77)*.28,.115+.043*Math.cos(j),0x897f69,false));
      const reed=new THREE.ConeGeometry(.041,.61,4,1,true);
      reed.rotateZ(-.32*s).translate(.47*s,.231,-.352*s);
      put(reed,T.Grain,0x697f42);
    }
  }
  const n=near?10:6;
  put(new THREE.CylinderGeometry(.235,.176,.327,n,1,true).translate(.05,.284,.064),T.Logs,0xd1ae86);
  put(new THREE.RingGeometry(.194,.241,n).rotateX(-Math.PI/2).translate(.05,.448,.064),T.Rope);
  put(new THREE.CircleGeometry(.207,n).rotateX(-Math.PI/2).translate(.05,.415,.064),T.Stone,0x038cff);
  if(near) {
    put(cyl(.207,.20,.039,.05,.22,.064,n),T.Rope,0x876241);
    const handle=new THREE.TorusGeometry(.221,.022,4,8,Math.PI);
    put(handle.rotateY(.29).translate(.05,.423,.064),T.Rope,0xc39c6c);
  }
  return parts;
}

function basket(near:boolean):Age1Part[] {
  const n=near?10:7;
  const parts:Age1Part[]=[
    {geometry:new THREE.CylinderGeometry(.247,.203,.362,n,1,true).translate(0,.177,0),tile:T.Rope},
    {geometry:new THREE.RingGeometry(.207,.249,n).rotateX(-Math.PI/2).translate(0,.358,0),tile:T.Logs},
    {geometry:new THREE.CircleGeometry(.209,n).rotateX(-Math.PI/2).translate(0,.348,0),tile:T.Stone,color:0x9f3020},
  ];
  for(const [y,r] of [[.055,.221],[.329,.253]] as const) {
    parts.push({geometry:new THREE.CylinderGeometry(r,r-.005,.048,n,1,true).translate(0,y,0),tile:T.Rope});
  }
  for(let i=0;i<(near?8:4);i++){
    const a=i*2.4,r=i*.026;
    parts.push(stone(i,r*Math.sin(a),.44-.012*i,r*Math.cos(a),.085,i%2?0xca190c:0xd43a19,false));
  }
  return parts;
}

/** Four fractured blocks with individually chipped brows. Every seam sits on
 * a real face, with a quartz or patina border and a brighter mineral centre.
 * The same fracture profile survives the combat LOD. */
function outcrop(id: string, near: boolean): Age1Part[] {
  const pieces: Age1Part[] = [];
  const quarry = id === "stone", copper = id === "copper";
  const ore = copper ? 0xfb5319 : 0xffc725;
  const seam = copper ? 0x729e82 : 0xddc28c;
  const rock = quarry ? [0xc6bda5, 0x9a9995, 0xaaa69a] :
    copper ? [0x6a6b63, 0x806660, 0x79867d] : [0x655f59, 0x80776a, 0x8c877e];
  const n = near ? 7 : 5;
  for (let b = 0; b < 4; b++) {
    const x = [-.167, .302, .293, -.263][b]!, z = [-.113, -.28, .232, .34][b]!;
    const size = [.481, .357, .29, .317][b]!;
    const height = [.84, .624, .415, .37][b]! * (copper ? 1.18 : quarry ? .94 : 1);
    const cap = new THREE.Vector3(x - .082, height, z + .027);
    const edge = (i: number, layer: number) => {
      const angle = 2*Math.PI*i/n + .053*Math.sin(i*4.2 + b) + 2.43*b;
      const r = size * (1 + .132*Math.sin(1.43*i+b)) *
        [1.01, .94, quarry ? .746 : copper ? .515 : .657][layer]!;
      const h = [-.097, .54, .91][layer]! + .106*Math.sin(2.56*i + b + layer);
      return new THREE.Vector3(
        x + r*Math.sin(angle)*1.09 - h*.105,
        h*height,
        z + r*Math.cos(angle)*.85 + h*.063,
      );
    };
    const base: number[] = [], crust: number[] = [], vein: number[] = [];
    function face(dst: number[], a: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) {
      dst.push(a.x,a.y,a.z, c.x,c.y,c.z, d.x,d.y,d.z);
    }
    for (let j = 0; j < n; j++) {
      const k = (j+1) % n;
      const lo = edge(j,0), right = edge(k,0), mid = edge(j,1), next = edge(k,1);
      const top = edge(j,2), rim = edge(k,2);
      face(base,lo,right,next);
      face(base,lo,next,mid);
      face(base,mid,next,rim);
      face(base,mid,rim,top);
      face(base,top,rim,cap);
      if (quarry || (j+b)%3 === 1) continue;

      // The vein bends at the shoulder. Project both strips into the two
      // actual triangles of this face so nothing hangs above the stone.
      const along = .51+.227*Math.sin(j*2.11+1.31*b);
      const width = .176+.057*Math.cos(j*3.71+b);
      const trace = (a: THREE.Vector3, c: THREE.Vector3, f: number) => {
        const p = a.clone().lerp(c, f);
        // Small radial bias, shared by both edges of an adjacent seam.
        p.x += (p.x-x)*.015;
        p.y += p.y*.011;
        p.z += (p.z-z)*.015;
        return p;
      };
      const run=along*.71, cut=.243+along*.66;
      const left=trace(mid,rim,along-width), bend=trace(mid,rim,along+width);
      const lip=trace(top,rim,cut-width), crown=trace(top,rim,cut+width*.63);
      const root=trace(mid,next,run);
      face(vein,root,bend,left);
      face(vein,left,bend,crown);
      face(vein,left,crown,lip);
      face(crust,left,lip,trace(top,mid,run*.53));
      face(vein,lip,crown,trace(top,cap,.47+width));
      if (near && (j+b)%3 === 0) {
        face(crust,root,trace(mid,next,run+.15),bend);
      }
    }
    function add(positions: number[], color: number) {
      if (!positions.length) return;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
      geometry.computeVertexNormals();
      const p = geometry.getAttribute("position"), normals = geometry.getAttribute("normal");
      const uv = new THREE.BufferAttribute(new Float32Array(p.count*2),2);
      for (let i=0; i<p.count; i++) {
        const above = Math.abs(normals.getY(i)) > .68;
        const across = !above && Math.abs(normals.getX(i)) > Math.abs(normals.getZ(i));
        const dx = (p.getX(i)-x)/size, dz = (p.getZ(i)-z)/size;
        const dy = p.getY(i)/height;
        uv.setXY(i,.5+.221*(across ? dz : dx), above ? .5+dz*.27 : .11+dy*.576);
        const normal = new THREE.Vector3(normals.getX(i),normals.getY(i),normals.getZ(i));
        normal.lerp(new THREE.Vector3(dx,dy-.35,dz),.31).normalize();
        normals.setXYZ(i,normal.x,normal.y,normal.z);
      }
      geometry.setAttribute("uv",uv);
      pieces.push({geometry,tile:T.Stone,color});
    }
    add(base,rock[b%3]!);
    add(crust,seam);
    add(vein,ore);
  }
  for (let i=0; i<(near ? 13 : 8); i++) {
    const a=i*2.4, r=.57+.203*(.5+.5*Math.sin(i*1.7)), s=.073+.13*(.5+.5*Math.cos(i*1.1));
    const x=r*Math.sin(a), z=r*Math.cos(a);
    pieces.push(stone(i,x,s*.46,z,s,rock[i%3]!,near && i<3));
    if (i%4===0 && !quarry) pieces.push(stone(i+1,x,s*.79,z,s*.51,ore,false));
  }
  return pieces;
}

export function supplyKit(id:string):MeshKit|undefined {
  if(id==="river_access")return kitFromBuilders(d=>landing(d==="close"),1,.8,T.Timber);
  return ["water","food","copper","stone","gold"].includes(id)
    ? kitFromBuilders(d=>id==="water"?spring(d==="close"):id==="food"?basket(d==="close"):outcrop(id,d==="close"),1,.8,T.Stone)
    : undefined;
}

export function timberKit(kind:"palisades"|"logPiles"|"stonePiles"|"hideRacks"):MeshKit {
  if(kind==="palisades") return structureKit(d=>stockade(d==="close",false),1.65,1.2,T.Timber);
  return kitFromBuilders(d=>{
    const near=d==="close";
    const parts:Age1Part[]=[];
    const put=(geometry:THREE.BufferGeometry,tile=T.Timber,color=0xffffff)=>parts.push({geometry,tile,color});
    // Thin open cylinders follow a tensioned cord. The ends enter the
    // timber so there is no need to draw caps inside a pole.
    const lash = (a: THREE.Vector3, b: THREE.Vector3, radius = .019) => {
      const along = b.clone().sub(a);
      const rope = new THREE.CylinderGeometry(radius, radius, along.length(), near ? 4 : 3, 1, true);
      rope.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),along.normalize()));
      put(rope.translate((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2),T.Rope,0xe6be82);
    };
    const point = (x: number,y: number,z: number) => new THREE.Vector3(x,y,z);
    if (kind === "logPiles") {
      const n = near ? 7 : 5;
      for (let i=0; i<(near ? 6 : 5); i++) {
        const z=[-.278,.012,.287,-.138,.144,0][i]!;
        const h=[.113,.116,.113,.335,.329,.539][i]!;
        const length=1.09+.19*Math.sin(i+1);
        const x=.119*Math.sin(i*4);
        const log = new THREE.CylinderGeometry(.134,.146,length,n,1,true);
        put(log.rotateZ(Math.PI/2).translate(x,h,z),T.Timber,i%2?0xbca28c:0x9e886f);
        for (const sign of [-1,1]) {
          const end = x+sign*length*.5;
          put(cutFace(sign>0?.146:.134,n).rotateZ(-sign*Math.PI/2).translate(end,h,z),T.Logs,0xf5c88c);
          if (near && i%2) {
            const ring = new THREE.RingGeometry(.055,.078,n);
            put(ring.rotateY(sign*Math.PI/2).translate(end+sign*.003,h+.009,z),T.Logs,0x966944);
          }
        }
      }
      for (const x of [-.32,.29]) {
        const ridge = near ? .685 : .484;
        for (const s of [-1,1]) {
          lash(point(x,.03,s*.431),point(x+.025,ridge,s*.085),.021);
        }
        lash(point(x+.025,ridge,-.104),point(x+.025,ridge,.104),.021);
      }
    } else if (kind === "hideRacks") {
      for (const x of [-.843,.843]) {
        put(cyl(.049,.064,1.66,x,.796,0,5));
        for (const y of [.24,1.38]) put(cyl(.091,.095,.085,x,y,0,5),T.Rope);
        if (near) {
          put(cyl(.043,.071,1.29,x,.548,-.314,5,.527),T.Timber,0xb19073);
          for (const s of [-1,1]) lash(point(x+s*.11,1.47,0),point(x-s*.091,1.286,.1));
        }
      }
      for (const h of [.24,1.38]) put(cyl(.049,.061,2.01,0,h,-.052,5,0,Math.PI/2));
      // Two pelts dry at different lengths. Folded skins are built on both
      // sides so the rack can be viewed through a full camera rotation.
      for (const side of [-1,1]) {
        const n = near ? 4 : 2;
        const cloth = new THREE.PlaneGeometry(1,1,n,n);
        const pos = cloth.getAttribute("position");
        const uv = cloth.getAttribute("uv");
        const center = side*.379;
        for (let k=0;k<pos.count;k++) {
          const u=uv.getX(k), v=uv.getY(k);
          const fold = Math.sin(u*11+side*2+v*1.24);
          const cut = (.58+.099*Math.cos(v*6.28)+.054*Math.sin(v*13+side));
          pos.setXYZ(k,center+(u-.5)*cut,
            1.27-(1-v)*((side>0?.921:.822)+.057*Math.cos(u*11)),
            .059+fold*.062+.043*Math.sin(v*Math.PI));
        }
        cloth.computeVertexNormals();
        const tone = side < 0 ? 0xefbd84 : 0xb87c52;
        put(cloth,T.StretchedHide,tone);
        const reverse = cloth.clone();
        const faces = Array.from(cloth.index!.array).reverse();
        reverse.setIndex(faces);
        reverse.computeVertexNormals();
        put(reverse,T.StretchedHide,tone);
        for (const edge of [-1,1]) {
          const x=center+edge*.246;
          lash(point(x,1.223,.092),point(x+edge*.049,1.423,-.034));
          if (near) lash(point(x,.47,.063),point(x+edge*.064,.24,-.041));
        }
      }
    } else {
      // Stored supplies look different from a working quarry. Keep a low
      // slatted bin, freshly split blocks and a pair of earthen vessels.
      const n=near?8:5;
      for(const s of [-1,1]){
        for(const y of [.108,.265])put(box(1.02,.134,.054,.09,y,s*.304),T.Timber,0xc59d79);
        put(box(.055,.31,.581,.09+s*.476,.158,0),T.Timber,0xb69976);
        if(near)for(const edge of [-1,1]){
          put(cyl(.043,.056,.412,.09+s*.425,.202,edge*.344,5),T.Timber,0x9f846e);
          put(new THREE.CylinderGeometry(.051,.052,.054,5,1,true).translate(.09+s*.425,.286,edge*.344),T.Rope);
        }
      }
      put(box(.83,.16,.53,.09,.16,0),T.Char);
      for(let i=0;i<(near?8:5);i++){
        const a=i*2.39,y=i<5?.285:.40,r=i<5?.33:.141;
        put(box(.241,.145,.206,.081+r*Math.cos(a),y,r*.57*Math.sin(a),.18*Math.cos(a),a,.17),
          T.Stone,i%2?0xa9a395:0xefdecf);
      }
      for(const j of [0,1]){
        const x=-.629+.135*j,z=-.124+.399*j,r=j?.157:.22;
        const clay=j?0xe9a46c:0xdd8048;
        // Open profiles meet at their edges; closed caps would be buried in clay.
        const vessel=(a:number,b:number,y:number,top:number,tile=T.Daub,c=clay)=>{
          const wall=new THREE.CylinderGeometry(b*r,a*r,(top-y)*r,n,1,true);
          put(wall.translate(x,(y+top)*r*.5,z),tile,c);
        };
        vessel(.58,1,0,1.31);
        vessel(1,.47,1.31,1.78);
        vessel(.47,.52,1.78,2.05);
        put(cutFace(r*.52,n).translate(x,r*2.05,z),T.Char);
        if(near)vessel(.96,.989,1.18,1.31,T.Rope,0xbb9d72);
      }
    }
    return parts;
  },1.65,1.2,T.Timber);
}
