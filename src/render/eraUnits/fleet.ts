import { rig } from "./rigging";
import { compass, endplate, seam } from "./vesselForm";
import { carrier, flower } from "./flightDeck";
import { hull } from "./hulls";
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
      const x=i*.185, raised=i%2?.014:0, wood=i%2?0x724126:0xac743f;
      const end=length+Math.sin(i*4)*.061;
      const first=f.mark;
      // Adjoining split logs share the shadow in the trough. Expose
      // the end grain and leave the water-covered underside open.
      for(const z of [-end,length+.029*i]){
        const u=z<0?.071:.929;
        f.vertex(x+.094,.046,z,wood,.412,f.pose,u,.039);
        f.vertex(x+.046,.192+raised,z-.014,dye(wood,1),1.22,f.pose,u,.356);
        f.vertex(x-.035,.197+raised,z-.027,wood,1.087,f.pose,u,.662);
        f.vertex(x-.093,.046,z-.026,wood,.513,f.pose,u,.966);
      }
      seam(f,first,first+4,4);
      endplate(f,first,4,true);
      endplate(f,first+4,4,false);
    }
  } else f.block(0,.091,0,.961,.188,length*2,OAK);
  for(const s of SIDES) {
    const z=s*length*(ferry?.823:.693);
    enamel(f,"y",[[-.47,.217,z-.033],[.47,.217,z-.047],[.47,.217,z+.056],[-.47,.217,z+.078]],
      dye(s<0?0xd69b4b:0x723c1f,4),Surface.Knot);
    if(f.close)enamel(f,"y",[[-.47,.219,z+.031],[.47,.221,z-.053],[.47,.221,z-.022],
      [-.47,.219,z+.059]],dye(s<0?0x4d2c1c:0xffcf79,1));
  }
  if(ferry) {
    f.block(0,.232,0,.877,.084,length*1.536,0xd79d5a,1,TOP,Surface.Timber);
    for(const s of SIDES) {
      f.shaft([s*.406,.267,.687],[s*.414,.394,-.711],.043,dye(0x442513,2),.052,l.trim,3,OPEN);
      if(f.close)inlay(f,"x",[s*.428,.387,.483],.126,.131,.275,0x432417,0xe9a354,4);
      const oar=f.mark;
      f.shaft([s*.424,.369,-.376],[s*.877,.059,-.891],.028,OAK,.069,0x4b2317,3,TOP);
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
      [[-.68,1.293,-.391],[.112,1.293,-.391],dye(0x9e4c2c,4),dye(0x9e4c2c,4)],
      [[-.51,1.472,-.32],[-.077,1.472,-.32],0xffcb62,0xffcb62],
    ]);
    f.drape(fan,.994,-.365,"plume");
    if(f.close) {
      f.surface=Surface.Canvas;
      const roof=f.mark;
      f.ribbon([
        [[-.323,.838,-.633],[.367,.811,-.628],0xbf551f,0x9e4021],
        [[-.337,.756,-.244],[.398,.699,-.303],0xf7c278,0xffc565],
        [[-.329,.637,.136],[.369,.522,.091],0x904520,0xbb421c],
      ]);
      f.drape(roof,.839,.329);
      f.shaft([.351,.176,-.63],[.351,.797,-.63],.037,OAK,.019,DARK,3,OPEN);
    }
  } else {
    f.loft("y",[
      [-.177,.164,-.317,.131,.156,DARK],[-.177,.432,-.317,.219,.205,dye(0xcd7a3d,3)],
      [-.177,.496,-.317,.181,.155,0xf2ba62],
    ],f.close?6:4,TOP,Surface.Check,Surface.Rosette);
    for(const s of SIDES)f.shaft([s*.369,.16,.51],[s*.307,.742,.229],.043,DARK,.032,OAK,3,OPEN);
    f.shaft([-.407,.742,.229],[.407,.742,.229],.026,OAK,.021,DARK,3,OPEN);
    const net=f.mark;
    f.surface=Surface.Check;
    f.ribbon([
      [[-.199,.265,.623],[.199,.265,.623],0x996533,0xe7a458],
      [[-.36,.556,.421],[.36,.556,.421],dye(0x9c6629,1),dye(0xa6693b,1)],
      [[-.211,.74,.236],[.211,.74,.236],dye(0xf8c974,3),dye(0xf8c974,3)],
    ]);
    const pivotY=.742,pivotZ=.229;
    f.rigMotion(net,pivotY,pivotZ,94);
    if(f.close) {
      const prior=f.pose;
      f.pose=[pivotY,pivotZ,NET_RIM/256];
      // The ochre binding leans forward with the hanging mesh. A cork
      // sits at each diagonal, clear of the folds in the woven centre.
      const binding:Strip=[],corks=[0xe83e1a,0xf8bd27,0x1ab392,0xd5371d];
      f.surface=Surface.Grain;
      for(let i=0;i<=8;i++) {
        const angle=i*Math.PI*.25, c=Math.cos(angle), s=Math.sin(angle);
        const z=.493-.153*s;
        binding.push([[.328*c,.52+.201*s,z],[.391*c,.52+.256*s,z],
          i%2?0xa64d24:0xb26b31,0xffcb76]);
        if(i%2) {
          const x=.356*c,y=.52+.229*s;
          f.loft("y",[[x,y-.101,z+.031,0,0,DARK],
            [x,y,z+.04,.099,.098,corks[i>>1]!],[x,y+.077,z+.051,0,0,SAIL]],3,OPEN);
        }
      }
      f.ribbon(binding,false);
      f.pose=prior;
    } else if(f.triangleCount+18<=150) {
      // Actual net rim shares the same local harvest rig as its detailed mesh.
      // Six woven segments carry alternately red, gold and jade cork tips.
      const prior=f.pose;f.pose=[pivotY,pivotZ,NET_RIM/256];f.surface=Surface.Grain;
      const binding:Strip=[],colors=[0xe85723,0xf5c54e,0x259c83];
      for(let i=0;i<=6;i++){const t=i*Math.PI/3,c=Math.cos(t),s=Math.sin(t),z=.493-.153*s;
        binding.push([[.326*c,.52+.20*s,z],[.39*c,.52+.254*s,z],0x986125,colors[i%3]!]);
        if(i%2&&i<6)f.fabric([[.35*c,.52+.228*s,z+.022],[.414*c,.52+.295*s,z+.04],[.318*c,.52+.30*s,z+.043]],colors[(i>>1)%3]!);
      }
      f.ribbon(binding,false);f.pose=prior;
    }
  }
}

