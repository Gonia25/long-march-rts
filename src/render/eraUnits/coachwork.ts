import { enamel, inlay, type Strip } from "./filigree";
import { BOTH, OPEN, RECOIL, REST, SIDES, TOP, dye, tint, type Form, type Point, type Section } from "./form";
import { sprungPanel } from "./ornamentMotion";
import { Surface } from "./surfaces";

const IVORY=0xfedeb0;
export function coachStyle(id:string) {
  const jeep=id==="recon_jeep", car=id==="armored_car", radar=id==="weather_controller";
  const flak=id==="mobile_flak", half=flak||id==="recon_gun_truck", sam=id==="mobile_sam";
  const x=jeep?.376:car?.419:flak?.484:.461;
  const z=jeep?.763:car?.903:sam?1.071:.986;
  // Match March's rolling travel exactly, including the smaller scout.
  const y=jeep?.196:.245;
  const body=radar?0xb3d3d1:flak?0x454c58:sam?0x586058:jeep?0x86875e:car?0x91633e:0x86623d;
  const flash=radar?0x82e5ff:flak?0x92d4fe:sam?0x71a1ce:jeep?0xf2ca51:car?IVORY:0xffae38;
  const sill=jeep?.434:car?.498:radar?.513:flak?.566:.539;
  const roof=sill+(jeep?.262:car?.268:radar?.363:flak?.274:.311);
  // The windscreen, shell, and reflective marking inherit the same cab
  // suspension. The roof paint only differs in the sign of the weight.
  const cab=flak?sprungPanel(-.71,.59):sam?sprungPanel(.296,.54):REST;
  return {jeep,car,radar,flak,half,sam,x,y,z,body,flash,sill,roof,cab};
}
type Coach=ReturnType<typeof coachStyle>;

/** Glazed strip cropped from the shared port tile. The middle mullion,
 * a shaded upper edge and reflected sky fit one sloping pane. */
function pane(f:Form,corners:Point[],tintBlue:number,dual:boolean):void {
  const first=f.mark;
  for(let i=0;i<4;i++){
    const across=i===1||i===2;
    f.vertex(...corners[i]!,tintBlue,i<2?.783:1.196,f.pose,
      across?(dual?.588:.374):.238,i<2?.737:.271,Surface.Port,2);
  }
  f.patch([first,first+1,first+2,first,first+2,first+3]);
}

function scout(f:Form,c:Coach):void {
  const {sill,roof}=c;
  f.loft("y",[[0,sill-.036,.38,.313,.028,0x202721],[0,roof+.047,.295,.296,.027,0x867d5f]],
    4,TOP,Surface.Grain,Surface.Alloy);
  // A short rolled canvas cover leaves both lifted saddle backs clear.
  f.loft("y",[[0,sill-.012,-.503,.319,.214,dye(0x4d392d,4)],
    [0,sill+.124,-.518,.265,.151,dye(0xb99a63,3)]],4,TOP,Surface.Mantle,Surface.Timber);
  if(!f.close)return;
  pane(f,[[-.298,sill+.012,.409],[.298,sill+.012,.409],
    [.271,roof+.024,.341],[-.271,roof+.024,.341]],0x628f92,true);
  for(const s of SIDES) {
    const centre=s*.153;
    f.surface=Surface.Timber;
    f.ribbon([
      [[centre+.108,sill+.012,.193],[centre-.108,sill+.012,.193],0x4b3124,0x5a3823],
      [[centre+.122,sill+.029,-.108],[centre-.122,sill+.029,-.108],0x795039,0x663622],
      [[centre+.097,sill+.244,-.168],[centre-.097,sill+.244,-.168],0xa16e42,0x986a47],
    ]);
  }
  f.surface=Surface.Grain;
}

/** A sloped windscreen and two inset side lights. The scuttle grows
 * longer on the early car, then broadens into the weather van's canopy. */
function glazing(f:Form,c:Coach):void {
  const {car,radar,flak,cab,body,x,sill,roof}=c;
  const offset=car?-.107:flak?.38:radar?.316:.297;
  const base=car?.504:radar?.389:.322, summit=car?.343:radar?.256:.237;
  const rake=radar?.115:car?.049:.074, glass=radar?0x8eccd4:car?0x6b807c:0x5d848b;
  const low=sill+(roof-sill)*(car?.442:.29), high=roof-.048;
  const a=offset-rake*.344,b=offset-rake;
  const half=base*.928, wide=x*(car?.851:.827), thin=x*(radar?.72:.749);
  f.pose=cab;
  const cabin:Section[]=[
    [0,sill-.039,offset,x*.885,base,dye(body,3)],
    [0,high,b,thin,summit,tint(body,.612)],
    [0,roof,b,x*(radar?.781:.79),summit+.019,radar?0xfdf1cd:tint(body,1.171)],
  ];
  if(f.close)cabin.splice(1,0,[0,low,a,wide,half,tint(body,.926)]);
  f.loft("y",cabin,4,TOP,Surface.Alloy,Surface.Alloy);
  if(f.close){
    const wind=a+half+.012,cross=b+summit+.011;
    pane(f,[[-wide*.93,low,wind],[wide*.93,low,wind],
      [thin*.94,high,cross],[-thin*.94,high,cross]],glass,true);
    for(const s of SIDES) {
      const side:Point[]=[[s*(wide+.009),low,a+half*.813],[s*(wide+.009),low,a-half*.651],
        [s*(thin+.01),high,b-summit*.681],[s*(thin+.01),high,b+summit*.769]];
      pane(f,s>0?side:[side[1]!,side[0]!,side[3]!,side[2]!],tint(glass,.752),car);
    }
  }
  f.pose=REST;
}

