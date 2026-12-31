/**
 * The six building traditions in the registry have stone-age roots. All
 * the crests use the ordinary atlas and get merged into the roof mesh.
 * Positions are in tiles, relative to the lodge doorway facing +Z.
 */
import * as THREE from "three";
import type { ArchitectureSetId } from "../types";
import { Age1AtlasTile as T } from "./atlas";
import { bentPole, sheet, skullMask } from "./lodgeJoinery";
import { box, cyl, type Age1Detail, type Age1Part } from "./geometry";

type Point = [number, number, number];
type Roof = readonly [number, number][];
interface Tradition {
  wall: T;
  thatch: number;
  frames: number;
  lining: number;
  ribs: number;
  hall: Roof;
  hut: Roof;
  /** Height of the tied rafters where the smoke leaves the roof. */
  vent: number;
}

export const HOMELAND: Readonly<Record<ArchitectureSetId, Tradition>> = {
  "Hearth-Timber": {
    wall: T.Hide, thatch: 0xa89472, frames: 0xb9a792, lining: 0xc6b9a2, ribs: 11,
    hall: [[2.142,1.365],[1.76,2.095],[1.14,2.756],[.505,3.187],[.192,3.30]],
    hut: [[1.166,.939],[.883,1.231],[.526,1.572],[.162,1.846]], vent: 3.41,
  },
  "Obsidian-Industrial": {
    wall: T.Stone, thatch: 0x555865, frames: 0x876f63, lining: 0xb4bdc6, ribs: 8,
    hall: [[2.152,1.40],[2.014,2.044],[1.56,2.32],[.851,2.842],[.23,2.947]],
    hut: [[1.17,.906],[.935,1.161],[.608,1.442],[.193,1.735]], vent: 3.08,
  },
  "Steppe-Nomad": {
    wall: T.StretchedHide, thatch: 0xfbe2c6, frames: 0xcfaf82, lining: 0xf4ddc4, ribs: 8,
    hall: [[2.17,1.484],[1.76,1.972],[1.125,2.285],[.56,2.55],[.265,2.84]],
    hut: [[1.137,.935],[1.097,1.188],[.68,1.385],[.236,1.548]], vent: 2.94,
  },
  "Ashlar-Imperial": {
    wall: T.Daub, thatch: 0xffc465, frames: 0x9c5e40, lining: 0xfff1cc, ribs: 12,
    hall: [[2.174,1.37],[1.701,2.021],[1.094,2.883],[.547,3.684],[.268,3.811]],
    hut: [[1.135,.91],[.921,1.135],[.539,1.57],[.177,2.038]], vent: 3.91,
  },
  "Maritime-Brass": {
    wall: T.Timber, thatch: 0xbd905e, frames: 0x746556, lining: 0xb08b78, ribs: 10,
    hall: [[2.179,1.322],[1.702,1.939],[1.04,2.67],[.478,3.377],[.206,3.47]],
    hut: [[1.22,.866],[.913,1.213],[.532,1.52],[.196,1.84]], vent: 3.58,
  },
  "Luminous-Cyber": {
    wall: T.PlasterBand, thatch: 0xc9d2b3, frames: 0x736d68, lining: 0xd7dedd, ribs: 6,
    hall: [[2.169,1.355],[1.565,1.942],[.915,2.65],[.484,3.199],[.207,3.654]],
    hut: [[1.174,.865],[.825,1.162],[.489,1.594],[.174,2.057]], vent: 3.767,
  },
};

const axis = new THREE.Vector3(0,1,0);
const {PI,sin,cos} = Math;

