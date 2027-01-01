import { platedShell, quill } from "./machineForms";
import { armour, facet } from "./walkerArmor";
import { Surface } from "./surfaces";
import { barrel, pod } from "./chassis";
import { BOTH, BREATHE, Form, OPEN, RECOIL, REST, SIDES, TOP, dye, tint, type Motion, type Section } from "./form";
import { enamel, inlay, type Strip } from "./filigree";
import type { Look } from "./wardrobe";
import { walkerProfile } from "./walkerProfiles";

const JOINT=0x221f30, CARBON=0x38334c, PEARL=0xf5ebd2, GILT=0xf1b664;

// The renderer lifts each actor above the terrain by .068. Bring the
// sole down to its contact shadow while leaving the supports, direction
// of travel and all the phase weights attached to their existing joints.
// The tallest biped has a 1.329 vertical scale. Its stationary foot
// retains .0055 tiles of clearance after fitting.
const SOLE=-.047;

/** Dark heel, plated shin, exposed joint and narrower hip. The projecting
 * knee and ankle plate travel on the same foot phase as the original rig. */
function leg(f:Form,l:Look,s:number,end:number):void {
  const broad=end!==0,dir=s*(end||1),x=broad?.685:.414,z=end*.559+dir*.077;
  const stance:Motion=[dir*.235,.153,0], knee:Motion=[dir*.115,.083,.011];
  const aa=l.id==="aa_mech",tall=l.id==="laser_aa_walker",siege=broad&&!tall;
  const apex=l.id==="singularity_colossus",swarm=l.id==="swarm_titan",stellar=l.id==="stellar_siege_titan";
  const plate=apex?0xe0cbb5:swarm?0xb4738e:stellar?0xbba378:aa?0x8bb3c6:
    tall?0x497571:siege?0xb69a6a:0x77776a;
  const edge=apex?0xb27c47:swarm?0xc67943:stellar?0xebba65:aa?0x3886ab:
    tall?0x49bec5:siege?0xd6882c:0xa4512d;
  const stone=apex?0x8f70fc:swarm?0xef7aab:stellar?0x36d0eb:aa?0x77c6ee:
    tall?0x79e9dd:siege?0xecab55:0xef6a30;
  const ankle=broad?.213:.239, height=aa?.701:broad?(tall?.652:.519):apex?.624:.582;
  const toe=broad?.087:.094, crest=height+.121;
  const spread=aa?.802:swarm?1.056:1;
  const kneeX=broad?(tall?.792:.718):aa?.356:apex?.438:.412;
  const kneeZ=z+(broad?end*.091:.111);
  if(!f.close) {
    f.loft("y",[
      [s*x,SOLE,z+toe,(broad?.194:.224)*spread,.308,JOINT,stance],
      [s*kneeX,height,kneeZ,.214*spread,.191,dye(plate,3),knee],
      [s*x*.587,tall?1.113:.987,z*.411,.139,.136,JOINT,BREATHE],
    ],3,OPEN,broad?Surface.Alloy:Surface.Casing);
    return;
  }
  if(broad){
    // Two staggered shoulder widths and two knees. The short dark
    // section above each bend keeps the coxa visible under the shell.
    const foot=tall?.174:.236;
    const bend=tall?.779:.751,kneeZ2=z+(end>0?.127:-.072);
    armour(f,s,tall?"greave":"strut",[
      [x+(tall?.048:.067),SOLE,z+toe,foot,.271,JOINT,stance],
      [x+(tall?.032:.053),tall?.087:.122,z+.058,foot*.904,.233,dye(plate,1),stance],
      [x,ankle,z,tall?.111:.141,.149,dye(tall?0x284c57:0x483e39,1),stance],
      [bend,height-.043,kneeZ2,tall?.16:.217,tall?.176:.207,plate,knee],
      [bend-.064,height+.107,kneeZ2*.878,tall?.149:.186,.166,dye(CARBON,2),knee],
      [x*.556,tall?1.116:.946,z*.537,.174,.184,JOINT,BREATHE],
    ],Surface.Grain);
    const gold=siege&&s>0&&end>0;
    facet(f,s,[
      [x+.022,.169,z+.216,stance],
      [bend+(tall?.165:.192),height-.049,kneeZ2+.096,knee],
      [bend-.078,crest+.031,kneeZ2+.089,knee],
      [bend-(tall?.149:.178),height-.045,kneeZ2+.116,knee],
      [bend-.024,height-.073,kneeZ2+(tall?.234:.271),knee],
    ],JOINT,gold?GILT:plate,tall?stone:gold?JOINT:0x665649,siege?Surface.Alloy:Surface.Casing);
    if(gold) {
      f.pose=knee;
      enamel(f,"x",[[.971,.418,kneeZ2-.118],[.976,.418,kneeZ2+.117],
        [.927,.583,kneeZ2+.097],[.927,.582,kneeZ2-.133]],0xe4a43f,Surface.Rib);
    }
    f.pose=REST;
    return;
  }
  // The tall scout has a narrow stilt. Swarm knees bow out. The siege
  // titan loads a low, splayed foot. The sovereign's shin
  // overlaps the visor-shaped toe beyond a narrow dark ankle.
  const military=aa||(!apex&&!stellar&&!swarm);
  const bend=swarm?.489:stellar?.403:apex?.435:kneeX;
  const heel=swarm?.481:stellar?.446:apex?.443:aa?.37:x;
  const reach=swarm?.281:stellar?.396:apex?.361:.318;
  const shin=aa?.144:swarm?.196:stellar?.246:apex?.203:.218;
  const lift=stellar?.211:aa?.167:.192;
  armour(f,s,apex||swarm?"greave":"strut",[
    [heel,SOLE,z+toe,.204*spread,reach,apex?0x171321:JOINT,stance],
    [heel-.008,.077,z+.073,.193*spread,reach*.962,dye(apex?0x806e62:plate,1),stance],
    [heel-.032,ankle,z-.043,(apex?.121:.137)*spread,.171,apex?JOINT:CARBON,stance],
    [bend,height,kneeZ,.175*spread,.16,dye(apex?0x322a47:CARBON,2),knee],
    [x*.628,aa?1.117:apex?1.012:1.052,z*.237,apex?.154:.221,apex?.174:.211,dye(plate,1),BREATHE],
  ],Surface.Grain);
  // Set the toe shield into the ramp over the dark sole. Its top
  // follows the narrow ankle, leaving a visible line of shadow at either side.
  const front=z+.081+reach*.882,instep=z+.112+reach*.306;
  const cap=(apex?.842:swarm?.739:1)*spread;
  f.pose=stance;
  enamel(f,"z",[
    [s*(heel-.154*cap),.077,front-.012],[s*(heel+.139*cap),.077,front+.011],
    [s*(heel+.072*cap),.181,instep+.007],[s*(heel-.117*cap),.181,instep-.004],
  ],apex?PEARL:stellar?GILT:swarm?0xdb8d82:plate,military?Surface.Rib:Surface.Casing);
  f.pose=REST;
  armour(f,s,"arm",[
    [heel,.186,z+.227,0,0,plate,stance],
    [bend+.018,height-.092,kneeZ+.079,shin,.161,plate,knee],
    [bend+(swarm?.162:.082),height+lift,kneeZ+.063,0,0,edge,knee],
  ],military?Surface.Alloy:Surface.Casing);
  const eye=stellar?.123:aa?.064:.094;
  facet(f,s,[
    [heel,.194,z+.242,stance],
    [bend+eye,height-.076,kneeZ+.251,knee],
    [bend+.018,height+.027,kneeZ+.239,knee],
    [bend-eye,height-.074,kneeZ+.247,knee],
    [bend+.018,height-.091,kneeZ+.303,knee],
  ],apex?GILT:plate,apex?0x382335:CARBON,apex?0xa88afa:stone,military?Surface.Grain:Surface.Casing);
  // Blend the tasset between the advancing knee and the hip. Both
  // sides sit the same distance above the strut in a staggered stance.
  const thigh:Motion=[dir*.067,.064,.026];
  facet(f,s,[
    [bend+(swarm?.237:.161),height-.039,kneeZ+.166,knee],
    [bend+(swarm?.221:apex?.253:.164)*spread,height+(apex?.197:.227),kneeZ+.036,thigh],
    [apex?.263:.218,aa?1.181:1.094,.193,BREATHE],
    [bend-.187*spread,height+.128,.264+.71*z,thigh],
    [bend-.015,height+.217,.374+.59*z,thigh],
  ],JOINT,apex?0x8c6548:edge,plate,military?Surface.Skin:Surface.Casing);
  f.pose=REST;
}

