import { atlasHeroCape } from "./originalAtlasHeroTrim";
import { portraitCoat } from "./court";
import { coiffure, profile, seatHead } from "./profiles";
import { cut, sleeve } from "./anatomy";
import { CANTER, courser, huntingDog } from "./stock";
import { Surface } from "./surfaces";
import { equipment } from "./equipment";
import { badge, embroidery, mantle, streamer } from "./mantles";
import { arc, plume, regalia } from "./regalia";
import { BREATHE, BOTH, Form, OPEN, REST, SIDES, TOP, dye, tint, type Point, type Section } from "./form";
import type { Costume, Look } from "./wardrobe";

const MANE=0x382219, HIDE=0x865139, BRIDLE=0x57331f;

function quadruped(f:Form,skin:number,hound=false,ox=false,horse?:Look):void {
  f.surface=Surface.Pelt;
  f.pose=CANTER;
  if(f.close && horse)return courser(f,horse,skin);
  if(f.close && hound)return huntingDog(f,skin);
  const top=hound?1.13:ox?1.245:1.325;
  if(ox) {
    f.surface=Surface.Grain;
    if(f.close) {
      // Rounded rump, lowered back and the higher shoulder of the ox.
      // A darker folded hide and raised harness break the long flank.
      f.loft("z",[[0,.765,-.693,0,0,tint(skin,.662)],
        [0,.735,-.409,.322,.341,tint(skin,.928)],
        [0,.898,.308,.356,.409,tint(skin,1.22)]],5,TOP);
      for(const s of SIDES)f.panel([[s*.132,1.208,.297],[s*.351,.864,.317],
        [s*.236,1.057,.248]],0x51351e,s>0);
    } else f.loft("z",[[0,.754,-.657,.251,.311,tint(skin,.812)],
      [0,.889,.393,.332,.375,tint(skin,1.21)]],4,BOTH);
  } else if(!horse)f.loft("z",[[0,.759,-.664,.211,.217,0x5c4235],
    [0,.789,.446,.241,.269,0xe4c49b]],f.close?6:4,BOTH);
  f.loft("y",[[0,ox?.646:.801,ox?.282:.337,ox?.343:.222,ox?.367:.237,skin],
    [0,top,.619,ox?.236:.127,ox?.244:.158,dye(skin,1)]],3);
  const head=f.mark;
  if(ox && f.close) {
    f.loft("z",[[0,top-.065,.451,.266,.257,skin],
      [0,top+.019,.807,.244,.269,tint(skin,1.269)],
      [0,top-.181,1.047,.166,.148,0x352b28]],5,TOP);
    // An ivory forehead blaze contrasts with the dark velvet muzzle.
    f.surface=Surface.Grain;
    f.panel([[0,top-.009,1.039],[.076,top+.276,.796],[-.076,top+.276,.796]],0xffdfae);
    for(const s of SIDES) {
      f.shaft([s*.142,1.376,.668],[s*.417,1.584,.859],.084,0xb79a66,0,0xffedc4,3,OPEN);
      f.fabric([[s*.203,1.336,.816],[s*.157,1.313,.916],[s*.194,1.278,.863]],0x110e13);
    }
  } else f.loft("z",[[0,top-.013,.553,.189,.201,skin],
    [0,top-.1,.974,.113,.104,tint(skin,.708)]],f.close?5:3,TOP);
  if(!hound)f.glance(head,0,.596);
  for(const s of SIDES) for(const end of SIDES) {
    const dir=s*end;
    const foot=ox && f.close;
    f.loft("y",[
      [s*(ox?.206:.183),ox?-.039:.024,end*.49+dir*.09,foot?.084:0,foot?.099:0,MANE,[dir*.284,.131,0]],
      [s*(ox?.177:.152),ox?.824:.724,end*.431,ox?.158:.11,ox?.197:.144,skin,CANTER],
    ],3,OPEN);
  }
  if(f.close || hound) f.shaft([0,.934,-.57],[0,hound?1.131:.22,-.895],.089,MANE,0,MANE,3,OPEN);
  if(horse){
    const tail=f.mark;
    f.fabric([[-.063,.907,-.584],[.074,.89,-.62],[.026,.109,-.983]],MANE);
    f.drape(tail,.9,.79,"plume");
  }
}

