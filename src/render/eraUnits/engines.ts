import { sprungPanel } from "./ornamentMotion";
import { Surface } from "./surfaces";
import { roundel, timber } from "./machineForms";
import { barrel, wheel } from "./chassis";
import { enamel, pennant, type Strip } from "./filigree";
import { BOTH, Form, OPEN, RECOIL, REST, SIDES, dye, tint, type Motion, type Point, type Section } from "./form";
import { draughtOx } from "./riders";
import type { Look } from "./wardrobe";

const OAK=0x98623c, BEAM=0x593822, IRON=0x48403a, STONE=0x8b7f70;

function axle(f:Form,l:Look,x:number,z:number,r:number):void {
  const rim=l.period<=7?BEAM:IRON;
  const motif=l.id==="copper_war_cart"?Surface.Rosette:l.id==="torsion_catapult"?Surface.Sun:
    l.id==="trebuchet"?Surface.Laurel:l.id==="gatling_team"?Surface.Sun:Surface.Wheel;
  const hub=l.id==="copper_war_cart"?0xf69251:l.id==="torsion_catapult"?0xe5bf7c:l.id==="trebuchet"?0xe1ad66:
    l.period<8?tint(l.trim,.779):l.metal;
  const stripe=r<.25?undefined:l.id==="field_cannon"?0xbd4829:l.period<=4?0xdb8140:0xc49163;
  for(const s of SIDES)wheel(f,s,x,r+.02,z,r,.134,hub,rim,motif,stripe);
}

// The ram beam drives through the front of the carriage at contact.
export const RAM_STROKE:Motion=[0,0,.284];

/** The sculpted crew ride on the existing vehicle. Both occupants share
 * the cart suspension and its confirmed action, with no extra actors. */
function crew(f:Form,l:Look,x:number,y:number,z:number):void {
  const bronze=l.id==="copper_war_cart", skin=bronze?0xd79767:0xdeae8a;
  const tunic=bronze?(x<0?0xaa3e2e:0xf3da9f):0x30456a;
  const helmet=bronze?(x<0?0xb56832:0xe6b659):0x343d51;
  if(!f.close) {
    f.loft("y",[[x,y,z,.189,.119,dye(l.cloth,4)],[x,y+.322,z+.042,.171,.129,tunic],
      [x,y+.572,z+.06,0,0,helmet]],3);
    if(bronze) {
      const spear=f.mark;
      f.shaft([x+.124,y+.193,z+.153],[x+.124,y+.944,z+.329],.069,l.metal,0,l.trim,3,OPEN);
      f.articulate(spear,"thrust",y+.284,z+.05);
    }
    return;
  }
  // Compact passenger cut. The sloped shoulder terminates inside a
  // separate jaw; the brim projects past the face, keeping the eye line
  // visible above the collar at both the seated and standing heights.
  const left=x<0;
  const hem=bronze?dye(0x672a1d,2):0x1d263e;
  const crown=bronze?left?0xebae64:0xfad889:0x384461;
  f.loft("y",[
    [x,y,z,.139,.108,hem],
    [x,y+.337,z+.043,.194,.129,dye(tunic,2)],
    [x,y+.464,z+.069,0,0,bronze?0xeebc63:0xa2835e],
  ],6,OPEN,bronze?Surface.Scale:Surface.Tunic);
  f.loft("y",[
    [x,y+.379,z+.132,.076,.082,tint(skin,.97)],
    [x,y+.529,z+.089,.104,.101,tint(skin,1.118)],
  ],6,OPEN,Surface.Face);
  f.loft("y",[
    [x,y+.518,z+.079,.124,.122,bronze?0x81401d:0x1b1e2b],
    [x,y+(bronze?(left?.614:.62):.586),z+.069,.097,.098,helmet],
  ],6,1,bronze?Surface.Alloy:Surface.Helmet,bronze?Surface.Rosette:Surface.Alloy);
  if(!bronze) {
    enamel(f,"y",[[x-.099,y+.514,z+.155],[x+.099,y+.514,z+.155],
      [x+.064,y+.479,z+.244],[x-.064,y+.479,z+.244]],0x242535);
  }
  f.surface=bronze?Surface.Scale:Surface.Tunic;
  for(const s of SIDES) {
    const arm=f.mark;
    const dx=x+s*.154;
    const wrist=bronze&&s>0?y+.251:y+.184;
    const sleeve:[Point,number,number][]=[
      [[dx,y+.31,z+.046],.074,dye(tunic,4)],
      [[x+s*.203,y+.181,z+.122],.055,bronze?crown:0x14213c],
      [[dx,wrist,z+.286],.047,skin],
    ];
    if(!bronze)sleeve.splice(2,0,[[x+s*.177,y+.184,z+.224],.063,0xf4bd64]);
    f.bend(sleeve,3);
    if(bronze&&s>0) {
      f.shaft([dx,y+.091,z+.281],[dx,y+.974,z+.333],.026,BEAM,0,0xe29d4b,3,OPEN);
      f.articulate(arm,"thrust",y+.298,z+.044);
    }
  }
  f.surface=Surface.Timber;
}

