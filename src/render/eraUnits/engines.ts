import { sprungPanel } from "./ornamentMotion";
import { Surface } from "./surfaces";
import { barrel, wheel } from "./chassis";
import { enamel, inlay, pennant } from "./filigree";
import { BOTH, Form, OPEN, RECOIL, REST, SIDES, dye, tint, type Motion, type Point } from "./form";
import { draughtOx } from "./riders";
import type { Look } from "./wardrobe";

const OAK=0x98623c, BEAM=0x593822, IRON=0x48403a, STONE=0x8b7f70;

function axle(f:Form,l:Look,x:number,z:number,r:number):void {
  const rim=l.period<=7?BEAM:IRON;
  const motif=l.id==="copper_war_cart"?Surface.Rosette:l.id==="torsion_catapult"?Surface.Sun:
    l.id==="trebuchet"?Surface.Laurel:l.id==="gatling_team"?Surface.Sun:Surface.Wheel;
  const hub=l.id==="copper_war_cart"?0xdc7f4e:l.period<8?l.trim:l.metal;
  const stripe=r<.25?undefined:l.id==="field_cannon"?0xbd4829:l.period<=4?0xdb8140:0xc49163;
  for(const s of SIDES)wheel(f,s,x,r+.02,z,r,.134,hub,rim,motif,stripe);
}

// The ram beam drives through the front of the carriage at contact.
export const RAM_STROKE:Motion=[0,0,.284];

/** The sculpted crew ride on the existing vehicle. Both occupants share
 * the cart suspension and its confirmed action, with no extra actors. */
function crew(f:Form,l:Look,x:number,y:number,z:number):void {
  const bronze=l.id==="copper_war_cart", skin=bronze?0xd79767:0xdeae8a;
  const tunic=bronze?(x<0?0xaa3e2e:0xf3da9f):0x30456a;
  const helmet=bronze?(x<0?0xb56832:0xe6b659):0x343d51;
  if(!f.close) {
    f.loft("y",[[x,y,z,.189,.119,dye(l.cloth,4)],[x,y+.322,z+.042,.171,.129,tunic],
      [x,y+.572,z+.06,0,0,helmet]],3);
    if(bronze) {
      const spear=f.mark;
      f.shaft([x+.124,y+.193,z+.153],[x+.124,y+.944,z+.329],.069,l.metal,0,l.trim,3,OPEN);
      f.articulate(spear,"thrust",y+.284,z+.05);
    }
    return;
  }
  f.loft("y",[
    [x,y,z,.15,.116,dye(tint(l.cloth,.62),3)],
    [x,y+.314,z+.044,.212,.133,tunic],
    [x,y+.378,z+.068,.091,.089,bronze?0xebc174:skin],
  ],5,OPEN,bronze?Surface.Scale:Surface.Tunic);
  f.loft("y",[
    [x,y+.355,z+.079,.084,.093,skin],
    [x,y+.524,z+.075,.126,.118,skin],
  ],6,OPEN,Surface.Face);
  f.loft("y",[
    [x,y+.499,z+.074,.142,.135,bronze?0x64371f:0x151825],
    [x,y+.554,z+.065,.133,.131,helmet],
    [x,y+.68,z+.043,0,0,bronze?0xffdb82:0x424865],
  ],6,OPEN,Surface.Helmet);
  if(!bronze) {
    enamel(f,"y",[[x-.111,y+.507,z+.157],[x+.111,y+.507,z+.157],
      [x+.066,y+.478,z+.247],[x-.066,y+.478,z+.247]],0x26202a);
    // Stitched cuff, sleeve and two hands reach the existing seat grips.
    f.surface=Surface.Tunic;
  }
  for(const s of SIDES) {
    const arm=f.mark;
    const dx=x+s*.161;
    const wrist=bronze&&s>0?y+.246:y+.162;
    f.bend([
      [[dx,y+.298,z+.044],.073,dye(tunic,4)],
      [[x+s*.204,y+.177,z+.131],.057,bronze?skin:0xffdb86],
      [[dx,wrist,z+.289],.049,skin],
    ],3);
    if(bronze&&s>0) {
      f.shaft([dx,y+.09,z+.281],[dx,y+.984,z+.339],.028,BEAM,0,0xe29d4b,3,OPEN);
      f.articulate(arm,"thrust",y+.298,z+.044);
    }
  }
  f.surface=Surface.Timber;
}

