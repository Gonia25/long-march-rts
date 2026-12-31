import { stockade } from "./stockade";
/** Complete Age 1 utility buildings. Dimensions are in local tile units.
 * All surfaces share the regular building atlas and one instanced material. */
import * as THREE from "three";
import { Age1AtlasTile as T } from "./atlas";
import { box, cutFace, type Age1Detail, type Age1Part } from "./geometry";

type P = [number, number, number];
const { sin, cos, PI } = Math;
const tau = PI * 2;
const up = new THREE.Vector3(0, 1, 0);
const sides = [-1, 1];
const bark = 0xb69b77;
const cream = 0xffe6bc;
const ochre = 0xda934d;
const umber = 0x7d5b3b;

export function workshop(id: string, detail: Age1Detail): Age1Part[] | undefined {
  const close = detail === "close";
  const parts: Age1Part[] = [];
  function add(geometry: THREE.BufferGeometry, tile: T, color = 0xffffff, team = false) {
    parts.push({geometry,tile,color,team});
  }

  // UVs run up from the hem, so the reed tips shade correctly at the eaves.
  function quad(a:P,b:P,c:P,d:P, tile:T, color=0xffffff, team=false, flip=false, u=0,v=0,w=1,h=1) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute([...a,...b,...c,...d],3));
    g.setAttribute("uv",new THREE.Float32BufferAttribute([u,v,u+w,v,u+w,v+h,u,v+h],2));
    g.setIndex(flip ? [2,1,0,3,2,0] : [0,1,2,0,2,3]);
    g.computeVertexNormals();
    add(g,tile,color,team);
  }
  function triangle(a:P,b:P,c:P,tile:T,color=0xffffff,flip=false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute([...a,...b,...c],3));
    g.setAttribute("uv",new THREE.Float32BufferAttribute([0,0,1,0,.5,1],2));
    if (flip) g.setIndex([2,1,0]);
    g.computeVertexNormals();
    add(g,tile,color);
  }
  function beam(a:P,b:P,r:number,tile=T.Timber,color=bark,end=r*.91,cap=false,n=close?5:3) {
    const delta = new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const g = new THREE.CylinderGeometry(end,r,delta.length(),n,1,true);
    const q = new THREE.Quaternion().setFromUnitVectors(up,delta.normalize());
    g.applyQuaternion(q).translate((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
    add(g,tile,color);
    if(cap) {
      add(cutFace(end,n).applyQuaternion(q).translate(...b),T.Logs,cream);
    }
  }
  function tie(x:number,y:number,z:number,r:number) {
    beam([x,y-.032,z],[x,y+.032,z],r,T.Rope,cream,r,false,5);
  }
  function rock(x:number,y:number,z:number,r:number,i:number) {
    const stone = close && r>.125 ? new THREE.IcosahedronGeometry(r,0) : new THREE.OctahedronGeometry(r*1.15);
    const g = stone.scale(1.13,.77+.15*sin(i),.84);
    g.rotateZ(.27*cos(i*19)).rotateY(i*2.39).translate(x,y,z);
    add(g,T.Stone,[0xddd5bb,0x948f88,0xb1b1b8,0xf5ebca,0x989685][i%5]!);
  }
  // Utility yards use the worn earth already blended into the terrain.
  // Only the shrine has its own raised, stone-paved platform.
  function paving(w:number,d:number) {
    const g=new THREE.CircleGeometry(1,close?16:8,PI/8).rotateX(-PI/2);
    const pos=g.getAttribute('position');
    for(let i=1;i<pos.count;i++){
      const angle=Math.atan2(pos.getZ(i),pos.getX(i));
      const size=.972+.041*cos(5*angle)+.025*sin(3*angle);
      pos.setXYZ(i,pos.getX(i)*size,0,pos.getZ(i)*size);
    }
    g.scale(w,.01,d).translate(0,.021,0);
    add(g,T.Stone,0xb7af9b);
  }

  // The embroidered face and plain reverse share a pinned top rail.
  function standard(x:number,y:number,z:number,w:number,h:number,post=true) {
    if(post)beam([x,0,z],[x,y+.11,z],.042,T.Timber,bark,.032,close);
    if(close) {
      beam([x-w*.68,y,z+.04],[x+w*.68,y,z+.04],.027,T.Timber,ochre,.024,true);
      if(post) tie(x,y,z,.052);
    }
    const nx=close?6:2, ny=close?3:1;
    const cloth=(u:number,v:number):P=>[x+(u-.5)*w,y-h*(1-v)*(1+.098*sin(PI*u)),
      z+.054+.022*sin(u*7)+.048*(1-v)*sin(u*4+.57)];
    for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
      const u=i/nx,v=j/ny;
      for(const back of [false,true])quad(cloth(u,v),cloth(u+1/nx,v),cloth(u+1/nx,v+1/ny),cloth(u,v+1/ny),
        T.Banner,0xffffff,true,back,u,v,1/nx,1/ny);
    }
  }

  // Open-front timber shed with a shallow bow in each course of thatch.
  function shed(x:number,z:number,w:number,d:number,eave:number,rise:number,closed=false) {
    const r=w*.5, l=d*.5, front=z+l*.77, rear=z-l*.77;
    const foot=r*.82;
    for(const s of sides) {
      for(const j of sides) {
        const a=x+s*foot, b=z+j*l*.77;
        beam([a+s*.033,0,b],[a,eave+.027,b],.067,T.Timber,bark,.051);
        if(close) {
          tie(a,eave-.071,b,.065);
          rock(a,.061,b,.106,s+j+3);
          beam([a,eave-.3,b],[a-s*.25,eave+.006,b],.039);
        }
      }
      const a=x+s*foot;
      quad([a+s*.03,0,front],[a+s*.03,0,rear],[a,eave+.049,rear],[a,eave+.049,front],
        closed?T.StretchedHide:T.Timber,closed?0xb7a58d:0x9a8161,false,s<0);
      if(close){
        beam([a+s*.031,.102,rear],[a+s*.031,.102,front],.052);
        beam([a+s*.018,eave-.06,rear],[a+s*.018,eave-.06,front],.057);
        beam([a+s*.025,.083,z],[a+s*.017,eave,z],.041);
        quad([a+s*.041,.12,front],[a+s*.041,.12,rear],[a+s*.032,.271,rear],[a+s*.032,.271,front],
          T.PlasterBand,0xdacdb2,false,s<0);
      }
    }
    quad([x-foot,0,rear],[x+foot,0,rear],[x+foot,eave,rear],[x-foot,eave,rear],T.Hide,0x584328);
    quad([x+foot,0,rear],[x-foot,0,rear],[x-foot,eave,rear],[x+foot,eave,rear],T.Timber,bark);
    if(closed){
      const door=foot*.43;
      for(const s of sides) {
        const l=x+s*door, b=x+s*foot;
        quad([l,.02,front],[b,.02,front],[b,eave+.045,front],[l,eave+.045,front],T.Hide,0xcfbfa8,false,s<0);
        beam([l,.02,front],[l,eave+.055,front],.071);
        if(close)tie(l,.25,front,.086);
      }
      quad([x-door,0,front-.05],[x+door,0,front-.05],[x+door,eave,front-.05],[x-door,eave,front-.05],T.Char,0x422813);
    }
    for(const s of sides){
      const edge=z+s*l*.89;
      triangle([x-r*.94,eave-.02,edge],[x+r*.94,eave-.02,edge],[x,eave+rise-.013,edge],T.Hide,0x987245,s<0);
      if(close || s>0)beam([x-r,eave,edge],[x+r,eave,edge],.056);
      if(close) {
        for(const j of sides)beam([x+j*r*.99,eave-.03,edge+s*.045],[x-j*.065,eave+rise+.08,edge+s*.045],.051);
        beam([x,eave-.008,edge+s*.045],[x,eave+rise+.119,edge+s*.045],.045,T.Timber,bark,.033,true);
      }
    }
    const splitWood = id==="cartwright_pit" || id==="timber_yard";
    const layers=splitWood ? 1 : close?3:1;
    const steps=splitWood ? (close?9:6) : close?7:2;
    for(const s of sides) {
      for(let layer=0;layer<layers;layer++){
        const point=(k:number,t:number):P=>{
          const u=k/steps, a=(layer+t)/layers, lift=1-t;
          if (splitWood) {
            const tilt=.027*cos(3.23*k+s);
            return [x+s*(r+.045+.031*cos(k*8.02))*lift,
              eave+rise*a-.032*sin(u*PI)+tilt*lift,z+l*(u*2-1)];
          }
          const fold=.027*sin(k*7.3+layer*2)*lift;
          return [x+s*(r*(1-a)+.028*lift+fold),
            eave+rise*a-.058*sin(PI*u)-.032*lift+fold,z+l*(u*2-1)];
        };
        for(let i=0;i<steps;i++){
          if (splitWood) {
            // Each board exposes a straight split edge and an uneven cut
            // end, with the grain running downhill instead of crosswise.
            const shift=.032*cos(i*4.72+s*2);
            const a=point(i,0), b=point(i+1,0);
            const c=point(i+1,1), d=point(i,1);
            a[0]+=s*shift; b[0]+=s*shift;
            const tint=[0x9d8b76,0xd3bb9a,0xb6a08d,0xd9c6a2][i%4]!;
            const u=(i%3)*.275;
            quad(a,b,c,d,T.Timber,tint,false,s>0,u,0,.33);
            if(close) {
              quad([a[0],a[1]-.051,a[2]],[b[0],b[1]-.051,b[2]],b,a,T.Logs,0xc49768,false,s>0);
            }
            continue;
          }
          quad(point(i,0),point(i+1,0),point(i+1,1),point(i,1),
            T.Thatch,
            closed ? (layer===0?0xaa7954:0xd9b484) : layer===0?0xc6a881:cream,false,s>0,i/steps,0,1/steps);
          if(close) {
            const a=point(i,0),b=point(i+1,0);
            quad([a[0],a[1]-.041,a[2]],[b[0],b[1]-.041,b[2]],b,a,T.Thatch,umber,false,s>0,i/steps,0,1/steps,.33);
          }
        }
      }
      if(close) {
        for(const i of splitWood ? [-.8,.8] : [-.78,-.056,.78]){
          const b=z+l*i;
          beam([x+s*r,eave+.024,b],[x,eave+rise+.031,b],.037,T.Timber,0x9a7a5a);
        }
        beam([x+s*r,eave-.008,z-l],[x+s*r,eave-.008,z+l],.037,T.Timber,umber,.036,true);
      }
    }
    if(close)beam([x,eave+rise+.009,z-l-.14],[x,eave+rise+.019,z+l+.14],.078,T.Timber,bark,.058,true);
  }

  function stack(x:number,z:number,r:number,n:number) {
    for(let row=0;row<n;row++){
      for(let j=0;j<n-row;j++){
        const y=.023+r*(1+1.74*row), a=x+r*(j*2+row-n+1);
        const tip=z+.34+.051*sin(row*8+j*4);
        beam([a,y,z-.32],[a,y,tip],r,T.Timber,j%2?bark:cream,r*.96,true,close?7:4);
      }
    }
  }
  function basket(x:number,z:number,r:number) {
    const h=r*1.7;
    beam([x,.04,z],[x,h,z],r*.72,T.Rope,ochre,r,false,close?8:4);
    if(close)beam([x,h-.04,z],[x,h,z],r*1.06,T.Timber,umber,r*1.06,false,8);
    const g = new THREE.ConeGeometry(r,.08,close?8:4,1,true).translate(x,h+.04,z);
    add(g,T.Rope,cream);
  }

  function wheel(x:number,y:number,z:number,r:number,target=false) {
    const n=close?14:7;
    function disk(ratio:number,offset:number,tile:T,c:number) {
      add(new THREE.CircleGeometry(r*ratio,n).translate(x,y,z+offset),tile,c);
    }
    if(target && id==="war_camp"){
      disk(1,.018,T.Rope,ochre);
      disk(.86,.023,T.StretchedHide,0x922511);
      disk(.681,.027,T.Timber,cream);
      if(close){
        beam([x,y,z-.063],[x,y,z+.016],r,T.Timber,bark,r,false,n);
        add(new THREE.CircleGeometry(r,n).rotateY(PI).translate(x,y,z-.064),T.Hide);
        for(const s of sides)beam([x+s*.1,y-.182,z+.037],[x-s*.1,y+.182,z+.037],.02,T.Rope,cream,.019);
      }
      add(new THREE.IcosahedronGeometry(.088).scale(1,1,.62).translate(x,y,z+.046),T.Stone,0xd6ac39);
    } else if(target) {
      disk(1,.018,T.Rope,cream);
      disk(.73,.022,T.Hide,0xb22414);
      disk(.47,.026,T.Rope,cream);
      if(close) {
        disk(.235,.03,T.Hide,0x8e1e11);
        beam([x,y,z-.07],[x,y,z+.013],r,T.Rope,ochre,r,false,n);
        add(new THREE.CircleGeometry(r,n).rotateY(PI).translate(x,y,z-.07),T.Hide);
      }
    } else {
      const hoop = new THREE.RingGeometry(.79*r,r,n).translate(x,y,z+.034);
      add(hoop,T.Timber,cream);
      if(close){
        add(new THREE.RingGeometry(.79*r,r,n).rotateY(PI).translate(x,y,z-.034),T.Timber,bark);
        beam([x,y,z-.033],[x,y,z+.033],r,T.Timber,umber,r,false,n);
        add(new THREE.CylinderGeometry(.79*r,.79*r,.066,n,1,true).scale(1,-1,1)
          .rotateX(PI/2).translate(x,y,z),T.Timber,umber);
      }
      for(let i=0;i<(close?4:3);i++){
        const a=i*PI/(close?4:3)+.19,dx=.88*r*cos(a),dy=.88*r*sin(a);
        if(close) beam([x-dx,y-dy,z],[x+dx,y+dy,z],.024,T.Timber,ochre,.024);
        else add(new THREE.PlaneGeometry(r*1.77,.048).rotateZ(a).translate(x,y,z),T.Timber,cream);
      }
      if(close)beam([x,y,z-.074],[x,y,z+.086],r*.23,T.Timber,cream,r*.21,true,7);
      else disk(.22,.047,T.Logs,cream);
    }
  }

  // Curved reed courses, with the plaster shell narrower at the foot.
  function round(x:number,z:number,r:number,bottom:number,eave:number,height:number, shrine=false) {
    const n=close?20:10;
    const ring=(a:number,h:number,b:number,k:number,tile:T,tint:number,team=false,jag=0)=>{
      const p=(i:number,rr:number,y:number):P=>{
        const angle=i*tau/n, ripple=sin(angle*5.0)*.023;
        return [x+rr*(1+ripple)*sin(angle),y+jag*(cos(angle*7)+sin(angle*4)),z+rr*(1+ripple)*cos(angle)];
      };
      for(let i=0;i<n;i++) {
        const repeat=tile===T.Thatch || tile===T.Cloth?n/2:n/5;
        quad(p(i,a,h),p(i+1,a,h),p(i+1,b,k),p(i,b,k),tile,tint,team,false,(i%repeat)/repeat,0,1/repeat);
      }
    };
    ring(r*.89,bottom,r,eave+.025,T.StretchedHide,0xc0ad8e);
    ring(r*.91,bottom,r*.94,bottom+.16,T.PlasterBand,0xb6ab95);
    ring(r*.987,eave-.344,r*1.026,eave-.176,T.Cloth,cream,true);
    const levels=close?3:2;
    for(let i=0;i<levels;i++) {
      const t=i/levels;
      ring(r*(1.22-1.10*t),eave+height*t-.042,r*(1.17-1.10*(i+1)/levels),
        eave+height*(i+1)/levels,T.Thatch,i===0?0xc1a686:cream,false,.012);
    }
    beam([x,eave+height-.054,z],[x,eave+height+.154,z],.081,T.Timber,bark,.05,true);
    const posts=close?10:4;
    for(let i=0;i<posts;i++) {
      const a=(i+.5)*tau/posts;
      const at=(d:number,y:number):P=>[x+d*sin(a),y,z+d*cos(a)];
      beam(at(r*.95,bottom),at(r*1.016,eave),.044);
      if(close){
        beam(at(r*1.015,eave-.16),at(r*1.015,eave-.102),.053,T.Rope,cream,.053);
        if(i%2===0)beam(at(r*1.215,eave-.039),at(r*.05,eave+height+.055),.026);
      }
    }
    const front=z+r*1.012;
    const width=r*.33;
    quad([x-width,bottom,front],[x+width,bottom,front],[x+width,eave-.337,front],[x-width,eave-.337,front],
      shrine?T.Char:T.Daub,shrine?0x241709:0x9f7753);
    if(close||shrine) {
      for(const s of sides)beam([x+s*width,bottom,front],[x+s*width,eave-.267,front],.047);
      beam([x-width-.087,eave-.319,front],[x+width+.087,eave-.319,front],.041);
    }
  }

  function grainField() {
    // Exposed ridges of dark turned earth lead into the crop. Keep the
    // regular row spacing, but break up their shoulders, tips and ends.
    const rows=close?5:4, plants=close?17:12;
    for(let i=0;i<rows;i++){
      const z=1.314*(i/(rows-1)-.5);
      const width=close?.166:.202, half=.834+.046*cos(i*1.97);
      for(const edge of sides){
        const a=z+edge*width;
        quad([-half,.018,a],[half,.022,a],
          [half-.047,.121,z+.017],[-half+.02,.114,z-.021],T.Dirt,i%2?0xb7a784:0xd4bb95,false,edge<0);
      }
      for(let k=0;k<plants;k++){
        const seed=i*17+k*5;
        const x=1.47*(k/(plants-1)-.5)+.028*cos(seed*.817);
        const q=z+.045*cos(seed);
        const h=.443+.043*sin(i*2.14+.67*k)+.061*cos(seed*.834);
        // Slender, bowed wheat rather than a cone on top of every plant.
        // The heads droop together, with an open furrow between each row.
        const angle=seed*5.41, dx=cos(angle), dz=sin(angle);
        const w=close?.028:.082;
        const lean=.038+.035*cos(seed*.771), top=x+lean, drift=q+.041*sin(seed);
        const a:P=[x-dz*w,.072,q+dx*w], b:P=[x+dz*w,.072,q-dx*w];
        const c:P=[top+dz*w*.55,h+.087,drift-dx*w*.55];
        const d:P=[top-dz*w*.85,h+.071,drift+dx*w*.85];
        const tint=[0xffd66b,0xe4b444,0xd9bf62,0xf8ca57,0xf1b346][(i+k)%5]!;
        for(const back of [false,true])quad(a,b,c,d,T.Grain,tint,false,back);
        // At distance keep complete rows with fewer, wider blades.
        if (!close) continue;
        for(const s of sides) {
          const t=angle+1.4*s, u=cos(t), v=sin(t);
          const tip:P=[x+lean+u*.134,h-.036+.053*sin(seed*1.27+s),q+v*.097];
          const left:P=[x-v*w,.073,q+u*w], right:P=[x+v*w,.073,q-u*w];
          const leaf=s<0 ? 0xb6b343 : 0xcfaa40;
          for(const back of [false,true])triangle(left,right,tip,T.Grain,leaf,back);
        }
      }
    }
    if(close) {
      for(const k of sides) {
        const z=k*.877, x=k*.882;
        beam([-.952,.191,z],[.954,.221+.063*k,z],.035,T.Timber,bark,.044,true);
        beam([x,.066,-.895],[x,.098,.886],.043,T.Timber,umber,.051,true);
        for(const j of sides) {
          beam([x,0,j*.845],[x+.031*k,.343+.038*j*k,j*.874],.049,T.Timber,0xc0a482,.045,true);
        }
        beam([x,0,-.18],[x+.027*k,.318,-.16],.044,T.Timber,bark,.034,true);
      }
    }
    standard(-.823,.796,.831,.249,.395);
  }

  function fence() {
    parts.push(...stockade(close,true));
    standard(0,.995,.16,.297,.484,false);
  }

  function warCamp() {
    shed(0,-.183,2.52,2.14,1.14,.904,true);
    for(const s of sides){
      const x=s*1.035;
      beam([x,.038,1.086],[x,1.64,1.082],.057,T.Timber,bark,.045,true);
      // A paired spear standard guards the gable.
      standard(x,1.5,1.122,.347,.55,false);
      wheel(x,.479,1.13,.307,true);
      beam([x-.25,.076,1.081],[x+.25,1.61,1.011],.027);
      add(new THREE.OctahedronGeometry(1).scale(.064,.189,.074).rotateZ(-.323).translate(x+.25,1.626,1.011),T.Stone);
      for(let i=0;i<(close?5:3);i++)rock(s*(.55+i*.155),.079,.779,.131,i);
      if(close) {
        tie(x,.822,1.086,.072);
        for(let j=0;j<3;j++){
          const xx=s*(.57+j*.109);
          beam([xx,.035,.812],[xx,1.174-j*.084,.818],.031,T.Timber,ochre,.025,true);
        }
      }
    }
    standard(0,1.78,.821,.408,.603,false);
    // Crossed trophy spears above the ridge.
    for(const s of sides) {
      beam([s*.435,1.687,.865],[-s*.319,2.273,.874],.035,T.Timber,ochre,.024);
      add(new THREE.OctahedronGeometry(1).scale(.068,.161,.044).rotateZ(s*.883)
        .translate(-s*.348,2.301,.869),T.Stone,cream);
    }
    if(close) {
      for(const s of sides) {
        beam([s*.53,.861,1.179],[s*.53,.993,1.179],.036,T.Rope,ochre,.082);
        add(new THREE.OctahedronGeometry(1).scale(.061,.14,.064).translate(s*.53,1.085,1.179),T.Fire);
      }
    }
    // A rough leather porch, darker than the market awning.
    for(const s of sides)beam([s*.55,0,1.16],[s*.52,1.012,1.173],.042,T.Timber,cream,.032,true);
    for(let i=0;i<5;i++){
      const edge=(k:number,t:number):P=>[(k/5-.5)*1.12,1.144-.168*t-.046*sin(k*PI/5),.72+.48*t];
      quad(edge(i,1),edge(i+1,1),edge(i+1,0),edge(i,0),T.StretchedHide,i===2?0xab6031:0x613219);
    }
  }

  function sanctuary() {
    paving(1.42,1.36);
    round(0,-.277,.908,.05,1.059,1.135,true);
    for(const s of sides) {
      const x=s*.86, z=.834;
      // The paired stone jambs carry gilded sun rings and offering bowls.
      const shaft=new THREE.CylinderGeometry(.115,.187,1.132,5,1,false);
      add(shaft.rotateY(.32).translate(x,.615,z),T.Stone,0xbeb9a3);
      beam([x,.962,z],[x,1.042,z],.153,T.Rope,ochre,.156);
      beam([x,1.094,z],[x,1.218,z],.118,T.Stone,cream,.197);
      add(new THREE.TorusGeometry(.165,.033,close?5:3,close?12:7).translate(x,1.355,z),T.Rope,ochre);
      add(new THREE.OctahedronGeometry(.088).translate(x,1.365,z),T.Fire);
      standard(x,1.035,z+.093,.184,.396,false);
      if(close){
        for(let i=0;i<7;i++){
          const a=s*(.58+i*.396);
          rock(1.004*sin(a),.089,1.003*cos(a)-.277,.146,i);
        }
        for(const y of [.17,.23,.816])beam([x,y,z],[x,y+.042,z],.192-y*.056,T.Stone,0xe2c784,.19-y*.056);
      }
    }
    for(let i=0;i<3;i++)add(box(.75-i*.069,.104,.218,0,.061+i*.047,1.149-i*.207),T.Stone,0xd8c8a9);
    standard(0,.918,.652,.304,.306,false);
    // Ritual crown with split horn supports.
    for(const s of sides){
      beam([0,2.109,-.278],[.146*s,2.314,-.278],.043,T.Timber,ochre,.031);
      beam([.146*s,2.314,-.278],[.205*s,2.491,-.278],.036,T.Rope,cream,.007);
    }
    add(new THREE.TorusGeometry(.117,.021,close?5:3,close?14:7).translate(0,2.369,-.278),T.Rope,ochre);
    add(new THREE.OctahedronGeometry(.052).translate(0,2.371,-.278),T.Fire);
    if(close) {
      for(let i=0;i<5;i++){
        const a=PI*(i/4+.5);
        rock(.99*sin(a),.218,.99*cos(a)-.277,.081,i);
      }
    }
  }

  function store() {
    shed(-.038,-.243,1.57,1.25,.751,.529);
    const lip=.797;
    for(const k of sides)beam([k*.66,.031,lip],[k*.66,.782,lip],.036,T.Timber,bark,.027,true);
    for(let i=0;i<7;i++){
      const edge=(k:number,t:number):P=>[(k/7-.5)*1.391,.876-.173*t-.06*sin(k*PI/7),.232+.602*t];
      const bottom=(k:number):P=>[(k/7-.5)*1.391,.628-.085*sin(k*PI/7),.842];
      quad(edge(i,1),edge(i+1,1),edge(i+1,0),edge(i,0),i%2 ? T.StretchedHide:T.Cloth,cream,i%2===0);
      quad(bottom(i),bottom(i+1),edge(i+1,1),edge(i,1),i%2 ? T.StretchedHide:T.Cloth,cream,i%2===0);
    }
    for(let i=0;i<4;i++)basket(-.481+i*.312,.496+.083*cos(i*4.9),.139+.027*sin(i*8));
    if(close) {
      beam([-.78,.742,lip],[.78,.742,lip],.034,T.Timber,bark,.032,true);
      for(const s of sides)tie(s*.66,.69,lip,.047);
      add(box(1.319,.069,.29,0,.118,.461),T.Timber,bark);
      basket(.765,.066,.136);
      for(let k=0;k<4;k++){
        const x=-.481+k*.312,z=.496+.083*cos(k*4.9),y=(.139+.027*sin(k*8))*1.7+.022;
        for(let i=0;i<7;i++){
          const a=tau*i/7;
          add(new THREE.OctahedronGeometry(.052).translate(x+.08*sin(a),y+.011*cos(2*a),z+.08*cos(a)),
            T.Hide,[0xc33118,0x9ea823,0xdb8a10,0x92201b][k]!);
        }
      }
    }
    standard(-.796,1.196,.663,.26,.399);
  }

  function silo() {
    round(0,-.119,.673,.367,1.261,.693);
    for(const s of sides)for(const t of sides){
      const x=s*.383,z=t*.381-.119;
      beam([x,0,z],[x,.415,z],.092);
      if(close)rock(x,.069,z,.136,s+t+3);
    }
    beam([0,.31,-.119],[0,.398,-.119],.68,T.Timber,bark,.698,false,close?16:8);
    for(const s of sides)beam([.198*s,.041,.849],[.198*s,.51,.574],.026);
    for(let i=0;i<(close?5:3);i++){
      const t=(i+1)/(close?6:4),y=.041+.463*t,z=.849-.275*t;
      beam([-.243,y,z],[.243,y,z],.026,T.Timber,cream,.025,close);
    }
    if(close){
      basket(.556,.581,.168);basket(-.578,.404,.119);
      for(let k=0;k<10;k++){
        const a=k*tau/10,x=.873*sin(a),z=.824*cos(a);
        if(k>0)rock(x,.042,z,.074,k);
      }
      for(const y of [.487,.598,.967])beam([0,y,-.119],[0,y+.045,-.119],
        y>.9?.676:.644,T.Rope,ochre,y>.9?.68:.649,false,18);
    }
  }

  function yard() {
    shed(0,-.269,1.671,1.201,.804,.534);
    stack(-.276,.526,.102,close?4:3);
    const x=.524, z=.589;
    beam([x,0,z],[x,.342,z],.173,T.Timber,umber,.159,true,close?9:5);
    // A flaked axe left in the chopping stump.
    beam([x-.056,.363,z],[x+.249,.694,z],.031,T.Timber,ochre,.021,true);
    add(new THREE.OctahedronGeometry(1).scale(.121,.112,.049).rotateZ(.807)
      .translate(x-.017,.414,z),T.Stone,cream);
    if(close){
      for(let i=0;i<8;i++){
        const a=i*2.39;
        add(box(.104,.023,.039,x+.222*sin(a),.048,z+.24*cos(a),0,a),T.Logs,cream);
      }
    }
    // A rack of barked lengths under the open eave.
    if(close) {
      for(let i=0;i<5;i++){
        const a=.623-i*.145;
        beam([a,.12,-.462],[a*.85,.732,.069],.069,T.Timber,i%2?ochre:bark,.062,true,5);
      }
      for(const s of sides) {
        const a=.149+s*.444;
        beam([a,.031,.189],[a,.544,.189],.027,T.Timber,umber,.024,true);
      }
      beam([-.314,.392,.189],[.612,.392,.189],.032,T.Timber,cream);
      for(const u of [.381,.696]) {
        for(const s of sides){
          beam([-.276+s*.392,.102,u],[-.276,.763,u],.019,T.Rope,cream,.019);
        }
      }
    }
    standard(-.704,1.204,.339,.269,.408);
  }

  function range() {
    // A reed backstop with a rolled edge catches stray sling stones.
    const n=close?12:4;
    for(let i=0;i<n;i++){
      const p=(j:number,t:number):P=>[(j/n-.5)*2.277,.051+t*(1.048+.073*sin(j*9.1)),
        -.636+.409*cos(PI*2*j/n)-.057*t];
      quad(p(i,0),p(i+1,0),p(i+1,1),p(i,1),T.Thatch,cream,false,false,(i%4)/4,0,.25);
      quad(p(i+1,0),p(i,0),p(i,1),p(i+1,1),T.Thatch,bark,false,false,(i%4)/4,0,.25);
      if(close){
        beam(p(i,.931),p(i+1,.931),.047);
        beam(p(i,.164),p(i+1,.164),.038);
      }
      if(close||i===0||i===n-1) {
        const j=i===n-1?n:i;
        beam(p(j,0),p(j,1.132),.057,T.Timber,umber,.042,close);
        if(close){
          const [x,y,z]=p(j,.93);
          tie(x,y,z,.077);
        }
      }
    }
    if(close) {
      for(const s of sides){
        beam([1.13*s,.03,.184],[1.13*s,1.038,-.271],.047);
        for(let i=0;i<4;i++)rock(s*(1.12-.094*i),.065,-.246-.114*i,.097,i);
      }
    }
    // Contrasting hide and straw circles on timber trestles.
    for(const s of sides) {
      const x=.569*s, z=.707;
      beam([x,0,z],[x,.85,z],.053);
      wheel(x,.685,z,.322,true);
      if(close){
        for(const k of sides)beam([x+k*.223,.026,z-.228],[x,.76,z-.056],.031);
        basket(x+s*.424,z-.091,.138);
        for(let i=0;i<4;i++)rock(x+.118*i-.17,.057,z+.14+.039*cos(i),.068,i);
      }
    }
    standard(0,1.446,-.954,.384,.573);
    beam([0,0,-.013],[0,.904,-.013],.057);
    wheel(0,.798,.001,.297,true);
    if(close) {
      for(const s of sides)beam([.198*s,.026,-.197],[0,.703,-.038],.03);
    }
    if(close) {
      for(const s of sides)standard(s*.722,1.334,-.379,.229,.361);
    }
  }

  function cartwright() {
    shed(-.227,-.526,2.007,1.442,.837,.489);
    if(close){
      for(const s of sides)for(const t of [.29,.64]){
        const x=-.227+s*t,y=.837+(1-t)*.489;
        beam([x,y+.008,-1.23],[x,y+.016,.196],.04,T.Timber,bark,.033,true);
      }
    }
    // The stone brazier for bending wheel rims sits beside the cart shed.
    beam([.981,.016,-.421],[.981,.511,-.421],.327,T.PlasterBand,0xbcb19c,.264,false,close?10:5);
    add(new THREE.CircleGeometry(.261,close?10:5).rotateX(-PI/2).translate(.981,.513,-.421),T.Char);
    if(close){
      for(let i=0;i<8;i++){
        const a=i*tau/8;
        rock(.981+.231*sin(a),.491,-.421+.231*cos(a),.109,i);
      }
      for(let i=0;i<3;i++) {
        const x=.882+i*.093;
        add(new THREE.OctahedronGeometry(1).scale(.062,.11+.106*sin(i*1.64),.083)
          .translate(x,.582,-.43),T.Fire);
      }
    }
    const z=.819;
    // A partially assembled two-wheel dray with twin shafts.
    wheel(-.373,.412,z,.413);
    wheel(-.373,.412,.194,.413);
    if(close) {
      beam([-.373,.412,.171],[-.373,.412,z+.063],.061);
      for(const s of sides) {
        const a=.498+s*.216;
        beam([-.923,.47,a],[1.129,.264,a],.052,T.Timber,bark,.043,true);
        for(const k of sides)beam([-.428+.421*k,.412,a],[-.428+.421*k,.794,a],.031);
        for(const y of [.551,.673])beam([-.905,y+.06,a],[.047,y-.017,a],.041,T.Timber,cream);
      }
      for(let i=0;i<5;i++)add(box(.169,.071,.532,-.809+.179*i,.486-i*.018,.486,0,0,-.101),T.Timber,bark);
      stack(.826,.156,.085,2);
    } else add(box(1.282,.11,.532,-.122,.461,.493,0,0,-.094),T.Timber,cream);
    standard(1.059,1.098,.214,.302,.467);
  }

  switch(id){
    case "farm_plot": grainField(); break;
    case "palisade_wall": fence(); break;
    case "war_camp": warCamp(); break;
    case "supply_outpost": store(); break;
    case "sanctuary": sanctuary(); break;
    case "granary_silo": silo(); break;
    case "timber_yard": yard(); break;
    case "sling_grounds": range(); break;
    case "cartwright_pit": cartwright(); break;
    default: return undefined;
  }
  return parts;
}