function chariot(f:Form,l:Look):void {
  for(const s of SIDES) draughtOx(f,s*.285);
  f.surface=Surface.Timber;
  f.shaft([-.568,.633,.847],[.568,.633,.847],.054,dye(BEAM,2),.054,dye(OAK,2),3);
  if(f.close) f.shaft([0,.37,-.436],[0,.628,.83],.051,BEAM,.054,OAK,3,OPEN);
  axle(f,l,.537,-.53,.326);
  if(f.close) {
    // Narrow footboard, flared rail and a recessed seat at waist height.
    f.loft("y",[
      [0,.291,-.527,.427,.351,dye(tint(BEAM,.82),3)],
      [0,.819,-.527,.495,.423,dye(OAK,4)],
      [0,.752,-.527,.412,.347,0xbd7446],
    ],4,1,Surface.Knot,Surface.Timber);
    const cloth=f.mark;
    for(const s of SIDES) {
      const x=s*.512;
      enamel(f,"x",[[x,.818,-.218],[x,.818,-.821],[x-s*.047,.493,-.731],[x-s*.047,.469,-.326]],
        0xffc270,Surface.Palmette);
    }
    f.drape(cloth,.818,.349);
  }else f.block(0,.542,-.527,.977,.503,.844,dye(OAK,4),1.068,1,Surface.Knot);
  for(const s of SIDES) crew(f,l,s*.208,.71,s<0?-.605:-.467);
}

/** A carved ram mask stays on the old contact channel. The charcoal
 * eyes and spiralling copper horns lean back under the eaves. */
function ramMask(f:Form,l:Look):void {
  f.pose=RAM_STROKE;
  f.loft("z",[
    [0,.55,-.917,.166,.156,BEAM],
    [0,.562,1.064,.155,.166,0x915e33],
    [0,.611,1.246,.251,.248,0xd5954d],
    [0,.539,1.489,.147,.12,0x985229],
  ],f.close?6:4,BOTH,Surface.Timber,Surface.Helmet);
  for(const s of SIDES) {
    if(f.close) {
      f.surface=Surface.Alloy;
      f.bend([
        [[s*.109,.711,1.293],.116,0x764424],
        [[s*.262,.858,1.206],.093,0xf5c36a],
        [[s*.371,.779,1.087],.072,0xc77d3e],
        [[s*.348,.611,1.178],.026,0xf0d39a],
      ],3,1);
      enamel(f,"x",[[s*.221,.638,1.269],[s*.185,.638,1.39],
        [s*.214,.686,1.312]],0x20161b);
      f.surface=Surface.Timber;
    }else f.shaft([s*.133,.687,1.274],[s*.32,.846,1.198],.088,l.metal,.067,l.trim,3,OPEN);
  }
  f.pose=REST;
}

/** Dark overlapping oak and iron on the ram, a higher barrel of red
 * canvas on the wagon. The bands rise to the same seams as the roof. */
