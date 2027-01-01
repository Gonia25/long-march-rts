import { Surface } from "./surfaces";
import { barrel, pod } from "./chassis";
import { BOTH, BREATHE, Form, OPEN, RECOIL, REST, SIDES, TOP, dye, tint, type Motion, type Section } from "./form";
import type { Look } from "./wardrobe";
import { walkerProfile } from "./walkerProfiles";

const JOINT=0x282731;

/** The shin and foot move together, while the hip stays seated in the frame. */
function leg(f:Form,l:Look,s:number,end:number):void {
  const broad=end!==0, dir=s*(end || 1), x=s*(broad?.674:.443), z=end*.559+dir*.077;
  const stance:Motion=[dir*.235,.153,0], knee:Motion=[dir*.115,.083,.011];
  const cases:Section[]=[
    [x,.039,z+.068,.176,.228,JOINT,stance],
    [x,.185,z,.154,.152,l.shell,stance],
    [x*.918,.614,z+(broad?.069:.164),.152,.165,l.metal,knee],
    [x*.602,.972,z*.421,.141,.127,JOINT,BREATHE],
  ];
  if(f.close) cases.splice(2,0,[x,.431,z+.045,.114,.137,tint(l.shell,.76),knee]);
  f.loft("y",cases,f.close?4:3,OPEN,Surface.Rib);
  if(f.close && !broad) {
    f.pose=knee;
    f.loft("y",[
      [x,.42,z+.172,.116,.097,tint(l.shell,.699)],
      [x*.935,.636,z+.222,.171,.167,dye(l.shell,4)],
      [x*.912,.769,z+.147,.133,.118,l.metal],
    ],4);
  }
}

function tripod(f:Form,l:Look):void {
  for(let i=0;i<3;i++) {
    const x=Math.cos(i*Math.PI*2/3)*.598,z=Math.sin(i*Math.PI*2/3)*.598;
    const gait:Motion=[i===2?.15:-.15,.092,0];
    f.loft("y",[
      [x,.046,z,.059,.058,JOINT,gait],
      [x*.879,.399,z*.879,.139,.117,l.shell,gait],
      [x*.478,.583,z*.478,.068,.093,l.metal,BREATHE],
    ],f.close?4:3);
  }
  f.pose=BREATHE;
  f.loft("y",[
    [0,.269,0,.233,.24,JOINT],
    [0,.601,0,.496,.473,dye(l.shell,3)],
    [0,.991,0,.342,.337,dye(l.metal,2)],
    [0,1.041,0,.252,.265,l.glass,RECOIL],
    [0,1.269,0,0,0,l.shell,RECOIL],
  ],f.close?8:5);
  if(f.close) for(const s of SIDES) {
    f.loft("y",[
      [s*.363,.377,0,0,0,l.lining],
      [s*.48,.701,0,.118,.262,dye(l.glass,4)],
      [s*.324,1.048,0,0,0,l.shell],
    ],4);
  }
}

function crawler(f:Form,l:Look):void {
  for(const s of SIDES) for(const end of SIDES) leg(f,l,s,end);
  f.pose=BREATHE;
  f.loft("y",[
    [0,.621,0,.311,.411,dye(JOINT,2)],
    [0,.886,0,.536,.651,dye(l.shell,4)],
    [0,1.203,-.131,.439,.476,dye(l.metal,2)],
  ],4);
  f.block(0,.97,.584,.318,.095,.115,l.glass);
  if(l.id==="siege_walker") {
    pod(f,l,0,1.413,-.082,.961,.347,.828);
    if(f.close) for(const s of SIDES) f.block(.537*s,.967,.074,.187,.301,.492,dye(l.shell,4),.741);
  } else {
    f.block(0,1.277,-.178,.609,.267,.53,dye(l.metal,3));
    for(const s of SIDES) barrel(f,l,s*.161,1.34,.039,.094,1.085,.462);
  }
}

function wing(f:Form,l:Look,s:number):void {
  if(!f.close) {
    f.fabric([[s*.524,1.886,-.07],[s*1.183,1.799,-.628],
      [s*1.243,1.231,-.713],[s*.689,1.516,-.327]],dye(l.glass,3));
    return;
  }
  for(let i=0;i<3;i++) {
    const y=1.902-i*.194, x=1.242-i*.062;
    f.loft("z",[
      [s*x,y-.236-i*.136,-.65,0,0,l.metal],
      [s*x*.79,y-.123,-.422,.156,.127,dye(l.glass,3)],
      [s*.478,y,-.056,.217,.133,l.shell],
    ],3,TOP);
  }
}

