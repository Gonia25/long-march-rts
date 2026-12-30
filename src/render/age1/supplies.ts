import * as THREE from "three";
import { Age1AtlasTile as T } from "./atlas";
import { box, cyl, kitFromBuilders, type Age1Part } from "./geometry";
import type { MeshKit } from "../meshes";

function stone(i: number, x: number, y: number, z: number, r: number, color: number, detailed: boolean): Age1Part {
  const g = detailed ? new THREE.IcosahedronGeometry(r,0) : new THREE.OctahedronGeometry(r,0);
  g.rotateX(.41+i*2.7).rotateY(2.4*i).scale(1.13,.77+.18*Math.sin(i),1).translate(x,y,z);
  return {geometry:g, tile:T.Stone, color};
}

function gatheringSite(id:string, near:boolean) {
  const pieces:Age1Part[]=[];
  if (id === "water" || id === "food") {
    const water=id==="water";
    const sides=near?10:7;
    // Open staved bucket with binding, hoop handle and a small fieldstone apron.
    const tub=new THREE.CylinderGeometry(.247,.203,.362,sides,1,true);
    pieces.push({geometry:tub.translate(0,.177,0),tile:water?T.Daub:T.Rope});
    for(const [y,r] of [[.055,.221],[.329,.253]] as const) {
      pieces.push({geometry:new THREE.CylinderGeometry(r,r-.005,.048,sides,1,true).translate(0,y,0),tile:T.Rope});
    }
    const fill=new THREE.CircleGeometry(.209,sides).rotateX(-Math.PI/2).translate(0,.348,0);
    pieces.push({geometry:new THREE.RingGeometry(.207,.249,sides).rotateX(-Math.PI/2).translate(0,.358,0),tile:T.Logs});
    pieces.push({geometry:fill,tile:T.Stone,color:water?0x038cff:0x9f3020});
    if (water) {
      if(near) pieces.push({geometry:new THREE.TorusGeometry(.242,.018,3,9,Math.PI).translate(0,.332,0),tile:T.Rope});
      for(let i=0;i<5;i++){
        const a=i*.83;
        pieces.push(stone(i,.348*Math.sin(a),.04,.341*Math.cos(a),.138+.044*Math.cos(3*a),0xaca599,near));
      }
    } else {
      for(let i=0;i<(near?8:4);i++){
        const a=i*2.4,r=i*.026;
        pieces.push(stone(i,r*Math.sin(a),.44-.012*i,r*Math.cos(a),.085,i%2?0xff190c:0xed3a19,false));
      }
    }
  } else {
    const mineral = id==="gold"?0xffb716:id==="copper"?0xff5e1c:0xf1efe4;
    for(let i=0;i<(near?9:6);i++){
      const a=i*2.4,r=.056*i;
      const s=.351-r*.48;
      const x=r*Math.sin(a),z=r*Math.cos(a),y=.286-r*.56;
      pieces.push(stone(i,x,y,z,s,i%2?0xada597:0x80796d,near && i<5));
      if(i<4) pieces.push(stone(i+3,x+.062,y+s*.68,z+.056,s*.54,mineral,near));
    }
  }
  return pieces;
}

export function supplyKit(id:string):MeshKit|undefined {
  return ["water","food","copper","stone","gold"].includes(id)
    ? kitFromBuilders(d=>gatheringSite(id,d==="close"),1,.8,T.Stone) : undefined;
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
        const x=(i-4)*.23,z=.039*Math.sin(i*2.7),h=.89+.14*Math.cos(i*1.6);
        const n=near?7:4;
        put(cyl(.102,.12,h,x,h*.49,z,n),T.Timber,i%2?0xb79974:0xe1b690);
        put(cyl(.011,.102,.202,x,h*.99+.101,z,n),T.Logs);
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
    } else return gatheringSite("stone",near);
    return parts;
  },1.65,1.2,T.Timber);
}
