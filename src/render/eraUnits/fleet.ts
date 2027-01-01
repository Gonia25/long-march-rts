import { Surface } from "./surfaces";
import { FOAM, NET_RIM, VENT, petalPose } from "./ornamentMotion";
import { barrel } from "./chassis";
import { arch, chevron, enamel, inlay, pennant, type Strip } from "./filigree";
import { BOTH, Form, OPEN, SIDES, SWELL, TOP, dye, tint, type Motion, type Point, type Section } from "./form";
import type { Look } from "./wardrobe";

const OAK=0x92613a, DARK=0x56331e, SAIL=0xdbca9f, IRON=0x333a42, BRIDGE=0x455d69;

/** A launch shifts the hull on its waterline. Working tackle and ferries
 * use their own motion and never move the hull during a cargo pulse. */
export function hullMotion(l:Look):Motion {
  if(l.model==="raft" || l.id==="fishing_boat" || l.id==="steam_trawler" ||
    l.id==="auto_harvester_ship" || l.id==="troop_galley" || l.id==="steam_transport") return SWELL;
  return [0,-.031,l.model==="sub"?-.126:-.079];
}

function raft(f:Form,l:Look):void {
  const ferry=l.id==="log_ferry", length=ferry?.927:.811;
  if(f.close) {
    for(let i=-2;i<=2;i++) {
      const x=i*.189;
      f.shaft([x,.11,-length],[x,.11,length+.029*i],.096,i%2?DARK:OAK,.09,0xc0905e,4);
    }
  } else f.block(0,.091,0,.961,.188,length*2,OAK);
  for(const s of SIDES) {
    const z=s*length*.654;
    enamel(f,"y",[[-.51,.224,z-.059],[.51,.224,z-.059],[.51,.224,z+.059],[-.51,.224,z+.059]],
      dye(s<0?0xf9cf71:0x9e5433,4),Surface.Knot);
  }
  if(ferry) {
    f.block(0,.232,0,.877,.084,length*1.536,0xc49159,1,TOP,Surface.Timber);
    for(const s of SIDES) {
      f.shaft([s*.406,.267,.687],[s*.414,.428,-.711],.047,dye(DARK,2),.052,l.trim,3,OPEN);
      const oar=f.mark;
      f.shaft([s*.433,.394,-.376],[s*.837,.059,-.835],.037,OAK,.071,DARK);
      f.rigMotion(oar,.394,-.376,91);
    }
    const post:Point=[-.293,1.126,-.446];
    f.shaft([-.293,.183,-.446],post,.061,DARK,.031,OAK,3,OPEN);
    f.surface=Surface.Palmette;
    const fan=f.mark;
    // The marker is a splayed reed fan. The contrasting binding
    // remains visible even when the owner colour covers the lower reeds.
    f.ribbon([
      [[-.359,.954,-.446],[-.227,.954,-.446],OAK,OAK],
      [[-.701,1.254,-.418],[.112,1.254,-.418],dye(0xecc373,4),dye(0xecc373,4)],
      [[-.519,1.386,-.411],[-.071,1.386,-.411],0xfed675,0xfed675],
    ]);
    f.drape(fan,.994,-.365,"plume");
    if(f.close) {
      f.surface=Surface.Mantle;
      const roof=f.mark;
      f.fabric([[-.303,.872,-.633],[.352,.797,-.628],[.368,.566,.018],[-.294,.763,.088]],0xc76e41);
      f.drape(roof,.871,.329);
      f.shaft([.351,.176,-.63],[.351,.797,-.63],.037,OAK,.019,DARK,3,OPEN);
    }
  } else {
    f.loft("y",[
      [-.194,.164,-.308,.143,.163,DARK],[-.194,.314,-.308,.212,.211,dye(OAK,3)],
      [-.194,.531,-.309,.149,.153,l.trim],
    ],f.close?6:4,TOP,Surface.Check,Surface.Rosette);
    for(const s of SIDES)f.shaft([s*.369,.16,.51],[s*.307,.742,.229],.043,DARK,.032,OAK,3,OPEN);
    f.shaft([-.407,.742,.229],[.407,.742,.229],.026,OAK,.021,DARK,3,OPEN);
    const net=f.mark;
    f.surface=Surface.Check;
    f.ribbon([
      [[-.197,.286,.536],[.197,.286,.536],0xd88a4e,0xffdb95],
      [[-.361,.587,.386],[.361,.587,.386],dye(0xd49853,1),dye(0xa57441,1)],
      [[-.222,.739,.236],[.222,.739,.236],dye(0xe5b866,3),dye(0xe5b866,3)],
    ]);
    const pivotY=.742,pivotZ=.229;
    f.rigMotion(net,pivotY,pivotZ,94);
    if(f.close) {
      const prior=f.pose;
      f.pose=[pivotY,pivotZ,NET_RIM/256];
      // The ochre binding leans forward with the hanging mesh. A cork
      // sits at each diagonal, clear of the folds in the woven centre.
      const binding:Strip=[],corks=[0xff4a29,0xffc239,0x24b698,0xff8e47];
      f.surface=Surface.Grain;
      for(let i=0;i<=8;i++) {
        const angle=i*Math.PI*.25, c=Math.cos(angle), s=Math.sin(angle);
        const z=.477-.164*s;
        binding.push([[.319*c,.52+.202*s,z],[.388*c,.52+.263*s,z],
          i%2?0xa64d24:0xb26b31,0xffcb76]);
        if(i%2) {
          const x=.356*c,y=.52+.229*s;
          f.loft("y",[[x,y-.101,z+.031,0,0,DARK],
            [x,y,z+.04,.099,.098,corks[i>>1]!],[x,y+.077,z+.051,0,0,SAIL]],3,OPEN);
        }
      }
      f.ribbon(binding,false);
      f.pose=prior;
    }
  }
}

