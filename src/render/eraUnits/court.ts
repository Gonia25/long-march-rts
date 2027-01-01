import { BREATHE, Form, OPEN, SIDES, dye, tint, type Motion, type Point } from "./form";
import { Surface } from "./surfaces";
import type { Cut, Sleeve } from "./anatomy";
import type { Look } from "./wardrobe";

// Court cuts are static geometry, requested only for a portrait. The
// target anchors, pose bytes and order of the elbow bend are shared with
// the formation kit. No per-frame inverse kinematics are required.
const K=1.232/1.43;
const darkLeather=0x483125;
const brass=0xd7ac61;
function blend(a:Point,b:Point,t:number):Point{
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
}
function bend(a:Point,b:Point,c:Point,t:number):Point {
  // Replace the sharp join by a tangent fillet. Outside the elbow
  // both sections still hit the exact shoulder and weapon sockets.
  const h=.356;
  if(t<1-h)return blend(a,b,t);
  if(t>1+h)return blend(b,c,t-1);
  const p=(t-1+h)/(2*h);
  return blend(blend(a,b,1-h+h*p),blend(b,c,h*p),p);
}
function normal(x:number,y:number,z:number):Point{
  const r=1/Math.max(.000001,Math.hypot(x,y,z));
  return [x*r,y*r,z*r];
}
function cross(a:Point,b:Point):Point{
  return normal(a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]);
}
function join(f:Form,ring:number,n:number):void {
  for(let i=0;i<n;i++){
    const v=ring+i,w=ring+(i+1)%n;
    f.patch([v-n,w-n,v,w-n,w,v]);
  }
}

/**
 * Deltoid, upper arm, crease and cuff stations follow scorpion-limbs
 * arm() with the source's asymmetric radius pairs. The forearm is
 * resampled along its own direction after the turn at the elbow.
 */
