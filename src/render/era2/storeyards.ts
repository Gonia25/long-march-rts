import { Masonry, Motion, S, TAU, brass, iron, oak, steel, team, type Paint } from "./masonry";
import { hall, periods, portal, sides } from "./periods";

const clay:Paint=[S.Concrete,0xa85533];
const meal:Paint=[S.Canvas,0xffdb87];
const woodcut:Paint=[S.Wood,0xffd093];
const seed:Paint=[S.Thatch,0xe3aa4d];
const wheat:Paint=[S.Weave,0xffcf5a];
const green:Paint=[S.Weave,0x71af48];
const water:Paint=[S.Pool,0x9de0ef];
const rack:readonly Paint[]=[
  [S.Canvas,0xe16944], [S.Metal,0x4d9aba], woodcut,
  S.Fieldstone, [S.Metal,0xffca36], [S.Metal,0xe67136],
];

/** Wind-swept ridges hide the soil under a full crop. Sparse tips break
 * their outlines without an alpha-tested layer or individual plant meshes. */
export function cropRow(m:Masonry,x:number,y:number,z:number,w:number,h:number,d:number,crop:Paint,i:number):void {
  const l=x-w*.5,r=x+w*.5,b=z-d*.5,f=z+d*.5;
  const tip=x+.16*w*Math.sin(i*1.72);
  const a:[number,number,number]=[tip,y+h,f-.041];
  const c:[number,number,number]=[x-.137*w,y+h*.89,b+.036];
  m.face([l,y,f],a,c,[l,y,b],crop);
  m.face(a,[r,y,f],[r,y,b],c,crop);
  m.face([l,y,f],[r,y,f],a,undefined,crop);
  m.face([r,y,b],[l,y,b],c,undefined,crop);
  const n=m.fine?(w<.192?6:11):4;
  for(let k=0;k<n;k++){
    const Z=b+(k+.5)*d/n,lean=.33*w*Math.sin(i*7.9+k*2.7);
    const height=y+h*(1.159+.218*Math.sin(k*21.37+i));
    m.face([x-w*.437,y+h*.314,Z],[x+w*.452,y+h*.411,Z],
      [x+lean,height,Z-.076],undefined,crop);
    if(m.fine && k%2===0)m.face([x+w*.341,y+h*.487,Z+.033],[x+w*.294,y+h*.412,Z-.067],
      [x+.577*w,height*.917,Z-.049],undefined,crop);
  }
}

export function depot(m:Masonry,a:number):void {
  const p=periods[a]!;
  m.block(0,.012,0,1.914,.143,1.842,p.frame,1.872,1.805,0,0,a<9?S.Wood:p.wall);
  hall(m,a,0,.139,-.407,1.758,.891,1.071);
  portal(m,a,-.157,.159,.128,.541,.672);
  // One colour per actual resource, in the same order as the icon rack.
  m.block(-.537,.152,.277,.723,.538,.219,p.frame);
  for(let i=0;i<6;i++){
    const x=-.748+(i%3)*.214,y=.206+Math.floor(i/3)*.242;
    if(m.fine)m.block(x,y,.398,.186,.188,.19,rack[i]!,.157,.18);
    else m.panel(x,y,.394,.174,.179,rack[i]!);
  }
  // The handcart gives way to a roller pallet and finally a light cradle.
  m.block(.438,.177,.531,.677,.186,.526,a<9?oak:steel,.687,.596);
  m.block(.424,.349,.517,.467,.298,.387,a<9?S.Wood:p.roof,.448,.373,0,0,a>=13?p.accent:p.frame);
  for(const s of sides){
    if(a<9){
      m.at(.446+s*.343,.276,.538,0,()=>{
        m.drum(0,0,0,.151,.078,p.frame,.147,m.fine?7:4,iron);
      },0,-s*Math.PI/2);
    }else m.deck(.431+s*.271,.384,.491,.057,.824,a<13?S.Chevron:p.accent);
  }
  m.drape(.724,.991,.174,.31,.492);
  if(m.fine){
    // Only the cloth awning flutters. Later loading bays have a fixed
    // overhang and a moving band of light around the resource drawers.
    if(a<9)m.move(Motion.Breeze,()=>m.panel(-.479,.694,.591,.913,.213,S.Canvas,.833,-.473));
    else{
      m.panel(-.496,.694,.591,.913,.213,p.roof,.833,-.473);
      m.panel(-.496,.628,.593,.913,.072,a<13?S.Chevron:p.accent);
    }
    for(const s of sides)m.block(-.498+s*.362,.145,.538,.044,.595,.041,p.frame);
    m.deck(-.416,.164,.731,.931,.211,a<9?oak:S.Chevron);
  }
}

