import { Surface } from "./surfaces";
import { equipment } from "./equipment";
import { BREATHE, BOTH, Form, OPEN, REST, SIDES, TOP, dye, tint, type Motion, type Section } from "./form";
import type { Costume, Look } from "./wardrobe";

const MANE=0x382219, HIDE=0x865139, BRIDLE=0x57331f;
const CANTER:Motion=[0,.065,0];

function quadruped(f:Form,skin:number,hound=false,ox=false):void {
  f.surface=Surface.Pelt;
  const full=f.close && !ox && !hound;
  const n=full?6:4;
  f.pose=CANTER;
  if(!full) {
    const top=hound?1.13:1.278;
    const small=f.close && hound;
    f.loft("z",[[0,.759,-.664,.211,.217,skin],[0,.789,.446,.241,.269,tint(skin,1.114)]],f.close?6:4,BOTH);
    f.loft("y",[[0,.801,.337,.222,.237,skin],[0,top,.619,.127,.158,dye(skin,1)]],small?5:3);
    f.loft("z",[[0,top-.013,.553,.189,.201,skin],
      [0,top-.1,.974,small?.081:.113,small?.067:.104,small?MANE:tint(skin,.708)]],f.close?5:3,TOP);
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
    if(f.close && ox) for(const s of SIDES) {
      f.shaft([s*.096,1.386,.722],[s*.359,1.574,.864],.057,0x99764e,0,0xe1ce9f);
    }
    if(f.close || hound) f.shaft([0,.934,-.57],[0,hound?1.131:.22,-.895],.089,MANE,0,MANE,3,OPEN);
    return;
  }
  f.loft("z",[
    [0,.797,-.704,.167,.205,tint(skin,.68)],
    [0,.758,-.327,.262,.284,skin],
    [0,.811,.426,.245,.283,tint(skin,1.18)],
    [0,.872,.576,.142,.17,tint(skin,.8)],
  ],n,BOTH);
  f.loft("y",[
    [0,.784,.39,.223,.221,skin],
    [0,1.253,.59,.136,.169,tint(skin,1.07)],
  ],n);
  f.loft("z",[
    [0,1.278,.559,.152,.156,skin],
    [0,1.302,.753,.151,.163,tint(skin,1.08)],
    [0,1.115,1.034,.104,.078,tint(skin,.59)],
  ],6,TOP);
  // The nearer and farther legs follow different halves of the gait.
  for (const s of SIDES) for(const end of SIDES) {
    const dir=s*end;
    const step:Motion=[dir*.283,.134,0];
    const joint:Motion=[dir*.147,.079,0];
    const leg:Section[]=[[s*.166,.027,end*.48+dir*.105,.058,.068,MANE,step]];
    leg.push([s*.174,.354,end*.48-.038+dir*.055,.069,.072,tint(skin,.69),joint]);
    leg.push([s*.149,.773,end*.407,.106,.144,skin,CANTER]);
    f.loft("y",leg,3,OPEN);
  }
  f.shaft([0,.945,-.59],[0,.223,-.91],.076,MANE,.053,tint(MANE,1.28),3);
  for(const s of SIDES) {
    f.shaft([s*.103,1.39,.643],[s*.13,1.535,.632],.061,MANE,0,MANE);
    f.shaft([s*.125,1.254,.859],[s*.24,.967,.308],.018,dye(BRIDLE,2),.019,dye(BRIDLE,2),3,OPEN);
    // A raised cheek piece under the brow and a dark muzzle.
    f.shaft([s*.126,1.314,.764],[s*.104,1.169,.947],.021,MANE,.018,BRIDLE,3,OPEN);
    f.shaft([s*.099,1.341,.8],[s*.147,1.342,.78],.029,MANE,.017,0x17130e,3,TOP);
  }
  f.loft("z",[[0,1.196,.884,.137,.133,dye(BRIDLE,3)],[0,1.161,.926,.13,.12,dye(BRIDLE,3)]],4,OPEN,Surface.Gaiter);
  f.shaft([0,.974,.226],[0,1.372,.509],.106,MANE,.072,tint(MANE,1.22),3,TOP);
}

export function hound(f:Form,l:Look):void {
  const start=f.mark;
  quadruped(f,0xae7449,true);
  f.shaft([0,.93,.438],[0,1.038,.51],.246,dye(l.cloth,4),.234,l.trim,5,OPEN);
  f.fit(start,.409,.496,0,-.108,.401,.435);
  f.houndFrom(start);
  f.pose=REST;
}