export function hound(f:Form,l:Look):void {
  const start=f.mark;
  quadruped(f,0xae7449,true);
  f.shaft([0,.925,.421],[0,1.061,.516],.268,dye(l.cloth,4),.231,0xffbd3f,5,OPEN);
  if(f.close){
    badge(f,[0,.937,.729],.086,0xfec749,0xfef1cc,Surface.Knot);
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

// A gathered side panel rolls over the croup, dipping towards
// the back foot. Stitch the gilded edge on the same moving surface.
function blanketFold(f:Form,l:Look,s:number,y:number,front:number,color:number):void {
  const p=l.period;
  const gold=p===6?0xf0c885:l.trim;
  const root=f.mark;
  for(const t of [0,.054,.132,.474,.804,1]){
    for(let i=0;i<=7;i++){
      const u=i/7;
      const curve=Math.sin(Math.PI*u);
      const near=p===8?.042:.018;
      const outer=.268+.033*curve-.062*t*t*t+.019*Math.sin(5*t);
      const x=s*(outer+.013*Math.cos(9*u+2*t)-.031*(1-curve)-
        .074*Math.pow(t,8));
      const h=y+.102*u-.026*curve+near*(1-curve);
      const z=-.681+(front+.67)*u+(.104-.25*u)*t**4;
      const edge=i===0 || i===7 || t<.123;
      const ink=edge?(t===0?tint(gold,.572):gold):
        t>.6 || p===5?dye(color,2):color;
      const a=f.vertex(x,h+(1.104-h)*t,z,ink,.943+.133*t,CANTER,u,t,
        embroidery(l),edge?3:0);
      if(a-root<8 || i===0)continue;
      if(s<0)f.patch([a-9,a-8,a-1,a-8,a,a-1]);
      else f.patch([a-9,a-1,a-8,a-1,a,a-8]);
    }
  }
}

function caparison(f:Form,l:Look):void {
  const {id}=l;
  const scale=id==="cataphract", herald=id==="bastion_knight";
  const cloth=dye(l.cloth,4);
  const gold=l.trim;
  const ornate=scale || herald || id.startsWith("hero_");
  const y=scale?.464:herald?.477:ornate?.542:.687;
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
      const color=scale?0xd39b59:herald?0x33578c:id==="hero_a5"?0x962328:id==="hero_a6"?0x294077:id==="hero_a8"?0x874431:l.cloth;
      const skirt:Point=[s*.229,y+.031,-.583];
      const chest:Point=[s*.247,y+.122,front];
      const panel:[Point,Point,number,number][]=[
        [skirt,chest,trim,trim],
        [[s*.288,.822,-.636],[s*.282,.873,front-.016],dye(color,2),dye(tint(color,.905),2)],
        [[s*.097,1.089,-.469],[s*.119,1.086,.236],cloth,cloth],
      ];
      if(f.inspection)blanketFold(f,l,s,y,front,color);
      else {
        if(!id.startsWith("hero_"))panel.splice(1,0,[[s*.259,y+.079,-.626],[s*.269,y+.171,front+.013],color,cloth]);
        if(s>0)panel.reverse();
        f.ribbon(panel,false);
      }
      if(herald || scale) {
        // Three scalloped pendants continue the saddlecloth. Their
        // low corners clear the hocks. The heraldic patches keep a
        // vertical weave, the scale tips alternate brass and bronze.
        f.surface=herald?Surface.Mantle:Surface.Scale;
        for(let i=0;i<3;i++) {
          const z=-.591+i*.319, height=y+.043+i*.029;
          const base=herald?i===1?0xe6d2a1:i===0?0x8e2530:0x274170:
            i===1?0xa56233:0xd3a663;
          const mid=s*(.256+.014*i),tip=s*(.24+.014*i);
          const section:Point[]=[
            [mid,height+.042,z],[tip,height-.029,z+.039],
            [tip,height-(herald?.134:.077),z+.171],[mid,height-.021,z+.298],
            [s*(.269+.008*i),height+.052,z+.313],
          ];
          f.panel(section,base,s>0);
          if(herald){
            const head:Point[]=[
              [mid,height+.042,z],[s*(.269+.008*i),height+.052,z+.313],
              [s*.294,.839,z+.286],[s*.299,.82,z+.041],
            ];
            f.panel(head,i===1?l.trim:base,s>0);
          }
        }
      }
      f.surface=id==="scout_rider"?Surface.Palmette:Surface.Mantle;
      f.panel([[s*.229,.996,.221],[s*.279,.928,.332],[s*.053,.689,.632],[s*.013,.762,.64]],
        id==="scout_rider"?0x349789:cloth,s<0);
    }
    f.surface=Surface.Gaiter;
    // Saddletop. Its skirts and flaps are already the two outer
    // saddlecloth panels above, fitted around the flanks.
    if(!scale && !herald && !id.startsWith("hero_"))f.panel([[-.199,1.079,.176],[.199,1.079,.176],[.186,1.064,-.402],[-.186,1.064,-.402]],dye(BRIDLE,1));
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
    if(f.close)badge(f,[0,.839,.647],.101,l.trim,l.metal,Surface.Sun);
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
    const enamel=scale?0x7d1b25:id==="hero_a5"?0x9b2226:id==="merc_desert_raider"?0xd59936:cloth;
    if(f.inspection){
      // Curve the raised chamfron over the nasal bridge. A narrow
      // central crest flares above the eyes, with a low bronze edge.
      const plate=f.mark;
      const brow=[
        [1.216,1.059,.021],[1.259,1.041,.061],[1.395,.904,.133],
        [1.459,.841,.117],[1.514,.707,.089],
      ] as const;
      for(const [y,z,w] of brow){
        for(let i=0;i<7;i++){
          const t=(i-3)/3;
          const turn=t*t;
          const edge=i===0 || i===6 || y===1.216;
          const a=f.vertex(w*t,y-.038*turn,z-.057*turn,edge?tint(gold,.883):enamel,
            1.009-.203*turn,CANTER,i/6,(y-1.216)/.298,embroidery(l),edge?3:1);
          if(a-plate<7 || !i)continue;
          f.patch([a-8,a-7,a-1,a-7,a,a-1]);
        }
      }
    }else f.ribbon([[[-.027,1.208,1.041],[.027,1.208,1.041],gold,gold],
      [[-.123,1.404,.899],[.123,1.404,.899],enamel,enamel],
      [[-.084,1.506,.709],[.084,1.506,.709],gold,gold]],false);
  }
  f.glance(chanfron,0,.616);
}

