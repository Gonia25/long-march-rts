import { coiffure, profile } from "./profiles";
import { Surface } from "./surfaces";
import { equipment } from "./equipment";
import { badge, embroidery, mantle, streamer } from "./mantles";
import { arc, plume, regalia } from "./regalia";
import { BREATHE, BOTH, Form, OPEN, REST, SIDES, TOP, dye, tint, type Motion, type Point, type Section } from "./form";
import type { Costume, Look } from "./wardrobe";

const MANE=0x382219, HIDE=0x865139, BRIDLE=0x57331f;
const CANTER:Motion=[0,.065,0];

function quadruped(f:Form,skin:number,hound=false,ox=false,horse?:Look):void {
  f.surface=Surface.Pelt;
  const full=f.close && !ox && !hound;
  f.pose=CANTER;
  if(!full) {
    const top=hound?1.13:ox?1.318:1.325;
    const small=f.close && hound;
    if(ox) {
      f.loft("z",[[0,.748,-.657,.24,.254,tint(skin,.77)],
        [0,.792,.358,.292,.307,tint(skin,1.31)]],f.close?6:4,BOTH);
    } else if(!horse)f.loft("z",[[0,.759,-.664,.211,.217,0x5c4235],
      [0,.789,.446,.241,.269,0xe4c49b]],f.close?6:4,BOTH);
    f.loft("y",[[0,.801,.337,ox?.299:.222,.237,skin],[0,top,.619,ox?.166:.127,.158,dye(skin,1)]],small?5:3);
    const head=f.mark;
    if(ox && f.close) {
      f.loft("z",[[0,top-.043,.515,.215,.223,skin],
        [0,top-.026,.807,.204,.236,tint(skin,1.356)],
        [0,top-.24,1.037,.15,.117,0x211c22]],5,TOP);
      // An ivory forehead blaze contrasts with the dark velvet muzzle.
      f.surface=Surface.Pelt;
      f.panel([[0,top-.094,1.025],[.078,top+.211,.786],[-.078,top+.211,.786]],0xffdfae);
      for(const s of SIDES) {
        f.shaft([s*.133,1.393,.682],[s*.353,1.676,.823],.082,0xb79a66,0,0xffedc4,3,OPEN);
        f.fabric([[s*.171,1.365,.824],[s*.129,1.356,.912],[s*.164,1.312,.86]],0x110e13);
      }
    } else f.loft("z",[[0,top-.013,.553,.189,.201,skin],
      [0,top-.1,.974,small?.081:.113,small?.067:.104,small?MANE:tint(skin,.708)]],f.close?5:3,TOP);
    if(!hound)f.glance(head,0,.596);
    if(small) for(const s of SIDES) {
      f.shaft([s*.093,1.171,.632],[s*.142,1.486,.546],.084,skin,0,MANE);
    }
    for(const s of SIDES) for(const end of SIDES) {
      const dir=s*end;
      f.loft("y",[
        [s*.183,.024,end*.49+dir*.09,0,0,MANE,[dir*.284,.131,0]],
        [s*.152,.724,end*.431,.11,.144,skin,CANTER],
      ],3,OPEN);
    }
    if(f.close || hound) f.shaft([0,.934,-.57],[0,hound?1.131:.22,-.895],.089,MANE,0,MANE,3,OPEN);
    if(horse){
      const tail=f.mark;
      f.fabric([[-.063,.907,-.584],[.074,.89,-.62],[.026,.109,-.983]],MANE);
      f.drape(tail,.9,.79,"plume");
    }
    return;
  }
  const grey=horse?.id==="hero_a5";
  const mane=grey?0xc6b494:horse?.id==="merc_desert_raider"?0x764331:0x2d1f1b;
  // The saddlecloth already shapes the haunches. Carry the body into
  // the neck and close only the outward rump, under the tail.
  f.loft("z",[[0,.787,-.699,.226,.261,tint(skin,.83)],
    [0,.811,.434,.265,.304,tint(skin,1.109)]],5,BOTH & ~TOP);
  const barding=horse?.id==="cataphract" || horse?.id==="bastion_knight";
  f.surface=barding?Surface.Scale:Surface.Pelt;
  const neck=barding?horse.shell:skin;
  f.loft("y",[
    [0,.784,.391,.266,.239,neck],
    [0,1.188,.538,.189,.173,tint(neck,1.216)],
    [0,1.34,.621,.156,.162,tint(neck,1.115)],
  ],5,OPEN);
  f.surface=Surface.Pelt;
  const poll=f.mark;
  f.loft("z",[
    [0,1.326,.538,.156,.161,skin],
    [0,1.31,.794,.171,.172,tint(skin,1.148)],
    [0,1.111,1.037,.127,.117,tint(skin,.792)],
    [0,1.052,1.121,.117,.086,tint(skin,grey?.273:.403)],
  ],5,TOP);
  f.glance(poll,0,.616);
  // Bent hocks and knees alternate in diagonal pairs. The dark hoof is
  // weighted to the foot, the decorated stocking to the moving joint.
  for(const s of SIDES)for(const end of SIDES) {
    const dir=s*end;
    const step:Motion=[dir*.283,.134,0];
    const joint:Motion=[dir*.147,.079,0];
    const stocking=horse?.id==="scout_rider" && end>0?0x3aa89b :
      grey || horse?.id==="hero_a8"?0xe4d8c0:tint(skin,.69);
    const leg:Section[]=[
      [s*.182,.023,end*.495+.049+dir*.114,.094,.111,0x201c1b,step],
      [s*.179,.119,end*.495-.005+dir*.114,.06,.065,0x322827,step],
      [s*.184,.379,end*.53-.039+dir*.047,.067,.067,stocking,joint],
      [s*.154,.807,end*.402,.153,.177,skin,CANTER],
    ];
    f.loft("y",leg,3,OPEN);
  }
  const tail=f.mark;
  f.loft("y",[[.061,.177,-.969,0,0,tint(mane,.78)],[.035,.436,-.937,.077,.111,mane],
    [0,.982,-.607,.084,.093,tint(mane,1.23)]],3,OPEN);
  f.drape(tail,.976,.791,"plume");
  const bridle=f.mark;
  for(const s of SIDES) {
    f.shaft([s*.092,1.405,.636],[s*.14,1.589,.599],.061,mane,0,mane,3,OPEN);
    // Reins, dark eyes and a raised nose strap, visible at grazing angles.
    f.surface=Surface.Grain;
    f.panel([[s*.136,1.236,.897],[s*.115,1.203,.922],
      [s*.173,1.122,.202],[s*.176,1.141,.186]],dye(BRIDLE,2),s<0);
    f.panel([[s*.178,1.298,.768],[s*.161,1.323,.856],[s*.174,1.371,.769]],0x1b1416,s>0);
  }
  f.loft("z",[[0,1.217,.901,.169,.164,dye(BRIDLE,3)],[0,1.173,.954,.159,.147,dye(BRIDLE,3)]],5,OPEN,Surface.Gaiter);
  f.glance(bridle,0,.616);
  f.surface=Surface.Pelt;
  const hair=f.mark;
  f.bend([[[0,.95,.202],.109,mane],[[0,1.334,.435],.085,tint(mane,1.339)],
    [[0,1.427,.659],.081,mane]],3);
  f.drape(hair,1.425,.451,"plume");
}

