import { Surface } from "./surfaces";
import { barrel, wheel } from "./chassis";
import { BOTH, Form, OPEN, RECOIL, REST, SIDES, dye, tint, type Motion, type Point } from "./form";
import { draughtOx } from "./riders";
import type { Look } from "./wardrobe";

const OAK=0x98623c, BEAM=0x593822, IRON=0x48403a, STONE=0x8b7f70;

function axle(f:Form,l:Look,x:number,z:number,r:number):void {
  const rim=l.period<=7 ? BEAM : IRON;
  for(const s of SIDES) {
    wheel(f,s,x,r+.02,z,r,.134,l.metal,rim);
    if(!f.close || r<.25) continue;
    const spokes=f.mark,hub=x+.084;
    for(let i=0;i<3;i++) {
      const dy=Math.cos(i*Math.PI/3)*r*.792, dz=Math.sin(i*Math.PI/3)*r*.792;
      f.shaft([hub*s,r+.02+dy,z+dz],[hub*s,r+.02-dy,z-dz],.019,dye(BEAM,1),.019,dye(OAK,1),3,OPEN);
    }
    f.wheel(spokes,r+.02,z);
  }
}

// The ram beam drives through the front of the carriage at contact.
export const RAM_STROKE:Motion=[0,0,.284];

function crew(f:Form,l:Look,x:number,y:number,z:number):void {
  const bronze=l.period<=4;
  if(!f.close) {
    f.loft("y",[[x,y,z,.186,.11,dye(l.cloth,4)],[x,y+.366,z+.039,.125,.111,dye(l.cloth,3)],
      [x,y+.577,z+.11,0,0,BEAM]],3);
    if(bronze) {
      const spear=f.mark;
      f.shaft([x+.124,y+.193,z+.153],[x+.124,y+.944,z+.329],.069,l.metal,0,l.trim,3,OPEN);
      f.articulate(spear,"thrust",y+.284,z+.05);
    }
    return;
  }
  f.loft("y",[
    [x,y,z,.146,.11,dye(tint(l.cloth,.634),3)],
    [x,y+.296,z+.047,.164,.119,dye(l.cloth,3)],
    [x,y+.383,z+.044,.093,.072,0xb77f55],
  ],4,OPEN);
  f.loft("y",[
    [x,y+.345,z+.042,.075,.076,0xb78055],
    [x,y+.517,z+.065,.097,.097,bronze?0x463125:l.shell],
    [x,y+.581,z+.036,.061,.038,bronze?BEAM:l.shell],
  ]);
  const arm=f.mark;
  f.shaft([x+.144,y+.284,z+.05],[x+.134,y+.201,z+.262],.066,l.cloth,.05,0xb78055);
  if(bronze) {
    f.shaft([x+.134,y+.094,z+.251],[x+.134,y+.944,z+.329],.026,BEAM,.021,l.metal);
    f.articulate(arm,"thrust",y+.284,z+.05);
  }
}

function chariot(f:Form,l:Look):void {
  for(const s of SIDES) draughtOx(f,s*.285);
  f.surface=Surface.Timber;
  f.shaft([-.568,.633,.847],[.568,.633,.847],.054,dye(BEAM,2),.054,dye(OAK,2),4);
  if(f.close) f.shaft([0,.37,-.436],[0,.628,.83],.051,BEAM,.054,OAK);
  axle(f,l,.537,-.53,.326);
  f.block(0,.504,-.527,.999,.471,.852,dye(OAK,4),.963);
  if(f.close) f.block(0,.735,-.527,1.014,.047,.854,dye(l.metal,2));
  for(const s of SIDES) crew(f,l,s*.205,.685,-.532);
}

function wagon(f:Form,l:Look):void {
  const ram=l.id==="battering_ram";
  for(const s of SIDES) axle(f,l,.527,.552*s,.245);
  f.block(0,.356,0,.949,.201,1.722,dye(tint(OAK,.794),1));
  if(ram) {
    f.pose=RAM_STROKE;
    f.loft("z",[
      [0,.55,-.917,.166,.156,BEAM],
      [0,.562,1.064,.156,.169,OAK],
      [0,.585,1.247,.212,.209,l.metal],
      [0,.55,1.462,.104,.139,l.trim],
    ],f.close?6:4,BOTH);
    f.pose=REST;
    for(const s of SIDES) {
      f.block(s*.469,.669,0,.101,.679,1.645,BEAM);
      f.block(s*.528,.791,.071,.049,.39,.464,dye(l.cloth,5));
      if(f.close) {
        for(const i of SIDES) f.shaft([s*.46,.417,i*.632],[s*.348,1.081,i*.632],.067,OAK,.063,BEAM,4);
        f.pose=RAM_STROKE;
        f.shaft([s*.131,.634,1.269],[s*.279,.738,1.158],.05,l.metal,0,l.trim);
        f.pose=REST;
      }
    }
  } else {
    f.block(0,.588,0,.955,.301,1.657,dye(OAK,3));
    if(f.close) for(const s of SIDES) for(const z of [-.692,0,.692]) {
      f.block(.489*s,.568,z,.044,.39,.092,BEAM);
    }
  }
  f.surface=ram ? Surface.Rivet : Surface.Mantle;
  const cloth=ram?IRON:0x94714e;
  f.loft("y",[
    [0,ram?.899:.719,0,.531,.902,tint(cloth,.682)],
    [0,1.04,0,.495,.917,dye(cloth,2)],
    [0,1.243,0,.238,.867,dye(tint(cloth,1.129),1)],
  ]);
  if(f.close) for(const i of [-1,0,1]) f.loft("y",[
    [0,ram?.895:.711,i*.703,.539,.059,BEAM],
    [0,1.048,i*.703,.507,.061,ram ? STONE : BEAM],
    [0,1.26,i*.703,.247,.062,dye(l.metal,4)],
  ]);
  if(!ram) {
    // A bronze mortar projects through the armoured front of the breacher.
    barrel(f,l,0,.678,.547,.173,.833,.609);
    if(f.close) for(const s of SIDES) {
      f.block(s*.238,.879,.938,.256,.308,.071,dye(l.shell,3),.726);
    }
  }
}

