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
  if((synth || id==="exo_breacher") && f.close){
    // Two uneven outer wings meet the boss on a foreshortened keel.
    // The synth shield is a closed petal. The industrial suit carries
    // a cropped, notched shield with the same animated hand contact.
    const color=synth?0x4a305f:0x6f4727;
    const edge=synth?0xe4c0ff:0xf4b043;
    const n=8, plate=f.mark;
    for(let i=0;i<n;i++){
      const t=i*Math.PI/4;
      const u=Math.cos(t),v=Math.sin(t);
      const r=synth?1-v*v*.247:1+v*.135;
      const w=(synth?.221:.274)*u*r;
      const h=synth?v*(.286+.213*v*v):v*(.444-.082*v*v)-u*.078;
      f.vertex(x+w,y+h,z+.036*v*v-.043*u*u,
        i%2?dye(color,3):edge,1+v*.096,f.pose,.5+u*.471,.5+v*.482,Surface.Grain,2);
      f.vertex(x+w*.826,y+h*.87,z+.056,
        i%2?tint(color,1.142):l.metal,1+v*.155,f.pose,.5+u*.427,.5+v*.417,Surface.Grain,2);
    }
    const center=f.vertex(x,y,z+.125,dye(color,4),1.25,f.pose,.5,.5,Surface.Grain,2);
    const inside=f.vertex(x,y,z-.056,tint(color,.473),1,f.pose,.5,.5,Surface.Grain,2);
    for(let i=0;i<n;i++){
      const a=plate+i*2,b=plate+(i+1)%n*2;
      f.patch([a,b,a+1, b,b+1,a+1, a+1,b+1,center, b,a,inside]);
    }
    f.surface=Surface.Grain;
    const material=synth?Surface.Knot:Surface.Check;
    const at=f.mark;
    for(let i=0;i<6;i++){
      const t=(i+.5)*Math.PI/3;
      const u=Math.cos(t),v=Math.sin(t);
      f.vertex(x+u*.129,y+v*(synth?.194:.136),z+.109,
        edge,1,f.pose,.5+u*.49,.5+v*.49,material,2);
    }
    const badge=f.vertex(x,y,z+.166,l.glass,1.08,f.pose,.5,.5,material,3);
    for(let i=0;i<6;i++)f.triangle(at+i,at+(i+1)%6,badge);
    return;
  }
  if(roman && f.close){
    // Carved curved shield. Project a single laurel field over the
    // whole front; the ochre returns and recessed back turn with it.
    for(const inside of [false,true]) {
      const root=f.mark;
      for(let row=0;row<3;row++)for(const s of [-1,0,1]){
        const top=row===2, lip=row!==1;
        const width=lip?.201:.236;
        const h=top?.391:-.398;
        const p=s*width;
        const ink=inside?dye(0x57311f,1):lip && s?0xc79b51:s?0x9f2b25:0x842125;
        f.vertex(x+p,y+(lip?h*(s?.96:1):0),
          z+(s?-.025:.083)-(inside?.031:0),ink,
          inside?.75:s?1:1.177,f.pose,(s+1)*.5,row*.5,
          inside?Surface.Timber:Surface.Laurel);
        if(row && s>=0){
          const a=root+row*3+s-3;
          if(inside)f.patch([a,a+3,a+1,a+1,a+3,a+4]);
          else f.patch([a,a+1,a+3,a+1,a+4,a+3]);
        }
      }
    }
    f.surface=Surface.Grain;
    for(const s of SIDES){
      const span=s*.173;
      f.panel([[x,y-.019,z+.102],[x+span,y+.104,z+.019],
        [x+span,y+.214,z+.017],[x+s*.054,y+.126,z+.072]],l.trim,s<0);
    }
    f.loft("z",[[x,y,z+.074,.073,.087,0x633f2b],
      [x,y,z+.121,.05,.054,0xd8ac58]],5,TOP,Surface.Grain);
    return;
  }
  if(round) {
    // Radial bronze petals around the umbo.
    const n=f.close?12:6;
    f.surface=Surface.Grain;
    f.loft("z",[[x,y,z-.023,.323,.337,0xb98942],[x,y,z+.069,0,0,dye(0x9b442d,3)]],n,BOTH);
    if(f.close){
      // Narrow bronze rim and radial recesses in the embossed leather.
      const disk=f.mark;
      for(let i=0;i<n;i++){
        const a=2*Math.PI*i/n,u=Math.cos(a),v=Math.sin(a);
        f.vertex(x+.293*u,y+.304*v,z+.041,i%2===0?0x883926:0xb17432,
          1.092+.119*v,f.pose,.5+.5*u,.5+.5*v,Surface.Sun,2);
      }
      const center=f.vertex(x,y,z+.119,0xda9746,1.23,f.pose,.5,.5,Surface.Sun,2);
      for(let i=0;i<n;i++)f.triangle(disk+i,disk+(i+1)%n,center);
    }
  } else {
    const field=roman?0x9e2625:wood?0x976541:synth?0x665288:l.shell;
    const w=roman?.245:wood?.191:.262;
    const h=roman?.441:wood?.309:.389;
    const edge=wood?0xe6c990:roman?l.trim:synth?l.glass:l.metal;
    const y0=y-h,y1=y+h,front=z+(wood?.032:.085);
    f.surface=roman?Surface.Laurel:wood?Surface.Timber:synth?Surface.Knot:Surface.Ceramic;
    f.ribbon([[[x-w*.77,y0,z],[x+w*.74,y0+.012,z],edge,edge],
      [[x-w,y,z+.025],[x+w,y,z+.025],dye(field,4),dye(field,4)],
      [[x-w*.91,y1,z],[x+w*.89,y1-.032,z],edge,edge]]);
    if(f.close) {
      f.surface=Surface.Grain;
      if(wood) {
        f.panel([[x-.079,y-.247,z+.014],[x+.101,y+.027,front],[x-.027,y+.021,front]],edge);
        f.panel([[x-.093,y-.014,front],[x+.024,y+.01,front],[x+.067,y+.238,z+.015]],edge);
        for(const s of SIDES)f.ribbon([[[x+s*w*.763,y0,z+.002],[x+s*w*.669,y0+.022,z+.009],WOOD,edge],
          [[x+s*w,y,z+.027],[x+s*w*.863,y,z+.033],0x9c5931,WOOD],
          [[x+s*w*.866,y1-.022,z+.003],[x+s*w*.774,y1-.018,z+.01],edge,WOOD]],false);
        return;
      }
      {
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
  const front:Point=[x,y,z+.026];
  const rig=(start:number,kind:ArmMotion)=>f.articulate(start,kind,mounted?1.225:1.232,mounted?.043:.042);
  for(const s of SIDES) {
    const start=f.mark;
    let nock:number|undefined;
    const end:Point=[x+s*.087,y+h*s,z-.198];
    if(f.close) {
      const elbow:Point=[x+s*.054,y+h*s*.572,z-.018];
      if(l.id==="composite_bow") {
        // Recurved ends and a pale outer horn. The string remains
        // anchored at the same nock throughout draw and release.
        f.bend([[front,.031,0x762031],[elbow,.029,dye(0xa16642,1)],
          [[x+s*.08,y+h*s*.824,z-.217],.021,0xa62428],[end,.013,EDGE]],3,OPEN);
      } else if(mounted)f.bend([[front,.026,0x8c1f2c],[elbow,.022,l.trim],[end,.014,0xbe2631]],3,OPEN);
      else f.bend([[front,.025,0x593622],
        [[x+s*.027,y+h*s*.302,z+.019],.024,0xefbe58],[elbow,.02,0x875633],
        [[x+s*.076,y+h*s*.836,z-.101],.016,0x965831],[end,.01,EDGE]],3,OPEN);
      // The outer end of the string follows the bow limb. Its inner
      // three-vertex ring releases with the other hand and arrow.
      nock=f.shaft(end,string,.004,EDGE,.004,EDGE,3,OPEN);
    } else f.shaft(front,end,.033,WOOD,.01,l.trim,3,OPEN);
    rig(start,"bow");
    if(nock!==undefined) rig(nock,"draw");
  }
  if(f.close) {
    const arrow=f.mark;
    f.shaft(string,[x+.015,y,z+.29],.009,0xb48d62,.006,EDGE,3,OPEN);
    rig(arrow,"arrow");
    // Fletchings remain visible over the opposite shoulder.
    f.pose=BREATHE;
    f.surface=Surface.Gaiter;
    f.bend([[[.128,.768,-.112],.051,WOOD],[[-.091,1.095,-.13],.068,composite?0x902736:0x77411f],
      [[-.165,1.203,-.148],.074,composite?0xf3ce8c:0xe8ac3f],[[-.225,1.313,-.159],.069,0x6f381f]],4,TOP);
    if(!composite)f.shaft([.018,.826,-.179],[.206,1.085,-.116],.064,dye(0xb39354,2),.059,dye(0x957456,2),5,TOP);
    for(const i of SIDES) {
      f.shaft([-.231+i*.022,1.282,-.145],[-.335+i*.046,1.474+i*.029,-.178],.009,WOOD,.022,EDGE,3,TOP);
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
  f.shaft([x+(x-tip[0])*back,bottom,z+(z-tip[2])*back],tip,.026,WOOD,.022,0xaa7545,3,OPEN);
  f.shaft(tip,[tip[0]-.025,tip[1]+.245,tip[2]+(lance?.125:.04)],lance?.054:.061,l.metal,0,EDGE,4,BOTH);
  if(l.id==="halberdier") {
    f.fabric([[tip[0]-.2,1.93,tip[2]],[tip[0]+.12,1.86,tip[2]],[tip[0]-.16,1.685,tip[2]-.045]],EDGE);
  }
  if(lance || long || l.id==="halberdier") {
    const patch=l.id==="merc_sellsword_pike", banner=l.id==="cataphract";
    const [a,b,c]=tip, drop=banner?.497:patch?.37:.261;
    const reach=banner?1.171:patch?.718:.589;
    const team=dye(l.cloth,5), fold=patch?0x1f796e:banner?0xa94827:l.trim;
    f.surface=patch?Surface.Check:banner?Surface.Sun:Surface.Wings;
    if(f.close || banner) {
      const pennon:[Point,Point,number,number][]=[
        [[a,b-.037,c],[a+.013,b-drop,c-(lance?.163:.071)],team,l.trim],
        [[a-.117,b+.028,c-reach*.473],[a-.128,b-drop+.037,c-reach*.456],fold,team],
        [[a-.243,b-.073,c-reach],[a-.209,b-drop+.087,c-reach*.949],patch?0xce542f:l.trim,fold],
      ];
      if(f.close && (banner || patch || l.id==="alloy_phalanx")){
        pennon.splice(1,0,[[a+.034,b-.022,c-reach*.271],[a+.03,b-drop-.003,c-reach*.291],
          patch?0xd99d4f:team,patch?0x923031:0xf8c265]);
        if(!banner)pennon.splice(3,0,[[a-.244,b+.011,c-reach*.718],[a-.221,b-drop+.052,c-reach*.734],
          patch?0x587c4d:l.trim,fold]);
      }
      f.ribbon(pennon);
    } else f.fabric([[a,b,c],[a-.121,b-.096,c-reach],[a+.008,b-drop,c-.061]],team);
  }
}

function staff(f:Form,l:Look,hand:Point):void {
  const [x,,z]=hand;
  const end:Point=[x,1.79,z];
  f.shaft([x,.052,z],end,.021,l.period>=13?0x39314c:WOOD,.017,l.period>=13?l.metal:l.trim,f.inspection?7:4,TOP);
  if(l.period>=13) {
    f.loft("y",[[x,1.68,z,0,0,BLACK],[x,1.856,z,.097,.08,l.glass],[x,2.031,z,0,0,EDGE]],f.inspection?7:4);
  } else {
    f.shaft([x,1.723,z],[x,1.903,z],.061,l.metal,.041,l.trim,5,TOP);
    if(l.id==="temple_oracle" || l.id==="elder_prophet") {
      const temple=l.id==="temple_oracle";
      const amber=temple?0xffcc66:0xf0af6c;
      if(f.close && !temple){
        // Pale pierced lantern frame with a cool ceramic lip.
        for(const s of SIDES)f.bend([[[x,1.871,z],.023,0x927f50],
          [[x+s*.117,1.929,z],.023,l.trim],[[x+s*.106,2.091,z],.021,0xddd3bc],
          [[x,2.173,z],.014,l.trim]],3,OPEN);
        f.loft("y",[[x,1.909,z,0,0,0x793224],[x,1.998,z,.072,.074,0xe59527],
          [x,2.057,z,.046,.054,0xffea7c],[x,2.107,z,0,0,0xfff3bf]],5,OPEN,Surface.Grain);
      } else {
        arc(f,[x,1.986,z],.15,.154,.035,-1.69,4.59,l.trim,f.close?8:4);
        if(f.close)badge(f,[x,1.984,z+.026],.094,amber,l.glass,Surface.Sun);
      }
    } else if(f.close) for(const s of SIDES) {
      f.shaft(end,[x+s*.14,1.911,z+.015],.024,l.trim,.017,l.trim,3,OPEN);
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
      f.shaft([x,.253,z],[x,1.599,z],.019,l.metal,.024,l.trim,f.inspection?8:4,OPEN);
      f.loft("y",[[x,1.409,z,0,0,l.trim],[x,1.594,z,.121,.083,l.cloth],
        [x,1.953,z-.059,0,0,l.glass]],f.inspection?7:4,OPEN);
      if(f.inspection){
        for(const t of [.277,.416,1.311,1.448]){
          f.loft("y",[[x,t,z,.027,.027,0x2f2444],[x,t+.033,z,.034,.034,l.trim],
            [x,t+.049,z,.028,.028,0xc6a2de]],7,OPEN);
        }
        arc(f,[x,1.693,z],.167,.231,.027,1.475,5.949,l.trim,15,-.13);
      }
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
      if(f.inspection){
        arc(f,[x+.138,y+.17,z+.031],.133,.126,.02,-1.933,3.681,0xeacd81,15,.014);
        for(const s of SIDES)f.shaft([x+.138+s*.134,y+.167,z+.033],
          [x+.138+s*.163,y+.179,z+.046],.018,l.trim,.008,0xfdebd2,5,OPEN);
      }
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
    f.shaft([x-.217,y+.074,z+.039],[x+.147,y+.074,z+.039],.032,l.trim,.029,l.trim,3,TOP);
    f.loft("y",[[x-.051,y+.06,z+.043,.062,.024,l.metal],
      [x-.194,y+.48,z+.204,.059,.019,bevel],[...end,0,0,bevel]],4,OPEN);
    if(f.close){
      f.ribbon([[[x-.098,y+.117,z+.091],[x-.052,y+.117,z+.091],l.trim,l.trim],
        [[x-.212,y+.49,z+.236],[x-.184,y+.49,z+.236],l.lining,l.lining],
        [[x-.294,y+.892,z+.361],[x-.285,y+.892,z+.361],l.metal,l.metal]],false);
      badge(f,[x-.051,y+.102,z+.097],.069,l.trim,dye(l.cloth,4),Surface.Knot);
    }
  } else if(l.id==="copper_axeman") {
    f.shaft([x+.111,y-.237,z-.061],[x-.198,y+.424,z+.113],.028,WOOD,.029,0xc89360,4);
    f.loft("z",[
      [x-.171,y+.347,z+.038,.064,.071,l.metal],
      [x-.208,y+.346,z+.237,.034,.115,0xd7864f],
      [x-.258,y+.347,z+.319,.014,.153,0xfac478],
    ],4,BOTH);
    if(f.close)for(const s of SIDES) {
      f.panel([[x-.171+s*.067,y+.316,z+.099],[x-.21+s*.041,y+.413,z+.234],
        [x-.219+s*.034,y+.264,z+.25]],0x538076,s<0);
    }
  } else {
    const edge:Point=[x-.018,y+.08,z+.047];
    f.shaft([x-.115,y+.077,z+.05],[x+.115,y+.077,z+.05],.022,l.trim);
    if(l.id==="legionary" && f.close){
      f.surface=Surface.Grain;
      f.loft("y",[[...edge,.047,.016,0x8c8c89],
        [x-.118,y+.601,z+.296,.038,.017,EDGE],
        [x-.136,y+.742,z+.359,0,0,0xfffcef]],4,OPEN);
    } else f.shaft(edge,[x-.136,y+(high?.742:.34),z+(high?.359:.43)],.052,l.period>=13 ? l.glass : EDGE,0,0xfffcef,4);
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
  const enamel=id==="heavy_mg"?0x4c533f:id==="aa_gun_squad"?0x434b57:id==="autocannon_squad"?0x354856:
    id==="at_rifleman"?0x724b32:id==="assault_marine"?0x434943:id==="trench_rifleman"?0x644329:0x545550;
  const paint=energy?l.id==="rail_lance_inf"?0x79698c:l.id==="de_aa_squad"?0x585084:
    l.id==="atgm_squad"?0x64483a:0x30555b:modern?enamel:id==="line_musketeer"?0x66341d:id==="matchlock_gunner"?0x754127:0x50331e;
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
    if(f.close) {
      // Curved interlocking shells, with a carried cloth band. Keep the
      // old centres fixed while varying profile and colour by costume.
      const back=launcher?.118:.166;
      const flare=launcher?id==="bazooka_squad"?.916:1.069:aa?1.141:1.206;
      const throat=energy?.714:launcher?.623:.513;
      const emblem=id==="heavy_mg"?Surface.Check:id==="aa_gun_squad"?Surface.Palmette:Surface.Rib;
      const stripe=id==="bazooka_squad"?0xe1b14c:id==="atgm_squad"?0xd56c34:
        id==="manpads_squad"?0x7799b8:id==="autocannon_squad"?0x7c8790:energy?l.glass:l.trim;
      const band=id==="bazooka_squad"?0x892a24:id==="merc_shock_flamer"?0xc6752c:energy?l.lining:0x302f2c;
      const r=energy?diameter*(aa?.829:.893):diameter;
      const shoulder=energy && !aa?.314:.387;
      const end=id==="manpads_squad" || aa?.114:.082;
      const gleam=id==="rail_lance_inf"?0xbc9e65:energy?0x51495d:l.metal;
      const plain=launcher && !energy;
      f.surface=energy?Surface.Rib:emblem;
      f.loft("z",[[x,y,z,r*.704,r*.684,tint(paint,.673)],
        [x,height(z+back),z+back,r*.912,r*flare*(aa?.772:launcher?.93:.719),paint],
        [x,height(shoulder),shoulder,r*.869,r*flare,paint],
        [x,height(shoulder+.044),shoulder+.044,r*.934,r*flare,stripe],
        [x,height(.556),.556,r*throat,r*throat,band],
        [x,height(length-end),length-end,r*throat,r*throat,dye(gleam,2)],
        [...front,r*(plain?.766:.69),r*(plain?.766:.682),energy?l.glass:0x313637]],5,BOTH,f.surface,Surface.Grain);
    } else f.shaft([x,y,z],front,diameter,paint,diameter*.85,dye(l.metal),launcher?5:4);
  } else {
    const radius=f.close?energy?.058:modern?.044:.037:energy?.067:.047;
    const middle:Point=[x,y,.56];
    if(f.close){
      // Match each prop silhouette to its uniform by shaping the stock
      // and finish. Both original hand contacts stay fixed.
      const grip=modern?energy?l.lining:0x28292c:0x744129;
      f.surface=modern?Surface.Rib:Surface.Timber;
      const low=energy?.048:modern?.034:.045;
      f.loft("z",[[x,y-low,z,energy?.046:.033,radius,grip],
        [x,y-.003,.257,energy?.051:.036,radius*(modern?1.294:1.147),paint],
        [...middle,energy?.041:.029,radius*(energy?.927:.759),energy?0x526276:modern?0x454949:0x87522c]],
        5,TOP);
      f.surface=Surface.Grain;
    } else f.shaft([x,y-.021,z],middle,radius,paint,radius,energy?l.metal:paint,4);
    f.shaft(middle,front,energy?.037:modern?.023:.019,0x313338,energy?.028:.016,energy?l.glass:0x656467,4,TOP);
    if(f.close) {
      if(id==="at_rifleman") f.shaft([x,y+.01,.513],[x,y+.019,.573],.05,0x651e26,.045,0xb82626,4,OPEN);
      if(sniper || energy) f.shaft([x,y+.072,.218],[x,y+.081,.543],.028,BLACK,.037,energy ? tint(l.glass,.597) : l.metal,4);
      if(modern && id!=="smg_trooper") f.shaft([x,y-.028,.339],[x,y-.147,.364],.041,BLACK,.034,paint,3,TOP);
      if(id==="smg_trooper") f.shaft([x-.049,y-.078,.344],[x+.053,y-.078,.344],.083,BLACK,.086,paint,6,BOTH);
      if(id==="line_musketeer" || id==="trench_rifleman") f.shaft(front,[x,y+lift+.016,length+.21],.024,EDGE,0,EDGE,4);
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
      f.shaft([-.136,1.069,.057],[.052,1.113,.889],.052,WOOD,.043,0xa27a49,4);
      // Original decorative check strip is also visible at combat distance;
      // the same underlying visual prop contour and fitted pose remain.
      {const prior=f.surface;
        f.surface=Surface.Check;
        f.panel([[-.125,1.161,.291],[-.021,1.161,.291],[.079,1.174,.713],[-.043,1.174,.713]],0xf4cb81,true);
        if(!f.close)f.surface=prior;
      }
      for(const s of SIDES) {
        if(!f.close)f.shaft([.026,1.103,.714],[.026+s*.38,1.128,.586],.032,l.metal,.013,l.trim);
        else f.bend([[[.026,1.103,.714],.032,l.metal],
          [[.026+s*.243,1.127,.696],.023,0x976135],[[.026+s*.38,1.128,.586],.013,l.trim]],3,OPEN);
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
        f.loft("y",[[.221,1.061,.274,.112,.046,0x6b3522],
          [.219,1.237,.292,.112,.047,0x5a3428]],4,TOP,Surface.Gaiter);
        if(f.close){
          f.loft("y",[[.219,1.223,.292,.114,.052,0x8a532d],
            [.219,1.247,.294,.121,.053,l.trim]],4,TOP,Surface.Grain);
          f.panel([[.195,1.145,.352],[.246,1.141,.353],[.249,1.206,.351],[.194,1.203,.351]],0xd4ac61);
        }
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
      if(f.close){
        const synth=l.id==="synth_construct";
        const plate=synth?0x5d4375:0x735331;
        f.loft("z",[[right[0],right[1],right[2],.069,.066,l.lining],
          [-.342,.984,.391,.112,synth?.148:.09,plate],
          [-.337,.974,.493,synth?.054:.092,synth?.065:.082,l.metal],
          [-.337,.974,.528,.04,.049,l.glass]],5,TOP,Surface.Grain);
      } else f.shaft(right,[-.337,.974,.528],.092,l.metal,.078,l.glass,4);
      rig(start,"recoil");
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
      if(f.close) {
        // A soft gusseted satchel, a hard rescue box and a faceted
        // biological case occupy the same animated hand envelope.
        const kit=l.id==="trauma_team";
        const leather=kit?0x426966:0x8f673d;
        const lime=clinic?l.metal:kit?0xb9cebe:0xebd5a8;
        f.surface=clinic?Surface.Ceramic:kit?Surface.Grain:Surface.Gaiter;
        f.loft("y",[[.368,.642,.13,kit?.109:.098,.077,clinic?l.lining:leather],
          [.369,.716,.118,.124,.103,lime],
          [.37,.844,.115,.117,.101,lime],[.376,.893,.115,.09,.078,kit?0x2d5547:lime]],4,BOTH);
      } else f.block(.37,.766,.116,.233,.25,.211,clinic ? l.metal : 0xe5dab7,.88,BOTH);
      if(f.close) {
        const ink=clinic ? l.glass : 0x25685e;
        f.surface=Surface.Grain;
        f.panel([[.274,.743,.223],[.463,.743,.223],[.463,.792,.221],[.274,.792,.221]],ink);
        f.panel([[.344,.675,.218],[.396,.675,.218],[.396,.856,.223],[.344,.856,.223]],ink);
        if(l.id==="field_medic") {
          f.shaft([.275,.923,.127],[.471,.923,.127],.049,EDGE,.051,0xfff5dc,5);
        } else if(l.id==="trauma_team") {
          f.surface=Surface.Wings;
          f.panel([[.495,.703,.197],[.495,.703,.047],[.489,.833,.048],[.489,.833,.196]],0x388594);
          f.bend([[[.306,.858,.139],.019,ink],[[.314,.944,.124],.022,0x1d3b3a],
            [[.437,.941,.125],.022,0x314138],[[.442,.857,.137],.019,ink]],3,OPEN);
        } else {
          f.surface=clinic?Surface.Palmette:Surface.Wings;
          f.panel([[.495,.703,.197],[.495,.703,.047],[.489,.833,.048],[.489,.833,.196]],tint(ink,1.37));
        }
      } else if(l.id==="field_medic"&&f.triangleCount+8<=150) {
        // The carried period medical bag retains its actual pale rolled
        // bandage at ordinary gameplay detail. Same animated guard hand.
        f.surface=Surface.Canvas;
        f.shaft([.275,.915,.127],[.471,.915,.127],.049,0xdbc7a1,.051,0xfff5dc,3);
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