export function portraitSleeve(f:Form,l:Look,c:Cut,s:number,cut:Sleeve,elbow:Point) {
  const {hand,shoulder,glove,mounted}=cut, p=l.period;
  const bare=p===2 || p===4 || p===5 && c.royal;
  const gown=p===3 || p===7;
  const officer=p>7 && p<13;
  const shell=p>=13 || p===6 || l.id==="cataphract";
  const armor=shell && !gown;
  const heavy=armor && !c.soft;
  const k=K*c.weight*(heavy?1.081:gown?1.072:officer?1.019:1.044);
  const n=mounted?7:bare?9:8;
  const u=normal(elbow[0]-shoulder[0],elbow[1]-shoulder[1],elbow[2]-shoulder[2]);
  const v=normal(hand[0]-elbow[0],hand[1]-elbow[1],hand[2]-elbow[2]);
  const w=cross(u,v);
  const shirt=p===5?0x942e24:p===2?c.skin:p===8?0x213051:p===6?0x274074:
    p===7?0x73313a:p===11?0x514d35:p===12?0x9e855f:p===16?0xd4d9d2:
    p===17?0x3e2a4c:p===18?0xf7ecd2:cut.sleeve;
  const band=p===13?0x634563:p===14?0x24554b:p===15?0x822948:p===16?0x31776e:
    armor?p===18?0xd3cbad:l.metal:p<=7?0xb47734:p===8?0x942526:p===9?0x54372b:
    p===12?0x795f3b:p===11?0x63533f:l.lining;
  const edge=p===13?0xc2d9ee:p===16?0xb4dcdc:armor || bare || p===8 || p===9?l.trim:tint(band,1.39);
  const tile=bare?Surface.Grain:gown?Surface.Mantle:armor?Surface.Ceramic:Surface.Gaiter;
  const start=f.mark;
  // t spans shoulder to elbow, then elbow to clenched grip. The
  // lateral axis is constant. The second axis turns around the elbow.
  function course(t:number,rx:number,ry:number,ink:number,value:number,skin=false,metal=false){
    const turn=Math.min(1,Math.max(0,(t-.664)/.65));
    const axis=blend(u,v,turn);
    const q=cross(axis,w);
    const center=bend(shoulder,elbow,hand,t);
    // Ease a soft sleeve into its yoke rather than ending with a hard
    // corner at the hinge. Keep this inside the fixed shoulder socket.
    const taper=Math.max(0,.288-t);
    const drop=.112*taper;
    const ring=f.mark;
    for(let i=0;i<n;i++){
      const angle=i*2*Math.PI/n;
      const a=Math.cos(angle),b=Math.sin(angle);
      const twist=s*a;
      const front=Math.max(0,-b),outer=Math.max(0,twist);
      const mass=Math.exp(-Math.pow((t-.618-.057*twist)/.195,2));
      const crease=Math.exp(-Math.pow((t-1)/.094,2));
      const peak=Math.exp(-Math.pow((t-.152)/.16,2));
      const cloth=skin || metal?0:.042*Math.sin(4*angle+3*t);
      const seam=Math.max(0,1-Math.abs(t-1.368)/.287);
      const inset=armor?seam*.012*(i%2?1:-.42):p===9?seam*.006:0;
      const x=a*k*(rx*(1+cloth)+.007*mass*outer+.003*peak+inset);
      const y=b*k*(ry*(1+cloth)+.009*mass*front*front-.013*crease*front+.004*peak+inset);
      const light=value*(1+.088*(a*w[1]+b*q[1])+.069*a*s-.133*front*crease+cloth);
      f.vertex(center[0]+w[0]*x+q[0]*y-s*drop,center[1]+w[1]*x+q[1]*y-.009*taper,
        center[2]+w[2]*x+q[2]*y,ink,light,BREATHE,.5+.455*a,
        skin?.692:.054+.881*Math.max(0,t)/1.846,tile,skin?1:metal?2:0);
    }
    if(ring!==start)join(f,ring,n);
  }
  const shoulderInk=bare && p!==5?c.skin:dye(shirt,2);
  course(-.178,.046,.054,shoulderInk,.957,bare);
  course(-.051,.086,.086,shoulderInk,1,bare);
  course(.117,.098,.097,shoulderInk,1.05,bare);
  course(.321,.079,.084,bare?dye(band,1):dye(shirt,2),1.022,false,bare);
  course(.39,.081,.084,bare?edge:dye(shirt,2),1.131,false,bare);
  course(.438,.074,.08,bare?c.skin:dye(tint(shirt,.936),2),.912,bare);
  course(.602,.077,.087,bare?c.skin:dye(shirt,2),1.067,bare);
  course(.795,.068,.071,bare?c.skin:dye(tint(shirt,.868),2),.995,bare);
  course(.99,.063,.069,bare?c.skin:dye(shirt,2),.91,bare);
  const flare=gown?p===7?.039:.022:p===15?.019:p===18?.012:0;
  course(1.146,.068+flare*.471,.071+flare*.38,bare?c.skin:dye(shirt,2),1.015,bare);
  course(1.237,.072+flare,.074+flare,edge,1.082,false,!gown);
  course(1.31,.07+flare,.071+flare,p===5?dye(band,1):band,.961,false,!gown);
  course(1.521,.058+flare,.062+flare,band,1.038,false,!gown);
  course(1.677,.051+flare,.055+flare,edge,1.084,false,!gown);
  course(1.726,.047,.049,gown?darkLeather:band,.849);
  course(1.846,.041,.042,glove,1.023,glove===c.skin);
  const anchor=f.vertex(...blend(shoulder,elbow,-.219),shoulderInk,.873,
    BREATHE,.5,.036,tile);
  for(let i=0;i<n;i++)f.triangle(start+(i+1)%n,start+i,anchor);

  // Orient the knuckle row along the grasped prop. The opposite
  // hand closes less unless it also has a grip (reins, folio, glasses).
  const bareHand=glove===c.skin;
  const resting=s>0 && !mounted && p!==7 && p!==12 && p!==18;
  const open=p===18 || p===14 && s<0 || resting && (p===15 || p===16 || p===2);
  const horizontal=p===7 || p===12 || p===18 || mounted && s>0;
  const aim:Point=resting?[-s*.217,.866,.364]:
    horizontal?[.963,.133,.231]:p===10?[-.826,.551,.139]:p===2?[-.323,.957,.12]:
    p<=6?[-.136,.957,.336]:[.004,.997,.086];
  const bAxis=cross(v,aim),aAxis=cross(bAxis,v);
  const outward=s<0?1:-1;
  const size=K*(.761+.239*c.weight)*(mounted?1.13:1.063);
  const local=(a:number,b:number,d:number):Point=>[
    hand[0]+size*(a*aAxis[0]+b*bAxis[0]+d*v[0]),
    hand[1]+size*(a*aAxis[1]+b*bAxis[1]+d*v[1]),
    hand[2]+size*(a*aAxis[2]+b*bAxis[2]+d*v[2]),
  ];
  const root=f.mark, fingers=8;
  const tone=bareHand?tint(glove,1.046):tint(glove,1.268);
  // A hollow palm, broad metacarpal ridge, heel of hand and first
  // knuckles. Pull the back of the hand forwards at the index finger.
  for(const [depth,width,thickness,roll,light] of [
    [-.074,.034,.034,0,.862],[-.046,.048,.038,.005,.975],
    [-.023,.057,.042,.01,1.097],[.009,.055,.033,.016,1.133],
    [.027,.046,.023,.017,.922],
  ] as const){
    const row=f.mark;
    for(let i=0;i<fingers;i++){
      const angle=i*2*Math.PI/fingers;
      const a=Math.cos(angle),b=Math.sin(angle);
      const pad=Math.max(0,a*b*outward);
      const point=local(a*width,b*thickness+outward*(roll+.009*pad),
        depth+.009*a-.004*b*b);
      f.vertex(...point,tone,light*(.952+.118*b*outward+.052*a),BREATHE,
        .5+.482*a,.552+depth*3.8,Surface.Grain,bareHand?1:0);
    }
    if(row!==root)join(f,row,fingers);
  }
  const tip=f.vertex(...local(.004,outward*.011,.041),tone,.883,
    BREATHE,.5,.842,Surface.Grain,bareHand?1:0);
  for(let i=0;i<fingers;i++)f.triangle(tip-fingers+i,tip-fingers+(i+1)%fingers,tip);
  // Curl the four fingers from the tendons to under the grip, each
  // with its own length and splay. Narrow dark creases sit between
  // the finger pads. The thumb opposes them on the inner side.
  f.surface=Surface.Grain;
  for(let i=0;i<4;i++){
    const t=(i-1.5)/1.5;
    const r=size*(i===0?.0111:i===1?.0122:.0132);
    const a=t*.039,reach=(i===1 || i===2?.060:i===0?.042:.054);
    const curl=open?.054:resting?.032:mounted && s>0?.021:0;
    const d=i===0?-.008:i===1?-.003:i===3?.003:0;
    const pad=tint(tone,i===0?.826:i===2?1.092:.985);
    f.bend([[local(a,outward*.039,-.007+d),r*.96,tint(pad,.937)],
      [local(a,outward*.038,.026+d),r*1.137,tint(pad,1.123)],
      [local(a+t*curl*.206,outward*(.018+curl*.344),reach+curl),r,pad],
      [local(a+t*curl*.276,outward*(-.021+curl*.462),reach-.008+curl*1.27),r*.831,tint(pad,.789)]],4,1);
  }
  f.bend([[local(.014,-outward*.023,-.053),.023*size,tone],
    [local(.054,-outward*.028,-.02),.022*size,tint(tone,1.091)],
    [local(.049,-outward*.043,.009),.018*size,tone],
    [local(resting?.039:.023,-outward*.029,.033),.014*size,tint(tone,.917)]],5,1);
}