function canopy(f:Form,ram:boolean,l:Look):void {
  const cloth=ram?0x605346:0x832529;
  const roof:Section[]=[
    [0,ram?.899:.653,0,ram?.531:.466,.902,tint(cloth,.637)],
    [0,ram?1.022:.941,0,ram?.519:.535,.917,dye(cloth,2)],
    [0,ram?1.243:1.258,0,ram?.251:.296,.864,dye(tint(cloth,1.129),1)],
  ];
  if(!ram&&f.close)roof.splice(2,0,[0,1.131,0,.463,.926,0xa93629]);
  f.loft("y",roof,4,1,ram?Surface.Timber:Surface.Mantle,ram?Surface.Alloy:Surface.Mantle);
  if(!f.close)return;
  f.surface=ram?Surface.Rib:Surface.Alloy;
  const rim=ram?0xd69854:l.trim;
  for(const i of [-1,0,1]) {
    const z=i*(ram?.692:.731);
    const r=ram?.081:i===0?.045:.061;
    const band:Strip=[];
    const returnAt=(s:number,j:number)=>{
      const [,y,,x]=roof[j]!;
      const edge=j===roof.length-1;
      const a=ram?(edge?0xaf9779:IRON):(edge?0xd49353:0x692d21);
      band.push([[s*(x+.017),y+.017,z-r],[s*(x+.017),y+.017,z+r],a,edge?rim:tint(a,1.21)]);
    };
    for(let j=1;j<roof.length;j++)returnAt(-1,j);
    for(let j=roof.length-1;j>=1;j--)returnAt(1,j);
    f.ribbon(band,false);
  }
}

/** Original gilt devices. Their corners lie in the carrier's sloping
 * plane so the same cloth movement bends the border and the emblem. */
function lion(f:Form):void {
  const at=(x:number,y:number,depth=0):Point=>[x,y,.594+(.693-y)*.633+depth];
  enamel(f,"z",[at(-.084,.315),at(.084,.315),at(.183,.439),at(.177,.548),
    at(.093,.647),at(-.093,.647),at(-.177,.548),at(-.183,.439)],0xca612b,Surface.Grain);
  for(const s of SIDES) {
    enamel(f,"z",[at(.044*s,.551,.006),at(.139*s,.632,.006),
      at(.101*s,.493,.006)],0xffcb6a);
  }
  enamel(f,"z",[at(-.108,.563,.011),at(.108,.563,.011),
    at(.052,.386,.011),at(-.052,.386,.011)],0xffcf78);
  for(const s of SIDES)enamel(f,"z",[at(s*.012,.48,.033),
    at(s*.093,.542,.033),at(s*.064,.461,.033)],0x391f17);
  enamel(f,"z",[at(-.041,.436,.031),at(.041,.436,.031),at(0,.394,.031)],0x4c2415);
}

function gate(f:Form):void {
  // One layer, with an open arch. Keeping the merlons in the same
  // fold as the header avoids overlapping two cloth surfaces in motion.
  const h=1.301;
  const bar=(x:number,z:number,w:number,d:number)=>{
    enamel(f,"y",[[x-w,h,z],[x+w,h,z],[x+w,h,z+d],[x-w,h,z+d]],0xffdc8b);
  };
  for(const s of SIDES)bar(s*.136,-.185,.054,.38);
  bar(0,-.099,.082,.143);
  bar(0,-.23,.043,.131);
}

