import { arch, chevron, enamel, inlay, type Strip } from "./filigree";
import { Surface } from "./surfaces";
import { LINK, sprungPanel } from "./ornamentMotion";
import { BOTH, Form, OPEN, REST, RECOIL, SIDES, TOP, dye, tint, type Point, type Section } from "./form";
import type { Look } from "./wardrobe";

const RUBBER=0x312d29, UNDER=0x292629, BLACK=0x1a1816, DUST=0x675e4f;

/** Inset hub, bevel and tyre all follow the same rolling contact. */
export function wheel(f:Form,s:number,x:number,y:number,z:number,r:number,w:number,hub:number,
    tire=RUBBER,motif=Surface.Wheel,rim?:number):void {
  const start=f.mark,face=s*(x+w*.5);
  const rows:Section[]=[[s*(x-w*.5),y,z,r,r,tire],[face,y,z,r,r,tire]];
  rows[1]![5]=f.close?dye(tint(hub,1.105),1):tint(hub,.72);
  if(f.close&&rim!==undefined) {
    // The rolling rim and hub meet on the same seven corners. Their
    // radial seam is the bevel itself, avoiding an extra overlaid hoop.
    rows.splice(1,0,[face-s*.009,y,z,r,r,rim]);
    rows[2]![3]=rows[2]![4]=r*.763;
  }
  // Carriage wheels stand clear of the body. Roll the inboard edge
  // into a dark, recessed hub so it closes when seen across the axle.
  // At distance only the widest carriage wheels expose their backs.
  if(rim!==undefined&&(f.close||r>=.35)) rows.unshift(
    [s*(x-w*.425),y,z,0,0,tint(hub,.62)]);
  // The inner wall of a small wheel is hidden by the body. At distance
  // the same outside rim can join the axle with a single inboard vertex.
  if(!f.close&&r<.3)rows[0]=[s*(x-w*.5),y,z,0,0,tire];
  if(s<0) rows.reverse();
  // Four-sided lofts are boxes measured across their flats. The fifth
  // side keeps the rotating tyre inside its hub radius at combat zoom.
  f.loft("x",rows,f.close?7:5,s>0?TOP:2,Surface.Tread,motif);
  f.wheel(start,y,z);
}