/** Exposed A-frames and sling distinguish the counterweight silhouette from
 * the low torsion bed at tactical zoom. */
function engine(f:Form,l:Look):void {
  const high=l.id==="trebuchet";
  const height=high?1.47:.964;
  for(const s of SIDES) {
    axle(f,l,.484,s*.628,.194);
    f.block(s*.345,.294,0,.137,.152,1.907,dye(OAK,2));
    const pivot:Point=[s*.281,height,.145];
    f.shaft([s*.354,.296,-.773],pivot,.078,BEAM,.056,OAK,f.close?4:3,OPEN);
    f.shaft([s*.354,.296,.699],pivot,.072,OAK,.055,tint(OAK,1.209),f.close?4:3,OPEN);
    f.fabric([pivot,[s*.312,height-.389,-.111],[s*.326,height-.344,.299]],dye(l.cloth,5));
  }
  f.shaft([-.48,height,.144],[.48,height,.144],.078,BEAM,.078,OAK,f.close?5:3);
  f.pose=RECOIL;
  const start=f.mark;
  const arm:Point=[0,height-(high?.821:.371),high?-1.196:-.844];
  const tip:Point=[0,height+(high?.289:.477),high?.679:.461];
  f.shaft(arm,tip,.057,OAK,.086,BEAM,4,BOTH);
  if(high && f.close) {
    f.shaft(arm,[0,.306,-.484],.017,BEAM);
    f.block(0,.274,-.419,.335,.154,.391,dye(l.lining));
  } else if(!high && !f.close) {
    // A recessed cup stays on the arm. The stone belongs to the one
    // confirmed release and cannot remain baked onto the empty carriage.
    f.loft("y",[
      [0,tip[1]-.138,tip[2],.199,.191,BEAM],
      [0,tip[1]+.047,tip[2],.221,.213,OAK],
      [0,tip[1]-.015,tip[2],0,0,tint(BEAM,.54)],
    ],4);
  } else if(!high) {
    f.loft("y",[
      [0,tip[1]-.156,tip[2],.156,.168,BEAM],
      [0,tip[1]-.057,tip[2],.221,.203,OAK],
      [0,tip[1]+.081,tip[2],.163,.147,IRON],
      [0,tip[1]-.029,tip[2],0,0,tint(BEAM,.51)],
    ],6,BOTH);
  }
  f.swing(start,[0,height,.144],high ? "counterweight" : "torsion");
  if(high) {
    // The hanging block follows the arm tip, but stays upright throughout
    // its sweep. All its vertices carry the same anchor-relative offset.
    f.pose=[tip[1]-height,tip[2]-.144,-113/256];
    if(f.close) {
      f.shaft(tip,[0,height-.177,.679],.024,BEAM);
      f.block(0,height-.252,.679,.426,.291,.312,STONE,.906,BOTH);
    } else {
      f.shaft(tip,[0,height-.158,.679],.026,BEAM,.022,OAK,3,OPEN);
      f.block(0,height-.253,.679,.432,.277,.319,STONE);
    }
  }
  f.pose=REST;
  if(!high && f.close) f.shaft([-.556,.386,-.46],[.556,.386,-.46],.128,dye(OAK,3),.128,OAK,5);
}

function carriage(f:Form,l:Look):void {
  const id=l.id, howitzer=id==="heavy_howitzer", gatling=id==="gatling_team";
  const y=howitzer?.577:.469, z=gatling?.25:.126;
  axle(f,l,.446,z,gatling?.297:.388);
  for(const s of SIDES) {
    f.shaft([s*.39,.089,-.951],[s*.227,y-.061,z+.23],.076,dye(howitzer?l.shell:OAK,3),.084,BEAM,4);
  }
  f.block(0,y-.073,z,.661,.226,.554,dye(howitzer?l.metal:OAK,2));
  if(howitzer) {
    f.block(0,.709,.261,1.088,.513,.15,dye(l.shell,3),.824);
  }
  if(gatling) {
    crew(f,l,0,.336,-.435);
    for(const s of SIDES) barrel(f,l,s*.057,y+.108,-.107,.047,.924,.017);
    f.block(0,.714,.274,.12,.211,.159,l.trim,.836);
  } else barrel(f,l,0,y+.137,-.267,howitzer?.106:.186,howitzer?1.632:1.177,howitzer?.514:.277);
}

export function siege(f:Form,l:Look):void {
  f.surface=Surface.Timber;
  if(l.id==="copper_war_cart") chariot(f,l);
  else if(l.model==="cart") wagon(f,l);
  else if(l.model==="engine") engine(f,l);
  else carriage(f,l);
}
