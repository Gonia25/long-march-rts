import { chevron, enamel, inlay, type Strip } from "./filigree";
import { platedShell, quill, roseWheel, roundel, trackLoop } from "./machineForms";
import { coachStyle, coachwork, fox, roofCase, weatherGlass } from "./coachwork";
import { Surface } from "./surfaces";
import { LINK, sprungPanel } from "./ornamentMotion";
import { BOTH, Form, OPEN, REST, RECOIL, SIDES, TOP, dye, tint, type Point, type Section } from "./form";
import type { Look } from "./wardrobe";

const RUBBER=0x312d29, UNDER=0x292629, BLACK=0x1a1816;

/** Inset hub, bevel and tyre all follow the same rolling contact. */
export function wheel(f:Form,s:number,x:number,y:number,z:number,r:number,w:number,hub:number,
    tire=RUBBER,motif=Surface.Wheel,rim?:number):void {
  if(f.close) {
    roseWheel(f,s,x+w*.5,y,z,r,tint(hub,1.072),w,tire,rim);
    return;
  }
  // Small distant wheels finish at a single point hidden in the axle.
  const start=f.mark;
  const rows:Section[]=[
    [s*(x-w*.5),y,z,r<.3?0:r,r<.3?0:r,tire],
    [s*(x+w*.5),y,z,r,r,tint(hub,.826)],
  ];
  if(rim!==undefined&&r>=.35)rows.unshift([s*(x-w*.425),y,z,0,0,tint(hub,.62)]);
  f.loft("x",s>0?rows:rows.reverse(),5,s>0?TOP:2,Surface.Tread,motif);
  f.wheel(start,y,z);
}

export function barrel(f:Form,l:Look,x:number,y:number,z:number,r:number,length:number,lift:number):void {
  const prior=f.pose;
  f.pose=[prior[0],prior[1],length<0?.126:-.139];
  const rail=l.period>=13, cast=l.model==="cart" || l.model==="carriage";
  const bronze=cast && l.id!=="heavy_howitzer";
  const iron=bronze?0x543b28:l.id==="landship_tank"?0x322822:tint(l.metal,.53), band=bronze?0xb57436:rail?l.glass:l.metal;
  const wide=r>.078, rounded=wide&&(cast||l.model==="armor")&&!rail;
  // Concentric silhouettes are painted into the same sweep. Keep a
  // dark recess, a patinated rim and a bronze collar on old castings.
  const row=(t:number,s:number,ink:number):Section=>[x,y+lift*t,z+length*t,r*s,r*s,ink];
  const rows=[row(0,1.243,iron)];
  if(f.close&&l.id!=="landship_tank") {
    if(cast&&wide)rows.push(row(.284,1.142,bronze?0x976839:0x7d755e));
    if(rounded&&!cast) {
      const heavy=l.id==="heavy_he_tank", modern=l.id==="main_battle_tank";
      rows.push(row(heavy?.531:.356,heavy?1.163:1.141,heavy?0x775947:modern?0x57716f:0x918454));
      rows.push(row(.793,heavy?.719:.681,iron));
    }else rows.push(row(cast?.764:.611,cast?.911:.746,rail?l.shell:iron));
  }
  if(f.close&&l.id==="field_cannon")rows.push(row(.839,1.113,0xe4ab57));
  rows.push(row(1,cast?1.09:.84,band));
  if(f.close&&wide)rows.push(row(1.004,cast?.762:.596,BLACK));
  if(length<0)rows.reverse();
  const sides=rounded?(f.close?6:5):f.close&&wide?4:3;
  f.loft("z",rows,sides,length<0?2:TOP,cast||l.id==="landship_tank"?Surface.Alloy:Surface.Rib,Surface.Grain);
  f.pose=prior;
}

/** Raked command pod. Its dark bezel and twin bright inlays use four
 * front-facing triangles instead of separate boxes. */
export function pod(f:Form,l:Look,x:number,y:number,z:number,w:number,h:number,d:number):void {
  const prior=f.pose;f.pose=[prior[0],prior[1],-.105];
  const front=z+d*.5;
  const rows:Section[]=[
    [x,y-h*.33,z-d*.5,w*.469,h*.43,dye(l.shell,3)],
    [x,y+h*.31,front,w*.5,h*.5,l.metal],
  ];
  if(f.close)rows.push([x,y+h*.31,front+.015,w*.427,h*.427,UNDER]);
  f.loft("z",rows,4,BOTH,Surface.Rib,Surface.Rivet);
  if(f.close)for(const s of SIDES) {
    const cx=x+s*w*.203, zf=front+.022;
    enamel(f,"z",[[cx-w*.118,y+.078*h,zf],[cx+w*.118,y+.078*h,zf],
      [cx+w*.08,y+.54*h,zf],[cx-w*.08,y+.54*h,zf]],l.period>=13?l.glass:BLACK);
  }
  f.pose=prior;
}

/** A turning hub seen through the track skirt, or on a far silhouette.
 * Only its outward-facing side is exposed. */
export function wheelFace(f:Form,x:number,y:number,z:number,r:number,ink:number,compact=false):void {
  const start=f.mark,surface=f.surface;
  const points:Point[]=[[x,y-r,z],[x,y,z-r],[x,y+r,z]];
  if(!compact) points.push([x,y,z+r]);
  f.surface=Surface.Wheel;
  f.panel(points,ink,x<0);
  f.wheel(start,y,z);
  f.surface=surface;
}

const BRASS=0xd49d54, BONE=0xffe6b5, RUST=0xa94328, SLATE=0x323845;

/** A returning line of cast links on the exposed upper run. The shader
 * moves each link through the same opening, tied to the wheel phase. */
function links(f:Form,x:number,y:number,span:number,ink:number):void {
  const prior=f.pose;
  for(let i=0;i<3;i++) {
    // Bake separated links too, for stills which don't run a motion pass.
    const phase=Math.round((i+.5)*64/3)/64, z=(phase-.5)*span;
    f.pose=[phase,span,LINK/256];
    enamel(f,"y",[[x-.107,y,z-.029],[x+.107,y,z-.029],[x+.104,y,z+.029],[x-.104,y,z+.029]],ink);
  }
  f.pose=prior;
}

