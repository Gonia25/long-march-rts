import { shells } from "./carapace";
import { portraitCoat, portraitSleeve, portraitStride } from "./court";
import { BREATHE, Form, SIDES, dye, tint, type Motion, type Point } from "./form";
import { Surface } from "./surfaces";
import type { Costume, Look } from "./wardrobe";

/**
 * March cut of the original Hearth anatomy, in bind metres, +Z forward.
 * Source stations are from scorpion-limbs.mjs (arm, leg, boot, clenched),
 * scorpion-regalia.mjs (corset) and scorpion-face.mjs (distance). Keep a
 * few defining planes per feature, omit everything covered by a garment.
 * No rig, animation texture or runtime skeleton is added to March.
 */
const bind={
  hips:.96, thigh:[.12,.95,0], shin:[.15,.51,.01], ankle:[.17,.12,-.02],
  shoulder:[.21,1.43,0], elbow:[.32,1.16,-.01], wrist:[.39,.91,.01], head:1.59,
} as const;
const K=1.232/bind.shoulder[1]; // The existing March grip hinge is fixed here.
const honey=0xdba36e, ochre=0xbe7953, umber=0x965c39, almond=0xd49a73, linen=0xead6ad;
const complexions:Record<string,number>={
  hero_a2:0xa95e36, hero_a3:0xb87246, hero_a4:0xda9865, hero_a5:0xc5825d,
  hero_a6:0xdb9b6f,hero_a7:0xbb754f,hero_a8:0xd79a75,hero_a9:0xc78161,
  hero_a10:0xd49969,hero_a11:0xc78563,hero_a12:0xcf9068,hero_a13:0xd99c73,
  hero_a14:0xc4875e,hero_a15:umber,hero_a16:0xb16b49,hero_a17:0xaf7656,hero_a18:0xe0a27d,
  flint_spearman:0xae6945,shortbowman:ochre,copper_axeman:0xbb764a,
  storm_caller:0xb77851,scout_rider:0xb36f41,horse_archer:0xc38a5a,scout_hound:umber,
  alloy_phalanx:0xc98352,temple_oracle:0xb2724c,composite_bow:0xc8915d,
  merc_sellsword_pike:0xc28659,merc_desert_raider:0x9c5b39,merc_veiled_blade:0xbb794b,
  cataphract:ochre,legionary:0xc2845e,bastion_swordsman:honey,field_medic:0xc4825d,
  merc_privateer_sapper:0x945537,assault_grenadier:0xbf8050,heavy_mg:0x855038,
  at_rifleman:0xb46c42,manpads_squad:0x8e543c,trauma_team:0xa05f37,assault_marine:0xc0835c,
  psi_splicer:0xbd8468,merc_venom_hitman:0xb76846,merc_contract_marksman:0xa47553,
};
const slender=new Set(["shortbowman","composite_bow","scout_hound","horse_archer","field_medic",
  "psi_splicer","scout_rider","sharpshooter","matchlock_gunner","trench_rifleman","field_chaplain"]);
const tailored=new Set(["hero_a13","hero_a15","hero_a16","hero_a18","temple_oracle","field_medic",
  "psi_splicer","trauma_team","merc_veiled_blade","merc_phantom_saboteur","bio_restorer"]);
const massive=new Set(["hero_a3","hero_a6","hero_a7","hero_a12","hero_a17","hero_a11",
  "bastion_swordsman","copper_axeman","assault_grenadier","trench_stormtrooper",
  "exo_trooper","synth_construct","singularity_vanguard","pulse_vanguard","cataphract"]);
const constructed=new Set(["singularity_avatar","singularity_harbinger","singularity_harmonizer",
  "singularity_vanguard","synth_construct"]);

