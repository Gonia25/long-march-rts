import * as THREE from "three";
import { Age1AtlasTile as T } from "./atlas";
import { box, cyl, kitFromBuilders, type Age1Part } from "./geometry";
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

function outcrop(id:string, near:boolean):Age1Part[] {
  const pieces:Age1Part[]=[];
  const ore=id==="gold"?0xffbd19:id==="copper"?0xfc5a1b:0xf7eed4;
  const mottling = id==="stone" ? [0xdedbcf,0x939599,0xc3bfb3] : [0x625e55,0x8c8173,0x929280];
  // Three upright fracture faces, mostly embedded. Exposed streaks of metal
  // are set into the rock instead of floating above it.
  for(let i=0;i<4;i++) {
    const x=[-.178,.278,.26,-.32][i]!,z=[-.13,-.25,.214,.29][i]!;
    const size=[.47,.36,.33,.31][i]!;
    const h=[.36,.205,.168,.126][i]!;
    const block=stone(i+1,x,h,z,size,mottling[i%3]!,true);
    pieces.push(block);
    if(id!=="stone") {
      const strip=new THREE.IcosahedronGeometry(size,0);
      strip.scale(.29,1.035,1.09).rotateX(.638+i).rotateZ(.69).rotateY(.31+i*1.78).translate(x,h,z);
      pieces.push({geometry:strip,tile:T.Stone,color:ore});
    }
  }
  // Bits of talus and exposed nodules along the edge.
  for(let i=0;i<(near?16:9);i++){
    const a=i*2.4,r=.523+.208*(.5+.5*Math.sin(i*1.7)),s=.076+.133*(.5+.5*Math.cos(i*1.1));
    const x=r*Math.sin(a),z=r*Math.cos(a);
    pieces.push(stone(i,x,s*.46,z,s,mottling[i%3]!,near && i<5));
    if(i%3===0 && id!=="stone") pieces.push(stone(i+1,x,s*1.05,z,s*.66,ore,false));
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
  return kitFromBuilders(d=>{
    const near=d==="close";
    const parts:Age1Part[]=[];
    const put=(geometry:THREE.BufferGeometry,tile=T.Timber,color=0xffffff)=>parts.push({geometry,tile,color});
    if(kind==="logPiles"){
      for(let i=0;i<(near?6:5);i++){
        const z=[-.278,.012,.287,-.138,.144,0][i]!;
        const h=[.113,.116,.113,.335,.329,.539][i]!;
        const l=1.05+.19*Math.sin(i+1);
        const x=.119*Math.sin(i*4);
        const n=near?8:5;
        put(cyl(.134,.146,l,x,h,z,n,0,Math.PI/2),T.Timber,i%2?0xcca087:0x937560);
        for (const sign of [-1,1]) {
          put(new THREE.CircleGeometry(.111,n).rotateY(sign*Math.PI/2).translate(x+sign*(l*.5+.002),h,z),T.Logs);
        }
      }
      if(near)for (const x of [-.32,.29])for(const s of [-1,1]){
        put(cyl(.021,.021,.77,x,.331,s*.244,5,-s*.59),T.Rope);
      }
    } else if(kind==="palisades"){
      for(let i=0;i<9;i++){
        const x=(i-4)*.23,z=.052*Math.sin(i*2.7),h=.925+.158*Math.cos(i*1.6)+.069*Math.sin(i*2.11);
        const n=near?7:4;
        put(cyl(.102,.12,h,x,h*.49,z,n),T.Timber,i%2?0xb79974:0xe1b690);
        const cap=.123+.047*Math.cos(i*.76);
        put(cyl(.026+.017*Math.sin(i),.102,cap,x,h*.99+cap*.5,z,n),T.Logs,0xd1ae86);
        if(near&&i%2===0)put(cyl(.126,.126,.069,x,h*.79,z,n),T.Rope);
      }
      for(const h of [.19,.61])put(cyl(.051,.061,2.24,0,h,.134,5,0,Math.PI/2));
    } else if(kind==="hideRacks"){
      for(const x of [-.735,.735]) {
        put(cyl(.049,.064,1.58,x,.755,0,6));
        for(const y of [.27,1.3]) put(cyl(.097,.097,.083,x,y,0,6),T.Rope);
      }
      for(const h of [.27,1.3])put(cyl(.062,.063,1.83,0,h,-.068,6,0,Math.PI/2));
      put(box(1.17,.82,.055,0,.79,0),T.StretchedHide,0xc89059);
      for(const x of [-.648,.648]) for(const y of [.45,.78,1.11]) put(box(.18,.038,.03,x,y,0),T.Rope);
    } else {
      // Stored supplies look different from a working quarry. Keep a low
      // slatted bin, freshly split blocks and a pair of earthen vessels.
      const n=near?10:6;
      for(const s of [-1,1]){
        for(const y of [.108,.265])put(box(1.02,.134,.054,.09,y,s*.304),T.Timber,0xc59d79);
        put(box(.055,.31,.581,.09+s*.476,.158,0),T.Timber,0xb69976);
        if(near)for(const edge of [-1,1]){
          put(cyl(.043,.056,.412,.09+s*.425,.202,edge*.344,5),T.Timber,0x9f846e);
          put(cyl(.051,.052,.054,.09+s*.425,.286,edge*.344,5),T.Rope);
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
        put(cyl(r,r*.58,r*1.35,x,.65*r,z,n),T.Daub,clay);
        put(cyl(r*.47,r,r*.49,x,r*1.54,z,n),T.Daub,clay);
        put(cyl(r*.52,r*.46,r*.28,x,r*1.91,z,n),T.Daub,clay);
        put(new THREE.CircleGeometry(r*.39,n).rotateX(-Math.PI/2).translate(x,r*2.06,z),T.Char);
        if(near)put(cyl(r*.995,r,r*.12,x,r*1.28,z,n),T.Rope,0xb38762);
      }
    }
    return parts;
  },1.65,1.2,T.Timber);
}