function gauntlet(f:Form,l:Look,s:number):void {
  const colossus=l.id==="singularity_colossus", swarm=l.id==="swarm_titan";
  f.pose=BREATHE;
  const arm=f.mark;
  if(!f.close) {
    const fist=swarm || colossus;
    f.loft("y",[
      [s*.708,fist?.728:.879,fist?.462:.29,.166,.218,fist?JOINT:l.metal],
      [s*.678,1.112,.175,.134,.182,l.lining],
      [s*.612,1.496,.012,.242,.258,dye(l.shell,3)],
      [s*.513,1.702,-.022,.161,.164,colossus?l.trim:l.metal],
    ],3);
    if(fist) f.articulate(arm,"gauntlet",1.52,0);
    else {
      barrel(f,l,s*.706,1.007,.234,.106,.847,-.096);
      f.articulate(arm,"bracer",1.52,0);
    }
    return;
  }
  f.shaft([s*.549,1.52,0],[s*.678,1.029,.094],.167,l.lining,.124,JOINT,4,TOP);
  f.loft("y",[
    [s*.582,1.311,0,.155,.223,dye(tint(l.shell,.73),3)],
    [s*.619,1.579,0,.241,.28,dye(l.shell,3)],
    [s*.506,1.737,-.022,.162,.199,colossus?l.trim:l.metal],
  ]);
  if(swarm || colossus) {
    f.loft("y",[
      [s*.711,.717,.45,.159,.157,JOINT],
      [s*.728,.883,.317,.199,.253,l.shell],
      [s*.677,1.128,.117,.146,.182,tint(l.metal,.892),BREATHE],
    ],4,BOTH);
    f.articulate(arm,"gauntlet",1.52,0);
    if(colossus) {
      f.loft("y",[
        [s*.572,1.653,.021,.216,.142,l.trim],
        [s*.704,1.851,-.252,0,0,l.shell],
      ],4);
    }
  } else {
    const twin=l.id==="stellar_siege_titan";
    f.block(s*.708,1.009,.223,.334,.365,.634,dye(l.metal,3),.816,BOTH);
    if(twin) {
      for(const i of SIDES) barrel(f,l,s*.707+i*.081,1.001,.236,.069,.883,-.126);
    } else barrel(f,l,s*.707,1.001,.236,.103,.843,-.094);
    f.articulate(arm,"bracer",1.52,0);
  }
}

function biped(f:Form,l:Look):void {
  for(const s of SIDES) leg(f,l,s,0);
  f.pose=BREATHE;
  const aa=l.id==="aa_mech", titan=l.id==="singularity_colossus", swarm=l.id==="swarm_titan";
  f.loft("y",[
    [0,.78,0,.343,.263,JOINT],
    [0,1.06,0,.304,.274,dye(tint(l.shell,.651),2)],
    [0,1.437,.014,.517,.375,dye(l.shell,2)],
    [0,1.682,-.04,.421,.27,l.shell],
  ],f.close?6:4);
  if(titan || swarm) {
    f.loft("z",[
      [0,1.354,.286,.213,.234,l.trim],
      [0,1.389,.421,.139,.148,0x6835b2],
      [0,1.406,.513,0,0,0xf1c5ff],
    ],f.close?7:4);
    f.loft("y",[
      [0,1.579,.076,.169,.183,JOINT],
      [0,1.783,.092,.173,.196,l.glass],
      [0,1.957,-.047,.098,.111,l.shell],
    ],4);
  } else {
    f.block(0,1.494,.347,.348,.088,.082,l.glass);
    if(f.close) f.block(0,1.639,.269,.48,.098,.276,l.metal,.81);
  }
  if(f.close) {
    f.fabric([[-.179,1.004,.296],[.179,1.004,.296],[.134,.463,.369],[-.12,.405,.396]],dye(l.cloth,5));
  }
  for(const s of SIDES) {
    f.pose=BREATHE;
    if(aa) pod(f,l,s*.565,1.618,-.085,.437,.494,.578);
    else {
      if(swarm) {
        const fin=f.mark;
        wing(f,l,s);
        f.articulate(fin,"wing",1.816,-.062);
      }
      gauntlet(f,l,s);
      if(l.id==="combat_walker" && f.close) pod(f,l,s*.548,1.815,-.094,.381,.278,.427);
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
