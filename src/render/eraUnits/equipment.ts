import { Surface } from "./surfaces";
import { unitArt } from "../combatArt";
import { BREATHE, BOTH, DRAW, Form, KICK, OPEN, REST, SIDES, TOP, dye,
  type Motion, type Point, type ArmMotion } from "./form";
import type { Costume, Look } from "./wardrobe";

export interface Grip {
  /** Right and left, seen from behind the figure. */
  right:Point;
  left:Point;
  motion:Motion;
  rightMode?:ArmMotion;
  leftMode?:ArmMotion;
}

const WOOD=0x704529, EDGE=0xe5d9bb, BLACK=0x222429;

function buckler(f:Form,l:Look,x:number,y:number,z:number):void {
  const ancient=l.period===4, riot=l.period>=13;
  const n=ancient ? f.close ? 9 : 6 : 4;
  if(f.close) {
    f.loft("z",[
      [x,y,z-.055,.252,.345,0x473023],
      [x,y,z,.275,.36,l.trim],
      [x,y,z+.029,.227,.31,dye(l.shell,4)],
      [x,y,z+.134,0,0,l.metal],
    ],n,BOTH);
    f.loft("z",[[x,y,z+.097,.084,.084,ancient?l.trim:l.metal],[x,y,z+.168,0,0,riot?l.glass:EDGE]],5);
  } else {
    f.loft("z",[[x,y,z,.25,.342,dye(l.shell,4)],[x,y,z+.138,0,0,l.metal]],n,BOTH);
  }
}

function bow(f:Form,l:Look,hand:Point,string:Point,mounted:boolean):void {
  const [x,y,z]=hand;
  const composite=l.period>2, h=composite?.48:.537;
  const front:Point=[x,y,z+.045];
  const rig=(start:number,kind:ArmMotion)=>f.articulate(start,kind,mounted?1.225:1.232,mounted?.043:.042);
  for(const s of SIDES) {
    const start=f.mark;
    let nock:number|undefined;
    const end:Point=[x+s*.087,y+h*s,z-.198];
    if(f.close) {
      const elbow:Point=[x+s*.055,y+h*s*.58,z+.008];
      f.shaft(front,elbow,.031,WOOD,.028,composite?l.trim:WOOD,3,OPEN);
      f.shaft(elbow,end,.028,composite?l.trim:WOOD,.012,WOOD,3,OPEN);
      // The outer end of the string follows the bow limb. Its inner
      // three-vertex ring releases with the other hand and arrow.
      nock=f.shaft(end,string,.006,EDGE,.006,EDGE,3,OPEN);
    } else f.shaft(front,end,.033,WOOD,.01,l.trim,3,OPEN);
    rig(start,"bow");
    if(nock!==undefined) rig(nock,"draw");
  }
  if(f.close) {
    const arrow=f.mark;
    f.shaft(string,[x+.015,y,z+.29],.014,0xaa7846,.009,EDGE,3,OPEN);
    rig(arrow,"arrow");
    // Fletchings remain visible over the opposite shoulder.
    f.pose=BREATHE;
    f.shaft([.15,.763,-.147],[-.252,1.323,-.146],.083,WOOD,.101,0xb17438,5,TOP);
    for(const i of SIDES) {
      f.shaft([-.233+i*.034,1.286,-.146],[-.367+i*.069,1.49,-.175],.011,WOOD,.027,EDGE,3,TOP);
    }
  }
}

function polearm(f:Form,l:Look,hand:Point,mounted:boolean):void {
  const [x,,z]=hand;
  const lance=mounted && l.id!=="cuirassier";
  const long=l.id==="alloy_phalanx" || l.id==="merc_sellsword_pike" || lance;
  const tip:Point=[x-.075,long?2.15:1.89,z+(lance?.65:.21)];
  f.shaft([x+.055,mounted?.45:.107,z-(lance?.4:.161)],tip,.028,WOOD,.024,0xaa7545,4,OPEN);
  f.shaft(tip,[tip[0]-.025,tip[1]+.245,tip[2]+(lance?.125:.04)],.065,l.metal,0,EDGE,4,BOTH);
  if(l.id==="halberdier") {
    f.fabric([[tip[0]-.2,1.93,tip[2]],[tip[0]+.12,1.86,tip[2]],[tip[0]-.16,1.685,tip[2]-.045]],EDGE);
  } else if(lance) {
    f.fabric([[tip[0],2.12,tip[2]],[tip[0]-.07,2.01,tip[2]-.55],[tip[0],1.96,tip[2]-.077]],dye(l.cloth,5));
  }
}