function wagon(f:Form,l:Look):void {
  const ram=l.id==="battering_ram";
  for(const s of SIDES)axle(f,l,.527,.552*s,.245);
  const covered=!ram&&f.close;
  f.block(0,.356,0,.949,.201,covered?1.631:1.722,
    dye(tint(OAK,.794),1),1,covered?OPEN:1,Surface.Timber);
  if(ram) {
    ramMask(f,l);
    for(const s of SIDES) {
      f.loft("y",[[s*.457,.334,0,.051,.825,0x523321],
        [s*.44,1.012,0,.043,.811,0x995833]],4,OPEN,Surface.Timber);
      if(f.close)for(const i of SIDES){
        const z=i*.645;
        enamel(f,"x",[[s*.508,.398,z-.086],[s*.508,.398,z+.086],
          [s*.499,.958,z+.02],[s*.499,.958,z-.062]],0x74442a,Surface.Alloy);
      }
    }
    const rear=f.mark;
    f.surface=Surface.Mantle;
    f.fabric([[-.197,1.239,-.814],[.183,1.239,-.814],[.204,1.057,-1.207],
      [-.131,1.109,-1.226]],dye(0xc34128,5));
    f.drape(rear,-.814,.399,"flag");
    enamel(f,"z",[[-.249,.821,.938],[.249,.821,.938],[.224,1.206,.916],[-.224,1.206,.916]],
      0xe4a457,Surface.Laurel);
  }else{
    f.block(0,.588,0,.955,.301,1.657,dye(OAK,3),.969,1,Surface.Timber);
    if(f.close)for(const s of SIDES)for(const z of [-.692,0,.692]) {
      enamel(f,"x",[[.483*s,.415,z-.043],[.483*s,.415,z+.043],
        [.489*s,.75,z+.054],[.489*s,.75,z-.054]],IRON,Surface.Alloy);
    }
  }
  canopy(f,ram,l);
  const harness=f.mark;
  for(const s of SIDES) {
    const x=s*.548;
    enamel(f,"x",[[x,.971,-.324],[x,.971,.313],[x,.523,.231],[x,.523,-.248]],
      dye(l.trim,5),ram?Surface.Laurel:Surface.Rosette);
    enamel(f,"x",[[x,.532,-.248],[x,.532,.232],[x,.381,0]],ram?0xae6038:0x962c1d);
    if(f.close) {
      enamel(f,"x",[[x+s*.007,.944,-.329],[x+s*.007,.944,.32],
        [x+s*.007,.994,.318],[x+s*.007,.994,-.33]],0xe0a354,Surface.Alloy);
    }
  }
  f.drape(harness,.973,.562);
  if(!ram) {
    barrel(f,l,0,.678,.547,.173,.833,.609);
    const crest=f.mark;
    if(f.close)gate(f);
    else enamel(f,"y",[[-.263,1.282,-.313],[.263,1.282,-.313],[.263,1.282,.302],[-.263,1.282,.302]],
      0xf7bf6d,Surface.Wings);
    f.drape(crest,.291,.591,"flag");
    if(f.close) {
      enamel(f,"z",[[-.302,.742,.942],[.302,.742,.942],[.263,1.142,.942],[-.263,1.142,.942]],
        0x382527,Surface.Helmet);
      for(const s of SIDES)f.loft("y",[
        [s*.307,.709,.949,.116,.062,dye(l.shell,3)],
        [s*.294,1.006,.96,.074,.047,0xcb8645],
      ],4,1,Surface.Alloy);
    }
  }
}

/** The triangular hangings are pinned behind the rails. Their lower
 * ends stay close to the wheels throughout the native travel cycle. */
function frame(f:Form,l:Look,s:number,height:number,high:boolean):void {
  const pivot:Point=[s*.286,height,.145];
  const foot:Point=[s*.353,.296,.702];
  const heel:Point=[s*.353,.296,-.81];
  const metal=high?0xc8a365:0xd28a42;
  if(f.close) {
    timber(f,[s*.342,.283,-.96],[s*.342,.283,.964],.086,.09,dye(0x7c4b30,1),1,3);
    timber(f,heel,pivot,.079,.085,0x965b31,.848,0,[s,.224,.081,0xf0c470,true],
      ...(high?[]:[[s,.793,.071,0xe7c787,true] as const]));
    timber(f,foot,pivot,.081,.096,0x935128,.836,0,[s,.139,.079,metal]);
    const x=s*.466;
    f.pose=sprungPanel(s*.921,.399,true);
    enamel(f,"x",[[x,height-.18,.113],[x,height-.08,.308],[x,height+.136,.201],[x,height+.048,.012]],
      high?0xd8a263:0xd8873d,high?Surface.Laurel:Surface.Orbit);
    f.pose=REST;
  }else{
    f.block(s*.343,.278,0,.168,.176,1.923,dye(0x7c4b30,2));
    f.shaft(heel,pivot,.084,BEAM,.061,OAK,3,OPEN);
    f.shaft(foot,pivot,.083,OAK,.062,tint(OAK,1.209),3,OPEN);
  }
  const cloth=f.mark;
  const y=height-.111;
  const tile=high?Surface.Palmette:Surface.Knot;
  // Frontal projection keeps the meander a constant width at the apex.
  // Separate the warm outer weave and the shadowed reverse lining.
  for(const facing of SIDES) {
    const first=f.mark;
    const ink=dye(facing===s?tint(l.trim,.953):0x745337,5);
    f.vertex(s*.343,y,.057,ink,.973,f.pose,.321,.877,tile);
    f.vertex(s*.343,y,.201,ink,.973,f.pose,.704,.877,tile);
    f.vertex(s*.402,.364,.566,ink,1,f.pose,.969,.035,tile);
    f.vertex(s*.402,.36,-.48,ink,1,f.pose,.031,.035,tile);
    if(facing>0)f.patch([first,first+1,first+2,first,first+2,first+3]);
    else f.patch([first,first+2,first+1,first,first+3,first+2]);
  }
  if(f.close&&!high) {
    // The hem is a separate narrow welt, over the quilted reverse.
    const x=s*.411;
    enamel(f,"x",[[x,.379,-.474],[x,.379,.56],[x,.426,.539],[x,.426,-.452]],
      0xfdd490,Surface.Alloy);
  }
  f.drape(cloth,y,y-.36);
  f.surface=Surface.Timber;
}