function tripod(f:Form,l:Look):void {
  for(let i=0;i<3;i++) {
    const x=Math.cos(i*Math.PI*2/3)*.789,z=Math.sin(i*Math.PI*2/3)*.789;
    const gait:Motion=[i===2?.15:-.15,.092,0];
    f.loft("y",[
      [x,SOLE,z,.116,.124,JOINT,gait],
      [x*.879,.469,z*.879,.187,.171,dye(0x983e21,3),gait],
      [x*.298,.551,z*.298,.141,.13,JOINT,BREATHE],
    ],f.close?4:3,OPEN,Surface.Casing);
    if(f.close) {
      f.pose=gait;
      const a=x*.916,b=z*.916;
      f.loft("y",[[a,.327,b,0,0,0x2f2433],[a,.493,b,.162,.164,0xb77959],
        [x*.733,.637,z*.733,0,0,0xf0be68]],3,OPEN,Surface.Alloy);
    }
  }
  f.pose=BREATHE;
  f.loft("y",[
    [0,.313,0,.263,.233,JOINT],
    [0,.604,0,.536,.501,dye(CARBON,2)],
    [-.032,.83,.023,.453,.468,dye(l.shell,3)],
    [-.087,1.021,-.068,.283,.281,PEARL,RECOIL],
  ],f.close?8:5,TOP,Surface.Skin,Surface.Scale);
  const dots=f.mark;
  for(let i=0;i<(f.close?9:5);i++) {
    const t=i*Math.PI*2/(f.close?9:5);
    const x=Math.cos(t)*.581,z=Math.sin(t)*.581;
    f.loft("y",[[x,.651,z,.068,.071,0xff7924],[x,.778,z,0,0,0xffdf76]],3,2,Surface.Grain);
  }
  f.ornament(dots,"orbit");
  if(f.close) {
    const honey=f.mark;
    inlay(f,"y",[-.087,1.033,-.068],.236,.232,.159,0x763c24,0xd98a48,6);
    // Three inlaid cells repeat the shape of the frame below.
    for(const t of [0,2,4]) {
      const a=t*Math.PI/3;
      const x=-.087+.101*Math.sin(a),z=-.068+.101*Math.cos(a);
      f.loft("y",[[x,1.033,z,.081,.082,t===0?0x9a4721:0xeaa357]],
        6,TOP,Surface.Rib,Surface.Rib);
    }
    f.ornament(honey,"radiance");
  }
}

