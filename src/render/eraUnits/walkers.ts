import { Surface } from "./surfaces";
import { barrel, pod } from "./chassis";
import { BREATHE, Form, OPEN, RECOIL, REST, SIDES, TOP, dye, tint, type Motion, type Section } from "./form";
import { arch, enamel, inlay } from "./filigree";
import type { Look } from "./wardrobe";
import { walkerProfile } from "./walkerProfiles";

const JOINT=0x221f30, CARBON=0x38334c, PEARL=0xf5ebd2, GILT=0xf1b664;

/** Dark heel, plated shin, exposed joint and narrower hip. The projecting
 * knee and ankle plate travel on the same foot phase as the original rig. */
function leg(f:Form,l:Look,s:number,end:number):void {
  const broad=end!==0, dir=s*(end || 1), x=s*(broad?.681:.406), z=end*.559+dir*.077;
  const stance:Motion=[dir*.235,.153,0], knee:Motion=[dir*.115,.083,.011];
  const apex=l.period===18, tall=l.id==="laser_aa_walker";
  const y=tall?1.113:.982;
  const swarm=l.id==="swarm_titan", stellar=l.id==="stellar_siege_titan";
  const plate=apex?0xa9a4c4:swarm?0x994971:stellar?0xa99c92:l.shell;
  const ankle=apex?0xc1acff:stellar?0xffba70:swarm?0xf9a8da:l.glass;
  const cases:Section[]=[
    [x,.041,z+.101,broad?.194:.226,.302,JOINT,stance],
    [x*.989,.197,z,.143,.169,dye(plate,1),stance],
    [x*.923,.544,z+(broad?.066:.136),.164,.165,dye(l.metal,2),knee],
    [x*.58,y,z*.411,.137,.129,JOINT,BREATHE],
  ];
  // The field shell joins the full foot ring directly to the knee.
  // Its signed travel, lift, shin bend and hip anchor are unchanged.
  if(!f.close) {
    cases.splice(1,1);
    cases[1]=[x*.952,.547,z+(broad?.098:.148),.218,.191,dye(plate,3),knee];
  } else if(!broad) {
    // The leg disappears into the hip before its tapered end. Keep
    // the joint dark while the shin and ankle catch the light.
    cases[3]=[x*.103,y+.493,z*.229,0,0,JOINT,BREATHE];
    cases.splice(1,0,[x,.108,z+.106,.209,.266,apex?GILT:l.trim,stance]);
  }
  f.loft("y",cases,f.close?(broad?4:5):3,OPEN,broad?Surface.Alloy:Surface.Grain);
  if(!f.close)return;
  f.pose=knee;
  if(!broad) {
    // Faceted greaves stand proud of the knee and taper into the ankle.
    f.loft("y",[
      [x,.186,z+.158,0,0,apex?GILT:JOINT],
      [x*.987,.55,z+.236,.176,.121,plate],
      [x*1.187,.794,z+.189,0,0,apex?PEARL:l.trim],
    ],4,OPEN,Surface.Grain);
    enamel(f,"z",[[x,.27,z+.236],[x-.067,.538,z+.383],
      [x,.671,z+.317],[x+.061,.538,z+.383]],ankle);
  } else {
    const gold=!tall && s===1 && end===1;
    f.loft("y",[
      [x,.212,z+.121,0,0,JOINT],
      [x*.983,.535,z+.116,.203,.203,gold?GILT:dye(l.shell,2)],
      [x*.827,.723,z+.059,tall?0:.156,tall?0:.158,gold?JOINT:tall?l.glass:l.shell],
    ],4,OPEN,Surface.Grain);
    if(gold)enamel(f,"x",[[x+.209,.511,z-.063],[x+.21,.511,z+.251],
      [x+.162,.598,z+.232],[x+.162,.598,z-.079]],0xffca4b);
  }
  f.pose=REST;
}

