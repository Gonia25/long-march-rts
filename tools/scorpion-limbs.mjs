/**
 * Scorpion's limbs in Hearth bind metres (+Z forward). The moving hand
 * has a separate local frame: the old ToolPivot may turn well over a
 * right angle relative to the forearm during the downward stroke.
 *
 * The smaller cuts retain the same joints, wrist overlap, elbow, knee,
 * welt and foot contact. All modelling here is offline.
 */
import {
  BufferGeometry, Color, Float32BufferAttribute, Uint16BufferAttribute, Vector3,
} from "three";
import { uvFor } from "./scorpion-textiles.mjs";

const SKIN=0xb4704b, BLUSH=0xae6344, SHADE=0x8c4c33;
const LEATHER=0x805945, HIDE=0x956e56, LACE=0xc8996b, SOLE=0x48352a, EDGE=0x543b2a;
const BRONZE=0x673b1d, COPPER=0xad713b, GOLD=0xd79c5e, PATINA=0x412624;
const LAPIS=0x223653;
const TAU=2*Math.PI;
const saturate=x=>Math.max(0,Math.min(1,x));
const pigment=new Color();

// Each ordered ring advances from the front towards the outer edge.
// Reverse the winding for the mirrored limb, including its ornaments.
class Sculpture {
  points=[];
  colours=[];
  skin=[];
  weights=[];
  uvs=[];
  finish=[];
  dye=[];
  triangles=[];
  mirror=false;
  constructor(level,bones) {
    this.level=level;
    this.joints=bones && new Map(bones.map((b,i)=>[b.name,i]));
  }
  vertex(x,y,z,colour,value,binding,surface=0,tile="plain",u=.5,v=.5) {
    const index=this.points.length/3;
    this.points.push(x,y,z);
    pigment.setHex(colour).multiplyScalar(value);
    this.colours.push(saturate(pigment.r),saturate(pigment.g),saturate(pigment.b));
    this.uvs.push(...uvFor(tile,u,v));
    this.finish.push(1,surface>0?surface:0,0,0);
    // Negative values use the native polished tool finish. No team dye.
    this.dye.push(Math.min(0,surface));
    if(this.joints) {
      const [a,b=a,t=0]=typeof binding==="string"?[binding]:binding;
      const first=this.joints.get(a), second=this.joints.get(b);
      if(first===undefined || second===undefined) throw new Error("Missing Scorpion joint "+a+"/"+b);
      this.skin.push(first,second,0,0);
      this.weights.push(1-t,t,0,0);
    }
    return index;
  }
  face(a,b,c) {
    if(this.mirror)this.triangles.push(a,c,b);
    else this.triangles.push(a,b,c);
  }
  join(lower,upper,closed=true) {
    const a=lower.length,b=upper.length;
    const steps=Math.max(a,b)-(closed?0:1);
    for(let i=0;i<steps;i++){
      if(a>1)this.face(lower[i],lower[(i+1)%a],upper[i%b]);
      if(b>1)this.face(upper[i],lower[(i+1)%a],upper[(i+1)%b]);
    }
  }
  // Pole rows use only one vertex, so caps produce no degenerate faces.
  loft(rows,count,sample,offset=0) {
    let last;
    for(let j=0;j<rows.length;j++){
      const n=rows[j].pole?1:count;
      const next=[];
      for(let i=0;i<n;i++) {
        const a=TAU*(i+offset)/n;
        next.push(sample(rows[j],Math.sin(a),Math.cos(a),i,j));
      }
      if(last)this.join(last,next);
      last=next;
    }
  }
  geometry(){
    const geo=new BufferGeometry();
    geo.setIndex(this.triangles);
    const floats=(name,data,size)=>geo.setAttribute(name,new Float32BufferAttribute(data,size));
    floats("position",this.points,3);
    floats("color",this.colours,3);
    floats("uv",this.uvs,2);
    floats("_surface",this.finish,4);
    floats("_dye",this.dye,1);
    if(this.joints){
      geo.setAttribute("skinIndex",new Uint16BufferAttribute(this.skin,4));
      floats("skinWeight",this.weights,4);
    }
    geo.computeVertexNormals();
    return geo;
  }
}

function pole(...row) {
  row.pole=true;
  return row;
}
function pair(side) {
  const part=side>0?"L":"R";
  return {
    hand:"Hand"+part, fore:"Forearm"+part, arm:"UpperArm"+part,
    thigh:"Thigh"+part, shin:"Shin"+part, foot:"Foot"+part,
  };
}

// The elbow points back. At the bend the underside of the tendon takes
// more of the forearm rotation, while the olecranon holds its volume.
function armBinding(j,y,u,v){
  if(y<.929)return [j.hand,j.fore,saturate((y-.886)/.045)];
  if(y<1.10)return j.fore;
  if(y<1.226)return [j.fore,j.arm,saturate(.49+(y-1.159)*(8.3+2.7*v)+.049*u)];
  if(y<1.342)return j.arm;
  const medial=(1-u)*.5;
  return [j.arm,"Chest",saturate((y-1.345)*3.58+medial*medial*.49-.153*u)];
}