/** The sail's belly shares its vertices across both folds. The independent
 * halliard fixes the head while the dyed foot of the sail catches wind. */
function cloth(f:Form,l:Look,z:number,base:number,w:number,h:number,upper=false):void {
  const {id}=l;
  const heavy=id==="heavy_quadrireme", white=id==="frigate", escort=id==="war_trireme";
  const dyed=heavy||escort||id==="troop_galley";
  const copper=id==="river_galley", troop=id==="troop_galley", great=id==="war_galleon";
  const trim=heavy?0xba3726:escort?0x285493:white?0x718ca7:great?0x972d19:copper?0xb75c2f:0xc79552;
  const badge=heavy?Surface.Sun:white?Surface.Star:escort?Surface.Laurel:
    great||troop?Surface.Wings:copper?Surface.Palmette:Surface.Knot;
  const foot=dyed?dye(trim,3):dye(tint(SAIL,.811),1);
  const height=base+h;
  const fabric=f.mark;
  const clothTint=white?0xfff4ce:heavy?0xe8c39a:escort?0xd4e7e6:great?0xffe6a8:SAIL;
  f.surface=!f.close&&!upper?badge:Surface.Mantle;
  const footWidth=(troop?.992:copper?.718:.827)*w;
  const headWidth=(troop?.648:copper?1.091:.946)*w;
  const rows:Strip=[
    [[-footWidth,base,z],[footWidth,base,z],foot,foot],
    [[-headWidth,height,z],[headWidth,height,z],clothTint,clothTint],
  ];
  if(f.close)rows.splice(1,0,[[-w,base+h*.456,z+h*.211],[w,base+h*.456,z+h*.211],clothTint,clothTint]);
  f.ribbon(rows);
  if(!upper&&f.close) {
    // Readable heraldry without extruding an emblem from every thread.
    f.surface=badge;
    const half=w*(heavy?.588:escort?.379:great?.474:.407);
    const field=white?0x517495:troop?0x877449:trim;
    f.ribbon([
      [[-half,base+.048*h,z+.039*h],[half,base+.048*h,z+.039*h],field,field],
      [[-half*1.092,base+.456*h,z+.226*h],[half*1.092,base+.456*h,z+.226*h],field,field],
      [[-half,height-.033*h,z+.028*h],[half,height-.033*h,z+.028*h],field,field],
    ],false);
  }
  f.drape(fabric,height,h);
  f.surface=Surface.Timber;
  if(f.close)f.shaft([-headWidth*1.082,height,z],[headWidth*1.082,height,z],.025,OAK,.023,DARK,3,OPEN);
}

function rig(f:Form,l:Look,z:number,h:number,w:number):void {
  const double=l.period>=7, swift=l.id==="frigate";
  f.shaft([0,.239,z],[0,h+.191,z],.044,DARK,.023,OAK,3,TOP);
  if(double) {
    cloth(f,l,z,.561,w,(h-.558)*.569);
    cloth(f,l,z,h-(h-.551)*.391,w*.726,(h-.551)*.391,true);
  }else if(l.id==="fishing_boat"){
    // A single dipping yard and a patched triangular sail. The net
    // arch is visible behind this sparsely rigged coastal fishing boat.
    f.shaft([-.435,.547,z],[.163,h+.058,z],.031,DARK,.019,OAK,3,OPEN);
    f.surface=Surface.Mantle;
    const sail=f.mark;
    f.fabric([[-.409,.583,z],[.476,.665,z+.117],[.143,h,z]],dye(SAIL,2));
    f.fabric([[-.409,.583,z],[-.348,.698,z+.021],[.476,.665,z+.117]],0xe5843f);
    f.drape(sail,h,h-.583);
  }else cloth(f,l,z,.648,w,h-.648);
  const flag=f.mark;
  f.surface=Surface.Mantle;
  f.fabric([[0,h+.171,z],[0,h-.038,z],[.061,h+.078,z-(swift?.672:.478)]],dye(l.cloth,5));
  if(f.close&&swift)f.fabric([[0,h+.073,z],[0,h-.066,z],[.118,h-.114,z-.71]],0xfaf0dc);
  f.drape(flag,z,swift?.71:.478,"flag");
  f.surface=Surface.Timber;
  if(f.close)for(const s of SIDES)f.shaft([s*w*.611,.34,z-.426],[0,h,z],.021,DARK,0,DARK,3,OPEN);
}

/** Shared waterline, with a different deck and sheer stripe in each
 * family. The stripe follows both the tapered bow and the rising stern. */