export function draughtOx(f:Form,x:number):void {
  const start=f.mark;
  quadruped(f,0xb59b74,false,true);
  f.fit(start,.621,x,0,.647,.707,.632);
  f.pose=REST;
}

export function mountedRole(id:string):Costume {
  if(id.startsWith("hero_")) return "leader";
  if(id==="horse_archer") return "bow";
  if(id==="dragoon") return "longarm";
  return id==="cuirassier"?"blade":"spear";
}

/** The mounted torso shares the actual weapon and grip sockets. At combat
 * distance the hanging blanket replaces the hidden leg and saddle pieces. */
export function cavalry(f:Form,l:Look):void {
  const {id}=l;
  const hero=id.startsWith("hero_");
  const cloth=dye(l.cloth,4);
  const armored=id==="cataphract" || id==="bastion_knight" || id==="cuirassier";
  const horse=hero ? 0x9e8264 : armored ? 0x5d4133 : id==="merc_desert_raider" ? 0xbf9062 : HIDE;
  quadruped(f,horse);
  f.surface=Surface.Mantle;
  f.loft("y",[
    [0,.542,-.156,.273,.469,dye(l.cloth,4)],
    [0,.927,-.121,.297,.421,cloth],
    [0,1.079,-.092,.205,.333,dye(BRIDLE,3)],
  ],4);
  const saddle=f.mark;
  f.surface=armored?Surface.Scale:Surface.Tunic;
  f.loft("y",[
    [0,.713,-.017,.211,.172,dye(0x50382a,2)],
    [0,1.228,.019,.243,.148,dye(armored?l.shell:l.cloth,2)],
    [0,1.319,.033,.134,.108,hero?l.trim:l.metal],
  ],f.close?5:4);
  const desert=id==="merc_desert_raider", hat=id==="dragoon" || id==="hero_a8";
  f.loft("y",[
    [0,1.267,.079,.103,.102,desert ? 0x73513a : 0xb97947],
    [0,1.495,.058,.14,.157,0xc38c60],
  ],f.close?6:4,OPEN,Surface.Face);
  const cap=armored?l.shell:desert?0xd8bf94:hero || hat?l.cloth:MANE;
  f.loft("y",[
    [0,1.451,.049,hat?.205:.157,.177,armored?l.metal:desert?l.trim:tint(cap,.69)],
    [0,1.569,.046,.15,.139,cap],
    [0,desert?1.726:1.644,.023,0,0,tint(cap,1.196)],
  ],f.close?6:4,OPEN,armored || hero?Surface.Helmet:Surface.Pelt);
  const grips=equipment(f,l,mountedRole(id),true);
  f.surface=Surface.Gaiter;
  for(const s of SIDES) {
    f.pose=BREATHE;const arm=f.mark;
    f.shaft([s*.202,1.225,.043],s===1?grips.left:grips.right,.097,dye(armored?l.metal:l.cloth,3),.057,dye(BRIDLE,1),f.close?4:3,TOP,grips.motion);
    const mode=s===1?grips.leftMode:grips.rightMode;if(mode)f.articulate(arm,mode,1.225,.043);
    if(f.close) {
      f.loft("y",[
        [s*.361,.167,.121,.072,.105,MANE],
        [s*.393,.578,.206,.103,.103,armored?l.shell:BRIDLE],
        [s*.166,.823,-.012,.111,.116,tint(l.lining,1.24)],
      ],3,OPEN);
    }
  }
  if(armored || hero) {
    f.loft("z",[
      [0,1.496,-.49,0,0,tint(l.cloth,.57)],
      [0,1.692,-.072,.064,.121,cloth],
      [0,1.638,.117,.041,.055,l.trim],
    ],3);
  }
  if(f.close && hero) {
    f.loft("y",[
      [0,1.517,.067,.169,.156,l.trim],
      [0,1.664,.037,id==="hero_a8"?.257:.142,.111,id==="hero_a8"?l.cloth:l.trim],
    ],6);
  }
  if(hero || armored) f.fabric([[-.241,1.224,-.082],[.261,1.224,-.082],[.27,.678,-.706],[-.343,.626,-.754]],cloth);
  f.fit(saddle,.797,0,.489,-.103);
  f.pose=REST;
}
