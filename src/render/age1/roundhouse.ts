/** Roundhouses are indexed once, then shared by every building of the same
 * type and tradition. The geometry, banners and trim use the village atlas. */
import * as THREE from "three";
import type { ArchitectureSetId } from "../types";
import { Age1AtlasTile as T } from "./atlas";
import { cutFace, type Age1Detail, type Age1Part } from "./geometry";
import { bentPole, sheet, type Point } from "./lodgeJoinery";
import { lodgeRoof } from "./lodgeRoof";
import { HOMELAND, addCrest } from "./traditions";

const { sin, cos, PI } = Math;
const tau=2*PI;
const around=(r:number,y:number,a:number):Point=>[r*sin(a),y,r*cos(a)];
const up=new THREE.Vector3(0,1,0);
const flax=0xf1ca91;

export function roundhouse(
  detail: Age1Detail, hall:boolean, region: ArchitectureSetId="Hearth-Timber",
  stage?: "frame" | "roof",
):Age1Part[] {
  const local=HOMELAND[region], close=detail==="close";
  const parts: Age1Part[]=[];
  const add=(geometry:THREE.BufferGeometry, tile:T, color=0xffffff, team=false)=>{
    parts.push({geometry,tile,color,team});
  };
  const gap=hall?.388:.345;
  const eave=hall ? local.hall[0]![1]+.226 : local.hut[0]![1]+.095;
  const base=hall ? 2.167 : 1.13;
  const top=hall ? 1.882 : .954;
  const panels=hall ? local.ribs+2 : 8;

  function pole(a:Point,b:Point,r:number,end:number,tile=T.Timber,color=local.frames,cut=false) {
    const d=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const n=close ? (r>.094 ? 5 : 4) : 3;
    const g=new THREE.CylinderGeometry(end,r,d.length(),n,1,true);
    const q=new THREE.Quaternion().setFromUnitVectors(up,d.normalize());
    g.applyQuaternion(q).translate((a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5);
    add(g,tile,color);
    if(cut)add(cutFace(end,n).applyQuaternion(q).translate(...b),T.Logs);
  }

  // One continuous surface with a UV break per span. The opposing jambs
  // meet the ends of the arc, leaving a real opening into the house.
  function skin(r:number,y:number,R:number,Y:number,sectors:number,steps:number,tile:T,tint:number,opening=0) {
    const xyz:number[]=[],uv:number[]=[],faces:number[]=[];
    for(let sector=0;sector<sectors;sector++) {
      for(let i=0;i<=steps;i++) {
        const u=i/steps;
        const a=opening+(tau-2*opening)*(sector+u)/sectors;
        const k=xyz.length/3;
        xyz.push(...around(r,y,a),...around(R,Y,a));
        uv.push(u,0,u,1);
        if(i<steps)faces.push(k,k+2,k+1,k+2,k+3,k+1);
      }
    }
    add(sheet(xyz,uv,faces),tile,tint);
  }

  // Half-round timbers lie against the wall. A single inner chord is
  // buried in the planks. The outer corners preserve the split profile.
  function upright(a:number,lo:number,hi:number,r:number,tile:T,tint:number) {
    const x=sin(a),z=cos(a),n=close?(hall?4:3)-(tile===T.Rope?1:0):2;
    const xyz:number[]=[],uv:number[]=[],faces:number[]=[];
    for(let i=0;i<=n;i++) {
      const u=i/n;
      for(const t of [lo,hi]){
        const radius=r*(1-.212*t);
        const across=-cos(PI*u)*radius;
        const out=base+(top-base)*t+radius*(-.338+1.426*sin(PI*u));
        xyz.push(out*x+z*across,eave*t,out*z-x*across);
        uv.push(u,t===lo?0:1);
      }
      const k=i*2;
      if(i<n)faces.push(k,k+2,k+1,k+2,k+3,k+1);
    }
    add(sheet(xyz,uv,faces),tile,tint);
  }

  // Rough seated stones. The trapezoid crown catches sunlight, the lower
  // corners sink into the ground, and the hidden back remains open.
  function stone(a:number,dist:number,r:number,i:number) {
    const x=sin(a), z=cos(a);
    const h=r*(1.53+.623*cos(i*8.13)), tilt=r*.14*sin(i*4.19);
    const points=[
      -r,-.028,r*.47, r*.91,-.031,r*.48,
      -r*.68,h*.86+tilt,r*.34, r*.49,h*.89-tilt,r*.27,
      -r*.41,h,-r*.32, r*.74,h*.62+tilt,-r*.29,
      -r*.78,0,-r*.55, r*1.04,0,-r*.45,
    ];
    const uv=[0,0,1,0,.1,.6,.81,.5,.32,.94,.78,1,.3,.24,.73,.19];
    const faces=[2,3,4, 3,5,4, 0,2,6, 6,2,4, 3,1,7, 7,5,3];
    if(close){
      points.push(-r*.19,h*.53,r*.68);
      uv.push(.46,.263);
      faces.push(0,1,8, 2,0,8, 3,2,8, 1,3,8);
    }else faces.push(0,1,2,2,1,3);
    const g=sheet(points,uv,faces);
    g.rotateY(a+.21*cos(i*7)).translate(x*dist,0,z*dist);
    add(g,T.Stone,[0xc9b493,0x9a8b76,0xd2c1ab,0x87776a,0xaaa18b][i%5]);
  }

  // Raked, bound perimeter posts hold the load of the thatch. The local
  // wall material remains visible between them on every side.
  const oak=region==="Hearth-Timber";
  const wall=oak?T.Planks:local.wall;
  const framing=stage==="frame";
  skin(base,-.02,top-.044,framing?eave:eave+.16,panels,1,wall,oak?0xd6b08a:local.lining,gap);
  const beamRadius=hall?.128:.071;
  for(let i=0;i<=panels;i++){
    const a=gap+(tau-2*gap)*i/panels;
    upright(a,0,1.021,beamRadius,T.Timber,i%3===1?0xeccea6:local.frames);
    if(close && (hall || i%2===0)){
      upright(a,.374,.447,beamRadius*1.28,T.Rope,flax);
    }
    if(!framing && hall && close && i>0 && i<panels){
      // The sawn tips of the rafters emerge at the lip of the covering.
      pole(around(2.054,eave+.096,a),around(2.361-.09*Math.max(0,-cos(a))**4,eave-.043,a),.091,.073,T.Timber,local.frames,true);
    }
  }
  if(hall || close) skin(base+(top-base)*.397+.024,eave*.382,
    base+(top-base)*.445+.025,eave*.437,panels,1,T.Timber,0xd1ae83,gap);
  const rocks=hall?(close?19:10):(close?7:4);
  for(let i=0;i<rocks;i++) {
    const a=gap+(tau-2*gap)*(i+.42+.18*cos(i*7.2))/rocks;
    const r=(hall?.221:.146)*(1+.283*cos(i*1.61));
    stone(a,base+r*(close?.372:.073)-.077*Math.max(0,-cos(a))**4,r,i);
  }

  if(framing){
    // Before the covering goes on the player can see all the way inside.
    // Face the inner lining inward and bridge the rim with a timber plate.
    // The radial rafters and scaffold are supplied by buildersYard.
    const cap=eave*1.026;
    skin(top-.118,cap,base-.085,.006,panels,close?2:1,T.Planks,0x8d7663,gap);
    skin(top+.102,eave-.089,top+.094,cap,panels,1,T.Timber,0xc3a383,gap);
    skin(top+.094,cap,top-.118,cap,panels,1,T.Timber,0xe4bf92,gap);
    add(cutFace(base,panels*2).translate(0,.013,0),T.Dirt,0x705144);
    for(const s of [-1,1]){
      pole(around(base-.03,.01,s*gap),around(top-.016,cap,s*gap),beamRadius,beamRadius*.81,
        T.Timber,local.frames,true);
    }
    pole(around(top,eave-.067,-gap-.05),around(top,eave-.067,gap+.05),beamRadius*.82,
      beamRadius*.76,T.Timber,0xc69e73,true);
    return parts;
  }

  lodgeRoof(parts,region,hall,close);
  // The hem hangs forward of the sloping planks. Individual tabs at the
  // torn edge and the central fold keep the owner colour clear from above.
  function cloth(angle:number,main:boolean) {
    const w=hall ? (main?.81:.684) : .396;
    const h=hall ? (main?1.214:1.025) : .592;
    const nx=hall ? (close && main ? 6 : 4) : 2;
    const ny=hall ? (close && main?3:2) : (close && main?2:1);
    const rail=top+(hall?.254:.142);
    const g=new THREE.PlaneGeometry(w,h,nx,ny);
    const p=g.getAttribute("position"),uv=g.getAttribute("uv");
    for(let i=0;i<p.count;i++){
      const u=uv.getX(i), v=uv.getY(i);
      const fold=.05*(1-.89*v)*cos(u*12.4+v*1.76+.3);
      const bite=v===0 ? (.13+.086*cos(u*PI*nx)-.111*sin(u*PI))*(hall?1:.71) : 0;
      // The large standards hang from a projecting rail. Tuck the
      // smaller pennants against the wall so their heads never float.
      const out=rail+(base-top)*(h*(1-v)/eave)-(hall && main?0:(rail-top+.026)*v);
      p.setXYZ(i,p.getX(i)+.026*sin(v*3),eave-(hall?.048:.008)-(1-v)*h+bite,out+fold);
    }
    g.computeVertexNormals();
    add(g.rotateY(angle),hall?T.Banner:T.Cloth,0xffffff,true);
    if(main && hall && close) {
      const edge=(s:number):Point=>[s*w*.62*cos(angle)+rail*sin(angle),
        eave-.052,rail*cos(angle)-s*w*.62*sin(angle)];
      pole(edge(-1),edge(1),.043,.04,T.Timber,0xcaa777,true);
    }
  }
  const step=(tau-2*gap)/panels;
  if(!stage)for(const s of [-1,1]) {
    cloth(s*(gap+step*.5),true);
    const side=region==="Maritime-Brass"?3.5:Math.round(panels/5)+.5;
    cloth(s*(gap+step*(hall?side:2.5)),false);
    if(hall && close && panels>=10)cloth(s*(PI-step*(panels%2?1:1.5)),false);
  }
  if(!stage && close) {
    // A hide is pegged between two saplings on the back. Its cut edge
    // clears the stones even on the tighter domestic footprint.
    const k=hall ? 1 : .657, z=hall ? -2.251 : -1.228;
    for(const s of [-1,1]) {
      pole([s*.486*k,-.018,z-.022],[s*.446*k,1.077*k,z+.119*k],.046*k,.034*k,T.Timber,0xcdac82,true);
    }
    pole([-.506*k,.943*k,z+.07*k],[.523*k,.966*k,z+.07*k],.037*k,.039*k,T.Timber,0xdaae7b,true);
    if(hall) {
      pole([-.534,.231,z-.031],[.491,.251,z-.031],.034,.031,T.Timber,0xb59267,true);
      for(const s of [-1,1]){
        pole([s*.455,.904,z+.084],[s*.452,1.005,z+.092],.058,.056,T.Rope,flax);
      }
    }
    const hide=sheet([
      -.409,.959,.044,    0,.934,.022, .417,.964,.048,
      -.295,.635,-.059,   0,.601,-.044, .312,.634,-.047,
      -.367,.239,-.071, -.225,.367,-.059, -.092,.284,-.074,
       .018,.331,-.029,  .132,.213,-.065, .254,.351,-.052, .368,.254,-.064,
    ],[0,1,.5,.96,1,1, .1,.54,.5,.47,.9,.61, 0,.03,.2,.22,.39,.09,.52,.14,.68,0,.85,.21,1,.06],
      [0,1,3, 1,4,3, 1,2,4, 4,2,5, 3,7,6, 3,8,7, 3,4,8, 4,9,8, 4,10,9, 4,5,10, 5,11,10, 5,12,11]);
    add(hide.scale(k,k,k).translate(0,0,z),T.StretchedHide,0xdfae78);
    parts[parts.length-1]!.hanging="pinned";

    // Coil-woven pot nested against the entrance timbers. A tucked rim
    // and a recessed top give depth without rendering the hidden interior.
    const r=hall?.178:.14, h=hall?.426:.284, sides=6;
    const x=hall?-1.632:-.692, front=hall?2.015:1.048;
    const tube=new THREE.CylinderGeometry(r,.798*r,h,sides,1,true);
    add(tube.translate(x,h*.5,front),T.Wattle,0xf3bf84);
    const lip=new THREE.CylinderGeometry(.724*r,1.055*r,.044,sides,1,true);
    add(lip.translate(x,h+.017,front),T.Rope,flax);
    add(cutFace(.791*r,sides).translate(x,h+.024,front),T.Char,0xdba479);
  }
  if(!stage) addCrest(parts,region,detail,hall);

  const jamb=hall?.751:.355, lift=hall?1.891:.985;
  const back=hall?1.36:.773, nose=hall?2.384:1.109;
  const height=hall?.146:.078;
  add(new THREE.PlaneGeometry(2.22*jamb,lift+.27).translate(0,lift*.5,back),T.Char,0x62381f);
  add(new THREE.PlaneGeometry(2.16*jamb,nose-back+.208).rotateX(-PI/2)
    .translate(0,height,(back+nose)*.5+.075),T.Dirt,0xbe8653);
  const edgeZ=nose+.179;
  add(sheet([-jamb*1.08,height,edgeZ, jamb*1.08,height,edgeZ, -jamb*1.15,0,edgeZ+.055, jamb*1.15,0,edgeZ+.055],
    [0,.31,1,.31,0,0,1,0],[0,2,1, 1,2,3]),T.Dirt,0x8d725b);
  for(const s of [-1,1]){
    const cheek=new THREE.PlaneGeometry(nose-back,lift+.054);
    add(cheek.rotateY(-s*PI/2).translate(jamb*s,lift*.5,(back+nose)*.5),T.Timber,0x745440);
    const reveal=new THREE.PlaneGeometry(nose-back,lift*.81);
    add(reveal.rotateY(s*PI/2).translate((jamb+.111)*s,lift*.387,(back+nose)*.5),T.Timber,0x846347);
  }
  if(!hall) {
    for(const s of [-1,1]){
      pole([.431*s,.01,1.231],[.342*s,1.082,1.142],.091,.064,T.Timber,0xb99a74,true);
      if(close)pole([.364*s,.821,1.164],[.355*s,.911,1.154],.086,.082,T.Rope,flax);
    }
    pole([-.431,.971,1.141],[.443,.982,1.159],.089,.076,T.Timber,0xc49f7c,true);
    add(new THREE.PlaneGeometry(.809,.233).translate(0,1.091,1.096),T.Timber,0x6f4e2d);
    if(!stage){
      add(new THREE.PlaneGeometry(.527,.374).translate(0,.478,back+.274),T.Char,0xffaf21);
      if(close){
        // Two household cloths on a bent line beside the open doorway.
        pole([.427,.79,1.192],[.948,.693,.803],.023,.024,T.Rope,flax);
        for(const x of [.576,.783]){
          const y=.795-(x-.386)*.169,z=1.204-(x-.416)*.747;
          add(new THREE.PlaneGeometry(.197,x<.711?.317:.212).rotateY(.637)
            .translate(x,y-(x<.711?.158:.106),z),T.StretchedHide,x<.711?0xedb765:0x9fcbc8);
          parts[parts.length-1]!.hanging="pinned";
        }
      }
    }
    return parts;
  }

  // Bent saplings form a continuous entry arch. The outer pair carry the
  // eave over the opening. The inner pair and shadowed lintel frame the fire.
  if(!stage && (region==="Ashlar-Imperial" || region==="Luminous-Cyber")){
    pole([0,1.847,2.395],[0,region==="Ashlar-Imperial"?2.392:2.07,2.615],.104,.081);
  }
  for(const s of [-1,1]) {
    const point=sheet([
      .87,1.475,2.099, .91,1.806,1.947, .455,1.989,2.106,
      0,2.157,2.19, 0,1.729,2.324, .544,1.414,2.24,
    ],[.97,0, .99,.5, .54,.83, 0,1, 0,.44, .6,.02],[0,1,2, 2,3,4, 4,5,2, 2,5,0]);
    if(s<0)point.scale(-1,1,1).setIndex([2,1,0, 4,3,2, 2,5,4, 0,5,2]);
    add(point,T.Timber,0x885e38);
  }
  for(const s of [-1,1]){
    add(bentPole([
      [.893*s,.012,2.427,.149], [.78*s,.855,2.401,.143],
      [.614*s,1.443,2.373,.131], [.339*s,1.811,2.383,.116],
      [-.06*s,1.978,2.396,.096],
    ],close?6:4),T.Timber,0xecc29a);
    if(close){
      add(bentPole([
        [.758*s,.014,2.265,.078],[.648*s,.981,2.235,.079],
        [.471*s,1.446,2.224,.067],[.20*s,1.702,2.225,.066],
      ],4),T.Timber,0xac7952);
    }
    pole([.826*s,.448,2.411],[.811*s,.553,2.409],.173,.17,T.Rope,flax);
    pole([.699*s,1.171,2.39],[.661*s,1.321,2.378],.171,.165,T.Rope,flax);
    pole([.517*s,1.576,2.375],[.427*s,1.705,2.384],.149,.146,T.Rope,flax);
    pole([1.018*s,1.615,1.756],[.806*s,1.677,2.456],.103,.089,T.Timber,0xa98665,true);
    if(!stage){
      // Small bone and turquoise tassels below the clan's carved crest.
      const x=.788*s;
      add(sheet([x-.056,1.624,2.487, x+.061,1.617,2.483, x+.031,1.319,2.517,
        x-.023,1.224,2.512,x-.043,1.396,2.512],[0,1,1,1,.75,.22,.39,0,.03,.35],
        [0,2,1,0,4,2,4,3,2]),T.StretchedHide,0x82c9bd);
      parts[parts.length-1]!.hanging="pinned";
      if(close)pole([x,1.411,2.502],[x,1.524,2.49],.059,.063,T.Daub,0xffedc4);
    }
    if(close){
      pole([.81*s,1.676,2.309],[.81*s,1.682,2.387],.121,.117,T.Rope,flax);
    }
    for(let j=0;j<(close?3:2);j++){
      stone(s*(.415+j*.121),2.644-j*.129,.224+.035*sin(j*2.3+s*.843),j+2);
    }
  }
  return parts;
}