/** Turned wood with two corded cuffs. Orient the long grain along
 * the shaft, then take a transverse slice of the corded relief for the
 * four exposed facets of each wrap. All points share one swing channel. */
function boundTimber(f:Form,heel:Point,tip:Point):void {
  const dy=tip[1]-heel[1],dz=tip[2]-heel[2],length=Math.hypot(dy,dz);
  const first=f.mark;
  const cut=(t:number,i:number,pad=0):Point=>{
    const angle=(i-.5)*Math.PI/3;
    const r=.094+.009*t+pad,h=r*Math.sin(angle)/length;
    return [r*Math.cos(angle),heel[1]+dy*t+h*dz,heel[2]+dz*t-h*dy];
  };
  for(let t=0;t<=1;t++)for(let i=0;i<6;i++) {
    f.vertex(...cut(t,i),t?0x8f502e:0xa26341,i>3?.674:1,f.pose,
      t,.024+.221*(i%2),Surface.Timber);
    if(t) {
      const j=first+i,k=first+(i+1)%6;
      f.patch([j,k,j+6,j+6,k,k+6]);
    }
  }
  for(let i=1;i<5;i++) {
    f.triangle(first,first+i+1,first+i);
    f.triangle(first+6,first+6+i,first+7+i);
  }
  for(const t of [.166,.774]) {
    for(let i=0;i<=4;i++){
      const v=.306+.102*i;
      const j=f.vertex(...cut(t-.064,i,.008),0xae6b35,1,f.pose,.057,v,Surface.Tread);
      f.vertex(...cut(t+.064,i,.009),0xf4c378,1,f.pose,.641,v,Surface.Tread);
      if(i)f.patch([j-2,j,j-1,j-1,j,j+1]);
    }
  }
}