function staff(f:Form,l:Look,hand:Point):void {
  const [x,,z]=hand;
  const end:Point=[x,1.79,z];
  f.shaft([x,.052,z],end,.035,WOOD,.023,l.trim,4,TOP);
  if(l.period>=13) {
    f.loft("y",[[x,1.68,z,0,0,BLACK],[x,1.856,z,.102,.081,l.glass],[x,2.09,z,0,0,EDGE]],4);
  } else {
    f.shaft([x,1.723,z],[x,1.937,z],.089,l.metal,.049,l.trim,5,TOP);
    if(f.close) for(const s of SIDES) {
      f.shaft(end,[x+s*.14,1.911,z+.015],.032,l.trim,.017,l.trim,3,OPEN);
      f.shaft([x+s*.14,1.911,z+.015],[x+s*.125,2.023,z+.023],.025,l.trim,0,EDGE);
    }
  }
}

function sidearm(f:Form,l:Look,hand:Point,high:boolean):void {
  const [x,y,z]=hand;
  if(l.id==="copper_axeman") {
    f.shaft([x+.024,y-.237,z-.092],[x-.052,y+.424,z+.228],.034,WOOD,.037,0xc89360,4);
    f.loft("z",[
      [x-.052,y+.347,z+.13,.035,.068,l.metal],
      [x-.052,y+.346,z+.329,.024,.109,0xffad66],
      [x-.052,y+.347,z+.384,.005,.137,EDGE],
    ],4,BOTH);
  } else if(l.id==="hero_a2" || l.id==="hero_a3") {
    const head:Point=[x-.075,y+.47,z+.19];
    f.shaft(hand,head,.03,WOOD,.042,l.trim);
    f.loft("y",[
      [head[0],head[1]-.065,head[2],.04,.04,l.metal],
      [head[0],head[1]+.055,head[2],.109,.109,l.trim],
      [head[0],head[1]+.15,head[2],0,0,EDGE],
    ],6);
  } else {
    const edge:Point=[x-.018,y+.08,z+.047];
    f.shaft([x-.115,y+.077,z+.05],[x+.115,y+.077,z+.05],.028,l.trim);
    f.shaft(edge,[x-.136,y+(high?.742:.34),z+(high?.359:.43)],.052,l.period>=13 ? l.glass : EDGE,0,0xfffcef,4);
  }
}

function gun(f:Form,l:Look,role:Costume):Pick<Grip,"right"|"left"> & {mount:Point} {
  const launcher=role==="launcher", sniper=role==="marksman";
  const id=l.id, modern=l.period>=10, energy=l.period>=13;
  const support=role==="heavy", aa=id==="aa_gun_squad" || id==="de_aa_squad";
  const heavy=launcher || support;
  const length=launcher ? .836 : sniper || !modern ? 1.185 : support ? .94 : role==="shooter" || id==="smg_trooper" ? .689 : .862;
  const x=-.131, y=launcher ? 1.259 : 1.118, z=launcher ? -.387 : .036;
  const lift=aa ? .589 : id==="manpads_squad" ? .456 : launcher ? .243 : sniper ? .08 : .025;
  const front:Point=[x,y+lift,length];
  const paint=energy?l.shell:modern?0x585850:WOOD;
  const right:Point=[x,1.052,.192], left:Point=[-.09,1.077,.471];
  const mount:Point=[x,1.301,.421];
  if(heavy) {
    // All three sockets follow the visible incline, including up-aimed
    // and over-shoulder silhouettes. Keep palms just beneath the surface.
    const height=(at:number)=>y+lift*(at-z)/(length-z);
    const diameter=launcher?.11:.076;
    right[1]=height(right[2])-diameter;
    left[1]=height(left[2])-diameter*.82;
    mount[1]=height(mount[2])-diameter*.64;
    f.shaft([x,y,z],front,diameter,paint,diameter*.85,dye(l.metal),launcher?5:4);
    if(f.close) {
      f.shaft([x,y+lift*.83,length-.137],[x,y+lift+.007,length+.029],diameter*1.12,0x35332f,
        diameter*1.12,energy ? l.glass : BLACK,5);
      f.block(x-.09,height(.284)+.026,.284,.089,.157,.159,0x252729);
    }
  } else {
    const radius=energy?.084:.062;
    const middle:Point=[x,y,.56];
    f.shaft([x,y-.021,z],middle,radius,paint,radius,energy?l.metal:paint,4);
    f.shaft(middle,front,energy?.047:.034,0x313338,energy?.036:.023,energy ? l.glass : 0x656467,4,TOP);
    if(f.close) {
      if(sniper || energy) f.shaft([x,y+.108,.2],[x,y+.132,.581],.038,BLACK,.052,energy ? l.glass : l.metal,4);
      if(modern) f.shaft([x,y-.028,.328],[x,y-.179,.348],.055,BLACK,.047,paint,4,TOP);
      if(id==="smg_trooper") f.shaft([x-.066,y-.094,.344],[x+.077,y-.094,.344],.105,BLACK,.111,paint,6,BOTH);
      if(id==="line_musketeer" || id==="trench_rifleman") f.shaft(front,[x,y+lift+.016,length+.21],.032,EDGE,0,EDGE,4);
    }
  }
  return {right,left,mount};
}