export function cut(l:Look,role:Costume) {
  const {id,period}=l;
  const light=slender.has(id) || role==="marksman" || role==="assassin";
  const broad=massive.has(id) || role==="heavy" || role==="shield";
  const soft=tailored.has(id), machine=constructed.has(id);
  const civil=role==="healer" || role==="oracle";
  const royal=role==="leader";
  const mail=role==="blade" || role==="shield" || role==="spear" && period>=4;
  const exo=period>=13 && !soft && !royal;
  const weight=machine?(broad?1.16:.921):soft?.9:broad?1.123:light?.906:royal?1.033:1;
  const hips=soft?1.022:light?.94:broad?1.055:1;
  const crouch=role==="assassin" || role==="marksman";
  const look=royal?period===9?.062:period===2?.012:.03:crouch?.105:role==="bow"?.072:
    role==="longarm" || role==="heavy"?.069:role==="launcher"?.026:civil?.031:.052;
  const reach=royal?period===2 || period===17?.193:period===9?.087:.142:
    role==="bow"?.157:crouch?.175:civil?.081:role==="blade" || role==="spear"?.154:
    role==="heavy"?.14:role==="longarm"?.123:.113;
  const skin=machine?linen:complexions[id]??(period<=5?ochre:almond);
  const neck=soft?.947:royal?period===9?.952:period===7?1.066:1.033:light?.972:broad?1.044:1;
  const hair=id==="hero_a4"?0x966136:id==="hero_a13"?0x391c24:id==="hero_a14"?0x593120:
    id==="hero_a16"?0xe1e4dc:id==="hero_a17"?0x756859:id==="hero_a18"?0x1e1828:
    id==="psi_splicer"?skin:id==="shortbowman"?0x44291c:id==="scout_rider"?0x211913:
    id==="elder_prophet" || id==="storm_caller"?0xbbad91:id==="field_medic"?0x714026:0x35231c;
  return {weight,hips,look,reach,skin,neck,hair,light,broad,soft,machine,royal,mail,exo,civil,crouch};
}
export type Cut=ReturnType<typeof cut>;