/** Seat the rider through the hip, bent knee, heel and turned toe.
 * The boot projects through the stirrup in front of a narrow ankle. */
function seat(f:Form,l:Look,s:number,armored:boolean):void {
  const trouser=l.id==="hero_a8"?0xe7dbc1:l.id==="hero_a5"?0x772122:l.id==="hero_a6"?0x807973:armored?l.shell:tint(l.lining,1.11);
  f.surface=armored?Surface.Scale:Surface.Gaiter;
  const n=f.inspection?7:3;
  const foot=f.mark;
  const boot=l.period>=8?0x30241f:0x4a311e;
  f.loft("y",[
    [s*.444,.169,.083,.071,.083,boot],
    ...(f.inspection?[
      [s*.445,.223,.092,.059,.072,boot],
      [s*.455,.316,.136,.066,.085,tint(boot,.899)],
      [s*.461,.409,.194,.082,.094,tint(boot,1.234)],
      [s*.458,.462,.224,.085,.097,armored?l.metal:0x704022],
      [s*.457,.473,.227,.089,.099,l.period===8?0xc99f56:0x986333],
    ] as Section[]:[]),
    [s*.455,.523,.249,.087,.109,armored?l.metal:tint(boot,1.382)],
    ...(f.inspection?[
      [s*.445,.578,.252,.097,.108,trouser],
      [s*.422,.637,.218,.104,.124,tint(trouser,1.164)],
      [s*.362,.723,.111,.123,.139,tint(trouser,1.068)],
      [s*.282,.78,.034,.14,.136,tint(trouser,.851)],
    ] as Section[]:[]),
    [s*.173,.832,-.041,.107,.142,trouser],
  ],n,OPEN);
  const toe=f.vertex(s*.447,.151,.291,MANE,1,BREATHE,.5,.07);
  for(let i=0;i<n;i++)f.triangle(foot+(i+1)%n,foot+i,toe);
  if(f.inspection) {
    f.surface=Surface.Grain;
    f.loft("y",[
      [s*.447,.114,.166,.072,.145,MANE],
      [s*.446,.162,.158,.079,.145,boot],
      [s*.446,.249,.087,.066,.081,tint(boot,1.341)],
    ],6,TOP);
    f.surface=Surface.Grain;
    const rim=l.id==="hero_a8"?0xb98a38:l.trim;
    // The high edge turns into the stirrup strap outside the boot.
    const piping:[Point,Point,number,number][]=[
      [[s*.533,.494,.239],[s*.539,.509,.179],tint(boot,1.09),rim],
      [[s*.538,.592,.222],[s*.523,.617,.189],trouser,tint(trouser,.714)],
      [[s*.487,.69,.138],[s*.469,.703,.077],trouser,tint(trouser,.581)],
      [[s*.298,.816,.054],[s*.33,.778,-.037],trouser,BRIDLE],
    ];
    f.ribbon(s<0?piping.reverse():piping,false);
    f.bend([[[s*.417,.699,.009],.017,BRIDLE],[[s*.526,.253,.097],.016,rim],
      [[s*.529,.121,.178],.025,rim],[[s*.389,.106,.173],.015,tint(rim,.552)]],4,OPEN);
  }
}