export function hound(f:Form,l:Look):void {
  const start=f.mark;
  quadruped(f,0xae7449,true);
  f.shaft([0,.925,.421],[0,1.061,.516],.268,dye(l.cloth,4),.231,0xffbd3f,5,OPEN);
  if(f.close){
    f.surface=Surface.Pelt;
    f.loft("z",[[0,.858,-.577,.172,.143,0x393136],[0,.901,.217,.227,.164,0x523c30]],5,OPEN);
    f.shaft([0,.817,.581],[0,.941,.696],.136,0xe6c59c,.11,0xf6e6c6,4,TOP);
    badge(f,[0,.929,.727],.097,0xfec749,0xfef1cc,Surface.Knot);
  }
  f.fit(start,.409,.496,0,-.108,.401,.435);
  f.houndFrom(start);
  f.pose=REST;
}

export function draughtOx(f:Form,x:number):void {
  const start=f.mark;
  quadruped(f,x<0?0x91502e:0x684239,false,true);
  f.fit(start,.621,x,0,.647,.707,.632);
  f.pose=REST;
}

export function mountedRole(id:string):Costume {
  if(id.startsWith("hero_")) return "leader";
  if(id==="horse_archer") return "bow";
  if(id==="dragoon") return "longarm";
  return id==="cuirassier"?"blade":"spear";
}