/** At field distance an eight-corner outer belt closes at a single
 * point inside the hull. Its long bevels follow the same footprint and
 * the axle still has a separate, continuously rolling outer hub. */
function insetBelt(f:Form,s:number,x:number,y:number,z:number,h:number,depth:number,ink:number):void {
  const rim:Section[]=[
    [x-s*.194,y,z,0,0,UNDER],
    [x+s*.149,y,z,h,depth,ink],
  ];
  f.loft("x",s>0?rim:rim.reverse(),8,s>0?TOP:2,Surface.Tread);
}

/** Folded mudguard. Its inclined lip sits just outside the side plate,
 * leaving the exposed continuous moving links on the centre run. */
function guard(f:Form,s:number,x:number,z:number,h:number,body:number,early:boolean,swept:boolean):void {
  const original=f.surface;
  const edge=early?0xc59957:swept?0x79bcc9:0x908574;
  const fold:Strip=[];
  for(const [t,k,paint] of [[-.87,.816,tint(body,.713)],[-.69,1,body],
    [swept?.682:.704,1,body],[swept?.929:.805,swept?.746:.883,tint(body,.78)]] as const) {
    fold.push([[x+s*.182,h*k+.021,z*t],[x-s*.155,h*k+.027,z*t],
      dye(tint(paint,.829),3),dye(tint(edge,.9),2)]);
  }
  f.surface=early?Surface.Rib:swept?Surface.Ceramic:Surface.Alloy;
  f.ribbon(s>0?fold:fold.reverse(),false);
  f.surface=original;
}

/** Weathered recognition panel. The short end of the plate sample
 * contains two rows of studs and a raised longitudinal seam. Crop the
 * recognition stripes to the worn painted area between fasteners. */
function sidePlate(f:Form,s:number,x:number,h:number,z:number,stripe?:number):void {
  const j=f.mark;
  const flank=stripe===undefined;
  const ink=flank?dye(0x837054,3):0xe6c990;
  const t=stripe??0;
  const lo=flank?.008:.202, hi=flank?.649:.611;
  const a=flank?.006:.26,b=flank?.994:.586;
  f.vertex(x,h*.638,flank?-z*.659:t+.078,ink,.758,f.pose,a,lo,Surface.Rib);
  f.vertex(x,h*.638,flank?z*.817:t+.293,ink,.803,f.pose,b,lo,Surface.Rib);
  f.vertex(x,h*1.03,flank?z*.696:t-.089,ink,1,f.pose,b,hi,Surface.Rib);
  f.vertex(x,h*1.03,flank?-z*.74:t-.309,ink,.981,f.pose,a,hi,Surface.Rib);
  if(s>0)f.patch([j,j+2,j+1,j,j+3,j+2]);
  else f.patch([j,j+1,j+2,j,j+2,j+3]);
}

/** Recess the lower edge beneath the painted track skirt. Rolled
 * bronze and ceramic use different profiles, while the moving rollers
 * remain clear of the lip. The same four corners suffice in combat. */
function trackSkirt(f:Form,s:number,x:number,z:number,h:number,ink:number,old:boolean):void {
  const rows=f.close?3:2;
  const surface=old?Surface.Rib:Surface.Ceramic;
  for(let i=0;i<rows;i++) {
    const first=i===0,last=i===rows-1;
    const at=x+s*(first?.002:last?.006:.014);
    const y=h*(first?.397:last?.997:old?.535:.697);
    const v=first?.024:last?old?.647:.947:old?.173:.571;
    const a=last?-.71:first?-.653:old?-.718:-.807;
    const b=last?.682:first?.635:old?.705:.76;
    const light=first?.436:last?.964:.849;
    const j=f.vertex(at,y,z*a,ink,light,f.pose,.021,v,surface);
    f.vertex(at,y,z*b,ink,light*1.08,f.pose,.979,v,surface);
    if(!first) {
      if(s>0)f.patch([j-2,j,j-1,j-1,j,j+1]);
      else f.patch([j-2,j-1,j,j-1,j+1,j]);
    }
  }
}