function crawler(f:Form,l:Look):void {
  const siege=l.id==="siege_walker";
  for(const s of SIDES)for(const end of SIDES)leg(f,l,s,end);
  f.pose=BREATHE;
  const y=siege?.901:1.021;
  const hull:Section[]=[
    [0,y-.268,0,.414,.487,JOINT],
    [0,y,0,.646,.652,dye(siege?0x827660:0x496c75,4)],
    [0,y+.268,-.154,.467,.444,dye(siege?0x5e5446:0x73abae,2)],
  ];
  if(f.close)platedShell(f,siege?"casemate":"prism",hull,Surface.Alloy,
    siege?Surface.Rib:Surface.Star);
  else f.loft("y",hull,4,TOP,Surface.Alloy,Surface.Rib);
  if(siege) {
    if(f.close){
      f.pose=[BREATHE[0],BREATHE[1],RECOIL[2]];
      // A blunted head under the stepped hood. Its small brass eyebrow
      // continues across the shoulder castings, leaving a recessed slit.
      f.loft("z",[
        [0,y+.248,-.712,.291,.136,JOINT],
        [0,y+.392,-.201,.578,.291,dye(0x8b7454,3)],
        [0,y+.34,.425,.412,.178,0xae9266],
      ],6,BOTH,Surface.Skin,Surface.Alloy);
      enamel(f,"z",[[-.278,y+.267,.431],[.278,y+.267,.431],
        [.335,y+.392,.431],[-.335,y+.392,.431]],0x241e20);
      enamel(f,"z",[[-.201,y+.311,.439],[.201,y+.311,.439],
        [.175,y+.365,.439],[-.175,y+.365,.439]],0xffb23b);
      f.pose=BREATHE;
    }else{
      // The tactical hull carries the same forward visor rake, with the
      // rear surface meeting under the crest at a single tucked corner.
      f.pose=[BREATHE[0],BREATHE[1],RECOIL[2]];
      f.loft("z",[
        [0,y+.378,-.736,0,0,0x62574b],
        [0,y+.361,.349,.479,.248,dye(0xa78357,3)],
      ],7,TOP,Surface.Rib);
      f.pose=BREATHE;
    }
    const slit=f.mark;
    enamel(f,"z",[[-.216,y+.022,.635],[.216,y+.022,.635],
      [.161,y+.057,.587],[-.161,y+.057,.587]],0xc67724);
    f.ornament(slit,"radiance");
    if(f.close)for(const s of SIDES)quill(f,s,[
      [.757,y+.478,-.641,0,0,0xe99c43],
      [.655,y+.241,-.196,.179,.252,dye(0x64513e,4)],
      [.561,y+.139,.271,.174,.144,0x805b3a],
      [.411,y-.065,.599,0,0,0xf2c677],
    ],0xffca67,Surface.Alloy);
  }else{
    for(const s of SIDES) {
      if(f.close) {
        f.pose=[BREATHE[0],BREATHE[1],-.139];
        quill(f,s,[
          [.162,y+.245,.035,.142,.166,0x234554],
          [.179,y+.384,.404,.115,.136,0x365163],
          [.162,y+.735,1.071,.061,.062,0x72d2bf],
        ],0x66dbc9,Surface.Casing,TOP);
        f.pose=BREATHE;
      }else barrel(f,l,s*.162,y+.245,.035,.092,1.036,.49);
      const fins=f.mark;
      for(let j=0;j<(f.close?3:1);j++) {
        const x=.244+.143*j;
        const fin:Section[]=[
          [s*x,y+.177,-.306+j*.138,f.close?0:.153,f.close?0:.151,dye(0x1e344b,3)],
          [s*(x*1.197+.096),y+1.039-j*.162,-.747+j*.168,0,0,0x94eedc],
        ];
        if(f.close)fin.splice(1,0,[s*(x+.072),y+.436-j*.046,-.386+j*.147,.154,.143,dye(0x307986,3)]);
        f.loft("y",fin,3,OPEN,Surface.Casing);
      }
      f.drape(fins,y,.8,"ornament");
      if(f.close)enamel(f,"x",[[s*.589,y+.013,.261],[s*.617,y,-.465],
        [s*.489,y+.178,-.323]],0x5edfc9);
    }
  }
}