function galleon(f:Form,l:Look,z:number):void {
  const swift=l.id==="frigate";
  rig(f,l,-.301,swift?2.093:2.432,swift?.531:.72);
  rig(f,l,.589,swift?1.713:1.847,swift?.43:.542);
  // The stern gallery follows the slope of the hull. The pearl-white
  // frigate gets a short garden deck. The flagship overhangs in tiers.
  const gallery:Section[]=[
    [0,.409,-1.029,.339,.384,0x341d13],
    [0,swift?.687:.944,-1.088,swift?.288:.366,.373,dye(swift?0x9c6e3d:0xa56329,1)],
  ];
  if(f.close&&!swift)gallery.splice(1,0,[0,.821,-1.098,.319,.331,0x513022]);
  f.loft("y",gallery,4,TOP,Surface.Port,Surface.Timber);
  if(!swift) {
    if(f.close){
      const lanterns=f.mark;
      for(const i of [-1,0,1]){
        f.loft("y",[[i*.272,.826,-1.411,0,0,0x56290f],
          [i*.272,1.027,-1.411,.093,.092,0xffc961],
          [i*.272,1.136,-1.411,0,0,0x702c11]],3,OPEN,Surface.Grain);
      }
      f.ornament(lanterns,"wave");
    }
    // A gilded, forked sea dragon with a high neck above the sprit.
    f.surface=Surface.Grain;
    f.bend([[[0,.441,1.367],.119,0x6f361a],[[0,.582,1.693],.124,0xbd6a28],
      [[0,.865,1.742],.103,l.trim],[[0,.786,1.976],.023,0xe0b15c]],3,1);
    if(f.close)for(const s of SIDES)f.shaft([0,.791,1.691],[s*.151,.949,1.49],
      .088,0xc77b2e,0,0xfbdd79,3,OPEN);
  }else if(f.close) {
    f.shaft([0,.558,-1.067],[0,1.624,-1.22],.037,OAK,.019,DARK,3,OPEN);
    f.surface=Surface.Canvas;
    const aft=f.mark;
    f.fabric([[0,.743,-1.109],[0,1.577,-1.214],[.097,.869,-1.735]],0xf7e6ba);
    f.drape(aft,1.574,.85);
  }
  f.surface=Surface.Timber;
  f.shaft([0,.411,z*.701],[0,.891,z*1.349],.046,OAK,0,0xd3ac69,3,OPEN);
  if(!f.close)return;
  f.surface=Surface.Canvas;
  const jib=f.mark;
  f.fabric([[0,.702,z*.961],[0,1.527,.644],[.054,.869,z*1.307]],swift?0xeddab2:0xd5ad73);
  f.drape(jib,1.527,.824);
}

function paddle(f:Form,s:number,seat:number,x:number,large:boolean,end:number):void {
  // Five vertices make a ridged paddle, including the underside
  // visible as the blade lifts. Bank both faces around the same axis.
  const mark=f.mark, reach=x+(large?.611:.521);
  const v=(u:number,y:number,d:number,c:number,light:number)=>
    f.vertex(s*u,y,seat+d,c,light,f.pose,.5,.5,Surface.Grain);
  const a=v(x*.541,.339,.079,dye(0xa05926,1),1);
  const b=v(reach-.022,.047,-.411,end,.885);
  const c=v(reach+.055,.033,-.318,end,1.101);
  const crest=v(reach-.209,.204,-.219,0x9c632f,.972);
  const turn=(i:number,j:number,k:number)=>s<0?f.triangle(i,k,j):f.triangle(i,j,k);
  turn(a,c,crest);turn(c,b,crest);turn(b,a,crest);
  if(f.close){
    const keel=v(reach-.171,.071,-.243,dye(0x55301d,1),.727);
    turn(c,a,keel);turn(b,c,keel);turn(a,b,keel);
  }
  f.rigMotion(mark,.266,seat,91);
}