function belt(f:Form,l:Look,s:number,w:number,z:number,h:number):void {
  const x=s*(w-.132), land=l.id==="landship_tank", industrial=l.period<13;
  if(f.close)trackLoop(f,s,x,0,0,.15,h,z,land?0x8b7861:industrial?0x756452:0x60617e,land);
  else insetBelt(f,s,x,h*.523,0,h*.519,z*1.064,industrial?0x564738:SLATE);
  const side=x+s*.157;
  const radius=Math.min(.173,h*.33);
  if(f.close)for(const end of SIDES)roseWheel(f,s,Math.abs(side)+.006,radius+.036,end*z*.494,radius,
    land?0xb28a58:tint(l.metal,industrial?.781:.742),0,UNDER);
  else wheelFace(f,side+s*.014,radius+.028,-.394*z,radius,land?BRASS:l.metal);
  if(land) {
    // Tall rhomboid sides with a bronze, cream and team-colour frieze.
    const edge=side+s*.019;
    sidePlate(f,s,edge,h,z);
    for(const i of f.close?SIDES:[1])
      sidePlate(f,s,edge+s*.007,h,z,z*(i*.356+.046));
    if(f.close) {
      f.block(x+s*.129,h*.446,0,.257,.351,.665,dye(0x655749,3),.742,TOP,Surface.Rivet);
      barrel(f,l,x+s*.185,h*.492,.229,.049,.492,.024);
      const prior=f.surface;
      f.surface=Surface.Alloy;
      // The rolled gold lip steps down at each end and overhangs the
      // weathered skirt. It leaves the animated centre run exposed.
      const seam:Strip=[];
      for(const [t,a] of [[-.883,.898],[-.696,1.046],[.675,1.046],[.87,.918]] as const) {
        seam.push([[side-s*.057,h*a,z*t],[side+s*.028,h*(a-.013),z*t],0x6d4c36,0xb59268]);
      }
      f.ribbon(s>0?seam.reverse():seam,false);
      f.surface=prior;
    }
  } else {
    const rail=l.id==="railgun_tank", red=l.id==="rocket_artillery";
    const heavy=l.id==="heavy_he_tank", early=l.id==="medium_ap_tank";
    const plasma=l.id==="plasma_artillery", stellar=l.id==="relativistic_cannon";
    const upper=rail?0x343a4b:red?0x3f4547:industrial?l.shell:SLATE;
    const edge=side+s*.022;
    trackSkirt(f,s,side,z,h,dye(upper,3),industrial);
    if(early && f.close) {
      roundel(f,"x",[edge,h*.692,0],.121,BONE,0xb86126,Surface.Wheel,8);
    } else if(f.close&&(plasma||stellar)) {
      const jewel=f.mark;
      enamel(f,"x",[[edge,h*.412,-z*.217],[edge,h*.412,z*.211],
        [edge,h*.973,z*.161],[edge,h*.973,-z*.164]],
        plasma?0xd369ee:0xf2bc73,plasma?Surface.Star:Surface.Orbit);
      f.ornament(jewel,"radiance");
    } else if(heavy) {
      for(let j=0;j<(f.close?3:1);j++) {
        const d=j*.19;
        enamel(f,"x",[[edge,h*.449,d-.036],[edge,h*.978,d-.428],
          [edge,h*.978,d-.274]],j===1?BONE:0xff7734);
      }
    } else if(rail || red || l.id==="main_battle_tank") {
      const inlayStart=f.mark;
      enamel(f,"x",[[edge,h*.435,-z*.591],[edge,h*.904,z*.637],
        [edge,h*.947,-z*.386]],rail?0x4cdfff:red?RUST:0x598ac7);
      if(rail)f.ornament(inlayStart,"radiance");
      if(red&&f.close)enamel(f,"x",[[edge+s*.004,h*.549,-z*.301],[edge+s*.004,h*.856,z*.209],
        [edge+s*.004,h*.884,-z*.313]],BONE);
    }
    if(f.close) {
      const plate=[0x39516c,0x555460,0x544e57][l.period-14]??upper;
      guard(f,s,x,z,h,plate,early||heavy,rail||stellar||plasma);
    }
  }
  if(f.close)links(f,x,land?h+.011:h*.979+.042,z*1.309,land?BRASS:tint(l.metal,.729));
}

function landship(f:Form,y:number):void {
  // A low riveted driver's hood leaves room for the pennant on the
  // broad glacis. Keep this paint on the hull as the hood shudders.
  f.pose=RECOIL;
  const hood:Section[]=[
    [0,y+.104,-.111,.338,.287,dye(0x453a31,3)],
    [0,y+.356,-.121,.267,.231,dye(0x665f54,4)],
  ];
  if(f.close)hood.splice(1,0,[0,y+.312,-.119,.288,.254,dye(0x554c42,4)]);
  f.loft("y",hood,4,TOP,Surface.Rivet);
  enamel(f,"z",[[-.243,y+.184,.174],[.243,y+.184,.174],
    [.228,y+.289,.152],[-.228,y+.289,.152]],BLACK);
  f.pose=REST;
  const h=y+.137;
  enamel(f,"y",[[-.386,h,.184],[.386,h,.184],[0,h,.682]],BONE);
  enamel(f,"y",[[-.314,h+.006,.204],[.314,h+.006,.204],[0,h+.006,.607]],dye(0x464d55,5));
  if(!f.close)return;
  // The chevron sits inside the broader team pennon. Make the two
  // shoulders reach the same seam, with a gap at the vertex.
  chevron(f,[0,h+.012,.477],.138,.152,.055,0xe9c890);
  const lip=y-.047;
  enamel(f,"z",[[-.335,lip,1.078],[.335,lip,1.078],[.326,h-.022,.756],[-.326,h-.022,.756]],
    0xac8c68,Surface.Rib);
  for(const s of SIDES) {
    const x=s*.363;
    enamel(f,"y",[[x-.027,h,-.704],[x+.023,h,-.704],[x+.023,h,.207],[x-.027,h,.207]],
      0xa88659,Surface.Alloy);
    enamel(f,"z",[[s*.342,lip,1.078],[s*.402,lip,1.078],
      [s*.385,h-.02,.758],[s*.324,h-.02,.758]],0x976c44,Surface.Alloy);
  }
}