function engine(f:Form,l:Look):void {
  const high=l.id==="trebuchet";
  const height=high?1.47:.964;
  for(const s of SIDES) {
    axle(f,l,.474,s*.647,.194);
    frame(f,l,s,height,high);
  }
  if(f.close) {
    f.loft("x",[[-.462,height,.144,.086,.086,0x995b27],
      [.462,height,.144,.086,.086,0xcf8a41]],5,BOTH,Surface.Rib,Surface.Wheel);
  }else f.shaft([-.48,height,.144],[.48,height,.144],.078,BEAM,.078,OAK,3);
  f.pose=RECOIL;
  const start=f.mark;
  const arm:Point=[0,height-(high?.821:.402),high?-1.196:-.844];
  const tip:Point=[0,height+(high?.289:.394),high?.679:.461];
  const shoulder:Point=high?tip:[0,tip[1]-.131,tip[2]-.119];
  if(f.close&&!high)boundTimber(f,arm,shoulder);
  else if(f.close)timber(f,arm,shoulder,.078,.079,0x915632,1.089,BOTH,[1,.196,.102,0xf2c989,true],[1,.863,.073,0xd79255]);
  else f.shaft(arm,shoulder,.061,OAK,.086,BEAM,4,BOTH);
  if(high && f.close) {
    f.shaft(arm,[0,.306,-.484],.017,BEAM,.017,BEAM,3,OPEN);
    f.block(0,.274,-.419,.335,.154,.391,dye(l.lining));
  } else if(!high && !f.close) {
    // A recessed cup stays on the arm. The stone belongs to the one
    // confirmed release and cannot remain baked onto the empty carriage.
    f.loft("y",[
      [0,tip[1]-.138,tip[2],.199,.191,BEAM],
      [0,tip[1]+.047,tip[2],.221,.213,OAK],
      [0,tip[1]-.015,tip[2],0,0,tint(BEAM,.54)],
    ],4);
  } else if(!high) {
    // Recess the dark cup inside its hammered bronze lip.
    f.loft("y",[
      [0,tip[1]-.161,tip[2],.131,.143,0x5e351b],
      [0,tip[1]-.067,tip[2],.224,.226,0x84431c],
      [0,tip[1]+.043,tip[2],.211,.21,0xb07645],
      [0,tip[1]+.066,tip[2],.158,.15,0xe1b874],
      [0,tip[1]-.013,tip[2],0,0,0x331e17],
    ],6,BOTH,Surface.Rib,Surface.Timber);
  }
  f.swing(start,[0,height,.144],high ? "counterweight" : "torsion");
  if(high) {
    // The hanging block follows the arm tip, but stays upright throughout
    // its sweep. All its vertices carry the same anchor-relative offset.
    f.pose=[tip[1]-height,tip[2]-.144,-113/256];
    if(f.close) {
      f.shaft(tip,[0,height-.177,.679],.024,BEAM,.024,BEAM,3,OPEN);
      f.block(0,height-.252,.679,.426,.291,.312,STONE,.906,1);
      f.surface=Surface.Rib;
      for(const s of SIDES) {
        const x=s*.117;
        f.ribbon([
          [[x+.029,height-.096,.539],[x-.029,height-.096,.539],0x745331,0xa97747],
          [[x+.029,height-.096,.837],[x-.029,height-.096,.837],0xd5a35d,0xbe8d4d],
          [[x+.029,height-.397,.847],[x-.029,height-.397,.847],0x644526,0x795431],
        ],false);
      }
      f.surface=Surface.Timber;
    } else {
      f.shaft(tip,[0,height-.158,.679],.026,BEAM,.022,OAK,3,OPEN);
      f.block(0,height-.253,.679,.432,.277,.319,STONE);
    }
  }
  f.pose=REST;
  if(!high && f.close)f.loft("x",[[-.429,.37,-.385,.086,.091,dye(0x835226,3)],
    [.429,.37,-.385,.086,.091,dye(0xac7946,3)]],5,BOTH,Surface.Rib,Surface.Wheel);
  if(high) {
    // Sling and lion standard hang from different rails. Keep the
    // standard below the full sweep of the counterweight.
    f.shaft([-.361,.699,.548],[.361,.699,.548],.052,BEAM,.052,OAK,3,OPEN);
    const standard=f.mark;
    f.surface=f.close?Surface.Mantle:Surface.Sun;
    f.fabric([[-.263,.693,.582],[.263,.693,.582],[.209,.271,.849],
      [-.209,.271,.849]],f.close?dye(0x6b2816,1):0xf8c063);
    if(f.close)lion(f);
    f.drape(standard,.693,.446);
  }
}