// The unarmed forearm hangs a little lower. Apply the extension in
// bind space along the forearm only, leaving the elbow pivot and the
// native HandL weights intact. The wrist and palm translate together.
const handDrop=.035;
const forearmDrop=(side,y)=>side>0?handDrop*saturate((1.157-y)/.237):0;

// Anatomical landmarks are authored in longitudinal sections, not a row
// of overlapping muscle primitives. The back of the forearm, shoulder
// cap and bicipital groove have different silhouettes on the two axes.
function arm(s,side,j) {
  const d=s.level;
  const wrist=side>0?.010:.020;
  // y, outward centre, forward centre, two radii, value, pigment, finish
  const heel=pole(.854,.399,wrist+.004,0,0,.68,SHADE);
  const joint=[.899,.393,wrist+.002,.041,.043,1.07,SKIN];
  const cuff=[.935,.383,wrist-.002,.049,.048,1.09,0x995833,-1.87];
  const lip=[1.077,.344,-.001,.07,.073,1.026,0x955732,-1.86];
  const elbow=[1.157,.32,-.009,.061,.065,.979,SKIN];
  const biceps=[1.257,.283,-.001,.077,.085,1.12,SKIN];
  const deltoid=[1.41,.231,.002,.092,.094,1.09,SKIN];
  const cap=pole(1.485,.198,-.003,0,0,.94,SKIN);
  const rows=[
    [heel,joint,[.923,.388,wrist-.002,.041,.043,.73,BLUSH],
      [.949,.378,wrist-.005,.039,.038,.72,BLUSH],
      [1.063,.346,0,.053,.057,.52,BLUSH],
      [1.097,.337,-.003,.061,.064,.936,SKIN],
      [1.131,.327,-.006,.061,.065,1.015,SKIN],
      elbow,[1.18,.311,-.007,.063,.065,1.024,SKIN],
      [1.216,.3,-.003,.069,.073,1.08,SKIN],
      biceps,[1.286,.269,.003,.078,.084,1.06,SKIN],
      [1.322,.259,.004,.071,.077,.88,SKIN],
      [1.357,.249,.005,.078,.084,1.03,SKIN],
      [1.387,.24,.004,.09,.093,1.09,SKIN],
      deltoid,[1.444,.218,-.002,.085,.081,1.05,SKIN],
      [1.466,.208,-.005,.066,.059,.96,SKIN],cap],
    [heel,joint,cuff,[.974,.372,wrist*.54,.054,.059,.78,BRONZE,-1.53],
      lip,[1.104,.337,-.003,.063,.066,1,SKIN],elbow,biceps,
      [1.306,.263,.004,.079,.081,.98,SKIN],
      [1.346,.253,.003,.073,.08,.94,SKIN],deltoid,cap],
    [heel,joint,cuff,lip,elbow,biceps,deltoid,cap],
    [heel,cuff,lip,elbow,biceps,deltoid,cap],
  ][d];
  const size=[1,1.067,1.15,1.28][d];
  const n=[10,5,4,3][d];
  const course=slice=>s.loft(slice,n,([y,x,z,w,h,light,colour,finish=1],u,v)=>{
    // Concentrate the existing facets on the exposed front plane of
    // the arm. Keep a gentler arc around the broad back of the triceps.
    if(!d && side>0 && y>1.08) {
      const relief=Math.exp(-((y-1.255)**2)/.013);
      const angle=Math.atan2(u,v)-.218*u*relief;
      u=Math.sin(angle);v=Math.cos(angle);
    }
    const front=Math.max(0,v), back=Math.max(0,-v), outer=Math.max(0,u);
    const inner=Math.max(0,-u);
    // Offset muscle bellies. The outer head of the triceps sits higher
    // than the front of the biceps. Leave a plane between them for the
    // brachialis as it narrows into the forearm.
    const hollow=Math.exp(-((y-1.159)**2)/.00059);
    const belly=Math.exp(-((y-1.244-.018*u)**2)/.00288);
    const triceps=Math.exp(-((y-1.272-.026*u)**2)/.0048);
    const shoulder=Math.exp(-((y-1.395)**2)/.0024);
    const groove=Math.exp(-((u-.52)**2)/.108)*front*shoulder;
    const septum=outer*Math.exp(-((v-.295)**2)/.081)*belly;
    const insertion=outer*Math.exp(-((y-1.337-.047*Math.abs(v))**2)/.0013);
    const flexor=Math.exp(-((y-1.121)**2)/.0025)*front;
    const ridge=outer*Math.exp(-((y-1.161+.04*v)**2)/.0038);
    // The short head on the inside runs down to the flexor. Keep
    // the shoulder insertion and the long head visibly distinct.
    const short=side>0?Math.exp(-((y-1.243-.029*u)**2)/.0019)*front:0;
    const tendon=side>0?Math.exp(-((y-1.213-.033*v)**2)/.0035)*
      Math.exp(-((u+.741)**2)/.055)*front:0;
    const cleft=side>0?Math.exp(-((y-1.37+.027*v)**2)/.00067)*front:0;
    const peak=side>0?shoulder*(front**2+.41*outer):0;
    const dx=u*w*size-.0068*septum+.0032*insertion+.0034*ridge+
      .006*peak*outer-.008*short*inner+.004*tendon+
      .004*shoulder*outer+.007*outer*back*triceps;
    const tilt=y>1.17?.353*saturate((1.487-y)/.072):.257;
    // The tendon under the shoulder is flatter than the contracting
    // biceps. The elbow has a bony back and a soft inner crease.
    const dz=h*v*size+.012*belly*front**3-.01*groove+.0046*flexor-
      (.009*back**3+.0048*front)*hollow-.008*triceps*back*(.4+outer)+
      .008*short-.013*tendon-.005*cleft+.005*peak;
    const plane=.82+.098*u+.089*v+.08*outer*back;
    const muscle=1+.26*belly*front-.167*hollow*front-.332*groove-.24*septum+
      .132*insertion+.074*flexor+.116*ridge+.088*triceps*back+.087*shoulder;
    const underarm=1-saturate((y-1.222)/.123)*(.47*inner**2+.081);
    const sleeve=side<0?1-.37*saturate((y-1.149)/.095):1;
    const band=side>0?1-.3*Math.exp(-((y-1.307)**2)/.00094):1;
    const planes=1+.192*short+.232*peak-.306*cleft-.365*tendon-
      .083*front*shoulder*inner+.087*insertion;
    const blood=light*plane*muscle*underarm*sleeve*band*planes;
    return s.vertex(side*(x+dx),y+dx*tilt-forearmDrop(side,y),z+dz,colour,blood,armBinding(j,y,u,v),finish);
  });
  if(d){
    // At range the skin and bronze share one profile and one set of rims.
    course(rows);
    if(side>0 && d===1){
      s.loft([[1.289,.269,.09],[1.322,.26,.087]],5,([y,x,r],u,v,i,k)=>
        s.vertex(x+u*r,y+.345*u*r,.003+v*(r+.01),k?COPPER:LAPIS,.96,j.arm,-1.64));
    }
  } else {
    // Both open edges tuck inside the opaque guard.
    course(rows.slice(0,4));
    course(rows.slice(4));
    vambrace(s,side,j,wrist);
    if(side>0)armlet(s,j);
  }
}