function turretPaint(f:Form,l:Look,h:number,z:number):void {
  const early=l.id==="medium_ap_tank", heavy=l.id==="heavy_he_tank";
  if(l.period<13) {
    if(heavy) {
      // Burnished lozenge and the ember red transverse stripe.
      enamel(f,"y",[[-.305,h,z+.039],[0,h,z+.284],[.305,h,z+.039],[0,h,z-.229]],
        0xffa049,Surface.Sun);
      if(f.close) {
        enamel(f,"y",[[-.345,h,z-.271],[.345,h,z-.271],
          [.337,h,z-.398],[-.337,h,z-.398]],0xd85227,Surface.Rib);
        for(const s of SIDES) {
          enamel(f,"y",[[s*.228,h,z-.246],[s*.357,h,z-.246],
            [s*.417,h,z+.144],[s*.282,h,z-.042]],0xb79465,Surface.Alloy);
        }
      }
    }else{
      const px=early?-.067:-.032;
      if(f.close||early) {
        chevron(f,[px,h,z+.224],early?.18:.213,.202,.102,early?BONE:0x478eef);
      }else chevron(f,[0,h,z+.196],.241,.218,.113,0x6097f1);
      if(f.close) {
        chevron(f,[px,h,z+.097],early?.173:.213,.204,.07,early?0x5e5d37:0xf1d6a9);
        const cx=early?.116:.182;
        f.loft("y",[[cx,h-.023,z-.167,.128,.118,UNDER],
          [cx,h+.059,z-.167,.108,.107,early?0x8e8651:0x788787]],6,TOP,Surface.Alloy,Surface.Wheel);
        f.shaft([cx+.031,h+.051,z-.187],[cx+.048,h+.393,z-.245],.012,UNDER,0,l.trim,3,OPEN);
        if(!early) {
          for(const s of SIDES) {
            enamel(f,"y",[[s*.237,h,z-.321],[s*.317,h,z-.314],
              [s*.361,h,z-.144],[s*.292,h,z-.164]],0x669dcf);
          }
        }
      }
    }
  } else if(l.id==="railgun_tank") {
    const stripe=f.mark;
    chevron(f,[0,h,z+.246],.266,.469,.139,0x50c5f8);
    if(f.close)for(const side of SIDES){ // Opposed solid material reflection, not a reticle.
      const a=side*.09;
      enamel(f,"y",[[a-side*.035,h,z-.216],[a+side*.06,h,z-.215],[a+side*.06,h,z-.061],[a-side*.035,h,z-.061]],side>0?0xc1f3eb:0x6ab6cb);
    }
    f.ornament(stripe,"radiance");
  } else if(l.id==="plasma_artillery") {
    const web=f.mark;
    // Plum Glass Hourglass: two contrasting traces within the top casing.
    for(const side of SIDES)enamel(f,"y",[[side*.21,h,z-.19],[side*.12,h,z-.19],[side*.038,h,z+.02],[side*.18,h,z+.19]],side>0?0xe9b8ff:0x8e51be,Surface.Ceramic);
    f.ornament(web,"radiance");
  } else {
    if(f.close){
      const mosaic=f.mark;
      for(let i=0;i<5;i++){const x=(i-2)*.079,l=i===2?.18:.12;
        enamel(f,"y",[[x-.026,h,z-l],[x+.026,h,z-l],[x+.023,h,z+.06],[x-.023,h,z+.06]],i%2?0xa9d6d1:0xf7e4ba);
      }
      f.ornament(mosaic,"radiance");
    }
    const crystal=f.mark;
    f.loft("y",[[0,h+.025,z,0,0,0xad6e42],[0,h+.223,z,.159,.159,0x71d6c9],
      [0,h+.544,z,0,0,0xf5edc7]],4,OPEN,Surface.Grain);
    f.ornament(crystal,"orbit",0,z);
  }
}

/** Curled violet leaves surround a suspended seed. The last-age
 * silhouette replaces these curves with a long, gold-edged split spire.
 * Both remain bound to the same short presentation recoil. */
function reliquary(f:Form,y:number,plasma:boolean):void {
  const edge=plasma?0xd369ff:0xe9ab48;
  const shell=plasma?0x453259:0x242d43;
  for(const s of SIDES) {
    const fin:Section[]=[
      [plasma?.758:.387,plasma?1.264:1.619,-.962,0,0,edge],
      [.493,.986,-.524,.177,.279,dye(shell,4)],
      [.347,.741,.359,0,0,edge],
    ];
    if(f.close){
      fin.splice(2,0,[plasma?.632:.531,.827,-.078,.089,.155,plasma?0x663366:0x27394f]);
      quill(f,s,fin,plasma?0xe672d9:0xe6a356);
    }else{
      for(const r of fin)r[0]*=s;
      f.loft("z",fin,3,OPEN,Surface.Alloy);
    }
    if(f.close&&plasma) {
      const web=f.mark, prior=f.surface;
      f.surface=Surface.Grain;
      f.bend([
        [[s*.454,1.064,-.639],.097,0x392a63],
        [[s*.639,1.297,-.482],.089,0xa462d3],
        [[s*.681,1.344,-.202],.069,0xf4a8ff],
        [[s*.584,1.176,.068],.046,0xb179ea],
        [[s*.319,.796,.288],.038,0x784ca2],
      ],3,OPEN);
      f.surface=prior;
      f.ornament(web,"radiance");
    }else if(f.close){
      const gleam=f.mark;
      enamel(f,"x",[[s*.716,.983,-.534],[s*.571,1.272,-.731],
        [s*.388,1.632,-.973],[s*.57,1.074,-.669]],0xffde8d);
      f.ornament(gleam,"radiance");
    }
  }
  f.pose=[0,0,-.139];
  if(plasma) {
    f.loft("z",[
      [0,y,.048,.215,.197,0x473349],[0,y+.397,.747,.124,.153,0x795599],
      [0,y+.597,1.016,0,0,0xfed4ff],
    ],4,OPEN,Surface.Alloy);
    for(const s of SIDES) {
      const rows:Section[]=[
        [.082,y+.227,.44,0,0,0x713991],
        [.294,y+.676,1.11,.114,.184,shell],
        [.094,y+1.04,1.651,0,0,0xfbc7fd],
      ];
      if(f.close){
        rows.splice(2,0,[.327,y+.913,1.408,.082,.124,0x66366d]);
        quill(f,s,rows,0xd0894c);
      }else{
        for(const r of rows)r[0]*=s;
        f.loft("z",rows,4,OPEN,Surface.Alloy);
      }
    }
    f.loft("y",[[0,y+.649,1.337,0,0,0x812c9f],[0,y+.841,1.343,.206,.191,0xda67fb],
      [0,y+1.096,1.342,0,0,0xfff3e8]],f.close?6:4,OPEN,Surface.Grain);
  }else{
    for(const s of SIDES) {
      const rows:Section[]=[
        [.159,y,.142,.129,.185,shell],
        [.183,y+.298,.983,.097,.176,0x283853],
        [.074,y+.606,1.986,0,0,0xffdfa6],
      ];
      if(f.close) {
        quill(f,s,rows,0xe8ac4d);
        enamel(f,"x",[[s*.305,y+.031,.156],[s*.286,y+.392,.974],
          [s*.079,y+.606,1.981],[s*.286,y+.291,.971]],edge);
      }else{
        for(const r of rows)r[0]*=s;
        f.loft("z",rows,4,OPEN,Surface.Alloy);
      }
    }
    f.loft("z",[[0,y+.172,.444,.066,.096,0x4f9c9c],[0,y+.557,1.711,0,0,0xb0f2d9]],
      5,OPEN,Surface.Grain);
  }
  f.pose=REST;
}

/** Broad notched shoulders and a pair of sloping chequered casings.
 * Follow the original short engraved-panel stroke as a single piece. */