export function barrel(f:Form,l:Look,x:number,y:number,z:number,r:number,length:number,lift:number):void {
  const prior=f.pose;
  f.pose=[prior[0],prior[1],length<0?.126:-.139];
  const rail=l.period>=13, cast=l.model==="cart" || l.model==="carriage";
  const bronze=cast && l.id!=="heavy_howitzer";
  const iron=bronze?0x6a4830:tint(l.metal,.53), band=bronze?0xc68a48:rail?l.glass:l.metal;
  const wide=r>.078, rounded=wide&&(cast||l.model==="armor")&&!rail;
  // Concentric silhouettes are painted into the same sweep. Keep a
  // dark recess, a patinated rim and a bronze collar on old castings.
  const row=(t:number,s:number,ink:number):Section=>[x,y+lift*t,z+length*t,r*s,r*s,ink];
  const rows=[row(0,1.243,iron)];
  if(f.close) {
    if(cast&&wide)rows.push(row(.269,1.135,band));
    rows.push(row(cast?.764:.611,cast?.911:.746,rail?l.shell:iron));
  }
  rows.push(row(1,cast?1.09:.84,band));
  if(f.close&&wide)rows.push(row(1.004,cast?.762:.596,BLACK));
  if(length<0)rows.reverse();
  const sides=rounded?(f.close?6:5):f.close&&wide?4:3;
  f.loft("z",rows,sides,length<0?2:TOP,cast?Surface.Alloy:Surface.Rib,Surface.Grain);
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

function belt(f:Form,l:Look,s:number,w:number,z:number,h:number):void {
  const x=s*(w-.132), land=l.id==="landship_tank", industrial=l.period<13;
  const rows:Section[]=[
    [x,h*.661,-z,.139,h*.194,DUST],
    [x,h*.519,-z*.731,.15,h*.481,UNDER],
    [x,h*.519,z*.709,.15,h*.481,industrial?0x4a3e32:SLATE],
    [x,h*.718,z,.13,h*.212,industrial?DUST:0x5d5a74],
  ];
  if(f.close)f.loft("z",rows,4,BOTH,Surface.Tread);
  else insetBelt(f,s,x,h*.523,0,h*.519,z*1.064,industrial?0x564738:SLATE);
  const side=x+s*.157;
  const radius=Math.min(.181,h*.31);
  if(f.close)for(const end of SIDES)wheelFace(f,side+s*.018,radius+.029,end*z*.489,radius,land?BRASS:tint(l.metal,.79));
  else wheelFace(f,side+s*.014,radius+.028,-.394*z,radius,land?BRASS:l.metal);
  if(land) {
    // Tall rhomboid sides with a bronze, cream and team-colour frieze.
    const edge=side+s*.019;
    enamel(f,"x",[[edge,h*.638,-z*.659],[edge,h*.637,z*.817],
      [edge,h*1.03,z*.696],[edge,h*1.03,-z*.74]],dye(0x70695e,5));
    for(const i of f.close?SIDES:[1]) {
      const t=z*(i*.356+.046);
      enamel(f,"x",[[edge+s*.006,h*.643,t+.078],[edge+s*.006,h*.643,t+.293],
        [edge+s*.006,h*1.024,t-.089],[edge+s*.006,h*1.024,t-.309]],BONE);
    }
    if(f.close) {
      f.block(x+s*.129,h*.446,0,.257,.368,.641,dye(l.shell,4),.724,TOP,Surface.Rivet);
      barrel(f,l,x+s*.158,h*.458,.235,.056,.521,.024);
      f.shaft([side,h*1.043,-z*.749],[side,h*1.043,z*.701],.023,BRASS,.021,BONE,3,OPEN);
    }
  } else {
    const rail=l.id==="railgun_tank", red=l.id==="rocket_artillery";
    const heavy=l.id==="heavy_he_tank", early=l.id==="medium_ap_tank";
    const plasma=l.id==="plasma_artillery", stellar=l.id==="relativistic_cannon";
    const upper=rail?0x343a4b:red?0x3f4547:industrial?l.shell:SLATE;
    const edge=side+s*.022;
    enamel(f,"x",[[side,h*.397,-z*.653],[side,h*.397,z*.635],[side,h*.997,z*.682],
      [side,h*.997,-z*.71]],dye(upper,3),industrial?Surface.Alloy:Surface.Ceramic);
    if(early && f.close) {
      inlay(f,"x",[edge,h*.694,0],.112,.117,.354,0x563525,BONE,7);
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
      f.block(x,h*.979,-z*.025,.333,.077,z*1.49,dye(tint(plate,.843),1),.956,TOP,Surface.Rivet);
    }
  }
  if(f.close)links(f,x,land?h+.011:h*.979+.042,z*1.309,land?BRASS:tint(l.metal,.729));
}

function landship(f:Form,y:number):void {
  // A low riveted driver's hood leaves room for the pennant on the
  // broad glacis. Keep this paint on the hull as the hood shudders.
  f.pose=RECOIL;
  f.block(0,y+.238,-.095,.648,.253,.581,dye(0x776b51,4),.794,TOP,Surface.Rivet);
  enamel(f,"z",[[-.248,y+.207,.178],[.248,y+.207,.178],
    [.226,y+.284,.159],[-.226,y+.284,.159]],BLACK);
  f.pose=REST;
  const h=y+.137;
  enamel(f,"y",[[-.386,h,.184],[.386,h,.184],[0,h,.682]],BONE);
  enamel(f,"y",[[-.314,h+.006,.204],[.314,h+.006,.204],[0,h+.006,.607]],dye(0x464d55,5));
  if(!f.close)return;
  inlay(f,"y",[0,h+.012,.357],.147,.151,.349,BRASS,BONE,4);
  for(const s of SIDES) {
    const x=s*.511;
    f.loft("y",[[x,y+.027,.744,.076,.079,BRASS],[x,y+.157,.744,0,0,BONE]],4);
    for(let i=0;i<4;i++) {
      const z=-.601+i*.37;
      enamel(f,"y",[[s*.334,h,z-.031],[s*.412,h,z],[s*.334,h,z+.037]],i%2?BRASS:BONE);
    }
  }
}

function turretPaint(f:Form,l:Look,h:number,z:number):void {
  const early=l.id==="medium_ap_tank", heavy=l.id==="heavy_he_tank";
  if(l.period<13) {
    if(heavy) {
      // Burnished lozenge on a short, broad casemate.
      enamel(f,"y",[[-.326,h,z],[0,h,z+.284],[.326,h,z],[0,h,z-.271]],
        0xd96525,Surface.Sun);
      if(f.close)enamel(f,"y",[[-.404,h,z-.311],[.382,h,z-.311],
        [.346,h,z-.392],[-.354,h,z-.392]],0xff8342);
    }else{
      const px=early?-.074:.048;
      chevron(f,[px,h,z+.196],early?.186:.257,.226,.112,early?BONE:0x6097f1);
      if(f.close) {
        chevron(f,[px,h,z+.046],early?.174:.243,.215,.088,early?0x545735:BONE);
        f.loft("y",[[.152,h-.034,z-.118,.096,.107,UNDER],[.152,h+.061,z-.118,.085,.091,l.metal]],
          5,TOP,Surface.Rivet,Surface.Tread);
        f.shaft([.168,h+.044,z-.114],[.218,h+.397,z-.224],.014,UNDER,0,l.trim,3,OPEN);
      }
    }
  } else if(l.id==="railgun_tank") {
    const stripe=f.mark;
    chevron(f,[0,h,z+.246],.266,.469,.139,0x50c5f8);
    f.ornament(stripe,"radiance");
  } else if(l.id==="plasma_artillery") {
    const web=f.mark;
    enamel(f,"y",[[-.216,h,z-.211],[-.216,h,z+.192],[.216,h,z+.192],[.216,h,z-.211]],0xa959df,Surface.Knot);
    f.ornament(web,"radiance");
  } else {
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
  const edge=plasma?0xcf72fa:0xd9a259;
  const shell=plasma?0x563c69:0x263244;
  for(const s of SIDES) {
    f.loft("z",[
      [s*(plasma?.715:.426),plasma?1.113:1.591,-.957,0,0,edge],
      [s*.493,.986,-.524,.134,.267,dye(shell,4)],
      [s*.347,.741,.359,0,0,edge],
    ],f.close?5:3,OPEN,plasma?Surface.Ceramic:Surface.Alloy);
    if(f.close&&plasma) {
      const web=f.mark;
      arch(f,"x",[s*.61,.917,-.226],.288,.468,.067,0x8841bc,0xee97fe,6,-.211,.211);
      f.ornament(web,"radiance");
    }
  }
  f.pose=[0,0,-.139];
  if(plasma) {
    f.loft("z",[
      [0,y,.048,.215,.197,0x473349],[0,y+.397,.747,.124,.153,0x9a538d],
      [0,y+.597,1.016,0,0,0xfed4ff],
    ],f.close?6:4,OPEN,Surface.Ceramic);
    for(const s of SIDES) {
      const rows:Section[]=[
        [s*.082,y+.227,.44,0,0,0x713991],
        [s*.234,y+.694,1.11,.107,.166,shell],
        [s*.145,y+1.085,1.642,0,0,edge],
      ];
      if(f.close)rows.splice(2,0,[s*.274,y+.919,1.438,.074,.098,0xc673c7]);
      f.loft("z",rows,4,OPEN,Surface.Ceramic);
    }
    f.loft("y",[[0,y+.649,1.337,0,0,0x9a378a],[0,y+.841,1.343,.206,.191,0xeb83f9],
      [0,y+1.096,1.342,0,0,0xfffcfa]],f.close?6:4,OPEN,Surface.Grain);
  }else{
    for(const s of SIDES) {
      f.loft("z",[
        [s*.159,y,.142,.118,.145,shell],
        [s*.138,y+.298,.983,.084,.144,0x55476f],
        [s*.074,y+.606,1.986,0,0,0xffdfa6],
      ],4,OPEN,Surface.Ceramic);
      if(f.close) {
        f.surface=Surface.Grain;
        f.panel([[s*.278,y+.046,.147],[s*.223,y+.373,.986],[s*.097,y+.611,1.878],
          [s*.219,y+.241,.988]],edge,s>0);
      }
    }
    f.loft("z",[[0,y+.109,.444,.054,.096,0x448892],[0,y+.509,1.711,0,0,0xb0f2d9]],
      5,OPEN,Surface.Grain);
  }
  f.pose=REST;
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
  const upper=land?0x9d7953:early?0x838348:heavy?0x6a4830:modern?0x5c726b:
    rail?0x44495c:siege?SLATE:l.shell;
  const frame:Section[]=[
    [0,y*.354,.018,x*.915,z*.928,dye(tint(upper,.564),2)],
    [0,y+.122,land?-.047:-.098,x*(f.close?.645:.741),z*(f.close?.693:.798),dye(upper,1)],
  ];
  if(f.close) {
    frame[0]=[0,y*.419,-.061,x*.802,z*.793,UNDER];
    frame.splice(1,0,[0,y*.935,.014,x*.908,z*.941,dye(tint(upper,.768),2)]);
  }
  f.loft("y",frame,4,TOP,siege||rail?Surface.Ceramic:Surface.Alloy,Surface.Alloy);
  if(f.close && !siege)enamel(f,"y",[[-.293,y+.128,-z*.683],[-.293,y+.128,-z*.472],
    [.293,y+.128,-z*.472],[.293,y+.128,-z*.683]],tint(l.metal,.785),Surface.Rivet);
  if(id==="rocket_artillery") {
    f.block(0,y+.232,-.136,.524,.24,.683,UNDER);
    f.loft("y",[
      [0,y-.045,.571,.312,.262,0x765238],
      [0,y+.233,.514,.296,.169,0x223442],
      [0,y+.281,.463,.314,.204,0xc68a42],
    ],4,TOP,Surface.Alloy,Surface.Rib);
    for(const s of SIDES) {
      const xp=s*.276;
      pod(f,{...l,shell:0xbd8439,metal:0x353330},xp,y+.579,-.254,.494,.421,1.056);
      const prior=f.pose;
      f.pose=RECOIL;
      enamel(f,"y",[[xp-.179,y+.748,-.46],[xp-.179,y+.895,.121],
        [xp+.179,y+.895,.121],[xp+.179,y+.748,-.46]],0xffce65,Surface.Check);
      f.pose=prior;
    }
  } else if(land)landship(f,y);
  else {
    const turret=y+.164, height=turret+(siege||early?.392:heavy?.357:modern?.229:.29);
    const diameter=(early?.768:siege?.855:heavy?.812:modern?1.036:.973)*x;
    const inset=siege?-.286:heavy?-.047:modern?-.167:-.087;
    const crown:Section[]=[
      [0,turret-.076,inset,diameter,.574,dye(tint(upper,.643),3)],
      [0,height,inset-.084,diameter*(heavy?.793:.713),heavy?.416:.343,tint(upper,1.187)],
    ];
    if(f.close)crown.splice(1,0,[0,turret+.126,inset,diameter,.478,dye(upper,4)]);
    f.loft("y",crown,f.close&&!heavy?(modern?8:6):4,TOP,siege||rail?Surface.Ceramic:Surface.Alloy,Surface.Alloy);
    const gunY=turret+(siege?.334:.125);
    if(rail) {
      for(const s of SIDES) {
        barrel(f,l,s*.085,gunY,.219,.061,1.516,.077);
        f.loft("z",[[s*.466,y+.484,-.689,0,0,l.glass],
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
  const id=l.id, jeep=id==="recon_jeep", car=id==="armored_car", radar=id==="weather_controller";
  const flak=id==="mobile_flak", half=flak||id==="recon_gun_truck", sam=id==="mobile_sam";
  const x=jeep?.387:car?.424:flak?.484:.467;
  // The roof stencil and windscreen keep their own cab's phase and
  // weight, including when a reflective finish flashes on the stencil.
  const cab=flak?sprungPanel(-.71,.59):sam?sprungPanel(.296,.54):REST;
  const z=jeep?.738:car?.881:sam?1.071:.986, y=jeep?.196:.245;
  const body=radar?0xacccc9:flak?0x4c5661:sam?0x464d51:jeep?0x978964:car?0x826b52:0x786952;
  const flash=radar?0x75ddfc:flak?0x77c8ff:sam?0x71a1ce:jeep?0xffcd48:car?BONE:0xffae38;
  for(const s of SIDES) {
    wheel(f,s,x,y,.61*z,y,.171,half&&s===1?l.trim:car?BONE:body,RUBBER,jeep?Surface.Sun:Surface.Wheel);
    if(half) {
      if(f.close)f.loft("z",[[x*s,y,-.893,.106,.084,0x443e37],[x*s,y,-.647,.122,.231,UNDER],
        [x*s,y,-.059,.124,.226,UNDER]],4,BOTH,Surface.Tread);
      else insetBelt(f,s,x*s,y,-.475,.251,.457,0x443e37);
      if(f.close)for(const d of SIDES)wheelFace(f,s*(x+.13),y*.781,-.385+d*.206,.144,l.metal);
    }else wheel(f,s,x,y,-.61*z,y,.171,car?BONE:body);
  }
  const sill=y*1.661+.156, window=jeep?.233:car?.273:flak?.249:radar?.431:.348;
  const roof=sill+window, offset=car?-.023:flak?.361:.258;
  f.block(0,sill-.156,0,x*1.914,.312,z*1.965,dye(body,2),.936,TOP,Surface.Rivet);
  if(jeep) {
    // The open cockpit sits behind a narrow, sloped screen. Canvas
    // seats, a folded cover and a tall signal pennon identify the scout.
    f.loft("y",[[0,sill-.017,.403,.329,.046,0x383c32],[0,roof,.322,.32,.034,0x517478]],
      4,TOP,Surface.Grain);
    f.block(0,sill+.081,-.338,.665,.198,.331,dye(0x664535,4),.875,TOP,Surface.Mantle);
    if(f.close)for(const s of SIDES)f.block(s*.146,sill+.082,-.071,.241,.234,.142,0x644832,.801,TOP,Surface.Timber);
  }else{
    const base=car?.431:radar?.385:.306, summit=car?.337:radar?.251:.228;
    const rake=radar?.105:car?.009:.066, tintGlass=radar?0x215465:0x1f353f;
    f.pose=cab;
    const cabin:Section[]=[
      [0,sill-(flak||sam?.046:.014),offset,x*.917,base,dye(body,3)],
      [0,roof-.047,offset-rake,x*(radar?.728:.804),summit,tintGlass],
      [0,roof,offset-rake,x*(radar?.739:.831),summit+.018,radar?0xd4e1db:body],
    ];
    if(f.close)cabin.splice(1,0,[0,sill+window*.31,offset-rake*.35,x*.872,base*.887,tintGlass]);
    f.loft("y",cabin,4,TOP,Surface.Grain,flak?Surface.Star:Surface.Alloy);
    if(f.close) {
      const wind=offset+base*.887-rake*.35+.011;
      const cross=offset+summit-rake+.017;
      enamel(f,"z",[[-.022,sill+.31*window,wind],[.022,sill+.31*window,wind],
        [.022,roof-.039,cross],[-.022,roof-.039,cross]],l.metal);
    }
  }
  f.pose=REST;
  if(f.close) {
    const nose=z*.991;
    const bumper=half?sprungPanel(1,.917):REST;
    f.pose=bumper;
    enamel(f,"z",[[-x*.458,sill-.213,nose],[x*.458,sill-.213,nose],
      [x*.458,sill-.022,nose],[-x*.458,sill-.022,nose]],l.metal,Surface.Rivet);
    for(const s of SIDES) {
      f.pose=bumper;
      const px=s*x*.687;
      enamel(f,"z",[[px-.051,sill-.108,nose],[px+.051,sill-.108,nose],
        [px+.038,sill-.021,nose],[px-.038,sill-.021,nose]],BONE);
      if(half)enamel(f,"z",[[s*.063,sill-.246,nose+.007],[s*.269,sill-.246,nose+.007],
        [s*.071,sill-.117,nose+.007],[0,sill-.117,nose+.007]],flash);
      const side=s*(x*.956+.009);
      f.pose=car?sprungPanel(s*.132,.62,true):REST;
      enamel(f,"x",[[side,sill-.237,-.251],[side,sill-.237,.242],
        [side,sill+.017,.173],[side,sill+.017,-.281]],dye(flash,4),
        car?Surface.Knot:flak?Surface.Star:jeep?Surface.Sun:Surface.Wings);
      if(half&&!flak) {
        // A copper tail guard springs back a beat behind the bumper.
        f.pose=sprungPanel(-.88,.55);
        enamel(f,"y",[[s*.358,.527,-.827],[s*.582,.527,-.82],
          [s*.579,.527,-.374],[s*.356,.527,-.411]],0xd3924c,Surface.Rib);
      }
    }
    f.pose=REST;
  }
  if(radar) {
    f.shaft([0,.491,-.527],[0,1.26,-.527],.139,dye(SLATE,2),.071,dye(l.metal,3),4,OPEN);
    const dish=f.mark;
    f.loft("z",[[0,1.248,-.666,0,0,UNDER],[0,1.338,-.399,.531,.373,l.metal],
      [0,1.357,-.357,.462,.307,0x69c6dc]],f.close?8:5,TOP,Surface.Grain,Surface.Sun);
    f.shaft([0,1.331,-.379],[0,1.489,-.164],.051,BLACK,.035,0xadfffb,3,TOP);
    f.swing(dish,[0,1.237,-.51],"dish");
    const sky=f.mark;
    inlay(f,"z",[0,1.251,-.613],.611,.644,.226,0x379bdb,0xff9633,f.close?7:4,0,.5,true);
    f.ornament(sky,"wave");
    if(f.close) {
      const clouds=f.mark;
      for(const s of SIDES)f.loft("y",[[s*.221,1.674,-.511,.149,.124,0x439cbe],
        [s*.221,1.764,-.511,.137,.099,0xd1f8ff],[s*.213,1.869,-.511,0,0,0xf6faff]],5,2,Surface.Grain);
      f.ornament(clouds,"orbit",0,-.511);
    }
  }else if(sam) {
    f.loft("y",[[0,.491,-.494,.321,.299,UNDER],[0,.993,-.443,.226,.229,dye(0x657069,2)]],
      4,OPEN,Surface.Alloy);
    pod(f,l,0,1.146,-.441,.849,.398,1.015);
    const prior=f.pose;
    f.pose=RECOIL;
    enamel(f,"y",[[-.213,1.272,-.691],[-.213,1.405,-.206],[.213,1.405,-.206],[.213,1.272,-.691]],BONE,Surface.Wings);
    f.pose=sprungPanel(cab[0],cab[1],true);
    if(f.close)inlay(f,"y",[0,roof+.008,.181],.196,.196,.323,0x2559b8,0x7edfff,7);
    f.pose=prior;
  }else if(!jeep) {
    const base=car?roof:flak?.828:.796;
    const turret=car?-.026:-.436;
    f.loft("y",[[0,car?base-.144:sill-.019,turret,.326,.298,dye(body,4)],
      [0,base+.156,turret,.219,.209,dye(0x8c8672,2)]],car&&f.close?6:4,TOP,Surface.Alloy,car?Surface.Wings:Surface.Rivet);
    if(flak) {
      for(const s of SIDES)barrel(f,l,s*.14,base+.134,turret,.049,.735,.674);
      f.pose=sprungPanel(cab[0],cab[1],true);
      chevron(f,[0,roof+.011,.468],.284,.245,.144,flash);
      f.pose=REST;
    }else{
      barrel(f,l,0,base+.053,turret,.051,.837,car?.048:.314);
      const h=car?base+.166:roof+.011, zc=car?-.025:.181;
      enamel(f,"y",[[-.143,h,zc-.128],[-.143,h,zc+.128],[.143,h,zc+.128],[.143,h,zc-.128]],
        flash,car?Surface.Laurel:Surface.Wings);
      if(car&&f.close) {
        for(const s of SIDES) {
          const u=s*.442;
          for(const d of SIDES) {
            const c=d*z*.61;
            f.pose=sprungPanel(d*.867,.565);
            enamel(f,"y",[[u-.09,.542,c-.231],[u+.09,.542,c-.231],
              [u+.09,.542,c+.231],[u-.09,.542,c+.231]],0xe5ca9e,Surface.Rib);
            f.pose=REST;
          }
        }
      }
    }
  }else{
    barrel(f,l,0,roof+.054,.121,.068,.771,.094);
    f.shaft([-.281,.456,-.342],[-.281,1.245,-.342],.023,UNDER,.014,BONE,3,OPEN);
    const flag=f.mark;
    f.fabric([[-.281,1.23,-.342],[-.281,1.024,-.342],[-.181,1.146,-.817]],dye(flash,5));
    f.drape(flag,-.342,.475,"flag");
    enamel(f,"y",[[0,sill+.013,z*.941],[-.177,sill+.013,.548],[.177,sill+.013,.548]],flash);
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
  const shell=carrier?0xc6b792:manta?0x84798e:pd?0x957e98:grav?0xede0c7:0x547b76;
  const light=carrier?0x72e7fb:manta?0xffbd63:pd?0x77efe7:grav?0xbc84ef:0x66e8ce;
  const start=f.mark;
  f.pose=carrier?[0,-.042,0]:[0,-.042,-.05];
  const hull:Section[]=[
    [0,.481,-z,x*.695,.148,SLATE],
    [0,.509,-z*.438,x,.238,dye(shell,2)],
    [0,.461,z*.538,x*.824,.171,shell],
    [0,.421,z,x*(carrier?.535:.298),.069,l.metal],
  ];
  if(!f.close&&!carrier) {
    // At field distance the narrow bow closes at a shared waterline tip.
    hull[2]=[0,.465,z*.498,x*.878,.163,shell];
    hull[3]=[0,.421,z*1.054,0,0,l.metal];
  }
  f.loft("z",hull,f.close?6:4,BOTH,Surface.Alloy,Surface.Rib);

  if(carrier) {
    // Broad patterned embarkation deck and a bowed lip of light.
    f.block(0,.728,-.094,.674,.147,1.493,dye(SLATE,4),.894,TOP,Surface.Rib);
    for(const s of SIDES) {
      f.loft("z",[
        [s*.541,.46,-.947,.154,.166,l.metal],
        [s*.589,.499,-.212,.237,.341,dye(shell,3)],
        [s*.469,.426,.771,.151,.208,light],
      ],f.close?7:3,BOTH,Surface.Ceramic);
      if(f.close) {
        const seam=f.mark;
        enamel(f,"y",[[s*.576,.832,-.284],[s*.73,.748,-.218],
          [s*.482,.647,.689],[s*.399,.644,.564]],0x55ccdb,Surface.Rib);
        f.ornament(seam,"radiance");
      }
    }
    const ramp=f.mark;
    for(const s of SIDES)chevron(f,[0,.813,.317*s+.141],.288,.237,.137,BONE);
    f.ornament(ramp,"radiance");
    const lip=f.mark;
    inlay(f,"y",[0,.606,.577],.584,.601,.27,light,0xf2fbff,f.close?7:4,.531,.969);
    f.ornament(lip,"flex");
  } else if(manta || pd) {
    const crown:Section[]=[
      [0,.599,-.226,x*(f.close?.711:.977),.623,dye(SLATE,1)],
      [0,.978,-.342,x*.542,.291,dye(l.metal,2)],
    ];
    if(f.close)crown.splice(1,0,[0,.851,-.206,x*.924,.419,dye(shell,3)]);
    f.loft("y",crown,f.close?6:4,TOP,Surface.Alloy,pd?Surface.Orbit:Surface.Wings);
    for(const s of SIDES) {
      barrel(f,l,s*.159,.802,.128,.071,manta?1.571:.823,.041);
      if(manta) {
        const fin=f.mark;
        const wing:Section[]=[
          [s*1.296,.966,-1.141,0,0,BRASS],
          [s*.756,.551,-.346,.403,.256,dye(SLATE,4)],
          [s*.266,.435,1.371,0,0,BONE],
        ];
        if(f.close)wing.splice(2,0,[s*.487,.527,.633,.267,.182,dye(0x5c5364,2)]);
        f.loft("z",wing,f.close?5:3,OPEN,Surface.Alloy);
        f.ornament(fin,"flex");
        const streak=f.mark;
        const band:Strip=[
          [[s*1.226,.959,-1.055],[s*1.158,.911,-.986],BONE,0xd78d2d],
          [[s*.857,.796,-.314],[s*.643,.824,-.328],BRASS,BONE],
          [[s*.549,.721,.558],[s*.416,.715,.579],0xdb7526,BONE],
          [[s*.32,.5,1.203],[s*.287,.496,1.177],BONE,BRASS],
        ];
        if(!f.close)band.splice(2,1);
        f.ribbon(s>0?band:band.reverse(),false);
        f.ornament(streak,"radiance");
      } else {
        const lamp=f.mark;
        const xx=s*.684;
        f.loft("y",[[xx,.34,-.201,0,0,SLATE],[xx,.714,-.213,.128,.146,0x43cbb7],
          [xx,1.092,-.251,0,0,BONE]],4,OPEN,Surface.Grain);
        f.drape(lamp,.72,.377,"ornament");
        if(f.close) {
          const orbit=f.mark;
          inlay(f,"y",[xx,.736,-.211],.241,.231,.196,0xa56937,0xf2ddba,6);
          f.ornament(orbit,"flex",xx,-.211);
        }
      }
    }
    const arc=f.mark;
    if(manta)inlay(f,"z",[0,.547,-1.057],.966,.791,.197,0xc17a2b,0xffe6a3,f.close?8:4,.046,.454,true);
    else inlay(f,"y",[0,.994,-.342],.181,.239,.272,light,0x68b4ff,6);
    f.ornament(arc,manta?"wave":"radiance");
    if(f.close&&manta) {
      const jewel=f.mark;
      f.loft("y",[[0,1.057,-1.068,0,0,BRASS],[0,1.292,-1.069,.128,.119,0xf6b957],
        [0,1.532,-1.067,0,0,BONE]],5,OPEN,Surface.Grain);
      f.ornament(jewel,"wave");
    }
  } else {
    f.loft("z",[
      [0,.634,-.628,.168,.126,SLATE],
      [0,.794,-.226,.202,.149,dye(0x24414f,3)],
      [0,.603,.438,0,0,light],
    ],f.close?5:3,BOTH,Surface.Alloy);
    for(const s of SIDES) {
      const fin=f.mark;
      f.loft("z",[
        [s*.461,.419,-z*.95,.137,.164,light],
        [s*.398,.466,z*.194,.11,.167,dye(SLATE,4)],
        [s*.327,.315,z*1.143,0,0,shell],
      ],4,2,Surface.Alloy);
      f.ornament(fin,"flex");
      if(grav) {
        const horn=f.mark;
        const edge:Strip=[
          [[s*.351,.58,-.267],[s*.414,.496,-.189],BRASS,BONE],
          [[s*.611,.846,-.681],[s*.774,.845,-.726],0xc8791f,BONE],
          [[s*.374,1.237,-.969],[s*.421,1.257,-1.029],BRASS,BONE],
        ];
        if(f.close)edge.splice(2,0,[[s*.578,1.077,-.874],[s*.691,1.102,-.931],BRASS,BONE]);
        f.ribbon(edge);
        f.ornament(horn,"flex");
      }else if(f.close) {
        const line=f.mark;
        enamel(f,"y",[[s*.368,.668,.296],[s*.522,.583,-.868],[s*.381,.625,-.688]],light);
        f.ornament(line,"radiance");
      }
    }
    const badge=f.mark;
    if(grav)enamel(f,"y",[[0,.723,.267],[-.127,.928,-.187],[0,.884,-.496],[.127,.928,-.187]],
      0xbe65ff,Surface.Orbit);
    else chevron(f,[0,.691,.596],.403,.627,.178,light,.105);
    f.ornament(badge,"radiance");
  }
  f.floatFrom(start,[0,-.042,0]);
  f.pose=REST;
}