function hull(f:Form,l:Look,w:number,z:number,height:number,ink:number):void {
  const h=height*.5;
  const rows:Section[]=[
    [0,h*1.112,-z,w*.633,h*.912,tint(ink,.633)],
    [0,h,-z*.519,w,h,dye(ink,1)],
    [0,h,z*.579,w*.934,h,dye(ink,1)],
    [0,h*1.536,z,w*.127,h*.673,l.period<=8?l.trim:tint(ink,1.264)],
  ];
  // Merge the end cap into the prow where it narrows to a point at
  // field distance. Keep the raised sheer on both versions.
  if(!f.close)rows[3]=[0,h*2.176,z,0,0,l.period<=8?l.trim:tint(ink,1.264)];
  f.loft("z",rows,4,BOTH);
  if(!f.close)return;
  const wood=l.period<=8, bronze=l.period<7;
  const deck=wood?0xbd9564:tint(l.metal,.771);
  enamel(f,"y",[[-w*.908,height+.008,-z*.514],[-w*.858,height+.008,z*.572],
    [w*.858,height+.008,z*.572],[w*.908,height+.008,-z*.514]],deck,wood?Surface.Timber:Surface.Alloy);
  const band=l.id==="war_trireme"?0x285486:l.id==="heavy_quadrireme"?0xc24c3c:
    l.id==="river_galley"?0xcc702a:l.id==="ironclad"?0xc37949:
    l.id==="railgun_cruiser"?0x3ec2db:wood?l.trim:0xcdccc4;
  for(const s of SIDES) {
    const paint=f.mark;
    const stripe:Strip=[];
    for(const row of rows) {
      const x=s*(row[3]+.009),y=row[1]+row[4];
      stripe.push([[x,y-(bronze?.109:.073),row[2]],[x,y+.012,row[2]],band,wood?dye(SAIL,2):l.metal]);
    }
    f.surface=Surface.Grain;
    f.ribbon(s<0?stripe.reverse():stripe,false);
    if(l.id==="railgun_cruiser")f.ornament(paint,"radiance");
  }
  f.surface=wood?Surface.Timber:Surface.Alloy;
}

function galleon(f:Form,l:Look,x:number,z:number):void {
  const swift=l.id==="frigate";
  rig(f,l,-.285,swift?1.976:2.289,swift?.503:.69);
  rig(f,l,.568,swift?1.724:1.923,swift?.432:.562);
  if(!swift) {
    f.loft("y",[[0,.584,-z*.724,x*.766,.276,DARK],
      [0,.876,-z*.726,x*.751,.312,dye(OAK,3)],[0,.971,-z*.724,x*.821,.322,l.trim]],
      4,TOP,Surface.Laurel,Surface.Timber);
    if(f.close) {
      const lanterns=f.mark;
      for(const i of [-1,0,1]) {
        f.loft("y",[[i*.271,.914,-1.426,0,0,0x985e29],[i*.271,1.092,-1.426,.083,.086,0xffcb58],
          [i*.271,1.194,-1.426,0,0,0x784517]],4,OPEN,Surface.Grain);
      }
      f.ornament(lanterns,"wave");
    }
    // A forked, gilded figurehead curls up on each side of the jib.
    f.loft("y",[[0,.452,1.431,.094,.095,OAK],
      [0,.747,1.672,.113,.126,l.trim],[0,.908,1.821,0,0,SAIL]],4);
    if(f.close)for(const s of SIDES)f.shaft([0,.71,1.633],[s*.159,.878,1.396],.091,
      0xc07d2e,0,0xffdc86,3,OPEN);
  }else if(f.close) {
    f.shaft([0,.617,-1.097],[0,1.554,-1.203],.033,OAK,.017,DARK);
    const aft=f.mark;
    f.fabric([[0,.743,-1.112],[0,1.497,-1.203],[0,.853,-1.749]],SAIL);
    f.drape(aft,1.493,.71);
  }
  f.block(0,.537,-z*.738,x*1.531,.199,.629,dye(OAK,3),1,TOP,Surface.Knot);
  f.shaft([0,.381,z*.728],[0,.841,z*1.329],.049,OAK,.028,0xd3ac69,3,OPEN);
  if(!f.close)return;
  f.surface=Surface.Mantle;
  const jib=f.mark;
  f.fabric([[0,.701,z*.939],[0,1.59,.611],[0,.841,z*1.298]],SAIL);
  f.drape(jib,1.59,.824);
  // The repeated openings are already painted in the shared Rib tile.
  // Align each long panel with the sloping hull, avoiding ten little boxes.
  for(const s of SIDES) {
    const stern=s*(x+.009), bow=s*(x*.934+.009);
    enamel(f,"x",[[stern,.117,-z*.519],[bow,.117,z*.579],
      [bow,.371,z*.579],[stern,.371,-z*.519]],swift?0x855527:0x9c5e28,Surface.Rib);
  }
}

