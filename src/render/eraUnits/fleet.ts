import { Surface } from "./surfaces";
import { barrel } from "./chassis";
import { BOTH, Form, OPEN, SIDES, SWELL, TOP, dye, tint, type Motion, type Section } from "./form";
import type { Look } from "./wardrobe";

const OAK=0x92613a, DARK=0x56331e, SAIL=0xdbca9f, IRON=0x333a42, BRIDGE=0x455d69;

/** A launch shifts the hull on its waterline. Working tackle and ferries
 * use their own motion and never move the hull during a cargo pulse. */
export function hullMotion(l:Look):Motion {
  if(l.model==="raft" || l.id==="fishing_boat" || l.id==="steam_trawler" ||
    l.id==="auto_harvester_ship" || l.id==="troop_galley" || l.id==="steam_transport") return SWELL;
  return [0,-.031,l.model==="sub"?-.126:-.079];
}

function raft(f:Form,l:Look):void {
  const ferry=l.id==="log_ferry", length=ferry?.927:.811;
  if(f.close) {
    for(let i=-2;i<=2;i++) {
      const x=i*.189;
      f.shaft([x,.11,-length],[x,.11,length+.029*i],.096,i%2?DARK:OAK,.09,0xc0905e,4);
    }
  } else f.block(0,.091,0,.961,.188,length*2,OAK);
  for(const s of SIDES) f.block(0,.179,s*length*.639,1.062,.087,.104,dye(OAK,4));
  if(ferry) {
    f.block(0,.232,0,.877,.084,length*1.536,0xb28b61);
    for(const s of SIDES) {
      f.block(s*.409,.346,0,.079,.214,1.451,dye(DARK,2));
      const oar=f.mark;
      f.shaft([s*.494,.318,-.376],[s*.829,.059,-.835],.031,OAK,.067,DARK);
      f.rigMotion(oar,.318,-.376,91);
    }
  } else {
    f.loft("y",[
      [-.138,.167,-.262,.186,.186,DARK],[-.138,.361,-.262,.199,.206,dye(OAK,2)],
      [-.138,.572,-.262,.096,.099,l.trim],
    ],f.close?6:4);
    for(const s of SIDES) f.shaft([s*.367,.162,.41],[s*.263,.771,.247],.04,DARK,.033,OAK);
    f.shaft([-.451,.718,.256],[.488,.718,.256],.033,OAK);
    const net=f.mark;f.fabric([[-.233,.72,.262],[.233,.72,.262],[.128,.224,.532],[-.194,.272,.465]],dye(0xb89a70,3));f.rigMotion(net,.72,.262,94);
  }
}

function doubleStripe(l:Look,i:number):boolean {
  return l.period>=7 && i===1;
}

function cloth(f:Form,l:Look,z:number,base:number,w:number,h:number):void {
  f.surface=Surface.Mantle;
  const bright=l.id==="war_trireme" || l.id==="heavy_quadrireme";
  const dyed=l.id==="troop_galley" || l.id==="fishing_boat";
  const count=f.close ? bright ? 5 : 3 : 1;
  for(let i=0;i<count;i++) {
    const x0=(i/count*2-1)*w, x1=((i+1)/count*2-1)*w;
    const ink=bright && i%2===1 ? dye(l.cloth,4) :
      doubleStripe(l,i) ? dye(l.period===7?0xb4774b:SAIL,1) :
      dyed || count===1 || i===1 && l.id==="river_galley" ? dye(SAIL,2) : SAIL;
    const hem=base+h;
    if(f.close) {
      const belly=z+.245*h,b=base+.417*h;
      f.fabric([[x0*.83,base,z],[x1*.83,base,z],[x1,b,belly],[x0,b,belly]],tint(ink,.87));
      f.fabric([[x0,b,belly],[x1,b,belly],[x1*.93,hem,z],[x0*.93,hem,z]],ink);
    } else f.fabric([[x0*.83,base,z],[x1*.83,base,z],[x1,hem,z+.058],[x0,hem,z+.058]],ink);
  }
  f.surface=Surface.Timber;
  if(f.close) f.shaft([-w*1.064,base+h,z],[w*1.064,base+h,z],.026,OAK,.024,DARK,3,OPEN);
}