function galley(f:Form,l:Look,x:number,z:number):void {
  const {id}=l;
  const small=id==="fishing_boat", big=id==="heavy_quadrireme", troop=id==="troop_galley";
  const copper=id==="river_galley";
  rig(f,l,small?.186:troop?.426:copper?.294:.089,
    small?1.467:troop?1.376:copper?1.553:big?1.945:1.817,
    small?.457:big?.848:troop?.491:copper?.614:.697);
  for(const s of SIDES) {
    f.shaft([0,.179,s*z*.848],[0,.621,s*z*1.031],f.close?.091:.117,DARK,f.close?.062:0,l.trim,3,OPEN);
    if(!small) {
      // Leave the centre aisle clear. The contrasting outboard
      // benches make the oar rhythm legible from directly above.
      if(f.close)enamel(f,"y",[[s*x*.672,.337,-.619],[s*x*.933,.337,-.619],
        [s*x*.857,.337,.591],[s*x*.631,.337,.591]],0x824927,Surface.Rib);
      const extent=f.close?2:1;
      for(let k=-extent;k<=extent;k++) {
        const seat=k*(f.close?.271:.454);
        const end=big?0xcb4429:copper?0xc5702a:troop?0x94532c:0x2a5b89;
        paddle(f,s,seat,x,big,k%2?SAIL:end);
      }
    }
  }
  if(big||troop)f.loft("y",[[0,.312,-z*.691,.274,.273,0x622c17],
    [0,.534,-z*.697,.219,.243,dye(0xbd6634,3)]],4,TOP,Surface.Rib,Surface.Timber);
  if(big) {
    f.shaft([0,.306,-.843],[0,1.388,-.912],.042,DARK,.021,l.trim,3,OPEN);
    f.surface=Surface.Canvas;
    const after=f.mark;
    f.fabric([[-.456,.679,-.799],[.456,.679,-.799],[.391,1.274,-.918],[-.391,1.274,-.918]],0xf7dfa2);
    f.drape(after,1.274,.596);
    f.shaft([0,.243,z*.877],[0,.123,z*1.267],.101,OAK,0,l.trim,4);
    f.surface=Surface.Grain;
    if(f.close)f.bend([[[0,.371,-1.382],.105,OAK],[[0,.572,-1.776],.091,0xa64e20],
      [[0,.93,-1.788],.079,0xe7a441],[[0,1.055,-1.553],.071,l.trim],
      [[0,.868,-1.407],.019,0xcc7c2b]],3,OPEN);
  }else if(small) {
    if(f.close) {
      f.loft("y",[[.038,.266,-.524,.176,.153,DARK],[.038,.471,-.514,.212,.188,l.trim]],6,TOP,Surface.Check);
      arch(f,"z",[0,.401,-.493],.246,.356,.049,OAK,l.trim,5);
      pennant(f,[0,.777,-.493],.419,.153,0xdb5634,0xffcc79);
      const line=f.mark;
      for(const s of SIDES)for(let i=-1;i<=1;i++){
        const x=s*(.306-.011*i), z=i*.178;
        const cork=i<0?0xe44225:i?0x259479:0xf8c156;
        f.loft("y",[[x,.266,z,.072,.073,cork],[x,.412,z,0,0,0xffeca4]],3,2,Surface.Grain);
      }
      f.ornament(line,"wave");
    } else if(f.triangleCount+32<=150) {
      // Simplified but physical fishing rack: its curved wooden hoop and
      // tiny trailing pennant stay attached to the existing stern rack.
      arch(f,"z",[0,.401,-.493],.246,.356,.049,OAK,l.trim,3);
      pennant(f,[0,.777,-.493],.419,.153,0xdb5634,0xffcc79);
    }
    const rod=f.mark;
    f.shaft([.094,.304,-.531],[.43,.628,-.664],.026,OAK);
    f.rigMotion(rod,.304,-.531,94);
  }else if(copper||troop) {
    f.surface=Surface.Canvas;
    const awning=f.mark;
    const bow=troop?.138:-.331;
    const color=troop?0x246478:0x994423;
    f.ribbon([
      [[-.412,.576,bow],[.412,.576,bow],color,color],
      [[-.451,.828,-.53],[.451,.828,-.53],dye(color,3),dye(color,3)],
      [[-.343,.638,-1.056],[.343,.638,-1.056],color,color],
    ]);
    if(f.close||(troop&&f.triangleCount+8<=150)){
      const fold=(u:number,v:number):Point=>[u,.592+.252*v,bow-(.53+bow)*v];
      for(const s of SIDES){
        for(const h of troop?[.028,.385]:[.109]){
          enamel(f,"y",[fold(0,h),fold(s*.346,h+.368),fold(s*.331,h+.507),
            fold(0,h+.144)],troop?0xffdf93:0xf3bd66);
        }
      }
    }
    f.ornament(awning,"wave");
    f.surface=Surface.Timber;
    if(f.close) {
      for(const s of SIDES)f.shaft([s*.299,.286,-.548],[s*.333,.819,-.531],.027,DARK,.018,l.trim,3,OPEN);
      f.surface=Surface.Grain;
      if(copper)f.bend([[[0,.321,1.112],.114,0x723920],[[0,.442,1.474],.122,0xa14a23],
        [[0,.755,1.583],.097,0xe7974b],[[0,.934,1.327],.096,0xffbc62],
        [[0,.799,1.174],.078,0xc26528],[[0,.701,1.299],.024,0xeb954c]],3,1);
      else for(const s of SIDES)f.shaft([0,.576,z*1.004],[s*.236,.82,z*.89],.083,OAK,0,l.trim,3,OPEN);
    } else if(copper&&f.triangleCount+18<=150) {
      // The ornate copper prow curl is retained in the combat silhouette.
      f.surface=Surface.Grain;
      f.bend([[[0,.321,1.112],.10,0x723920],[[0,.442,1.474],.105,0xa14a23],
        [[0,.755,1.583],.091,0xe7974b],[[0,.906,1.325],.058,0xffbc62]],3,OPEN);
    }
  }else {
    for(const s of SIDES) {
      f.surface=Surface.Grain;
      f.shaft([0,.453,-z*.984],[s*.193,.959,-z*.881],.113,OAK,0,l.trim,4,OPEN);
      if(id==="war_trireme"&&f.triangleCount+6<=(f.close?440:150)){
        // A sculpted fan of three tapered gold feathers grows directly
        // from the existing stern timber, not a detached prop or wing.
        const root:Point=[s*.105,.724,-z*.924];
        for(const [i,t] of [0,.5,1].entries())f.fabric([root,[s*(.22+.054*t),.96+.12*t,-z*(.901+.115*t)],
          [s*(.138+.044*t),.87+.081*t,-z*(.851+.043*t)]],i===1?0xf9cf70:0xc38d3f);
      }
      if(f.close){
        const eye=(u:number,h:number,r=0):Point=>[s*(.357-.111*u+r),.243+.037*u+h,.759+.183*u];
        enamel(f,"x",[eye(0,0),eye(.343,.085),eye(1.224,.052),eye(.377,-.087)],SAIL);
        enamel(f,"x",[eye(.181,0,.008),eye(.419,.058,.008),
          eye(.752,.021,.008),eye(.447,-.051,.008)],0x143553);
      }
    }
  }
}