function galley(f:Form,l:Look,x:number,z:number):void {
  const {id}=l;
  const small=id==="fishing_boat", big=id==="heavy_quadrireme", troop=id==="troop_galley";
  const copper=id==="river_galley";
  rig(f,l,small?.186:troop?.426:copper?.294:.089,
    small?1.467:troop?1.376:copper?1.553:big?1.945:1.817,
    small?.457:big?.848:troop?.491:copper?.614:.697);
  for(const s of SIDES) {
    f.shaft([0,.179,s*z*.848],[0,.621,s*z*1.031],.091,DARK,.062,l.trim,3,OPEN);
    if(!small) {
      const extent=f.close?2:1;
      for(let k=-extent;k<=extent;k++) {
        const seat=k*(f.close?.271:.454);
        const oar=f.mark;
        // Broaden the painted blade and keep the narrow pivot inside
        // the hull. The oarlock phase still comes from its own seat.
        const end=big?0xc94c2e:copper?0xe58739:troop?0x8c4e26:0x37658a;
        const paddle:Section[]=[
          [s*x*.609,.346,seat+.044,0,0,OAK],
          [s*(x+(big?.596:.493)),.029,seat-.352,.047,.093,k%2?SAIL:end],
        ];
        if(s<0)paddle.reverse();
        f.loft("x",paddle,3,s<0?2:TOP,Surface.Timber);
        f.rigMotion(oar,.266,seat,91);
      }
    }
  }
  if(big||troop)f.block(0,.433,-z*.694,.573,.259,.524,dye(OAK,3));
  if(big) {
    f.shaft([0,.306,-.843],[0,1.388,-.912],.042,DARK,.021,l.trim,3,OPEN);
    const after=f.mark;
    f.fabric([[-.492,.667,-.811],[.492,.667,-.811],[.441,1.274,-.918],[-.441,1.274,-.918]],SAIL);
    f.drape(after,1.274,.596);
    f.shaft([0,.243,z*.877],[0,.123,z*1.267],.101,OAK,0,l.trim,4);
    if(f.close)arch(f,"x",[.017,.571,-1.528],.291,.307,.056,OAK,l.trim,6,.217,.85);
  }else if(small) {
    if(f.close) {
      f.loft("y",[[.038,.266,-.524,.176,.153,DARK],[.038,.471,-.514,.212,.188,l.trim]],6,TOP,Surface.Check);
      arch(f,"z",[0,.401,-.493],.246,.356,.049,OAK,l.trim,5);
      pennant(f,[0,.777,-.493],.419,.153,0xdb5634,0xffcc79);
    }
    const rod=f.mark;
    f.shaft([.094,.304,-.531],[.43,.628,-.664],.026,OAK);
    f.rigMotion(rod,.304,-.531,94);
  }else if(copper||troop) {
    f.surface=troop?Surface.Wings:Surface.Palmette;
    const awning=f.mark;
    const bow=troop?.138:-.331;
    const color=troop?0x2b758b:0xc5673b;
    f.ribbon([
      [[-.412,.576,bow],[.412,.576,bow],l.trim,l.trim],
      [[-.451,.828,-.53],[.451,.828,-.53],dye(color,3),dye(color,3)],
      [[-.343,.638,-1.056],[.343,.638,-1.056],SAIL,SAIL],
    ]);
    if(troop&&f.close)chevron(f,[0,.584,.127],.343,.493,.111,0xffe6a1,.193);
    f.ornament(awning,"wave");
    f.surface=Surface.Timber;
    if(f.close) {
      for(const s of SIDES)f.shaft([s*.299,.286,-.548],[s*.333,.819,-.531],.027,DARK,.018,l.trim,3,OPEN);
      if(copper)arch(f,"x",[.021,.648,z*1.037],.251,.275,.093,0x9c4822,0xffb965,8,-.223,.635);
      else for(const s of SIDES)f.shaft([0,.576,z*1.004],[s*.236,.82,z*.89],.083,OAK,0,l.trim,3,OPEN);
    }
  }else {
    for(const s of SIDES) {
      f.shaft([0,.439,-z*.981],[s*.17,.896,-z*.819],.11,OAK,0,l.trim,4,OPEN);
      if(f.close)enamel(f,"x",[[s*.354,.189,.707],[s*.237,.168,.984],
        [s*.222,.327,1.016],[s*.351,.326,.729]],SAIL,Surface.Sun);
    }
  }
}

function galleys(f:Form,l:Look):void {
  const {id}=l;
  const small=id==="fishing_boat",big=id==="heavy_quadrireme",frigate=l.period>=7;
  const z=small?.931:big?1.679:frigate?1.524:1.325;
  const x=small?.302:big?.483:frigate?.438:id==="troop_galley"?.406:.354;
  hull(f,l,x,z,frigate?.451:.329,frigate?0x453123:DARK);
  if(frigate)galleon(f,l,x,z);
  else galley(f,l,x,z);
}

/** A folded bridge in daylight and an inset glass belt. The disposition
 * of the bridge, funnel and flags distinguishes each silhouette in plan. */
function bridge(f:Form,l:Look,x:number,y:number,z:number,w:number):void {
  const high=l.id==="dreadnought_bb", orbital=l.period>=14, angled=l.id==="missile_destroyer";
  const carrier=l.model==="carrier", modern=l.id==="supercarrier";
  const h=high?.376:angled?.478:orbital?.245:carrier?.347:.296;
  const rake=angled?.239:orbital?.182:.044;
  const walls=angled?0x72889f:high?0x65594f:orbital?0x332c4d:l.shell;
  const rows:Section[]=[
    [x,y,z,w,angled?.458:.357,dye(tint(walls,.622),2)],
    [x,y+h,z-rake,w*(angled?.543:.724),.214,dye(walls,3)],
    [x,y+h+.147,z-rake,w*(angled?.484:.936),.247,orbital?0x9ca5c3:high?0xe0c797:l.metal],
  ];
  if(f.close)rows.splice(2,0,[x,y+h+.096,z-rake,w*(angled?.653:.952),.256,orbital?0x176c74:0x142531]);
  f.loft("y",rows,4,TOP,orbital?Surface.Ceramic:Surface.Alloy,
    carrier?Surface.Wings:orbital?Surface.Orbit:angled?Surface.Star:Surface.Rivet);
  const a=z-rake;
  f.shaft([x,y+h+.128,a],[x,y+h+.593,a-.039],.067,l.metal,0,IRON,3,OPEN);
  if(!f.close)return;
  if(modern) {
    f.loft("y",[[x,y+h+.253,a,.071,.071,BRIDGE],[x,y+h+.432,a,.168,.168,SAIL],
      [x,y+h+.594,a,0,0,0xffffff]],6,OPEN,Surface.Ceramic);
  }else if(orbital) {
    const lamp=f.mark;
    inlay(f,"y",[x,y+h+.464,a-.026],.187,.187,.263,l.glass,l.trim,6);
    f.ornament(lamp,"orbit",x,a-.026);
  }else {
    f.shaft([x-.253,y+h+.346,a-.024],[x+.253,y+h+.346,a-.024],.024,IRON,.024,l.metal,3,OPEN);
    pennant(f,[x,y+h+.591,a-.039],.547,.174,dye(l.cloth,5),l.trim);
    if(high || angled)pennant(f,[x-.221,y+h+.334,a-.021],.436,.168,
      angled?0x528cc4:0xb8372e,0xffe6c6);
  }
}