/** Swept luminous arcs sit slightly behind the shoulders. The near
 * faces are violet, the rims pearl, and the tips thin to a gold sliver. */
function crescent(f:Form,s:number):void {
  const start=f.mark;
  if(!f.close) {
    // Near edge-on this deep prism remains visible from both sides,
    // without storing a second strip of lining vertices.
    f.loft("y",[
      [s*.654,1.427,-.172,0,0,GILT],
      [s*1.097,1.734,-.223,.134,.093,0x905fee],
      [s*1.086,2.139,-.289,.141,.096,0xc3acff],
      [s*.678,2.466,-.37,0,0,GILT],
    ],3,OPEN,Surface.Grain);
    f.drape(start,1.86,.52,"ornament");
    return;
  }
  // A curved section follows the *radius* of the moon. The pearl edge,
  // violet keel and gold return turn together, even at the hooked tips.
  // A straight horizontal loft would pinch as these arcs pass vertical.
  let prev=start;
  for(let i=0;i<=6;i++) {
    const u=i/6,t=(u-.5)*3.76,mid=Math.sin(Math.PI*u);
    const a=Math.cos(t),b=Math.sin(t);
    const x=.793+.447*a,y=1.997+.441*b,z=-.312+.042*a-.122*u;
    const first=f.mark;
    if(i===0||i===6)f.vertex(s*x,y,z,0xffdb96,1,f.pose,.51,u,Surface.Casing,3);
    else {
      f.vertex(s*(x-a*.133*mid),y-b*.137*mid,z+.014*mid,0xefd7ff,1,f.pose,.046,u,Surface.Casing,2);
      f.vertex(s*(x-a*.028*mid),y-b*.039*mid,z+.143*mid,0x6b45b9,1,f.pose,.42,u,Surface.Casing,2);
      f.vertex(s*(x+a*.128*mid),y+b*.116*mid,z-.017*mid,PEARL,.963,f.pose,.947,u,Surface.Casing,3);
    }
    if(i>0)for(let j=0;j<3;j++) {
      const k=(j+1)%3;
      const v=i===1?prev:prev+j,w=i===1?prev:prev+k;
      const d=i===6?first:first+j,e=i===6?first:first+k;
      if(i>1)f.triangle(s>0?v:w,s>0?w:v,d);
      if(i<6)f.triangle(s>0?w:e,s>0?e:w,d);
    }
    prev=first;
  }
  f.drape(start,1.86,.52,"ornament");
  // A second, much thinner line follows its own orbit. Its local centre
  // is stored in the fitted shoulder's coordinate system exactly once.
  const dial=f.mark;
  const width=.024;
  const orbit:Strip=[];
  for(let i=0;i<=4;i++) {
    const t=(i/4-.5)*3.028;
    const x=.808+.557*Math.cos(t);
    const y=1.984+.302*Math.sin(t);
    const z=-.282+.195*Math.cos(t+.467);
    orbit.push([[s*(x-width*Math.cos(t)),y-width*Math.sin(t),z],
      [s*x,y,z],0xe09939,PEARL]);
  }
  f.ribbon(s>0?orbit:orbit.reverse(),false);
  f.ornament(dial,"halo",s*.808,1.984);
}

function wing(f:Form,l:Look,s:number):void {
  const fin=f.mark;
  for(let i=0;i<(f.close?2:1);i++){
    const blade:Section[]=[
      [.417,1.479,-.154,.133,.163,dye(l.shell,3)],
      [.871+i*.175,2.072-i*.362,-.326,.327,.201,i?0x6a3251:0x8a3c6d],
      [.962+i*.503,2.525-i*.598,-.517,0,0,GILT],
    ];
    if(f.close)armour(f,s,"arm",blade);
    else {
      for(const row of blade)row[0]*=s;
      f.loft("y",blade,4,OPEN,Surface.Casing);
    }
  }
  f.articulate(fin,"wing",1.816,-.062);
  if(f.close) {
    const stars=f.mark;
    for(let i=0;i<3;i++) {
      const x=s*(.794+i*.13),y=1.938+i*.129;
      f.loft("y",[[x,y-.037,-.128-i*.072,.048,.052,0xff8758],
        [x,y+.057,-.128-i*.072,0,0,PEARL]],3,2,Surface.Grain);
    }
    f.ornament(stars,"wave");
  }
}