// A hammered bronze sleeve follows the taper of the forearm. Rolled
// ends with recessed dark beads frame three broad burnished panels.
// The ridges are pressed into the sleeve rather than separate objects.
function vambrace(s,side,j,wrist) {
  const rows=[
    [.938,.035,EDGE,0],[.937,.048,BRONZE,-1.62],
    [.941,.051,GOLD,-1.93],[.946,.05,COPPER,-1.82],
    [.95,.046,PATINA,-1.59],[.955,.047,COPPER,-1.85],
    [1.01,.054,0xa06432,-1.84],[1.061,.064,COPPER,-1.83],
    [1.065,.064,PATINA,-1.59],[1.07,.069,GOLD,-1.92],
    [1.079,.07,BRONZE,-1.78],[1.077,.057,EDGE,0],
  ];
  function point(y,u,v,r) {
    const x=.39-.28*(y-.91), z=wrist-(y-.91)*(wrist+.01)*4;
    return [side*(x+u*r),y+.262*u*r-.082*v*r-forearmDrop(side,y),z+v*r*1.024];
  }
  s.loft(rows,12,([y,r,c,metal],u,v,k,i)=>{
    const face=i>=5&&i<=7;
    const seam=k%4;
    const rise=face?[.0018,-.0009,0,.0006][seam]:0;
    const grade=face?[1.28,.49,1.08,1.17][seam]:1.06;
    const value=(.837+.138*u+.069*v)*grade;
    return s.vertex(...point(y,u,v,r+rise),c,value,j.fore,metal);
  });
  // Three chased seams catch narrow highlights along the dark return.
  for(let k=0;k<3;k++){
    let last;
    for(const i of [5,6,7]){
      const [y,r]=rows[i];
      const next=[-.132,0,.107].map((a,joint)=>{
        const angle=k*TAU/3+a;
        const height=[.001,.0041,.0008][joint];
        return s.vertex(...point(y,Math.sin(angle),Math.cos(angle),r+height),
          [BRONZE,GOLD,PATINA][joint],1.035,j.fore,-1.86);
      });
      if(last)s.join(last,next,false);
      last=next;
    }
  }
}