function wing(f:Form,c:Coach,s:number,d:number):void {
  const {car,x,y,z}=c;
  const m=d*z*.61, h=y*2+.035;
  const base=car?0x816344:tint(c.body,.8), rim=car?0xd3a869:0xb59f62;
  const panel:Strip=[];
  for(const [t,lower] of [[1,.102],[.506,0],[-.73,.008],[-1,.089]] as const) {
    const k=m+t*(y+.04);
    panel.push([[s*(x+.113),h-lower,k],[s*(x-.134),h+.012-lower,k],rim,base]);
  }
  if(car)f.pose=sprungPanel(d*.867,.565);
  f.surface=Surface.Alloy;
  f.ribbon(s<0?panel:panel.reverse(),false);
  f.surface=Surface.Grain;
  f.pose=REST;
}

/** Grille, lights and painted panels sit directly on the rake of the
 * nose. The rear copper splashboard has its own secondary spring. */
function trim(f:Form,c:Coach):void {
  const {car,flak,jeep,half,sam,x,z,sill,flash}=c;
  if(!jeep) {
    const rear=car?.544:flak?.736:c.radar?.707:.643;
    const lip=z*.936;
    enamel(f,"y",[[-.209,sill+.009,rear],[.209,sill+.009,rear],
      [.168,sill+.009,lip],[-.168,sill+.009,lip]],tint(c.body,.91),car?Surface.Rib:Surface.Skin);
  }
  const bumper=half?sprungPanel(1,.917):REST;
  const front=z+.009,base=z*.967+.019;
  f.pose=bumper;
  enamel(f,"z",[[-x*.487,sill-.238,base],[x*.487,sill-.238,base],
    [x*.508,sill-.009,front],[-x*.508,sill-.009,front]],jeep?0x9f885c:0x796d5e,Surface.Rivet);
  for(const s of SIDES) {
    f.pose=bumper;
    const px=s*x*.693;
    enamel(f,"z",[[px-.046,sill-.116,front],[px+.046,sill-.116,front],
      [px+.038,sill-.039,front],[px-.038,sill-.039,front]],IVORY,Surface.Sun);
    if(half)enamel(f,"z",[[s*.091,sill-.254,base+.013],[s*.314,sill-.254,base+.013],
      [s*.072,sill-.159,front+.01],[0,sill-.159,front+.01]],flash);
    const side=s*(x*.973+.007);
    f.pose=car?sprungPanel(s*.132,.62,true):REST;
    enamel(f,"x",[[side,sill-.232,-.261],[side,sill-.232,.241],
      [side-s*.029,sill+.039,.192],[side-s*.029,sill+.039,-.301]],dye(flash,4),
      car?Surface.Knot:flak?Surface.Star:jeep?Surface.Sun:Surface.Wings);
    if(half) {
      // A narrow ribbed guard catches the sky over the dark rollers.
      const x=s*(c.x+.128);
      f.pose=REST;
      enamel(f,"x",[[x,.294,-.773],[x,.294,-.16],[x,.424,-.202],[x,.424,-.745]],
        flak?0x586372:0x8f623b,Surface.Rib);
    }
    if(half&&!flak) {
      f.pose=sprungPanel(-.88,.55);
      enamel(f,"y",[[s*.358,.51,-.827],[s*.582,.51,-.82],
        [s*.579,.51,-.374],[s*.356,.51,-.411]],0xd3924c,Surface.Rib);
    }
    if(car||jeep) {
      wing(f,c,s,1);
      wing(f,c,s,-1);
    }else if(half||sam) {
      f.pose=REST;
      enamel(f,"y",[[s*(x-.116),sill-.017,.298],[s*(x+.093),sill-.012,.364],
        [s*(x+.117),sill-.025,.797],[s*(x-.13),sill-.013,.911]],
        sam?0x586763:flak?0x5b6672:0x9d7843,Surface.Rib);
    }
  }
  f.pose=REST;
}

/** A pale fox above the early car's forward window. The two folded
 * ears and long muzzle stay readable when the thin enamel border mips out. */