// Longitudinal boot contours from scorpion-limbs boot(). The welt is
// sewn to a narrow heel. Turning the entire last avoids the old gap
// between the instep and the translating lower leg.
const last=[
  [-.095,.022,.09,.015,0],[-.081,.04,.113,.012,-.003],
  [-.025,.057,.151,.008,-.002],[.012,.056,.139,.01,-.003],
  [.046,.058,.112,.011,-.003],[.109,.066,.081,.009,.001],
  [.166,.06,.068,.011,-.003],[.192,.042,.058,.014,-.007],
] as const;
const outline=[
  [-.855,.006],[.855,.006],[1,.143],[.886,.614],[.56,.915],
  [0,1],[-.56,.915],[-.886,.614],[-1,.143],
] as const;
function boot(f:Form,s:number,foot:number,lead:number,angle:number,w:number,leg:Motion,
  leather:number,sole:number):void {
  const start=f.mark, n=outline.length;
  for(const [z,width,h,base,bias] of last){
    const row=f.mark;
    for(const [a,b] of outline){
      const x=.944*w*(a*width+s*bias);
      const y=(base+b*(h-base))*K*.992-(1-b)*.032;
      const ink=b<.1?sole:b<.2?tint(leather,1.35):b>.85?tint(leather,1.164):leather;
      f.vertex(foot+angle*z*K+x,y,lead+z*K*.906-angle*x,ink,.879+.159*b+.073*s*a,
        leg,.5+.49*a,(z+.107)/.325,Surface.Grain,0);
    }
    if(row!==start)join(f,row,n);
  }
  const tip=f.vertex(foot+s*.004+angle*.157,.017,lead+.159,leather,1,leg,.5,.997,Surface.Grain);
  const heel=f.vertex(foot-angle*.086,.032,lead-.086,sole,.78,leg,.5,.004,Surface.Grain);
  for(let i=0;i<n;i++){
    const j=(i+1)%n;
    f.triangle(start+j,start+i,heel);
    f.triangle(tip-n+i,tip-n+j,tip);
  }
  f.pose=leg;
  f.surface=Surface.Gaiter;
  const welt=tint(leather,.71), seam=tint(leather,1.64);
  const weltAt=(x:number,y:number,z:number):Point=>[foot+angle*z+x*w,y,lead+z-angle*x*w];
  f.ribbon([ [weltAt(-.058,.039,.057),weltAt(-.058,.038,.037),welt,welt],
    [weltAt(-.027,.082,.061),weltAt(-.024,.093,.037),welt,seam],
    [weltAt(.027,.082,.061),weltAt(.024,.093,.037),welt,seam],
    [weltAt(.058,.039,.057),weltAt(.058,.038,.037),welt,welt] ],false);
}