function chariot(f:Form,l:Look):void {
  for(const s of SIDES) draughtOx(f,s*.285);
  f.surface=Surface.Timber;
  f.shaft([-.568,.633,.847],[.568,.633,.847],.054,dye(BEAM,2),.054,dye(OAK,2),3);
  if(f.close) f.shaft([0,.37,-.436],[0,.628,.83],.051,BEAM,.054,OAK);
  axle(f,l,.537,-.53,.326);
  f.block(0,.504,-.527,.999,.471,.852,dye(OAK,4),.963,f.close?OPEN:1,Surface.Knot);
  if(f.close) {
    f.block(0,.735,-.527,1.014,.047,.854,dye(l.metal,2));
    const cloth=f.mark;
    for(const s of SIDES) {
      const x=s*.511;
      enamel(f,"x",[[x,.754,-.241],[x,.754,-.787],[x,.486,-.707],[x,.479,-.322]],
        0xffc270,Surface.Palmette);
    }
    f.drape(cloth,.754,.276);
  }
  for(const s of SIDES) crew(f,l,s*.208,.71,s<0?-.605:-.467);
}

function wagon(f:Form,l:Look):void {
  const ram=l.id==="battering_ram";
  for(const s of SIDES)axle(f,l,.527,.552*s,.245);
  f.block(0,.356,0,.949,.201,1.722,dye(tint(OAK,.794),1));
  if(ram) {
    f.pose=RAM_STROKE;
    f.loft("z",[
      [0,.55,-.917,.166,.156,BEAM],
      [0,.562,1.064,.156,.169,OAK],
      [0,.607,1.247,.222,.236,l.metal],
      [0,.54,1.489,.117,.127,l.trim],
    ],f.close?6:4,BOTH,Surface.Timber,Surface.Rivet);
    for(const s of SIDES) {
      // Swept copper horns and dark glass eyes travel with the carved head.
      const horn:Point=[s*.309,.808,1.198];
      f.shaft([s*.133,.687,1.274],horn,.079,l.metal,.054,l.trim,3,OPEN);
      if(f.close) {
        f.shaft(horn,[s*.311,.64,1.037],.055,l.trim,0,l.metal,3,OPEN);
        enamel(f,"x",[[s*.217,.666,1.26],[s*.17,.647,1.397],[s*.206,.705,1.282]],IRON);
      }
    }
    f.pose=REST;
    for(const s of SIDES) {
      // Keep the top of each post inside the roof and the bottom
      // of each brace within the wall. Neither joint needs a cap.
      f.loft("y",[[s*.469,.329,0,.051,.825,BEAM],
        [s*.448,1.012,0,.043,.811,BEAM]],4,OPEN,Surface.Timber);
      if(f.close)for(const i of SIDES)f.shaft([s*.348,1.081,i*.632],[s*.46,.417,i*.632],.091,OAK,0,BEAM,3,OPEN);
    }
    const rear=f.mark;
    f.surface=Surface.Mantle;
    f.fabric([[-.197,1.239,-.814],[.183,1.239,-.814],[.204,1.057,-1.207],
      [-.131,1.109,-1.226]],dye(0xc34128,5));
    f.drape(rear,-.814,.399,"flag");
    enamel(f,"z",[[-.241,.787,.938],[.241,.787,.938],[.215,1.191,.909],[-.215,1.191,.909]],
      0xf1bc6e,Surface.Laurel);
  }else{
    f.block(0,.588,0,.955,.301,1.657,dye(OAK,3));
    if(f.close)for(const s of SIDES)for(const z of [-.692,0,.692]) {
      enamel(f,"x",[[.483*s,.415,z-.033],[.483*s,.415,z+.033],
        [.483*s,.75,z+.041],[.483*s,.75,z-.041]],IRON);
    }
  }
  f.surface=ram?Surface.Rivet:Surface.Mantle;
  const cloth=ram?IRON:0x852d30;
  f.loft("y",[
    [0,ram?.899:.719,0,.531,.902,tint(cloth,.682)],
    [0,1.04,0,.495,.917,dye(cloth,2)],
    [0,1.243,0,.238,.867,dye(tint(cloth,1.129),1)],
  ]);
  if(f.close)for(const i of [-1,0,1]) {
    const z=i*.693;
    f.ribbon([
      [[-.526,1.017,z-.061],[-.526,1.017,z+.062],BEAM,BEAM],
      [[-.242,1.261,z-.061],[-.242,1.261,z+.062],l.metal,l.trim],
      [[.242,1.261,z-.061],[.242,1.261,z+.062],l.metal,l.trim],
      [[.526,1.017,z-.061],[.526,1.017,z+.062],BEAM,BEAM],
    ],false);
  }
  const harness=f.mark;
  for(const s of SIDES) {
    const x=s*.548;
    enamel(f,"x",[[x,.973,-.317],[x,.973,.289],[x,.533,.226],[x,.529,-.257]],
      dye(l.trim,5),ram?Surface.Laurel:Surface.Rosette);
    enamel(f,"x",[[x,.537,-.261],[x,.538,.225],[x,.403,0]],dye(0x9c3d25,3));
  }
  f.drape(harness,.973,.562);
  if(!ram) {
    barrel(f,l,0,.678,.547,.173,.833,.609);
    const crest=f.mark;
    enamel(f,"y",[[-.206,1.278,-.298],[.206,1.278,-.298],[.206,1.278,.287],[-.206,1.278,.287]],
      l.trim,Surface.Wings);
    f.drape(crest,.291,.591,"flag");
    if(f.close)for(const s of SIDES)f.block(s*.238,.879,.938,.256,.308,.071,dye(l.shell,3),.726);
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
    const cloth=f.mark;
    const drop=high?.721:.464;
    f.surface=high?Surface.Palmette:Surface.Sun;
    f.fabric([[s*.344,height-.121,-.061],[s*.344,height-.121,.336],
      [s*.423,height-drop,.434],[s*.423,height-drop-.067,-.168]],dye(l.trim,5));
    f.drape(cloth,height-.121,drop);
    f.surface=Surface.Timber;
    if(f.close) {
      const x=s*.485;
      enamel(f,"x",[[x,height-.153,.144],[x,height,.307],[x,height+.149,.144],[x,height,-.023]],
        high?0xf5c879:0xee8d45,high?Surface.Laurel:Surface.Knot);
    }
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
  if(!high && f.close)f.shaft([-.556,.386,-.46],[.556,.386,-.46],.128,dye(OAK,3),.128,0xe68c4d,5);
  if(high) {
    // Sling and lion standard hang from different rails. Keep the
    // standard below the full sweep of the counterweight.
    f.shaft([-.361,.699,.548],[.361,.699,.548],.052,BEAM,.052,OAK,3,OPEN);
    const standard=f.mark;
    f.surface=Surface.Sun;
    f.fabric([[-.263,.693,.582],[.263,.693,.582],[.209,.271,.849],
      [-.209,.271,.849]],0xf8c063);
    if(f.close)enamel(f,"z",[[-.123,.43,.758],[.123,.43,.758],[.142,.594,.658],
      [-.142,.594,.658]],0xc9732c,Surface.Palmette);
    f.drape(standard,.693,.446);
  }
}

function carriage(f:Form,l:Look):void {
  const id=l.id, howitzer=id==="heavy_howitzer", gatling=id==="gatling_team";
  const y=howitzer?.577:.469, z=gatling?.25:.126;
  axle(f,l,.446,z,gatling?.297:.388);
  for(const s of SIDES) {
    f.shaft([s*.39,.089,-.951],[s*.227,y-.061,z+.23],.076,dye(howitzer?l.shell:OAK,3),.084,BEAM,f.close?4:3);
  }
  f.block(0,y-.073,z,.661,.226,.554,dye(howitzer?l.metal:OAK,2));
  if(howitzer) {
    f.block(0,.709,.261,1.088,.513,.15,dye(l.shell,3),.824,1,Surface.Rivet);
    for(const s of SIDES) {
      const x=s*.312;
      f.pose=sprungPanel(s*.61,.79,true);
      enamel(f,"z",[[x-.106,.696,.356],[x+.106,.696,.356],
        [x+.106,.894,.354],[x-.106,.894,.354]],0xdaa76b,Surface.Star);
      if(f.close)inlay(f,"z",[x,.795,.365],.157,.159,.217,IRON,l.trim,8);
      f.pose=REST;
    }
  }else{
    const cloth=f.mark;
    f.surface=gatling?Surface.Sun:Surface.Rosette;
    for(const s of SIDES) {
      const x=s*.321;
      f.fabric([[x,y+.077,-.619],[x,y+.077,-.214],[x,y-.241,-.26],[x,y-.274,-.557]],
        dye(gatling?0xc2a163:0xc83127,3));
    }
    f.drape(cloth,y+.077,.33);
    if(f.close&&!gatling) {
      f.shaft([-.286,y-.078,-.151],[-.295,y+.203,-.156],.026,BEAM,.018,OAK,3,OPEN);
      pennant(f,[-.295,y+.19,-.156],.539,.213,0xf7deab,0xb63028);
    }
    f.surface=Surface.Timber;
  }
  if(gatling) {
    f.block(0,.309,-.419,.612,.113,.382,dye(BEAM,2),1,1,Surface.Timber);
    if(f.close) {
      for(const s of SIDES) {
        f.shaft([s*.26,.282,-.141],[s*.26,.531,-.637],.034,OAK,.023,BEAM,3,OPEN);
        f.shaft([s*.102,.368,-.48],[s*.131,.236,-.141],.079,0x2d3f56,.053,0x392321,3,OPEN);
      }
    }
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