function rig(f:Form,l:Look,z:number,h:number,w:number):void {
  const double=l.period>=7;
  f.shaft([0,.248,z],[0,h+.16,z],.039,DARK,.021,OAK,4,TOP);
  if(double) {
    cloth(f,l,z,.549,w,(h-.55)*.574);
    cloth(f,l,z,h-(h-.55)*.391,w*.739,(h-.55)*.391);
  } else cloth(f,l,z,.638,w,h-.638);
  f.fabric([[0,h+.146,z],[0,h-.045,z],[.073,h+.071,z-.441]],dye(l.cloth,5));
  if(f.close) for(const s of SIDES) {
    f.shaft([s*w*.64,.345,z-.473],[0,h,z],.009,DARK,.006,DARK,3,OPEN);
  }
}

function hull(f:Form,l:Look,width:number,length:number,height:number,ink:number):void {
  const h=height*.5,w=width,z=length;
  const rows:Section[]=[
    [0,h*1.11,-z,w*.624,h*.908,tint(ink,.63)],
    [0,h,-z*.52,w,h,dye(ink,1)],
    [0,h,z*.58,w*.93,h,dye(ink,1)],
    [0,h*1.536,z,w*.127,h*.673,l.period<=8 ? l.trim : tint(ink,1.264)],
  ];
  f.loft("z",rows,4,BOTH);
  if(!f.close) return;
  const deck=l.period<=8 ? 0xbc9363 : tint(l.metal,.794);
  f.panel([[-w*.89,height+.008,-z*.517],[-w*.846,height+.008,z*.581],
    [w*.846,height+.008,z*.581],[w*.89,height+.008,-z*.517]],deck);
  for(const s of SIDES) {
    f.shaft([s*w,height,-z*.534],[s*w*.938,height,z*.604],.028,l.period<9?l.trim:l.metal,.027,ink,3,OPEN);
  }
}

function galleys(f:Form,l:Look):void {
  const {id}=l;
  const small=id==="fishing_boat", big=id==="heavy_quadrireme", frigate=l.period>=7;
  const z=small?.931:big?1.679:frigate?1.524:1.325;
  const x=small?.302:big?.468:frigate?.438:.354;
  hull(f,l,x,z,frigate?.451:.329,DARK);
  if(frigate) {
    const swift=id==="frigate";
    rig(f,l,-.285,swift?1.976:2.141,swift?.505:.587);
    rig(f,l,.568,1.788,.5);
    if(!swift) {
      f.block(0,.756,-z*.728,x*1.487,.274,.598,OAK,.925);
      f.block(0,.924,-z*.701,x*1.605,.086,.613,dye(l.trim,2));
    } else if(f.close) {
      f.shaft([0,.617,-1.097],[0,1.554,-1.203],.033,OAK,.017,DARK);
      f.fabric([[0,.743,-1.112],[0,1.497,-1.203],[0,.853,-1.749]],SAIL);
    }
    f.block(0,.532,-z*.742,x*1.532,.202,.631,dye(OAK,3));
    f.shaft([0,.381,z*.728],[0,.841,z*1.329],.049,OAK,.028,0xd3ac69);
    if(f.close) {
      f.fabric([[0,.701,z*.939],[0,1.59,.611],[0,.841,z*1.298]],SAIL);
      for(const s of SIDES) {
        for(let i=-2;i<=2;i++) {
          f.block(x*s*.979,.29,i*.291,.082,.071,.105,0x37261a);
        }
      }
    }
  } else {
    rig(f,l,.089,small?1.512:1.768,small?.481:big?.843:.689);
    for(const s of SIDES) {
      f.shaft([0,.179,s*z*.848],[0,.621,s*z*1.031],.091,DARK,.062,l.trim);
      if(!small) {
        const extent=f.close?2:1;
        for(let k=-extent;k<=extent;k++) {
          const z=k*(f.close?.271:.454);
          const oar=f.mark;
          f.shaft([x*s*.879,.266,z],[s*(x+.483),.023,z-.352],f.close?.018:.034,l.trim,.037,OAK,3,OPEN);
          f.rigMotion(oar,.266,z,91);
        }
      }
    }
    if(big || id==="troop_galley") f.block(0,.484,-z*.694,.542,.311,.531,dye(OAK,3));
    if(big) {
      f.shaft([0,.306,-.843],[0,1.388,-.912],.042,DARK,.021,l.trim);
      f.fabric([[-.492,.667,-.811],[.492,.667,-.811],[.441,1.274,-.918],[-.441,1.274,-.918]],SAIL);
      f.shaft([0,.243,z*.877],[0,.123,z*1.267],.101,OAK,0,l.trim,4);
    } else if(small) {
      if(f.close)f.loft("y",[[.093,.233,-.516,.197,.174,DARK],[.093,.477,-.511,.219,.188,l.trim]],6);
      const rod=f.mark;f.shaft([.094,.304,-.531],[.43,.628,-.664],.026,OAK);f.rigMotion(rod,.304,-.531,94);
    } else if(f.close && id==="river_galley") {
      f.fabric([[0,.316,.763],[0,1.461,.137],[0,.629,1.393]],0xc89869);
    }
  }
}