// The four value columns are bind height, lateral centre, transverse
// radius and depth. Convert to March's alternating diagonal gait while
// retaining the high calf, narrow tendon and patellar flare.
const lower=[
  [.095,.17,.045,.051],[.158,.168,.045,.049],[.236,.165,.059,.063],
  [.324,.16,.076,.077],[.373,.157,.069,.073],[.384,.157,.074,.077],
  [.401,.156,.072,.076],[.412,.156,.064,.071],[.445,.154,.057,.061],
  [.478,.151,.062,.062],[.508,.15,.068,.066],[.536,.147,.066,.072],
  [.568,.144,.074,.085],[.603,.143,.081,.096],[.64,.141,.091,.104],
  [.734,.127,.073,.087],[.824,.113,.063,.076],
] as const;
export function portraitStride(f:Form,l:Look,c:Cut,s:number,foot:number,lead:number,
  angle:number,kx:number,kz:number,w:number,leg:Motion,leather:number,sole:number,
  binding:number,trouser:number,robe:boolean):void {
  boot(f,s,foot,lead,angle,w,leg,leather,sole);
  const p=l.period, antique=p<=5;
  const n=antique?8:7, root=f.mark;
  const ceremonial=p===2 || p===4;
  const title=p===2?0x1b4b52:p===4?0x4d2c21:p===9?0x382719:p===10?0x241d1d:
    p===11?0x3e342a:p===12?0x765a34:p===13?0x462737:p===14?0x234036:
    p===16?0x193a41:p===17?0x473548:p===18?0x785639:leather;
  const trim=p===16?0xbcf1e8:p===13?0xb4bddc:p>=14?l.trim:binding;
  for(const [y,x,rx,rz] of lower){
    if(robe && y>.445)break;
    const below=Math.max(0,Math.min(1,(.508-y)/.35));
    const thigh=Math.max(0,Math.min(1,(y-.508)/.297));
    const upper=Math.max(0,(x-.12)/.03);
    const px=kx+(foot-kx)*below+(s*.105*c.hips-kx)*thigh;
    const pz=kz+(lead-.017-kz)*below+(.016+lead*.081-kz)*thigh;
    const stride=below*.128+.122*(1-thigh);
    const phase:Motion=[s*stride,stride*.524,.033*(1-below)+.036*thigh];
    const peak=Math.exp(-Math.pow((y-.51)/.028,2));
    const calf=Math.exp(-Math.pow((y-.296)/.071,2));
    const welt=y===.384 || y===.401;
    const skin=y>.412 && antique;
    const ink=welt?ceremonial?brass:trim:y<.158?leather:y<.384?title:y<=.412?sole:trouser;
    const mark=f.mark;
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n,u=Math.sin(a),v=Math.cos(a);
      const front=Math.max(0,v),outer=Math.max(0,s*u),back=Math.max(0,-v);
      const mass=Math.exp(-Math.pow((y-.583-.016*s*u)/.051,2));
      const radius=rx+(.008*back+.003)*calf+.004*peak*(1-v*v)+
        .004*mass*outer-.028*thigh*Math.max(0,upper-.87);
      const facet=.018*peak*front*front+.009*front*mass-.011*back*calf;
      const wrap=(ceremonial?1.107:l.period>10?1.039:1.057);
      const dx=u*radius*w*wrap,dz=(v*rz+facet)*w*wrap;
      const shadow=Math.min(1.079,1.142-.242*thigh);
      const edge=p>=13?.036*front*(1-y):p===4?.027*outer:p===2?.024*front:.009*outer;
      const shin=y>.21 && y<=.412, toe=shin && (p===17 || p===4) && front>.85;
      f.vertex(px+dx+angle*dz*below,y*K+.009*s*u*(peak+calf)+(shin?edge:0),
        pz+dz-angle*dx*below,toe?trim:ink,shadow*(.929+.084*front+.067*outer),
        phase,.5+.467*u,skin?.686:Math.min(.956,y*1.35),
        p>=13 || c.exo?Surface.Ceramic:Surface.Gaiter,skin?1:welt && ceremonial || toe?2:0);
    }
    if(root!==mark)join(f,mark,n);
  }
}

