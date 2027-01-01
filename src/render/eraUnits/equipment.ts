import { command } from "./command";
import { Surface } from "./surfaces";
import { badge } from "./mantles";
import { arc } from "./regalia";
import { unitArt } from "../combatArt";
import { BREATHE, BOTH, DRAW, Form, KICK, OPEN, REST, SIDES, TOP, dye, tint,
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
  const {id}=l;
  const round=id==="alloy_phalanx", roman=id==="legionary", wood=id==="flint_spearman";
  const synth=id==="synth_construct";
  f.surface=round?Surface.Scale:wood?Surface.Timber:Surface.Grain;
  if(round) {
    // Radial bronze petals around the umbo.
    const n=f.close?9:6;
    f.loft("z",[[x,y,z-.042,.358,.366,l.trim],[x,y,z+.082,0,0,dye(0x9b442d,3)]],n,BOTH);
    if(f.close)badge(f,[x,y,z+.095],.246,l.trim,0xc1894f,Surface.Sun);
  } else {
    const field=roman?0x9e2625:wood?0x976541:synth?0x665288:l.shell;
    const w=roman?.245:wood?.213:.262;
    const h=roman?.441:wood?.325:.389;
    const edge=wood?0xebdbbe:roman?l.trim:synth?l.glass:l.metal;
    const y0=y-h,y1=y+h,front=z+.085;
    f.surface=roman?Surface.Laurel:wood?Surface.Timber:synth?Surface.Knot:Surface.Ceramic;
    f.ribbon([[[x-w*.77,y0,z],[x+w*.74,y0+.012,z],edge,edge],
      [[x-w,y,z+.025],[x+w,y,z+.025],dye(field,4),dye(field,4)],
      [[x-w*.91,y1,z],[x+w*.89,y1-.032,z],edge,edge]]);
    if(f.close) {
      f.surface=Surface.Grain;
      if(wood) {
        f.panel([[x-.096,y-.244,front],[x+.134,y+.033,front],[x-.027,y+.039,front]],edge);
        f.panel([[x-.123,y-.017,front],[x+.034,y+.017,front],[x+.072,y+.247,front]],edge);
        return;
      }
      if(roman){
        for(const s of SIDES) {
          f.panel([[x,y,front],[x+s*.2,y+.151,z+.062],[x+s*.186,y+.24,z+.051]],edge,s<0);
        }
      } else {
        for(const s of SIDES){
          f.ribbon([[[x+s*w*.56,y0,z+.022],[x+s*w*.82,y0+.019,z+.024],l.lining,edge],
            [[x+s*w*.78,y,front],[x+s*w,y,front],field,edge],
            [[x+s*w*.551,y1,z+.021],[x+s*w*.87,y1,z+.027],l.lining,edge]],false);
        }
      }
    }
  }
  if(f.close)f.loft("z",[[x,y,z+.084,.112,.12,l.metal],[x,y,z+.174,0,0,l.period>=13?l.glass:EDGE]],5);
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
      if(l.id==="composite_bow") {
        // Recurved ends and a pale outer horn. The string remains
        // anchored at the same nock throughout draw and release.
        f.bend([[front,.039,0x762031],[elbow,.034,l.trim],
          [[x+s*.08,y+h*s*.824,z-.223],.029,0xa62428],[end,.019,EDGE]],3,OPEN);
      } else f.bend([[front,.036,composite?0x8c1f2c:WOOD],[elbow,.031,composite?l.trim:0xc79552],
        [end,.014,composite?0xbe2631:EDGE]],3,OPEN);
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
    f.bend([[[.15,.763,-.147],.083,WOOD],[[-.112,1.133,-.146],.107,composite?0x972332:0xfcb72b],
      [[-.183,1.22,-.143],.113,composite?0xffde9d:0xffdd67],[[-.252,1.323,-.146],.101,0xb17438]],4,TOP);
    if(!composite)f.shaft([.049,.847,-.202],[.226,1.154,-.182],.079,l.trim,.079,0xd1bb93,4,TOP);
    for(const i of SIDES) {
      f.shaft([-.233+i*.034,1.286,-.146],[-.367+i*.069,1.49,-.175],.011,WOOD,.027,EDGE,3,TOP);
    }
  }
}