/** A few low-poly wisps on the ship's own mesh. Their phase and
 * dissipation are vertex motion, including in the shadow pass. */
function funnel(f:Form,l:Look,z:number,y:number):void {
  const copper=l.id==="ironclad", black=l.id==="gunboat_destroyer";
  const lift=y+.626;
  const rows:Section[]=[
    [0,y,z,.139,.139,IRON],
    [0,lift-.136,z,.103,.106,dye(black?0xce3427:0xba674f,3)],
    [0,lift,z,.126,.126,black?0x191a21:IRON],
  ];
  if(f.close)rows.splice(1,0,[0,lift-.252,z,.111,.111,copper?SAIL:black?0xec583b:0xc57949]);
  f.loft("y",rows,f.close?6:4,TOP,copper?Surface.Check:Surface.Alloy,Surface.Rivet);
  const old=f.pose;
  for(let i=0;i<(f.close?3:2);i++) {
    f.pose=[z,lift,(VENT-i)/256];
    // A soft-sided column catches the light along one edge. Adjacent
    // wisps overlap as they rise, drifting further aft while steaming.
    f.loft("y",[[0,lift-.186,z,0,0,0x45464c],[0,lift,z,.132,.136,0x787777],
      [0,lift+.196,z,0,0,0xc6c0b9]],f.close?5:3,OPEN,Surface.Grain);
  }
  f.pose=old;
}

function steam(f:Form,l:Look):void {
  const armored=l.id==="ironclad", transport=l.id==="steam_transport";
  const z=armored?1.493:transport?1.311:.956;
  hull(f,l,armored?.448:.353,z,.314,IRON);
  if(armored) {
    f.block(0,.492,0,.849,.383,z*1.443,dye(l.shell,2),.675,TOP,Surface.Rivet);
    for(const s of SIDES) {
      f.loft("y",[[0,.621,s*.776,.287,.287,0x4c3a2c],[0,.801,s*.776,.262,.256,0xa56f47]],
        f.close?7:4,TOP,Surface.Rivet,Surface.Alloy);
      const old=f.pose;
      f.pose=[0,-.031,-s*.164];
      f.shaft([0,.716,s*.833],[0,.726,s*1.197],.087,IRON,.059,0x241d19,3,TOP);
      f.pose=old;
    }
    if(f.close) {
      pennant(f,[0,1.138,-.262],.517,.194,dye(0xa4392e,5),SAIL);
      enamel(f,"y",[[-.177,.366,1.112],[.177,.366,1.112],[.083,.372,1.39],[-.083,.372,1.39]],
        0xd88739,Surface.Wings);
    }
  }else{
    f.block(0,.469,0,.559,.314,z*1.312,dye(0xc7bda8,2),.877,TOP,Surface.Alloy);
    if(!transport) {
      const tackle=f.mark;
      f.shaft([0,.448,.624],[0,1.247,.51],.037,OAK,.023,DARK,3);
      f.shaft([0,.992,.517],[.153,.644,.953],.026,DARK,.019,OAK,3,OPEN);
      f.rigMotion(tackle,.448,.624,94);
      const bell=f.mark;
      f.loft("y",[[.214,.728,.556,.142,.135,0xfab449],[.214,.963,.556,.048,.052,0xb57433]],
        f.close?6:3,BOTH,Surface.Grain);
      f.ornament(bell,"wave");
      if(f.close) {
        f.shaft([0,.969,.549],[.234,.958,.549],.023,IRON,.023,IRON,3,OPEN);
        for(const s of SIDES) {
          const x=s*.291;
          enamel(f,"x",[[x,.47,-.217],[x,.577,-.006],[x,.47,.334],[x,.361,-.006]],0x73c7d7,Surface.Rib);
          enamel(f,"x",[[x,.37,-.323],[x,.572,-.323],[x,.47,-.143]],0xe49949);
        }
      }
    }
  }
  funnel(f,l,-.206,.59);
  if(f.close)f.block(0,.689,.249,.394,.174,.315,transport?SAIL:0x978471,1,TOP,Surface.Rivet);
  if(!transport)return;
  for(const s of SIDES) {
    const paddle=f.mark;
    f.loft("x",[
      [Math.min(.318*s,.473*s),.361,-.219,.36,.36,dye(0x9e4b37,2)],
      [Math.max(.318*s,.473*s),.361,-.219,.36,.36,dye(0x9e4b37,2)],
    ],f.close?8:6,s>0?TOP:2,Surface.Timber,Surface.Wheel);
    f.wheel(paddle,.361,-.219);
    if(f.close)enamel(f,"x",[[s*.34,.319,.209],[s*.34,.319,.727],
      [s*.266,.571,.695],[s*.266,.571,.211]],SAIL,Surface.Laurel);
  }
  const cover=f.mark;
  f.surface=Surface.Mantle;
  f.ribbon([
    [[-.324,.664,.061],[.324,.664,.061],0xf1c985,0xf1c985],
    [[-.324,.837,.332],[.324,.837,.332],dye(SAIL,3),dye(SAIL,3)],
    [[-.324,.716,.701],[.324,.716,.701],0xf1c985,0xf1c985],
  ]);
  f.ornament(cover,"wave");
}

