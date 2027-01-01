import * as THREE from "three";
import { Age1AtlasTile as T } from "./atlas";
import { cutFace, type Age1Part } from "./geometry";

type Point = [number,number,number];
type Phase = "frame" | "roof" | "complete" | "damaged";
const {sin,cos,PI} = Math;
const vertical = new THREE.Vector3(0,1,0);
export const TIE_HEIGHT=1.237;
// Keep four distinctly hewn shoulders at every distance, with a
// steeper bevel on the high point and a skewed, blunt cut beside it.
const poles = [
  {h:1.52, cut:.244, bevel:.063, bark:0xcbb497, wood:0xb69e8b, grain:.212},
  {h:1.73, cut:.259, bevel:-.025, bark:0xb09886, wood:0xd8b997, grain:.421},
  {h:1.49, cut:.185, bevel:-.053, bark:0xeac293, wood:0xb2937d, grain:.775},
  {h:1.64, cut:.251, bevel:.014, bark:0xb69c85, wood:0xbdaa96, grain:.631},
];

/** Index a strip of paired points. Each pair goes up the face of one
 * panel, so adjoining facets can share normals along the rope and cloth. */
function strip(count:number, pair:(i:number)=>[Point,Point], back=false, v0=0, v1=1, span=1) {
  const p:number[]=[], uv:number[]=[], faces:number[]=[];
  for(let i=0;i<=count;i++){
    const [a,b]=pair(i);
    p.push(...a,...b);
    const u=.5+span*(i/count-.5);
    uv.push(u,v0,u,v1);
    const k=i*2;
    if(i)faces.push(k-2,k,k-1,k-1,k,k+1);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(p,3));
  g.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(back?faces.reverse():faces);
  return g;
}

/** Four heavy trunks per defended tile. Short domestic screens use the
 * same raised binding and cut sapwood, with a lower, looser silhouette.
 * Each intact panel runs between x=-.5 and x=.5 before fitting the seams. */