function armlet(s,j){
  // Indigo inlay seated between fine copper lips on the upper arm.
  const courses=[
    [1.282,.072,BRONZE],[1.286,.086,COPPER],[1.291,.087,0xffcb78],
    [1.298,.085,LAPIS],[1.315,.083,LAPIS],[1.32,.084,0xffc674],
    [1.327,.084,COPPER],[1.331,.069,BRONZE],
  ];
  s.loft(courses,10,([y,r,ink],u,v)=>{
    const x=.27-(y-1.284)*.318;
    return s.vertex(x+u*r,y+.345*u*r,.003+v*(r+.011),
      ink,1.04+.177*u+.112*v,j.arm,ink===LAPIS?-1.49:-1.84);
  });
}

// Local +Y along the staff, +Z away from the wrist. The rigid right
// grip follows the animated pivot. The unarmed left hand closes into
// the palm in a mirrored frame on HandL.
function clenched(s,j) {
  const d=s.level;
  const left=!!j;
  const vertex=(x,y,z,ink,value)=>{
    // Spread index to little finger across the mace. Preserve the
    // shaft diameter and broaden only the dorsal planes of the grip.
    const pad=saturate((Math.hypot(x,z)-.017)/.029);
    // The shaft contact stays at its original radius. Give the
    // knuckles their mass outside it and taper towards the little finger.
    const outer=left?.135:.302;
    x*=1+outer*pad;
    z*=1+(left?.137:z>0?.308:.177)*pad;
    y*=left?1.125:1.5;
    const occlusion=.66+.34*pad;
    if(!left)return s.vertex(x,y,z,ink,value*occlusion,null,1);
    const close=x*.975;
    return s.vertex(.399-.967*close+.254*z,.858-.254*close-.967*z-handDrop,
      .018+y,ink,value*occlusion,j.hand,1);
  };
  if(d){
    // At range keep the broad knuckle plane, the turn of the fist and
    // the lighter thumb mound. The shaft exits between the two caps.
    const bottom=pole(-.049,-.003,-.008,0,0,.75);
    const little=[-.033,-.006,-.007,.036,.044,.84];
    const middle=[-.008,-.004,-.003,.043,.05,1];
    const index=[.024,-.003,-.003,.045,.049,1.08];
    const top=pole(.047,-.003,-.011,0,0,.89);
    const span=[0,1.065,1.14,1.36][d];
    const rows=[null,[bottom,little,middle,index,[.038,-.002,-.008,.031,.036,.91],top],
      [bottom,little,middle,index,top],[bottom,little,index,top]][d];
    s.loft(rows,[0,5,4,3][d],([y,x,z,w,h,light],u,v)=>{
      const thumb=Math.max(0,u)*saturate((y+.012)/.022);
      return vertex(x+u*w*span+.003*thumb,y,z+h*v*span,SKIN,light*(.96+.12*v+.055*thumb));
    });
    if(d===1){
      s.loft([pole(-.001,0),[.019,.016],pole(.044,0)],4,([y,r],u,v)=>
        vertex(.031+u*r,y,.016+v*r,BLUSH,1.14));
    }
    return;
  }

  // Heel of the hand, hypothenar pad, narrow web and a broad metacarpal
  // ridge under the fingers. These cross-sections face along +Z.
  s.loft([
    pole(-.068,.002,.001,0,0,.78),
    [-.055,.002,.001,.030,.031,.81],
    [-.041,.001,0,.036,.041,.98],
    [-.032,-.004,.001,.036,.044,1.01],
    [-.019,left?.001:-.017,left?.004:.001,left?.037:.024,.044,.93],
    [-.003,left?0:-.026,left?.005:0,left?.036:.016,.045,1.03],
    [.012,left?-.003:-.029,left?.004:.001,left?.031:.013,.043,1.02],
    pole(.026,left?-.002:-.024,.001,0,0,.91),
  ],8,([z,x,y,w,h,light],u,v)=>{
    const root=saturate((z+.062)/.028);
    const ridge=u<0?.0048*root*(1-v*v):0;
    const dx=u*w*(1-.056*v)-ridge;
    const value=(.97-.078*u+.045*v)*(.64+.36*root);
    return vertex(x+dx,y-v*h,z+.002*v,SKIN,light*value);
  });

  // Soft elliptical sections perpendicular to each successive phalanx.
  // Unequal pads overlap at the palm, but a groove separates adjacent
  // fingers over the middle joint. Each final pad rolls inside the grip.
  function digit(path,thumb=false){
    const points=path.map(([x,y,z])=>new Vector3(x,y,z));
    const tangent=new Vector3(),across=new Vector3(),out=new Vector3();
    const length=path.length;
    s.loft(path,6,([x,y,z,r,light],u,v,k,i)=>{
      if(!k) {
        tangent.subVectors(points[Math.min(i+1,length-1)],points[Math.max(0,i-1)]).normalize();
        across.set(0,thumb?1:-1,0);
        out.crossVectors(across,tangent).normalize();
        across.crossVectors(tangent,out);
      }
      const fold=thumb?i===5:i===2 || i===5;
      const knuckle=i===1 || i===4;
      const ridge=knuckle?.17:fold?-.084:0;
      const a=u*r*(thumb?1.057:knuckle?1.185:1.155), b=v*r*((thumb?.984:1.146)+ridge);
      const ink=fold?BLUSH:SKIN;
      // The visible joint ridge and a darker flattened crease where
      // fingers meet survive a tactical camera's subpixel sampling.
      const tone=light*(.891+.276*v+.071*u-.236*u*u)*(knuckle?1.136:fold?.955:1);
      return vertex(x+a*across.x+b*out.x,y+a*across.y+b*out.y,z+a*across.z+b*out.z,ink,tone);
    });
  }
  for(const [y,width,length,bend] of [
    [.032,.0119,.98,-.0028],[.01,.0124,1.07,-.0008],[-.012,.0115,1.006,.0014],[-.032,.0103,.88,.0033],
  ]){
    const gap=left?.972:1;
    const z=length*gap, r=width*1.04;
    digit(left?[
      [-.026,y,-.008,r,1],
      [-.031,y,.012*z,r*1.11,1.09],
      [-.021,y,.031*z,r*1.12,1.1],
      [-.003,y,.036*z,r,1.17],
      [.015,y+bend,.031*z,r,1.09],
      [.023,y+bend,.017*z,r*1.072,1.04],
      pole(.014,y+bend,-.003,0,.78),
    ]:[
      [-.028,y,-.008,r*1.11,.94],
      [-.033,y,.013*z,r*1.05,1.13],
      [-.025,y,.026*z,r*1.035,1.02],
      [-.012,y,.033*z,r*.97,1.15],
      [.007,y+bend,.032*z,r,1.13],
      [.019,y+bend,.025*z,r,1.06],
      [.028*gap,y+bend,.011*z,r*.945,.96],
      [.027*gap,y+bend,-.006*z,r*.88,.82],
      pole(.019,y+bend,-.021*z,0,.68),
    ]);
  }
  // Opposing thumb sweeping across the index. The nail occupies a
  // shallow convex plane, separate from the warm edge of its cuticle.
  const tuck=left?-.01:0;
  digit([
    [.005,.015,-.04,.016,.95],
    [.018,.025,-.032,.019,1.04],
    [.026,.033,-.021,.017,1.08],
    [left?.033:.036,.035,-.006,.015,1.06],
    [.042+tuck,.03,.008,.014,1.11],
    [.042+tuck,.021,.018,.012,.98],
    [.034+tuck,.014,.026,.011,1.14],
    pole(.022+tuck,.005,.033,0,.91),
  ],true);
  const cuticle=[
    [.0503,.0237,.0224,0xc47e5b,.89],
    [.0449,.0266,.0266,0xdfa078,.96],
    [.0383,.0171,.0339,0xe2a684,1.04],
    [.0436,.0146,.03,0xc88764,1],
  ];
  const edge=cuticle.map(([x,y,z,c,value])=>vertex(x+tuck,y,z,c,value));
  const apex=vertex(.045+tuck,.0206,.0296,0xdc9e77,1.1);
  s.join(edge,[apex]);
}