function polearm(f:Form,l:Look,hand:Point,mounted:boolean):void {
  const [x,y,z]=hand;
  const lance=mounted && l.id!=="cuirassier";
  const long=l.id==="alloy_phalanx" || l.id==="merc_sellsword_pike" || lance;
  const tip:Point=[x-(lance?.215:.075),lance?2.397:long?2.15:1.89,z+(lance?.198:.21)];
  const bottom=mounted?.45:.107, back=(y-bottom)/(tip[1]-y);
  // Extrapolate from the exact grip. A raised pennant clears the
  // rider's face and still turns on the shared shoulder.
  f.shaft([x+(x-tip[0])*back,bottom,z+(z-tip[2])*back],tip,.038,WOOD,.035,0xaa7545,3,OPEN);
  f.shaft(tip,[tip[0]-.025,tip[1]+.245,tip[2]+(lance?.125:.04)],.065,l.metal,0,EDGE,4,BOTH);
  if(l.id==="halberdier") {
    f.fabric([[tip[0]-.2,1.93,tip[2]],[tip[0]+.12,1.86,tip[2]],[tip[0]-.16,1.685,tip[2]-.045]],EDGE);
  }
  if(lance || long || l.id==="halberdier") {
    const patch=l.id==="merc_sellsword_pike", banner=l.id==="cataphract";
    const [a,b,c]=tip, drop=banner?.497:patch?.37:.261;
    const reach=banner?1.264:patch?.713:.616;
    const team=dye(l.cloth,5), fold=patch?0x1f796e:banner?0x7d2056:l.trim;
    f.surface=patch?Surface.Check:banner?Surface.Sun:Surface.Wings;
    if(f.close || banner) {
      f.ribbon([[[a,b-.048,c],[a+.013,b-drop,c-(lance?.235:.071)],team,l.trim],
        [[a-.115,b+.028,c-reach*.53],[a-.126,b-drop+.062,c-reach*.568],fold,team],
        [[a-.282,b-.021,c-reach],[a-.194,b-drop+.074,c-reach*.905],patch?0xce542f:l.trim,fold]]);
    } else f.fabric([[a,b,c],[a-.121,b-.096,c-reach],[a+.008,b-drop,c-.061]],team);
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
    if(l.id==="temple_oracle" || l.id==="elder_prophet") {
      const amber=l.id==="temple_oracle"?0xffcc66:0xf0af6c;
      arc(f,[x,1.986,z],.179,.197,.047,-1.69,4.59,l.trim,f.close?7:4);
      if(f.close)badge(f,[x,1.984,z+.038],.113,amber,l.glass,l.id==="temple_oracle"?Surface.Sun:Surface.Rosette);
    } else if(f.close) for(const s of SIDES) {
      f.shaft(end,[x+s*.14,1.911,z+.015],.032,l.trim,.017,l.trim,3,OPEN);
      f.shaft([x+s*.14,1.911,z+.015],[x+s*.125,2.023,z+.023],.025,l.trim,0,EDGE);
    }
  }
}

/** A held command insignia shares the existing gesture and grip. Its
 * projections are part of the coloured mesh, never an effect emitter. */