export function stockade(close:boolean, fortified:boolean, phase:Phase="complete", standard=fortified): Age1Part[] {
  const parts:Age1Part[]=[];
  const broken=phase==="damaged";
  const marked=standard && (broken || phase==="complete");
  const count=fortified?4:8, span=fortified?1:2.18;
  const step=span/count, radius=step*.554;
  const tie=fortified?TIE_HEIGHT:.71;
  const add=(geometry:THREE.BufferGeometry,tile:T,color=0xffffff,team=false)=>{
    parts.push({geometry,tile,color,team});
  };
  function spar(a:Point,b:Point,r:number,color:number,caps=0){
    const axis=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const n=close?5:3;
    const g=new THREE.CylinderGeometry(r*.89,r,axis.length(),n,1,true);
    const turn=new THREE.Quaternion().setFromUnitVectors(vertical,axis.normalize());
    g.applyQuaternion(turn);
    add(g.translate((a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5),T.Timber,color);
    if(close && caps) add(cutFace(r*.89,n).applyQuaternion(turn).translate(...b),T.Logs,0xe9cca1);
    if(close && caps===2) add(cutFace(r,n).rotateZ(PI).applyQuaternion(turn).translate(...a),T.Logs,0xe9cca1);
  }

  function stake(i:number){
    const pole=poles[(i+(marked?2:0))%4]!;
    const x=(i+.5)*step-span*.5, z=.013*sin(i*2.59);
    const split=broken && (i===1 || i===2);
    const shoulder=split?(i===1?.947:.493):fortified?pole.h:.964+.092*cos(i*4.61);
    const length=split?.132:fortified?pole.cut:.23+.046*sin(i*5.72);
    const lean=split?(i===1?.083:-.057):.025*sin(i*3.9-.68);
    const bow=split?(i===1?-.075:.146):.044*cos(i*3.48);
    const n=close || (fortified && pole===poles[1]) ? 6 : 4;
    const root:number[]=[], bodyUv:number[]=[], normal:number[]=[], sides:number[]=[];
    const cuts:number[]=[], cutUv:number[]=[], bevel:number[]=[];
    const ring:Point[]=[];
    const apex:Point=[x+lean+pole.bevel,shoulder+length,z+bow+.044*sin(i*3.97+.26)];
    // Each shoulder follows a different slant. Wrapped UVs meet at the
    // back. Adjacent logs sample different lengths and widths of grain.
    for(let j=0;j<=n;j++){
      const a=2*PI*j/n-PI, dx=sin(a), dz=cos(a);
      const width=radius*(1+.064*sin(3*a+1.96*i));
      // Keep the same silhouette and contact at both distances. The
      // hexagon's widest pair lies at sin(60°) of the circle's radius.
      const reach=dx*width*(n===6?1.155:1);
      const tip:Point=[x+lean+reach,
        shoulder+.067*sin(a+3.73*i)+.053*cos(3*a+i)+(split?.116*sin(2*a+1.4*i):0),
        z+bow+dz*width];
      root.push(x+reach*1.09,-.107,z+dz*width*1.09,...tip);
      const u=pole.grain+.401*(j/n-.5);
      bodyUv.push(u,.032+.118*(i%2),u+.021*cos(i*4),.975-.091*(i%3));
      normal.push(dx,.04,dz,dx,.013,dz);
      const k=2*j;
      if(j)sides.push(k-2,k,k-1,k-1,k,k+1);
      ring.push(tip);
    }
    const stem=new THREE.BufferGeometry();
    stem.setAttribute("position",new THREE.Float32BufferAttribute(root,3));
    stem.setAttribute("uv",new THREE.Float32BufferAttribute(bodyUv,2));
    stem.setAttribute("normal",new THREE.Float32BufferAttribute(normal,3));
    stem.setIndex(sides);
    add(stem,T.Timber,split?0x927056:pole.bark);
    // Two opposing slices share their vertices up to the axe ridge.
    for(const side of [0,n/2]){
      const start=cuts.length/3;
      cuts.push(...apex);
      cutUv.push(.715,.612);
      for(let j=0;j<=n/2;j++){
        cuts.push(...ring[(side+j+(i%2))%n]!);
        cutUv.push(.657+.132*(j*2/n),.485+.064*sin(j));
        if(j)bevel.push(start+j,start+j+1,start);
      }
    }
    const crown=new THREE.BufferGeometry();
    crown.setAttribute("position",new THREE.Float32BufferAttribute(cuts,3));
    crown.setAttribute("uv",new THREE.Float32BufferAttribute(cutUv,2));
    crown.setIndex(bevel);
    add(crown,T.Logs,pole.wood);
  }

  function binding(x:number,side:number){
    // The outer loop passes over the two continuous courses. The dark
    // underside tucks back behind the shoulder of the bound stake.
    const steps=close?4:2;
    add(strip(steps,i=>{
      const t=i*2/steps-1;
      const y=tie-.023+.032*t, z=side*(radius+.115-.083*t*t);
      return [[x+t*radius,y-.142,z],[x+t*radius,y+.123,z]];
    },side<0,.044,.938,.18*side),T.Rope,0xffebcb);
    if(!fortified) return;
    // Retain a dyed end on both faces, including unmarked sections.
    add(strip(close?2:1,i=>{
      const u=i/(close?2:1);
      const y=tie-.212+.042*cos(u*5), z=side*(radius+.113);
      return [[x+.068+.067*u,y,z-.041*side],[x+.019+.07*u,tie-.032,z]];
    },side<0),T.Cloth,0xece8ca,true);
  }
  function strand(x:number,y:number,side:number):[Point,Point] {
    return [[x,y-.077,side*(radius+.034)],[x,y+.071,side*(radius+.042)]];
  }
  function course(start:number,end:number,dy:number,side:number){
    const steps=close?2:1;
    function path(i:number):[Point,Point] {
      const u=i/steps,x=start+(end-start)*u;
      const y=tie-.023*sin(u*PI)+dy*(start>0?1-u:u);
      return strand(x,y,side);
    }
    add(strip(steps,path,side<0,.244,.756,.56*side),T.Rope,0xe5bd95);
    if(close){
      add(strip(steps,i=>{
        const [,edge]=path(i);
        return [edge,[edge[0],edge[1]+.021,side*(radius-.017)]];
      },side<0,.756,.837,.56*side),T.Rope,0xdabc90);
    }
  }

  function fly(){
    const x=broken?-.243:-.087, y=broken?2.157:2.413;
    const width=broken?.473:.653;
    spar([x,1.06,.158],[x,y+.139,.181],.057,0xc19f76,1);
    spar([x-.64*width,y,.208],[x+.64*width,y,.208],.059,0xe4bf91,2);
    const steps=close?8:2;
    const fringe=[.026,.082,-.095,.067,-.038,-.022,.065,-.051,.018];
    for(const side of [-1,1]){
      add(strip(steps,i=>{
        const u=i/steps, xx=x+(u-.5)*width;
        const hem=y-(broken?.873:1.01)-.143*sin(PI*u)+fringe[8*u]!;
        const fold=.044*sin(10.3*u);
        return [[xx+.033,hem,.334+fold],[xx,y-.043,.267+.17*fold]];
      },side<0),T.Banner,0xffffff,true);
    }
  }

  function wedge(x:number,side:number,small:boolean){
    // A split fieldstone. The flat back is buried inside the stockade.
    const p=[-.204,-.096,.039, -.181,-.077,.297, .135,-.079,.352, .237,-.086,.033,
      -.061,.134,.12, .033,.186,.117];
    const faces=[0,1,4, 1,2,4, 4,2,5, 5,2,3];
    if(close) faces.push(0,4,5, 0,5,3);
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(p,3));
    g.setAttribute("uv",new THREE.Float32BufferAttribute([.3,.58,.35,.37,.61,.36,.71,.63,.446,.527,.526,.546],2));
    g.setIndex(faces);
    if(small)g.scale(.73,.48,.71).translate(-.032,.013,.093);
    if(side>0)g.scale(.988,.894,1);
    if(marked)g.scale(.877,1.054,1);
    if(side<0)g.rotateY(PI);
    add(g.translate(x,0,0),T.Stone,small?0x90867d:0xafa59a);
  }

  // At the frame milestone only the first pair stands, braced while
  // the others are driven. Tie the run before raising the standard.
  if(phase==="frame"){
    stake(0);
    stake(1);
    for(const side of [-1,1])spar([-.22,.957,.102*side],[.416,.014,.29*side],.078,0xc6a075);
    return parts;
  }
  for(let i=0;i<count;i++)stake(i);
  for(const side of [-1,1]){
    if(phase==="roof"){
      course(-.504,.414,-.219,side);
      continue;
    }
    if(broken){
      course(-.504,-.17,-.39,side);
      course(.159,.504,-.2,side);
      // Parted ties and staggered broken rails still block the tile.
      spar([-.373,1.12,.126*side],[.201,.462,.224*side],.061,0xa98058);
      spar([.409,.915,.145*side],[-.18,.13,.19*side],.091,0xccae86);
    } else {
      course(-span*.504,span*.504,0,side);
    }
    if(fortified)binding(broken?-.364:-.125,side);
    else for(const x of [-.681,.402])binding(x,side);
    if(fortified){
      wedge(side>0?(marked?.021:.29):.103,side,false);
      if(close)wedge(side>0?(marked?-.148:.105):-.2,side,true);
    }
  }
  if(fortified){
    if(marked && !broken){
      for(const s of [-1,1]){
        add(strip(2,i=>{
          const x=(i-1)*.117;
          return [[x-.119,.541+.105*Math.abs(i-1),s*.179],[x-.119,.962,s*.185]];
        },s<0),T.PlasterBand,0xff1a09);
      }
    }
    // Carry each binding around its last post at exposed flanks and
    // outside bends. Straight sections hide these two small returns.
    const loose=phase==="roof";
    for(const x of [-.504,loose?.414:.504]){
      const y=loose && x>0 ? tie-.219 : tie;
      add(strip(1,i=>strand(x,y,i*2-1),x>0,.244,.756,.2),T.Rope,0xd3aa82);
    }
  }
  if(marked)fly();
  return parts;
}
