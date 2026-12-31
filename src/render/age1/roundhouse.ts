/** Each building is a real 3D mesh, merged in one draw per building type.
 * The reed bundles, lashings and split oak live on one material sheet. */
import * as THREE from "three";
import { Age1AtlasTile as T } from "./atlas";
import { box, cutFace, type Age1Detail, type Age1Part } from "./geometry";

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
  const count = hall ? (close ? 24 : 13) : (close ? 16 : 10);
  const add = (geometry: THREE.BufferGeometry, tile: T, color = 0xffffff, team = false) => {
    parts.push({ geometry, tile, color, team });
  };

  function beam(a: Point, b: Point, r: number, end = r * .88, tile = T.Timber, color = 0xe4ddca, capped = false) {
    const dir = new THREE.Vector3(b[0]-a[0], b[1]-a[1], b[2]-a[2]);
    const q = new THREE.Quaternion().setFromUnitVectors(up,dir.clone().normalize());
    const sides = close ? (r > .08 ? 5 : r > .053 ? 4 : 3) : (r > .08 ? 4 : 3);
    const g = new THREE.CylinderGeometry(end, r, dir.length(), sides, 1, true);
    g.applyQuaternion(q).translate((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
    add(g,tile,color);
    if(capped) {
      add(cutFace(end,sides).applyQuaternion(q).translate(...b),T.Logs);
    }
  }

  // Each reed course has a separate hem and a slightly uneven silhouette.
  function skin(base: Ring, top: Ring, tile: T, repeat: number, gap = 0, tint = 0xffffff, rough = 0, team = false) {
    const v: number[] = [], uv: number[] = [], idx: number[] = [];
    const segments = base[0]<.4 ? (close?10:6) : count;
    const strips = Math.ceil(segments/repeat);
    for(let run=0;run<repeat;run++) {
      for(let i=0;i<=strips;i++){
        const start = v.length/3, u=i/strips;
        const angle=gap+(tau-2*gap)*(run+u)/repeat;
        const f = sin(5*angle+.1)*.45 + cos(11*angle)*.18 + sin(3*angle)*.41;
        const h = sin(angle*9+base[1]*3.7)*.51 + cos(angle*16)*.45;
        v.push(...around(base[0]+f*rough,base[1]+rough*h,angle));
        v.push(...around(top[0]+f*rough*.52,top[1]+h*rough*.45,angle));
        uv.push(u,0,u,1);
        if(i!==strips) idx.push(start,start+2,start+1,start+2,start+3,start+1);
      }
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(v,3));
    g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
    g.setIndex(idx);g.computeVertexNormals();
    add(g,tile,tint,team);
  }

  function rock(x:number,y:number,z:number,r:number,i:number) {
    const g = close && r > .175 ? new THREE.IcosahedronGeometry(r,0) : new THREE.OctahedronGeometry(r*1.12);
    g.scale(1.13,.77+.15*sin(i),.84).rotateZ(.27*cos(i*19)).rotateY(i*2.39).translate(x,y,z);
    add(g,T.Stone,[0xddd5bb,0x948f88,0xb1b1b8,0xf5ebca,0x989685][i%5]);
  }

  // The lower course hangs proud of its supporting rafters. Set the upper
  // edge right under the next course, leaving a small projecting shadow lip.
  // The same drape function follows the circumference across the UV seam.
  function reeds(i: number, bottom: Ring, top: Ring) {
    const [r, y] = bottom, [R, Y] = top;
    const repeat = hall ? [5,4,3,2][i]! : [3,2,1][i]!;
    const strips = hall ? (close ? 10 : 6) : Math.max(12/repeat, close ? 9 : 5);
    const steps = repeat * strips;
    const fringe = !tent && (close || i === 0);
    const variation = (hall ? .073 : .043) * (tent ? .46 : 1);
    const lip = (hall ? .095 : .063) * (tent ? .51 : 1);
    const v: number[] = [], uv: number[] = [], faces: number[] = [];
    for (let section = 0; section < repeat; ++section) {
      for (let k = 0; k <= strips; ++k) {
        const j = k + section*strips;
        const a = tau * j / steps;
        const h = variation * (.61*sin(7*a+y*3.7) + .37*cos(17*a) + .3*sin(13*a+i));
        const fold = variation * (.42*sin(5*a+.1) + .33*cos(11*a) + .41*sin(3*a));
        const drape = lip * (.85 + .28*sin(19*a+i*1.2));
        const radius = r + drape + fold;
        const start = v.length/3;
        const u = k/strips;
        v.push(...around(radius, y+h, a), ...around(R+fold*.37, Y+(hall?.126:.094), a+.009*sin(5*a)));
        uv.push(u, 0, u, 1);
        if (k !== strips) faces.push(start,start+2,start+1, start+2,start+3,start+1);
      }
    }
    // Broad hanging bundles break the repeated horizontal silhouette at
    // strategic distance. At close zoom a thinner lock projects between them.
    if (fringe) {
      const bins = (close ? (i === 0 ? 3 : 2) : 1)*steps;
      for (let j = 0; j < bins; j++) {
        const p = j * steps/bins;
        const strip = Math.floor(p);
        const a = strip + Math.floor(strip/strips);
        const t = p - strip;
        const x = v[a*6]!*(1-t)+v[a*6+6]!*t;
        const z = v[a*6+2]!*(1-t)+v[a*6+8]!*t;
        const y = v[a*6+1]!*(1-t)+v[a*6+7]!*t;
        const angle = tau*j/bins;
        const half = (.69+.16*cos(j*5.17)) * tau/bins;
        const length = (hall ? .148 : .095)*(.87+.39*sin(j*8.11)+.21*cos(j*2.9));
        const lead = .22*half*sin(j*1.81);
        const radius = Math.hypot(x,z);
        const root = radius-.103;
        const n = v.length/3;
        v.push(...around(radius+length*.49,y-length,angle+lead),
          ...around(root,y+.048,angle+half), ...around(root,y+.048,angle-half));
        faces.push(n,n+1,n+2);
        const u = (j%11+.5)/11;
        uv.push(u,.014,u+.021,.273,u-.021,.273);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(v,3));
    g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
    g.setIndex(faces);
    g.computeVertexNormals();
    add(g,tent ? T.StretchedHide : T.Thatch,local.thatch);
  }

  // Wind moves the lower tips of these pennants in the shared shader. Copy
  // the local emblem on every face of the lodge, so it survives a camera turn.
  function standard(x: number, z: number, y: number, yaw: number, main: boolean) {
    const w = main ? .635 : .521, h = main ? 1.06 : .798;
    const nx = close && main ? 6 : 4, ny = close ? (main ? 6 : 4) : 2;
    const cloth = new THREE.PlaneGeometry(w,h,nx,ny);
    const p = cloth.getAttribute("position"), uv = cloth.getAttribute("uv");
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i), v = uv.getY(i), loose = 1-v;
      const bite = Math.max(0,1-Math.abs(u-.5)*5.1)*.174;
      p.setXYZ(i,p.getX(i)+loose*.041,p.getY(i)+(v===0 ? bite : 0),loose*.084+.046*cos(u*10+v*.75));
    }
    cloth.computeVertexNormals();
    cloth.rotateY(yaw).translate(x,y-h*.5,z);
    add(cloth,T.Banner,0xffffff,true);
    const edge = (side: number): Point => [x+side*w*.62*cos(yaw), y+.023, z-side*w*.62*sin(yaw)];
    beam(edge(-1), edge(1), .036,.034,T.Timber,0xcaa777,true);
  }

  const gap = hall ? .425 : .347;
  const wall = hall ? 1.87 : 1.034;
  const eave = hall ? 1.49 : .94;
  skin([wall*1.046,.01],[wall*.94,eave+.14],local.wall,hall?6:3,gap,local.lining,.042);
  skin([wall*1.055,.006],[wall*1.036,hall?.42:.248],region==="Obsidian-Industrial"?T.Stone:T.PlasterBand,hall?7:4,gap,local.lining,.034);
  const posts = hall ? 12 : (close ? 8 : 5);
  for(let i=0;i<=posts;i++) {
    const a=gap+(tau-2*gap)*i/posts;
    const p=around(wall*1.094,.019,a), q=around(wall*.978,eave+.006,a);
    beam(p,q,hall?.113:.065, hall?.081:.046,T.Timber,local.frames);
    if(close && i%2===0) {
      const r=hall?.113:.068;
      beam(around(wall*1.009,eave*.70,a),around(wall*1.002,eave*.78,a),r,r,T.Rope);
    }
  }
  const stones = hall ? (close?17:9) : (close?8:4);
  for(let i=0;i<stones;i++) {
    const a=gap+(tau-2*gap)*(i+.5)/stones;
    const r=(hall?.274:.153)*(1+.29*sin(i*7.9));
    const [x,,z]=around(wall*1.07,0,a);
    rock(x,r*.51,z,r,i);
  }

  const layers = hall?local.hall:local.hut;
  const vent = local.vent - 3.41;
  const bind = local.hut[3]![1]-1.787;
  for(let i=0;i<layers.length-1;i++) {
    const [r,y]=layers[i]!;
    reeds(i,layers[i]!,layers[i+1]!);
    if (i===0) skin([r-.121,y-.094],[r+.044,y+.039],T.Timber,4,0,0x725641,.037);
    if(region==="Ashlar-Imperial" && i===1){
      skin([r+.113,y+.008],[r+.002,y+.164],T.Daub,6,0,0xdf7039,.024);
    }
    if(region==="Luminous-Cyber" && i>0){
      skin([r+.119,y-.048],[r+.036,y+.087],T.Stone,7,0,0x94dacf,.022);
    }
  }
  if(hall) {
    // Raised coppice ribs taper toward the smoke vent. Only the outer
    // span needs a cut end. Intermediate sections meet behind each step.
    const spars=close?local.ribs:Math.min(7,local.ribs);
    for(let i=1;i<spars;i++) {
      const a=i*tau/spars;
      for(let j=0;j<(close?3:2);j++) {
        const [r,y]=layers[j]!,[R,Y]=layers[j+1]!;
        const tip=around(r+.131,y+.006,a), base=around(R+.072,Y+.136,a);
        beam(base,tip,.037,.053,T.Timber,local.frames,j===0);
        if(close && j===0) {
          beam(around(r+.121,y-.023,a),around(r+.086,y+.079,a),.067,.064,T.Rope);
        }
      }
    }
    skin([.349,3.21+vent],[.216,3.41+vent],T.Stone,2,0,0x635e58,.03);
    add(cutFace(.23,8).translate(0,3.403+vent,0),T.Char);
    for(let i=0;i<(close?6:4);i++) {
      const a=i*tau/(close?6:4);
      beam(around(.45,3.17+vent,a),around(.235,3.59+vent+.065*sin(5*i),a+.88),.058,.044,T.Timber,0x887969,true);
    }
    skin([.278,3.34+vent],[.251,3.46+vent],T.Rope,4,0,0xc4a882);
    for (const side of [-1,1]) {
      const a = side*1.53;
      const [x,,z] = around(2.134,1.39,a);
      standard(x,z,1.36,a,false);
      if (close) {
        const rear = side*2.59;
        const [x,,z] = around(2.122,1.32,rear);
        standard(x,z,1.32,rear,false);
      }
    }
  } else {
    const ties = close ? 9 : 6;
    add(new THREE.CylinderGeometry(.112,.301,.153,ties,1,true).translate(0,1.836+bind,0),T.Timber,0x786345);
    add(cutFace(.112,ties).translate(0,1.9125+bind,0),T.Timber,0x786345);
    for(let i=0;i<(close?5:3);i++) {
      const a=i*tau/(close?5:3);
      beam(around(.374,1.687+bind,a),around(.159,1.93+bind+.056*sin(i*2),a+.52),.038,.026,T.Timber,0x8b775d);
    }
    skin([.243,1.829+bind],[.179,1.912+bind],T.Rope,2);
  }

  addCrest(parts,region,detail,hall);
  if(!hall) {
    // A deep opening, with a rolled split-hide door drawn to one side and
    // a timber threshold. The dark back and soffit close the view across
    // the hut from any yaw without needing a full second interior skin.
    add(new THREE.PlaneGeometry(.826,.958).translate(0,.487,.789),T.Char,0x573123);
    add(new THREE.PlaneGeometry(.784,.521).rotateX(-PI/2).translate(0,.079,.991),T.Timber,0x725338);
    add(new THREE.PlaneGeometry(.802,.255).translate(0,.927,1.105),T.Timber,0x654124);
    add(box(.816,.087,.206,0,.069,1.18,.018,.014),T.Stone,0xe1cda7);
    add(new THREE.PlaneGeometry(.162,.761).rotateY(.26).rotateZ(.058).translate(.232,.445,1.011),T.Timber,0xab7651);
    if (close) {
      beam([.182,.021,1.041],[.154,.805,1.024],.061,.035,T.StretchedHide,0xc6ab83);
      beam([.173,.398,1.041],[.18,.446,1.04],.065,.061,T.Rope);
    }
    for(const s of [-1,1]) {
      // Both faces of the reveal are visible, the ends enter the posts.
      for(const side of [-1,1]) {
        const cheek = new THREE.PlaneGeometry(.467,.924);
        add(cheek.rotateY(side*PI/2+s*.111).translate(.347*s+.035*side,.46,.962),T.Timber,0x6b4530);
      }
      beam([.41*s,.03,1.184],[.307*s,.914,1.116],.081,.065,T.Timber,0xb79c77,true);
      if(close)beam([.332*s,.681,1.142],[.322*s,.774,1.132],.081,.08,T.Rope);
      // Short lengths of dyed wool flank the opening and are visible at
      // a glance without covering the lower roof with a band of colour.
      for (const angle of [s*.652,s*2.21]) {
        const [x,,z] = around(1.11,0,angle);
        const cloth = new THREE.PlaneGeometry(.348,.487,close?4:2,close?2:1);
        const p = cloth.getAttribute("position");
        for (let i=0;i<p.count;i++) {
          const u = p.getX(i), v = p.getY(i);
          p.setXYZ(i,u,v + (v<-.2 && Math.abs(u)<.01 ? .087 : 0),-.126*v+.034*cos(u*17.));
        }
        cloth.computeVertexNormals();
        add(cloth.rotateY(angle).translate(x,.562,z),T.Cloth,0xffffff,true);
      }
    }
    beam([-.441,.813,1.14],[.442,.828,1.144],.079,.07,T.Timber,0xd1af82,true);
    return parts;
  }

  // Stone steps and an open, firelit alcove beneath the gabled canopy.
  add(box(1.60,1.82,.20,0,.94,1.18),T.Char);
  // A ribbed firelit passage grounds the fire pit under the projecting porch.
  if (close) for(let i=-2;i<=2;i++) {
    beam([i*.284,.068,1.31],[i*.284,1.512,1.283],.119,.127,T.Timber,0x372319);
  }
  for(const z of (close ? [1.672,2.284] : [2.284])){
    beam([-.77,1.468,z],[.77,1.468,z],.05,.05,T.Timber,0x806344);
    for(const s of [-1,1]){
      beam([.78*s,.015,z],[.70*s,1.48,z],.068,.064,T.Timber,0x7b5541);
    }
  }
  add(box(1.78,.115,1.28,0,.092,1.88),T.Char,0x473526);
  add(box(1.652,.094,.394,0,.047,2.48),T.Dirt,0x746044);
  for(const s of [-1,1]) {
    add(box(.177,1.48,1.26,.832*s,.768,1.781),T.Timber,0x996c49);
    for(let i=0;i<(close?4:2);i++){
      const x=(.916+i*.173)*s,z=2.31-i*.152;
      rock(x,.125,z,.205+i*.007,i+1);
      if(close)rock(x,.35,z-.022,.152,i+2);
    }
    if(close) {
      // Rough stone edge under the entrance posts.
      for(let j=0;j<3;j++)rock(s*(.59+.136*j),.051,2.68-.103*j,.091,j);
    }
    const ridge:Point=[0,2.47,1.17], nose:Point=[0,2.36,2.55];
    const corner:Point=[1.11*s,1.415,2.55], rear:Point=[1.11*s,1.62,1.17];
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute([...ridge,...nose,...corner,...rear],3));
    g.setAttribute("uv",new THREE.Float32BufferAttribute([0,1,1,1,1,0,0,0],2));
    g.setIndex(s>0?[0,1,2,0,2,3]:[0,2,1,0,3,2]);g.computeVertexNormals();
    add(g,tent?T.StretchedHide:T.Thatch,local.thatch);
    for(let j=0;j<(close?3:1);j++){
      const z=2.57-j*.471;
      beam([0,2.39+(2.57-z)*.08,z],[1.127*s,1.402+(2.57-z)*.132,z],.035,.04,T.Timber,0x9b8272,true);
    }
    beam([.875*s,.014,2.521],[.678*s,1.642,2.491],.144,.125,T.Timber,0xb49779,true);
    beam([.689*s,1.602,2.524],[.477*s,1.863,2.52],.133,.081,T.Timber,0xc29d76);
    beam([.93*s,1.398,2.45],[.42*s,1.843,2.43],.052,.049,T.Timber);
    beam([-.12*s,2.493,2.55],[1.179*s,1.386,2.55],.089,.087,T.Timber,0xb4ae92,true);
    beam([1.052*s,1.458,1.29],[1.116*s,1.447,2.642],.095,.087,T.Timber,0xa7957a,true);
    for(const j of [0,1]){
      const x=(j?.753:.826)*s,y=j?1.376:.455;
      beam([x,y,2.476],[x-.015*s,y+.139,2.473],.124,.122,T.Rope);
    }
    const x=1.37*s, z=2.343, top=s<0?2.046:1.931;
    beam([x,.03,z],[x,top+.191,z],.058,.045,T.Timber,0xe7d9bb,true);
    if(close)beam([x,top+.042,z],[x,top+.135,z],.071,.07,T.Rope);
    standard(x,z+.084,top,s*.107,true);
  }
  add(box(1.62,.22,.11,0,1.564,2.384),T.Timber,0xa39380);
  for(let i=-2;i<=2;i++) {
    const h=.63-Math.abs(i)*.228;
    beam([i*.243,1.625,2.39],[i*.243,1.625+h,2.39],.143,.125,T.Timber,0x937861);
  }
  beam([0,2.504,1.03],[0,2.414,2.708],.084,.092,T.Timber,0xbcad98,true);
  beam([0,1.596,2.479],[0,2.342,2.479],.061,.076,T.Timber,0xbfb191);
  beam([0,2.307,2.596],[0,2.44,2.596],.145,.136,T.Rope);
  return parts;
}