function gauntlet(f:Form,l:Look,s:number):void {
  const apex=l.id==="singularity_colossus",swarm=l.id==="swarm_titan",stellar=l.id==="stellar_siege_titan";
  const fist=apex||swarm;
  const shell=apex?0xd9c8af:stellar?0xc59b6b:swarm?0xc77a8c:0x736f65;
  const enamelled=apex?0x7468cc:stellar?0x44869c:swarm?0xa04276:0xd45c21;
  const gold=apex?0xba854d:stellar?0xe2b364:swarm?0xeaa167:0xb26a32;
  const reach=fist?.971:.911;
  f.pose=BREATHE;
  const arm=f.mark;
  const rows:Section[]=[
    [reach,fist?.636:.853,fist?.473:.293,.137,.134,JOINT],
    [.902,1.118,.136,.121,.14,JOINT],
    [.642,1.509,-.028,.199,.203,dye(shell,3)],
    [.561,1.689,-.041,.147,.154,gold],
  ];
  if(f.close){
    rows.splice(1,0,[reach+.034,fist?.938:1.012,.28,.191,.191,dye(shell,2)]);
    rows[2]=[swarm?.917:.814,1.18,.051,.127,.132,JOINT];
    rows.pop();
    if(!fist&&!stellar)rows[0]=[.849,.771,.268,0,0,JOINT];
    if(apex) {
      // The sleeve is mostly covered by the vambrace and the shoulder.
      // Spend its fourth facet on the exposed winding above the elbow.
      rows[1]=[reach+.014,.978,.279,.208,.185,dye(0x5c5573,2)];
      rows[2]=[.868,1.193,.114,.159,.159,JOINT];
      rows[3]=[.659,1.568,.017,.214,.244,dye(0x463768,3)];
      armour(f,s,"tendon",rows);
      facet(f,s,[
        [.885,1.066,.247],[1.036,1.269,.145],[.802,1.551,.185],
        [.729,1.342,.218],[.892,1.317,.32],
      ],0x32273a,dye(0x7c5438,1),0xaba0d3);
    }else armour(f,s,swarm?"tendon":"arm",rows,fist||stellar?Surface.Grain:Surface.Alloy);
    // Two overlapping lobes flare over a dark socket. The highlight
    // follows the bevel across the roll of the shoulder, even in a turn.
    const trim=apex?PEARL:stellar?GILT:swarm?0xe39a89:0xd76324;
    const tip=swarm?1.024:stellar?1.133:apex?1.137:1.096;
    armour(f,s,"mantle",[
      [.347,1.527,.136,0,0,CARBON],
      [.594,1.626,.013,.221,.261,apex?0x584956:dye(shell,3)],
      [.869,stellar?1.811:swarm?1.609:1.689,-.047,.19,.258,trim],
      [tip,apex?1.794:stellar?2.017:swarm?1.603:1.886,-.164,0,0,apex?GILT:trim],
    ],fist||stellar?Surface.Casing:Surface.Alloy);
    facet(f,s,[
      [.521,1.297,.099],[1.031,1.528,.057],[.819,1.636,.129],
      [.523,1.561,.199],[.772,1.468,.252],
    ],JOINT,dye(0x362f3c,2),enamelled,Surface.Grain);
    facet(f,s,[
      [.479,1.405,.281],[.938,1.607,.264],[tip,apex?1.804:stellar?2.019:swarm?1.655:1.889,-.145],
      [.571,1.736,.313],[.796,1.702,.408],
    ],CARBON,apex?0x99744d:gold,trim);
    if(fist) {
      armour(f,s,"arm",[
        [reach-.023,.687,.559,0,0,gold],
        [reach+.108,.958,.295,.179,.228,shell],
        [reach+.201,1.232,.074,0,0,PEARL],
      ]);
      facet(f,s,[
        [reach,.68,.557],[reach+.247,.949,.349],[reach+.191,1.192,.173],
        [reach+.015,1.025,.411],[reach+.115,.919,.57],
      ],gold,apex?0x4b384d:shell,apex?0x9e85ff:0xff92b4,apex?Surface.Casing:Surface.Grain);
      // Three swept digits are closed at both ends and share the
      // gauntlet's grip. The hive's claws point out, the king's curl in.
      for(const t of SIDES)f.loft("y",[
        [s*(reach+(swarm?.047:-.064)+t*.069),swarm?.398:.485,.507,0,0,swarm?0x362630:0xd5ba82],
        [s*(reach-.013+t*.079),swarm?.548:.579,.634,.078,.091,swarm?0x9b4d5a:0x302436],
        [s*(reach+t*.06),.758,.343,0,0,shell],
      ],3,OPEN,Surface.Grain);
      f.shaft([s*(reach-.018),.716,.485],[s*(reach-.219),.54,.58],
        .087,shell,0,JOINT,3,OPEN);
    } else {
      facet(f,s,[
        [.802,.835,.34],[1.092,1.008,.227],[.832,1.203,.153],
        [.669,1.053,.318],[.894,1.014,.488],
      ],JOINT,gold,stellar?0x47677a:0xd76324,Surface.Alloy);
      facet(f,s,[
        [.972,.814,.261],[1.124,1.032,.151],[.924,1.276,-.031],
        [.859,1.023,.19],[1.161,1.022,.263],
      ],JOINT,dye(stellar?0x9e7448:0x5d4237,1),stellar?0xfee296:0xf19546,
         stellar?Surface.Casing:Surface.Alloy);
    }
  }else{
    for(const row of rows)row[0]*=s;
    f.loft("y",rows,3,OPEN,apex||swarm?Surface.Casing:Surface.Alloy);
    if(apex || l.id==="combat_walker")
      f.shaft([s*.615,1.533,.016],[s*1.041,1.973,-.184],.182,apex?PEARL:0xe96824,0,
        apex?GILT:0xff9239,3,OPEN);
  }
  if(!fist) {
    if(stellar&&f.close) {
      for(const i of SIDES)barrel(f,l,s*.727+i*.089,1.003,.239,.069,.891,-.091);
    }else barrel(f,l,s*.727,1.003,.239,.109,.891,-.091);
  }
  f.articulate(arm,fist?"gauntlet":"bracer",1.52,0);
}