/** Only the hand-held assembly recoils. The support feet stay planted,
 * and cylinders carried on the back follow the torso. */
function gunSupport(f:Form,l:Look,mount:Point):void {
  f.pose=BREATHE;
  if(l.id==="aa_gun_squad" || l.id==="de_aa_squad") {
    const paint=l.period>=13?l.shell:0x585850;
    const base:Point=[-.131,.997,.413];
    const bearing=f.shaft(base,mount,.043,BLACK,.051,paint);
    f.articulate(bearing,"recoil");
    for(const s of SIDES) f.shaft(base,[s*.317,.05,.392+s*.25],.039,paint,.018,BLACK,3,OPEN,REST);
  } else if(f.close && l.id==="merc_shock_flamer") {
    for(const s of SIDES) f.shaft([s*.09,.75,-.214],[s*.09,1.238,-.189],.096,0x673a21,.089,0xc58d48,5);
  }
}

export function leaderGesture(period:number):ArmMotion {
  return period<=6?"slash":period<=12?"recoil":"cast";
}

// Most of these costumes carry short blades. The ranged specialist keeps
// the same silhouette but directs the hand outward on a verified release.
export function assassinGesture(id:string):ArmMotion {
  return unitArt(id).family==="stealth_ranged" ? "recoil" : "slash";
}

