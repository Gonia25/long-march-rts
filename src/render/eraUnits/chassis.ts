import { Surface } from "./surfaces";
import { BOTH, Form, OPEN, REST, RECOIL, SIDES, TOP, dye, tint, type Point, type Section } from "./form";
import type { Look } from "./wardrobe";

const RUBBER=0x312d29, UNDER=0x292629, BLACK=0x1a1816, DUST=0x675e4f;

/** Keep the hub set inside the tyre. Only the exposed end needs a cap. */
export function wheel(f:Form,s:number,x:number,y:number,z:number,r:number,w:number,hub:number,tire=RUBBER):void {
  const start=f.mark,face=s*(x+w*.5);
  const rows:Section[]=[[s*(x-w*.5),y,z,r,r,tire],[face,y,z,r,r,tire]];
  if(f.close) rows.push([face+s*.014,y,z,r*.63,r*.63,dye(hub,1)]);
  else rows[1]![5]=tint(hub,.68);
  if(s<0) rows.reverse();
  // Four-sided lofts are boxes measured across their flats. The fifth
  // side keeps the rotating tyre inside its hub radius at combat zoom.
  f.loft("x",rows,f.close?6:5,s>0?TOP:2,Surface.Tread,Surface.Wheel);
  f.wheel(start,y,z);
}

export function barrel(f:Form,l:Look,x:number,y:number,z:number,r:number,length:number,lift:number):void {
  const near=tint(l.metal,.56),prior=f.pose;
  f.pose=[prior[0],prior[1],length<0?.126:-.139];
  const rail=l.period>=13;
  const rows:Section[]=[
    [x,y,z,r*1.19,r*1.19,near],
    [x,y+lift,z+length,r*.839,r*.839,rail?l.glass:l.metal],
  ];
  if(f.close) {
    rows.splice(1,0,[x,y+lift*.294,z+length*.294,r,r,rail?l.glass:l.shell],
      [x,y+lift*.814,z+length*.814,r*.69,r*.69,near]);
    rows.push([x,y+lift+.002,z+length+Math.sign(length)*.02,r*.639,r*.639,BLACK]);
  }
  if(length<0) rows.reverse();
  f.loft("z",rows,rail || !f.close ? 4 : 5,length<0 ? 2 : TOP,Surface.Rib,Surface.Grain);
  f.pose=prior;
}