/** Cut bone, wicker, slate, knotted cords and fired clay. No metal or glass. */
export function addCrest(
  parts: Age1Part[], region: ArchitectureSetId, detail: Age1Detail, hall: boolean,
): void {
  const close=detail==="close";
  const craft=HOMELAND[region];
  const ivory=0xfff0cc, ochre=0xffac49, bark=0x8e7250, clay=0xca673b;
  const peak=hall?craft.vent:craft.hut[3]![1]+.045;
  const n=close?6:4;
  function spar(a:Point,b:Point,r:number,end:number,color=ivory,tile=T.Daub) {
    const dir=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const g=new THREE.CylinderGeometry(end,r,dir.length(),n,1,true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(axis,dir.normalize()));
    parts.push({geometry:g.translate((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2),tile,color});
  }
  function disk(x:number,y:number,z:number,r:number,color:number,tile=T.Daub) {
    parts.push({geometry:cyl(r,r*1.04,.071,x,y,z,r<.05?5:r<.12?6:close?10:7,PI/2),tile,color});
  }
  function band(y:number,r:number,h:number,tile:T,color:number,team=false) {
    const gap=region==="Steppe-Nomad"?(hall?.391:.347):0;
    const g=new THREE.CylinderGeometry(r*.982,r,h,hall?24:16,1,true,gap,2*PI-2*gap).translate(0,y,0);
    parts.push({geometry:g,tile,color,team});
  }
  function vane(x:number,y:number,z:number,w:number,h:number,s:number) {
    const points=[x,y,z, x+s*w,y-.08,z+.055, x,y-h,z-.035];
    const g = new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
    g.setAttribute("uv",new THREE.Float32BufferAttribute([0,1,1,.72,0,0],2));
    g.setIndex([0,1,2,2,1,0]);
    g.setAttribute("normal",new THREE.Float32BufferAttribute([0,.5,1,0,.4,1,0,.2,1],3));
    parts.push({geometry:g,tile:T.Cloth,team:true});
  }
  if(hall) {
    // A shadowed crossbar and the two bindings on the gable. These are
    // real cylinders so the crown still reads from the other side.
    spar([-.47,1.866,2.51],[.47,1.866,2.51],.054,.05,bark,T.Timber);
    for(const s of [-1,1]) {
      spar([.48*s,1.857,2.515],[.36*s,1.855,2.515],.064,.06,ochre,T.Rope);
    }
  }
  switch(region) {
    case "Hearth-Timber": {
      if (!hall) return;
      // One carved brow and two gently unequal pairs of swept tines.
      // A dark socket and a split nasal opening read at playing distance.
      const bone = (geometry: THREE.BufferGeometry) => parts.push({geometry,tile:T.Daub,color:ivory});
      for(const s of [-1,1]) {
        const rise=.031*s;
        bone(bentPole([
          [s*.114,2.04,2.482,.115], [s*.39,2.163,2.539,.095],
          [s*.579,2.372,2.532,.073], [s*.608,2.645,2.476,.043],
          [s*.522,2.852+rise,2.433,.006],
        ],close?6:4));
        bone(bentPole([
          [s*.142,2.056,2.448,.091], [s*.515,2.016,2.484,.071],
          [s*.786,2.126,2.428,.048], [s*.936,2.37-rise,2.413,.006],
        ],close?5:3));
      }
      const [face,insets]=skullMask(close);
      bone(face);
      parts.push({geometry:insets,tile:T.Char,color:0xa38664});
      break;
    }
    case "Obsidian-Industrial": {
      const blocks=hall?12:7;
      for(let i=0;i<blocks;i++){
        const a=i/blocks*PI*2,r=hall?.543:.277;
        parts.push({geometry:box(hall?.251:.163,(hall?.336:.192)*(1+.27*sin(i*8)),.151,
          r*sin(a),peak-(hall?.176:.117),r*cos(a),.12,a,.097*sin(i)),tile:T.Stone,color:0x939698});
      }
      if(hall)for(const s of [-1,1]){
        spar([s*1.994,-.024,1.132],[s*1.75,2.238,1.049],.271,.183,0x95969f,T.Stone);
        spar([s*1.752,2.235,1.049],[s*1.61,2.491,1.047],.188,.034,0x93929a,T.Stone);
        spar([s*.892,-.021,2.548],[s*1.037,1.661,2.661],.184,.10,0x726980,T.Stone);
        spar([s*1.037,1.661,2.661],[s*.73,2.363,2.67],.105,.004);
      }
      break;
    }
    case "Ashlar-Imperial": {
      band(peak-.081,hall?.39:.234,.179,T.Daub,clay);
      const cy=hall?2.384:1.074,cz=hall?2.68:1.13;
      const r=hall?.197:.117;
      disk(0,cy,cz,r*1.16,clay);
      disk(0,cy,cz+.045,r,ochre);
      if(hall){
        for(let i=0;i<10;i++){
          const a=PI*i*.2,extent=i%2?.334:.424;
          spar([.194*sin(a),cy+.194*cos(a),cz],[extent*sin(a),cy+extent*cos(a),cz-.047],.043,.005,ochre);
        }
        for(const s of [-1,1]){
          spar([s*.501,1.583,2.377],[s*1.227,1.689,2.398],.065,.043,bark,T.Timber);
          spar([s*1.16,1.672,2.398],[s*1.16,2.218,2.398],.033,.02,bark,T.Timber);
          disk(s*1.16,2.19,2.397,.103,ochre);
        }
      }
      break;
    }
    case "Steppe-Nomad": {
      band(hall?1.563:.969,hall?2.036:1.067,hall?.2:.124,T.Cloth,0xffffff,true);
      band(hall?1.446:.889,hall?2.059:1.084,.054,T.Rope,0xffcb71);
      for(const s of [-1,1]) {
        const a=hall?.736:.27;
        spar([-a*s,peak-.521,0],[a*s,peak+.416,0],.066,.032,bark,T.Timber);
        vane(a*s,peak+.4,.018,.45,hall?.278:.184,s);
      }
      break;
    }
    case "Maritime-Brass": {
      // Three shields follow the hull on each side. Each radial strip
      // covers only the exposed part of the face, with no stacked discs.
      if(hall)for(const s of [-1,1])for(let i=0;i<3;i++){
        const a=s*(.987+.291*i),y=.932+.04*sin(i*3.61), n=close?10:7;
        const strip=(outer:number,inner:number,z:number,Z:number,tile:T,color:number)=>{
          const xyz:number[]=[],uv:number[]=[],faces:number[]=[];
          if(!inner){xyz.push(0,0,Z);uv.push(.5,.5);}
          for(let j=0;j<n;j++){
            const x=cos(j*2*PI/n),t=sin(j*2*PI/n);
            xyz.push(x*outer,t*outer,z);
            uv.push(.5+x*.5,.5+t*.5);
            if(inner){
              const k=j*2,next=(j+1)%n*2;
              xyz.push(x*inner,t*inner,Z);
              uv.push(.5+x*.5*inner/outer,.5+t*.5*inner/outer);
              faces.push(k,next,k+1, k+1,next,next+1);
            }else faces.push(0,j+1,(j+1)%n+1);
          }
          parts.push({geometry:sheet(xyz,uv,faces).translate(0,y,2.114).rotateY(a),tile,color});
        };
        strip(.308,.256,-.079,.057,T.Timber,0xaf7854);
        strip(.256,.091,.057,.095,T.StretchedHide,0x73beba);
        strip(.091,0,.095,.159,T.Daub,ochre);
      }
      // Paired upturned wooden prows like those of a river canoe.
      const k=hall?1:.56;
      for(const s of [-1,1]){
        spar([.083*s,peak-.01,0],[s*.911*k,peak-.156*k,0],.107*k,.131*k,bark,T.Timber);
        spar([s*.89*k,peak-.16*k,0],[s*1.241*k,peak+.343*k,0],.128*k,.083*k,bark,T.Timber);
        spar([s*1.241*k,peak+.343*k,0],[s*1.012*k,peak+.57*k,0],.09*k,.023*k,ochre,T.Rope);
        if(hall)disk(s*1.219,peak+.324,.073,.06,ivory);
      }
      break;
    }
    case "Luminous-Cyber": {
      // The late star motifs begin as a fan of pale, knapped stones.
      const k=hall?1:.54;
      for(let i=0;i<6;i++){
        const a=i*PI/3;
        spar([sin(a)*.37*k,peak-.189*k,cos(a)*.37*k],
          [sin(a)*.483*k,peak+.594*k,cos(a)*.483*k],.121*k,.004,0xf1fffa,T.Stone);
      }
      if(hall){
        const g=new THREE.OctahedronGeometry(.181).scale(1,1.7,.45).translate(0,2.07,2.633);
        parts.push({geometry:g,tile:T.Daub,color:0x90d4cc});
      }
      break;
    }
  }
}

/** Workshop roofs, timber and hides follow the local material palette. */
export function regionalMaterials(parts:Age1Part[], region:ArchitectureSetId):Age1Part[]{
  if(region==="Hearth-Timber")return parts;
  const colors=HOMELAND[region];
  for(const p of parts){
    if (p.team) continue;
    if(p.tile===T.Thatch){
      p.color=colors.thatch;
      if(region==="Steppe-Nomad")p.tile=T.StretchedHide;
    }else if(p.tile===T.Timber)p.color=colors.frames;
    else if(p.tile===T.Hide||p.tile===T.Daub)p.color=colors.lining;
  }
  return parts;
}