// A tighter waist above each malleolus, a high outer calf and a low
// inner calf lead up into the knee. The tapes use the same fitting
// curve as the leather beneath, even where it tapers into the ankle.
function leg(s,side,j) {
  const d=s.level;
  // y, outward centre, forward centre, two radii, value, pigment
  const heel=[.092,.17,-.021,.045,.051,.77,EDGE];
  const ankle=[.158,.168,-.02,.045,.049,1.04,LEATHER];
  const calf=[.324,.16,-.024,.076,.077,1.04,HIDE];
  const top=[.401,.156,-.012,.072,.076,1.07,LACE];
  const neck=[.445,.154,.001,.057,.061,.92,BLUSH];
  const knee=[.508,.15,.011,.068,.066,1.04,SKIN];
  const thigh=[.64,.141,.008,.091,.104,1,SKIN];
  const hip=[.779,.127,-.003,.042,.054,.51,SHADE];
  const rows=[
    [heel,[.122,.17,-.021,.049,.054,.94,LEATHER],ankle,
      [.19,.166,-.02,.049,.055,.99,HIDE],
      [.25,.164,-.021,.062,.068,1.03,LEATHER],calf,
      [.373,.157,-.016,.069,.073,.95,LEATHER],
      [.378,.157,-.016,.072,.075,.82,EDGE],
      [.384,.157,-.016,.074,.077,1.08,LACE],
      [.393,.156,-.014,.073,.076,.98,HIDE],top,
      [.407,.156,-.011,.064,.071,.76,EDGE],
      [.413,.156,-.009,.063,.07,.72,BLUSH],neck,
      [.478,.151,.006,.062,.062,.96,BLUSH],knee,
      [.536,.147,.014,.066,.072,1.07,SKIN],
      [.568,.144,.012,.074,.085,1.03,SKIN],
      [.603,.143,.009,.081,.096,1.09,SKIN],thigh,
      [.696,.136,.002,.073,.082,.7,SKIN],hip],
    [heel,ankle,[.236,.165,-.02,.059,.063,1.05,HIDE],calf,
      [.381,.157,-.015,.072,.077,.84,LEATHER],top,
      neck,knee,thigh,hip],
    [heel,ankle,calf,top,knee,thigh,hip],
    [heel,calf,top,knee,hip],
  ][d];
  function binding(y,v) {
    if(y<.161)return [j.foot,j.shin,saturate((y-.069)/.098)];
    if(y<=.269)return j.shin;
    if(y<.648 || (y<.7 && v<-.05)){
      // The leading patella follows a short arc. Spread the fold at
      // the back of the knee into the top of the wraps so that the
      // calf and thigh surfaces do not turn through each other.
      const halfSpan=.103-.044*Math.max(0,v)+(d===3?.194:.127)*Math.max(0,-v);
      const blend=.5+(y-.51)*(.5/halfSpan);
      return [j.shin,j.thigh,saturate(blend)];
    }
    // Inside the hem the upper thigh turns with the pleats. A fully
    // thigh-weighted rim would pierce them on the high knee of the run.
    return [j.thigh,"Hips",saturate((y-.648)*3.9)];
  }
  function fit(y,x,z,w,h,u,v){
    const peak=Math.exp(-((y-.51)**2)/.00076);
    const mass=Math.exp(-((y-.583-.016*u)**2)/.00235);
    const soleus=Math.exp(-((y-.296-.014*u)**2)/.0048);
    const front=Math.max(0,v);
    const tear=front*Math.max(0,-u);
    const scale=[1,1.063,1.153,1.292][d];
    const outer=Math.max(0,u);
    const lateral=outer*Math.exp(-((y-.608+.023*v)**2)/.00155);
    const flare=.003*peak*(1-v*v)-.006*mass*Math.max(0,-v)*(1-v*v);
    const radius=w*scale+(.024*tear+.003)*mass+.006*soleus*(1-v)+.007*lateral+flare;
    // A broad patellar plane, inset tendon on each side, asymmetric
    // quadriceps meeting the knee just above its bony outer landmark.
    const facet=(.013*front+.012*front**2+.013*Math.max(0,-v)**4)*peak;
    const tendon=Math.exp(-((y-.46)**2)/.00184)*front;
    const pad=mass*(.012*front**3+.021*tear-.011*outer*front)+.004*front*lateral;
    return [
      side*(x+radius*u),
      y+u*(.009*peak+.006*soleus+.005*mass),
      z+h*v*scale+facet+pad+.011*tendon**4-.007*tendon*outer+.005*soleus*front**4,
    ];
  }
  const n=[10,5,4,3][d];
  const course=(slice,tile)=>s.loft(slice,n,([y,x,z,w,h,light,c],u,v,i)=>{
    const bare=y>.409;
    let tone=light*(.94+.107*u+.063*v);
    if(bare){
      // Shadow from the skirt and from the top of the binding,
      // with the cap of the knee rolling into a cooler tendon.
      const tendon=Math.exp(-((y-.477)**2)/.00064);
      const knee=Math.exp(-((y-.518)**2)/.00048);
      const front=Math.max(0,v), back=Math.max(0,-v);
      const upper=saturate((y-.568)/.138);
      const cast=(1-.46*upper*upper)*(1-.32*saturate((.451-y)/.039));
      const cap=1+.094*front**3-.337*tendon*(1-v**4)-.171*Math.max(0,-u);
      const muscle=Math.exp(-((y-.577-.014*u)**2)/.00184);
      const cut=muscle*(.274*front**4-.463*front*Math.max(0,u)+.114*back);
      const line=.223*tendon*front**4+.132*muscle*Math.max(0,u)**3;
      tone*=cast*cap*(1+.34*knee*front**3-.276*back*knee+cut+line);
    }
    const base=tile==="hide" && c===LEATHER?0x8c6750:c;
    return s.vertex(...fit(y,x,z,w,h,u,v),base,tone,binding(y,v),bare?1:0,
      tile,1-Math.abs(1-2*i/n),saturate((y-.09)/.319));
  });
  // The simplified shoe has a shallower throat. Keep the centre of
  // the ankle planted inside it through the longest toe-off.
  if(d)rows.unshift(pole(.046,.17,-.021,0,0,.71,EDGE));
  const rim=rows.indexOf(top);
  if(d<2){
    course(rows.slice(0,rim+1),"hide");
    course(rows.slice(rim),"plain");
  } else course(rows,"plain");
  if(d)return;

  function lace(start,end,span,phase,dir,depth,width,ink) {
    let last;
    const steps=Math.round(n*span);
    for(let i=0;i<=steps;i++){
      const t=i/steps, a=TAU*(phase+dir*i)/n;
      const u=Math.sin(a),v=Math.cos(a);
      const next=[];
      for(const edge of [dir,-dir]){
        const y=start+(end-start)*t+edge*width;
        const k=rows.findIndex(r=>r[0]>=y);
        const first=rows[k-1],last=rows[k];
        const w=saturate((y-first[0])/(last[0]-first[0]));
        const q=n=>first[n]+(last[n]-first[n])*w;
        // Tuck one edge and let the other stand proud. Light follows
        // the rolled leather through changes of foot and calf angle.
        const rise=depth*(i===0||i===steps?-.55:edge>0?.59:1.47);
        const p=fit(y,q(1),q(2),q(3)+rise,q(4)+rise,u,v);
        const value=(edge>0?1.635:.488)*(.93+.091*u+.074*v);
        next.push(s.vertex(...p,ink,value,binding(y,v),0,"hide",.5-.5*v,.51+.065*edge));
      }
      if(last)s.join(last,next,false);
      last=next;
    }
  }
  // Opposite helices interlock along the midline, one broad and sombre,
  // the other a lighter edge of rawhide with a second turn at the ankle.
  lace(.144,.364,2.4,2,1,.0032,.014,0xb18760);
  lace(.144,.368,2.2,-2,-1,.0047,.009,0xc19568);
  lace(.131,.153,1.1,4,-1,.0041,.009,0x9e795c);
}