/** Waterline sheen, anchored to the visible mesh. Both strips vanish
 * with their owner, without separate trail actors or a lingering timer. */
function foam(f:Form,z:number,deep:boolean):void {
  const prior=f.pose, surface=f.surface;
  f.surface=Surface.Grain;
  const sea=deep?0x345368:0x547c8b, ice=deep?0x81b3c2:0xbfe5e7;
  for(const s of SIDES) {
    f.pose=[.5/z,s*.77,FOAM/256];
    const lip:Strip=[
      [[s*.041,.103,z*.927],[s*.083,.108,z*.914],sea,ice],
      [[s*.218,.071,z*.54],[s*.322,.086,z*.523],sea,ice],
      [[s*.193,.049,z*.103],[s*.246,.054,z*.08],sea,sea],
      [[s*.159,.069,-z*.52],[s*.286,.088,-z*.549],sea,ice],
      [[s*.117,.056,-z*.783],[s*.151,.066,-z*.818],sea,sea],
    ];
    f.ribbon(s<0?lip.reverse():lip,false);
  }
  f.pose=prior;
  f.surface=surface;
}

function submarine(f:Form,l:Look):void {
  const drone=l.id==="drone_sub", nuke=l.id==="nuclear_sub";
  const z=drone?1.016:nuke?1.388:1.188;
  if(f.close)foam(f,z,drone||nuke);
  f.loft("z",[
    [0,.144,-z,f.close?.061:0,f.close?.064:0,drone?l.glass:IRON],
    [0,.152,-z*.592,.237,.199,dye(IRON,2)],
    [0,.167,z*.669,.266,.237,drone?0x4c475b:nuke?0x243b51:0x485156],
    [0,.151,z,0,0,l.metal],
  ],f.close?7:5,BOTH,drone?Surface.Ceramic:Surface.Alloy);
  f.loft("y",[[0,.326,.153,.104,.299,dye(l.metal,3)],[0,.583,.094,.069,.178,dye(IRON,4)]],
    4,TOP,Surface.Wings,Surface.Alloy);
  // The nearly level flukes sit just above the waterline. The camera
  // stays above their upper face throughout native swell and roll.
  for(const s of SIDES)enamel(f,"y",[[0,.168,-z*.931],[.43*s,.164,-z*.869],[0,.155,-z*.58]],IRON);
  if(drone) {
    for(const s of SIDES)f.loft("z",[[s*.41,.218,-.855,.111,.112,l.glass],
      [s*.279,.201,.177,.131,.118,dye(l.shell,3)],[s*.214,.112,.607,0,0,l.metal]],f.close?4:3,2);
    const arc=f.mark;
    inlay(f,"y",[0,.397,-.264],.357,.211,.357,0x21818d,0x94f8ed,f.close?8:4,.042,.458);
    f.ornament(arc,"radiance");
  }else{
    if(nuke) {
      f.block(0,.336,-.422,.291,.143,.777,dye(IRON,2),.885);
      if(f.close)for(const s of SIDES)enamel(f,"y",[[0,.224,.49],[s*.453,.197,.119],[0,.188,.097]],l.metal);
    }
    const y=nuke?.419:.39;
    inlay(f,"y",[0,y,-.382],.165,.212,.29,nuke?0xf9bd54:0xe75e35,SAIL,f.close?9:5,nuke?.046:0,nuke?.691:1);
    if(f.close) {
      f.shaft([0,.539,.18],[0,.723,.18],.021,IRON,.021,IRON,3,OPEN);
      f.shaft([0,.539,.03],[0,.655,.03],.017,l.metal,.017,l.metal,3,OPEN);
      enamel(f,"y",[[-.143,.406,.448],[-.116,.419,.736],[.116,.419,.736],[.143,.406,.448]],
        0xd4e1d8,nuke?Surface.Star:Surface.Wings);
    }
  }
}

/** Raised petal patterns frame the deck; only the centre tray follows
 * launch or collection. No parked aircraft or deck crew are spawned. */
function flower(f:Form,x:number,y:number,z:number,r:number,light:number):void {
  const count=f.close?6:5;
  for(let i=0;i<count;i++) {
    const t=i*Math.PI*2/count;
    const c=Math.cos(t)*r,s=Math.sin(t)*r;
    // Swept leaves alternate with smaller hammered silver vanes.
    const tip=i%2?1:.734;
    enamel(f,"y",[[x+.051*c,y,z+.051*s],[x+.422*c+.258*s,y+.016,z+.422*s-.258*c],
      [x+tip*c+.128*s,y+.115,z+tip*s-.128*c],[x+.469*c-.146*s,y+.079,z+.469*s+.146*c]],
      i%2?light:0xe9f9e3);
  }
}

/** The folded silhouettes are part of the carrier's indexed deck mesh.
 * Only the foremost one moves with the pre-existing launch tray. */
function deckPlane(f:Form,y:number,z:number,modern:boolean):void {
  const x=-.136,wing=modern?.285:.316,skin=modern?0xc2d5e0:0xc2c5ad;
  const edge=(s:number):Strip[number]=>[
    [x+s*wing*.96,y+.017,z-.154],[x+s*wing,y+.017,z-.076],skin,SAIL,
  ];
  f.surface=Surface.Grain;
  f.ribbon([edge(-1),[[x,y,z-.112],[x,y,z+.156],skin,skin],edge(1)],false);
  if(f.close)for(const s of SIDES) {
    f.loft("y",[[x+s*.021,y,z-.168,.031,.087,0x4e2f2c],
      [x+s*.084,y+.127,z-.225,0,0,0xd94728]],3,OPEN);
  }
  f.loft("z",[[x,y,z-.24,.034,.039,0x273440],[x,y+.037,z+.14,.059,.073,BRIDGE],
    [x,y+.023,z+.309,0,0,SAIL]],3,OPEN,Surface.Ceramic);
}