function seal(f:Form,l:Look,hand:Point):void {
  const [x,y,z]=hand;
  f.surface=Surface.Grain;
  switch(l.period) {
    case 14:
      // Folded brass leaves around a turquoise signet.
      f.shaft(hand,[x,y+.16,z+.023],.046,l.metal,.029,l.trim,4,OPEN);
      for(const s of SIDES) {
        f.fabric([[x,y+.083,z],[x+s*.173,y+.314,z-.018],[x+s*.059,y+.272,z+.059]],l.trim);
        if(f.close)f.fabric([[x,y+.083,z],[x+s*.059,y+.272,z+.059],[x,y+.291,z+.142]],l.glass);
      }
      break;
    case 16:
      arc(f,[x,y+.187,z],.19,.182,.06,1.725,5.685,l.trim,f.close?6:3,-.081);
      f.loft("y",[[x,y+.108,z,0,0,l.glass],[x,y+.217,z,.073,.064,0xf0f3e5],
        [x,y+.335,z,0,0,l.glass]],3);
      break;
    case 17:
      f.shaft([x,.253,z],[x,1.599,z],.033,l.metal,.041,l.trim,4,OPEN);
      f.loft("y",[[x,1.409,z,0,0,l.trim],[x,1.594,z,.152,.093,l.cloth],
        [x,1.976,z-.086,0,0,l.glass]],4,OPEN);
      if(f.close)for(const s of SIDES){
        f.fabric([[x,1.517,z+.113],[x+s*.209,1.712,z],[x+s*.142,1.565,z]],l.metal);
        f.fabric([[x,1.517,z+.113],[x+s*.108,1.616,z+.083],[x,1.878,z]],l.glass);
      }
      break;
    case 18:
      // An unfolded astrolabe cradled just above the open hand.
      f.ribbon([[[x-.118,y+.082,z+.079],[x-.094,y+.106,z+.042],l.trim,l.glass],
        [[x+.146,y+.029,z+.132],[x+.117,y+.09,z-.048],l.metal,l.glass],
        [[x+.476,y+.131,z+.081],[x+.411,y+.152,z+.042],l.trim,l.glass]]);
      if(f.close)f.loft("y",[[x+.126,y+.055,z+.035,0,0,l.glass],
        [x+.126,y+.164,z+.045,.069,.061,0xfff3cf],
        [x+.126,y+.289,z+.056,0,0,l.glass]],4);
      break;
  }
}