function tripod(f:Form,l:Look):void {
  for(let i=0;i<3;i++) {
    const x=Math.cos(i*Math.PI*2/3)*.769,z=Math.sin(i*Math.PI*2/3)*.769;
    const gait:Motion=[i===2?.15:-.15,.092,0];
    f.loft("y",[
      [x,.046,z,.079,.082,JOINT,gait],
      [x*.934,.425,z*.934,.169,.162,dye(l.shell,3),gait],
      [x*.302,.55,z*.302,.119,.127,JOINT,BREATHE],
    ],f.close?4:3,OPEN);
  }
  f.pose=BREATHE;
  f.loft("y",[
    [0,.291,0,.226,.221,JOINT],
    [0,.618,0,.518,.509,dye(CARBON,2)],
    [0,.887,0,.449,.429,dye(l.shell,3)],
    [-.049,1.076,-.065,.271,.267,PEARL,RECOIL],
  ],f.close?8:5,TOP,Surface.Ceramic,Surface.Scale);
  const dots=f.mark;
  for(let i=0;i<(f.close?9:5);i++) {
    const t=i*Math.PI*2/(f.close?9:5);
    const x=Math.cos(t)*.555,z=Math.sin(t)*.555;
    f.loft("y",[[x,.64,z,.058,.061,0xff9632],[x,.741,z,0,0,0xffff9a]],3,2,Surface.Grain);
  }
  f.ornament(dots,"orbit");
  if(f.close) {
    const honey=f.mark;
    inlay(f,"y",[-.05,1.087,-.065],.192,.182,.238,0xab553d,0xffbf4f,6);
    f.ornament(honey,"radiance");
  }
}