// Asymmetric leather last, modelled from heel to toe, with a firm
// outsole, raised welt, high instep and gently upturned nose. The
// lateral seam is wider at the little toe, narrower on the inside.
function boot(s,side,j) {
  const d=s.level;
  // forward, width, upper, sole, centre bias
  const heel=pole(-.097,0,.058,.058,0);
  const back=[-.081,.04,.113,.012,-.003];
  const arch=[-.025,.057,.151,.008,-.002];
  const instep=[.046,.058,.112,.011,-.003];
  const ball=[.109,.066,.081,.009,.001];
  const toe=[.166,.06,.068,.011,-.003];
  const tip=pole(.204,0,.034,.034,-.012);
  const rows=[
    [heel,[-.095,.023,.09,.015,0],back,arch,[.012,.056,.139,.01,-.003],
      instep,[.071,.061,.095,.009,0],ball,[.141,.065,.075,.009,-.001],toe,
      [.192,.042,.058,.014,-.007],tip],
    [heel,back,arch,instep,ball,toe,tip],
    [heel,back,instep,toe,tip],
    [heel,arch,ball,tip],
  ][d];
  // Longitudinal profile. Each section shares the seam with its
  // neighbours. The sole-to-upper edge has a narrow raised return.
  const contour=[
    [0,0,SOLE,.76],[.855,.006,SOLE,.94],
    [1,.143,HIDE,.97],[.96,.204,EDGE,.94],[.886,.614,LEATHER,1.04],
    [.56,.915,HIDE,1.04],[0,1,HIDE,1.12],[-.56,.915,HIDE,1.04],
    [-.886,.614,LEATHER,1.04],[-.96,.204,EDGE,.94],[-1,.143,HIDE,.97],
    [-.855,.006,SOLE,.94],
  ];
  const width=[1,1.08,1.14,1.31][d];
  const profile=[contour.slice(1),[
    [-.88,0,SOLE,1],[.88,0,SOLE,1],[1,.479,HIDE,.83],[.289,1,LACE,1],[-.76,.86,LEATHER,1.19],
  ],[
    [-.86,0,SOLE,1],[.86,0,SOLE,1],[.79,.891,HIDE,1.03],[-.77,.911,HIDE,1.21],
  ],[
    [-.84,0,SOLE,1],[.84,0,SOLE,1],[0,1.09,LACE,1],
  ]][d];
  const project=(z,w,h,bias,shift,x,y)=>{
    const dx=x*w*width+shift;
    const dy=bias+(h-bias)*y;
    return [
      side*(.17+.112*(z+.02)+dx),
      dy,
      z-.112*dx-.003*x*saturate((z-.125)/.07),
    ];
  };
  s.loft(rows,profile.length,([z,w,h,bias,shift],u,v,i)=>{
    const [x,y,c,light]=w?profile[i]:[0,.5,LEATHER,1.04];
    const p=project(z,w,h,bias,shift,x,y);
    const tone=light*(1.015+.054*x+.072*y)*(1-.105*saturate((.094-z)/.097));
    const ankle=saturate((p[1]-.08)*6.2)*saturate((.09-z)*8);
    const base=c===HIDE?0x99765d:c===LEATHER?0x94684e:c;
    return s.vertex(...p,base,tone,[j.foot,j.shin,ankle],0,"hide",.5+.48*x,saturate((z+.104)/.312));
  });
  if(d)return;

  // Narrow straps over the arch. Their ends turn down into the welt.
  // Sample the vamp again so the crossing stays put on toe-off.
  function strap(at,skew,halfWidth) {
    let last;
    for(let i=3;i<=9;i++){
      const [x,y]=contour[i];
      const next=[];
      for(const edge of [1,.38,-1]){
        const z=at+x*skew+edge*halfWidth;
        const k=rows.findIndex(r=>r[0]>=z);
        const first=rows[k-1],end=rows[k];
        const w=saturate((z-first[0])/(end[0]-first[0]));
        const q=n=>first[n]+(end[n]-first[n])*w;
        const high=i===3||i===9?-.003:edge===.38?.0036:.0015;
        const p=project(z,q(1)+high,q(2)+high,q(3),q(4),x,y);
        const ankle=saturate((p[1]-.08)*6.2)*saturate((.09-z)*8);
        next.push(s.vertex(...p,edge===.38?0xbc956d:edge>0?0x826040:0x573829,1,
          [j.foot,j.shin,ankle],0,"hide",.5+.5*x,.5+edge*.045));
      }
      if(last)s.join(last,next,false);
      last=next;
    }
  }
  strap(.052,.031,.009);
  strap(.1,-.027,.007);
  strap(.148,-.005,.0079);
  // A low longitudinal strap holds the crossed tapes against the instep.
  let previous;
  for(let i=8;i>=4;i--){
    const [z,w,h,bias,shift]=rows[i];
    const next=[-.206,-.127,.106,.205].map((x,k)=>{
      const p=project(z,w,h+(k===1||k===2?.007:.003),bias,shift,x,.988);
      const ankle=saturate((p[1]-.08)*6.2)*saturate((.09-z)*8);
      return s.vertex(...p,[0x61442d,0xcd9d6a,0xa77954,0x543627][k],1.04,
        [j.foot,j.shin,ankle],0,"hide",.5+x,saturate((z+.104)/.312));
    });
    if(previous)s.join(previous,next,false);
    previous=next;
  }
  toeSeam(s,side,j.foot,rows,contour,project);
}