// A turned toe, flat heel, calf swell and narrow tendon. The two feet
// keep the stock lift and stride weights. Only the opening above the
// knee extends into the skirt. A full robe needs no concealed thighs.
export function gait(f:Form,l:Look,role:Costume,c:Cut,robe:boolean):void {
  const {id,period:p}=l;
  const frame=p>=13?shells[id]:undefined;
  const antique=p<=5, steel=p===6 && c.mail, hard=steel || c.exo || c.machine;
  const wrapped=antique || p===10 || p===11;
  const veteran=p>=10 && p<=12;
  const field=role==="launcher" || role==="heavy";
  const leather=frame?tint(frame.shade,1.273):antique?0x895236:p===8?0x5c402e:p>=12?0x49453c:0x563b29;
  const sole=frame?tint(frame.shade,.683):hard?0x272a30:0x33221a;
  const binding=frame?tint(frame.enamel,.946):c.machine?l.metal:p===5?0x80512d:antique?0x926234:
    id==="trench_rifleman"?0xad9266:id==="trench_stormtrooper"?0x66563f:
    id==="heavy_mg"?0x676a4c:id==="trauma_team"?0x745941:
    wrapped?tint(l.cloth,1.136):
    steel?l.metal:id==="assault_marine"?0x998566:tint(leather,1.35);
  const trouser=frame?frame.shade:hard?l.lining:antique?c.skin:id==="line_musketeer"?0xe0cead:id==="assault_grenadier"?0xd6c5a6:
    id==="breech_rifleman"?0x435d78:id==="at_rifleman"?0x5d634e:id==="aa_gun_squad"?0x6e725b:
    id==="smg_trooper"?0x8d7959:id==="assault_marine"?0x4f5b4c:id==="bazooka_squad"?0x6d7355:
    id==="manpads_squad"?0x5d6751:id==="autocannon_squad"?0x424851:
    p===6?0x53483d:p>=10?tint(l.cloth,.83):l.lining;
  const bootWidth=frame?frame.mask==="cowl"?1.011:c.machine?1.284:frame.mask==="petal"?1.035:1.138:
    hard?1.152:veteran?1.115:1;
  const w=K*(c.broad?1.17:c.light?1.028:c.soft?.983:1.073)*bootWidth;
  // Keep the crew stance inside both planted carrier feet.
  const spread=id==="aa_gun_squad" || id==="de_aa_squad"?.158:c.machine?.222:c.crouch?.211:c.civil?.126:c.royal?p===9?.14:p===2 || p===17?.204:.176:
    role==="longarm"?p===8?.145:veteran?.182:.166:field?.201:bind.ankle[0];
  const armored=id==="exo_trooper" || id==="assault_marine";
  for(const s of SIDES){
    const leg:Motion=[s*.25,.131,0], knee:Motion=[s*.126,.066,.022];
    const foot=s*spread, lead=s*c.reach;
    const outer=s<0?-.19:.12;
    const kick=(x:number,z:number)=>foot+x*w+outer*z;
    const shade=frame?s>0?frame.enamel:tint(binding,.785):hard && s>0?l.shell:binding;
    const kx=s*(bind.shin[0]-.016+.7*(spread-bind.ankle[0]));
    const kz=(c.crouch?.086:c.royal?.039:.056)+lead*.629;
    const tile=frame && frame.mask==="cowl"?Surface.Webbing:hard?Surface.Ceramic:Surface.Gaiter;
    f.surface=tile;
    if(!f.close){
      // Keep the forward shoe longer than the heel. Stagger the two
      // front corners so that even this three-point section has a toe.
      const start=f.mark;
      f.vertex(kick(-.061,.137),-.026,lead+.14,leather,.91,leg,0,0);
      f.vertex(kick(.057,.127),-.026,lead+.129,leather,1.12,leg,1,0);
      f.vertex(foot,-.026,lead-.077,sole,1,leg,.5,0);
      const r=hard?.099:.082;
      f.vertex(kx-r,.41,kz+.064,shade,.85,knee,0,.51);
      f.vertex(kx+r,.433,kz+.055,shade,1.1,knee,1,.51);
      f.vertex(kx,.407,kz-.108,binding,.83,knee,.5,.51);
      const px=s*bind.thigh[0]*c.hips;
      f.vertex(px-.117*w,.718,.096,trouser,1,BREATHE,0,1);
      f.vertex(px+.117*w,.72,.097,trouser,1,BREATHE,1,1);
      f.vertex(px,.764,-.132,trouser,.57,BREATHE,.5,1);
      strip(f,start,3);strip(f,start+3,3);
      continue;
    }
    if(f.inspection){
      portraitStride(f,l,c,s,foot,lead,outer,kx,kz,w,leg,leather,sole,binding,trouser,robe);
      continue;
    }
    // Through the foot a low wedge turns up at the toe. The heel
    // narrows to a tendon on the back, leaving a broad front plane
    // for bindings. No hidden sole or doubled knee and ankle caps.
    const mark=f.mark;
    const angle=outer+(s>0?.095:-.049);
    const boot=(x:number,y:number,z:number,ink:number,v:number)=>{
      f.vertex(foot+x*w+angle*z,y,lead+z-angle*x*w,ink,1,leg,x<0?.284:.716,v,tile);
    };
    const toe=(c.machine?.223:hard?.19:.178)*K;
    boot(-.044,-.017,toe+s*.012,sole,.018);
    boot(.044,-.017,toe-s*.012,sole,.018);
    boot(.045,-.026,-.068,sole,.018);
    boot(-.045,-.026,-.068,sole,.018);
    boot(-.056,.038,toe-.012+s*.009,tint(leather,1.29),.128);
    boot(.056,.038,toe-.012-s*.009,tint(leather,1.37),.128);
    const row=(cx:number,y:number,cz:number,rx:number,front:number,back:number,
      pose:Motion,ink:number,v:number,slope:number,skin=false)=>{
      const m=f.mark;
      for(let j=0;j<3;j++) {
        const x=(j===0?-1:j===1?1:0)*rx;
        const z=j<2?front:-back;
        const light=j===2?.811:x*s>0?1.047:.961;
        f.vertex(cx+x+angle*z*.68,y+(j===2?-slope:0),cz+z-angle*x*.77,
          ink,light,pose,j===2?.41:j===1?.97:.03,v,tile,skin?1:undefined);
      }
      if(m>mark+6)strip(f,m-3,3);
    };
    row(foot,.147*K,lead-.017,(c.machine?.046:.053)*w,.051*w,(c.machine?.097:.073)*w,
      leg,tint(leather,1.306),.224,.032);
    const m=mark;
    f.patch([
      m,m+1,m+4, m+1,m+5,m+4, m+4,m+5,m+6, m+5,m+7,m+6,
      m+1,m+2,m+5, m+2,m+7,m+5, m+2,m+8,m+7,
      m+2,m+3,m+8, m+3,m,m+4, m+3,m+4,m+6, m+3,m+6,m+8,
    ]);
    const calf:Motion=[s*.184,.095,.01];
    row(kx+s*(c.machine?.021:.005),.369*K,kz*.618+lead*.382-(c.machine?.057:.026),
      (c.machine?.091:.078)*w,.067*w,(c.machine?.139:.103)*w,calf,
      shade,.497,.035);
    if(robe && (id==="hero_a3" || id==="hero_a7" || id==="hero_a15" || id==="psi_splicer" ||
      id==="temple_oracle" || id==="elder_prophet" || id==="storm_caller" || id==="field_chaplain" ||
      p===18 && (c.royal || c.machine)))continue;
    const patella=frame?frame.mask==="cowl"?frame.shade:s<0?tint(frame.verge,.793):frame.enamel:
      hard?l.metal:antique?c.skin:trouser;
    row(kx,.512*K,kz,.074*w,.069*w,.094*w,knee,patella,.613,.027,antique);
    if(!robe){
      const coats=p>=10 || id==="hero_a4";
      const hx=s*(coats?.102:.092)*c.hips;
      row(hx,coats?.781:.689,.006+lead*.093,(coats?.097:.081)*w,.082*w,.119*w,BREATHE,
        tint(trouser,.771),antique?.635:.927,.018,antique);
    }
    if(frame && (c.machine || id==="exo_breacher" || id==="pulse_vanguard" || id==="rail_lance_inf")) {
      // A folded greave catches the colour of the helmet. The raised
      // ridge connects a narrow ankle return to a high faceted knee.
      f.pose=knee;
      f.surface=Surface.Grain;
      const r=.069*w;
      const x=kx+s*r*.27;
      const z=kz+.075*w;
      const ridge:[Point,Point,number,number][]=[
        [[x-r*.46,.181,lead+.039],[x+r*.41,.16,lead+.036],frame.shade,frame.enamel],
        [[x-r,.373,z-.038],[x+r,.41,z-.016],s>0?frame.shade:frame.verge,frame.enamel],
        [[x-r*.83,.439,z+.019],[x+r,.484,z+.015],frame.enamel,s<0?frame.verge:frame.glass],
        [[x-r*.33,.503,z+.022],[x+r*.24,.521,z+.019],frame.shade,frame.shade],
      ];
      f.ribbon(ridge,false);
    } else if(armored){
      const stripColor=id==="exo_trooper"?l.glass:l.trim;
      f.pose=knee;f.surface=Surface.Ceramic;
      f.panel([[kx-.044,.339,kz+.056],[kx+.049,.339,kz+.059],
        [kx+.04,.461,kz+.073],[kx-.031,.477,kz+.071]],s<0?stripColor:l.lining);
    }
  }
}

