/** Each building is a real 3D mesh, merged in one draw per building type.
 * The reed bundles, lashings and split oak live on one material sheet. */
import * as THREE from "three";
import { Age1AtlasTile as T } from "./atlas";
import { box, cyl, type Age1Detail, type Age1Part } from "./geometry";

import { HOMELAND, addCrest } from "./traditions";
import type { ArchitectureSetId } from "../types";

type Point = [number, number, number];
type Ring = [radius: number, height: number];
const { sin, cos, PI } = Math;
const tau = 2 * PI;
const around = (r: number, y: number, a: number): Point => [r*sin(a), y, r*cos(a)];
const up = new THREE.Vector3(0,1,0);

export function roundhouse(detail: Age1Detail, hall: boolean, region: ArchitectureSetId = "Hearth-Timber"): Age1Part[] {
  const local=HOMELAND[region];
  const tent=region==="Steppe-Nomad";
  const close = detail === "close";
  const parts: Age1Part[] = [];
  const count = hall ? (close ? 40 : 24) : (close ? 24 : 16);
  const add = (geometry: THREE.BufferGeometry, tile: T, color = 0xffffff, team = false) => {
    parts.push({ geometry, tile, color, team });
  };

  function beam(a: Point, b: Point, r: number, end = r * .88, tile = T.Timber, color = 0xe4ddca, capped = false) {
    const dir = new THREE.Vector3(b[0]-a[0], b[1]-a[1], b[2]-a[2]);
    const q = new THREE.Quaternion().setFromUnitVectors(up,dir.clone().normalize());
    const sides = hall && close && r > .06 ? 7 : 5;
    const g = new THREE.CylinderGeometry(end, r, dir.length(), sides, 1, true);
    g.applyQuaternion(q).translate((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
    add(g,tile,color);
    if(capped) {
      const cap = new THREE.CircleGeometry(end, sides, Math.PI/2);
      cap.rotateX(-PI/2).applyQuaternion(q).translate(...b);
      add(cap,T.Logs);
    }
  }

  // Each reed course has a separate hem and a slightly uneven silhouette.
  function skin(base: Ring, top: Ring, tile: T, repeat: number, gap = 0, tint = 0xffffff, rough = 0, team = false) {
    const v: number[] = [], uv: number[] = [], idx: number[] = [];
    const steps = Math.ceil(count / repeat) * repeat;
    for (let i=0;i<steps;i++) {
      const start = v.length/3, a=gap+(tau-2*gap)*i/steps, b=gap+(tau-2*gap)*(i+1)/steps;
      const u = (i%(steps/repeat))/(steps/repeat);
      for (const [j, angle] of [a,b].entries()) {
        const f = sin(5*angle+.1)*.45 + cos(11*angle)*.18 + sin(3*angle)*.41;
        const h = Math.sin(angle*9+base[1]*3.7)*.51 + cos(angle*16)*.45;
        v.push(...around(base[0]+f*rough,base[1]+rough*h,angle));
        v.push(...around(top[0]+f*rough*.52,top[1]+h*rough*.45,angle));
        uv.push(u+j*repeat/steps,0,u+j*repeat/steps,1);
      }
      idx.push(start,start+2,start+1,start+2,start+3,start+1);
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(v,3));
    g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
    g.setIndex(idx);g.computeVertexNormals();
    add(g,tile,tint,team);
  }

  function rock(x:number,y:number,z:number,r:number,i:number) {
    const g = new THREE.IcosahedronGeometry(r,0);
    g.scale(1.13,.77+.15*sin(i),.84).rotateZ(.27*cos(i*19)).rotateY(i*2.39).translate(x,y,z);
    add(g,T.Stone,[0xddd5bb,0x948f88,0xb1b1b8,0xf5ebca,0x989685][i%5]);
  }

  const gap = hall ? .425 : .335;
  const wall = hall ? 1.87 : 1.034;
  const eave = hall ? 1.49 : .94;
  skin([wall*1.04,.02],[wall*.94,eave+.14],local.wall,hall?6:3,gap,local.lining,.042);
  skin([wall*1.055,.019],[wall*1.036,hall?.52:.26],region==="Obsidian-Industrial"?T.Stone:T.PlasterBand,hall?7:4,gap,local.lining,.036);
  const posts = hall ? 14 : 10;
  for(let i=0;i<=posts;i++) {
    const a=gap+(tau-2*gap)*i/posts;
    const p=around(wall*1.044,.03,a), q=around(wall*.978,eave+.006,a);
    beam(p,q,hall?.093:.047, hall?.069:.037,T.Timber,local.frames);
    if(close && (hall || i%2===0)) {
      const r=hall?.086:.052;
      beam(around(wall*.992,eave*.70,a),around(wall*.986,eave*.78,a),r,r,T.Rope);
    }
  }
  const stones = hall ? (close?28:17) : (close?12:6);
  for(let i=0;i<stones;i++) {
    const a=gap+(tau-2*gap)*(i+.5)/stones;
    const r=(hall?.235:.115)*(1+.29*sin(i*7.9));
    const [x,,z]=around(wall*1.063,0,a);
    rock(x,r*.54,z,r,i);
    if(hall && close && i%3!==0) rock(x*.994,r*1.46,z*.994,r*.64,i+3);
  }

  const layers = hall?local.hall:local.hut;
  const vent = local.vent - 3.41;
  const bind = local.hut[3]![1]-1.787;
  // Follow the slope of each roof with a braided hemp binding. Irregular
  // drape keeps a woven silhouette even on the single-piece hide coverings.
  function binding(r:number,y:number,thickness:number){
    const g = new THREE.TorusGeometry(r,thickness,4,hall?36:24).rotateX(-PI/2);
    const pos=g.getAttribute("position");
    for(let i=0;i<pos.count;i++){
      const a=Math.atan2(pos.getX(i),pos.getZ(i));
      const f=1+.016*sin(5*a+.1)+.012*cos(11*a);
      pos.setXYZ(i,pos.getX(i)*f,pos.getY(i)+y+.027*cos(7*a+.5)+.013*sin(11*a),pos.getZ(i)*f);
    }
    g.computeVertexNormals();
    add(g,T.Rope,0x705543);
  }
  if(close||hall) {
    const [r,h]=layers[1]!;
    binding(r+(hall?.094:.063),h+.019,hall?.035:.024);
  }
  for(let i=0;i<layers.length-1;i++) {
    const [r,y]=layers[i]!, [R,Y]=layers[i+1]!;
    const hem = hall ? .049 : .033;
    const cloth = !hall && i===0;
    skin([r-.04,y-.048],[r+hem,y+.022],T.Timber,4,0,0x8c7c69,.026);
    skin([r+hem,y],[R-.005,Y+.039],cloth?T.Cloth:tent?T.StretchedHide:T.Thatch,
      hall ? [5,4,3,2][i]! : [4,3,2][i]!,0,cloth?0xffffff:local.thatch,hall?.076:.049,cloth);
    if(!cloth && !tent && close) {
      // Scattered straw tips break up the hard boundary between courses.
      // Single triangles share the underlying stalk texture and material.
      const points:number[]=[], uvs:number[]=[];
      const n = Math.round(r*69);
      for(let j=0;j<n;j++){
        const a=tau*(j+.34*sin(j*44.81))/n;
        const h=sin(a*9+y*3.7)*.51 + cos(a*16)*.45;
        const f=sin(5*a+.1)*.45 + cos(11*a)*.18 + sin(3*a)*.41;
        const rough=hall?.076:.049;
        const tip=.057+.081*(1+.87*sin(j*35.2));
        const radius=r+hem+rough*f;
        const bottom=y+rough*h;
        const width=(.016+.015*(1+sin(j*3.87)))/r;
        const u=(j%11)/12;
        points.push(...around(radius+.04,bottom-tip,a),
          ...around(radius-.008,bottom+.113,a+width),
          ...around(radius-.008,bottom+.113,a-width));
        uvs.push(u+.024,.15,u+.048,.71,u,.71);
      }
      const g=new THREE.BufferGeometry();
      g.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
      g.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));
      g.computeVertexNormals();
      add(g,T.Thatch,0x89745d);
    }
    if(region==="Ashlar-Imperial" && i===1){
      skin([r+hem+.041,y+.008],[r+hem-.066,y+.192],T.Daub,6,0,0xdf7039,.024);
    }
    if(region==="Luminous-Cyber" && i>0){
      skin([r+hem+.061,y-.048],[r+hem-.032,y+.091],T.Stone,7,0,0x94dacf,.022);
    }
    if(hall || i===2) {
      skin([r+hem+.012,y+.042],[r+hem-.013,y+.096],T.Timber,4,0,0x6a604d,.014);
    }
  }
  if(hall) {
    // Radial spars follow the roof instead of running through its interior.
    const spars=close?local.ribs:Math.min(8,local.ribs);
    for(let i=0;i<spars;i++) {
      const a=i*tau/spars;
      for(let j=0;j<3;j++) {
        if(i===0&&j<2)continue;
        const [r,y]=layers[j]!,[R,Y]=layers[j+1]!;
        const tip=around(r+.104,y-.005,a), base=around(R+.056,Y+.109,a);
        beam(base,tip,.048,.057,T.Timber,local.frames,j===0);
        if(close && j===0) {
          const pin=around(r+.156,y-.146,a);
          beam(tip,pin,.072,.062,T.Timber,0x7d695b,true);
          beam(around(r+.126,y-.077,a),around(r+.093,y+.01,a),.077,.075,T.Rope);
        }
        if(close && j===1)beam(around(r+.087,y+.01,a),around(r+.038,y+.103,a),.066,.062,T.Rope);
      }
    }
    skin([.338,3.21+vent],[.23,3.41+vent],T.Stone,2,0,0x635e58,.03);
    add(cyl(.19,.21,.035,0,3.407+vent,0,10),T.Char);
    for(let i=0;i<6;i++)beam(around(.45,3.17+vent,i*PI/3),around(.235,3.67+vent,i*PI/3+.88),.058,.044,T.Timber,0x887969,true);
    skin([.262,3.34+vent],[.236,3.45+vent],T.Rope,4,0,0x999381);
  } else {
    add(cyl(.12,.222,.064,0,1.81+bind,0,10),T.Char);
    for(let i=0;i<8;i++)beam(around(.45,1.65+bind,i*PI/4),around(.056,1.86+bind,i*PI/4),.026,.018,T.Timber,0x8f8b86);
    skin([.212,1.756+bind],[.169,1.795+bind],T.Rope,2);
  }

  addCrest(parts,region,detail,hall);
  if(!hall) {
    add(box(.686,.823,.109,0,.446,.966),T.Char);
    if(close) {
      // Split-plank door, two rough rails and a hide latch.
      for(let i=-2;i<=2;i++){
        const h=.71+.023*cos(i*2.7);
        add(box(.108,h,.087,i*.113,.411,.996,0,.013*i,.007*sin(i)),T.Timber,i%2?0xcdaf90:0x9b775a);
      }
      for(const y of [.205,.619])add(box(.556,.052,.04,0,y,1.049,.017,0,.029),T.Timber,0x917456);
      add(box(.053,.151,.078,.164,.48,1.07),T.Rope,0xad8759);
    } else add(box(.558,.735,.087,0,.419,.992),T.Timber);
    add(box(.698,.077,.23,0,.08,1.09),T.Stone);
    for(const s of [-1,1]) {
      beam([.335*s,.04,1.076],[.283*s,.866,1.025],.057,.05,T.Timber,0xb4a790,true);
      if(close)beam([.289*s,.67,1.039],[.286*s,.777,1.033],.066,.062,T.Rope);
    }
    beam([-.408,.792,1.05],[.409,.80,1.054],.064,.065,T.Timber,0xd1b795,true);
    return parts;
  }

  // Stone steps and an open, firelit alcove beneath the gabled canopy.
  add(box(1.60,1.82,.20,0,.94,1.18),T.Char);
  // A ribbed firelit passage grounds the fire pit under the projecting porch.
  for(let i=-4;i<=4;i++) {
    beam([i*.168,.068,1.31],[i*.168,1.512,1.283],.091,.083,T.Timber,0x372319);
  }
  for(const z of [1.672,1.982,2.284]){
    beam([-.77,1.468,z],[.77,1.468,z],.05,.05,T.Timber,0x806344);
    for(const s of [-1,1]){
      beam([.78*s,.015,z],[.70*s,1.48,z],.068,.064,T.Timber,0x7b5541);
    }
  }
  add(box(1.78,.115,1.28,0,.092,1.88),T.Char,0x473526);
  add(box(1.652,.094,.394,0,.047,2.48),T.Dirt,0x746044);
  for(const s of [-1,1]) {
    add(box(.177,1.48,1.26,.832*s,.768,1.781),T.Timber,0x996c49);
    for(let i=0;i<5;i++){
      const x=(.916+i*.159)*s,z=2.31-i*.145;
      rock(x,.125,z,.205+i*.007,i+1);
      if(close)rock(x,.35,z-.022,.152,i+2);
    }
    if(close) {
      // Rough stone edge under the entrance posts.
      for(let j=0;j<4;j++)rock(s*(.55+.079*j),.051,2.691-.095*j,.079,j);
    }
    const ridge:Point=[0,2.47,1.17], nose:Point=[0,2.36,2.55];
    const corner:Point=[1.11*s,1.415,2.55], rear:Point=[1.11*s,1.62,1.17];
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute([...ridge,...nose,...corner,...rear],3));
    g.setAttribute("uv",new THREE.Float32BufferAttribute([0,1,1,1,1,0,0,0],2));
    g.setIndex(s>0?[0,1,2,0,2,3]:[0,2,1,0,3,2]);g.computeVertexNormals();
    add(g,tent?T.StretchedHide:T.Thatch,local.thatch);
    for(let j=0;j<(close?5:3);j++){
      const z=2.57-j*(close?.265:.41);
      beam([0,2.39+(2.57-z)*.08,z],[1.127*s,1.402+(2.57-z)*.132,z],.035,.04,T.Timber,0x9b8272,true);
    }
    beam([.897*s,.03,2.495],[.735*s,1.72,2.462],.109,.108,T.Timber,0xcac1ab,true);
    beam([.93*s,1.398,2.45],[.42*s,1.843,2.43],.052,.049,T.Timber);
    beam([-.12*s,2.493,2.55],[1.179*s,1.386,2.55],.089,.087,T.Timber,0xb4ae92,true);
    beam([1.052*s,1.458,1.29],[1.116*s,1.447,2.642],.095,.087,T.Timber,0xa7957a,true);
    for(const j of [0,1]){
      const x=(j?.753:.826)*s,y=j?1.376:.455;
      beam([x,y,2.476],[x-.015*s,y+.139,2.473],.124,.122,T.Rope);
    }
    // Deep blue forked standards on either side of the fire.
    const x=1.356*s, z=2.32, top=s<0?1.96:1.71;
    beam([x,.07,z],[x,top+.176,z],.037,.031,T.Timber,0xe7d9bb,true);
    beam([x-.31,top,z],[x+.31,top,z],.025,.028,T.Logs);
    if(close)beam([x,top+.033,z],[x,top+.141,z],.054,.05,T.Rope);
    const flag=new THREE.PlaneGeometry(.56,.93,6,9),p=flag.getAttribute("position");
    for(let i=0;i<p.count;i++){
      const a=p.getX(i),b=p.getY(i);
      p.setXYZ(i,a+.067*(.442-b),b+Math.max(0,.146-Math.abs(a))*(b<-.43?1:0),.054*cos(a*16+b*.85));
    }
    flag.computeVertexNormals();flag.translate(x,top-.46,z+.067);add(flag,T.Banner,0xffffff,true);
  }
  add(box(1.62,.22,.11,0,1.564,2.384),T.Timber,0xa39380);
  for(let i=-4;i<=4;i++) {
    const h=.68-Math.abs(i)*.146;
    beam([i*.155,1.625,2.39],[i*.155,1.625+h,2.39],.092,.083,T.Timber,0x937861);
  }
  beam([0,2.504,1.03],[0,2.414,2.708],.084,.092,T.Timber,0xbcad98,true);
  beam([0,1.596,2.479],[0,2.342,2.479],.061,.076,T.Timber,0xbfb191);
  beam([0,2.307,2.596],[0,2.44,2.596],.145,.136,T.Rope);
  return parts;
}