function amberCase(f:Form,l:Look,y:number):void {
  f.loft("y",[
    [0,y+.092,-.21,.312,.304,dye(0x605146,2)],
    [0,y+.353,-.184,.214,.262,UNDER],
  ],4,TOP,Surface.Rivet);
  f.loft("y",[
    [0,y-.045,.558,.324,.263,0x654225],
    [0,y+.218,.537,.296,.171,0x223442],
    [0,y+.279,.478,.307,.232,0xc68a42],
  ],4,TOP,Surface.Alloy,Surface.Rib);
  if(f.close) {
    enamel(f,"z",[[-.256,y+.11,.792],[.256,y+.11,.792],
      [.239,y+.204,.726],[-.239,y+.204,.726]],0x182630);
    enamel(f,"z",[[-.268,y+.064,.81],[.268,y+.064,.81],
      [.247,y+.103,.792],[-.247,y+.103,.792]],0xe7a548,Surface.Rib);
  }
  const podLook={...l,shell:0xbd8439,metal:0x353330};
  for(const s of SIDES) {
    const xp=s*.283;
    if(!f.close)pod(f,podLook,xp,y+.579,-.254,.494,.421,1.056);
    f.pose=RECOIL;
    if(f.close) {
      f.loft("z",[
        [xp,y+.455,-.801,.236,.228,0x433531],
        [xp,y+.709,.273,.285,.241,0xd79542],
        [xp,y+.712,.304,.235,.194,0x2f2823],
      ],6,BOTH,Surface.Alloy,Surface.Rivet);
      const prev=f.surface;
      f.surface=Surface.Check;
      f.ribbon([
        [[xp-.173,y+.693,-.491],[xp-.173,y+.847,.123],0x6d411d,0x89512c],
        [[xp,y+.777,-.491],[xp,y+.929,.123],0xa56129,0xc28438],
        [[xp+.173,y+.693,-.491],[xp+.173,y+.847,.123],0x6d411d,0x89512c],
      ],false);
      f.surface=prev;
    }else enamel(f,"y",[[xp-.179,y+.748,-.46],[xp-.179,y+.895,.121],
      [xp+.179,y+.895,.121],[xp+.179,y+.748,-.46]],0xffce65,Surface.Check);
    f.pose=REST;
  }
}

export function tracked(f:Form,l:Look):void {
  const {id}=l;
  const land=id==="landship_tank", early=id==="medium_ap_tank", heavy=id==="heavy_he_tank";
  const plasma=id==="plasma_artillery", siege=id==="relativistic_cannon" || plasma, rail=id==="railgun_tank";
  const modern=id==="main_battle_tank";
  const x=land?.662:siege?.694:early?.552:heavy?.709:.605;
  const z=land?1.114:siege?1.026:early?.856:modern?1.014:heavy?.951:.917;
  const y=land?.777:early?.421:modern?.394:heavy?.566:.488;
  for(const s of SIDES) belt(f,l,s,x,z,y);
  const upper=land?0x856b4d:early?0x827447:heavy?0x795944:modern?0x59756c:
    rail?0x44495c:siege?SLATE:l.shell;
  const frame:Section[]=[
    [0,y*.354,.018,x*.915,z*.928,dye(tint(upper,.564),2)],
    [0,y+.122,land?-.047:-.098,x*(f.close?.645:.741),z*(f.close?.693:.798),dye(upper,1)],
  ];
  if(f.close) {
    frame[0]=[0,y*(land?.497:.344),-.019,x*.797,z*.837,tint(upper,land?.638:.486)];
    frame.splice(1,0,[0,y*.935,.014,x*(land?.74:.86),z*.941,dye(tint(upper,.779),2)]);
  }
  f.loft("y",frame,4,TOP,land?Surface.Rib:Surface.Alloy,land?Surface.Rib:Surface.Alloy);
  if(f.close && !siege)enamel(f,"y",[[-.293,y+.128,-z*.683],[-.293,y+.128,-z*.472],
    [.293,y+.128,-z*.472],[.293,y+.128,-z*.683]],tint(l.metal,.785),Surface.Rivet);
  if(f.close&&!land&&id!=="rocket_artillery") {
    const broad=modern||heavy;
    const width=x*(broad?.697:.568);
    const bottom=y*.948, top=y+.118;
    const front=z*.937+.022, back=z*.693-.068;
    enamel(f,"z",[[-width,bottom,front],[width,bottom,front],
      [width*.706,top,back],[-width*.706,top,back]],
      early?0x968564:modern?0x516d69:heavy?0x664b3a:0x49455a,
      early||heavy?Surface.Rivet:Surface.Rib);
    if(modern||heavy||rail)for(const s of SIDES) {
      enamel(f,"z",[[s*width,bottom+.009,front],[s*width*.711,bottom+.009,front],
        [s*width*.667,top+.009,back]],heavy?0xd77f43:modern?0x7992a1:0x76ccdc);
    }
  }
  if(id==="rocket_artillery")amberCase(f,l,y);
  else if(land)landship(f,y);
  else {
    const turret=y+.164;
    const height=turret+(siege?.388:early?.309:heavy?.333:modern?.232:.291);
    const diameter=(early?.731:siege?.818:heavy?.831:modern?1.023:.973)*x;
    const inset=siege?-.286:heavy?-.062:modern?-.151:-.087;
    const top=early?.799:heavy?.773:modern?.651:.718, depth=early?.346:modern?.401:heavy?.431:.344;
    const crown:Section[]=[
      [0,turret-.077,inset,diameter*(f.close?.818:1),.481,dye(tint(upper,.591),2)],
      [0,height,inset-.084,diameter*top,depth,tint(upper,early?1.268:heavy?1.246:1.133)],
    ];
    if(f.close) {
      const ridge=early?0x716642:heavy?0x524239:modern?0x526267:rail?0x303c5a:0x493e54;
      crown.splice(1,0,[0,turret+(modern?.093:.137),inset+.041,diameter,modern?.611:.531,dye(ridge,2)]);
      platedShell(f,modern?"wedge":early?"cast":heavy?"casemate":"prism",crown,
        siege||rail?Surface.Ceramic:Surface.Alloy,heavy?Surface.Rib:Surface.Alloy);
    }else f.loft("y",crown,4,TOP,siege||rail?Surface.Ceramic:Surface.Alloy,Surface.Alloy);
    const gunY=turret+(siege?.334:.125);
    if(rail) {
      for(const s of SIDES) {
        barrel(f,l,s*.085,gunY,.219,.061,1.516,.077);
        if(f.close)quill(f,s,[
          [.574,y+.512,-.804,0,0,l.glass],
          [.484,y+.323,-.283,.146,.177,dye(0x304065,3)],
          [.422,y+.208,.338,.115,.144,0x232d43],
          [.208,y+.169,.828,0,0,0xa4f2fd],
        ],0x4ddbf6);
        else f.loft("z",[[s*.466,y+.484,-.689,0,0,l.glass],
          [s*.421,y+.28,-.262,.113,.141,dye(0x2d4064,3)],
          [s*.211,y+.188,.708,0,0,0x72d2f9]],4,OPEN,Surface.Ceramic);
      }
    }else if(siege)reliquary(f,gunY,plasma);
    else barrel(f,l,0,gunY,.106,heavy?.146:.082,early?1.012:heavy?.953:1.516,.072);
    turretPaint(f,l,height+.012,inset-.084);
  }
  f.pose=REST;
}