function strip(f:Form,start:number,count:number):void {
  for(let i=0;i<count;i++){
    const a=start+i,b=start+(i+1)%count;
    f.triangle(a,b,a+count);
    f.triangle(b,b+count,a+count);
  }
}

// A fitted waist and a high, sloping shoulder. The original corset has
// nine elliptical sections. This cut reuses the waist seam for a belt,
// interpolates the chest, and meets the neck on a tapered collar.
export function doublet(f:Form,l:Look,c:Cut,hemY:number,hemWidth:number,jacket:number,
  belt:number,hem:number,cloth:Surface,robe:boolean,movable:boolean):void {
  if(f.inspection)return portraitCoat(f,l,c,hemY,hemWidth,jacket,belt,hem,cloth,robe);
  const offset=c.look;
  const cutaway=l.period>=10 && !robe, fitted=c.soft || c.light;
  const neck=c.neck;
  const edge=movable?f.freeEdge(Math.min(.35,.851-hemY)):BREATHE;
  const k=c.weight*K;
  const waist=(.162*(c.soft?.93:1)*k+.019);
  const neckY=c.crouch?1.364:c.royal?1.387:c.soft?1.399:1.383;
  f.surface=cloth;
  if(!f.close) {
    f.loft("y",[
      [0,hemY,robe?-.042:.019,hemWidth*.88,robe?.201:.131,dye(hem,2),edge],
      [0,1.046*K,-.009,waist,.124,dye(tint(jacket,.66),2),BREATHE],
      [0,1.423*K,offset,k*.23,.136,dye(jacket,2),BREATHE],
    ],4,1,cloth,Surface.Grain);
    return;
  }
  // Section units under the fitted upper cloth are copied at the
  // original shoulder, lower belt and neck stations. A wider outer
  // contour accommodates lamellar plates, quilted coats or a cuirass.
  const allowance=c.mail || c.exo?.022:c.royal?.013:.009;
  const chest=.23*k+allowance;
  const low=hemY;
  const turn=c.crouch?.048:c.royal?.018:.027;
  const waistZ=.008;
  const skirtZ=robe?-.03:.027;
  const skirtDepth=robe?.257:cutaway?.175:.221;
  // A pack or cloak covers the centre back. A single raised seam
  // under it replaces the twinned exposed returns on open tunics.
  const covered=robe || c.royal || l.period>=8 && !c.civil || c.mail ||
    l.id==="merc_veiled_blade" || l.id==="heavy_crossbow";
  let prev=0;
  const start=f.mark;
  function ring(y:number,xr:number,zr:number,z:number,shade:number,pose:Motion,v:number,fold:number) {
    const n=covered?5:6;
    // Front corners of a cloth ring sit farther apart than the two
    // returns. Tension on the forward thigh lifts the cloth on that side.
    const mark=f.mark;
    for(let i=0;i<n;i++) {
      const front=i===0 || i===1, side=i===2 || i===n-1;
      const s=i===0 || i>3?-1:1;
      const a=s*(front?(v<.1?.706:.566):side?1:covered?0:.685);
      const b=front?.922:side?covered?-.081:.095:covered?-1.153:-.876;
      const height=fold*(front?(s>0?.021:-.013):side?.031:-.021);
      const ink=front?shade:side?tint(shade,.858):tint(shade,.713);
      // Put embroidered edges on the returns, underarm seams on the
      // sides, and the lacing over the point of the breastbone.
      const u=front?(s>0?.927:.073):side?(s>0?.982:.018):covered?.5:(s>0?.724:.276);
      const turnOut=fold*(front?s*.006:side?.008:s*.019);
      f.vertex(xr*a,y+height,z+zr*b+turnOut-turn*a*(v>.6?1:.316),ink,
        front?1.06:side?.93:.963,pose,u,v,cloth,v>.994 && shade===c.skin?1:undefined);
    }
    if(mark!==start)strip(f,prev,n);
    prev=mark;
  }
  ring(low,hemWidth,skirtDepth,skirtZ,dye(hem,1),edge,.004,1);
  // Only a long garment needs a separate turned hem. Otherwise place
  // the contrasting welt in the first strip of the material swatch.
  if(robe)ring(low+.066,hemWidth*.953,skirtDepth*.944,skirtZ,dye(l.trim,2),BREATHE,.081,.863);
  const sash=cloth===Surface.Tunic?.535:cloth===Surface.Webbing?.232:.352;
  const wideBand=!robe && !c.royal && cloth===Surface.Tunic && !covered;
  ring((wideBand?.952:1)*K,waist+.012,.133,waistZ,dye(tint(belt,.882),1),BREATHE,sash,.022);
  if(wideBand)ring(1.046*K,waist+.007,.132,waistZ,dye(belt,2),BREATHE,.635,0);
  ring(1.416*K,chest,.145*K+allowance+.012,offset+.007,dye(jacket,2),BREATHE,.795,.084);

  // Turn the cloth in below the clavicles, leaving the exposed throat
  // to connect with the lower jaw even when the head glances sideways.
  // Closed helms and high officer collars already hide this return.
  const sealed=l.id==="bastion_swordsman" || l.id==="trench_stormtrooper" ||
    l.id==="merc_shock_flamer" || c.royal || c.crouch;
  const collar=tint(jacket,c.exo || c.mail || c.machine || c.royal?.784:.923);
  if(sealed){
    ring(neckY,(fitted?.094:.101)*neck,.096,offset+.007,dye(collar,4),BREATHE,.997,0);
  } else {
    const lapel=robe || l.period>=7;
    const edge=lapel && !c.civil?belt:collar;
    ring(lapel?1.304:1.274,(fitted?.109:.116)*neck,.109,offset,dye(edge,4),BREATHE,.949,.193);
    ring(neckY,(fitted?.074:.083)*neck,.079,offset+.012,c.skin,BREATHE,.997,0);
  }
}