function galleys(f:Form,l:Look):void {
  const {id}=l;
  const small=id==="fishing_boat",big=id==="heavy_quadrireme",frigate=l.period>=7;
  const z=small?.931:big?1.679:frigate?1.524:1.325;
  const x=small?.302:big?.483:frigate?.438:id==="troop_galley"?.406:.354;
  hull(f,l,x,z,frigate?.451:.329,frigate?0x453123:DARK);
  if(frigate)galleon(f,l,z);
  else galley(f,l,x,z);
}

/** A folded bridge in daylight and an inset glass belt. The disposition
 * of the bridge, funnel and flags distinguishes each silhouette in plan. */
function bridge(f:Form,l:Look,x:number,y:number,z:number,w:number):void {
  const {id}=l;
  const high=id==="dreadnought_bb", angled=id==="missile_destroyer";
  const carrier=l.model==="carrier", modern=id==="supercarrier", flat=id==="fleet_carrier";
  const orbital=id==="orbital_corvette", drift=id==="drone_carrier", future=orbital||drift||id==="railgun_cruiser";
  const h=high?.398:angled?.491:future?.237:carrier?.392:.271;
  const rake=angled?.203:future?.186:modern?.114:flat?-.082:.052;
  const walls=angled?0x5a7189:high?0x7b6b57:future?0x3f335c:flat?0x53697b:0x788189;
  const roof=high?0xd3ad7b:drift?0x9e6dca:future?0x688399:flat?0xcb985f:0xb5bfba;
  const lip=angled?.59:future?.697:modern?.846:1.088;
  const rows:Section[]=[
    [x,y-.051,z,w,angled?.482:orbital?.45:.344,dye(tint(walls,.54),1)],
    [x,y+h,z-rake,w*(angled?.472:future?.537:.747),.221,dye(walls,3)],
    [x,y+h+.149,z-rake,w*lip,future?.177:.278,roof],
  ];
  if(f.close)rows.splice(2,0,[x,y+h+.099,z-rake,w*(lip+.041),future?.187:.29,
    future?0x20536e:0x273849]);
  const tile=future?Surface.Skin:Surface.Port;
  const facets=f.close&&(future||high)?6:!f.close&&drift?3:4;
  f.loft("y",rows,facets,TOP,tile,flat?Surface.Wings:future?Surface.Skin:Surface.Rivet);
  const a=z-rake;
  f.surface=Surface.Skin;
  if(future){
    // A thin dorsal crescent hangs from an inclined crystalline crown.
    f.loft("y",[[x,y+h+.117,a,w*.66,.163,dye(0x40314b,3)],
      [x+(drift?.142:0),y+h+.469,a-.142,0,0,l.trim]],4,OPEN,Surface.Ceramic);
    if(f.close){
      const lamp=f.mark;
      const r=drift?.159:.201;
      inlay(f,"y",[x,y+h+.424,a-.117],r,r,.201,l.glass,0xf3d88d,7,.099,.901);
      f.ornament(lamp,"orbit",x,a-.117);
    }
    return;
  }
  f.shaft([x,y+h+.119,a],[x,y+h+.621,a-.057],.058,l.metal,0,IRON,3,OPEN);
  if(!f.close)return;
  if(modern) {
    f.loft("y",[[x,y+h+.203,a-.073,.073,.085,BRIDGE],[x,y+h+.416,a-.043,.169,.161,SAIL],
      [x,y+h+.604,a-.057,0,0,0xf6f8ff]],6,OPEN,Surface.Ceramic);
  }else{
    f.shaft([x-.243,y+h+.348,a-.03],[x+.243,y+h+.348,a-.03],.022,IRON,.02,l.metal,3,OPEN);
    pennant(f,[x,y+h+.606,a-.054],.551,.176,dye(l.cloth,5),l.trim);
    if(high||angled)pennant(f,[x-.221,y+h+.334,a-.021],.433,.164,
      angled?0x528cc4:0xb8372e,0xffe6c6);
  }
}

/** A few low-poly wisps on the ship's own mesh. Their phase and
 * dissipation are vertex motion, including in the shadow pass. */
function funnel(f:Form,l:Look,z:number,y:number):void {
  const copper=l.id==="ironclad", black=l.id==="gunboat_destroyer";
  const ferry=l.id==="steam_transport";
  const lift=y+(ferry?.754:copper?.692:black?.628:.578);
  const glaze=black?0xbe3023:ferry?0x477c74:copper?0xc0532e:0xb26d29;
  const rows:Section[]=[
    [0,y,z+.087,.139,.153,copper?0x472917:0x20292c],
    [0,lift-.15,z+.019,.102,.103,dye(glaze,3)],
    [0,lift,z,.132,.133,0x14181f],
  ];
  if(f.close)rows.splice(1,0,[0,lift-.258,z+.032,.109,.108,copper||ferry?SAIL:glaze]);
  f.loft("y",rows,f.close?5:4,TOP,copper?Surface.Check:Surface.Alloy,Surface.Grain);
  const old=f.pose;
  for(let i=0;i<(f.close?3:2);i++){
    // Taper the three overlapping wisps at different angles. The point
    // at each end of the vent cycle still collapses into the same mouth.
    f.pose=[z,lift,(VENT-i)/256];
    const gust=i%2?-.071:.053;
    const w=f.close?.094+i*.012:.111;
    const plume:Section[]=[
      [0,lift-.193,z+.094,0,0,0x323739],
      [gust,lift+(i===0?.081:.029),z-.043,w,.098,0x757679],
      [gust*.606,lift+.188,z-.135,0,0,0x999ea1],
    ];
    if(f.close&&!i)plume.splice(1,0,[gust*.413,lift-.084,z+.041,w*.82,.087,0x505155]);
    f.loft("y",plume,3,OPEN,Surface.Grain);
  }
  f.pose=old;
}