function carrier(f:Form,l:Look,z:number,top:number):void {
  const drone=l.id==="drone_carrier", modern=l.id==="supercarrier";
  const deck=drone?0x4b465a:modern?0x485261:0x626963;
  f.block(0,top+.041,0,1.181,.119,z*2.007,dye(deck,1),1.077,TOP,Surface.Alloy);
  if(modern)enamel(f,"y",[[-.611,top+.113,-1.547],[-.654,top+.113,1.068],
    [.109,top+.113,1.064],[.289,top+.113,-1.547]],0x818795,Surface.Rib);
  bridge(f,l,.413,top+.081,-.317,.164);
  for(const s of SIDES) {
    const edge=f.mark;
    const x=s*.533;
    enamel(f,"y",[[x-.051,top+.126,-1.766],[x-.051,top+.126,1.744],
      [x+.051,top+.126,1.744],[x+.051,top+.126,-1.766]],dye(drone?l.glass:modern?0x83ddff:SAIL,4),
      modern||drone?Surface.Grain:Surface.Check);
    if(modern||drone)f.ornament(edge,"radiance");
    if(drone) {
      f.loft("z",[[s*.716,top+.329,-1.588,0,0,l.trim],
        [s*.614,top+.058,-.641,.194,.218,dye(l.shell,3)],
        [s*.442,top+.071,1.682,0,0,l.glass]],f.close?5:3,OPEN,Surface.Ceramic);
    }
  }
  if(modern) {
    const h=top+.131;
    enamel(f,"y",[[-.502,h,-.384],[.243,h,-.384],[.243,h,.369],[-.502,h,.369]],0xece7cc,Surface.Star);
    if(f.close) {
      f.surface=Surface.Wings;
      f.panel([[-.467,top+.004,-1.909],[.467,top+.004,-1.909],
        [.467,top+.103,-1.909],[-.467,top+.103,-1.909]],l.trim,true);
      f.surface=Surface.Alloy;
    }
  }
  if(!drone&&!modern)chevron(f,[0,top+.129,1.665],.472,.497,.176,0xffefcf);
  const old=f.pose;
  for(let i=f.close?-1:1;i<2;i++) {
    const zz=i*(drone?.916:.812);
    const h=top+.143;
    if(drone){
      // The leading group travels with the original launch tray. The
      // surrounding petals flare in place, independently of the halo.
      f.pose=i===1?[0,-.031,.212]:petalPose(-.047,zz);
      flower(f,-.047,h,zz,.442,0x9d50ee);
      f.pose=old;
      if(i===0) {
        const halo=f.mark;
        inlay(f,"y",[-.047,h,.024],.481,.481,.106,0x763add,0xe29cff,6);
        f.ornament(halo,"orbit",-.047,.024);
      }
    }else if(!modern||i!==0){
      if(i===1)f.pose=[0,-.031,.212];
      deckPlane(f,h,zz,modern);
    }
  }
  f.pose=old;
}

function trawler(f:Form,l:Look):void {
  f.loft("y",[[0,.393,-.226,.338,.313,0x315846],[0,.684,-.209,.276,.261,dye(l.shell,3)],
    [0,.807,-.301,.182,.171,0x98f1b3]],f.close?6:4,TOP,Surface.Ceramic,Surface.Rosette);
  for(const s of SIDES) {
    const crane=f.mark;
    f.shaft([s*.299,.396,-.641],[s*.581,1.038,-.747],.061,l.metal,.035,l.trim,3,OPEN);
    f.shaft([s*.577,1.024,-.741],[s*.728,.729,-.699],.072,l.shell,0,0x95f6a3,3,OPEN);
    f.rigMotion(crane,.396,-.641,94);
    f.loft("z",[[s*.489,.476,-.529,0,0,l.trim],[s*.337,.476,.384,.142,.156,dye(0x447f6e,4)],
      [s*.164,.42,1.069,0,0,0xb6f79c]],f.close?5:3,OPEN,Surface.Grain);
  }
  const prior=f.pose;
  f.pose=petalPose(0,.449);
  flower(f,0,.532,.449,.345,0x44c792);
  f.pose=prior;
}

function lighthouse(f:Form,l:Look,top:number):void {
  f.loft("y",[
    [0,top-.097,0,.547,.494,dye(l.lining,3)],
    [0,top+.193,0,.431,.41,dye(l.shell,3)],
    [0,top+.531,0,.206,.203,IRON],
    [0,top+.641,0,.299,.297,l.trim],
  ],f.close?7:4,TOP,Surface.Ceramic);
  const core=f.mark;
  f.loft("y",[[0,top+.663,0,0,0,0xd18c45],[0,top+.981,0,.222,.222,l.glass],
    [0,top+1.566,0,0,0,0xf5dfb7]],5,OPEN,Surface.Grain);
  if(f.close) {
    for(const s of SIDES)f.loft("y",[[s*.339,top+.861,0,.058,.081,l.trim],
      [s*.339,top+1.212,0,0,0,l.glass]],4,2,Surface.Grain);
  }
  f.ornament(core,"orbit");
  for(const s of SIDES) {
    f.loft("z",[[s*.519,top-.049,-1.379,0,0,l.trim],[s*.597,top+.023,.098,.207,.351,dye(l.shell,4)],
      [s*.323,top-.094,1.646,0,0,0xecc88b]],f.close?5:3,OPEN,Surface.Ceramic);
    if(f.close) {
      const curve=f.mark;
      arch(f,"x",[s*.743,top-.136,.036],.398,.975,.091,0xd78d29,0xffdf96,6,-.242,.242);
      f.ornament(curve,"radiance");
      for(const k of SIDES)f.shaft([s*.749,top-.099,k*.936],[s*.334,top-.11,k*.941],
        .077,0xedc662,0,0x534263,3,OPEN);
    }
  }
}