function crawler(f:Form,l:Look):void {
  const siege=l.id==="siege_walker";
  for(const s of SIDES) for(const end of SIDES) leg(f,l,s,end);
  f.pose=BREATHE;
  const y=siege?.887:1.021;
  f.loft("y",[
    [0,y-.259,0,.392,.493,JOINT],
    [0,y,0,.622,.667,dye(l.shell,4)],
    [0,y+.282,-.129,.494,.487,dye(l.metal,2)],
  ],f.close?6:4,TOP,Surface.Alloy,Surface.Rib);
  if(siege) {
    pod(f,l,0,y+.504,-.102,.967,.384,.838);
    const slit=f.mark;
    enamel(f,"z",[[-.241,y-.012,.673],[.241,y-.012,.673],[.173,y+.099,.562],[-.173,y+.099,.562]],0xffb03f);
    f.ornament(slit,"radiance");
    if(f.close)for(const s of SIDES) {
      f.loft("z",[[s*.691,y+.379,-.621,0,0,JOINT],[s*.588,y+.175,-.192,.174,.259,dye(l.shell,4)],
        [s*.551,y+.043,.433,.114,.096,GILT]],5,TOP,Surface.Ceramic,Surface.Rib);
    }
  } else {
    for(const s of SIDES) {
      barrel(f,l,s*.162,y+.245,.035,.092,1.036,.49);
      const fins=f.mark;
      for(let j=0;j<(f.close?3:1);j++) {
        const x=s*(.288+.143*j);
        f.loft("y",[[x,y+.158,-.253+j*.128,.128,.139,dye(CARBON,3)],
          [x*1.32,y+.974-j*.194,-.622+j*.128,0,0,0x6fffe0]],3,OPEN,Surface.Grain);
      }
      f.drape(fins,y,.8,"ornament");
      if(f.close) enamel(f,"x",[[s*.554,y,.446],[s*.568,y,-.492],[s*.487,y+.231,-.366]],l.glass);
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
  const crescent:Section[]=[];
  // Each cross section has a pair of thin inner edges and one wide
  // outside bevel. This gives the floating tips thickness edge-on.
  for(let i=0;i<6;i++) {
    const u=i*.2, t=(u-.51)*3.467, a=Math.cos(t);
    const half=i===0||i===5?0:Math.sin(Math.PI*u);
    const x=.744+a*.514-.088*half, y=1.932+Math.sin(t)*.507;
    crescent.push([s*x,y,-.254-.121*u,s*.179*half,s*.131*half,i===0||i===5?GILT:
      i===1||i===4?0xcbc7ff:0x9069fb]);
  }
  f.loft("y",crescent,3,OPEN,Surface.Grain);
  f.drape(start,1.86,.52,"ornament");
  const dial=f.mark;
  for(const d of SIDES) {
    const x=s*.808+d*.276;
    enamel(f,"z",[[x-.038,1.984,-.263],[x,1.914,-.263],[x+.038,1.984,-.263],[x,2.054,-.263]],0xffb44e);
  }
  f.ornament(dial,"halo",s*.808,1.984);
}

function wing(f:Form,l:Look,s:number):void {
  const fin=f.mark;
  for(let i=0;i<(f.close?2:1);i++) {
    // Tall swept petals, with the smaller lower tier opening into the
    // negative space between the shoulder and the nearest forearm.
    f.loft("y",[
      [s*.442,1.482,-.153,.125,.154,dye(l.shell,3)],
      [s*(.956+i*.055),2.047-i*.346,-.327,.297,.119,i?0x883b78:0xb76eaf],
      [s*(1.175+i*.274),2.481-i*.679,-.566,0,0,GILT],
    ],4,OPEN,Surface.Grain);
  }
  f.articulate(fin,"wing",1.816,-.062);
  if(f.close) {
    const stars=f.mark;
    for(let i=0;i<3;i++) {
      const x=s*(.863+i*.114),y=1.962+i*.112;
      f.loft("y",[[x,y-.059,-.208,.062,.062,0xf5c1ff],
        [x,y+.068,-.208,0,0,PEARL]],3,2,Surface.Grain);
    }
    f.ornament(stars,"wave");
  }
}

function gauntlet(f:Form,l:Look,s:number):void {
  const apex=l.id==="singularity_colossus", swarm=l.id==="swarm_titan", stellar=l.id==="stellar_siege_titan";
  const fist=apex || swarm;
  f.pose=BREATHE;
  const arm=f.mark;
  const shell=apex?PEARL:stellar?0xe7b681:swarm?0xcd8db6:l.shell;
  const rows:Section[]=[
    [s*.846,fist?.604:.866,fist?.476:.231,.121,.113,JOINT],
    [s*.801,1.095,.124,.128,.139,CARBON],
    [s*.631,1.521,-.052,.202,.216,dye(shell,3)],
    [s*.573,1.698,-.067,.151,.137,apex?GILT:l.metal],
  ];
  if(f.close) {
    rows.splice(1,0,[s*.855,fist?.887:1.002,.287,.189,.186,apex?0x877d91:dye(shell,3)]);
    // The closed layered shoulder covers the top ring. Join its lower
    // socket directly to a single dark elbow, avoiding a buried cap.
    rows[2]=[s*.748,1.183,.025,.112,.125,JOINT];
    rows.pop();
    if(!fist&&!stellar)rows[0]=[s*.831,.758,.251,0,0,JOINT];
  }
  f.loft("y",rows,f.close?4:3,OPEN,apex||swarm?Surface.Grain:Surface.Alloy);
  const crest=l.id==="combat_walker"?0xff6b28:apex?PEARL:shell;
  if(f.close) {
    // Layered pauldrons are attached to the arm socket. The blade crest
    // sweeps backward, leaving negative space beside the head and elbow.
    const mantle:Section[]=[
      [s*.387,1.48,.204,0,0,CARBON],
      [s*.606,1.609,.077,.173,.207,crest],
      [s*.844,1.758,-.061,.12,.19,tint(crest,.843)],
      [s*1.124,1.811,-.237,0,0,GILT],
    ];
    f.loft("x",s>0?mantle:mantle.reverse(),3,OPEN,Surface.Grain);
    const under:Section[]=[
      [s*.443,1.318,.227,0,0,apex?0x8867ff:crest],
      [s*.755,1.504,.078,.164,.223,dye(JOINT,2)],
      [s*1.061,1.516,.044,0,0,GILT],
    ];
    f.loft("x",s>0?under:under.reverse(),3,OPEN,Surface.Alloy);
    f.surface=Surface.Grain;
    f.shaft([s*.513,1.526,.271],[s*1.047,1.779,-.066],.069,GILT,0,PEARL,3,OPEN);
    if(fist) {
      f.loft("y",[
        [s*.839,.627,.53,0,0,GILT],
        [s*.964,.919,.362,.172,.153,apex?0xc0bace:shell],
        [s*1.094,1.26,.209,0,0,PEARL],
      ],5,OPEN,Surface.Grain);
      enamel(f,"z",[[s*.844,.681,.553],[s*1.032,.918,.521],[s*1.068,1.145,.346],
        [s*.914,.911,.541]],apex?0x6445e7:0xff9ad4);
      for(const t of SIDES)f.shaft([s*.849+t*.071,.651,.471],[s*.812+t*.079,.428,.645],.116,
        0x615162,.047,GILT,3,OPEN);
    }
  } else if(apex || l.id==="combat_walker") {
    f.shaft([s*.615,1.533,.016],[s*.971,1.946,-.171],.187,crest,0,apex?GILT:0xff9239,3,OPEN);
  }
  if(!fist) {
    if(stellar && f.close) {
      for(const i of SIDES) barrel(f,l,s*.727+i*.089,1.003,.239,.069,.891,-.091);
    } else barrel(f,l,s*.727,1.003,.239,.109,.891,-.091);
  }
  f.articulate(arm,fist?"gauntlet":"bracer",1.52,0);
}

function heart(f:Form,l:Look):void {
  const apex=l.period===18, swarm=l.id==="swarm_titan";
  const gold=apex?0xffbe4e:l.trim;
  const gem=f.mark;
  f.loft("z",[
    [0,1.414,.322,.198,.204,apex?0x342069:JOINT],
    [0,1.433,.471,.112,.129,swarm?0xda658c:apex?0x6731d9:0x138b9f],
    [0,1.452,.531,0,0,apex?0xf9d9ff:0xafffff],
  ],f.close?6:4,OPEN,Surface.Grain);
  f.ornament(gem,"radiance");
  if(!f.close)return;
  if(apex)inlay(f,"z",[0,1.421,.421],.238,.241,.285,0xd78b31,0xffdd85,8);
  const spokes=swarm?6:4;
  for(let i=0;i<spokes;i++) {
    const t=Math.PI*2*i/spokes,c=Math.cos(t),s=Math.sin(t),r=swarm?.306:i===3?.426:.389;
    f.shaft([c*.161,1.429+s*.161,.466],[c*r,1.429+s*r,.389],swarm?.117:.096,
      swarm?0xe6aadd:gold,0,PEARL,3,OPEN);
  }
}

function biped(f:Form,l:Look):void {
  for(const s of SIDES) leg(f,l,s,0);
  f.pose=BREATHE;
  const aa=l.id==="aa_mech", apex=l.id==="singularity_colossus", swarm=l.id==="swarm_titan";
  const stellar=l.id==="stellar_siege_titan";
  f.loft("y",[
    [0,.791,0,.342,.221,dye(l.metal,2)],
    [0,1.057,0,.247,.245,JOINT],
    [0,1.421,.032,f.close?.529:.478,f.close?.368:.315,dye(apex?CARBON:l.shell,2)],
    [0,1.641,-.038,.406,.268,dye(apex?0xa9a3b4:l.shell,2)],
  ],f.close?5:4,TOP,Surface.Grain);
  f.surface=Surface.Grain;
  if(apex || swarm || stellar) {
    heart(f,l);
    f.loft("y",[
      [0,1.621,.075,.151,.173,JOINT],
      [0,1.817,.156,.188,.169,apex?0x485998:l.glass],
      [0,2.124,-.082,0,0,apex?GILT:l.shell],
    ],f.close?5:3,OPEN,Surface.Grain);
    if(f.close)for(const s of SIDES) {
      f.shaft([s*.096,1.773,.226],[s*.277,2.088,-.181],.103,GILT,0,PEARL,3,OPEN);
      const visor=f.mark;
      enamel(f,"z",[[0,1.747,.339],[s*.159,1.838,.26],[s*.128,1.881,.259],
        [0,1.804,.353]],apex?0x46d1ff:l.glass);
      f.ornament(visor,"radiance");
      f.shaft([s*.148,1.419,.305],[s*.532,1.763,-.032],.123,apex?PEARL:l.metal,0,GILT,3,OPEN);
    }
  } else {
    f.loft("z",[[0,1.49,.192,.261,.137,JOINT],[0,1.49,.399,.172,.056,f.close?0x19566a:aa?0x67ceff:0xef823d]],
      4,TOP,Surface.Grain);
    if(f.close) {
      const slit=f.mark;
      enamel(f,"z",[[-.177,1.476,.409],[.179,1.476,.409],[.103,1.544,.412],[-.103,1.544,.412]],
        aa?0x56b5ee:0xff8047);
      f.ornament(slit,"radiance");
      for(const s of SIDES)enamel(f,"z",[[s*.451,1.479,.252],[s*.074,1.162,.343],
        [s*.177,1.184,.357],[s*.446,1.356,.238]],aa?0x8addff:0xff7c3a);
      enamel(f,"y",[[0,1.648,-.259],[-.212,1.648,-.082],[0,1.648,.201],[.212,1.648,-.082]],
        aa?0x368fe3:0xf16731,aa?Surface.Star:Surface.Wings);
    }
  }
  if(f.close) {
    const hem=f.mark;
    f.surface=Surface.Wings;
    f.ribbon([
      [[-.171,1.064,.26],[.171,1.064,.26],dye(l.cloth,5),dye(l.cloth,5)],
      [[-.129,.623,.356],[.149,.664,.356],dye(l.cloth,5),dye(l.cloth,5)],
      [[-.026,.452,.422],[.067,.472,.422],l.trim,l.trim],
    ]);
    f.drape(hem,1.064,.603);
    f.surface=Surface.Grain;
  }
  if(stellar || aa) {
    const start=f.mark;
    if(f.close)arch(f,"z",[0,1.673,-.361],.632,.578,.074,aa?0x315cf5:0x9a4f24,
      aa?0x69caff:0xffb25f,8,-.017,.517);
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
      pod(f,l,s*.558,1.468,-.085,.417,.425,.579);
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
      if(l.id==="combat_walker" && f.close) pod(f,l,s*.528,1.744,-.156,.314,.259,.391);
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