export function fox(f:Form,h:number,z:number):void {
  enamel(f,"y",[[-.176,h,z-.097],[0,h,z-.173],[.176,h,z-.097],[0,h,z+.212]],
    dye(0x473533,2),Surface.Alloy);
  enamel(f,"y",[[-.112,h+.01,z-.036],[.112,h+.01,z-.036],[0,h+.01,z+.156]],0xfbda92);
  for(const s of SIDES) {
    enamel(f,"y",[[s*.148,h+.011,z-.141],[s*.137,h+.011,z+.018],
      [s*.011,h+.011,z-.019]],IVORY);
    enamel(f,"y",[[s*.113,h+.017,z+.011],[s*.056,h+.017,z+.074],
      [s*.017,h+.017,z+.061]],0x593322);
  }
}

export function coachwork(f:Form,c:Coach):void {
  const {jeep,car,x,z,sill,body}=c;
  f.loft("y",[
    [0,sill-.298,-.012,x*.981,z*.97,dye(tint(body,.622),2)],
    [0,sill,-.011,x*(car?.84:.874),z*1.011,dye(body,2)],
  ],4,TOP,Surface.Rib,Surface.Alloy);
  if(jeep)scout(f,c);
  else glazing(f,c);
  if(c.radar&&f.close) {
    const h=c.roof+.012;
    enamel(f,"y",[[0,h,-.003],[-.234,h,.159],[0,h,.417],[.234,h,.159]],0x357796,Surface.Star);
  }
  if(f.close)trim(f,c);
}

/** Painted sky arc, pearly dial and a little curling cloud mobile.
 * The dial, wave and vapour keep their original three independent clocks. */
export function weatherGlass(f:Form,metal:number):void {
  f.shaft([0,.477,-.527],[0,1.26,-.527],.149,dye(0x334358,2),.079,dye(metal,3),4,OPEN);
  const dish=f.mark;
  f.loft("z",[[0,1.248,-.704,0,0,0x263038],[0,1.338,-.411,.53,.432,0xd7e5da],
    [0,1.357,-.357,.472,.357,0x54abbd]],f.close?8:5,TOP,Surface.Alloy,Surface.Orbit);
  f.shaft([0,1.331,-.379],[0,1.489,-.164],.058,0x243444,.031,0xf5ca77,3,TOP);
  f.swing(dish,[0,1.237,-.51],"dish");
  const sky=f.mark;
  if(f.close){
    const arc:Strip=[];
    const mist=[0x576a78,0x94aaa9,0xc0c9b9,0xba9b60,0x938469];
    for(let i=0;i<=8;i++) {
      const k=i*Math.PI/8, a=Math.cos(k), b=Math.sin(k);
      arc.push([[.548*a,1.246+b*.604,-.633],[.661*a,1.252+b*.711,-.643],
        mist[Math.floor(i/2)]!,tint(mist[Math.floor(i/2)]!,1.29)]);
    }
    f.ribbon(arc);
  }else inlay(f,"z",[0,1.251,-.613],.611,.644,.226,0x7895aa,0xe2c69a,4,0,.5,true);
  f.ornament(sky,"wave");
  if(f.close) {
    // Barometric Pleat: seated ivory-gray folds on the physical instrument.
    const pleat=f.mark;const rows:Strip=[];
    for(let i=0;i<5;i++){const x=(i-2)*.122,y=1.255+.022*(i%2),z=-.353;
      rows.push([[x,y-.095,z],[x,y+.102,z+.035*(i%2)],0x8c998d,i%2?0xdfd5bd:0xafb8b2]);
    }
    f.ribbon(rows,false);f.ornament(pleat,"radiance");
  }
}

/** Clipped corners and a folded enamel crest on the modern roof case.
 * Keep emblem and shell on the same existing short stroke. */
export function roofCase(f:Form,c:Coach):void {
  const {cab,roof}=c;
  f.pose=RECOIL;
  f.loft("z",[
    [0,1.016,-.955,.447,.203,dye(0x45574b,3)],
    [0,1.267,.069,.461,.211,0x6c795d],
    [0,1.277,.093,.409,.162,0x373839],
  ],6,BOTH,Surface.Alloy,Surface.Rivet);
  const start=f.surface;
  f.surface=Surface.Wings;
  f.ribbon([
    [[-.247,1.224,-.699],[-.247,1.372,-.13],0x5c5844,0x7d643a],
    [[0,1.296,-.699],[0,1.449,-.13],0xb58648,0xdcb46a],
    [[.247,1.224,-.699],[.247,1.372,-.13],0x5c5844,0x7d643a],
  ],false);
  f.surface=start;
  f.pose=sprungPanel(cab[0],cab[1],true);
  inlay(f,"y",[0,roof+.009,.211],.174,.174,.249,0x2559b8,0x7edfff,8);
  inlay(f,"y",[0,roof+.01,.211],.086,.086,.343,0x226fa9,0xb4edf2,6);
  f.pose=REST;
}