function heart(f:Form,l:Look):void {
  const apex=l.id==="singularity_colossus",swarm=l.id==="swarm_titan";
  const gold=apex?0xe2a04b:swarm?0xd4875f:0xe8ab58;
  const heart=apex?0x8054dc:swarm?0xcd4567:0x2193b9;
  if(!f.close) {
    const gem=f.mark;
    f.loft("z",[
      [0,1.414,.322,.212,.218,apex?0x392753:JOINT],
      [0,1.435,.486,.149,.153,heart],[0,1.453,.542,0,0,0xfff0ea],
    ],4,OPEN,Surface.Grain);
    f.ornament(gem,"radiance");
    return;
  }
  // Long cardinal points on the sovereign, rounded six-petal rose on
  // the hive, and four high swept points on the astronomical crest.
  const n=swarm?12:8;
  const start=f.mark,phase=swarm?.5:apex?0:1;
  for(let j=0;j<2;j++)for(let i=0;i<n;i++) {
    const point=i%2===0,t=(i+phase)*2*Math.PI/n;
    const a=Math.cos(t),b=Math.sin(t);
    const long=swarm?.32:apex?(i===6?.424:.344):.357;
    const r=j?.142:point?long:.197;
    const ink=j?(point?0xffefb7:0xad6026):point?(swarm?0xf6c0c1:gold):swarm?0x723452:0x422035;
    f.vertex(a*r,1.445+b*r,j?.502:point?.421:.36,ink,1,f.pose,
      .5+a*(j?.317:.497),.5+b*(j?.317:.497),Surface.Casing,3);
    if(j){
      const first=start+i,next=start+(i+1)%n;
      f.patch([first,next,first+n,next,next+n,first+n]);
    }
  }
  const gem=f.mark,tile=swarm?Surface.Rosette:Surface.Wheel;
  const field=swarm?.481:apex?.152:.293;
  for(let i=0;i<n;i++){
    const t=(i+phase)*2*Math.PI/n,a=Math.cos(t),b=Math.sin(t);
    f.vertex(.144*a,1.445+.144*b,.506,heart,(apex?.819:.634)+.114*b,f.pose,
      .5+field*a,.5+field*b,tile,2);
  }
  const centre=f.vertex(0,1.445,.594,apex?0xf5e9ff:swarm?0xffb776:0xbbffff,1,f.pose,.5,.5,tile,2);
  for(let i=0;i<n;i++)f.triangle(gem+i,gem+(i+1)%n,centre);
  f.ornament(gem,"radiance");
  if(!swarm)for(const s of SIDES) {
    facet(f,s,[
      [0,1.016,.236],[.198,1.337,.326],[.048,1.412,.32],[.025,1.235,.291],[.071,1.217,.429],
    ],gold,apex?0x8576d8:0x227f91,apex?0xbab0ed:PEARL);
  }
}

/** Enamelled shoulder pod with a clipped octagonal brow. Its decorative
 * slit is recessed inside the front lip and travels on the same stroke. */