// Corresponding stations of scorpion-regalia body(). Changes in ease,
// projected shoulders and cloth drag are local garment allowances.
const corset=[
  [.952,.162,.122,0],[1.046,.161,.12,0],[1.14,.17,.126,-.002],
  [1.222,.185,.131,.001],[1.318,.201,.145,.006],[1.386,.219,.145,.007],
  [1.423,.23,.13,.003],[1.466,.185,.106,-.002],[1.497,.076,.071,.003],
] as const;
const fields:readonly number[]=[
  0,0,0xe1d3b3,0x492b26,0xe3d7b1,0x6d4130,0x293e6a,0x643337,0x1c2b45,
  0x1f2b3d,0x504d46,0x58583e,0xb59367,0x462d3d,0x284c56,0x57314d,
  0x335860,0x392840,0xefe6cd,
];
const skirts:readonly number[]=[
  0,0,0xf4e6c5,0x7f3a2b,0x855123,0xa43123,0x344b6f,0x562338,0xe9d6b6,
  0x1a293e,0x4f453a,0x455037,0x927350,0x411f33,0x203843,0x462a52,
  0x144457,0x243050,0x314561,
];

export function portraitCoat(f:Form,l:Look,c:Cut,h:number,w:number,jacket:number,belt:number,
  hem:number,cloth:Surface,robe:boolean,mounted=false):void {
  const p=l.period;
  const field=c.royal?fields[p]!:jacket;
  const skirt=c.royal?skirts[p]!:hem;
  const tiled=p===5 || p===6;
  const hard=tiled || p>=15;
  const waist=K*.162*c.weight*(c.soft?.953:1)+.024;
  const depth=.144;
  const offset=mounted?.038:c.look;
  const tailored=p>=8 && p<=14;
  const bias=p===13?-.028:p===9?.021:c.soft?-.013:.005;
  const turn=p===2?-.041:p===7?.041:mounted?.037:.021;
  const n=mounted?12:16;
  // A pleat starts shallow at the waist and rolls over the leading leg.
  // The dark underside and gilt hem share the outer skirt silhouette.
  const lip=tailored?tint(skirt,1.097):p===18?0xffe4a6:l.trim;
  const edge=f.freeEdge(Math.min(.495,.835-h));
  const lower=f.mark;
  function skirtRow(t:number,rise:number,ink:number,v:number,welt=false) {
    const mark=f.mark;
    const pose:Motion=mounted || t>=.773 ? BREATHE : [edge[0]*(1-t),edge[1],edge[2]];
    const fold=1-t;
    const a0=mounted?.179:tailored?p>=13?.191:.183:robe?Math.min(.292,w*.786):Math.min(.241,w*.887);
    const b0=mounted?.163:robe?.264:tailored?.156:p>=10?.216:.22;
    const width=waist+(a0-waist)*fold+(tailored?.017:.019)*Math.sin(Math.PI*t);
    const length=depth+(b0-depth)*fold+(tailored?.009:.023)*Math.sin(Math.PI*t);
    for(let i=0;i<n;i++) {
      const a=i*2*Math.PI/n;
      const x=Math.sin(a),z=Math.cos(a);
      const pleat=Math.cos((mounted?6:p===3?8:p===7 || p===18?4:6)*a+.631*fold-.336*z);
      const shape=(tailored?.002:.006+.015*fold)*pleat+.004*Math.sin(5*a+.82*t);
      const back=Math.min(0,z);
      const sweep=p===7?-.067:p===3?.069:p===15?-.059:p===17?.073:p===18?.046:tailored?.008:.027;
      const lift=fold*(x*sweep+.012*Math.cos(3*a+turn)+.006*pleat+back*.031);
      const intensity=1-.113*x*x+(tailored?.043:.173)*pleat*fold+.059*z;
      const front=Math.max(0,z);
      const seam=tailored?front**12*(p===13?.139:.031):
        p===18?.148*front**6:p===16?.203*Math.max(0,Math.cos(a-.44))**6:
        p===15?.131*front**5:p===2?.044*front**8:0;
      const color=welt?ink:i===0 && p===18?0x394c74:p===18 && i===15?0xd4b580:
        p===17 && (i===3 || i===13)?0xb67d4d:p===16 && i===2?0xd5f4dd:
        p===15 && front>.83?0x763551:(p===2 || p===4 || p===5)?dye(ink,3):ink;
      f.vertex((width+shape)*x,(1-t)*h+.821*t+lift+rise+seam*fold,
        (length+shape)*z+.018+(tailored?.024:.058)*x*fold+.044*back*fold, color,
        intensity,pose,.5+.461*x,v,p===6?Surface.Scale:tailored?Surface.Grain:Surface.Mantle,welt && !tailored?3:0);
    }
    if(mark!==lower)join(f,mark,n);
  }
  skirtRow(0,0,tint(skirt,.649),.002);
  skirtRow(0,.015,lip,.046,true);
  skirtRow(0,.032,tint(skirt,1.051),.116);
  if(!mounted)skirtRow(.333,.012,skirt,.314);
  skirtRow(.736,0,skirt,.665);
  skirtRow(1,0,dye(tint(skirt,.706),2),.94);

  // Shape the upper assembly from the high waist through the ribcage.
  const shirt=f.mark;
  for(let j=0;j<corset.length;j++){
    const [y,r,d,shift]=corset[j]!;
    const mark=f.mark;
    const t=j/(corset.length-1),high=j===8;
    for(let i=0;i<n;i++) {
      const a=2*Math.PI*i/n;
      const x=Math.sin(a),z=Math.cos(a);
      const front=Math.max(0,z);
      const roll=Math.cos(7*a+t*2.3+Math.sin(a*4+t*4))*.004;
      const pull=.005*Math.cos(23*t+x*7+.8*Math.sin(6*a-t*4))*(1-t);
      const relief=hard?(i%2?.004:0):roll+pull;
      const value=.989+roll*17+pull*12-.091*x*x-.089*(1-t)**2;
      const width=r*K*c.weight+(high?.021:hard?.032:.021)+relief;
      const thick=d*K+(high?.022:hard?.041:.028)+relief;
      const center=.018+(offset-.018)*Math.min(1,t*1.76);
      const collar=high && p!==2 && p!==7;
      const shoulder=j===6 || j===7;
      const seam=p===17 && (i===0 || i===2 || i===14) && j>=1 || p===16 && i===15 && j>=3;
      const silk=p===13 && i===2 || p===14 && i===14 || p===15 && i===1;
      const color=collar?belt:seam?p===16?0xc3ebe6:0xc68544:silk?l.trim:
        shoulder?dye(field,3):p>=13 && j>3?field:dye(field,1);
      f.vertex(width*x+bias*t*.336,y*K-.017*x*x*t*t+(high?.021:0),
        center+shift+thick*z-turn*x*t-.016*front**5*t,color,value,BREATHE,
        .5+.479*x,.175+.817*t,hard?p===6?Surface.Scale:Surface.Ceramic:
          tailored?Surface.Webbing:cloth,collar?2:hard?2:0);
    }
    if(mark!==shirt)join(f,mark,n);
  }
  // A separate turned belt hides the change in drape and texture.
  const cinch=p===2?0x236e72:p===7?0x942c25:p===8?0xc1b3a5:p<13?darkLeather:l.lining;
  const hardware=p===6 || p===11?l.metal:l.trim;
  f.surface=Surface.Grain;
  f.loft("y",[
    [0,.805,.018,waist+.011,depth+.007,tint(cinch,.663)],
    [0,.824,.018,waist+.017,depth+.012,cinch],
    [0,.873,.017,waist+.014,depth+.011,cinch],
    [0,.886,.017,waist+.008,depth+.005,hardware],
  ],mounted?10:12,OPEN);
  const x=p===2?-.057:p===7?.076:p===9?.084:p===13?-.056:0;
  if(!mounted){
    f.surface=Surface.Rivet;
    f.loft("z",[[x,.85,.154,.057,.038,tint(hardware,.723)],
      [x,.85,.177,.05,.032,hardware]],6,1,Surface.Grain,p>13?Surface.Orbit:Surface.Sun);
  }
  if(!mounted && c.royal){
    if(p===2 || p===3 || p===7 || p>=15)tabard(f,l,h);
    else if(p===4)skirtStrips(f,l);
  }
}