function conningTower(f:Form,l:Look,x:number,y:number,z:number,w:number):void {
  f.loft("y",[
    [x,y,z,w,.374,tint(l.metal,.592)],
    [x,y+.318,z,w*.796,.264,dye(l.shell,3)],
    [x,y+.359,z,w*.861,.281,BRIDGE],
    [x,y+.426,z,w*.939,.268,l.metal],
  ]);
  f.shaft([x,y+.371,z],[x,y+.836,z],.052,l.metal,.017,IRON,4,TOP);
  if(f.close) {
    f.block(x,y+.637,z,.321,.039,.059,l.metal);
    f.block(x,y+.801,z,.127,.065,.063,l.period>=13?l.glass:BRIDGE);
  }
}

function steam(f:Form,l:Look):void {
  const armored=l.id==="ironclad", transport=l.id==="steam_transport";
  const z=armored?1.493:transport?1.311:.956;
  hull(f,l,armored?.448:.353,z,.314,IRON);
  if(armored) {
    f.block(0,.489,0,.851,.397,z*1.467,dye(l.shell,2),.686);
    for(const s of SIDES) {
      f.block(0,.661,s*.779,.463,.228,.442,l.metal,.861);
      const hull=f.pose;
      f.pose=[0,-.031,-s*.164];
      f.block(0,.689,s*1.023,.116,.072,.232,IRON);
      f.pose=hull;
    }
  } else {
    f.block(0,.469,0,.559,.313,z*1.309,dye(0xc7bda8,2),.87);
    if(!transport) {
      const tackle=f.mark;f.shaft([0,.448,.624],[0,1.247,.51],.035,OAK,.021,DARK,3);
      f.shaft([0,.992,.517],[.153,.644,.953],.02,DARK);f.rigMotion(tackle,.448,.624,94);
    }
  }
  f.loft("y",[
    [0,.591,-.206,.135,.135,IRON],[0,1.054,-.206,.103,.103,dye(0x9d4533,4)],
    [0,1.163,-.206,.117,.117,IRON],
  ],f.close?7:4);
  if(f.close) f.block(0,.696,.275,.418,.201,.301,0x968473);
  if(transport) for(const s of SIDES) {
    const paddle=f.mark;
    f.loft("x",[
      [Math.min(.318*s,.473*s),.361,-.219,.281,.348,dye(0x9e4b37,2)],
      [Math.max(.318*s,.473*s),.361,-.219,.281,.348,dye(0x9e4b37,2)],
    ],f.close?8:6,BOTH,Surface.Timber,Surface.Wheel);
    f.wheel(paddle,.361,-.219);
  }
}

function submarine(f:Form,l:Look):void {
  const drone=l.id==="drone_sub", nuke=l.id==="nuclear_sub";
  const z=drone?1.016:nuke?1.388:1.188;
  f.loft("z",[
    [0,.144,-z,.063,.065,drone?l.glass:IRON],
    [0,.153,-z*.596,.231,.197,dye(IRON,2)],
    [0,.166,z*.647,.265,.221,drone?l.shell:0x485156],
    [0,.151,z,0,0,l.metal],
  ],f.close?7:5,BOTH);
  f.block(0,.422,.167,.14,.307,drone?.419:.539,dye(l.metal,4),.665);
  for(const s of SIDES) f.fabric([[0,.168,-z*.931],[.43*s,.164,-z*.869],[0,.155,-z*.58]],IRON);
  if(f.close && !drone) {
    f.shaft([0,.539,.18],[0,.723,.18],.021,IRON);
    f.shaft([0,.539,.03],[0,.655,.03],.017,l.metal);
    if(nuke) {
      f.block(0,.336,-.413,.291,.149,.829,dye(IRON,2),.895);
      for(const s of SIDES) f.fabric([[0,.224,.49],[s*.453,.197,.119],[0,.188,.097]],l.metal);
    }
  }
  if(drone) for(const s of SIDES) f.loft("z",[
    [s*.4,.22,-.835,.109,.113,l.glass],
    [s*.263,.194,.157,.117,.124,dye(l.shell,3)],
    [s*.214,.112,.499,0,0,l.metal],
  ],4,BOTH);
}