// Most of the cavalry silhouette is carried by the mount. Use the
// space between its poll and the rider's chin for a characteristic
// neck cut on each rider. Keep every edge behind the moving grips.
function horseman(f:Form,l:Look):void {
  const id=l.id;
  const collar=f.mark;
  f.pose=BREATHE;
  if(id==="cataphract" || id==="bastion_knight" || id==="cuirassier") {
    const plate=id==="cataphract", braid=id==="cuirassier";
    const shade=plate?0x805432:braid?0x373d47:0x233e6a;
    const edge=plate?0xebb352:braid?0xf4eace:0xdcc499;
    f.surface=plate?Surface.Scale:braid?Surface.Grain:Surface.Helmet;
    for(const s of SIDES) {
      const folds:[Point,Point,number,number][]=[
        [[0,.901,.199],[s*.179,.994,.117],shade,l.metal],
        [[0,1.099,.236],[s*.242,1.184,.116],plate?0xb18751:l.metal,dye(shade,3)],
        [[0,1.189,.226],[s*.234,1.261,.086],edge,tint(shade,.686)],
        [[0,1.283,.162],[s*.132,1.31,.044],shade,edge],
      ];
      f.ribbon(s<0?folds.reverse():folds,false);
    }
  } else {
    const wrapped=id==="merc_desert_raider";
    const scout=id==="scout_rider";
    const archer=id==="horse_archer";
    const wool=wrapped?0xc28539:scout?0x523f32:archer?0x992638:0x352d43;
    const trim=wrapped?0xffdb8e:scout?0x46a9a1:archer?0xffd6ad:0xe0ae65;
    f.surface=scout?Surface.Palmette:archer?Surface.Gaiter:Surface.Mantle;
    f.ribbon([[[ -.177,.87,.164],[.015,.912,.178],tint(wool,.651),wool],
      [[-.207,1.083,.127],[.193,1.193,.162],dye(wool,2),trim],
      [[-.212,1.226,.111],[.195,1.248,.114],wool,tint(wool,1.26)],
      [[-.107,1.293,.133],[.118,1.308,.097],trim,dye(wool,2)]],false);
    if(wrapped || scout) {
      f.ribbon([[[ -.177,1.067,.156],[-.085,1.091,.191],wool,trim],
        [[-.243,1.252,.119],[-.112,1.27,.163],wool,trim],
        [[-.16,1.295,-.031],[-.133,1.304,-.096],trim,wool]]);
    }
  }
  f.drape(collar,1.305,.407);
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
  const role=mountedRole(id),c=cut(l,role);
  f.pose=BREATHE;
  f.surface=armored?Surface.Scale:Surface.Tunic;
  if(f.inspection)portraitCoat(f,l,c,.734,.197,l.cloth,l.trim,l.lining,Surface.Tunic,false,true);
  else f.loft("y",[
    [0,.754,-.018,.182*c.hips,.141,dye(0x50382a,2)],
    [0,1.218,.029,.219*c.weight,.146,dye(armored?l.shell:l.cloth,2)],
    [0,1.331,.048,.104,.089,hero?l.trim:l.metal],
  ],f.close?5:3,OPEN);
  const gaze=f.mark;
  const face:Section[]=[
    [0,1.277,.102,.086,.093,desert?0x6a4830:0xb97947],
    [0,1.507,.062,.155,.171,0xd39872],
  ];
  if(f.close)profile(f,l,c,.062);
  else f.loft("y",face,f.close?6:3,OPEN,Surface.Face);
  if(hero)coiffure(f,l);
  const cap=armored?l.shell:desert?0xd8bf94:hero || hat?l.cloth:MANE;
  if(!hero)f.loft("y",[
    [0,1.466,.049,hat?.21:.159,.183,armored?l.metal:desert?l.trim:tint(cap,.69)],
    [desert?.018:0,hat?1.613:1.574,.046,hat?.163:.154,.146,cap],
    [desert?-.068:id==="scout_rider"?-.049:0,desert?1.717:hat?1.712:1.65,.018,0,0,tint(cap,1.196)],
  ],f.close?6:4,OPEN,armored?Surface.Helmet:Surface.Pelt);
  else if(id!=="hero_a6")f.loft("y",[
    [0,1.452,.063,.149,.184,MANE],[0,1.621,.022,.121,.113,tint(MANE,1.25)],
  ],f.close?5:3,TOP,Surface.Pelt);
  if(f.close && !hero) {
    if(hat) {
      f.surface=Surface.Grain;
      f.panel([[-.219,1.454,.122],[-.055,1.435,.271],[.127,1.447,.211],[.22,1.464,.096]],0x19191e);
      f.loft("y",[[0,1.464,.053,.221,.201,0x211c23],
        [0,1.496,.054,.203,.197,l.trim]],6,OPEN);
    } else if(id==="cataphract"){
      f.loft("y",[[0,1.573,.072,.094,.091,0x7a3e24],
        [0,1.682,.054,.051,.055,0xe4b757],[0,1.787,.041,0,0,0xffefc1]],3,OPEN,Surface.Grain);
    } else if(id==="scout_rider" || desert || id==="horse_archer"){
      const line=desert?0xf5d290:id==="horse_archer"?0x9f281f:0x226856;
      f.loft("y",[[0,1.456,.056,.161,.171,line],
        [desert?-.016:.01,desert?1.569:1.513,.052,.159,.169,tint(line,1.46)]],6,OPEN,
        id==="horse_archer"?Surface.Gaiter:Surface.Mantle);
    }
  }
  seatHead(f,l,c,gaze);
  const grips=equipment(f,l,mountedRole(id),true);
  f.surface=Surface.Gaiter;
  for(const s of SIDES) {
    f.pose=BREATHE;
    const arm=f.mark;
    const hand=s===1?grips.left:grips.right;
    const fabric=dye(armored?l.metal:l.cloth,3);
    sleeve(f,l,role,c,s,{shoulder:[s*.205*c.weight,1.225,.043],hand,sleeve:fabric,
      elbowInk:hero?l.trim:fabric,glove:armored?BRIDLE:c.skin,cuff:BRIDLE,armor:armored,
      mounted:true,bare:false,tile:armored?Surface.Scale:Surface.Gaiter});
    const mode=s===1?grips.leftMode:grips.rightMode;
    if(mode)f.articulate(arm,mode,1.225,.043);
    if(f.close)seat(f,l,s,armored);
  }
  if(hero){
    const cape=f.mark;mantle(f,l,"leader",true);
    atlasHeroCape(f,l.id,cape,f.mark);regalia(f,l);
  } else if(armored) {
    plume(f,id==="cuirassier"?0xf8e2c6:cloth,1.574,id==="cataphract"?.37:.25,id==="cuirassier"?.648:.416);
    if(id==="cuirassier")streamer(f,[.195,1.253,-.146],.649,.153,0xf0e3c2,l.trim);
    else {
      const cloak=f.mark;
      f.surface=Surface.Mantle;
      f.fabric([[-.242,1.219,-.08],[.26,1.219,-.09],[.377,.669,-.803],[-.388,.601,-.778]],cloth);
      f.drape(cloak,1.219,.62);
    }
    if(f.close)badge(f,[0,1.17,.256],.092,l.trim,l.metal,id==="cuirassier"?Surface.Sun:Surface.Knot);
  } else if(desert || id==="horse_archer") {
    streamer(f,[.17,desert?1.304:.906,-.102],.873,.164,desert?0xe4ae4f:0x9d293d,0xffe6c1,.389,Surface.Laurel);
  } else if(id==="scout_rider")streamer(f,[-.084,1.556,-.061],.397,.088,cloth,l.trim,-.212);
  if(f.close && !hero)horseman(f,l);
  f.fit(saddle,.842,0,.455,-.103,.805,.797);
  f.pose=REST;
}