function sidearm(f:Form,l:Look,hand:Point,high:boolean):void {
  const [x,y,z]=hand;
  if(l.id==="bastion_swordsman" || l.id==="singularity_vanguard") {
    // A broad double bevel, gilded guard and a blue enamel fuller. Both
    // faces continue to follow the same hand throughout slash and recovery.
    const modern=l.period>12, bevel=modern?l.glass:0xe6ecf2;
    const end:Point=[x-.331,y+1.102,z+.416];
    f.surface=Surface.Grain;
    f.shaft([x-.217,y+.074,z+.039],[x+.147,y+.074,z+.039],.041,l.trim,.034,l.trim,3,TOP);
    f.loft("y",[[x-.051,y+.06,z+.043,.074,.047,l.metal],
      [x-.194,y+.48,z+.204,.077,.046,bevel],[...end,0,0,bevel]],4,OPEN);
    if(f.close){
      f.ribbon([[[x-.098,y+.117,z+.126],[x-.052,y+.117,z+.13],l.trim,l.trim],
        [[x-.212,y+.49,z+.263],[x-.184,y+.49,z+.263],l.lining,l.lining],
        [[x-.294,y+.892,z+.37],[x-.285,y+.892,z+.37],l.metal,l.metal]],false);
      badge(f,[x-.051,y+.101,z+.152],.085,l.trim,dye(l.cloth,4),Surface.Knot);
    }
  } else if(l.id==="copper_axeman") {
    f.shaft([x+.111,y-.237,z-.061],[x-.198,y+.424,z+.113],.034,WOOD,.037,0xc89360,4);
    f.loft("z",[
      [x-.171,y+.347,z+.038,.064,.071,l.metal],
      [x-.208,y+.346,z+.276,.041,.14,0xd7864f],
      [x-.258,y+.347,z+.342,.019,.174,EDGE],
    ],4,BOTH);
    if(f.close)for(const s of SIDES) {
      f.panel([[x-.171+s*.067,y+.316,z+.099],[x-.21+s*.047,y+.434,z+.26],
        [x-.219+s*.049,y+.264,z+.277]],0x538076,s<0);
    }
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
      f.surface=id==="heavy_mg"?Surface.Check:id==="aa_gun_squad"?Surface.Palmette:Surface.Rib;
      const stripe=id==="bazooka_squad"?0xf6d34e:id==="atgm_squad"?0xdb7632:energy?l.glass:l.trim;
      f.shaft([x,height(.491),.491],[x,height(.609),.609],diameter*1.042,stripe,diameter*1.044,
        id==="bazooka_squad"?0x9a3c28:BLACK,launcher?5:4,OPEN);
      f.surface=energy?Surface.Ceramic:Surface.Rib;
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
      if(id==="at_rifleman") f.shaft([x,y+.01,.513],[x,y+.019,.573],.078,0x651e26,.068,0xb82626,4,OPEN);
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
      f.shaft([-.136,1.069,.057],[.052,1.113,.889],.066,WOOD,.051,0xa27a49,4);
      if(f.close) {
        f.surface=Surface.Check;
        f.panel([[-.125,1.161,.291],[-.021,1.161,.291],[.079,1.174,.713],[-.043,1.174,.713]],0xf4cb81,true);
      }
      for(const s of SIDES) {
        f.shaft([.026,1.103,.714],[.026+s*.38,1.128,.586],.036,l.metal,.012,l.trim);
      }
      rig(start,"bow");break;
    }
    case "spear": {
      const start=f.mark;rightMode="thrust";
      right=mounted?[-.47,1.106,.227]:[-.342,1.043,.244];
      polearm(f,l,right,mounted);rig(start,"thrust");
      if(l.id==="alloy_phalanx" || l.id==="flint_spearman") {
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
      if(l.id==="hero_a15") {
        right=[-.432,1.074,.136]; staff(f,l,right);
        if(f.close)arc(f,[right[0],1.872,right[2]],.162,.184,.044,2.638,6.593,l.metal,5,.046);
      } else if(l.period>=14) {
        if(l.period===14)right=[-.484,1.163,.226];
        else if(l.period===16)right=[-.541,1.155,.146];
        else if(l.period===17)right=[-.573,1.088,.229];
        else { right=[-.211,.948,.384]; left=[.232,1.038,.386]; }
        seal(f,l,right);
      } else {
        [right,left]=command(f,l);
        if(l.period===7 || l.period===12)leftMode=rightMode;
      }
      rig(start,rightMode);break;
    }
    case "assassin": {
      const start=f.mark;rightMode=assassinGesture(l.id);leftMode="guard";
      sidearm(f,l,right,false); left=[.321,1.058,.357];rig(start,rightMode);
      break;
    }
    case "axe": case "blade": {
      const start=f.mark;rightMode="slash";
      if(role==="axe")right=[-.401,1.012,.179];
      sidearm(f,l,right,true);rig(start,"slash");
      if(l.id==="legionary") {
        left=[.266,1.029,.214];
        const shield=f.mark;leftMode="guard";f.pose=BREATHE;
        buckler(f,l,.296,.974,.299);rig(shield,"guard");
      } else if(l.id==="bastion_swordsman") {
        left=[.196,1.112,.241];leftMode="guard";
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
        f.surface=Surface.Grain;
        f.panel([[.256,.732,.237],[.48,.732,.237],[.48,.8,.237],[.256,.8,.237]],ink);
        f.panel([[.336,.659,.238],[.404,.659,.238],[.404,.87,.238],[.336,.87,.238]],ink);
        if(l.id==="field_medic") {
          f.shaft([.276,.925,.143],[.499,.925,.143],.063,EDGE,.061,0xfff5dc,5);
        } else if(l.id==="trauma_team") {
          f.surface=Surface.Wings;
          f.panel([[.5,.673,.208],[.5,.673,.039],[.5,.853,.039],[.5,.853,.208]],0x388594);
          f.bend([[[.306,.858,.139],.019,ink],[[.314,.944,.124],.022,0x1d3b3a],
            [[.437,.941,.125],.022,0x314138],[[.442,.857,.137],.019,ink]],3,OPEN);
        } else {
          f.surface=clinic?Surface.Palmette:Surface.Wings;
          f.panel([[.5,.673,.208],[.5,.673,.039],[.5,.853,.039],[.5,.853,.208]],tint(ink,1.37));
        }
      }
      rig(bag,"guard");break;
    }
    case "avatar": left=[.596,1.066,.166]; right=[-.616,1.063,.145];rightMode=leftMode="cast";break;
    case "scout": left=[.32,.847,.275];rightMode="thrust";break;
  }
  f.pose=BREATHE;
  if(!mounted) leftMode??="free";
  else if(role!=="bow" && role!=="longarm" && role!=="leader") left=[.077,1.004,.374];
  return {right,left,motion,...(rightMode?{rightMode}:{}),...(leftMode?{leftMode}:{})};
}