// A narrow saddle seam follows the edge of the vamp. The dark groove
// and twelve slanted flax stitches use the existing material and
// rig addresses, with no second draw or embroidery map.
function toeSeam(s,side,foot,rows,contour,project) {
  function surface(row,column){
    const sample=(i,k)=>new Vector3(...project(...rows[i],contour[k][0],contour[k][1]));
    const i=Math.floor(row), k=Math.floor(column), u=column-k;
    const edge=n=>sample(n,k).lerp(sample(n,k+1),u);
    return edge(i).lerp(edge(i+1),row-i);
  }
  // Start at the outside seam, cross the toe, then work back inside.
  const path=[];
  for(let i=6;i<=9;i++)path.push([surface(i,3.396),surface(i,3.742)]);
  for(let k=4;k<=8;k++)path.push([surface(10,k),surface(9.68,k)]);
  for(let i=9;i>=6;i--)path.push([surface(i,8.604),surface(i,8.258)]);
  const normals=path.map(([a,b],i)=>{
    const from=path[Math.max(0,i-1)][0],to=path[Math.min(path.length-1,i+1)][0];
    return b.clone().sub(a).cross(to.clone().sub(from)).normalize().multiplyScalar(side);
  });
  const point=(p,n,h,c)=>s.vertex(...p.clone().addScaledVector(n,h).toArray(),c,1,foot);
  let last;
  for(let i=0;i<path.length;i++){
    const [a,b]=path[i], normal=normals[i];
    const groove=[point(a,normal,.0014,0x371c11),point(b,normal,.0014,0x58311d)];
    if(last)s.join(last,groove,false);
    last=groove;
    if(i===0)continue;
    const [prevA,prevB]=path[i-1];
    const thread=(t,offset,c)=>{
      const left=prevA.clone().lerp(a,t), right=prevB.clone().lerp(b,t);
      return point(left.lerp(right,offset),normals[i-1].clone().lerp(normal,t),.00218,c);
    };
    s.join([thread(.086,.355,0x745038),thread(.086,.66,0xcc9d6c)],
      [thread(.84,.24,0x70472e),thread(.84,.53,0xc38963)],false);
  }
}

/** Bind-space limb geometry. Keep the unarmed hand on HandL. */
export function limbs(level,bones) {
  const s=new Sculpture(level,bones);
  for(const side of [-1,1]){
    s.mirror=side<0;
    const joints=pair(side);
    arm(s,side,joints);
    leg(s,side,joints);
    boot(s,side,joints);
  }
  s.mirror=true;
  clenched(s,pair(1));
  return s.geometry();
}

/** Parent to ToolPivot, with identity transform (same frame as Weapon). */
export function grip(level) {
  const s=new Sculpture(level);
  clenched(s);
  return s.geometry();
}

// Share the bind-space courses with the other Hearth tailors at bake time.
// The recipient chooses its own tissue volume, cuffs, shoes and grip.
export { Sculpture, arm, leg, boot, clenched, pair };