// A constant solution in bind space. Keep both shoulder hinges and
// socket coordinates exactly, including the mounted bow's draw hand.
// The outboard pole gives an unclenched elbow even on a close grip.
const upper=Math.hypot(bind.elbow[0]-bind.shoulder[0],bind.shoulder[1]-bind.elbow[1],.01);
const lower=Math.hypot(bind.wrist[0]-bind.elbow[0],bind.elbow[1]-bind.wrist[1],.02);
const mix=(a:Point,b:Point,t:number):Point=>[
  a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),a[2]+t*(b[2]-a[2]),
];
function hinge(shoulder:Point,hand:Point,s:number,role:Costume,mounted:boolean):Point {
  const dx=hand[0]-shoulder[0],dy=hand[1]-shoulder[1],dz=hand[2]-shoulder[2];
  const distance=Math.max(.001,Math.hypot(dx,dy,dz));
  const ux=dx/distance,uy=dy/distance,uz=dz/distance;
  const bow=role==="bow", aiming=hand[2]>.32;
  const poleX=s*(bow && s<0?1.91:aiming?s>0?.53:.87:mounted?.631:.663);
  const poleY=bow && s<0?-.167:aiming?-1.185:role==="leader"?-.83:-.82;
  const poleZ=bow && s<0?-1.28:hand[1]<1?-.83:-.52;
  const dot=ux*poleX+uy*poleY+uz*poleZ;
  const x=poleX-ux*dot,y=poleY-uy*dot,z=poleZ-uz*dot;
  const a=upper*K,b=(lower+.057)*K;
  const projected=(distance*distance+a*a-b*b)/(2*distance);
  const bend=Math.sqrt(Math.max(.003,a*a-projected*projected))/Math.max(.001,Math.hypot(x,y,z));
  return [shoulder[0]+ux*projected+x*bend,shoulder[1]+uy*projected+y*bend,
    shoulder[2]+uz*projected+z*bend];
}