function pylon(f:Form,s:number,aa:boolean):void {
  const prior=f.pose;
  f.pose=[prior[0],prior[1],-.105];
  const x=s*(aa?.536:.547),y=aa?1.468:1.744;
  const front=aa?.209:.046;
  f.loft("z",[
    [x,y+(aa?.108:-.121),aa?-.535:-.466,0,0,JOINT],
    [x,y,aa?-.094:-.219,aa?.24:.229,aa?.227:.178,dye(aa?0x5886a3:0x66503a,3)],
    [x,y+.044,front,aa?.171:.166,aa?.111:.081,aa?0xa3c7ce:0x826549],
  ],6,TOP,Surface.Alloy,Surface.Rivet);
  const w=aa?.117:.099;
  enamel(f,"z",[[x-w,y+.019,front+.01],[x+w,y+.019,front+.01],
    [x+w*.816,y+.081,front+.01],[x-w*.816,y+.081,front+.01]],
    aa?0x67d0ea:0xe17139);
  f.pose=prior;
}

function biped(f:Form,l:Look):void {
  for(const s of SIDES) leg(f,l,s,0);
  f.pose=BREATHE;
  const aa=l.id==="aa_mech", apex=l.id==="singularity_colossus", swarm=l.id==="swarm_titan";
  const stellar=l.id==="stellar_siege_titan";
  const torso:Section[]=[
    [0,.882,.014,aa?.262:.366,.231,dye(0x766049,2)],
    [0,1.092,.011,aa?.204:.253,.211,JOINT],
    [0,1.439,.045,aa?.418:f.close?.567:.491,f.close?.359:.324,
      dye(apex?0x302c46:swarm?0x643451:stellar?0x483b42:aa?0x416578:0x59483a,2)],
    [0,1.679,-.063,aa?.299:.399,.278,dye(apex?0xb69c77:swarm?0xac6375:stellar?0xbc905b:l.shell,2)],
  ];
  if(f.close)armour(f,1,"chest",torso,apex||stellar||swarm?Surface.Casing:Surface.Skin,TOP);
  else f.loft("y",torso,4,TOP,Surface.Grain);
  f.surface=Surface.Grain;
  if(apex || swarm || stellar) {
    heart(f,l);
    const light=apex?0x4ed6fa:swarm?0xff8a91:0x85eaea;
    const helm=apex?0x454158:swarm?0x702d54:0x56464a;
    if(f.close){
      // Narrow wedge under a high swept crown. The eye ridges sit
      // in front of the cheek guards and taper toward the temples.
      armour(f,1,"helm",[
        [0,1.647,.184,.126,.147,JOINT],
        [0,1.863,.117,swarm?.252:.226,.214,helm],
        [0,apex?2.162:swarm?2.011:2.211,apex?-.172:-.061,0,0,apex?0xb4d0ed:GILT],
      ]);
      for(const s of SIDES) {
        const plume=apex?.222:swarm?.367:.12;
        f.shaft([s*.093,1.787,.187],[s*plume,apex?2.089:swarm?1.974:2.149,-.079],.123,
          apex?0xae7845:swarm?0xcd7486:0xd5a65d,0,PEARL,3,OPEN);
        if(apex)enamel(f,"z",[[0,1.834,.384],[s*.093,1.931,.265],
          [s*.112,2.098,-.065],[0,1.922,.319]],0xe9b361,Surface.Casing);
        const visor=f.mark;
        enamel(f,"z",[[s*.012,1.798,.358],[s*.157,1.881,.293],[s*.126,1.926,.249],
          [s*.012,1.839,.368]],light);
        f.ornament(visor,"radiance");
        facet(f,s,[
          [.115,1.493,.326],[.491,1.621,.171],[.381,1.788,-.072],
          [.183,1.591,.256],[.337,1.606,.359],
        ],JOINT,apex?0xbda788:swarm?0xa15b6d:GILT,apex?PEARL:swarm?0xeebda2:0xd7be90);
      }
    }else f.loft("y",[
      [0,1.621,.075,.148,.177,JOINT],
      [0,1.827,.136,.186,.186,light],
      [0,2.127,-.078,0,0,apex?GILT:l.shell],
    ],3,OPEN,Surface.Grain);
  } else {
    const sight=aa?0x4cb5e8:0xfc7d31;
    f.loft("z",[
      [0,1.506,.202,aa?.207:.257,.161,JOINT],
      [0,1.499,.409,aa?.129:.187,.069,f.close?0x26273a:sight],
    ],4,TOP,Surface.Alloy,Surface.Grain);
    if(f.close) {
      const slit=f.mark;
      enamel(f,"z",[[-.173,1.483,.421],[.173,1.483,.421],
        [.099,1.539,.422],[-.098,1.539,.422]],sight);
      f.ornament(slit,"radiance");
      for(const s of SIDES)facet(f,s,[
        [.077,1.143,.272],[.41,1.397,.278],[.368,1.531,.281],[.091,1.311,.34],[.24,1.322,.407],
      ],JOINT,sight,aa?0x92ebf8:0xffa638,Surface.Grain);
      enamel(f,"y",[[0,1.692,-.291],[-.211,1.692,-.105],[0,1.692,.155],[.21,1.692,-.105]],
        aa?0x459fe1:0xcf5f21,aa?Surface.Star:Surface.Wings);
    }
  }
  if(f.close) {
    const hem=f.mark;
    const gilt=apex?0xf2ba68:stellar?0xd3a057:swarm?0xf78455:l.trim;
    const y=apex?.467:aa?.724:swarm?.593:.643;
    const w=apex?.169:stellar?.139:swarm?.112:.127;
    const h=y+.126;
    for(const side of SIDES) {
      const j=f.mark;
      const dark=dye(tint(l.cloth,side<0?.669:.833),5);
      const tile=Surface.Mantle;
      f.vertex(-w,1.109,.237,dark,1,f.pose,.015,.995,tile);
      f.vertex(-w*.922,h,.398,dark,1,f.pose,.009,.106,tile);
      f.vertex(0,y,.461,gilt,1,f.pose,.5,0,tile);
      f.vertex(w*.922,h,.398,dark,1,f.pose,.992,.106,tile);
      f.vertex(w,1.109,.237,dark,1,f.pose,.982,.995,tile);
      for(let i=1;i<4;i++)f.triangle(j,j+i+(side<0?1:0),j+i+(side<0?0:1));
    }
    enamel(f,"z",[[0,h-.017,.422],[w*.72,h+.078,.389],[0,h+.132,.36],[-w*.72,h+.078,.389]],gilt,Surface.Knot);
    f.drape(hem,1.109,1.109-y);
    f.surface=Surface.Grain;
  }
  if(stellar || aa) {
    const start=f.mark;
    if(f.close) {
      const halo:Strip=[];
      for(let i=0;i<=8;i++) {
        const a=(i/8-.5)*3.418, dx=Math.sin(a),dy=Math.cos(a);
        const crown=i===4;
        const outer=aa?.608:.718;
        const inner=outer-(aa?.069:crown?.149:.101);
        halo.push([[outer*dx,1.676+(outer+(crown?.062:0))*dy,-.291-.116*dy],
          [inner*dx,1.676+inner*dy,-.32-.098*dy],aa?0x70ccf6:0xf7c06e,aa?0x326b9e:0x975123]);
      }
      f.surface=Surface.Casing;
      f.ribbon(halo);
      f.surface=Surface.Grain;
      f.loft("y",[[0,aa?2.18:2.229,-.421,0,0,aa?0x399edf:GILT],
        [0,aa?2.289:2.388,-.424,.093,.064,aa?0x74dfff:0xba7c45],
        [0,aa?2.401:2.565,-.431,0,0,PEARL]],4,OPEN,Surface.Grain);
    }
    else {
      const hue=aa?0x69caff:0xffb25f;
      f.loft("x",[
        [-.671,1.584,-.361,0,0,hue],
        [-.448,2.073,-.361,.088,.096,hue],
        [0,2.216,-.361,.076,.098,PEARL],
        [.448,2.073,-.361,.088,.096,hue],
        [.671,1.584,-.361,0,0,hue],
      ],3,OPEN,Surface.Grain);
    }
    f.drape(start,1.67,.616,"ornament");
  }
  for(const s of SIDES) {
    f.pose=BREATHE;
    if(aa) {
      if(f.close)pylon(f,s,true);
      else pod(f,l,s*.558,1.468,-.085,.417,.425,.579);
      f.shaft([s*.574,1.314,-.086],[s*.919,2.002,-.316],.179,dye(0xe4f2ff,4),0,l.glass,3,OPEN);
      if(f.close)f.loft("y",[
        [s*.458,1.244,.113,0,0,0x34678c],
        [s*.694,1.59,-.068,.144,.138,0xa9bacb],
        [s*.836,2.092,-.286,0,0,0x5ba2ed],
      ],4,OPEN,Surface.Grain);
    } else {
      if(swarm) wing(f,l,s);
      if(apex) crescent(f,s);
      gauntlet(f,l,s);
      if(l.id==="combat_walker"&&f.close)pylon(f,s,false);
    }
  }
}

export function walker(f:Form,l:Look):void {
  f.surface=Surface.Ceramic;
  if(l.id==="plasma_suppressor") tripod(f,l);
  else if(l.id==="siege_walker" || l.id==="laser_aa_walker") crawler(f,l);
  else {
    const start=f.mark;
    biped(f,l);
    const {scale}=walkerProfile(l.id);
    // Keep large neighbours legible in a one-tile formation. Apex
    // machines gain stature rather than giant overlapping shoulder spans.
    f.fit(start,scale,0,0,0,scale*.824,scale*.883);
  }
  f.pose=REST;
}