/** Shared rolling gear under a high armoured cab, open reconnaissance
 * cockpit, two halftracks and the weather and communications trucks. */
export function truck(f:Form,l:Look):void {
  const c=coachStyle(l.id);
  const {jeep,car,flak,half,sam,radar,x,y,z,body,flash,cab,sill,roof}=c;
  const hub=car?0xb89667:radar?0x83b6be:jeep?0xb08746:tint(body,1.286);
  for(const s of SIDES) {
    wheel(f,s,x,y,.61*z,y,.171,half&&s===1?l.trim:hub,RUBBER,jeep?Surface.Sun:Surface.Wheel);
    if(half) {
      if(f.close) {
        trackLoop(f,s,x*s,.012,-.461,.119,.456,.439,flak?0x50555c:0x524338);
        for(const d of SIDES)roseWheel(f,s,x+.126,.188,-.452+d*.206,.137,
          flak?0x929b9f:d>0?0xc1945b:0x927963,0,UNDER);
      }else insetBelt(f,s,x*s,y,-.461,.231,.46,0x443e37);
    }else wheel(f,s,x,y,-.61*z,y,.171,hub);
  }
  coachwork(f,c);
  if(radar)weatherGlass(f,l.metal);
  else if(sam) {
    f.loft("y",[[0,.484,-.494,.338,.299,UNDER],[0,.993,-.443,.231,.248,dye(0x657069,2)]],
      4,OPEN,Surface.Alloy);
    if(f.close)roofCase(f,c);
    else {
      pod(f,l,0,1.146,-.441,.849,.398,1.015);
      f.pose=RECOIL;
      enamel(f,"y",[[-.213,1.272,-.691],[-.213,1.405,-.206],[.213,1.405,-.206],[.213,1.272,-.691]],
        BONE,Surface.Wings);
      f.pose=REST;
    }
  }else if(!jeep) {
    const base=car?roof:flak?.857:.848;
    const turret=car?-.057:flak?-.459:-.436;
    f.loft("y",[[0,car?base-.096:sill-.019,turret,car?.293:.344,car?.302:.338,dye(body,4)],
      [0,base+.156,turret-.029,car?.218:flak?.291:.238,car?.246:.261,tint(body,1.123)]],
      car&&f.close?6:4,TOP,Surface.Alloy,car?Surface.Alloy:Surface.Rivet);
    if(flak) {
      for(const s of SIDES)barrel(f,l,s*.14,base+.134,turret,.049,.735,.674);
      f.pose=sprungPanel(cab[0],cab[1],true);
      chevron(f,[0,roof+.011,.468],.284,.245,.144,flash);
      f.pose=REST;
    }else{
      barrel(f,l,0,base+.053,turret,.051,.837,car?.048:.314);
      const h=car?base+.166:roof+.011, zc=car?-.086:.207;
      const dx=car?.11:.189, dz=car?.102:.157;
      if(car&&f.close)fox(f,h,zc);
      else enamel(f,"y",[[-dx,h,zc-dz],[-dx,h,zc+dz],[dx,h,zc+dz],[dx,h,zc-dz]],
        car?flash:0xa35c19,car?Surface.Laurel:Surface.Wings);
    }
  }else{
    barrel(f,l,0,roof+.054,.121,.068,.771,.094);
    f.shaft([-.281,.428,-.342],[-.281,1.245,-.342],.023,UNDER,.014,BONE,3,OPEN);
    const flag=f.mark;
    f.fabric([[-.281,1.23,-.342],[-.281,1.024,-.342],[-.181,1.146,-.817]],dye(flash,5));
    f.drape(flag,-.342,.475,"flag");
    enamel(f,"y",[[0,sill+.013,z*.967],[-.159,sill+.013,.517],[.159,sill+.013,.517]],flash);
    if(f.close)enamel(f,"y",[[0,sill+.021,.688],[-.077,sill+.021,.55],
      [0,sill+.021,.596],[.077,sill+.021,.55]],0x50422a);
  }
}

/** Amphibious and stellar hulls use the same hover clock. Their main
 * mass stays inside the formation spacing; the fins and optical crowns
 * can overhang the hull without changing its ground footprint. */
