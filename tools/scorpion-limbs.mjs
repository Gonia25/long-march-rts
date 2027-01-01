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
const LEATHER=0x693d26, HIDE=0x915632, LACE=0xac7040, SOLE=0x321f18, EDGE=0x482818;
const BRONZE=0x804222, COPPER=0xbe7737, GOLD=0xeaa95b, GLINT=0xffcf80, PATINA=0x513025;
const LAPIS=0x293d63, FAIENCE=0x37958e;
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

// Anatomical landmarks are authored in longitudinal sections, not a row
// of overlapping muscle primitives. The back of the forearm, shoulder
// cap and bicipital groove have different silhouettes on the two axes.
function arm(s,side,j) {
  const d=s.level;
  const wrist=side>0?.010:.020;
  // y, outward centre, forward centre, two radii, value, pigment, finish
  const heel=pole(.854,.399,wrist+.004,0,0,.68,SHADE);
  const joint=[.899,.393,wrist+.002,.038,.041,1.03,SKIN];
  const cuff=[.935,.383,wrist-.002,.054,.052,1.22,COPPER,-1.62];
  const lip=[1.086,.341,-.002,.073,.076,1.16,COPPER,-1.61];
  const elbow=[1.157,.32,-.012,.059,.063,.94,BLUSH];
  const biceps=[1.257,.283,-.001,.073,.085,1.06,SKIN];
  const deltoid=[1.41,.231,.002,.091,.092,1.07,SKIN];
  const cap=pole(1.485,.198,-.003,0,0,.94,SKIN);
  const rows=[
    [heel,joint,[.923,.388,wrist-.002,.041,.045,.78,BLUSH],
      [.949,.378,wrist-.005,.039,.038,.72,BLUSH],
      [1.08,.343,-.002,.061,.064,.52,BLUSH],
      [1.113,.334,-.005,.067,.068,1.03,SKIN],
      [1.143,.325,-.009,.061,.063,1.02,SKIN],
      elbow,[1.18,.311,-.009,.06,.062,.96,SKIN],
      [1.216,.3,-.004,.065,.074,1.02,SKIN],
      biceps,[1.286,.269,.003,.077,.086,1.01,SKIN],
      [1.322,.259,.004,.073,.081,.92,SKIN],
      [1.357,.249,.005,.076,.083,1,SKIN],
      [1.387,.24,.004,.087,.09,1.06,SKIN],
      deltoid,[1.444,.218,-.002,.08,.08,1.09,SKIN],
      [1.47,.208,-.005,.061,.058,1.06,SKIN],cap],
    [heel,joint,cuff,[.974,.372,wrist*.54,.054,.059,.78,BRONZE,-1.53],
      lip,[1.104,.337,-.003,.067,.069,1,SKIN],elbow,biceps,
      [1.306,.263,.004,.079,.081,.98,side>0?COPPER:SKIN],
      [1.346,.253,.003,.073,.08,.94,SKIN],deltoid,cap],
    [heel,joint,cuff,lip,elbow,biceps,deltoid,cap],
    [heel,cuff,lip,elbow,biceps,deltoid,cap],
  ][d];
  const size=[1,1.067,1.15,1.28][d];
  const n=[10,5,4,3][d];
  const course=(slice,mapped=false)=>s.loft(slice,n,([y,x,z,w,h,light,colour,finish=1],u,v,k)=>{
    const front=Math.max(0,v), back=Math.max(0,-v), outer=Math.max(0,u);
    const hollow=Math.exp(-((y-1.164)**2)/.00068);
    const belly=Math.exp(-((y-1.268)**2)/.0038);
    const shoulder=Math.exp(-((y-1.386)**2)/.0027);
    const groove=Math.exp(-((u-.47)**2)/.071)*front*shoulder;
    // The tendon of insertion tapers down the outer arm. The two
    // adjacent folds broaden towards the shoulder, then merge again.
    const septum=outer*Math.exp(-((v-.295)**2)/.066)*belly;
    const insertion=outer*Math.exp(-((y-1.326-.048*Math.abs(v))**2)/.001);
    const flexor=Math.exp(-((y-1.117)**2)/.00061)*front;
    const dx=u*w*size-.0048*septum+.003*insertion;
    const tilt=y>1.17?.353*saturate((1.487-y)/.072):.257;
    // The biceps pulls forward. The flatter triceps has a high outer
    // head and drops into the rear point of the elbow.
    const dz=h*v*size+.009*belly*front**3-.009*groove+.004*flexor-
      (.015*back**3+.009*front)*hollow-.008*belly*back*outer;
    const inner=Math.max(0,-u);
    const plane=.88+.094*u+.066*v+.047*outer*back;
    const muscle=1+.192*belly*front-.38*hollow*front-.32*groove-.219*septum+.082*insertion+.092*flexor;
    const underarm=1-saturate((y-1.226)/.13)*(.53*inner**2+.064);
    const sleeve=side<0?1-.32*saturate((y-1.147)/.095):1;
    const blood=light*plane*muscle*underarm*sleeve;
    if(mapped){
      const uTile=.18+.64*(1-Math.abs(1-2*k/n));
      return s.vertex(side*(x+dx),y+dx*tilt,z+dz,0xffe6d5,.88+.14*u,j.fore,-1.62,
        "metal",uTile,1-saturate((y-.935)/.151));
    }
    return s.vertex(side*(x+dx),y+dx*tilt,z+dz,colour,blood,armBinding(j,y,u,v),finish);
  });
  if(d){
    // Use the same chasing at distance without a second guard mesh.
    const start=rows.indexOf(cuff),end=rows.indexOf(lip);
    course(rows.slice(0,start+1));
    course(rows.slice(start,end+1),true);
    course(rows.slice(end));
    if(side>0 && d===1){
      s.loft([[1.286,.27,.09],[1.326,.259,.087]],5,([y,x,r],u,v,k,i)=>
        s.vertex(x+u*r,y+.345*u*r,.003+v*(r+.009),0xffead6,1,j.arm,-1.59,
          "belt",.19+.57*(1-Math.abs(1-k/2.5)),1-i));
    }
  } else {
    // Both open edges tuck inside the opaque guard.
    course(rows.slice(0,4));
    course(rows.slice(4));
    vambrace(s,side,j,wrist);
    if(side>0)armlet(s,j);
  }
}