/** Forward-raked superstructure with dark face and a row of bright ports. */
export function pod(f:Form,l:Look,x:number,y:number,z:number,w:number,h:number,d:number):void {
  const prior=f.pose;f.pose=[prior[0],prior[1],-.105];
  f.loft("z",[
    [x,y-h*.33,z-d*.5,w*.5,h*.5,dye(l.shell,3)],
    [x,y+h*.31,z+d*.5,w*.5,h*.5,l.metal],
    [x,y+h*.31,z+d*.5+.015,w*.427,h*.427,UNDER],
  ],4,BOTH);
  if(f.close) for(const s of SIDES) {
    f.block(x+s*w*.203,y+h*.311,z+d*.5+.024,w*.244,h*.479,.026,l.period>=13?l.glass:BLACK);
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

function belt(f:Form,l:Look,s:number,w:number,length:number,h:number):void {
  const x=s*(w-.132), z=length, rhomboid=l.id==="landship_tank";
  const rows:Section[]=[
    [x,h*.66,-z,.139,h*.19,DUST],
    [x,h*.52,-z*.731,.15,h*.474,UNDER],
    [x,h*.52,z*.709,.15,h*.474,tint(DUST,.82)],
    [x,h*.719,z,.129,h*.212,DUST],
  ];
  if(!f.close) rows.splice(1,1);
  f.loft("z",rows,4,BOTH,Surface.Tread);
  const side=x+s*.156;
  const ink=l.period===10?l.trim:l.metal;
  const radius=Math.min(.181,h*.31);
  for(const end of SIDES) wheelFace(f,side+s*.017,radius+.029,end*z*.438,radius,tint(ink,.83));
  if(!f.close) return;
  f.panel([[side,h*.179,-z*.675],[side,h*.19,z*.625],[side,h*.748,z*.814],[side,h*.754,-z*.817]],tint(ink,.53),s>0);
  if(rhomboid) {
    f.block(x+s*.1,h*.534,0,.281,.367,.644,dye(l.shell,4),.75);
    barrel(f,l,x+s*.141,h*.54,.21,.054,.532,.024);
  } else {
    // Linked armour skirts, interrupted by two axle recesses.
    for(const i of [-1,0,1]) {
      const c=i*z*.434;
      f.panel([[side+s*.007,h*.347,c-z*.216],[side+s*.007,h*.359,c+z*.189],
        [side+s*.009,h*.893,c+z*.199],[side+s*.009,h*.924,c-z*.152]],i===0 ? dye(l.shell,4) : l.shell,s>0);
    }
  }
  f.block(x,h,-z*.035,.341,.079,z*1.62,tint(l.shell,.89));
}

export function tracked(f:Form,l:Look):void {
  const id=l.id;
  const landship=id==="landship_tank", early=id==="medium_ap_tank";
  const siege=id==="relativistic_cannon" || id==="plasma_artillery", rail=id==="railgun_tank";
  const x=landship?.662:siege?.694:early?.552:.605, z=landship?1.114:siege?1.026:early?.856:.917;
  const y=landship?.777:early?.421:.488;
  for(const s of SIDES) belt(f,l,s,x,z,y);
  f.loft("y",[
    [0,y*.419,-.061,x*.8,z*.793,UNDER],
    [0,y*.935,.014,x*.908,z*.941,dye(tint(l.shell,.825),2)],
    [0,y+.122,-.098,x*.644,z*.693,dye(l.shell,1)],
  ],4);
  if(f.close) {
    f.block(0,y+.131,-z*.58,x*.972,.054,z*.211,dye(tint(l.metal,.628),2));
    for(const s of SIDES) f.block(x*.491*s,y+.067,z*.673,.108,.062,.108,l.period>=13?l.glass:l.trim);
  }
  if(id==="rocket_artillery") {
    f.block(0,y+.232,-.136,.524,.24,.683,UNDER);
    for(const s of SIDES) pod(f,l,s*.276,y+.579,-.254,.494,.421,1.056);
  } else if(landship) {
    f.pose=RECOIL;f.block(0,y+.218,.192,.637,.238,.689,dye(l.shell,4),.796);
    if(f.close) f.block(0,y+.246,.521,.434,.072,.057,BLACK);f.pose=REST;
  } else {
    const turret=y+.164;
    const diameter=(early?.744:siege?.855:.973)*x;
    const inset=siege?-.286:-.087;
    f.loft("y",[
      [0,turret-.076,inset,diameter,.574,dye(tint(l.shell,.56),3)],
      [0,turret+.126,inset,diameter,.478,dye(l.shell,4)],
      [0,turret+(siege || early?.392:.266),inset-.084,diameter*.712,.343,tint(l.shell,1.185)],
    ],f.close?6:4,TOP,siege||rail?Surface.Ceramic:Surface.Alloy,Surface.Rivet);
    const heavy=id==="heavy_he_tank";
    const gunY=turret+(siege?.334:.125);
    if(rail) {
      for(const s of SIDES) barrel(f,l,s*.085,gunY,.219,.061,1.516,.077);
    } else {
      barrel(f,l,0,gunY,.106,heavy?.136:siege?.187:.082,early?1.002:heavy?.923:siege?1.622:1.283,
        id==="plasma_artillery"?.974:siege?.557:.072);
    }
    if(f.close) {
      f.block(-.132,turret+(siege || early?.422:.294),inset-.071,.245,.074,.305,l.metal,.877);
      f.shaft([.267,turret+.178,inset-.146],[.281,turret+.702,inset-.205],.021,BLACK,.008,l.trim);
    }
    if(id==="plasma_artillery") {
      f.pose=[0,0,-.139];
      f.loft("y",[[0,gunY+.831,1.741,0,0,l.lining],[0,gunY+1.052,1.818,.175,.185,l.glass],
        [0,gunY+1.234,1.818,0,0,0xfbedff]],5);
    }
  }
  f.pose=REST;
}

export function truck(f:Form,l:Look):void {
  const id=l.id, jeep=id==="recon_jeep", car=id==="armored_car", radar=id==="weather_controller";
  const half=id==="mobile_flak" || id==="recon_gun_truck";
  const x=jeep?.391:.467, z=jeep?.722:car?.817:.975, y=jeep?.196:.244;
  for(const s of SIDES) {
    wheel(f,s,x,y,.61*z,y,.171,l.shell);
    if(half) {
      f.block(x*s,y,-.381,.243,y*1.854,z*.949,UNDER,.928);
      if(f.close) f.block(x*s,y*1.972,-.381,.257,.058,z*.875,l.metal);
    } else wheel(f,s,x,y,-.61*z,y,.171,l.shell);
  }
  f.block(0,y*1.661,0,x*1.914,.312,z*1.965,dye(l.shell,2),.936,TOP,Surface.Rivet);
  const window=jeep?.204:car?.223:.365;
  const roof=y*1.661+.156+window;
  f.loft("y",[
    [0,roof-window,.211,x*.889,.326,dye(l.shell,3)],
    [0,roof-.037,.142,x*.764,.256,0x273338],
    [0,roof,.142,x*.787,.268,jeep?0xb59a67:l.metal],
  ]);
  if(f.close) {
    f.block(0,y*1.77,z*.989,x*.773,.188,.039,tint(l.metal,.51));
    for(const s of SIDES) {
      f.block(s*x*.677,y*1.998,z*.989,.088,.088,.057,0xeedab1);
      f.block(s*x*.775,roof-window*.467,.327,.066,window,.091,l.shell);
    }
  }
  if(radar) {
    f.shaft([0,.58,-.51],[0,1.23,-.51],.114,tint(l.shell,.66),.076,l.metal,5);
    const dish=f.mark;
    f.loft("z",[[0,1.237,-.61,0,0,UNDER],[0,1.338,-.399,.518,.367,l.metal],
      [0,1.357,-.361,.445,.293,dye(l.metal,4)]],f.close?9:5);
    f.shaft([0,1.331,-.379],[0,1.489,-.164],.045,BLACK,.037,l.glass);
    // The relay tips skywards on a cast around its mast bearing.
    f.swing(dish,[0,1.237,-.51],"dish");
  } else if(id==="mobile_sam") {
    pod(f,l,0,1.019,-.411,.841,.328,.951);
  } else if(!jeep) {
    const base=car?roof:.691;
    const turret=car?.096:-.431;
    f.block(0,base,turret,.571,.313,.55,dye(l.shell,4),.699);
    if(id==="mobile_flak") {
      for(const s of SIDES) barrel(f,l,s*.14,base+.134,turret,.049,.735,.674);
    } else barrel(f,l,0,base+.053,turret,.051,.837,car?.048:.314);
  } else {
    if(f.close) f.block(0,.61,-.453,.586,.141,.411,l.lining);
    barrel(f,l,0,roof+.054,.121,.068,.771,.094);
  }
}

/** Low swept hull and independent thrust pads. */
export function skimmer(f:Form,l:Look):void {
  const id=l.id, armored=id==="hover_dreadnought", carrier=id==="hover_carrier";
  const pd=id==="orbital_pd_skimmer", grav=id==="grav_skimmer";
  const x=armored?.717:carrier?.602:.439,z=armored?1.276:carrier?1.113:.838;
  const start=f.mark;
  if(!carrier) f.pose=[0,-.042,-.05];
  f.loft("z",[
    [0,.517,-z,x*.755,.181,l.lining],
    [0,.558,-z*.513,x,.247,dye(l.shell,2)],
    [0,.471,z*.518,x*.807,.191,l.shell],
    [0,.403,z,x*.384,.057,l.metal],
  ],4,BOTH);
  if(armored || carrier || pd) {
    f.block(0,.773,-.196,x*1.322,.311,.848,dye(l.shell,4),.684);
    if(!carrier) for(const s of SIDES) barrel(f,l,s*.125,.821,.125,.062,armored?1.642:.857,.061);
  } else {
    f.loft("z",[
      [0,.741,-.585,.268,.113,tint(l.metal,.44)],
      [0,.824,-.217,.207,.136,dye(0x31434b,3)],
      [0,.628,.329,0,0,l.glass],
    ]);
  }
  for(const s of SIDES) {
    const xPad=x*s*.991;
    const mount=f.pose;
    if(!armored && !pd && !carrier) f.pose=RECOIL;
    if(pd || grav || carrier) {
      f.loft("y",[
        [xPad,.212,-.131,x*.583,x*.642,l.glass],
        [xPad,.281,-.131,x*.591,x*.654,dye(l.metal,3)],
        [xPad,.439,-.131,x*.517,x*.611,l.shell],
      ],f.close ? 7 : 4,BOTH);
    } else {
      f.loft("z",[
        [xPad,.419,-z*.966,x*.301,.152,l.glass],
        [xPad,.404,z*.342,x*.272,.124,dye(l.shell,4)],
        [xPad,.327,z*1.103,0,0,tint(l.shell,1.288)],
      ],4,BOTH);
    }
    f.pose=mount;
    if(f.close) {
      const fin:Point=[xPad*1.208,.945,-z*1.05];
      if(!carrier) f.fabric([[xPad,.565,-z*.391],[xPad*.787,.659,-z*.832],fin],dye(l.metal,3));
      f.shaft([xPad,.508,-z*.661],[xPad*.909,.449,z*.487],.026,l.glass,.022,l.glass,3,OPEN);
    }
  }
  f.floatFrom(start,[0,-.042,0]);
  f.pose=REST;
}