// The court panel turns over the leading leg and narrows into the
// buckle. Keep a distinct royal colour and two finer piping seams.
function tabard(f:Form,l:Look,h:number):void {
  const p=l.period;
  const root=f.mark;
  const width=p===2?.106:p===3?.123:p===7?.079:p===15?.121:p===16?.093:p===17?.142:.092;
  const tintA=p===2?0x146c74:p===3?0x373968:p===7?0x6a182a:
    p===15?0x7e2852:p===16?0x3d6061:p===17?0x3c2859:0x122951;
  const mesh=p===2?Surface.Palmette:p===3?Surface.Wings:p===7 || p===15?Surface.Rosette:
    p===17?Surface.Star:Surface.Orbit;
  const hem=p===2?h-.114:p===16?h+.029:p===18?h-.063:h-.022;
  const high=.823;
  for(const t of [0,.073,.312,.601,.837,1]) {
    const z=(p===2?.287:.319)*(1-t)+.17*t+.027*Math.sin(Math.PI*t);
    for(let i=0;i<7;i++) {
      const u=(i-3)/3, a=Math.abs(u);
      const seam=a>.95 || t===0;
      const value=t===.073?l.metal:seam?l.trim:tintA;
      const drift=p===16?-.077:p===7?-.041:p===15?.048:0;
      const x=u*width*(1.042-.422*t)+drift*(1-t);
      const y=hem+t*(high-hem)+(1-t)*(a*.041+.017*u);
      f.vertex(x,y,z-.024*a+.032*u*(1-t)+.009*Math.cos(u*7),
        value,1.067-.121*a,BREATHE,i/6,t,mesh,seam?3:0);
      if(i && t){
        const v=f.mark-1;
        f.patch([v-8,v-7,v-1,v-7,v,v-1]);
      }
    }
  }
  f.drape(root,high,high-hem);
}

function skirtStrips(f:Form,l:Look):void {
  const root=f.mark;
  f.surface=Surface.Gaiter;
  for(const s of SIDES)for(let i=0;i<5;i++){
    const a=s*(i+.5)*.337;
    const point=(da:number,y:number,r:number):Point=>[
      r*Math.sin(a+da),y+.039*Math.sin(a)+.023*Math.cos(11*a),
      .024+r*Math.cos(a+da)+.038*Math.sin(a),
    ];
    f.ribbon([[point(-.114,.418,.261),point(.114,.418,.261),l.trim,l.trim],
      [point(-.161,.459,.257),point(.161,.459,.257),dye(0x945023,1),dye(0x65351c,1)],
      [point(-.17,.668,.237),point(.17,.668,.237),dye(0x773815,1),dye(0x672d1b,1)],
      [point(-.148,.806,.181),point(.148,.806,.181),0x813a1f,l.trim]],false);
  }
  f.drape(root,.813,.402);
}