// Raised edges, darker returns, segmented copper ribs and a chased
// central panel set into a leather lining. The lip rolls over the rim.
function vambrace(s,side,j,wrist) {
  const rows=[
    [.93,.036,EDGE,0],[.929,.051,BRONZE,-1.49],
    [.934,.055,GOLD,-1.69],[.941,.056,COPPER,-1.6],
    [.945,.053,PATINA,0],[.953,.053,GOLD,-1.67],
    [.959,.052,BRONZE,-1.54],[1.008,.06,COPPER,-1.61],
    [1.067,.073,BRONZE,-1.56],
    [1.071,.074,GOLD,-1.68],[1.076,.074,PATINA,0],
    [1.081,.078,COPPER,-1.66],[1.09,.079,GOLD,-1.7],
    [1.094,.075,BRONZE,-1.48],[1.092,.059,EDGE,0],
  ];
  function point(y,u,v,r) {
    const x=.39-.28*(y-.91), z=wrist-(y-.91)*(wrist+.01)*4;
    return [side*(x+u*r),y+.262*u*r-.082*v*r,z+v*r*1.024];
  }
  // Separate returns and chased faces at a narrow crease. All three
  // corners of each face stay inside a single atlas swatch.
  const roll=([y,r,c,metal],u,v,k)=>{
    const value=(.91+.094*u+.055*v)*(k%3===2?1.21:.99);
    return s.vertex(...point(y,u,v,r),c,value,j.fore,metal);
  };
  s.loft(rows.slice(0,6),12,roll);
  s.loft(rows.slice(5,10),12,([y,r,c,metal],u,v,k,i)=>{
    const rib=k%3===1 && i>0 && i<4;
    const value=(.86+.14*u+.085*v)*(rib?1.19:k%3===2?.68:.95);
    const tileU=.07+.85*(1-Math.abs(1-k/6));
    const tileV=1-(y-.953)/.118;
    const ink=c===BRONZE?0xc99f84:c===GOLD?0xffefcf:0xf9dfbb;
    return s.vertex(...point(y,u,v,r+(rib?.002:0)),ink,value,j.fore,metal,"metal",tileU,tileV);
  });
  s.loft(rows.slice(9),12,roll);
  // A small chased lozenge on the outside of each cuff. Its four facets
  // follow the slope of the guard, so the bezel catches turning light.
  const centre=Math.PI*.25;
  function plaque(height,width,lift,colours){
    return [[0,-1],[1,0],[0,1],[-1,0]].map(([u,v],k)=>{
      const y=1.011+height*v,a=centre+width*u;
      const r=.060+(y-1.008)*(y<1.008?.164:.221)+lift;
      return s.vertex(...point(y,Math.sin(a),Math.cos(a),r),colours[k],1,j.fore,-1.61);
    });
  }
  const low=plaque(.055,.399,.002,[BRONZE,PATINA,BRONZE,BRONZE]);
  const rim=plaque(.047,.326,.008,[COPPER,GOLD,GLINT,COPPER]);
  const gem=plaque(.035,.223,.008,[LAPIS,LAPIS,FAIENCE,LAPIS]);
  const stud=s.vertex(...point(1.011,Math.sin(centre),Math.cos(centre),.074),FAIENCE,1.13,j.fore,-1.58);
  for(const [a,b] of [[low,rim],[rim,gem],[gem,[stud]]])s.join(a,b);
}