function caparison(f:Form,l:Look):void {
  const {id}=l;
  const scale=id==="cataphract", herald=id==="bastion_knight";
  const cloth=dye(l.cloth,4);
  const gold=l.trim;
  const ornate=scale || herald || id.startsWith("hero_");
  const y=ornate?.446:.655;
  f.pose=CANTER;
  f.surface=scale?Surface.Scale:id==="horse_archer"?Surface.Sun:embroidery(l);
  const blanket=f.mark;
  if(f.close) {
    // The saddlecloth follows the curve of the haunches. Its coloured
    // borders stop just clear of the legs at the top of a gallop.
    for(const s of SIDES) {
      f.surface=scale?Surface.Scale:id==="horse_archer"?Surface.Sun:embroidery(l);
      const trim=scale?0xe9a94f:gold;
      const front=scale?.466:.419;
      const color=scale?0xd39b59:herald?0x33578c:l.cloth;
      const skirt:Point=[s*.29,y+.023,-.672];
      const chest:Point=[s*.278,y+.112,front];
      const panel:[Point,Point,number,number][]=[
        [skirt,chest,trim,trim],
        [[s*.332,.799,-.719],[s*.29,.871,front+.037],color,tint(color,.856)],
        [[s*.134,1.081,-.493],[s*.159,1.093,.313],cloth,cloth],
      ];
      if(s>0)panel.reverse();
      f.ribbon(panel,false);
      if(herald || scale) {
        f.surface=herald?Surface.Knot:Surface.Scale;
        for(let i=0;i<3;i++) {
          const z=-.662+i*.36, height=y+.045+i*.026;
          f.panel([[s*.293,height,z],[s*.279,height-.141,z+.18],[s*.29,height+.029,z+.36]],i===1?cloth:l.trim,s>0);
        }
      }
      f.surface=Surface.Mantle;
      f.panel([[s*.234,.998,.199],[s*.283,.94,.331],[s*.071,.672,.648],[s*.028,.759,.649]],cloth,s<0);
    }
    f.surface=Surface.Gaiter;
    // Saddletop. Its skirts and flaps are already the two outer
    // saddlecloth panels above, fitted around the flanks.
    if(!scale && !herald)f.panel([[-.199,1.079,.176],[.199,1.079,.176],[.186,1.064,-.402],[-.186,1.064,-.402]],dye(BRIDLE,1));
  } else {
    // Body and covering have a common contour at this tier. A single
    // continuous loft joins the skirt, breast and saddle ridges.
    f.loft("y",[[0,y,-.111,.281,.523,ornate?gold:BRIDLE],
      [0,.849,-.104,.293,.576,cloth],
      [0,1.059,-.112,.235,.432,scale?l.trim:dye(l.cloth,2)]],4,BOTH);
  }
  f.drape(blanket,1.066,1.066-y);
  if(id==="scout_rider")streamer(f,[-.193,1.092,-.414],.803,.107,0x1ac7b2,0xf3cb72,-.15);
  if(id==="dragoon") {
    streamer(f,[.19,1.047,-.366],.622,.166,0xb4213d,0xf2deb1,.149,Surface.Palmette);
    if(f.close)f.shaft([-.298,1.08,-.47],[.259,1.133,-.47],.09,0x917456,.11,l.trim,5);
  }
  if(id==="merc_desert_raider" || id==="hero_a5" || id==="hero_a8"){
    if(f.close)badge(f,[0,.841,.656],.119,l.trim,l.metal,Surface.Sun);
  }
  const chanfron=f.mark;
  if(scale || herald) {
    if(scale) {
      arc(f,[0,1.624,.855],.247,.233,.08,2.266,7.166,0xffcf53,f.close?5:3,-.041);
      if(f.close)arc(f,[0,1.591,.897],.152,.136,.047,2.416,7.002,0xfff0b2,4,-.038,true);
    } else {
      f.shaft([0,1.352,.741],[0,1.738,.714],.104,l.metal,0,gold,4,OPEN);
    }
  }
  if(f.close && (ornate || id==="horse_archer" || id==="merc_desert_raider")){
    f.surface=id==="horse_archer"?Surface.Sun:embroidery(l);
    const enamel=scale?0x7d1b25:id==="hero_a5"?0x9b2226:cloth;
    f.ribbon([[[-.033,1.224,1.063],[.033,1.224,1.063],gold,gold],
      [[-.135,1.417,.883],[.135,1.417,.883],enamel,enamel],
      [[-.089,1.511,.685],[.089,1.511,.685],gold,gold]],false);
  }
  f.glance(chanfron,0,.616);
}

/** The mounted torso shares the actual weapon and grip sockets. At combat
 * distance the hanging blanket replaces the hidden leg and saddle pieces. */