export function grain(m:Masonry,a:number):void {
  const p=periods[a]!;
  const n=m.fine?10:6;
  m.block(0,.009,0,1.848,.158,1.813,p.wall);
  for(const s of sides){
    const x=.429*s,z=s<0?-.304:-.191;
    const h=(a<9?1.19:a<13?1.407+(a-9)*.117:1.746+(a-13)*.071)+(s===1?.236:0);
    const r=a===3?.439:.413;
    const shell=a<4 ? S.Thatch:a<9?p.wall:a<13?S.Tin:p.pane;
    m.drum(x,.14,z,r,h,shell,r*.924,a===3?5:n,false);
    m.drum(x,h-.026,z,r,.176,team(p.frame,.58),r*1.04,n,false);
    if(a<9){
      const rise=a===2?.486:a===3?.096:a===4?.283:a===5?.414:a===6?.681:a===7?.512:.343;
      m.drum(x,h+.135,z,.472,rise,p.roof,a===3?.32:.044,n,p.frame);
      if(a>5)m.block(x,h+rise+.12,z,.051,.23,.041,brass,0,0);
    }else if(a<13){
      m.drum(x,h+.14,z,.449,a===11?.133:.305,p.roof,a===12?.096:a===9?.051:.223,n,p.frame);
      if(m.fine)m.drum(x,h*.513,z,.422,.11,p.frame,.422,n,false);
    }else{
      m.drum(x,h+.148,z,.443,a===14?.359:.245,p.roof,.316,n,p.accent);
      m.halo(x,h+.459,z,.34,.06,p.accent,n);
      if(m.fine)for(const d of sides)m.block(x+d*.302,.162,z+.254,.074,h,.077,p.frame,.049,.043,-d*.058,.066);
      if(a>=16)m.block(x,h+.389,z,.297,.267+(a-16)*.179,.22,p.roof,.052,.043,0,0,p.accent);
    }
    if(m.fine)m.panel(x,.38,z+.417,.117,.562,seed,.116,-.021);
  }
  // Sloped, grain-filled delivery chute. The fill rests until a real drop.
  m.block(0,.147,.297,.854,.768,.337,p.frame,.729,.283);
  m.block(0,.134,.747,.683,.228,.416,p.wall,.713,.421,0,0,seed);
  m.panel(0,.359,.789,.43,.513,seed,.269,-.333);
  for(const s of sides)m.bar([s*.214,.364,.79],[s*.139,.882,.436],.067,p.frame);
  m.drape(.524,1.29,.226,.313,.536);
  if(m.fine){
    m.drum(-.638,.164,.547,.188,.297,meal,.127,6);
    m.drum(-.682,.16,.778,.131,.167,meal,.088,6);
    m.drum(.589,.17,.673,.163,.349,meal,.089,6);
    m.panel(0,.905,.643,1.019,.146,a<4?S.Thatch:p.roof,1.017,-.446);
  }
}

export function timber(m:Masonry,a:number):void {
  const p=periods[a]!;
  m.block(0,.006,-.089,1.873,.164,1.601,p.wall,1.825,1.577,0,0,a<9?oak:steel);
  hall(m,a,0,.17,-.432,1.809,.765,.873);
  portal(m,a,.122,.167,-.021,.952,.609);
  // Cut ends face the public path. A second layer is stacked in the gap.
  const row:readonly [number,number][]=[[-.752,.303],[-.466,.303],[-.181,.303],[-.607,.546],[-.32,.546]];
  for(const [x,y] of row)m.at(x,y,.166,0,()=>{
    m.drum(0,0,0,.142,.66+.053*Math.sin(x*11.),oak,.138,m.fine?7:4,woodcut);
  },Math.PI/2);
  if(m.fine)for(const z of [.29,.647])m.block(-.467,.621,z,.688,.046,.054,a<9?S.Canvas:iron);
  m.block(.481,.141,.466,.666,.422,.616,p.frame,.601,.623,0,0,a<9?S.Wood:p.roof);
  m.deck(.464,.578,.457,.183,.621,a<9?woodcut:p.accent);
  if(a<9){
    for(const x of [.224,.714])m.bar([x,.184,.582],[x,1.037,.582],.062,p.frame,.067);
    m.block(.468,.969,.582,.583,.078,.069,p.frame);
    m.panel(.456,.539,.583,.057,.434,steel);
  }else if(a<13){
    m.at(.486,.591,.559,0,()=>m.drum(0,0,0,.229,.052,steel,.222,m.fine?9:6,S.Turbine),Math.PI/2);
    m.deck(.476,.585,.349,.479,.173,S.Chevron);
  }else {
    m.block(.729,.531,.305,.123,.427,.214,p.roof,.097,.192,-.138,.061,p.accent);
    m.block(.437,.887,.378,.451,.114,.267,p.frame);
    m.panel(.449,.662,.488,.177,.213,p.accent,.116,-.03);
  }
  m.drape(-.686,.974,.074,.29,.496);
}