function steam(f:Form,l:Look):void {
  const armored=l.id==="ironclad", transport=l.id==="steam_transport";
  const z=armored?1.493:transport?1.311:.956;
  hull(f,l,armored?.448:.353,z,.314,armored?0x283238:transport?0x3b3b40:0x276375);
  if(armored){
    // A sloping plated citadel and round bonnets over a low copper
    // boot line. Keep the two original independent release channels.
    f.loft("y",[
      [0,.297,0,.419,1.044,dye(0x273039,2)],
      [0,.561,0,.266,.872,0x53606b],
    ],4,TOP,Surface.Rib,Surface.Rivet);
    for(const s of SIDES){
      f.loft("y",[[0,.515,s*.748,.293,.293,dye(0x713c25,1)],
        [0,.789,s*.748,.226,.217,0xc4824c]],f.close?6:4,TOP,Surface.Rivet,Surface.Alloy);
      const old=f.pose;
      f.pose=[0,-.031,-s*.164];
      f.shaft([0,.716,s*.833],[0,.726,s*1.197],.087,IRON,.059,0x241d19,3,TOP);
      f.pose=old;
    }
    if(f.close){
      pennant(f,[0,1.143,-.296],.517,.194,dye(0xa4392e,5),SAIL);
      for(const s of SIDES)enamel(f,"y",[[0,.339,1.01],[s*.186,.332,1.155],[s*.079,.349,1.17],
        [0,.377,1.461]],0xdd9c54);
      f.loft("y",[[0,.55,.189,.166,.169,0x483727],
        [0,.813,.214,.131,.128,0xd3aa6e]],5,TOP,Surface.Port,Surface.Rivet);
    }
    funnel(f,l,-.241,.51);
    return;
  }

  const house:Section[]=[
    [0,.298,0,.298,z*.63,dye(0x8b5835,2)],
    [0,.636,-.027,.253,z*.553,dye(transport?0xf6e2ac:0xe0c7a0,1)],
  ];
  if(f.close)house.splice(1,0,[0,.519,0,.261,z*.529,transport?0xe7dbbe:0xbc8652]);
  f.loft("y",house,4,TOP,Surface.Port,Surface.Timber);
  funnel(f,l,transport?-.311:-.237,.603);
  if(!transport){
    const tackle=f.mark;
    f.shaft([0,.448,.624],[0,1.247,.51],.037,OAK,.023,DARK,3,OPEN);
    f.shaft([0,.992,.517],[.153,.644,.953],.026,DARK,.019,OAK,3,OPEN);
    f.rigMotion(tackle,.448,.624,94);
    const bell=f.mark;
    f.loft("y",[[.214,.701,.556,.151,.139,0xf7b24a],
      [.214,.941,.556,.047,.051,0xbe722a]],f.close?6:3,BOTH,Surface.Grain);
    f.ornament(bell,"wave");
    if(f.close){
      f.shaft([0,.969,.549],[.234,.945,.549],.023,IRON,.023,IRON,3,OPEN);
      f.loft("y",[[0,.606,.246,.211,.204,0x593623],
        [0,.817,.286,.174,.162,0xefcc81]],4,TOP,Surface.Port,Surface.Timber);
      for(const s of SIDES){
        const x=s*.294;
        enamel(f,"x",[[x,.474,-.181],[x,.581,.027],[x,.471,.371],[x,.363,.029]],0x75bfca,Surface.Rib);
        enamel(f,"x",[[x,.377,-.293],[x,.563,-.294],[x,.467,-.112]],0xdc8733);
      }
      inlay(f,"y",[0,.361,-.783],.149,.12,.399,0x91511f,0xeab26c,6);
    }
    return;
  }
  // Passenger packet. Its paddle wheels retain their actual axle,
  // rotation and separate rhythm from the striped canvas above them.
  for(const s of SIDES){
    const paddle=f.mark;
    f.loft("x",[
      [Math.min(.283*s,.477*s),.361,-.219,.363,.363,s>0?dye(0x853726,2):0xba6735],
      [Math.max(.283*s,.477*s),.361,-.219,.363,.363,s>0?0xba6735:dye(0x853726,2)],
    ],f.close?8:6,s>0?TOP:2,Surface.Timber,Surface.Wheel);
    f.wheel(paddle,.361,-.219);
    if(f.close){
      inlay(f,"x",[s*.303,.479,.429],.113,.213,.37,0x9d4f21,0xf9cd73,6);
      enamel(f,"x",[[s*.306,.423,.32],[s*.306,.542,.32],
        [s*.306,.542,.552],[s*.306,.423,.552]],SAIL,Surface.Wings);
    }
  }
  const cover=f.mark;
  f.surface=Surface.Canvas;
  f.ribbon([
    [[-.324,.636,.047],[.324,.636,.047],0xdfa043,0xdfa043],
    [[-.364,.873,.349],[.364,.873,.349],dye(0xefdca7,3),dye(0xefdca7,3)],
    [[-.319,.646,.701],[.319,.646,.701],0xda9b42,0xda9b42],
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

/** Rounded, wet backs fade down to the waterline. The narrow 1910s
 * boat, long dark whaleback and low, wide future ray use different
 * station profiles and a single upper skin with no buried panels. */
function submarine(f:Form,l:Look):void {
  const drone=l.id==="drone_sub", nuke=l.id==="nuclear_sub";
  const z=drone?1.016:nuke?1.388:1.188;
  if(f.close)foam(f,z,drone||nuke);
  const deck=drone?0x2c2a3e:nuke?0x172d3c:0x46525a;
  const trim=drone?0x3b9fa6:nuke?0x56778d:0x879ea8;
  const n=f.close?7:5;
  const shape:[number,number,number][]=[
    [-1,0,.113],
    [drone?-.519:-.626,drone?.298:nuke?.222:.197,drone?.291:.352],
    [drone?.214:nuke?.515:.468,drone?.378:nuke?.301:.251,drone?.339:nuke?.391:.372],
    [1,0,.119],
  ];
  if(f.close)shape.splice(3,0,[drone?.722:nuke?.844:.831,drone?.172:nuke?.229:.149,drone?.239:nuke?.325:.246]);
  let prior=0;
  for(let j=0;j<shape.length;j++){
    const [v,width,height]=shape[j]!, here=f.mark;
    if(!width)f.vertex(0,height,z*v,deck,.79,f.pose,.5,v*.423+.5,Surface.Grain,2);
    else for(let k=0;k<n;k++){
      const t=k/(n-1), angle=t*Math.PI;
      const x=Math.cos(angle)*width;
      const y=k===0||k===n-1?-.006:height*Math.sin(angle);
      const colour=k===0||k===n-1?trim:k===1||k===n-2?dye(deck,2):deck;
      f.vertex(x,y,z*v,colour,k===(n>>1)?1.14:.913,f.pose,.113+.773*t,v*.422+.49,Surface.Grain,2);
    }
    if(j===1)for(let k=0;k<n-1;k++)f.triangle(prior,here+k+1,here+k);
    else if(j===shape.length-1)for(let k=0;k<n-1;k++)f.triangle(prior+k,prior+k+1,here);
    else if(j)seam(f,prior,here,n);
    prior=here;
  }
  f.surface=Surface.Skin;
  for(const s of SIDES)enamel(f,"y",[[0,.158,-z*.948],[.415*s,.129,-z*.869],[0,.166,-z*.607]],deck);
  if(drone){
    // A crescent rides the swept shoulders. The fine spiral on its
    // brow remains visible at rest.
    for(const s of SIDES){
      f.loft("z",[[s*.524,.213,-.948,0,0,0x8dfff1],
        [s*.352,.152,-.154,.138,.122,dye(0x46375a,3)],
        [s*.167,.111,.678,0,0,trim]],f.close?5:4,OPEN,Surface.Ceramic);
    }
    const arc=f.mark;
    inlay(f,"y",[0,.345,-.242],.352,.212,.294,0x277789,0xa9fff1,f.close?9:4,.018,.482);
    // Abyssal Pearl Comb: four slender contrasting hull inlays, all on the
    // visible source mesh, no reveal or detection cue in concealment.
    if(f.close)for(let i=0;i<4;i++){
      const x=(i-1.5)*.043;
      enamel(f,"y",[[x-.013,.307,.345],[x+.013,.307,.345],[x+.018,.283,.533],[x-.017,.283,.533]],i%2?0xa9fff1:0xe6eacb);
    }
    f.ornament(arc,"radiance");
    return;
  }
  const fin:Section[]=[
    [0,.296,nuke?.337:.123,nuke?.145:.123,nuke?.304:.286,dye(deck,2)],
    [0,nuke?.678:.557,nuke?.274:.084,nuke?.083:.091,nuke?.161:.208,dye(0x445767,4)],
  ];
  f.loft("y",fin,f.close?6:4,TOP,Surface.Port,Surface.Skin);
  if(nuke&&f.close)for(const s of SIDES){
    enamel(f,"y",[[0,.442,.497],[s*.468,.456,.179],[0,.443,.173]],trim);
  }
  const level=nuke?.383:.368;
  inlay(f,"y",[0,level,-.364],.163,.191,.304,nuke?0xecaa43:0xbc5025,
    nuke?0xffdf91:SAIL,f.close?9:5,nuke?.045:0,nuke?.713:1);
  if(f.close){
    const crown=nuke?.62:.506;
    f.shaft([0,crown,nuke?.381:.161],[0,crown+.231,nuke?.381:.161],.024,IRON,.017,trim,3,OPEN);
    f.shaft([0,crown,nuke?.257:.034],[0,crown+.134,nuke?.257:.034],.019,deck,.015,trim,3,OPEN);
    const y=nuke?.404:.383,d=nuke?.855:.642;
    if(nuke)compass(f,[0,y-.009,d],.166,-.144);
    else for(const s of SIDES){
      enamel(f,"y",[[0,y-.037,d+.154],[s*.124,y-.034,d+.104],
        [s*.172,y+.007,d-.114],[0,y,d+.012]],0xe1e7d9);
    }
  }
}

function trawler(f:Form,l:Look):void {
  // Separate the harvester's jade shell from the sharp naval profiles.
  // Two clam-like leaves fold around a glazed, pearl-tipped lantern.
  f.loft("y",[[0,.384,-.262,.291,.358,0x193d37],
    [0,.679,-.214,.268,.271,dye(0x4f8c68,3)],
    [0,.831,-.349,.113,.124,0xc2f4be]],f.close?6:4,TOP,Surface.Skin,Surface.Rosette);
  for(const s of SIDES){
    const crane=f.mark;
    const crook:[Point,number,number][]=[
      [[s*.299,.396,-.641],.068,0x244944],
      [[s*(f.close?.483:.56),.896,-.818],.052,l.trim],
      [[s*.733,.632,-.881],.014,0x92e7bd],
    ];
    if(f.close)crook.splice(2,0,[[s*.663,.778,-.934],.073,0xf3fff0]);
    f.bend(crook,3,OPEN);
    f.rigMotion(crane,.396,-.641,94);
    const leaf:Section[]=[
      [s*.542,.675,-.926,0,0,0xe2c477],
      [s*.364,.525,.259,.142,.134,dye(0x32805f,3)],
      [s*.083,.467,1.114,0,0,0xffedaf],
    ];
    if(f.close)leaf.splice(1,0,[s*.418,.521,-.314,.123,.127,0x4a9881]);
    f.loft("z",leaf,f.close?5:3,OPEN,Surface.Ceramic);
  }
  const prior=f.pose;
  f.pose=petalPose(0,.449);
  flower(f,0,.537,.449,.386,0x36ae70);
  f.pose=prior;
  // Harvest Loom: three jade-and-ivory strokes set into the genuine deck
  // work assembly. No cargo or resource pickup is created by the ornament.
  const loom=f.mark;
  if(f.close)for(let i=0;i<3;i++){
    const x=(i-1)*.09;
    enamel(f,"y",[[x-.026,.657,-.10],[x+.026,.657,-.10],[x+.017,.676,.113],[x-.017,.676,.113]],i===1?0xe9f4db:0x79c4a0);
  }
  f.ornament(loom,"radiance");
}

function lighthouse(f:Form,l:Look,top:number):void {
  // A helical lantern in a basalt drum. The faceted glass and its
  // openwork gilded ribs use the original ornamental orbit together.
  const tower:Section[]=[
    [0,top-.056,0,.493,.462,dye(0x24212d,1)],
    [0,top+.548,0,.218,.215,dye(0x352e38,2)],
    [0,top+.637,0,.343,.341,0xe5b566],
  ];
  if(f.close)tower.splice(1,0,[0,top+.318,0,.33,.293,dye(0x454862,3)]);
  f.loft("y",tower,f.close?6:4,TOP,Surface.Port,Surface.Skin);
  const core=f.mark;
  const lens:Section[]=[
    [0,top+.602,0,0,0,0xe48a38],
    [0,top+.923,0,.205,.205,l.glass],
    [0,top+1.66,0,0,0,0xffe4b9],
  ];
  if(f.close)lens.splice(2,0,[0,top+1.267,0,.128,.149,0x80edff]);
  f.loft("y",lens,f.close?6:4,OPEN,Surface.Grain);
  f.surface=Surface.Grain;
  if(f.close)for(const s of SIDES){
    const twist:[Point,number,number][]=[];
    for(let i=0;i<=4;i++){
      const t=i*.25, a=t*3.372;
      const r=.291+.19*Math.sin(t*Math.PI)-.179*t;
      const x=s*r*Math.cos(a), z=s*r*Math.sin(a), y=top+.592+t*1.136;
      twist.push([[x,y,z],i===4?.012:i===1?.081:.062,i<2?0x91461b:0xf7b64d]);
    }
    f.bend(twist,3,OPEN);
  }
  f.ornament(core,"orbit");
  for(const s of SIDES) {
    f.loft("z",[[s*.57,top+.201,-1.596,0,0,l.trim],
      [s*.597,top+.137,-.071,.207,.352,dye(0x443c67,4)],
      [s*.338,top+.036,1.646,0,0,0xecc88b]],f.close?5:3,OPEN,Surface.Ceramic);
    const curve=f.mark;
    const crescent:[Point,number,number][]=[], edge:Strip=[];
    const n=f.close?5:4;
    for(let i=0;i<=n;i++){
      const a=(i/n-.5)*2.791;
      const z=1.389*Math.sin(a), y=top-.221+.858*Math.cos(a);
      const x=s*(.581+.301*Math.cos(a));
      const end=i===0||i===n;
      const brass=end?0x703111:i===1||i===n-1?0xb26426:0xe5a94f;
      if(f.close)crescent.push([[x,y,z],end?.049:.081,brass]);
      else edge.push([[x+s*.065,y,z],[x-s*.068,y+.041,z],brass,0xffdb7e]);
    }
    f.surface=Surface.Grain;
    if(f.close)f.bend(crescent,3,OPEN);
    else f.ribbon(s<0?edge.reverse():edge,false);
    f.ornament(curve,"radiance");
    if(f.close){
      // Violet Portico: arched purple/pearl reliefs, integrated into the
      // existing superstructure instead of external flying symbols.
      const portico=f.mark;
      for(let i=0;i<3;i++){const z=(i-1)*.34,x=s*.49,y=top+.32;
        enamel(f,"x",[[x,y-.09,z-.105],[x,y+.10,z],[x,y-.09,z+.105],[x,y-.035,z]],i===1?0xf8e8f7:0xba91d9);
      }
      f.ornament(portico,"radiance");
    }
  }
}

/** A swept armoured hood with a folded prow. Rise, flange and material
 * vary by silhouette. Existing launch poses are applied independently
 * to the original attachment points by the caller. */
function housing(f:Form,l:Look,s:number,y:number,z:number,w:number):void {
  const high=l.id==="dreadnought_bb", ray=l.id==="railgun_cruiser";
  const sun=l.id==="plasma_sea_fortress";
  const sleek=l.period>=13, lean=l.id==="missile_destroyer";
  const back=high?.21:sleek?.184:.167;
  const front=sleek?.261:.198;
  const metal=high?0x695f4c:ray?0x28505a:sun?0x423d51:lean?0x48596d:0x42485a;
  const trim=high?0xc5b189:ray?0x6fc1cb:sun?0xe1bc71:0xafbcc3;
  const roof=y+(high?.113:sleek?.082:.095);
  const p=f.mark;
  const at=(x:number,h:number,d:number,c:number,light:number)=>{
    f.vertex(s*w*x,h,s*d+z,c,light,f.pose,.5+.323*x,.5+1.47*d,Surface.Alloy);
  };
  at(.932,y-.119,-back,dye(metal,2),.621);
  at(-.932,y-.119,-back,dye(metal,2),.617);
  at(-1,y-.121,.066,dye(metal,3),.851);
  at(0,y-.096,front,trim,.931);
  at(1,y-.121,.066,dye(metal,3),.841);
  at(.747,roof,-back*.759,trim,1.108);
  at(-.747,roof,-back*.759,trim,1.059);
  at(0,roof-(sleek?.04:.019),front*.698,metal,1.087);
  f.patch([p,p+1,p+5,p+1,p+6,p+5,p+1,p+2,p+6,p+2,p+7,p+6,p+2,p+3,p+7,
    p+3,p+4,p+7,p+4,p+5,p+7,p+4,p,p+5,p+5,p+6,p+7]);
}

function steelFleet(f:Form,l:Look):void {
  const {id}=l;
  const flat=l.model==="carrier", fortress=id==="plasma_sea_fortress";
  const neural=id==="railgun_cruiser", battleship=id==="dreadnought_bb", orbital=id==="orbital_corvette";
  const capital=battleship||neural||fortress, harvest=id==="auto_harvester_ship";
  const z=flat?1.891:capital?1.679:harvest?1.081:1.358;
  const w=flat?.52:fortress?.646:capital?.454:harvest?.413:.343;
  const top=fortress?.694:.433;
  if(!flat||f.close)hull(f,l,w,z,top,harvest?0x3d8866:neural?0x334755:orbital?0x332742:fortress?0x393243:0x59626a);
  if(flat){
    carrier(f,l,z,top);
    bridge(f,l,.429,top+.097,-.349,.158);
    return;
  }
  if(harvest)return trawler(f,l);
  if(fortress)lighthouse(f,l,top);
  else bridge(f,l,0,top,-.074,w*.693);
  for(const s of SIDES) {
    const count=capital&&f.close?2:1;
    for(let i=0;i<count;i++) {
      const zz=s*z*(.641-i*.23), y=top+.086+i*.132;
      housing(f,l,s,y,zz,w*(battleship?.542:fortress?.474:.493));
      barrel(f,l,0,y+.049,zz,f.close?.054:.069,.573*s,.083);
    }
  }
  if(id==="gunboat_destroyer") {
    funnel(f,l,-.487,.451);
    if(f.close) {
      chevron(f,[0,.526,1.267],.153,.273,.095,SAIL,-.028);
      for(const s of SIDES) {
        const x=s*.351;
        enamel(f,"x",[[x,.354,-.777],[x,.243,.069],[x,.349,.563],[x,.277,.039]],0xe3e6dc);
        enamel(f,"x",[[x,.234,-.241],[x,.119,.071],[x,.261,.053]],0xe3e6dc);
      }
    }
  }else if(battleship) {
    // Broad white quarterdeck stripe and stepped stern silhouette.
    f.loft("y",[[0,.412,-.492,.171,.175,IRON],[0,1.057,-.53,.121,.108,0x9c6232]],
      f.close?6:4,TOP,Surface.Rib,Surface.Grain);
    if(f.close) {
      enamel(f,"y",[[-.329,.475,-1.561],[.329,.475,-1.561],[.388,.47,-1.327],[-.388,.47,-1.327]],0xfff2d3);
      for(const s of SIDES)enamel(f,"x",[[s*.329,.475,-1.561],[s*.388,.47,-1.327],
        [s*.377,.165,-1.327],[s*.304,.159,-1.561]],0xe1ddc9);
      enamel(f,"y",[[-.171,.489,1.262],[.171,.489,1.262],[.057,.505,1.574],[-.057,.505,1.574]],0x9d582d,Surface.Laurel);
    }
  }else if(id==="missile_destroyer") {
    for(const s of SIDES) {
      f.loft("y",[[s*.184,top-.014,-.49,.126,.167,0x364857],
        [s*.173,top+.258,-.538,.081,.116,0x688698]],4,TOP,Surface.Rib,Surface.Skin);
      if(f.close) {
        const x=s*.359;
        enamel(f,"x",[[x,.323,-.734],[x,.173,-.194],[x,.227,-.157],[x,.36,-.573]],SAIL);
        enamel(f,"x",[[x,.176,-.182],[x,.223,-.136],[x,.342,.469]],SAIL);
      }
    }
    if(f.close)enamel(f,"z",[[-.119,.574,.337],[.119,.574,.337],
      [.079,.816,.011],[-.079,.816,.011]],0xe0d4b8,Surface.Wings);
  }else if(orbital) {
    // The dark rear triangle stands clear of a smaller, pearl-tipped
    // inner frame. A split violet comet follows the foredeck instead.
    for(const s of SIDES){
      f.loft("y",[[s*.314,.38,-.688,.104,.286,dye(0x39254a,2)],
        [0,1.363,-1.041,.068,.053,0x46325d]],3,OPEN,Surface.Skin);
      if(f.close)f.shaft([s*.207,.533,-.754],[0,1.273,-1.012],.046,l.trim,.021,0xb27ad2,3,OPEN);
    }
    const comet=f.mark;
    for(const s of SIDES){
      // Corvette Guilloche: two crossing fine silver-blue inlays on bow.
      enamel(f,"y",[[0,.59,1.297],[s*.22,.558,.561],[s*.155,.565,.638],[-s*.042,.591,1.049]],s>0?0xcde6ef:0x9e74ec);
    }
    f.ornament(comet,"radiance");
  }else if(neural){
    const sail=f.mark;
    for(const s of SIDES)f.loft("y",[[s*.266,.396,-.124,.144,.396,dye(0x1c3b47,4)],
      [s*.364,.831,-.241,.107,.279,0x235665],
      [s*.492,1.256,-.779,0,0,0x85ffed]],3,OPEN,Surface.Skin);
    f.ornament(sail,"flex");
    if(f.close) {
      const stream=f.mark;
      for(const s of SIDES) {
        const line:Strip=[
          [[s*.261,.315,1.266],[s*.253,.369,1.266],0x1a6177,l.glass],
          [[s*.449,.199,.887],[s*.449,.264,.887],0x267891,l.glass],
          [[s*.536,.342,-.114],[s*.528,.431,-.114],0x287a8a,l.glass],
          [[s*.481,.227,-1.023],[s*.479,.307,-1.023],0x2b6391,l.glass],
        ];
        f.ribbon(s>0?line.reverse():line,false);
      }
      f.ornament(stream,"radiance");
    }
    // Sapphire Quay: three tiny fitted blue bow facets, now independently
    // responding to the existing rendered action and return-to-rest.
    const steps=f.mark;
    for(let i=0;i<3;i++){
      const y=.519+i*.012,z=1.36-i*.15,w=.07+i*.035;
      const points:[Point,Point,Point,Point]=[[-w,y,z],[w,y,z],[w*.93,y-.01,z-.06],[-w*.93,y-.01,z-.06]];
      enamel(f,"y",f.close?points:[points[0],points[1],points[2]],i===1?0xc6f3ff:0x67a9de);
    }
    f.ornament(steps,"sapphireQuay",0,1.36);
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