function steelFleet(f:Form,l:Look):void {
  const {id}=l;
  const flat=l.model==="carrier", fortress=id==="plasma_sea_fortress";
  const neural=id==="railgun_cruiser", battleship=id==="dreadnought_bb", orbital=id==="orbital_corvette";
  const capital=battleship||neural||fortress, harvest=id==="auto_harvester_ship";
  const z=flat?1.891:capital?1.679:harvest?1.081:1.358;
  const w=flat?.52:fortress?.646:capital?.454:harvest?.413:.343;
  const top=fortress?.694:.433;
  hull(f,l,w,z,top,harvest?0x3d8866:l.period>13?l.metal:0x59626a);
  if(flat)return carrier(f,l,z,top);
  if(harvest)return trawler(f,l);
  if(fortress)lighthouse(f,l,top);
  else bridge(f,l,0,top,-.074,w*.693);
  for(const s of SIDES) {
    const count=capital&&f.close?2:1;
    for(let i=0;i<count;i++) {
      const zz=s*z*(.641-i*.23), y=top+.086+i*.132;
      const plate=neural?0x395b61:orbital?0x53677c:l.shell;
      f.loft("y",[[0,y-.103,zz,w*.532,.178,dye(plate,4)],[0,y+.104,zz,w*.393,.143,l.metal]],
        f.close&&battleship?6:4,TOP,Surface.Rivet,Surface.Alloy);
      barrel(f,l,0,y+.049,zz,f.close?.054:.069,.573*s,.083);
    }
  }
  if(id==="gunboat_destroyer") {
    funnel(f,l,-.487,.451);
    if(f.close) {
      chevron(f,[0,.481,1.313],.177,.332,.116,SAIL);
      for(const s of SIDES) {
        const x=s*.348;
        enamel(f,"x",[[x,.348,-.637],[x,.191,.133],[x,.33,.693]],0xe3e6dc);
      }
    }
  }else if(battleship) {
    // Broad white quarterdeck stripe and stepped stern silhouette.
    f.loft("y",[[0,.412,-.462,.148,.157,IRON],[0,1.008,-.524,.083,.086,0x946432]],
      f.close?6:4,TOP,Surface.Rib,Surface.Grain);
    if(f.close) {
      enamel(f,"y",[[-.279,.471,-1.563],[.279,.471,-1.563],[.318,.474,-1.339],[-.318,.474,-1.339]],SAIL);
      enamel(f,"y",[[-.171,.492,1.292],[.171,.492,1.292],[.071,.501,1.596],[-.071,.501,1.596]],l.trim,Surface.Laurel);
    }
  }else if(id==="missile_destroyer") {
    for(const s of SIDES) {
      f.block(s*.171,top+.174,-.487,.238,.289,.292,BRIDGE,.783);
      if(f.close) {
        const x=s*.359;
        enamel(f,"x",[[x,.323,-.734],[x,.173,-.194],[x,.227,-.157],[x,.36,-.573]],SAIL);
        enamel(f,"x",[[x,.176,-.182],[x,.223,-.136],[x,.342,.469]],SAIL);
      }
    }
    if(f.close)enamel(f,"z",[[-.119,.574,.337],[.119,.574,.337],
      [.079,.816,.011],[-.079,.816,.011]],0xe0d4b8,Surface.Wings);
  }else if(orbital) {
    const arch:Point=[0,1.266,-.817];
    for(const s of SIDES)f.shaft([s*.314,.449,-.747],arch,.089,0x38354b,.043,l.trim,3,OPEN);
    const comet=f.mark;
    chevron(f,[0,.519,1.288],.216,.719,.202,0x947dff,.033);
    f.ornament(comet,"radiance");
  }else if(neural){
    const sail=f.mark;
    for(const s of SIDES)f.loft("y",[[s*.282,.427,-.185,.127,.387,dye(0x274551,4)],
      [s*.386,1.201,-.524,0,0,0x67ece7]],4,OPEN);
    f.ornament(sail,"flex");
    if(f.close) {
      const stream=f.mark;
      for(const s of SIDES) {
        const line:Strip=[
          [[s*.242,.273,1.366],[s*.232,.319,1.366],0x277487,l.glass],
          [[s*.44,.164,.997],[s*.44,.231,.997],0x287a8a,l.glass],
          [[s*.458,.301,.097],[s*.458,.369,.097],0x287a8a,l.glass],
          [[s*.462,.165,-.861],[s*.462,.241,-.861],0x277487,l.glass],
        ];
        f.ribbon(s>0?line.reverse():line,false);
      }
      f.ornament(stream,"radiance");
    }
  }
}

export function fleet(f:Form,l:Look):void {
  const start=f.mark;
  f.pose=hullMotion(l);
  f.surface=l.period<9?Surface.Timber:Surface.Alloy;
  if(l.model==="raft") raft(f,l);
  else if(l.model==="sail") galleys(f,l);
  else if(l.model==="steamer") steam(f,l);
  else if(l.model==="sub") submarine(f,l);
  else steelFleet(f,l);
  f.floatFrom(start,SWELL);
}