function armlet(s,j){
  // Set a narrow strip of the indigo girdle weave into the armlet.
  const courses=[
    [1.283,.072,.77],[1.286,.085,1.12],[1.305,.082,1.06],
    [1.326,.082,1.11],[1.33,.069,.86],
  ];
  s.loft(courses,10,([y,r,value],u,v,k)=>{
    const x=.27-(y-1.284)*.318;
    const t=1-saturate((y-1.286)/.04);
    return s.vertex(x+u*r,y+.345*u*r,.003+v*(r+.009),
      0xfff0d7,value*(.94+.14*u+.08*v),j.arm,-1.59,"belt",.18+.64*(1-Math.abs(1-k/5)),t);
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
    const swell=1+.088*pad;
    x*=swell;
    z*=1+.068*pad;
    y*=left?1.061:1.123;
    const occlusion=.71+.29*pad;
    if(!left)return s.vertex(x,y,z,ink,value*occlusion,null,1);
    const close=x*.96;
    return s.vertex(.399-.967*close+.254*z,.858-.254*close-.967*z,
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
    [-.019,left?-.004:-.017,.001,left?.035:.024,.044,.93],
    [-.003,left?-.006:-.026,0,left?.033:.016,.045,1.03],
    [.012,left?-.006:-.029,.001,left?.029:.013,.043,1.02],
    pole(.025,left?-.003:-.024,.001,0,0,.91),
  ],8,([z,x,y,w,h,light],u,v)=>{
    const root=saturate((z+.061)/.027);
    const ridge=u<0?.0032*root*(1-v*v):0;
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
    s.loft(path,thumb?6:5,([x,y,z,r,light],u,v,k,i)=>{
      if(!k) {
        tangent.subVectors(points[Math.min(i+1,length-1)],points[Math.max(0,i-1)]).normalize();
        across.set(0,thumb?1:-1,0);
        out.crossVectors(across,tangent).normalize();
        across.crossVectors(tangent,out);
      }
      const fold=thumb?i===5:i===2 || i===5;
      const knuckle=i===1 || i===4;
      const ridge=knuckle?.17:fold?-.084:0;
      const a=u*r*(knuckle || thumb?1.057:1.09), b=v*r*((thumb?.984:1.146)+ridge);
      const ink=fold?BLUSH:SKIN;
      // The visible joint ridge and a darker flattened crease where
      // fingers meet survive a tactical camera's subpixel sampling.
      const tone=light*(.82+.24*v+.058*u-.153*u*u)*(knuckle?1.16:fold?.91:1);
      return vertex(x+a*across.x+b*out.x,y+a*across.y+b*out.y,z+a*across.z+b*out.z,ink,tone);
    });
  }
  for(const [y,width,length,bend] of [
    [.032,.0113,.97,-.002],[.010,.0121,1.055,-.0005],[-.012,.0114,1,.001],[-.032,.0101,.89,.0025],
  ]){
    const gap=left?.93:1;
    const z=length*gap, r=width*1.04;
    digit(left?[
      [-.026,y,-.008,r,1],
      [-.031,y,.012*z,r*1.11,1.09],
      [-.021,y,.031*z,r*1.12,1.1],
      [-.003,y,.036*z,r,1.17],
      [.015,y+bend,.031*z,r,1.09],
      [.022,y+bend,.015*z,r*1.02,1.04],
      pole(.013,y+bend,-.004,0,.78),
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
  const tuck=left?-.007:0;
  digit([
    [.005,.015,-.04,.016,.95],
    [.018,.025,-.032,.019,1.04],
    [.026,.034,-.021,.017,1.08],
    [.036,.036,-.006,.014,1.06],
    [.042+tuck,.03,.008,.013,1.11],
    [.042+tuck,.021,.018,.012,.98],
    [.034+tuck,.014,.026,.011,1.14],
    pole(.023+tuck,.007,.031,0,.91),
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
  const heel=[.092,.17,-.021,.049,.054,.67,EDGE];
  const ankle=[.158,.168,-.02,.051,.056,.97,LEATHER];
  const calf=[.324,.16,-.024,.078,.084,1.08,HIDE];
  const top=[.401,.156,-.012,.075,.078,1.26,LACE];
  const neck=[.445,.154,.001,.058,.063,.87,BLUSH];
  const knee=[.508,.15,.011,.069,.069,1.04,SKIN];
  const thigh=[.64,.141,.008,.092,.107,.98,SKIN];
  const hip=[.779,.127,-.003,.042,.054,.51,SHADE];
  const rows=[
    [heel,[.122,.17,-.021,.057,.061,.9,LEATHER],ankle,
      [.19,.166,-.02,.054,.06,1.03,HIDE],
      [.25,.164,-.021,.067,.074,.96,LEATHER],calf,
      [.373,.157,-.016,.071,.077,.98,LEATHER],
      [.378,.157,-.016,.076,.08,.72,EDGE],
      [.384,.157,-.016,.078,.081,1.14,LACE],
      [.393,.156,-.014,.077,.08,.9,HIDE],top,
      [.407,.156,-.011,.064,.071,.76,EDGE],
      [.413,.156,-.009,.063,.07,.72,BLUSH],neck,
      [.478,.151,.006,.064,.065,.96,BLUSH],knee,
      [.536,.147,.014,.07,.074,1.02,SKIN],
      [.568,.144,.012,.075,.088,1,SKIN],
      [.603,.143,.009,.084,.098,1,SKIN],thigh,
      [.696,.136,.002,.073,.082,.7,SKIN],hip],
    [heel,ankle,[.236,.165,-.02,.066,.07,1.1,HIDE],calf,
      [.381,.157,-.015,.072,.077,.84,LEATHER],top,
      neck,knee,thigh,hip],
    [heel,ankle,calf,top,knee,thigh,hip],
    [heel,calf,top,knee,hip],
  ][d];
  function binding(y,v) {
    if(y<.161)return [j.foot,j.shin,saturate((y-.069)/.098)];
    if(y<.45)return j.shin;
    if(y<.575)return [j.shin,j.thigh,saturate(.49+(y-.51)*(8+1.6*v))];
    // Inside the hem the upper thigh turns with the pleats. A fully
    // thigh-weighted rim would pierce them on the high knee of the run.
    return [j.thigh,"Hips",saturate((y-.648)*3.9)];
  }
  function fit(y,x,z,w,h,u,v){
    const peak=Math.exp(-((y-.505)**2)/.00113);
    const mass=Math.exp(-((y-.574)**2)/.003);
    const soleus=Math.exp(-((y-.291)**2)/.0048);
    const front=Math.max(0,v);
    const tear=front*Math.max(0,-u);
    const scale=[1,1.063,1.153,1.292][d];
    const radius=w*scale+.021*mass*tear+.005*soleus*(1-v);
    // Flatten the rear crease. Raise the tendon just below a distinct
    // patella. The line down the shin remains visible under the wraps.
    return [
      side*(x+radius*u),
      y+u*(.011*peak+.009*soleus+.005*mass),
      z+h*v*scale+.013*peak*v**4+.008*mass*front+.006*soleus*front**4,
    ];
  }
  const n=[10,5,4,3][d];
  const course=(slice,tile)=>s.loft(slice,n,([y,x,z,w,h,light,c],u,v,i)=>{
    const bare=y>.409;
    let tone=light*(.94+.107*u+.063*v);
    if(bare){
      // Shadow from the skirt and from the top of the binding,
      // with the cap of the knee rolling into a cooler tendon.
      const tendon=Math.exp(-((y-.481)**2)/.00091);
      const knee=Math.exp(-((y-.514)**2)/.00056);
      const front=Math.max(0,v), back=Math.max(0,-v);
      const upper=saturate((y-.536)/.143);
      const cast=(1-.39*upper*upper)*(1-.25*saturate((.447-y)/.036));
      const cap=1+.15*front**3-.314*tendon*(1-v**4)-.124*Math.max(0,-u);
      tone*=cast*cap*(1+.166*knee*front**4-.28*back*knee);
    }
    const base=tile==="hide" && c===LEATHER?0x704933:c;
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
        const rise=depth*(i===0||i===steps?-.55:1);
        const p=fit(y,q(1),q(2),q(3)+rise,q(4)+rise,u,v);
        const value=(edge>0?1.36:.66)*(.93+.174*u+.105*v);
        next.push(s.vertex(...p,ink,value,binding(y,v),0,"hide",.5-.5*v,.51+.065*edge));
      }
      if(last)s.join(last,next,false);
      last=next;
    }
  }
  // Opposite helices interlock along the midline, one broad and sombre,
  // the other a lighter edge of rawhide with a second turn at the ankle.
  lace(.144,.364,2.6,2,1,.0017,.015,0x966c45);
  lace(.144,.368,2.6,-2,-1,.0033,.01,0xb78862);
  lace(.131,.153,1.3,4,-1,.0046,.009,0x9c7049);
}

// Asymmetric leather last, modelled from heel to toe, with a firm
// outsole, raised welt, high instep and gently upturned nose. The
// lateral seam is wider at the little toe, narrower on the inside.
function boot(s,side,j) {
  const d=s.level;
  // forward, width, upper, sole, centre bias
  const heel=pole(-.103,0,.063,.063,0);
  const back=[-.086,.046,.128,.012,-.003];
  const arch=[-.025,.065,.165,.008,-.002];
  const instep=[.046,.065,.126,.011,-.003];
  const ball=[.109,.072,.089,.009,.001];
  const toe=[.166,.061,.073,.014,-.003];
  const tip=pole(.204,0,.041,.041,-.015);
  const rows=[
    [heel,[-.101,.027,.109,.016,0],back,arch,[.012,.063,.155,.01,-.003],
      instep,[.071,.068,.107,.009,0],ball,[.141,.07,.082,.009,-.001],toe,
      [.187,.045,.064,.021,-.007],tip],
    [heel,back,arch,instep,ball,toe,tip],
    [heel,back,instep,toe,tip],
    [heel,arch,ball,tip],
  ][d];
  // Longitudinal profile. Each section shares the seam with its
  // neighbours. The sole-to-upper edge has a narrow raised return.
  const contour=[
    [0,0,SOLE,.76],[.91,.008,SOLE,.87],
    [1,.193,LACE,.96],[.94,.242,LEATHER,.89],[.86,.649,HIDE,.95],
    [.551,.914,LEATHER,1.28],[0,1,HIDE,1.08],[-.551,.914,LEATHER,1.28],
    [-.86,.649,HIDE,.95],[-.94,.242,LEATHER,.89],[-1,.193,LACE,.96],
    [-.91,.008,SOLE,.87],
  ];
  const width=[1,1.08,1.14,1.31][d];
  const profile=[contour,[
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
      z-.112*dx-.007*x*saturate((z-.125)/.07),
    ];
  };
  s.loft(rows,profile.length,([z,w,h,bias,shift],u,v,i)=>{
    const [x,y,c,light]=w?profile[i]:[0,.5,LEATHER,1.04];
    const p=project(z,w,h,bias,shift,x,y);
    const tone=light*(.91+.106*x+.11*y)*(1-.145*saturate((.117-z)/.1));
    const ankle=saturate((p[1]-.08)*6.2)*saturate((.09-z)*8);
    const base=c===HIDE?0x81573b:c===LEATHER?0x70492e:c;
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
      for(const edge of [1,-1]){
        const z=at+x*skew+edge*halfWidth;
        const k=rows.findIndex(r=>r[0]>=z);
        const first=rows[k-1],end=rows[k];
        const w=saturate((z-first[0])/(end[0]-first[0]));
        const q=n=>first[n]+(end[n]-first[n])*w;
        const high=i===3||i===9?-.003:.0023;
        const p=project(z,q(1)+high,q(2)+high,q(3),q(4),x,y);
        const ankle=saturate((p[1]-.08)*6.2)*saturate((.09-z)*8);
        next.push(s.vertex(...p,edge>0?0xb38054:0x5d3926,1,
          [j.foot,j.shin,ankle],0,"hide",.5+.5*x,.5+edge*.045));
      }
      if(last)s.join(last,next,false);
      last=next;
    }
  }
  strap(.054,.027,.01);
  strap(.095,-.011,.009);
  strap(.136,-.005,.007);
  toeSeam(s,side,j.foot,rows,contour,project);
}

// A narrow saddle seam follows the edge of the vamp. The dark groove
// and twenty-four slanted flax stitches use the existing material and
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
    for(const start of [.068,.568]){
      s.join([thread(start,.35,0x84532f),thread(start,.72,0xedc486)],
        [thread(start+.352,.244,0x724121),thread(start+.352,.622,0xd3985c)],false);
    }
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