export function irrigated(m:Masonry,a:number):void {
  const p=periods[a]!;
  m.block(0,.008,0,1.943,.097,1.949,[S.Wood,0x633f32]);
  const count=a<=3?4:5;
  for(let i=0;i<count;i++){
    const step=1.793/count,x=(i+.5)*step-.897;
    m.deck(x-step*.393,.119,0,.073,1.761,water);
    const h=.173+.07*Math.sin(i*7)+a*.021;
    cropRow(m,x,.098,-.052,step*.727,h,1.534,(i+a)%3?wheat:green,i+a);
  }
  m.block(0,.082,-.85,1.886,.112,.156,p.frame);
  m.deck(0,.203,-.852,1.832,.085,water);
  // Scarecrow and wind-shifted sleeves, no counterfeit gather animation.
  m.block(-.511,.109,-.536,.062,.938,.075,oak);
  m.block(-.516,.651,-.536,.061,.071,.541,p.frame);
  m.block(-.514,.812,-.534,.203,.212,.211,meal,.168,.184);
  m.drum(-.514,1.015,-.534,.207,.158,a<5?seed:p.roof,.067,6);
  m.banner(-.512,.773,-.412,.348,.371);
  if(a>=4){
    m.block(.578,.104,-.63,.457,.638,.496,p.wall,.326,.383);
    m.roof(.578,.742,-.63,.591,.274,.608,p.roof,p.frame);
    m.at(.578,.491,-.383,0,()=>m.drum(0,0,0,.234,.057,oak,.214,m.fine?9:5,S.Turbine),Math.PI/2);
  }
  if(a===3 || a===5 || a===7)m.block(.637,.13,.667,.283,.316,.291,clay,.34,.327,0,0,water);
  if(a===6 || a===8)m.block(.651,.136,.627,.383,.442,.363,p.wall,.363,.343,0,0,seed);
}

export function fountain(m:Masonry,a:number):void {
  const p=periods[a]!,n=m.fine?12:7;
  m.drum(0,0,0,.912,.248,p.wall,.849,n,water);
  m.drum(0,.236,0,.888,.072,team(p.frame,.38),.884,n,false);
  m.halo(0,.312,0,.819,.124,p.frame,n);
  const height=a<9?1.164:a<13?1.374+(a-9)*.115:1.664+(a-13)*.112;
  m.drum(0,.19,-.133,.347,height,p.wall,.18,n,p.roof);
  if(a<9){
    m.drum(0,.893,-.133,.267,.158,p.frame,.524,n,water);
    if(a===3 || a===4)m.block(0,1.139,-.128,.311,.526,.308,p.wall,.079,.075,0,0,brass);
    if(a===5 || a===8)m.dome(0,1.32,-.133,.334,.343,p.roof,7);
    if(a===6 || a===7)m.roof(0,1.395,-.132,1.038,.612,1.127,p.roof,p.frame,.459);
    const count=a===3?2:a<6?3:a===6?4:a===7?5:6;
    for(let i=0;i<count;i++)m.at(0,0,-.133,TAU*i/count,()=>{
      m.panel(0,.242,.663,.187,.812,S.Cascade,.127,-.159);
    });
  }else if(a<13){
    m.drum(0,height+.146,-.133,.31,.317,p.roof,a===9?.079:a===11?.312:.214,n,p.frame);
    for(const s of sides){
      m.bar([s*.451,.308,-.108],[s*.451,height*.657+.29,-.108],.109,p.frame,.142);
      m.bar([s*.451,height*.657+.289,-.108],[0,height*.657+.369,-.108],.115,p.frame);
    }
    m.at(0,.646,.176,0,()=>m.drum(0,0,0,.308,.112,p.frame,.277,n,S.Turbine),Math.PI/2);
    m.panel(0,.236,.633,.253,.393,S.Cascade,.146,-.34);
  }else{
    m.move(Motion.Orbit,()=>{
      const streams=a===13?2:a<16?3:a===18?5:4;
      for(let i=0;i<streams;i++)m.at(0,0,0,TAU*i/streams,()=>{
        m.panel(0,.249,.623,.118,height-.21,p.accent,.061,-.237);
        m.block(0,.342,.649,.097,.37,.11,p.roof,.074,.079,0,-.093,p.accent);
      });
    });
    m.halo(0,height+.11,-.062,.45,.129,p.accent,n);
    m.drum(0,height+.132,-.133,.277,.133,p.frame,.239,n,water);
    if(a>=16)m.dome(0,height+.249,-.133,.232,.268+(a-16)*.19,S.Orb,7);
  }
  m.banner(.316,.572,.742,.254,.369);
  if(m.fine){
    m.drum(-.579,.052,.609,.129,.287,clay,.148,7,water);
    m.drum(-.361,.038,.789,.098,.237,clay,.121,6,water);
  }
}