export function cavalry(f:Form,l:Look):void {
  const {id}=l;
  const hero=id.startsWith("hero_");
  const cloth=dye(l.cloth,4);
  const armored=id==="cataphract" || id==="bastion_knight" || id==="cuirassier";
  const desert=id==="merc_desert_raider", hat=id==="dragoon" || id==="hero_a8";
  const coat=id==="hero_a5"?0xf1dfc2:id==="hero_a6"?0x77412e:id==="hero_a8"?0x714431:
    id==="cataphract"?0x70412a:armored?0x4f342b:desert?0xd7b37d:id==="horse_archer"?0xa85835:HIDE;
  quadruped(f,coat,false,false,l);
  caparison(f,l);
  const saddle=f.mark;
  f.pose=BREATHE;
  f.surface=armored?Surface.Scale:Surface.Tunic;
  f.loft("y",[
    [0,.713,-.017,.225,.172,dye(0x50382a,2)],
    [0,1.228,.019,.265,.165,dye(armored?l.shell:l.cloth,2)],
    [0,1.319,.033,.146,.117,hero?l.trim:l.metal],
  ],f.close?5:3,OPEN);
  const gaze=f.mark;
  const face:Section[]=[
    [0,1.277,.102,.086,.093,desert?0x6a4830:0xb97947],
    [0,1.507,.062,.155,.171,0xd39872],
  ];
  if(f.close)face.splice(1,0,[0,1.368,.103,.138,.152,desert?0x97633f:0xbf8364]);
  if(f.close && hero)profile(f,l,id==="hero_a5"?0xba7046:id==="hero_a6"?0xd29163:0xd9a17c);
  else f.loft("y",face,f.close?6:3,OPEN,Surface.Face);
  if(hero)coiffure(f,l);
  const cap=armored?l.shell:desert?0xd8bf94:hero || hat?l.cloth:MANE;
  if(!hero)f.loft("y",[
    [0,1.451,.049,hat?.205:.157,.177,armored?l.metal:desert?l.trim:tint(cap,.69)],
    [0,1.569,.046,.15,.139,cap],
    [0,desert?1.726:1.644,.023,0,0,tint(cap,1.196)],
  ],f.close?6:4,OPEN,armored?Surface.Helmet:Surface.Pelt);
  else if(id!=="hero_a6")f.loft("y",[
    [0,1.452,.063,.149,.184,MANE],[0,1.621,.022,.121,.113,tint(MANE,1.25)],
  ],f.close?5:3,TOP,Surface.Pelt);
  f.glance(gaze);
  const grips=equipment(f,l,mountedRole(id),true);
  f.surface=Surface.Gaiter;
  for(const s of SIDES) {
    f.pose=BREATHE;
    const arm=f.mark;
    const hand=s===1?grips.left:grips.right;
    const sleeve=dye(armored?l.metal:l.cloth,3);
    if(f.close) {
      f.bend([[[s*.21,1.226,.044],.121,sleeve],[[s*.325,1.029,.107],.082,hero?l.trim:sleeve],
        [hand,.071,BRIDLE]],3);
    } else f.shaft([s*.21,1.225,.043],hand,.11,sleeve,.068,dye(BRIDLE,1),3,TOP,grips.motion);
    const mode=s===1?grips.leftMode:grips.rightMode;
    if(mode)f.articulate(arm,mode,1.225,.043);
    if(f.close) {
      f.loft("y",[
        [s*.393,.149,.153,.085,.116,MANE],
        [s*.432,.578,.214,.116,.103,armored?l.shell:BRIDLE],
        [s*.166,.823,-.012,.125,.129,tint(l.lining,1.24)],
      ],3,OPEN);
    }
  }
  if(hero){
    mantle(f,l,"leader",true);
    regalia(f,l);
  } else if(armored) {
    plume(f,id==="cuirassier"?0xf8e2c6:cloth,1.574,id==="cataphract"?.37:.25,id==="cuirassier"?.648:.416);
    if(id==="cuirassier")streamer(f,[.195,1.253,-.146],.649,.153,0xf0e3c2,l.trim);
    else {
      const cloak=f.mark;
      f.surface=Surface.Mantle;
      f.fabric([[-.242,1.219,-.08],[.26,1.219,-.09],[.377,.669,-.803],[-.388,.601,-.778]],cloth);
      f.drape(cloak,1.219,.62);
    }
    if(f.close)badge(f,[0,1.171,.216],.126,l.trim,l.metal,Surface.Knot);
  } else if(desert || id==="horse_archer") {
    streamer(f,[.17,desert?1.304:.906,-.102],.873,.164,desert?0xe4ae4f:0x9d293d,0xffe6c1,.389,Surface.Laurel);
  } else if(id==="scout_rider")streamer(f,[-.084,1.556,-.061],.397,.088,cloth,l.trim,-.212);
  f.fit(saddle,.797,0,.489,-.103);
  f.pose=REST;
}