function carriage(f:Form,l:Look):void {
  const id=l.id, howitzer=id==="heavy_howitzer", gatling=id==="gatling_team";
  const y=howitzer?.577:.469, z=gatling?.25:.126;
  axle(f,l,.446,z,gatling?.297:.388);
  for(const s of SIDES) {
    const toe:Point=[s*(howitzer?.491:.353),.095,-.951];
    const shoulder:Point=[s*.231,y-.061,z+.23];
    const body=dye(howitzer?l.shell:OAK,3);
    if(f.close)timber(f,toe,shoulder,.064,.066,body,1.276,2,[s,.114,.058,howitzer?IRON:0xc78c4a]);
    else f.shaft(toe,shoulder,.076,body,.084,BEAM,3);
  }
  f.loft("y",[[0,y-.186,z,.29,.349,dye(howitzer?l.metal:OAK,2)],
    [0,y+.077,z-.064,.334,.296,dye(howitzer?l.shell:BEAM,3)]],4,1,
    howitzer?Surface.Alloy:Surface.Timber);
  if(howitzer) {
    if(!f.close)f.block(0,.709,.261,1.088,.513,.15,dye(l.shell,3),.824,1,Surface.Rivet);
    for(const s of SIDES) {
      const x=s*.316;
      if(f.close) {
        // Two raised scallops leave the dark central casting visible.
        f.loft("y",[
          [s*.291,.451,.261,.258,.082,0x343635],
          [x,.981,.255,.208,.077,dye(0x596257,4)],
        ],4,1,Surface.Alloy);
        enamel(f,"z",[[x-.18,.949,.346],[x+.18,.949,.346],
          [x+.139,1.041,.32],[x-.142,1.041,.32]],0xb99359,Surface.Rib);
      }
      f.pose=sprungPanel(s*.61,.79,true);
      if(f.close)roundel(f,"z",[x,.795,.356],.179,0xe1b46d,0x754529,Surface.Star,8);
      else enamel(f,"z",[[x-.106,.696,.356],[x+.106,.696,.356],
        [x+.106,.894,.354],[x-.106,.894,.354]],0xdaa76b,Surface.Star);
      f.pose=REST;
    }
  }else{
    const cloth=f.mark;
    f.surface=gatling?Surface.Sun:Surface.Rosette;
    for(const s of SIDES) {
      const x=s*.349;
      const colour=gatling?0xc2a163:0xc83127;
      f.fabric([[x,y+.077,-.726],[x,y+.077,-.212],[x+s*.027,y-.231,-.283],[x+s*.027,y-.256,-.645]],
        f.close?colour:dye(colour,3));
      if(f.close) {
        const a=x+s*.031;
        enamel(f,"x",[[a,y-.181,-.667],[a,y-.18,-.263],[a,y-.227,-.284],[a,y-.25,-.646]],
          gatling?0x433126:0xffdfaa,Surface.Knot);
        if(!gatling)roundel(f,"x",[a+s*.013,y-.058,-.46],.121,
          dye(0x771b1a,1),0xf8d793,Surface.Rosette,6);
      }
    }
    f.drape(cloth,y+.077,.33);
    if(f.close&&!gatling) {
      f.shaft([-.286,y-.078,-.151],[-.295,y+.265,-.156],.026,BEAM,.018,OAK,3,OPEN);
      pennant(f,[-.295,y+.252,-.156],.581,.218,0xf7deab,0xb63028);
    }
    f.surface=Surface.Timber;
  }
  if(gatling) {
    f.block(0,.309,-.419,.612,.113,.382,dye(BEAM,2),1,1,Surface.Timber);
    if(f.close) {
      for(const s of SIDES) {
        f.shaft([s*.26,.282,-.141],[s*.26,.531,-.637],.034,OAK,.023,BEAM,3,OPEN);
        f.shaft([s*.102,.368,-.48],[s*.131,.236,-.141],.079,0x2d3f56,.053,0x392321,3,OPEN);
      }
    }
    crew(f,l,0,.336,-.435);
    for(const s of SIDES)barrel(f,l,s*.057,y+.108,-.107,.047,.924,.017);
    f.loft("y",[[0,.491,.187,.156,.118,0x513b21],[0,.701,.158,.065,.071,0xd59f51]],
      4,1,Surface.Alloy,Surface.Wheel);
  } else barrel(f,l,0,y+.137,-.267,howitzer?.123:.159,howitzer?1.632:1.177,howitzer?.514:.277);
}

export function siege(f:Form,l:Look):void {
  f.surface=Surface.Timber;
  if(l.id==="copper_war_cart") chariot(f,l);
  else if(l.model==="cart") wagon(f,l);
  else if(l.model==="engine") engine(f,l);
  else carriage(f,l);
}