/** Grips are shared by the arms and the attached equipment. */
export function equipment(f:Form,l:Look,role:Costume,mounted:boolean):Grip {
  f.surface=l.period<7 ? Surface.Timber : l.period>=13 ? Surface.Ceramic : Surface.Rib;
  const combat:Motion=role==="assassin" || role==="blade" ? [0,.047,.21] : DRAW;
  let right:Point=[-.334,.946,.247], left:Point=[.297,.838,.162];
  let motion:Motion=combat;
  let rightMode:ArmMotion|undefined,leftMode:ArmMotion|undefined;
  const rig=(start:number,kind:ArmMotion)=>f.articulate(start,kind,mounted?1.225:1.232,mounted?.043:.042);
  f.pose=combat;
  switch(role) {
    case "bow": {
      rightMode="draw";leftMode="bow";
      right=[-.092,1.211,.175];
      left=[.116,1.179,.632];
      bow(f,l,left,right,mounted);
      break;
    }
    case "crossbow": {
      const start=f.mark;rightMode=leftMode="bow";
      right=[-.142,1.056,.19]; left=[.053,1.074,.42];
      f.shaft([-.136,1.069,.057],[.052,1.113,.889],.055,WOOD,.044,0xa27a49,4);
      for(const s of SIDES) {
        f.shaft([.026,1.103,.714],[.026+s*.38,1.128,.586],.036,l.metal,.012,l.trim);
      }
      rig(start,"bow");break;
    }
    case "spear": {
      const start=f.mark;rightMode="thrust";
      right=[-.342,1.043,.244];
      polearm(f,l,right,mounted);rig(start,"thrust");
      if(l.id==="alloy_phalanx") {
        const shield=f.mark;leftMode="guard";
        left=[.248,1.082,.221];
        buckler(f,l,.246,1.07,.293);rig(shield,"guard");
      }
      break;
    }
    case "oracle": {
      const start=f.mark;rightMode=leftMode="cast";
      right=[-.374,1.133,.219];
      left=[.488,1.205,.242];
      if(l.id==="singularity_harbinger") {
        right=[-.456,.866,.263]; left=[.388,.934,.257];
        f.loft("y",[[right[0],.303,.324,0,0,l.glass],[right[0],.741,.254,.061,.031,l.metal],
          [right[0],.947,.251,0,0,l.glass]],4);
        rig(start,"cast");break;
      }
      if(l.id==="field_chaplain") {
        left=[.214,1.091,.249];
        f.block(.219,1.158,.273,.229,.212,.109,0x6b3522);
        if(f.close) f.block(.219,1.24,.274,.242,.023,.118,l.trim);
      } else if(l.period<13) staff(f,l,right);
      else if(l.period>=13) f.loft("y",[[.488,1.268,.242,0,0,l.lining],[.488,1.353,.242,.088,.088,l.glass],[.488,1.47,.242,0,0,EDGE]],5);
      if(f.close && l.id==="singularity_harmonizer") {
        const circle=(i:number,r:number):Point=>[.488+r*Math.cos(Math.PI*i/4),1.347,.242+r*Math.sin(Math.PI*i/4)];
        for(let i=0;i<8;i++) {
          f.panel([circle(i,.19),circle(i,.207),circle(i+1,.207),circle(i+1,.19)],l.glass,true);
        }
      }
      rig(start,"cast");break;
    }
    case "leader": {
      const start=f.mark;rightMode=leaderGesture(l.period);
      if(l.id==="hero_a15") staff(f,l,right);
      else if(rightMode==="recoil") f.shaft(right,[-.34,.976,.637],.051,l.period<9?WOOD:BLACK,.044,l.metal,4);
      else sidearm(f,l,right,false);
      rig(start,rightMode);break;
    }
    case "assassin": {
      const start=f.mark;rightMode=assassinGesture(l.id);leftMode="guard";
      sidearm(f,l,right,false); left=[.321,1.058,.357];rig(start,rightMode);
      break;
    }
    case "axe": case "blade": {
      const start=f.mark;rightMode="slash";
      sidearm(f,l,right,true);rig(start,"slash");
      if(l.id==="legionary" || l.id==="bastion_swordsman") {
        left=[.266,1.029,.214];
        const shield=f.mark;leftMode="guard";f.pose=BREATHE;
        buckler(f,l,.296,.974,.271);rig(shield,"guard");
      }
      break;
    }
    case "shield": {
      const shield=f.mark;leftMode="guard";rightMode="recoil";
      buckler(f,l,.303,1.073,.314);rig(shield,"guard");
      left=[.261,1.059,.251];const start=f.mark;
      f.shaft(right,[-.337,.974,.528],.092,l.metal,.078,l.glass,4);rig(start,"recoil");
      break;
    }
    case "shooter": case "longarm": case "marksman": case "heavy": case "launcher": {
      const start=f.mark;rightMode=leftMode="recoil";
      motion=KICK;
      f.pose=KICK;
      const sockets=gun(f,l,role);
      right=sockets.right;left=sockets.left;
      rig(start,"recoil");
      gunSupport(f,l,sockets.mount);
      break;
    }
    case "healer": {
      rightMode="cast";leftMode="guard";const bag=f.mark,clinic=l.period>=13;
      left=[.369,.809,.104];
      f.block(.37,.766,.116,.246,.26,.22,clinic ? l.metal : 0xe5dab7,1,BOTH);
      if(f.close) {
        const ink=clinic ? l.glass : 0x25685e;
        f.block(.37,.766,.233,.161,.051,.017,ink);
        f.block(.37,.766,.234,.05,.152,.017,ink);
      }
      rig(bag,"guard");break;
    }
    case "avatar": left=[.596,1.066,.166]; right=[-.616,1.063,.145];rightMode=leftMode="cast";break;
    case "scout": left=[.32,.847,.275];rightMode="thrust";break;
  }
  f.pose=BREATHE;
  if(!mounted) leftMode??="free";
  else if(role!=="bow" && role!=="longarm") left=[.077,1.004,.374];
  return {right,left,motion,...(rightMode?{rightMode}:{}),...(leftMode?{leftMode}:{})};
}