function steelFleet(f:Form,l:Look):void {
  const {id}=l;
  const carrier=l.model==="carrier", fortress=id==="plasma_sea_fortress";
  const capital=id==="dreadnought_bb" || id==="railgun_cruiser" || fortress;
  const trawler=id==="auto_harvester_ship";
  const z=carrier?1.891:capital?1.679:trawler?1.081:1.358;
  const w=carrier?.52:fortress?.646:capital?.454:trawler?.413:.343;
  const top=fortress?.694:.433;
  hull(f,l,w,z,top,l.period>13 ? l.metal : 0x59626a);
  if(carrier) {
    const drone=l.id==="drone_carrier", modern=l.id==="supercarrier";
    f.block(0,top+.04,0,1.182,.111,z*2.007,drone?0xa39b86:modern?0x4d535f:0x63686f,1.084);
    if(modern) f.block(-.323,top+.095,-.507,.773,.084,2.466,0x6f787d);
    if(drone) for(const s of SIDES) f.block(s*.581,top-.067,.041,.141,.115,z*1.738,l.glass);
    conningTower(f,l,.394,top+.08,-.296,.151);
    for(const s of SIDES) f.block(-.151+s*.246,top+.104,.06,.041,.014,z*1.871,dye(l.metal,4));
    // The forward deck cradle advances on the existing launch cue.
    for(let i=f.close?-1:1;i<2;i++) {
      if(i===1) f.pose=[0,-.031,.212];
      const zz=i*.728;
      const h=top+(modern?.154:.117);
      if(drone) {
        f.loft("y",[[-.15,h,zz,.334,.313,l.glass],[-.15,h+.026,zz,.245,.236,l.lining]],6);
      } else {
        f.panel([[-.151,h,zz+.284],[.116,h,zz-.179],[-.419,h,zz-.179]],tint(l.metal,1.202));
        f.shaft([-.151,h+.022,zz-.193],[-.151,h+.023,zz+.295],.045,BRIDGE,0,l.metal,4);
      }
    }
  } else {
    conningTower(f,l,0,top,-.096,w*.742);
    if(trawler) {
      for(const s of SIDES) {
        const crane=f.mark;f.shaft([s*.309,.396,-.641],[s*.611,1.034,-.747],.052,l.metal);f.rigMotion(crane,.396,-.641,94);
        f.shaft([s*.326,.448,.382],[s*.326,.435,.812],.133,dye(l.lining,4),.13,l.metal,6);
      }
      return;
    }
    for(const s of SIDES) {
      const count=capital && f.close?2:1;
      for(let i=0;i<count;i++) {
        const zz=s*z*(.633-i*.235);
        const y=top+.089+i*.132;
        f.block(0,y,zz,w,.211,.279,dye(l.shell,4),.833);
        barrel(f,l,0,y+.048,zz,f.close?.043:.069,.586*s,.083);
      }
    }
    if(id==="missile_destroyer" || id==="orbital_corvette") {
      for(const s of SIDES) f.block(s*.167,top+.209,-.531,.251,.307,.325,id==="orbital_corvette"?l.glass:BRIDGE,.79);
    }
    if(fortress) for(const s of SIDES) {
      f.block(s*.516,.536,.144,.279,.82,.767,l.shell,.758);
      f.block(s*.552,.751,.153,.301,.058,.713,l.glass);
    }
  }
}

export function fleet(f:Form,l:Look):void {
  const start=f.mark;
  f.pose=hullMotion(l);
  f.surface=l.period<9?Surface.Timber:Surface.Alloy;
  if(l.model==="raft") raft(f,l);
  else if(l.model==="sail") galleys(f,l);
  else if(l.model==="steamer") steam(f,l);
  else if(l.model==="sub") submarine(f,l);
  else steelFleet(f,l);
  f.floatFrom(start,SWELL);
}