export function skimmer(f:Form,l:Look):void {
  const {id}=l;
  const manta=id==="hover_dreadnought", carrier=id==="hover_carrier";
  const pd=id==="orbital_pd_skimmer", grav=id==="grav_skimmer";
  const x=manta?.692:carrier?.631:.442,z=manta?1.269:carrier?1.123:.891;
  const shell=carrier?0xc8aa75:manta?0x443a58:pd?0x816b76:grav?0xe2d6b8:0x346d70;
  const light=carrier?0x72e7fb:manta?0xffbd63:pd?0x77efe7:grav?0xbc84ef:0x66e8ce;
  const start=f.mark;
  f.pose=carrier?[0,-.042,0]:[0,-.042,-.05];
  const hull:Section[]=[
    [0,.468,-z,x*(manta?.546:.669),.138,SLATE],
    [0,.519,-z*.416,x,.22,dye(shell,2)],
    [0,.461,z*.516,x*(carrier?.839:.747),.164,shell],
    [0,.419,z,x*(carrier?.514:.187),.066,grav?BRASS:l.metal],
  ];
  if(!f.close&&!carrier) {
    // At field distance the narrow bow closes at a shared waterline tip.
    hull[2]=[0,.465,z*.498,x*.878,.163,shell];
    hull[3]=[0,.421,z*1.054,0,0,l.metal];
  }
  f.loft("z",hull,f.close?6:4,BOTH,Surface.Skin,Surface.Rib);

  if(carrier) {
    // Taper the boarding deck into the well between the curved sponsons.
    if(f.close) {
      f.loft("z",[
        [0,.713,-.918,.262,.078,0x16384c],
        [0,.71,-.291,.351,.087,dye(0x293449,4)],
        [0,.649,.679,.286,.093,dye(0x32536a,4)],
      ],4,BOTH,Surface.Rib);
    }else f.block(0,.728,-.094,.674,.147,1.493,dye(SLATE,4),.894,TOP,Surface.Rib);
    for(const s of SIDES) {
      if(f.close){
        quill(f,s,[
          [.631,.426,-1.082,.176,.164,0x31414a],
          [.602,.587,-.461,.261,.294,dye(shell,3)],
          [.569,.528,.368,.219,.229,shell],
          [.317,.376,1.044,0,0,0xcb9b55],
        ],0x7fa7ae,Surface.Casing,2);
        const seam=f.mark;
        const line:Strip=[
          [[s*.672,.584,-1.058],[s*.578,.555,-1.044],0x146b86,0x63c8d5],
          [[s*.621,.893,-.461],[s*.531,.86,-.434],0x8ad9ee,0x328995],
          [[s*.61,.758,.37],[s*.534,.761,.364],0x55ddec,0x92ffff],
          [[s*.406,.521,.873],[s*.392,.51,.879],0x397780,0xcafff7],
        ];
        f.ribbon(s>0?line:line.reverse(),false);
        f.ornament(seam,"radiance");
      }else f.loft("z",[
        [s*.627,.463,-1.033,.191,.164,l.metal],
        [s*.591,.56,-.272,.268,.363,dye(shell,3)],
        [s*.451,.426,.819,.151,.208,light],
      ],3,BOTH,Surface.Alloy);
    }
    const ramp=f.mark;
    if(f.close) {
      // Harbor Latch Lace: three asymmetric bronze bands on the real ramp.
      for(let i=0;i<3;i++){const x=(i-1)*.142;
        enamel(f,"y",[[x-.054,.809,-.30],[x+.054,.809,-.30],[x+.048,.786,.12],[x-.048,.786,.12]],i===1?0xf9dfaa:0xc79552);
      }
      for(const s of SIDES)enamel(f,"y",[[s*.271,.811,-.766],[s*.303,.811,-.766],
        [s*.286,.754,.572],[s*.251,.754,.572]],0xedd5a9);
    }else for(const s of SIDES)chevron(f,[0,.813,.317*s+.141],.288,.237,.137,BONE);
    f.ornament(ramp,"radiance");
    const lip=f.mark;
    inlay(f,"y",[0,.587,.583],.607,.585,.229,light,0xd2fffd,f.close?9:4,.531,.969);
    f.ornament(lip,"flex");
  } else if(manta || pd) {
    const crown:Section[]=[
      [0,.569,-.21,x*(f.close?.807:.977),.614,dye(SLATE,1)],
      [0,manta?1.026:.986,-.342,x*.561,manta?.309:.331,dye(manta?0x45415a:0x616473,2)],
    ];
    if(f.close) {
      crown.splice(1,0,[0,.826,-.185,x*.916,.534,dye(shell,3)]);
      platedShell(f,manta?"wedge":"prism",crown,Surface.Skin,manta?Surface.Wings:Surface.Orbit);
    }else f.loft("y",crown,4,TOP,Surface.Alloy,pd?Surface.Orbit:Surface.Wings);
    for(const s of SIDES) {
      barrel(f,l,s*.159,.802,.128,.071,manta?1.571:.823,.041);
      if(manta) {
        const fin=f.mark;
        if(f.close) {
          // The high trailing tip turns down into two interlocking
          // plates. Both share the same flexible bank and wake.
          quill(f,s,[
            [1.329,1.173,-1.238,0,0,BONE],
            [1.051,.713,-.734,.238,.226,0x483954],
            [.749,.551,-.291,.439,.291,dye(0x23253d,4)],
            [.478,.512,.627,.314,.216,dye(0x484262,2)],
            [.24,.435,1.389,0,0,0xffd086],
          ],0xd39c48,Surface.Casing);
          quill(f,s,[
            [.814,.947,-.93,0,0,0x5fc6de],
            [.601,.738,-.419,.261,.189,0x424062],
            [.259,.556,1.062,0,0,0xe6c17e],
          ],0xb27938);
        }else f.loft("z",[
          [s*1.329,1.173,-1.238,0,0,BRASS],
          [s*.746,.557,-.32,.499,.251,dye(SLATE,4)],
          [s*.244,.435,1.389,0,0,BONE],
        ],3,OPEN,Surface.Alloy);
        f.ornament(fin,"flex");
        const streak=f.mark;
        const band:Strip=[
          [[s*1.316,1.164,-1.19],[s*1.263,1.119,-1.122],BONE,0xd78d2d],
          [[s*1.116,.94,-.731],[s*1.022,.938,-.709],BRASS,BONE],
          [[s*.802,.85,-.292],[s*.649,.936,-.371],0xa26629,0xffdb90],
          [[s*.518,.74,.601],[s*.435,.75,.608],0xe09949,BONE],
          [[s*.277,.485,1.287],[s*.264,.481,1.269],BONE,BRASS],
        ];
        if(!f.close) {
          band.splice(1,1);
          band.splice(2,1);
        }
        f.ribbon(s>0?band:band.reverse(),false);
        f.ornament(streak,"radiance");
      } else {
        if(f.close)quill(f,s,[
          [.506,.749,-.671,0,0,0x82ebdb],
          [.421,.517,-.257,.154,.161,0x343146],
          [.244,.411,.849,0,0,0xf1d186],
        ],0xe0bf74,Surface.Casing);
        const lamp=f.mark;
        const xx=s*.681;
        f.loft("y",[[xx,.373,-.201,0,0,0x42767b],[xx,.714,-.213,.126,.149,0x3bcebf],
          [xx,1.124,-.239,0,0,0xe6fffc]],4,OPEN,Surface.Grain);
        f.drape(lamp,.72,.377,"ornament");
        if(f.close) {
          const orbit=f.mark;
          inlay(f,"y",[xx,.736,-.211],.218,.208,.177,0xb1762e,0xffdd9f,6);
          f.ornament(orbit,"flex",xx,-.211);
        }
      }
    }
    const arc=f.mark;
    if(manta)inlay(f,"z",[0,.573,-1.098],1.042,.838,.161,0xaf6325,0xffdda2,f.close?9:4,.046,.454,true);
    else for(const side of SIDES)enamel(f,"y",[[side*.19,1.003,-.42],[side*.04,1.007,-.48],[side*.045,1.006,-.29],[side*.16,1.003,-.24]],side>0?0xe3fbff:0x74c9e6);
    f.ornament(arc,manta?"wave":"radiance");
    if(f.close&&manta) {
      // Dreadnought Oriel: seated rose-gold four-sided architectural window.
      const jewel=f.mark;
      f.loft("y",[[0,1.051,-1.072,.098,.064,0x452a43],[0,1.291,-1.076,.137,.103,0xd18c66],
        [0,1.43,-1.09,0,0,BONE]],4,OPEN,Surface.Grain);
      f.ornament(jewel,"radiance");
    }
  } else {
    // The interceptor has a low swept canopy, the later cut a smaller
    // pointed crystal surround between pearl and gold crescent vanes.
    f.loft("z",[
      [0,.634,-.686,.171,.108,0x242330],
      [0,grav?.814:.766,-.226,.249,.16,dye(grav?0x493b69:0x164153,3)],
      [0,.547,.602,0,0,0x7998a6],
    ],f.close?6:3,BOTH,Surface.Skin);
    for(const s of SIDES) {
      const fin=f.mark;
      if(f.close)quill(f,s,[
        [grav?.514:.702,.581,-z*1.061,0,0,light],
        [grav?.47:.527,.513,-z*.58,.176,.209,grav?0xd3c09d:0x276463],
        [.389,.416,z*.257,.147,.204,dye(grav?0x716078:0x203c41,4)],
        [grav?.217:.303,.346,z*1.108,0,0,shell],
      ],grav?0xc29851:0x6ad0b1,Surface.Casing);
      else f.loft("z",[
        [s*(grav?.465:.527),.44,-z*.95,.147,.164,light],
        [s*.398,.459,z*.194,.11,.167,dye(SLATE,4)],
        [s*.268,.315,z*1.113,0,0,shell],
      ],4,2,Surface.Alloy);
      f.ornament(fin,"flex");
      if(grav) {
        const horn=f.mark;
        const edge:Strip=[
          [[s*.363,.558,-.197],[s*.455,.497,-.176],0x9f6339,0xd8994f],
          [[s*.546,.81,-.466],[s*.769,.806,-.499],0xd19748,0xffdfa3],
          [[s*.258,1.261,-.964],[s*.312,1.298,-1.02],BRASS,BONE],
        ];
        if(f.close)edge.splice(2,0,
          [[s*.567,1.012,-.637],[s*.786,1.049,-.709],0xab6937,0xffdb91],
          [[s*.44,1.172,-.819],[s*.569,1.239,-.895],0xe5b364,BONE]);
        f.ribbon(edge);
        f.ornament(horn,"flex");
      }else if(f.close) {
        const line=f.mark;
        const stripe:Strip=[
          [[s*.694,.6,-.917],[s*.651,.619,-.871],0x3ecc91,0x86f8ca],
          [[s*.579,.697,-.516],[s*.523,.729,-.512],0x49aa9f,0x93f6da],
          [[s*.439,.632,.212],[s*.391,.635,.212],0x1f988a,0x8bd8c7],
        ];
        f.ribbon(s>0?stripe:stripe.reverse(),false);
        f.ornament(line,"radiance");
      }
    }
    const badge=f.mark;
    if(grav) {
      enamel(f,"y",[[0,.788,.187],[-.176,.968,-.238],[0,.898,-.513],[.176,.968,-.238]],
        0xb359e2,Surface.Orbit);
      if(f.close){ // Antigravity Ribbon Fold: a flat, folded silver silk inlay.
        enamel(f,"y",[[-.14,.953,-.28],[-.035,.989,-.30],[.13,.888,.034],[.035,.884,.033]],0xe6e1ef);
        enamel(f,"y",[[-.031,.991,-.29],[.066,.963,-.253],[.13,.888,.034],[.018,.896,.019]],0xac8bd1);
      }
    }else if(f.close) {
      // Skipstone Flicker: one narrow transverse silver fold against the
      // genuine shell edge, contrasting the smooth teal body.
      enamel(f,"y",[[-.32,.527,.125],[-.28,.548,.21],[.28,.548,.21],[.32,.527,.125]],0xd5e5e3);
      f.ribbon([
        [[-.497,.713,-.343],[-.513,.734,-.194],0x23828a,light],
        [[-.249,.71,.184],[-.264,.692,.354],0x56c9b9,0xa9ffdb],
        [[0,.639,.521],[0,.611,.73],light,0xe0f8cf],
        [[.249,.71,.184],[.264,.692,.354],0x56c9b9,0xa9ffdb],
        [[.497,.713,-.343],[.513,.734,-.194],0x23828a,light],
      ],false);
    }else chevron(f,[0,.691,.596],.403,.627,.178,light,.105);
    f.ornament(badge,"radiance");
  }
  f.floatFrom(start,[0,-.042,0]);
  f.pose=REST;
}