export interface Sleeve {
  shoulder:Point;
  hand:Point;
  sleeve:number;
  elbowInk:number;
  glove:number;
  cuff:number;
  armor:boolean;
  bare:boolean;
  mounted:boolean;
  tile:Surface;
}

export function sleeve(f:Form,l:Look,role:Costume,c:Cut,s:number,cut:Sleeve):Point {
  const {hand,shoulder,armor,mounted,bare,cuff,glove,tile}=cut;
  const elbow=hinge(shoulder,hand,s,role,mounted);
  if(f.inspection){
    portraitSleeve(f,l,c,s,cut,elbow);
    return elbow;
  }
  const heavy=armor && !c.royal;
  const k=K*c.weight*(heavy?1.099:bare?1.053:.994);
  if(!f.close){
    const end=mix(elbow,hand,1.1);
    f.surface=tile;
    if(mounted)f.shaft(shoulder,end,.114*k,cut.sleeve,.074*k,dye(glove,1),3,1);
    else f.bend([[shoulder,.113*k,cut.sleeve],[elbow,.086*k,cut.elbowInk],
      [end,.067*k,glove]],3,1);
    return elbow;
  }
  // Continuous elliptical sections. Transport the old lateral axis
  // over the bend, keeping the inside of the cuff on the same side.
  // Each vertex belongs to a single motion channel after articulation.
  // Both bones lie in one plane. Keep their common perpendicular
  // through the elbow, even on an acute resting bend of the wrist.
  const ax=elbow[0]-shoulder[0],ay=elbow[1]-shoulder[1],az=elbow[2]-shoulder[2];
  const bx=hand[0]-elbow[0],by=hand[1]-elbow[1],bz=hand[2]-elbow[2];
  let ux=ay*bz-az*by,uy=az*bx-ax*bz,uz=ax*by-ay*bx;
  const il=1/Math.max(1e-8,Math.hypot(ux,uy,uz));
  ux*=il;uy*=il;uz*=il;
  const start=f.mark;
  const long=l.id==="hero_a3" || l.id==="hero_a7" || role==="oracle" && l.period<10;
  const support=l.id==="hero_a10" || l.id==="hero_a2" || role==="healer";
  const naked=bare || l.id==="legionary";
  const plated=armor && !c.royal && !c.machine && !mounted;
  const contour=!mounted && (naked || l.id==="flint_spearman");
  const caster=role==="oracle" && !c.machine && !c.exo;
  const n=contour?5:plated || caster || l.id==="assault_marine"?4:3;
  function ring(center:Point,a:Point,b:Point,rx:number,rz:number,ink:number,
    height:number,skin=false) {
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
    let vx=dy*uz-dz*uy,vy=dz*ux-dx*uz,vz=dx*uy-dy*ux;
    const iv=1/Math.max(.0001,Math.hypot(vx,vy,vz));
    vx*=iv;vy*=iv;vz*=iv;
    const mark=f.mark;
    const scale=n===3?1.206:n===4?1.16:1.112;
    for(let i=0;i<n;i++) {
      const angle=i*2*Math.PI/n+(n===4?.785:n===3?.696:.942);
      const a=scale*Math.cos(angle)*rx, b=scale*Math.sin(angle)*rz;
      const x=a*ux+b*vx,y=a*uy+b*vy,z=a*uz+b*vz;
      const knuckle=height>.935, shoulder=height<.101;
      const light=1+.129*y/rz+.046*x*s/rx+(knuckle?i===1?.112:-.027:0);
      const pad=knuckle?Math.cos(angle)*.039:0;
      f.vertex(center[0]+x+pad*bx-(shoulder?.009*s:0),
        center[1]+y+pad*by+(shoulder?.009:0),center[2]+z+pad*bz,ink,light,BREATHE,
        .5-.449*Math.cos(angle),
        skin && tile!==Surface.Grain?.694:height,tile,skin?1:undefined);
    }
    if(mark!==start)strip(f,mark-n,n);
  }
  // Use two stations, one either side of the turn, instead of a
  // mitred corner. Even a heavily flexed drawing arm has a radius.
  const cap=mix(shoulder,elbow,bare?.178:.143);
  const near=mix(mix(shoulder,elbow,.677),hand,.052);
  const far=mix(mix(elbow,hand,.263),shoulder,.041);
  const wrist=mix(elbow,hand,long?.672:.759);
  const grip=mix(elbow,hand,bare?1.069:1.039);
  const tip=mix(elbow,hand,bare?1.151:1.135);
  const exposed=naked || cut.elbowInk===c.skin;
  const skinGrip=glove===c.skin;
  const back=bare && l.id==="shortbowman" && s<0;
  const fold=back?0xab6944:cut.sleeve;
  const high=plated?mix(shoulder,elbow,-.029):cap;
  ring(high,shoulder,elbow,.09*k,.096*k,fold,.073,bare && !back);
  if(mounted){
    ring(elbow,near,wrist,.073*k,.079*k,cut.elbowInk,.48);
  } else {
    // Interpolate the tangent through the two sections. The common
    // lateral axis keeps sleeves from twisting onto the inner elbow.
    const enter=mix(elbow,hand,.302);
    const leave=mix(elbow,shoulder,.384);
    const proximal=l.id==="legionary"?0x963027:cut.elbowInk;
    const distal=naked?c.skin:support?dye(cuff,4):cut.elbowInk;
    ring(near,shoulder,enter,.071*k,.081*k,proximal,.369,exposed);
    ring(far,leave,hand,.069*k,.078*k,distal,.563,naked);
    if(!long){
      // Leave the wrist unpainted where a bare hand meets a leather
      // guard; that edge is too narrow for a coloured sleeve return.
      ring(wrist,elbow,hand,.047*k,.051*k,cuff,.797);
    } else {
      const bell=l.id==="temple_oracle"?.124:l.id==="elder_prophet"?.063:.098;
      ring(wrist,elbow,hand,bell*k,(bell+.015)*k,cuff,.797);
    }
  }
  ring(grip,elbow,hand,(n===3?.058:.064)*k,(n===3?.062:.059)*k,glove,.959,skinGrip);
  const top=f.mark-n;
  const apex=f.vertex(tip[0]-.013*s,tip[1]-.014,tip[2]+.004,
    tint(glove,.846),1,BREATHE,.5,skinGrip?.686:.951,tile,skinGrip?1:undefined);
  const anchor=plated?-1:f.vertex(...mix(shoulder,elbow,bare?-.087:-.113),cut.sleeve,.94,BREATHE,
    .5,.004,tile,bare?1:undefined);
  for(let i=0;i<n;i++){
    const next=(i+1)%n;
    f.triangle(top+i,top+next,apex);
    if(anchor>=0)f.triangle(start+next,start+i,anchor);
  }
  return elbow;
}
